// v71r: FERRAMENTAS → Edição em massa.
// Vídeos do computador → pose da personagem por cima → textos novos da Miku → música → render em lote → envio (Make).
import { useEffect, useMemo, useState } from 'react'
import { Upload, Sparkles, Clapperboard, Send, Loader2, Trash2, FolderOpen, X, Music, ImagePlus, CheckSquare, Square, Palette, Download } from 'lucide-react'
import ArtEditor from './ArtEditor'

const clean = (e: unknown) => String((e as Error)?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const STATUS: Record<BatchItem['status'], [string, string]> = { novo: ['Novo', 'st-novo'], textos: ['Textos prontos', 'st-textos'], pronto: ['Renderizado', 'st-pronto'], enviado: ['Enviado', 'st-enviado'], erro: ['Erro', 'st-erro'] }
const REDES: Array<[string, string]> = [['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['instagram', 'Instagram'], ['facebook', 'Facebook']]

/** Prévia da montagem (só desenho na tela; o vídeo de verdade sai no render). */
function Previa({ it, pose, cfg }: { it: BatchItem; pose?: string; cfg: BatchConfig }) {
  if (it.previa) return <div className="bm-preview"><img className="bm-prev-bg" style={{ filter: 'none', transform: 'none' }} src={it.previa} alt=""/></div>
  const topo = cfg.layout === 'topo'
  const lado = cfg.lado === 'esquerda' ? 'flex-start' : cfg.lado === 'direita' ? 'flex-end' : 'center'
  return <div className="bm-preview">
    <img className="bm-prev-bg" src={it.miniatura} alt=""/>
    <img className={topo ? 'bm-prev-video topo' : 'bm-prev-video'} style={topo ? { height: `${100 - cfg.tamanho + 3}%` } : undefined} src={it.miniatura} alt=""/>
    {pose && <div className={topo ? 'bm-prev-pose topo' : 'bm-prev-pose'} style={{ justifyContent: lado, height: `${cfg.tamanho}%`, ...(topo ? { top: 0 } : { bottom: '2%' }) }}><img src={pose} alt=""/></div>}
  </div>
}

export default function BatchEditTool({ notify }: { notify: (m: string) => void }) {
  const api = window.ariseDesktop?.batch
  const pub = window.ariseDesktop?.publish
  const [st, setSt] = useState<BatchState | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const [aberto, setAberto] = useState<string>('')
  const [editor, setEditor] = useState<string>('')
  const [busy, setBusy] = useState(''); const [prog, setProg] = useState('')
  const [redes, setRedes] = useState<Record<string, boolean>>({ tiktok: true })

  const load = async () => { if (!api) return; try { setSt(await api.state()) } catch (e) { notify(clean(e)) } }
  useEffect(() => { void load(); if (!api) return; return api.onProgress(p => setProg(p.id ? `Renderizando ${p.feito + 1} de ${p.total}: ${p.nome}` : '')) }, [])
  const items = st?.items || []
  const alvo = sel.length ? sel : items.map(x => x.id)
  const poseImg = useMemo(() => Object.fromEntries((st?.poses || []).map(p => [p.nome, p.imagem])), [st])
  const poseDe = (it: BatchItem) => it.pose === 'nenhuma' ? '' : it.pose !== 'auto' && poseImg[it.pose] ? poseImg[it.pose] : (st?.poses.length ? st.poses[items.indexOf(it) % st.poses.length].imagem : '')
  if (!api || !pub) return <p>Esta ferramenta só funciona no aplicativo.</p>

  const run = async (k: string, f: () => Promise<void>) => { setBusy(k); try { await f() } catch (e) { notify(clean(e)) } finally { setBusy(''); setProg(''); await load() } }
  const cfg = st?.config
  const setCfg = (p: Partial<BatchConfig>) => { if (!cfg) return; const n = { ...cfg, ...p }; setSt(s => s ? { ...s, config: n } : s); void api.saveConfig(n).catch(e => notify(clean(e))) }
  const setItem = (id: string, p: Partial<BatchItem>) => setSt(s => s ? { ...s, items: s.items.map(x => x.id === id ? { ...x, ...p } : x) } : s)
  const salvarItem = (id: string, p: Partial<BatchItem>) => { setItem(id, p); void api.update(id, p).catch(e => notify(clean(e))) }
  const toggle = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  async function enviar(ids: string[]) {
    const prontos = items.filter(x => ids.includes(x.id) && x.status === 'pronto' && x.saida)
    const quais = REDES.filter(([k]) => redes[k]).map(([, n]) => n)
    if (!prontos.length) { notify('Nenhum vídeo renderizado para enviar. Renderize primeiro.'); return }
    if (!quais.length) { notify('Marque pelo menos uma rede.'); return }
    if (!confirm(`Enviar ${prontos.length} vídeo(s) para: ${quais.join(', ')}?`)) { window.ariseDesktop?.refocus?.(); return }
    window.ariseDesktop?.refocus?.()
    await run('enviar', async () => {
      let ok = 0
      for (const [i, it] of prontos.entries()) {
        setProg(`Enviando ${i + 1} de ${prontos.length}: ${it.titulo || it.nome}`)
        const legenda = [it.titulo, it.descricao, it.hashtags].filter(Boolean).join('\n\n')
        const textos: PublishTexts = { youtube: { titulo: `${it.titulo || it.nome} #shorts`.slice(0, 100), descricao: [it.descricao, it.hashtags].filter(Boolean).join('\n\n'), tags: it.hashtags.split(/\s+/).map(t => t.replace(/^#/, '')).filter(Boolean).slice(0, 15) }, instagram: { legenda }, facebook: { texto: legenda }, tiktok: { legenda: [it.titulo, it.hashtags].filter(Boolean).join(' ') }, kwai: { legenda } }
        try { const r = await pub!.send({ video: it.saida, projeto: 'Edição em massa', textos, redes: { ...redes, kwai: false } }); await api!.markSent(it.id, r.resultado); ok++ }
        catch (e) { notify(`${it.titulo || it.nome}: ${clean(e)}`) }
      }
      notify(`${ok} de ${prontos.length} enviado(s) ao Make.`)
    })
  }

  // v73k: o que ainda não foi renderizado (ou mudou depois) é renderizado antes de baixar
  const baixar = (ids: string[]) => void run('baixar', async () => {
    const falta = items.filter(x => ids.includes(x.id) && x.status !== 'pronto' && x.status !== 'enviado').map(x => x.id)
    if (falta.length) { const feito = await api.render(falta); if (feito.falhas) notify(`${feito.falhas} vídeo(s) deram erro ao renderizar.`) }
    const r = await api.download(ids); if (r.salvo) notify(r.total && r.total > 1 ? `${r.total} vídeos salvos no zip.` : 'Vídeo salvo.')
  })
  const excluir = (ids: string[]) => {
    if (!ids.length) { notify('Marque os vídeos que quer excluir (quadradinho no canto do cartão).'); return }
    const ok = confirm(`Excluir ${ids.length} vídeo(s) daqui? Sai do lote e o vídeo editado é apagado. O vídeo original no seu computador continua onde está.`); window.ariseDesktop?.refocus?.()
    if (ok) void run('excluir', async () => { const r = await api.removeMany(ids); setSel(s => s.filter(x => !ids.includes(x))); notify(`${r.removidos} vídeo(s) excluído(s).`) })
  }
  const it = items.find(x => x.id === aberto)
  return <div className="batch-tool">
    {/* poses, música e montagem */}
    {cfg && <div className="settings-card">
      <h3>Personagem por cima</h3>
      <p>Poses da personagem em PNG com fundo transparente. Cada vídeo usa a pose escolhida no cartão ("Variar" = uma diferente para cada vídeo).</p>
      <div className="bm-poses">
        {st!.poses.map(p => <div className="bm-pose" key={p.nome} title={p.nome}><img src={p.imagem} alt=""/><span>{p.nome.replace(/\.(png|webp)$/i, '')}</span>
          <button title="Tirar esta pose" onClick={() => { if (confirm(`Tirar a pose "${p.nome}" da ferramenta?`)) { window.ariseDesktop?.refocus?.(); void run('pose', async () => { await api.removePose(p.nome) }) } else window.ariseDesktop?.refocus?.() }}><X size={11}/></button></div>)}
        <button className="bm-pose bm-add" onClick={() => void run('pose', async () => { const r = await api.addPoses(); if (r.adicionados) notify(`${r.adicionados} pose(s) adicionada(s).`) })} disabled={!!busy}><ImagePlus size={20}/><span>Adicionar PNG</span></button>
      </div>
      <div className="publish-grid">
        <label>Montagem<select value={cfg.layout} onChange={e => setCfg({ layout: e.target.value as BatchConfig['layout'] })}><option value="topo">Personagem em cima, vídeo embaixo</option><option value="canto">Vídeo inteiro, personagem no canto</option></select></label>
        <label>Lado da personagem<select value={cfg.lado} onChange={e => setCfg({ lado: e.target.value as BatchConfig['lado'] })}><option value="esquerda">Esquerda</option><option value="centro">Centro</option><option value="direita">Direita</option></select></label>
        <label>Tamanho da personagem: {cfg.tamanho}%<input type="range" min={20} max={60} value={cfg.tamanho} onChange={e => setCfg({ tamanho: +e.target.value })}/></label>
      </div>
      <h3>Música de fundo</h3>
      <div className="publish-grid">
        <label>Música<select value={cfg.musica} onChange={e => setCfg({ musica: e.target.value })}><option value="">Sem música</option>{st!.musicas.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
        <label>Volume da música: {cfg.volumeMusica}%<input type="range" min={0} max={60} value={cfg.volumeMusica} onChange={e => setCfg({ volumeMusica: +e.target.value })}/></label>
        <label>Hashtags fixas (vão em todos)<input value={cfg.hashtagsFixas} onChange={e => setCfg({ hashtagsFixas: e.target.value })} placeholder="#curiosidades"/></label>
      </div>
      <div className="tools-send">
        <label className="publish-chk"><input type="checkbox" checked={cfg.manterAudio} onChange={e => setCfg({ manterAudio: e.target.checked })}/> Manter o áudio original do vídeo</label>
        <button className="secondary-btn" disabled={!!busy} onClick={() => void run('mus', async () => { const r = await api.addMusicas(); if (r.adicionados) notify(`${r.adicionados} música(s) adicionada(s).`) })}><Music size={13}/> Adicionar música</button>
        {cfg.musica && <button className="secondary-btn" disabled={!!busy} onClick={() => { if (confirm(`Tirar a música "${cfg.musica}" da ferramenta?`)) { window.ariseDesktop?.refocus?.(); void run('mus', async () => { await api.removeMusica(cfg.musica); setCfg({ musica: '' }) }) } else window.ariseDesktop?.refocus?.() }}><Trash2 size={13}/> Tirar música</button>}
      </div>
    </div>}

    {/* lote */}
    <div className="settings-card">
      <h3>Vídeos ({items.length}){sel.length ? ` · ${sel.length} marcado(s)` : ''}</h3>
      <p>As ações valem para os marcados; sem nenhum marcado, valem para todos.</p>
      <div className="tools-send bm-actions">
        <button className="primary-btn" disabled={!!busy} onClick={() => void run('add', async () => { const r = await api.addVideos(); if (r.adicionados) notify(`${r.adicionados} vídeo(s) adicionado(s).`); if (r.erros.length) notify(r.erros.slice(0, 3).join(' · ')) })}><Upload size={13}/> Adicionar vídeos do computador</button>
        <button className="secondary-btn" disabled={!!busy || !items.length} onClick={() => void run('texts', async () => { const r = await api.texts(alvo); notify(`Textos novos em ${r.feitos} vídeo(s).`) })}>{busy === 'texts' ? <Loader2 size={13} className="spin"/> : <Sparkles size={13}/>} Miku, escrever textos</button>
        <button className="secondary-btn" disabled={!!busy || !items.length} onClick={() => void run('render', async () => { const r = await api.render(alvo); notify(`${r.prontos} pronto(s)${r.falhas ? `, ${r.falhas} com erro` : ''}.`) })}>{busy === 'render' ? <Loader2 size={13} className="spin"/> : <Clapperboard size={13}/>} Renderizar</button>
        <span className="bm-redes">{REDES.map(([k, n]) => <label key={k}><input type="checkbox" checked={!!redes[k]} onChange={e => setRedes(r => ({ ...r, [k]: e.target.checked }))}/> {n}</label>)}</span>
        <button className="primary-btn" disabled={!!busy || !items.length} onClick={() => void enviar(alvo)}>{busy === 'enviar' ? <Loader2 size={13} className="spin"/> : <Send size={13}/>} Enviar</button>
        <button className="secondary-btn" disabled={!!busy || !items.length} onClick={() => baixar(alvo)} title="Renderiza o que faltar e salva. 1 vídeo = arquivo normal; vários = um .zip">{busy === 'baixar' ? <Loader2 size={13} className="spin"/> : <Download size={13}/>} Baixar{sel.length ? ` (${sel.length})` : ' todos'}</button>
        <button className="secondary-btn danger-hover" disabled={!!busy || !items.length} onClick={() => excluir(sel)}><Trash2 size={13}/> Excluir marcados</button>
        {items.length > 0 && <button className="secondary-btn" onClick={() => setSel(s => s.length === items.length ? [] : items.map(x => x.id))}>{sel.length === items.length ? 'Desmarcar todos' : 'Marcar todos'}</button>}
      </div>
      {(prog || busy) && <p className="pending"><Loader2 size={12} className="spin"/> {prog || 'Trabalhando…'}</p>}
      {!items.length && <div className="setting-row"><span>Nenhum vídeo ainda. Clique em "Adicionar vídeos do computador".</span></div>}
      <div className="yt-grid">
        {items.map(v => <div className={`yt-card bm-card${sel.includes(v.id) ? ' bm-sel' : ''}`} key={v.id}>
          <button className="bm-check" onClick={() => toggle(v.id)} title="Marcar">{sel.includes(v.id) ? <CheckSquare size={16}/> : <Square size={16}/>}</button>
          <button className="yt-thumb bm-thumb" onClick={() => setEditor(v.id)} title="Editar a arte">
            {cfg ? <Previa it={v} pose={poseDe(v)} cfg={cfg}/> : <img src={v.miniatura} alt=""/>}
            <span className={`yt-badge bm-status ${STATUS[v.status][1]}`}>{STATUS[v.status][0]}</span>
            <span className="yt-badge yt-time">{Math.floor(v.segundos / 60)}:{String(Math.round(v.segundos % 60)).padStart(2, '0')}</span>
          </button>
          <div className="yt-info"><div>
            <strong title={v.titulo || v.tituloOriginal} onClick={() => setAberto(v.id)} className="bm-title">{v.titulo || v.tituloOriginal}</strong>
            <span>{v.hashtags || (v.titulo ? '' : 'sem textos novos ainda')}</span>
          </div>
          <span className="bm-card-acts"><button title="Baixar este vídeo" disabled={!!busy} onClick={() => baixar([v.id])}><Download size={14}/></button><button title="Excluir este vídeo" onClick={() => excluir([v.id])}><Trash2 size={14}/></button></span></div>
        </div>)}
      </div>
    </div>

    {editor && cfg && items.some(x => x.id === editor) && <ArtEditor items={items} id={editor} poses={st!.poses} musicas={st!.musicas} cfg={cfg} notify={notify} reload={load} onClose={() => setEditor('')} onSwitch={setEditor} onTexts={x => { setEditor(''); setAberto(x) }}/>}

    {/* cartão aberto */}
    {it && cfg && <div className="bm-modal" onClick={() => setAberto('')}>
      <div className="bm-modal-box" onClick={e => e.stopPropagation()}>
        <button className="bm-close" onClick={() => setAberto('')}><X size={16}/></button>
        <div className="bm-modal-grid">
          <div>
            <Previa it={it} pose={poseDe(it)} cfg={cfg}/>
            <small>{it.nome} · {it.segundos} s{it.temAudio ? '' : ' · sem áudio'}</small>
          </div>
          <div className="bm-fields">
            <span className={`bm-status-line ${STATUS[it.status][1]}`}>{STATUS[it.status][0]}{it.erro ? `: ${it.erro}` : ''}{it.resultado ? ` · ${Object.entries(it.resultado).map(([r, x]) => `${r}: ${x}`).join(' · ')}` : ''}</span>
            <label>Pose<select value={it.pose} onChange={e => salvarItem(it.id, { pose: e.target.value })}><option value="auto">Variar sozinho</option><option value="nenhuma">Sem personagem</option>{st!.poses.map(p => <option key={p.nome} value={p.nome}>{p.nome}</option>)}</select></label>
            <fieldset><legend>Como está hoje (a Miku parte daqui)</legend>
              <input value={it.tituloOriginal} onChange={e => setItem(it.id, { tituloOriginal: e.target.value })} onBlur={e => salvarItem(it.id, { tituloOriginal: e.target.value })} placeholder="Título atual"/>
              <textarea rows={3} value={it.descricaoOriginal} onChange={e => setItem(it.id, { descricaoOriginal: e.target.value })} onBlur={e => salvarItem(it.id, { descricaoOriginal: e.target.value })} placeholder="Descrição atual (cole aqui, opcional)"/>
            </fieldset>
            <fieldset><legend>Novo (vai na postagem)</legend>
              <input value={it.titulo} onChange={e => setItem(it.id, { titulo: e.target.value })} onBlur={e => salvarItem(it.id, { titulo: e.target.value })} placeholder="Título novo"/>
              <textarea rows={4} value={it.descricao} onChange={e => setItem(it.id, { descricao: e.target.value })} onBlur={e => salvarItem(it.id, { descricao: e.target.value })} placeholder="Descrição nova"/>
              <input value={it.hashtags} onChange={e => setItem(it.id, { hashtags: e.target.value })} onBlur={e => salvarItem(it.id, { hashtags: e.target.value })} placeholder="#hashtags"/>
            </fieldset>
            <div className="tools-send">
              <button className="primary-btn" onClick={() => { setAberto(''); setEditor(it.id) }}><Palette size={13}/> Editar arte</button>
              <button className="secondary-btn" disabled={!!busy} onClick={() => void run('texts', async () => { await api.texts([it.id]) })}><Sparkles size={13}/> Escrever só este</button>
              <button className="secondary-btn" disabled={!!busy} onClick={() => void run('render', async () => { await api.render([it.id]) })}><Clapperboard size={13}/> Renderizar só este</button>
              <button className="primary-btn" disabled={!!busy || it.status !== 'pronto'} onClick={() => void enviar([it.id])}><Send size={13}/> Enviar</button>
              {it.saida && <button className="secondary-btn" onClick={() => void api.show(it.saida)}><FolderOpen size={13}/> Mostrar na pasta</button>}
              {it.saida && <button className="secondary-btn" onClick={() => baixar([it.id])}><Download size={13}/> Baixar</button>}
              <button className="secondary-btn danger-hover" onClick={() => { setAberto(''); excluir([it.id]) }}><Trash2 size={13}/> Excluir</button>
            </div>
          </div>
        </div>
      </div>
    </div>}
  </div>
}
