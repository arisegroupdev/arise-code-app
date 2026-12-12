// v71l/v71n: FERRAMENTAS → Publicar nas redes (via Make).
// O vídeo (e as capas A/B) vão para a pasta do Google Drive; o app manda ao webhook do Make o nome dos arquivos,
// os textos e as opções de cada rede (IA, para crianças, comentários, dueto, colaboradores, agendamento...).
import { useEffect, useRef, useState } from 'react'
import { Send, Loader2, RefreshCw, Eye, EyeOff, Sparkles, FolderOpen, CheckCircle2, XCircle, Copy, Image as ImageIcon } from 'lucide-react'

const MASK = '••••••••••••••••••••••'
const REDES: Array<[keyof PublishConfig['redes'], string]> = [['youtube', 'YouTube'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['kwai', 'Kwai (à mão)']]
const clean = (e: unknown) => String((e as Error)?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const quando = (iso: string) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) } catch { return iso } }
const pick = (c: PublishConfig): PublishOptions => ({ youtube: { ...c.youtube }, instagram: { ...c.instagram }, facebook: { ...c.facebook }, tiktok: { ...c.tiktok } })

/** Opções de cada rede — usadas como padrão (configuração) e ajustáveis em cada postagem. */
function Opcoes({ v, on, redes }: { v: PublishOptions; on: (v: PublishOptions) => void; redes: PublishConfig['redes'] }) {
  const yt = (p: Partial<PublishOptions['youtube']>) => on({ ...v, youtube: { ...v.youtube, ...p } })
  const ig = (p: Partial<PublishOptions['instagram']>) => on({ ...v, instagram: { ...v.instagram, ...p } })
  const tk = (p: Partial<PublishOptions['tiktok']>) => on({ ...v, tiktok: { ...v.tiktok, ...p } })
  const Chk = ({ c, set, t, dica }: { c: boolean; set: (b: boolean) => void; t: string; dica?: string }) => <label className="publish-chk" title={dica}><input type="checkbox" checked={c} onChange={e => set(e.target.checked)}/> {t}</label>
  return <div className="publish-opts">
    {redes.youtube && <fieldset><legend>YouTube</legend>
      <div className="publish-grid">
        <label>Visibilidade<select value={v.youtube.privacidade} onChange={e => yt({ privacidade: e.target.value as PublishOptions['youtube']['privacidade'] })}><option value="public">Público</option><option value="unlisted">Não listado</option><option value="private">Privado</option></select></label>
        <label>Playlist (opcional)<input value={v.youtube.playlist} onChange={e => yt({ playlist: e.target.value })} placeholder="nome ou id da playlist"/></label>
        <label>Idioma do vídeo<input value={v.youtube.idioma} onChange={e => yt({ idioma: e.target.value })} placeholder="pt-BR"/></label>
      </div>
      <Chk c={v.youtube.conteudoSintetico} set={b => yt({ conteudoSintetico: b })} t="Conteúdo alterado ou sintético (IA)" dica="Aviso do YouTube para conteúdo feito ou alterado com IA (voz sintética/clonada, cenas que parecem reais)."/>
      <Chk c={v.youtube.paraCriancas} set={b => yt({ paraCriancas: b })} t="Feito para crianças" dica="Obrigatório informar ao YouTube. Marcado = sem comentários e sem anúncios personalizados."/>
      <Chk c={v.youtube.notificar} set={b => yt({ notificar: b })} t="Avisar os inscritos"/>
    </fieldset>}
    {redes.instagram && <fieldset><legend>Instagram</legend>
      <Chk c={v.instagram.mostrarNoFeed} set={b => ig({ mostrarNoFeed: b })} t="Mostrar o Reel também no feed"/>
      <label className="publish-inline">Colaboradores (até 3, @ separados por espaço)<input value={v.instagram.colaboradores} onChange={e => ig({ colaboradores: e.target.value })} placeholder="@parceiro1 @parceiro2"/></label>
    </fieldset>}
    {redes.facebook && <fieldset><legend>Facebook</legend>
      <Chk c={v.facebook.tituloIgualYoutube} set={b => on({ ...v, facebook: { tituloIgualYoutube: b } })} t="Usar o título do YouTube como título do vídeo"/>
    </fieldset>}
    {redes.tiktok && <fieldset><legend>TikTok</legend>
      <div className="publish-grid">
        <label>Quem pode ver<select value={v.tiktok.privacidade} onChange={e => tk({ privacidade: e.target.value as PublishOptions['tiktok']['privacidade'] })}><option value="PUBLIC_TO_EVERYONE">Todos</option><option value="FOLLOWER_OF_CREATOR">Seguidores</option><option value="MUTUAL_FOLLOW_FRIENDS">Amigos</option><option value="SELF_ONLY">Só eu</option></select></label>
        <label>Conteúdo comercial<select value={v.tiktok.comercial} onChange={e => tk({ comercial: e.target.value as PublishOptions['tiktok']['comercial'] })}><option value="nao">Não</option><option value="minha_marca">Divulga a minha marca</option><option value="parceria">Parceria paga (marca de outro)</option></select></label>
      </div>
      <Chk c={v.tiktok.conteudoIA} set={b => tk({ conteudoIA: b })} t="Rótulo &quot;conteúdo gerado por IA&quot;"/>
      <Chk c={v.tiktok.comentarios} set={b => tk({ comentarios: b })} t="Permitir comentários"/>
      <Chk c={v.tiktok.dueto} set={b => tk({ dueto: b })} t="Permitir dueto"/>
      <Chk c={v.tiktok.costura} set={b => tk({ costura: b })} t="Permitir costura (stitch)"/>
    </fieldset>}
  </div>
}

