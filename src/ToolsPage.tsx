// v71f: aba FERRAMENTAS. Primeira ferramenta: Caçador de virais.
// Procura (API oficial do YouTube) → regras (>300 mil visualizações e short mais antigo do canal < 30 dias)
// → o usuário escolhe → a Miku escreve um roteiro NOVO → o usuário escolhe CODE, CURTAS ou SÉRIE.
import { Fragment, useEffect, useState } from 'react'
import PublishTool from './PublishTool'
import BatchEditTool from './BatchEditTool'
import VoicesPage from './VoicesPage'
import CharacterAnimTool from './CharacterAnimTool'
import { Search, Flame, Loader2, ArrowLeft, Code2, Film, Clapperboard, ExternalLink, Wrench, Sparkles, Play, Users, Pencil, Check, Share2, Bookmark, BookmarkCheck, Trash2, Layers, Mic, PersonStanding, RotateCw } from 'lucide-react'

type Story = { titulo: string; texto: string; fonte: string; original: { id: string; titulo: string; url: string } }
const PAISES: Array<[string, string]> = [['US', 'Estados Unidos'], ['BR', 'Brasil'], ['GB', 'Reino Unido'], ['CA', 'Canadá'], ['AU', 'Austrália'], ['IN', 'Índia'], ['MX', 'México'], ['ES', 'Espanha'], ['PT', 'Portugal'], ['DE', 'Alemanha'], ['FR', 'França'], ['JP', 'Japão'], ['KR', 'Coreia do Sul'], ['PH', 'Filipinas'], ['ID', 'Indonésia']]
const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n)
const dias = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86400000))
const clean = (e: unknown) => String((e as Error)?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }

export default function ToolsPage({ notify, onSend }: { notify: (m: string) => void; onSend: (destino: 'code' | 'curtas' | 'serie' | '2d', titulo: string, texto: string) => void }) {
  const api = window.ariseDesktop?.tools
  const [tool, setTool] = useState<'' | 'viral' | 'publicar' | 'massa' | 'vozes' | 'personagem'>(() => read('arise.tools.open', ''))
  const [pais, setPais] = useState(() => read('arise.tools.pais', 'US'))
  const [termo, setTermo] = useState('')
  // v71o: filtro dos resultados (muda na hora, sem gastar cota)
  const [filtro, setFiltro] = useState<'todos' | 'novos'>(() => read('arise.tools.filtro', 'todos'))
  const [busy, setBusy] = useState(''); const [result, setResult] = useState<ViralSearchResult | null>(() => read('arise.tools.viral', null))
  const [story, setStory] = useState<Story | null>(null)
  const [editando, setEditando] = useState(false) // v72s: editar o roteiro antes de levar para uma aba
  useEffect(() => { setEditando(false) }, [story?.original.id])
  const open = (t: '' | 'viral' | 'publicar' | 'massa' | 'vozes' | 'personagem') => { setTool(t); try { localStorage.setItem('arise.tools.open', JSON.stringify(t)) } catch {} }

  async function procurar() {
    if (!api) return
    setBusy('procurar'); setStory(null)
    try { localStorage.setItem('arise.tools.pais', JSON.stringify(pais)) } catch {}
    try { const r = await api.viralSearch({ pais, termo: termo.trim() }); setResult(r); try { localStorage.setItem('arise.tools.viral', JSON.stringify(r)) } catch {}; notify(r.resultados.length ? `${r.resultados.length} short(s) passaram nas regras.` : 'Nenhum short passou nas regras desta vez. Tente outro país ou um tema.') }
    catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function gerarDeNovo() { // v73d: o usuário não gostou do roteiro → outro, diferente do anterior
    if (!story) return
    const anterior = story, rotulo = 'refazer'
    setBusy(rotulo); setEditando(false)
    try { setStory(await api!.viralStory({ videoId: anterior.original.id, destino: 'code', anterior: anterior.texto })) } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function criar(v: ViralVideo) {
    setBusy(v.id); setStory(null)
    try { setStory(await api!.viralStory({ videoId: v.id, destino: 'code' })) } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }

  // v71q: virais salvos (só os dados e o roteiro; o vídeo não é baixado)
  const [salvos, setSalvos] = useState<ViralSaved[]>([]); const [verSalvos, setVerSalvos] = useState(false)
  useEffect(() => { api?.viralSaved().then(setSalvos).catch(() => {}) }, [])
  const salvo = (id: string) => salvos.find(x => x.id === id)
  async function salvar(v: Partial<ViralVideo> & { id: string }, roteiro?: { titulo: string; texto: string }) {
    setBusy('salvar-' + v.id)
    try { const it = await api!.viralSave({ video: v, roteiro }); setSalvos(l => [it, ...l.filter(x => x.id !== it.id)]); notify(roteiro ? 'Roteiro salvo junto com os dados do short.' : 'Short salvo (só os dados, sem baixar o vídeo).') }
    catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function remover(v: ViralSaved) {
    if (!window.confirm(`Tirar "${v.titulo}" dos salvos?`)) { window.ariseDesktop?.refocus?.(); return }
    window.ariseDesktop?.refocus?.()
    try { await api!.viralUnsave(v.id); setSalvos(l => l.filter(x => x.id !== v.id)) } catch (e) { notify(clean(e)) }
  }

  if (!api) return <div className="tools-page"><p>Esta aba só funciona no aplicativo.</p></div>
  if (!tool) return <div className="tools-page">
    <div className="page-heading"><div className="heading-icon"><Wrench/></div><div><h1>Ferramentas</h1><p>Ferramentas que ajudam a criar os vídeos.</p></div></div>
    <div className="tools-grid">
      <button className="tools-card" onClick={() => open('viral')}><span className="tools-card-icon"><Flame size={20}/></span><strong>Caçador de virais</strong><small>Acha shorts que estão estourando em canais novos e cria uma história nova inspirada neles.</small></button>
      <button className="tools-card" onClick={() => open('publicar')}><span className="tools-card-icon"><Share2 size={20}/></span><strong>Publicar nas redes</strong><small>Manda o vídeo pronto para YouTube, Instagram, Facebook e TikTok de uma vez (pelo Make), com o texto de cada rede escrito pela Miku.</small></button>
      <button className="tools-card" onClick={() => open('massa')}><span className="tools-card-icon"><Layers size={20}/></span><strong>Edição em massa</strong><small>Vídeos do computador com a personagem por cima, música de fundo e textos novos da Miku. Renderiza e envia vários de uma vez.</small></button>
      <button className="tools-card" onClick={() => open('vozes')}><span className="tools-card-icon"><Mic size={20}/></span><strong>Vozes</strong><small>Clonar uma voz (gravar ou enviar), testar e trocar a voz de uma narração.</small></button>
      <button className="tools-card" onClick={() => open('personagem')}><span className="tools-card-icon"><PersonStanding size={20}/></span><strong>Animar personagem</strong><small>Imagem do personagem vira camadas com esqueleto: pisca, fala, acena, anda. Gera vídeo com fundo verde e transparente.</small></button>
    </div>
  </div>

  if (tool === 'personagem') return <div className="tools-page">
    <button className="tools-back" onClick={() => open('')}><ArrowLeft size={14}/> Ferramentas</button>
    <div className="page-heading"><div className="heading-icon"><PersonStanding/></div><div><h1>Animar personagem</h1><p>A imagem vira camadas (See-Through), ganha esqueleto e movimentos prontos no editor, e sai em vídeo.</p></div></div>
    <CharacterAnimTool notify={notify}/>
  </div>

  if (tool === 'vozes') return <div className="tools-page">
    <button className="tools-back" onClick={() => open('')}><ArrowLeft size={14}/> Ferramentas</button>
    <VoicesPage notify={notify}/>
  </div>

  if (tool === 'massa') return <div className="tools-page">
    <button className="tools-back" onClick={() => open('')}><ArrowLeft size={14}/> Ferramentas</button>
    <div className="page-heading"><div className="heading-icon"><Layers/></div><div><h1>Edição em massa</h1><p>Personagem por cima, vídeo embaixo, música e textos novos. Vários vídeos de uma vez.</p></div></div>
    <BatchEditTool notify={notify}/>
  </div>

  if (tool === 'publicar') return <div className="tools-page">
    <button className="tools-back" onClick={() => open('')}><ArrowLeft size={14}/> Ferramentas</button>
    <div className="page-heading"><div className="heading-icon"><Share2/></div><div><h1>Publicar nas redes</h1><p>O vídeo vai para a sua pasta do Google Drive e o Make posta em cada rede, cada uma com o seu texto.</p></div></div>
    <PublishTool notify={notify}/>
  </div>

  return <div className="tools-page">
    <button className="tools-back" onClick={() => open('')}><ArrowLeft size={14}/> Ferramentas</button>
    <div className="page-heading"><div className="heading-icon"><Flame/></div><div><h1>Caçador de virais</h1><p>Shorts com mais de 300 mil visualizações de canais cujo short mais antigo tem menos de 30 dias.</p></div></div>

    <div className="settings-card tools-search">
      <select value={pais} onChange={e => setPais(e.target.value)} disabled={!!busy}>{PAISES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
      <select value={filtro} onChange={e => { const f = e.target.value as 'todos' | 'novos'; setFiltro(f); localStorage.setItem('arise.tools.filtro', JSON.stringify(f)) }} title="Quais canais mostrar"><option value="todos">Todos os canais</option><option value="novos">Só canais novos (menos de 30 dias)</option></select>
      <input value={termo} onChange={e => setTermo(e.target.value)} placeholder="Tema (opcional, em inglês: horror, prank, story...)" maxLength={80} disabled={!!busy} onKeyDown={e => { if (e.key === 'Enter') void procurar() }}/>
      <button className="primary-btn" onClick={() => void procurar()} disabled={!!busy}>{busy === 'procurar' ? <><Loader2 size={14} className="spin"/> Procurando…</> : <><Search size={14}/> Procurar</>}</button>
      <button className={verSalvos ? 'primary-btn' : 'secondary-btn'} onClick={() => setVerSalvos(s => !s)} title="Ver os shorts que você salvou"><Bookmark size={14}/> Salvos ({salvos.length})</button>
    </div>

    {story && <div className="settings-card tools-story">
      <div className="tools-story-head"><Sparkles size={16}/><div style={{ flex: 1 }}>{editando ? <input className="tools-story-title" value={story.titulo} onChange={e => setStory(s => s && { ...s, titulo: e.target.value })} maxLength={140} aria-label="Título do roteiro"/> : <h3>{story.titulo}</h3>}<p>Inspirado em: <a href={story.original.url} target="_blank" rel="noreferrer">{story.original.titulo} <ExternalLink size={10}/></a> · conteúdo: {story.fonte}</p></div></div>
      {editando ? <textarea className="tools-story-edit" value={story.texto} onChange={e => setStory(s => s && { ...s, texto: e.target.value })} aria-label="Texto do roteiro" autoFocus/> : <pre>{story.texto}</pre>}
      <div className="tools-send">
        <button className="secondary-btn" onClick={() => setEditando(v => !v)}>{editando ? <><Check size={14}/> Pronto</> : <><Pencil size={14}/> Editar roteiro</>}</button>
        <button className="secondary-btn" disabled={!!busy} onClick={() => void gerarDeNovo()} title="Escreve outro roteiro, diferente deste, a partir do mesmo vídeo">{busy === 'refazer' ? <><Loader2 size={14} className="spin"/> Gerando outro...</> : <><RotateCw size={14}/> Gerar novamente</>}</button>
        <span>Levar este roteiro para:</span>
        <button className="primary-btn" onClick={() => onSend('code', story.titulo, story.texto)}><Code2 size={14}/> CODE</button>
        <button className="primary-btn" onClick={() => onSend('curtas', story.titulo, story.texto)}><Film size={14}/> CURTAS</button>
        <button className="primary-btn" onClick={() => onSend('serie', story.titulo, story.texto)}><Clapperboard size={14}/> SÉRIE</button>
        <button className="primary-btn" onClick={() => onSend('2d', story.titulo, story.texto)}><Users size={14}/> 2D</button>
        <button className="secondary-btn" disabled={!!busy} onClick={() => void salvar(result?.resultados.find(x => x.id === story.original.id) || salvo(story.original.id) || { id: story.original.id, titulo: story.original.titulo }, { titulo: story.titulo, texto: story.texto })}><Bookmark size={14}/> {salvo(story.original.id)?.roteiro?.texto === story.texto ? 'Roteiro salvo' : 'Salvar roteiro'}</button>
        <button className="secondary-btn" onClick={() => { setStory(null); setEditando(false) }}>Fechar</button>
      </div>
    </div>}

    {verSalvos && <div className="settings-card">
      <h3>Salvos ({salvos.length})</h3>
      <p>Só os dados de cada short (link, título, canal, números, descrição e o roteiro criado). O vídeo não é baixado.</p>
      {salvos.length === 0 && <div className="setting-row"><span>Nada salvo ainda. Use o botão Salvar nos resultados.</span></div>}
      <div className="yt-grid">
      {salvos.map(v => <div className="yt-card" key={v.id}>
        <a className="yt-thumb" href={v.url} target="_blank" rel="noreferrer" title="Abrir no YouTube">
          <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy"/>
          {!!v.visualizacoes && <span className="yt-badge yt-views"><Play size={10} fill="currentColor"/> {fmt(v.visualizacoes)}</span>}
        </a>
        <div className="yt-info">
          <span className="yt-avatar">{((v.canal || '?').trim()[0] || '?').toUpperCase()}</span>
          <div>
            <strong title={v.titulo}>{v.titulo}</strong>
            <span>{v.canal}</span>
            <span>Salvo há {dias(v.salvoEm)} dias</span>
            {v.roteiro ? <span className="yt-new">Roteiro salvo: {v.roteiro.titulo}</span> : <span className="yt-old">Sem roteiro ainda</span>}
          </div>
        </div>
        {v.roteiro
          ? <button className="primary-btn yt-create" onClick={() => setStory({ titulo: v.roteiro!.titulo, texto: v.roteiro!.texto, fonte: 'roteiro salvo', original: { id: v.id, titulo: v.titulo, url: v.url } })}><Sparkles size={13}/> Ver roteiro</button>
          : <button className="primary-btn yt-create" onClick={() => void criar(v as ViralVideo)} disabled={!!busy}>{busy === v.id ? <><Loader2 size={13} className="spin"/> Escrevendo…</> : <><Sparkles size={13}/> Criar roteiro</>}</button>}
        <button className="secondary-btn yt-create" onClick={() => void remover(v)}><Trash2 size={13}/> Tirar dos salvos</button>
      </div>)}
      </div>
    </div>}

    {!verSalvos && result && (() => { const lista = filtro === 'novos' ? result.resultados.filter(v => v.canalNovo) : result.resultados; return <div className="settings-card">
      <h3>Resultados ({lista.length}) · {result.novos ?? 0} de canal novo</h3>
      <p>{result.analisados} shorts analisados · {result.acima300k} acima de 300 mil · {result.canais} canais conferidos · país {result.pais}</p>
      {lista.length === 0 && <div className="setting-row"><span>{filtro === 'novos' && result.resultados.length ? 'Nenhum de canal novo nesta busca. Escolha "Todos os canais" ou tente outro país/tema.' : 'Nenhum short passou de 300 mil visualizações. Tente outro país ou um tema.'}</span></div>}
      {/* v71g: cartões no estilo do YouTube (capa vertical do short, título, canal e visualizações) */}
      <div className="yt-grid">
      {lista.map((v, i) => <Fragment key={v.id}>{i > 0 && !v.canalNovo && lista[i - 1].canalNovo || i === 0 && !v.canalNovo ? <h4 className="yt-sep">Outros virais (canais que já postam há mais de 30 dias)</h4> : null}<div className="yt-card" key={v.id}>
        <a className="yt-thumb" href={v.url} target="_blank" rel="noreferrer" title="Abrir no YouTube">
          <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" onError={e => { if (v.miniatura) e.currentTarget.src = v.miniatura }}/>
          <span className="yt-badge yt-views"><Play size={10} fill="currentColor"/> {fmt(v.visualizacoes)}</span>
          <span className="yt-badge yt-time">{Math.floor(v.segundos / 60)}:{String(v.segundos % 60).padStart(2, '0')}</span>
        </a>
        <div className="yt-info">
          <span className="yt-avatar">{(v.canal.trim()[0] || '?').toUpperCase()}</span>
          <div>
            <strong title={v.titulo}>{v.titulo}</strong>
            <span>{v.canal}</span>
            <span>{fmt(v.visualizacoes)} visualizações · há {dias(v.publicado)} dias</span>
            {v.canalNovo ? <span className="yt-new">Canal novo · 1º short há {dias(v.primeiroVideoDoCanal)} dias</span> : <span className="yt-old">{v.canalGrande ? 'Canal grande (muitos vídeos)' : 'Canal antigo (mais de 30 dias)'}</span>}
          </div>
        </div>
        <button className="primary-btn yt-create" onClick={() => void criar(v)} disabled={!!busy}>{busy === v.id ? <><Loader2 size={13} className="spin"/> Escrevendo…</> : <><Sparkles size={13}/> Criar roteiro</>}</button>
        <button className="secondary-btn yt-create" onClick={() => void salvar(v)} disabled={!!busy || !!salvo(v.id)}>{salvo(v.id) ? <><BookmarkCheck size={13}/> Salvo</> : busy === 'salvar-' + v.id ? <><Loader2 size={13} className="spin"/> Salvando…</> : <><Bookmark size={13}/> Salvar</>}</button>
      </div></Fragment>)}
      </div>
    </div> })()}
  </div>
}