/** Capa = quadro do vídeo + texto grande por cima (desenhado aqui, sem IA). */
function drawCover(cv: HTMLCanvasElement, src: string, texto: string): Promise<void> {
  return new Promise(resolve => {
    const img = new Image(); img.onload = () => {
      const W = 720, H = 1280; cv.width = W; cv.height = H; const g = cv.getContext('2d')!
      const s = Math.max(W / img.width, H / img.height); g.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s)
      const t = texto.trim().toUpperCase()
      if (t) {
        g.font = '900 88px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'
        const words = t.split(/\s+/), lines: string[] = []; let cur = ''
        for (const w of words) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > 640 && cur) { lines.push(cur); cur = w } else cur = n }
        if (cur) lines.push(cur)
        lines.slice(0, 3).forEach((l, i) => { const y = 250 + i * 100; g.lineWidth = 16; g.strokeStyle = '#000'; g.strokeText(l, W / 2, y); g.fillStyle = i % 2 ? '#ffd23f' : '#ffffff'; g.fillText(l, W / 2, y) })
      }
      resolve()
    }; img.src = src
  })
}

export default function PublishTool({ notify }: { notify: (m: string) => void }) {
  const api = window.ariseDesktop?.publish
  const [st, setSt] = useState<PublishStatus | null>(null)
  const [cfg, setCfg] = useState<PublishConfig | null>(null)
  const [hook, setHook] = useState(''); const [shown, setShown] = useState(false)
  const [videos, setVideos] = useState<PublishVideo[]>([])
  const [video, setVideo] = useState(''); const [ideia, setIdeia] = useState('')
  const [textos, setTextos] = useState<PublishTexts | null>(null)
  const [op, setOp] = useState<PublishOptions | null>(null)
  const [agendar, setAgendar] = useState('')
  const [quadros, setQuadros] = useState<PublishFrame[]>([])
  const [capaA, setCapaA] = useState(-1); const [capaB, setCapaB] = useState(-1)
  const [txtA, setTxtA] = useState(''); const [txtB, setTxtB] = useState('')
  const cvA = useRef<HTMLCanvasElement>(null), cvB = useRef<HTMLCanvasElement>(null)
  const [busy, setBusy] = useState('')
  const [hist, setHist] = useState<PublishResult[]>([])

  async function load() {
    if (!api) return
    try { const s = await api.status(); setSt(s); setCfg(s.config); setHook(s.webhook ? MASK : ''); setShown(false) } catch (e) { notify(clean(e)) }
    api.videos().then(setVideos).catch(() => {}); api.history().then(setHist).catch(() => {})
  }
  useEffect(() => { void load() }, [])
  useEffect(() => { if (cvA.current && capaA >= 0 && quadros[capaA]) void drawCover(cvA.current, quadros[capaA].dataUrl, txtA) }, [capaA, txtA, quadros])
  useEffect(() => { if (cvB.current && capaB >= 0 && quadros[capaB]) void drawCover(cvB.current, quadros[capaB].dataUrl, txtB) }, [capaB, txtB, quadros])
  if (!api) return <p>Esta ferramenta só funciona no aplicativo.</p>

  const run = async (k: string, f: () => Promise<void>) => { setBusy(k); try { await f() } catch (e) { notify(clean(e)) } finally { setBusy('') } }
  const projetoDo = (v: string) => videos.find(x => x.path === v)?.projeto || ''
  const setT = (rede: 'youtube' | 'instagram' | 'facebook' | 'tiktok' | 'kwai', campo: string, valor: string | string[]) => setTextos(t => t ? { ...t, [rede]: { ...t[rede], [campo]: valor } } : t)
  const trocarVideo = (v: string) => { setVideo(v); setTextos(null); setQuadros([]); setCapaA(-1); setCapaB(-1) }
  const escolherQuadro = (i: number) => { if (capaA < 0 || (capaA >= 0 && capaB >= 0)) { setCapaA(i); setCapaB(-1) } else if (i !== capaA) setCapaB(i) }

  async function publicar() {
    if (!cfg || !textos || !op) return
    const redes = REDES.filter(([k]) => k !== 'kwai' && cfg.redes[k]).map(([, n]) => n).join(', ')
    if (!redes) { notify('Ligue pelo menos uma rede automática na configuração.'); return }
    if (!confirm(`${agendar ? `Agendar para ${quando(agendar)}` : 'Publicar agora'} em: ${redes}?`)) return
    await run('send', async () => {
      const capas: { a?: string; b?: string; tempoMs?: number } = {}
      if (capaA >= 0 && cvA.current) { capas.a = await api!.saveCover({ dataUrl: cvA.current.toDataURL('image/jpeg', 0.92), letra: 'a' }); capas.tempoMs = quadros[capaA].tempoMs }
      if (capaB >= 0 && cvB.current) capas.b = await api!.saveCover({ dataUrl: cvB.current.toDataURL('image/jpeg', 0.92), letra: 'b' })
      const r = await api!.send({ video, projeto: projetoDo(video), textos, redes: { ...cfg.redes, kwai: false }, opcoes: op, publicarEm: agendar ? new Date(agendar).toISOString() : '', capas })
      notify(agendar ? 'Agendamento enviado ao Make.' : 'Enviado ao Make.'); setHist(h => [r, ...h])
    })
  }

  return <div className="publish-tool">
    <div className="settings-card publish-status">
      <span className={st?.webhook ? 'ok' : 'bad'}>{st?.webhook ? <CheckCircle2 size={14}/> : <XCircle size={14}/>} Webhook do Make {st?.webhook ? 'configurado' : 'não configurado'}</span>
      <span className={st?.drive ? 'ok' : 'bad'}>{st?.drive ? <CheckCircle2 size={14}/> : <XCircle size={14}/>} Google Drive {st?.drive ? `: ${st.pastaDrive}` : 'não encontrado no computador'}</span>
      <button className="secondary-btn" onClick={() => void load()} disabled={!!busy}><RefreshCw size={13}/> Atualizar</button>
    </div>

    {/* 1. configuração (uma vez) */}
    <details className="settings-card" open={!st?.webhook}>
      <summary><strong>Configuração</strong> — webhook, redes e padrões de cada rede</summary>
      <label className="publish-label">Endereço do webhook do Make</label>
      <div className="api-key-field">
        <input type={shown ? 'text' : 'password'} value={hook} placeholder="https://hook.us2.make.com/..." onFocus={() => { if (hook === MASK) { setHook(''); setShown(true) } }} onChange={e => setHook(e.target.value)}/>
        {st?.webhook && <button className="api-key-eye" title={shown ? 'Esconder' : 'Revelar'} onClick={() => void run('eye', async () => { if (shown) { setHook(MASK); setShown(false) } else { setHook(await api.revealWebhook()); setShown(true) } })}>{shown ? <EyeOff size={14}/> : <Eye size={14}/>}</button>}
      </div>
      <div className="tools-send">
        <button className="primary-btn" disabled={!!busy || !hook || hook === MASK} onClick={() => void run('hook', async () => { await api.saveWebhook(hook); notify('Webhook salvo.'); await load() })}>Salvar</button>
        <button className="secondary-btn" disabled={!!busy || !st?.webhook} onClick={() => void run('test', async () => { const r = await api.test(); notify(r.message) })}>{busy === 'test' ? <Loader2 size={13} className="spin"/> : null} Testar</button>
        {st?.webhook && <button className="secondary-btn" disabled={!!busy} onClick={() => { if (confirm('Remover o webhook do Make deste computador?')) void run('rm', async () => { await api.removeWebhook(); await load() }) }}>Remover</button>}
      </div>
      {cfg && <>
        <label className="publish-label">Redes ligadas</label>
        <div className="publish-redes">{REDES.map(([k, n]) => <label key={k}><input type="checkbox" checked={cfg.redes[k]} onChange={e => setCfg({ ...cfg, redes: { ...cfg.redes, [k]: e.target.checked } })}/> {n}</label>)}</div>
        <label className="publish-label">Padrão de cada rede (dá para mudar em cada postagem)</label>
        <Opcoes v={pick(cfg)} on={o => setCfg({ ...cfg, ...o })} redes={cfg.redes}/>
        <div className="publish-grid">
          <label>Hashtags fixas do canal<input value={cfg.hashtags} onChange={e => setCfg({ ...cfg, hashtags: e.target.value })} placeholder="#historias #animacao"/></label>
          <label>Idioma dos textos<input value={cfg.idioma} onChange={e => setCfg({ ...cfg, idioma: e.target.value })}/></label>
          <label>Pasta do Google Drive (só se não achar sozinho)<input value={cfg.driveRaiz} onChange={e => setCfg({ ...cfg, driveRaiz: e.target.value })} placeholder="G:\Meu Drive"/></label>
        </div>
        <button className="primary-btn" disabled={!!busy} onClick={() => void run('cfg', async () => { setCfg(await api.saveConfig(cfg)); notify('Configurações salvas.'); await load() })}>Salvar configurações</button>
      </>}
    </details>

    {/* 2. publicar */}
    <div className="settings-card">
      <h3>Publicar um vídeo</h3>
      <div className="tools-search">
        <select value={video} onChange={e => trocarVideo(e.target.value)} disabled={!!busy}>
          <option value="">Escolha um vídeo pronto…</option>
          {video && !videos.some(v => v.path === video) && <option value={video}>{video.split(/[\\/]/).pop()}</option>}
          {videos.map(v => <option key={v.path} value={v.path}>{v.projeto} · {v.nome} · {v.tamanhoMB} MB · {quando(v.data)}</option>)}
        </select>
        <button className="secondary-btn" disabled={!!busy} onClick={() => void run('pick', async () => { const p = await api.pickVideo(); if (p) trocarVideo(p) })}><FolderOpen size={13}/> Outro arquivo</button>
      </div>
      <input className="publish-ideia" value={ideia} onChange={e => setIdeia(e.target.value)} placeholder="Pedido para a Miku (opcional): ex. foco em mistério, chamar para a parte 2…" maxLength={300} disabled={!!busy}/>
      <button className="primary-btn" disabled={!!busy || !video} onClick={() => void run('texts', async () => { const t = await api.texts({ video, projeto: projetoDo(video), ideia }); setTextos(t); setTxtA(t.capa?.texto || ''); setTxtB(t.capa?.textoB || ''); if (cfg) setOp(pick(cfg)) })}>{busy === 'texts' ? <><Loader2 size={13} className="spin"/> Escrevendo…</> : <><Sparkles size={13}/> Miku, escrever os textos</>}</button>

      {textos && cfg && op && <div className="publish-texts">
        {cfg.redes.youtube && <fieldset><legend>YouTube — título, descrição e tags</legend>
          <input value={textos.youtube.titulo} onChange={e => setT('youtube', 'titulo', e.target.value)} maxLength={100}/>
          <textarea rows={4} value={textos.youtube.descricao} onChange={e => setT('youtube', 'descricao', e.target.value)}/>
          <input value={textos.youtube.tags.join(', ')} onChange={e => setT('youtube', 'tags', e.target.value.split(',').map(x => x.trim()).filter(Boolean))} placeholder="tags separadas por vírgula"/>
        </fieldset>}
        {cfg.redes.instagram && <fieldset><legend>Instagram — legenda</legend><textarea rows={4} value={textos.instagram.legenda} onChange={e => setT('instagram', 'legenda', e.target.value)}/></fieldset>}
        {cfg.redes.facebook && <fieldset><legend>Facebook — texto</legend><textarea rows={3} value={textos.facebook.texto} onChange={e => setT('facebook', 'texto', e.target.value)}/></fieldset>}
        {cfg.redes.tiktok && <fieldset><legend>TikTok — legenda</legend><textarea rows={3} value={textos.tiktok.legenda} onChange={e => setT('tiktok', 'legenda', e.target.value)}/></fieldset>}
        {cfg.redes.kwai && <fieldset><legend>Kwai (postar à mão)</legend><textarea rows={3} value={textos.kwai.legenda} onChange={e => setT('kwai', 'legenda', e.target.value)}/>
          <button className="secondary-btn" onClick={() => void run('kwai', async () => { await api.kwai({ video, texto: textos.kwai.legenda }); notify('Texto copiado. A pasta do vídeo foi aberta: é só postar no Kwai.') })}><Copy size={13}/> Copiar texto e abrir a pasta</button>
        </fieldset>}

        {/* capas A/B */}
        <fieldset><legend>Capas (thumbnail) — A e B</legend>
          <p className="publish-note">Escolha 2 quadros do vídeo: o 1º clique é a capa A, o 2º é a capa B. A capa A vai para todas as redes (no TikTok, o momento do quadro vira a capa). A capa B fica salva no Drive para o teste A/B: o YouTube só faz esse teste pelo próprio YouTube Studio (Testar e comparar), não por automação.</p>
          {!quadros.length ? <button className="secondary-btn" disabled={!!busy} onClick={() => void run('frames', async () => setQuadros(await api.frames({ video })))}>{busy === 'frames' ? <><Loader2 size={13} className="spin"/> Tirando quadros…</> : <><ImageIcon size={13}/> Gerar opções de capa</>}</button>
            : <div className="publish-frames">{quadros.map((q, i) => <button key={q.file} className={i === capaA ? 'sel-a' : i === capaB ? 'sel-b' : ''} onClick={() => escolherQuadro(i)}><img src={q.dataUrl} alt=""/>{i === capaA ? <b>A</b> : i === capaB ? <b>B</b> : null}</button>)}</div>}
          {capaA >= 0 && <div className="publish-covers">
            <div><canvas ref={cvA}/><input value={txtA} onChange={e => setTxtA(e.target.value)} placeholder="Texto da capa A (vazio = sem texto)" maxLength={40}/></div>
            {capaB >= 0 && <div><canvas ref={cvB}/><input value={txtB} onChange={e => setTxtB(e.target.value)} placeholder="Texto da capa B" maxLength={40}/></div>}
          </div>}
        </fieldset>

        <details className="publish-thispost"><summary><strong>Opções desta postagem</strong> (IA, crianças, comentários, dueto…)</summary>
          <Opcoes v={op} on={setOp} redes={cfg.redes}/>
        </details>
        <label className="publish-inline">Agendar (opcional: vazio = publicar agora)<input type="datetime-local" value={agendar} onChange={e => setAgendar(e.target.value)}/></label>
        <div className="tools-send">
          <button className="primary-btn" disabled={!!busy} onClick={() => void publicar()}>{busy === 'send' ? <><Loader2 size={13} className="spin"/> Enviando…</> : <><Send size={13}/> {agendar ? 'Agendar nas redes' : 'Publicar nas redes'}</>}</button>
        </div>
      </div>}
    </div>

    {hist.length > 0 && <div className="settings-card"><h3>Últimas publicações</h3>
      {hist.slice(0, 10).map(h => <div className="setting-row publish-hist" key={h.id}><span><strong>{h.projeto || h.arquivo}</strong> · {quando(h.data)}</span><span>{Object.entries(h.resultado).map(([r, v]) => `${r}: ${v}`).join(' · ')}</span></div>)}
    </div>}

    {/* 3. guia do Make */}
    <details className="settings-card publish-guide">
      <summary><strong>Como montar o cenário no Make</strong> (uma vez só)</summary>
      <ol>
        <li>Instale o <b>Google Drive para computador</b> e entre na sua conta. O app usa a pasta <code>Meu Drive/ARISE CODE/Postagens</code> (vídeo e capas).</li>
        <li>No Make, crie um cenário novo. Primeiro módulo: <b>Webhooks → Custom webhook</b> → Add. Copie o endereço, cole aqui em Configuração, clique em <b>Salvar</b> e depois em <b>Testar</b> (o Make aprende todos os campos com o teste).</li>
        <li>Logo depois do webhook, ponha um <b>filtro</b>: <code>tipo</code> igual a <code>postagem</code> (assim o teste não posta nada).</li>
        <li><b>Ferramentas → Sleep</b> de 60 segundos: tempo para o Drive terminar de subir o vídeo e as capas.</li>
        <li><b>Google Drive → Search for files</b> na pasta <code>ARISE CODE/Postagens</code> com o nome igual a <code>video.arquivo</code>; depois <b>Download a file</b>. Faça o mesmo para <code>capas.a</code> (se não estiver vazio).</li>
        <li>Um <b>Router</b> com um caminho por rede; em cada caminho, filtro <code>redes.&lt;rede&gt;.ativo</code> = verdadeiro:
          <ul>
            <li><b>YouTube → Upload a video</b>: título, descrição, tags, visibilidade, <code>paraCriancas</code> ("made for kids"), <code>conteudoSintetico</code> ("altered or synthetic content"), idioma, <code>publicarEm</code> (agendamento; o vídeo sai privado e abre na hora marcada) e <code>notificar</code>. Depois <b>YouTube → Upload a thumbnail</b> com a capa A. Se algum campo não aparecer no módulo, use <b>YouTube → Make an API call</b>.</li>
            <li><b>Facebook Pages → Upload a video</b>: título, <code>texto</code>, capa A e <code>publicarEm</code> (agendamento).</li>
            <li><b>Instagram for Business → Create a Reel</b>: precisa de links públicos. Use <b>Google Drive → Share a file</b> (qualquer pessoa com o link) e o link <code>https://drive.google.com/uc?export=download&amp;id=</code> + ID para o vídeo e para a capa (cover). Legenda, <code>mostrarNoFeed</code> (share to feed) e <code>colaboradores</code>.</li>
            <li><b>TikTok</b>: módulo de publicar vídeo (se o seu Make tiver) com o arquivo, <code>legenda</code>, <code>privacidade</code>, <code>comentarios</code>/<code>dueto</code>/<code>costura</code> (desligar = disable), <code>conteudoIA</code> (is_aigc), <code>comercial</code> e <code>capaTempoMs</code> (momento da capa).</li>
          </ul></li>
        <li>(Opcional) No fim, <b>Webhooks → Webhook response</b> com um JSON como <code>{"{"}"youtube": "link do vídeo"{"}"}</code>: o app mostra a resposta em cada rede.</li>
        <li>Ligue o cenário (<b>ON</b>, executar imediatamente). Os nomes dos módulos podem variar um pouco no Make.</li>
      </ol>
    </details>
  </div>
}
