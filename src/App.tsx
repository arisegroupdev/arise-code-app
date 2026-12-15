import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import LocalLibrary from './LocalLibrary'
import VoicesPage from './VoicesPage'
import ApiKeysCard from './ApiKeysCard'
import ToolsPage from './ToolsPage'
import AriseMotionScreen from './AriseMotionScreen'
import {
  Activity, Mic, Boxes, Wrench, Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, AudioLines,
  Bot, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Users, Code2,
  Command, Copy, Download, File, FileCode2, FileImage, FileText, Film, Folder, FolderOpen, Share2,
  Gauge, HardDrive, Image, Layers, LayoutDashboard, Lightbulb, ListVideo, ListFilter, Clock3,
  Menu, MessageSquare, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Paperclip,
  Pin, Plus, Search, Send, Settings, ShieldCheck, Sparkles, Terminal, Pencil,
  Trash2, WandSparkles, X, Zap, RotateCw, Save, FilePlus, FolderPlus, PanelRightClose, PanelRightOpen
} from 'lucide-react'

type Page = 'chat' | 'search' | 'projects' | 'project-detail' | 'artifacts' | 'settings' | 'motion' | 'vozes' | 'ferramentas'
type Project = { id: string; name: string; description: string; mode?: 'chat' | 'code' | 'serie' | 'curtas' | '2d' | 'unassigned'; pinned: boolean; updated: string; path?: string; instructions?: string; selectedSkillId?: string; system?: boolean }
type ChatAttachment = { id: string; name: string; path: string; mimeType: string; mediaType: 'image' | 'audio' | 'video' | 'document'; size: number; importedAt?: string }
type Message = { role: 'user' | 'assistant'; text: string; attachments?: ChatAttachment[] }
type ProjectSession = { id: string; projectId?: string; title: string; createdAt: string; updatedAt: string; messages: Message[] }
type CodeTaskArchive = { id: string; createdAt: string; messages: Message[] }
type FileProposal = { id: string; projectId: string; path: string; operation: 'create' | 'update'; content: string; summary: string; originalContent?: string; originalHash?: string }
type CommandProposal = { id: string; projectId: string; scope: 'project' | 'app'; scopeLabel: string; commandId: string; label: string; command: string; summary: string; risk: string; skillId?: string; scriptPath?: string }
type BibleProposal = { id: string; projectId: string; summary: string; updates: Record<string, string>; fields: string[] }

const initialProjects: Project[] = [
  { id: 'p1', name: 'Série de animação', description: 'Produção de episódios e personagens', pinned: true, updated: 'Hoje' },
  { id: 'p2', name: 'Meu canal', description: 'Identidade, roteiros e publicações', pinned: true, updated: 'Ontem' },
  { id: 'p3', name: 'Projeto experimental', description: 'Testes de linguagem visual', pinned: false, updated: '12 nov' }
]
const navItems: { id: Page; label: string; icon: typeof MessageSquare }[] = [
  { id: 'search', label: 'Procurar', icon: Search },
  { id: 'artifacts', label: 'Biblioteca', icon: Archive },
  { id: 'settings', label: 'Configurações', icon: Settings }
]

function readStorage<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback } catch { return fallback }
}


function renderInlineMarkdown(text: string): ReactNode[] {
  const normalized = text.replace(/\\([\\`*_{}\[\]()#+.!|>~-])/g, '$1')
  const parts = normalized.split(/(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g)
  return parts.map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>
    return part
  })
}

function MediaBlock({ projectId, path, label, kind, onOpenImage, onShareImage }: { projectId: string; path: string; label: string; kind: 'image' | 'audio' | 'video'; onOpenImage?: (src: string, label: string, projectId: string) => void; onShareImage?: (src: string, label: string) => void }) {
  const src = window.ariseDesktop?.media?.url(projectId, path) || ''
  if (!src) return <p className="media-unavailable">Mídia indisponível: {path}</p>
  if (kind === 'image') return <figure className="chat-media-image generated-image-card"><button type="button" className="generated-image-open" onClick={() => onOpenImage?.(src, label || path, projectId)} title="Visualizar imagem"><img src={src} alt={label || 'Imagem anexada'} loading="lazy"/></button><figcaption>{label || path}</figcaption><div className="generated-image-actions"><button type="button" onClick={() => onOpenImage?.(src, label || path, projectId)}><Pencil size={14}/> Editar</button><a href={src} download={label || path}><Download size={14}/> Baixar</a><button type="button" onClick={() => onShareImage?.(src, label || path)}><Share2 size={14}/> Compartilhar</button></div></figure>
  if (kind === 'audio') return <div className="chat-media-player audio"><div><AudioLines size={18}/><span>{label || path}</span></div><audio controls preload="metadata" src={src}/></div>
  return <div className="chat-media-player video"><div><Film size={18}/><span>{label || path}</span></div><video controls playsInline preload="metadata" src={src}/></div>
}

function AttachmentPreview({ projectId, attachment, compact = false, onOpenImage, onShareImage }: { projectId: string; attachment: ChatAttachment; compact?: boolean; onOpenImage?: (src: string, label: string, projectId: string) => void; onShareImage?: (src: string, label: string) => void }) {
  const src = window.ariseDesktop?.media?.url(projectId, attachment.path) || ''
  if (attachment.mediaType === 'image') return compact
    ? <div className="chat-attachment compact"><img src={src} alt={attachment.name}/><span>{attachment.name}</span></div>
    : <figure className="chat-media-image generated-image-card attachment-generated-image"><button type="button" className="generated-image-open" onClick={() => onOpenImage?.(src, attachment.name, projectId)} title="Visualizar imagem"><img src={src} alt={attachment.name} loading="lazy"/></button><figcaption>{attachment.name}</figcaption><div className="generated-image-actions"><button type="button" onClick={() => onOpenImage?.(src, attachment.name, projectId)}><Pencil size={14}/> Editar</button><a href={src} download={attachment.name}><Download size={14}/> Baixar</a><button type="button" onClick={() => onShareImage?.(src, attachment.name)}><Share2 size={14}/> Compartilhar</button></div></figure>
  if (attachment.mediaType === 'video') return <div className={`chat-attachment-player ${compact ? 'compact' : ''}`}><strong><Film size={14}/>{attachment.name}</strong><video controls playsInline preload="metadata" src={src}/></div>
  if (attachment.mediaType === 'audio') return <div className={`chat-attachment-player ${compact ? 'compact' : ''}`}><strong><AudioLines size={14}/>{attachment.name}</strong><audio controls preload="metadata" src={src}/></div>
  if (attachment.mimeType === 'application/pdf') return <div className={`chat-pdf-preview ${compact ? 'compact' : ''}`}><strong><FileText size={14}/>{attachment.name}</strong><iframe src={src} title={attachment.name}/><a href={src} download={attachment.name}>Baixar PDF</a></div>
  return <a className={`chat-attachment-document ${compact ? 'compact' : ''}`} href={src} download={attachment.name}><FileText size={15}/><span>{attachment.name}</span><small>{(attachment.size / 1024).toFixed(0)} KB · baixar</small></a>
}

function MarkdownContent({ text, projectId = '', onOpenImage, onShareImage }: { text: string; projectId?: string; onOpenImage?: (src: string, label: string, projectId: string) => void; onShareImage?: (src: string, label: string) => void }) {
  const source = text.replace(/(?:\s*svg){1,4}\s*$/i, '').replace(/\r\n/g, '\n')
  const lines = source.split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    // v6.6: imagem no meio da frase também aparece como prévia, não como texto
    // (o modelo às vezes escapa os colchetes/parênteses: !\[...\]\(...\) — desfaz antes de procurar)
    const lineU = line.replace(/\\([\[\]()!_*.\-])/g, '$1')
    const inlineImgs = [...lineU.matchAll(/!\[([^\]]*)\]\(([^)\s]+\.(?:png|jpe?g|webp|gif))\)/gi)]
    if (inlineImgs.length && !/^!\[[^\]]*\]\([^)]+\)$/.test(lineU.trim())) {
      const rest = lineU.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '').replace(/\s+/g, ' ').trim()
      if (rest) blocks.push(<p key={`p-img-${i}`}>{renderInlineMarkdown(rest)}</p>)
      inlineImgs.forEach((m, k) => blocks.push(<MediaBlock key={`media-${i}-${k}`} projectId={projectId} kind="image" label={m[1]} path={m[2]} onOpenImage={onOpenImage} onShareImage={onShareImage}/>))
      i++; continue
    }
    const imageMedia = lineU.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    const typedMedia = line.trim().match(/^\[(video|audio):\s*([^\]]*)\]\(([^)]+)\)$/i)
    const linkedMedia = line.trim().match(/^\[([^\]]*)\]\(([^)]+\.(?:mp4|mov|webm|mkv|avi|mp3|wav|m4a|aac|ogg|flac))\)$/i)
    if (imageMedia) { blocks.push(<MediaBlock key={`media-${i}`} projectId={projectId} kind="image" label={imageMedia[1]} path={imageMedia[2]} onOpenImage={onOpenImage} onShareImage={onShareImage}/>); i++; continue }
    if (typedMedia) { blocks.push(<MediaBlock key={`media-${i}`} projectId={projectId} kind={typedMedia[1].toLowerCase() as 'audio' | 'video'} label={typedMedia[2]} path={typedMedia[3]}/>); i++; continue }
    if (linkedMedia) { const ext = linkedMedia[2].split('.').pop()?.toLowerCase() || ''; const kind = ['mp4','mov','webm','mkv','avi'].includes(ext) ? 'video' : 'audio'; blocks.push(<MediaBlock key={`media-${i}`} projectId={projectId} kind={kind} label={linkedMedia[1]} path={linkedMedia[2]}/>); i++; continue }
    if (/^\s*```/.test(line)) {
      const language = line.trim().slice(3).trim()
      const code: string[] = []
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i++])
      if (i < lines.length) i++
      blocks.push(<pre className="md-code" key={`code-${i}`}><code data-language={language}>{code.join('\n')}</code></pre>)
      continue
    }
    if (/^\s*\|?.+\|.+\|?\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
      const cells = (value: string) => value.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
      const headers = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i])); i++ }
      blocks.push(<div className="md-table-wrap" key={`table-${i}`}><table className="md-table"><thead><tr>{headers.map((cell, n) => <th key={n}>{renderInlineMarkdown(cell)}</th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}>{headers.map((_, c) => <td key={c}>{renderInlineMarkdown(row[c] || '')}</td>)}</tr>)}</tbody></table></div>)
      continue
    }
    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/)
    if (heading) {
      const content = renderInlineMarkdown(heading[2])
      const level = heading[1].length
      blocks.push(level === 1 ? <h2 className="md-h1" key={i}>{content}</h2> : level === 2 ? <h3 className="md-h2" key={i}>{content}</h3> : <h4 className="md-h3" key={i}>{content}</h4>)
      i++; continue
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { items.push(<li key={i}>{renderInlineMarkdown(lines[i].replace(/^\s*[-*+]\s+/, ''))}</li>); i++ }
      blocks.push(<ul className="md-list" key={`ul-${i}`}>{items}</ul>); continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: ReactNode[] = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(<li key={i}>{renderInlineMarkdown(lines[i].replace(/^\s*\d+[.)]\s+/, ''))}</li>); i++ }
      blocks.push(<ol className="md-list" key={`ol-${i}`}>{items}</ol>); continue
    }
    const paragraph = [line.trim()]
    i++
    while (i < lines.length && lines[i].trim() && !/^\s*(```|#{1,3}\s|[-*+]\s|\d+[.)]\s)/.test(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1]))) paragraph.push(lines[i++].trim())
    blocks.push(<p className="md-paragraph" key={`p-${i}`}>{renderInlineMarkdown(paragraph.join(' '))}</p>)
  }
  return <div className="markdown-content">{blocks}</div>
}

function ActivityFeed({ events, current }: { events: Array<{ stage: string; detail: string; timestamp: number }>; current: { stage: string; detail: string } | null }) {
  const latest = events.slice(-7)
  const label = (stage: string) => ({ thinking: 'Pensando', analyzing: 'Analisando', creating: 'Criando', executing: 'Executando', verifying: 'Verificando', completed: 'Concluído', delegating: 'Delegando', specialist_completed: 'Especialista respondeu' } as Record<string, string>)[stage] || 'Trabalhando'
  return <div className="activity-feed" aria-live="polite">
    {latest.map((event, index) => <div className="activity-feed-item" key={`${event.timestamp}-${index}`}><span className={`activity-feed-dot ${event.stage === current?.stage ? 'active' : ''}`}/><span className="activity-feed-label">{label(event.stage)}</span><span className="activity-feed-detail">{event.detail}</span></div>)}
    {current && !latest.length && <div className="activity-feed-item"><span className="activity-feed-dot active"/><span className="activity-feed-label">{label(current.stage)}</span><span className="activity-feed-detail">{current.detail}</span></div>}
  </div>
}

// v6.6: progresso da produção — etapas do plano de geração com barra animada (deduzidas da atividade e dos jobs)
const PIPELINE_STEPS: Array<{ label: string; rx: RegExp }> = [
  { label: 'Roteiro', rx: /roteiro|hist[oó]ria|story|shots\.json|skill/i },
  { label: 'Plano', rx: /plano|estrutura|b[ií]blia|cen[aá]rio/i },
  { label: 'Cenas', rx: /scenes\.json|cena|cat[aá]logo|lugar/i },
  { label: 'Stills', rx: /still|quadro|folha|piloto|cast/i },
  { label: 'Voz', rx: /voz|narra[cç][aã]o|kokoro|voice/i },
  { label: 'Som', rx: /\bsom\b|m[uú]sica|sound|bed/i },
  { label: 'Render', rx: /render|mp4|v[ií]deo final/i },
  { label: 'Medidas', rx: /medida|valida|loudnorm|lufs/i },
]
type OverallProgress = { episode: string | null; percent: number; steps: Array<{ key: string; label: string; done: boolean }>; current?: string; running?: boolean; jobDetail?: string }
// mesmo visual de antes; a porcentagem agora é o TOTAL do vídeo (calculado pelo app a partir dos arquivos reais)
function ProductionProgress({ events, current, jobs, total }: { events: Array<{ stage: string; detail: string }>; current: { stage: string; detail: string } | null; jobs: any[]; total: OverallProgress | null }) {
  const texts = [...events.map(e => e.detail || ''), current?.detail || '', ...jobs.map(j => `${j.kind || ''} ${j.stage || ''} ${j.message || ''}`)]
  let step = 0
  texts.forEach(t => PIPELINE_STEPS.forEach((st, k) => { if (st.rx.test(t)) step = Math.max(step, k) }))
  const job = jobs.find(j => typeof j.progress === 'number')
  const jobPct = job ? Math.max(0, Math.min(100, Math.round(job.progress))) : null
  const map: Record<string, number> = { Roteiro: 0, Plano: 1, Cenas: 2, Stills: 3, 'Aprovação': 3, Voz: 4, Som: 5, Render: 6, Medidas: 7 }
  if (total && total.current && map[total.current] !== undefined) step = Math.max(step, map[total.current])
  const rawPct = total ? Math.max(0, Math.min(100, total.percent)) : Math.round(((step + (jobPct !== null ? jobPct / 100 : 0.35)) / PIPELINE_STEPS.length) * 100)
  // v71s: a porcentagem e a etapa NUNCA voltam durante o mesmo vídeo (antes pulava 50 → 48 → 32 quando um arquivo era refeito
  // ou a leitura falhava por um instante). Zera só ao trocar de episódio ou depois de 10 min parado.
  const key = total?.episode || '?'
  const prev = PROGRESS_MAX.get(key)
  const fresh = !prev || Date.now() - prev.at > 10 * 60 * 1000
  const pct = fresh ? rawPct : Math.max(prev.pct, rawPct)
  step = fresh ? step : Math.max(prev.step, step)
  PROGRESS_MAX.set(key, { pct, step, at: Date.now() })
  // v72e: a voz clonada sendo refeita depois do vídeo já ter passado dessa etapa → mostra "Refazendo: Voz" (antes ficava parado em 100%)
  const lastText = current?.detail || events[events.length - 1]?.detail || ''
  const vozFalas = [...events].reverse().find(e => /^Voz clonada: \d+ de \d+ falas/.test(e.detail || ''))?.detail
  const refazendo = step > 4 && /voz clonada|voice_clone|cloned_video_voice/i.test(lastText)
  if (refazendo) step = 4
  const detail = refazendo ? (vozFalas || 'Gerando a voz clonada no computador...') : jobs[0] ?`${jobs[0].stage || 'Processando'}${jobPct !== null ? ` · ${jobPct}%` : ''}${jobs[0].progressDetail ? ` · ${jobs[0].progressDetail.current}/${jobs[0].progressDetail.total}` : ''}` : (current?.detail || 'Pensando...')
  return <div className="production-progress" role="status" aria-live="polite">
    <div className="production-progress-head"><span className="production-progress-pulse"/><strong>{refazendo ? `Refazendo: ${PIPELINE_STEPS[step].label}` : `Etapa ${step + 1}/${PIPELINE_STEPS.length} · ${PIPELINE_STEPS[step].label}`}</strong><span>{refazendo ? 'refazendo' : `${pct}% do vídeo`}</span></div>
    <div className="production-progress-bar"><span style={{ width: `${pct}%` }}/><i/></div>
    <div className="production-progress-steps">{PIPELINE_STEPS.map((st, k) => <span key={st.label} className={k < step ? 'done' : k === step ? 'now' : ''}>{st.label}</span>)}</div>
    <p>{detail}</p>
  </div>
}
const PROGRESS_MAX = new Map<string, { pct: number; step: number; at: number }>()

// v6.6c: galeria ao vivo dos stills — cada quadro aparece assim que é gerado, com a frase da tomada embaixo
type LiveStill = { id: number; version: number; path: string; text: string; modifiedAt?: string }
function StillsLive({ projectId, episode, images, total, onOpenImage }: { projectId: string; episode: string; images: LiveStill[]; total: number; onOpenImage?: (src: string, label: string, projectId: string) => void }) {
  const latest = Object.values(images.reduce((acc: Record<number, LiveStill>, img) => { if (!acc[img.id] || img.version > acc[img.id].version) acc[img.id] = img; return acc }, {})).sort((a, b) => a.id - b.id)
  return <div className="stills-live">
    <div className="stills-live-head"><strong>Stills · {episode}</strong><span>{latest.length}{total ? ` de ${total}` : ''} prontos</span></div>
    <div className="stills-live-grid">{latest.map(img => {
      const rel = `video-production/animated-shorts/${String(img.path).replace(/\\/g, '/')}`
      const src = window.ariseDesktop?.media?.url(projectId, rel) || ''
      return <figure key={`${img.id}-${img.version}-${img.modifiedAt || ''}`} className="stills-live-item">
        <button type="button" onClick={() => src && onOpenImage?.(src, `Tomada ${img.id}: ${img.text}`, projectId)} title="Ampliar">{src ? <img src={src} alt={`Tomada ${img.id}`} loading="lazy"/> : null}</button>
        <figcaption><b>{img.id}</b> {img.text || '—'}</figcaption>
      </figure>
    })}</div>
  </div>
}

// v7: galeria do CURTA — uma imagem por frase, com a frase embaixo e o botão "refazer"
type CurtaImage = { n: number; frase: string; path: string | null; version: number }
function CurtasGallery({ projectId, busy, onOpenImage, notify }: { projectId: string; busy: boolean; onOpenImage?: (src: string, label: string, projectId: string) => void; notify: (t: string) => void }) {
  const [data, setData] = useState<{ running: boolean; total: number; images: CurtaImage[] } | null>(null)
  const [redoing, setRedoing] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    const tick = async () => { try { const r = await (window as any).ariseDesktop?.curtas?.listImages(projectId); if (alive) setData(r || null) } catch { /* ignora */ } }
    void tick()
    const timer = window.setInterval(() => { void tick() }, busy || data?.running ? 3000 : 8000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [projectId, busy, data?.running])
  if (!data || !data.total) return null
  const ready = data.images.filter(i => i.path).length
  const redo = async (n: number) => {
    const ajuste = window.prompt(`Refazer a imagem ${n}. O que deve mudar? (pode deixar em branco)`, '') ?? null
    if (ajuste === null) return
    setRedoing(n)
    try { await (window as any).ariseDesktop?.curtas?.redo(projectId, n, ajuste); notify(`Refazendo a imagem ${n}...`) } catch (e) { notify(`Não consegui refazer: ${(e as Error).message}`) } finally { setRedoing(null) }
  }
  return <div className="stills-live curtas-gallery">
    <div className="stills-live-head"><strong>Imagens do curta</strong><span>{ready} de {data.total} prontas{data.running ? ' · gerando…' : ''}</span></div>
    <div className="stills-live-grid">{data.images.map(img => {
      const src = img.path ? (window.ariseDesktop?.media?.url(projectId, img.path) || '') : ''
      return <figure key={`${img.n}-${img.version}`} className="stills-live-item">
        <button type="button" onClick={() => src && onOpenImage?.(src, `${img.n}: ${img.frase}`, projectId)} title="Ampliar">{src ? <img src={src} alt={`Imagem ${img.n}`} loading="lazy"/> : <span className="curtas-pending">{data.running ? 'gerando…' : 'pendente'}</span>}</button>
        <figcaption><b>{img.n}</b> {img.frase}</figcaption>
        {img.path && <button type="button" className="curtas-redo" disabled={redoing === img.n} onClick={() => void redo(img.n)}>{redoing === img.n ? 'Enviando…' : 'Refazer'}</button>}
      </figure>
    })}</div>
  </div>
}

export default function App() {
  const [page, setPage] = useState<Page>('chat')
  const [workMode, setWorkMode] = useState<'chat' | 'code'>('chat')
  const [selectedCodeTool, setSelectedCodeTool] = useState<string | null>(null)
  // v7: aba CURTAS (histórias em imagens com zoom lento, personagem canônico fixo)
  const [curtasMessages, setCurtasMessages] = useState<Message[]>([])
  const [codeWorkspaceTab, setCodeWorkspaceTab] = useState('Arquivos')
  const [codeWorkspaceOpen, setCodeWorkspaceOpen] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const codeAgentMessagesRef = useRef<HTMLDivElement>(null)
  const codeComposerRef = useRef<HTMLTextAreaElement>(null)
  const chatComposerRef = useRef<HTMLTextAreaElement>(null)
  const [codeCanScrollUp, setCodeCanScrollUp] = useState(false)
  const [codeCanScrollDown, setCodeCanScrollDown] = useState(false)
  const [codeMessages, setCodeMessages] = useState<Message[]>([])
  const [threeMessages, setThreeMessages] = useState<Message[]>([])
  const [serieMessages, setSerieMessages] = useState<Message[]>([])
  const [seriesOverview, setSeriesOverview] = useState<any | null>(null)
  const [canonOpen, setCanonOpen] = useState(false)
  const [canonTab, setCanonTab] = useState<'elenco' | 'biblioteca'>('elenco')
  const [codeBusy, setCodeBusy] = useState(false)
  const [agentActivity, setAgentActivity] = useState<{ mode: 'chat' | 'code'; stage: string; detail: string } | null>(null)
  const [activityEvents, setActivityEvents] = useState<Array<{ mode: 'chat' | 'code'; stage: string; detail: string; timestamp: number }>>([])
  const [chatVideoJobs, setChatVideoJobs] = useState<any[]>([])
  const [videoProgress, setVideoProgress] = useState<OverallProgress | null>(null)
  const [liveStills, setLiveStills] = useState<{ episode: string; images: LiveStill[]; total: number; approved: boolean } | null>(null)
  const [codeFilesRevision, setCodeFilesRevision] = useState(0)
  const skipCodeConversationSave = useRef(false)
  const pendingArchivedCodeTask = useRef<{ projectId: string; snapshot: CodeTaskArchive } | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarVisibleCount, setSidebarVisibleCount] = useState(30)
  const [rightRailOpen, setRightRailOpen] = useState(true)
  const [projects, setProjects] = useState<Project[]>(() => readStorage('arise.projects', initialProjects))
  const [editingProject, setEditingProject] = useState<string | null>(null)
  const [projectBusy, setProjectBusy] = useState(false)
  const [activeProject, setActiveProject] = useState('p1')
  const [composer, setComposer] = useState('')
  const [imageViewer, setImageViewer] = useState<{ src: string; label: string; projectId: string } | null>(null)
  const [imageEditPrompt, setImageEditPrompt] = useState('')
  const [chatToolsOpen, setChatToolsOpen] = useState(false)
  const [thinkingMode, setThinkingMode] = useState(false)
  const [chatWebSearch, setChatWebSearch] = useState(true)
  const [chatImageGeneration, setChatImageGeneration] = useState(true)
  const chatFileInputRef = useRef<HTMLInputElement>(null)
  const [pendingChatAttachments, setPendingChatAttachments] = useState<ChatAttachment[]>([])
  const [pendingCodeAttachments, setPendingCodeAttachments] = useState<ChatAttachment[]>([])
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }
  ])
  const chatBodyRef = useRef<HTMLDivElement>(null)
  const [canScrollUp, setCanScrollUp] = useState(false)
  const [canScrollDown, setCanScrollDown] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState('')
  const [projectSessions, setProjectSessions] = useState<ProjectSession[]>([])
  const [sessionBusy, setSessionBusy] = useState(false)
  const [modal, setModal] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [globalSearch, setGlobalSearch] = useState('')
  const [searchCategory, setSearchCategory] = useState('Todos')
  const [projectName, setProjectName] = useState('')
  const [projectDescription, setProjectDescription] = useState('')
  const [workspaceTab, setWorkspaceTab] = useState('Chat')
  const [searchTerm, setSearchTerm] = useState('')
  const [projectSort, setProjectSort] = useState('recentes')
  const [projectFilter, setProjectFilter] = useState('Todos')
  const [toast, setToast] = useState('')
  const [theme, setTheme] = useState('Escuro')
  const [language, setLanguage] = useState('Português')
  const [personalizationTab, setPersonalizationTab] = useState(() => { try { const v = localStorage.getItem('arise-settings-section') || ''; return SETTINGS_GROUPS.some(g => g.items.some(x => x.id === v)) ? v : 'Geral' } catch { return 'Geral' } })
  const [aiSettings, setAiSettings] = useState({ chat: { model: 'gpt-6-luna', reasoning: 'low' }, code: { model: 'gpt-6-luna', reasoning: 'medium' }, criacao: { direta: true, limite: 0.6 } as { direta: boolean; limite: number; mostrarCusto?: boolean }, gratis: '' })
  const [aiSettingsBusy, setAiSettingsBusy] = useState(false)
  const [aiConfigured, setAiConfigured] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [chatImageGenerating, setChatImageGenerating] = useState(false)
  const [chatImageProgress, setChatImageProgress] = useState(8)
  const [pendingProposals, setPendingProposals] = useState<FileProposal[]>([])
  const [pendingCommandProposals, setPendingCommandProposals] = useState<CommandProposal[]>([])
  const [pendingBibleProposals, setPendingBibleProposals] = useState<BibleProposal[]>([])
  const [proposalBusy, setProposalBusy] = useState<string | null>(null)
  const [expandedProject, setExpandedProject] = useState(true)
  const [detailExpanded, setDetailExpanded] = useState(false)
  const [editingInstructions, setEditingInstructions] = useState(false)
  const [instructionsDraft, setInstructionsDraft] = useState('')


  // v5.2: cada aba tem a sua barra lateral. SÉRIE lista só projetos de série (mode "serie") e projetos antigos
  // de código que já têm uma série começada; CODE lista só projetos de código.
  const sideKind: 'chat' | 'code' | 'serie' | 'curtas' | '2d' = workMode === 'chat' ? 'chat' : selectedCodeTool === 'serie' ? 'serie' : selectedCodeTool === 'curtas' ? 'curtas' : selectedCodeTool === '2d' ? '2d' : 'code'
  const isSeriesProject = (p: Project) => p.mode === 'serie' || (p.mode === 'code' && !p.system && (readStorage<Message[]>(`arise.serieMessages.${p.id}`, []).length > 0 || readStorage<unknown[]>(`arise.serieArchive.${p.id}`, []).length > 0))
  const modeProjects = sideKind === 'serie' ? projects.filter(isSeriesProject) : sideKind === 'curtas' ? projects.filter(p => p.mode === 'curtas') : sideKind === '2d' ? projects.filter(p => p.mode === '2d') : projects.filter(p => p.mode === workMode)
  const visibleModeProjects = modeProjects.filter(p => !p.system)
  const unassignedProjects = projects.filter(p => !p.mode || p.mode === 'unassigned')
  const currentProject = modeProjects.find(p => p.id === activeProject) ?? modeProjects.find(p => p.system) ?? modeProjects[0]
  // v72c: gasto da OpenAI deste projeto (estimado), atualizado ao trocar de projeto e quando a Miku termina
  const [projectCost, setProjectCost] = useState<{ total: number; porTipo: Record<string, number> } | null>(null)
  useEffect(() => {
    const costs = window.ariseDesktop?.costs
    if (!currentProject?.id || !costs) return
    let vivo = true
    const id = currentProject.id
    const ler = () => costs.project(id).then(c => { if (vivo) setProjectCost(c) }).catch(() => {})
    void ler()
    // v72v: enquanto a Miku trabalha, relê o gasto a cada 4 s (antes só atualizava quando ela terminava)
    const timer = codeBusy ? window.setInterval(() => void ler(), 4000) : 0
    return () => { vivo = false; if (timer) window.clearInterval(timer) }
  }, [currentProject?.id, codeBusy])
  const activeCodeMessages = selectedCodeTool === 'arise-three' ? threeMessages : selectedCodeTool === 'serie' ? serieMessages : selectedCodeTool === 'curtas' ? curtasMessages : codeMessages
  const activeChatSession = workMode === 'chat' ? projectSessions.find(session => session.id === activeSessionId) : undefined
  const activeChatProject = activeChatSession?.projectId ? projects.find(project => project.id === activeChatSession.projectId) : undefined
  const serieArchivedTalks = sideKind === 'serie'
    ? modeProjects.flatMap(project => {
        const archived = readStorage<CodeTaskArchive[]>(`arise.serieArchive.${project.id}`, [])
        return (Array.isArray(archived) ? archived : []).filter(snapshot => Array.isArray(snapshot.messages)).map(snapshot => ({ ...snapshot, projectId: project.id, projectName: project.name }))
      }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    : []
  const codeArchivedTasks = sideKind === 'code'
    ? modeProjects.flatMap(project => {
        const archived = readStorage<CodeTaskArchive[]>(`arise.codeArchive.${project.id}`, [])
        return (Array.isArray(archived) ? archived : [])
          .filter(snapshot => Array.isArray(snapshot.messages))
          .map(snapshot => ({ ...snapshot, projectId: project.id, projectName: project.name }))
      }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    : []
  const exportConversation = async (format: 'txt' | 'pdf') => {
    const selectedMessages = workMode === 'code' ? codeMessages : messages
    if (!selectedMessages.length) { notify('Esta conversa ainda não possui mensagens para exportar.'); setExportMenuOpen(false); return }
    const title = (projectSessions.find(session => session.id === activeSessionId)?.title || selectedMessages.find(message => message.role === 'user')?.text || currentProject?.name || 'Conversa ARISE CODE').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 70)
    const modeLabel = workMode === 'code' ? 'CODE' : 'CHAT'
    const dateLabel = new Date().toLocaleString('pt-BR')
    const transcript = selectedMessages.map((message, index) => `${index + 1}. ${message.role === 'user' ? 'USUÁRIO' : 'MIKU'}\n${message.text}`).join('\n\n' + '─'.repeat(56) + '\n\n')
    if (format === 'txt') {
      const content = `ARISE CODE — ${modeLabel}\nProjeto: ${currentProject?.name || 'Sem projeto'}\nExportado em: ${dateLabel}\n\n${'═'.repeat(56)}\n\n${transcript}\n`
      try {
        const result = await window.ariseDesktop?.exportTXT({ content, defaultName: `${title}-${modeLabel.toLowerCase()}` })
        if (result?.saved) notify('Conversa exportada em TXT.')
      } catch (error) { notify(`Falha ao exportar TXT: ${(error as Error).message}`) }
    } else {
      const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char))
      const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font:12px/1.65 Arial,sans-serif;color:#202124;margin:32px}h1{font-size:20px;margin:0 0 6px}header{border-bottom:2px solid #e87524;padding-bottom:14px;margin-bottom:22px}.meta{color:#666;font-size:10px}.message{white-space:pre-wrap;overflow-wrap:anywhere;padding:12px 14px;margin:0 0 14px;border:1px solid #ddd;border-radius:8px;break-inside:avoid}.role{font-size:9px;font-weight:bold;letter-spacing:.08em;color:#b65b1c;margin-bottom:6px}.assistant{background:#fafafa}.user{background:#fff8f1}footer{margin-top:28px;color:#777;font-size:9px}@page{margin:18mm}</style></head><body><header><h1>${escapeHtml(title)}</h1><div class="meta">ARISE CODE · ${modeLabel} · ${escapeHtml(currentProject?.name || 'Sem projeto')} · ${escapeHtml(dateLabel)}</div></header>${selectedMessages.map(message => `<section class="message ${message.role}"><div class="role">${message.role === 'user' ? 'USUÁRIO' : 'MIKU'}</div>${escapeHtml(message.text)}</section>`).join('')}<footer>Exportado pelo ARISE CODE</footer><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250))</script></body></html>`
      try {
        const result = await window.ariseDesktop?.exportPDF({ html, defaultName: `${title}-${modeLabel.toLowerCase()}` })
        if (result?.saved) notify('Conversa exportada em PDF.')
        else if (!result?.canceled) notify('Não foi possível exportar o PDF.')
      } catch (error) { notify(`Falha ao exportar PDF: ${(error as Error).message}`) }
    }
    setExportMenuOpen(false)
  }
  const shareImage = async (src: string, label: string) => {
    try {
      const response = await fetch(src)
      if (!response.ok) throw new Error('Não foi possível acessar a imagem.')
      const blob = await response.blob()
      const file = new globalThis.File([blob], label.split(/[\\/]/).pop() || 'imagem.png', { type: blob.type || 'image/png' })
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: label })
      } else if (navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ [file.type]: blob } )])
        notify('Imagem copiada. Agora você pode colá-la onde quiser.')
      } else {
        notify('Compartilhamento não disponível neste ambiente.')
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') notify(`Não foi possível compartilhar: ${(error as Error).message}`)
    }
  }
  const shareGeneratedImage = async () => {
    if (!imageViewer) return
    await shareImage(imageViewer.src, imageViewer.label)
  }
  const prepareImageEdit = () => {
    if (!imageViewer || !imageEditPrompt.trim()) return
    setComposer(`Edite esta imagem: ${imageEditPrompt.trim()}\nImagem de referência: ${imageViewer.label}`)
    setImageViewer(null)
    setImageEditPrompt('')
    chatComposerRef.current?.focus()
    notify('Pedido de edição preparado. Revise e envie no chat.')
  }
  const handleSidebarScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) setSidebarVisibleCount(count => Math.min(count + 30, Math.max(modeProjects.length, projectSessions.length, codeArchivedTasks.length)))
  }
  useEffect(() => { setSidebarVisibleCount(30) }, [workMode, activeProject])

  // Inicialização: abrir um rascunho novo no CHAT sem alterar sessões salvas.
  useEffect(() => {
    setWorkMode('chat')
    setPage('chat')
    setActiveSessionId('')
    setComposer('')
    setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
  }, [])

  useEffect(() => { localStorage.setItem('arise.projects', JSON.stringify(projects)) }, [projects])
  useEffect(() => { const unsubscribe = window.ariseDesktop?.ai.onActivity(activity => { setAgentActivity({ mode: activity.mode, stage: activity.stage, detail: activity.detail }); setActivityEvents(old => [...old.slice(-11), activity]) }); return () => unsubscribe?.() }, [])
  // v6.6c: acompanha os stills do episódio atual (a cada 3 s enquanto a Miku trabalha ou há job rodando)
  useEffect(() => {
    let mounted = true
    const ep = videoProgress?.episode
    const active = codeBusy || chatVideoJobs.length > 0
    if (!activeProject || workMode !== 'code' || !ep || !window.ariseDesktop?.video?.listStills) { setLiveStills(null); return }
    const tick = async () => {
      try { const r: any = await window.ariseDesktop!.video.listStills!(activeProject, 'animated-shorts', ep); if (mounted) setLiveStills({ episode: ep, images: Array.isArray(r?.images) ? r.images : [], total: Number(r?.total) || 0, approved: Boolean(r?.approved) }) } catch { if (mounted) setLiveStills(null) }
    }
    void tick()
    const timer = active ? window.setInterval(() => { void tick() }, 3000) : 0
    return () => { mounted = false; if (timer) window.clearInterval(timer) }
  }, [activeProject, workMode, videoProgress?.episode, codeBusy, chatVideoJobs.length])
  // v6.6: progresso total do vídeo do projeto (atualiza a cada 2 s no CODE)
  useEffect(() => {
    let mounted = true
    const tick = async () => {
      if (!activeProject || workMode !== 'code' || !window.ariseDesktop?.video?.overallProgress) { if (mounted) setVideoProgress(null); return }
      try { const p = await window.ariseDesktop.video.overallProgress(activeProject); if (mounted) setVideoProgress(p && p.episode ? p : null) } catch { if (mounted) setVideoProgress(null) }
    }
    void tick()
    const timer = window.setInterval(() => { void tick() }, 2000)
    return () => { mounted = false; window.clearInterval(timer) }
  }, [activeProject, workMode])
  useEffect(() => {
    let mounted = true
    const refreshChatVideoJobs = async () => {
      if (!activeProject || !window.ariseDesktop?.video?.listJobs) { if (mounted) setChatVideoJobs([]); return }
      try {
        const jobs = await window.ariseDesktop.video.listJobs(activeProject)
        const now = Date.now()
        const active = Array.isArray(jobs) ? jobs.filter((job: any) => {
          const status = String(job.status || '').toLowerCase()
          if (['queued', 'running', 'starting'].includes(status)) return true
          if (status === 'completed' && job.updatedAt) return now - new Date(job.updatedAt).getTime() < 8000
          return false
        }).slice(0, 3) : []
        if (mounted) setChatVideoJobs(active)
      } catch { if (mounted) setChatVideoJobs([]) }
    }
    void refreshChatVideoJobs()
    const timer = window.setInterval(() => { void refreshChatVideoJobs() }, 1500)
    return () => { mounted = false; window.clearInterval(timer) }
  }, [activeProject])
  useEffect(() => {
    let mounted = true
    window.ariseDesktop?.projects.load(readStorage<Project[]>('arise.projects', initialProjects))
      .then(async items => {
        if (!mounted) return
        setProjects(items)
        const modeItems = items.filter(p => p.mode === workMode)
        const selectedId = modeItems.some(p => p.id === activeProject) ? activeProject : (modeItems[0]?.id ?? '')
        setActiveProject(selectedId)
        if (selectedId && window.ariseDesktop?.sessions) {
          try {
            let sessions = await window.ariseDesktop.sessions.list(selectedId)
            if (mounted && sessions.length === 0) {
              const legacyMessages = readStorage<Message[]>('arise.messages', [])
              if (legacyMessages.length > 1) {
                const migrated = await window.ariseDesktop.sessions.create(selectedId)
                const saved = await window.ariseDesktop.sessions.save(selectedId, { ...migrated, title: String(legacyMessages.find(item => item.role === 'user')?.text || 'Conversa anterior').slice(0, 60), messages: legacyMessages })
                sessions = [saved]
              }
            }
            if (mounted) {
              setProjectSessions(sessions)
              setActiveSessionId('')
              setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
            }
          } catch (error) { if (mounted) notify(`Não foi possível restaurar a conversa: ${(error as Error).message}`) }
        }
      })
      .catch(error => { if (mounted) notify(`Não foi possível carregar os projetos: ${error.message}`) })
    return () => { mounted = false }
  }, [])
  useEffect(() => { localStorage.setItem('arise.messages', JSON.stringify(messages)) }, [messages])
  useEffect(() => {
    skipCodeConversationSave.current = true
    const pending = pendingArchivedCodeTask.current
    if (pending && pending.projectId === activeProject) {
      setCodeMessages(pending.snapshot.messages)
      pendingArchivedCodeTask.current = null
    } else {
      setCodeMessages(readStorage<Message[]>(`arise.codeMessages.${activeProject}`, []))
    }
  }, [activeProject])
  useEffect(() => {
    if (skipCodeConversationSave.current) { skipCodeConversationSave.current = false; return }
    if (activeProject && codeMessages.length) localStorage.setItem(`arise.codeMessages.${activeProject}`, JSON.stringify(codeMessages))
  }, [codeMessages, activeProject])
  useEffect(() => {
    if (selectedCodeTool !== 'arise-three') return
    if (activeProject && threeMessages.length) localStorage.setItem(`arise.threeMessages.${activeProject}`, JSON.stringify(threeMessages))
  }, [threeMessages, activeProject, selectedCodeTool])
  useEffect(() => {
    if (selectedCodeTool === 'arise-three' && activeProject) setThreeMessages(readStorage<Message[]>(`arise.threeMessages.${activeProject}`, []))
  }, [activeProject, selectedCodeTool])
  // v7: modo CURTAS: conversa própria por projeto
  useEffect(() => {
    if (selectedCodeTool !== 'curtas') return
    if (activeProject && curtasMessages.length) localStorage.setItem(`arise.curtasMessages.${activeProject}`, JSON.stringify(curtasMessages))
  }, [curtasMessages, activeProject, selectedCodeTool])
  useEffect(() => {
    if (selectedCodeTool === 'curtas' && activeProject) setCurtasMessages(readStorage<Message[]>(`arise.curtasMessages.${activeProject}`, []))
  }, [activeProject, selectedCodeTool])
  // modo SÉRIE: conversa própria por projeto + painel da bíblia da série
  useEffect(() => {
    if (selectedCodeTool !== 'serie') return
    if (activeProject && serieMessages.length) localStorage.setItem(`arise.serieMessages.${activeProject}`, JSON.stringify(serieMessages))
  }, [serieMessages, activeProject, selectedCodeTool])
  useEffect(() => {
    if (selectedCodeTool === 'serie' && activeProject) setSerieMessages(readStorage<Message[]>(`arise.serieMessages.${activeProject}`, []))
  }, [activeProject, selectedCodeTool])
  async function refreshSeries() {
    if (!activeProject || !(window as any).ariseDesktop?.series) { setSeriesOverview(null); return }
    try { setSeriesOverview(await (window as any).ariseDesktop.series.get(activeProject)) } catch { setSeriesOverview(null) }
  }
  useEffect(() => { if (selectedCodeTool === 'serie') void refreshSeries() }, [activeProject, selectedCodeTool, codeBusy])
  useEffect(() => {
    const element = chatBodyRef.current
    if (!element) return
    const frame = window.requestAnimationFrame(() => {
      const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight)
      // Pequenos excessos de altura não devem cortar o início da resposta logo abaixo das abas.
      // Só acompanha o final automaticamente quando há conteúdo realmente longo.
      element.scrollTo({ top: maxScroll > 64 ? element.scrollHeight : 0, behavior: 'smooth' })
      updateChatScrollButtons()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [messages, workspaceTab, page])

  useEffect(() => {
    const element = codeAgentMessagesRef.current
    if (!element) return
    const frame = window.requestAnimationFrame(() => {
      element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' })
      updateCodeChatScrollButtons()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [codeMessages, workMode, codeWorkspaceOpen])

  function updateCodeChatScrollButtons() {
    const element = codeAgentMessagesRef.current
    if (!element) return
    const maxScroll = element.scrollHeight - element.clientHeight
    setCodeCanScrollUp(maxScroll > 4 && element.scrollTop > 4)
    setCodeCanScrollDown(maxScroll > 4 && element.scrollTop < maxScroll - 4)
  }

  function moveCodeChatScroll(direction: 'up' | 'down') {
    const element = codeAgentMessagesRef.current
    if (!element) return
    element.scrollTo({ top: direction === 'down' ? element.scrollHeight : 0, behavior: 'smooth' }) // v72p: seta vai direto ao começo/fim da conversa
  }

  function updateChatScrollButtons() {
    const element = chatBodyRef.current
    if (!element) return
    const maxScroll = element.scrollHeight - element.clientHeight
    setCanScrollUp(maxScroll > 4 && element.scrollTop > 4)
    setCanScrollDown(maxScroll > 4 && element.scrollTop < maxScroll - 4)
  }

  function moveChatScroll(direction: 'up' | 'down') {
    const element = chatBodyRef.current
    if (!element) return
    element.scrollTo({ top: direction === 'down' ? element.scrollHeight : 0, behavior: 'smooth' }) // v72p: seta vai direto ao começo/fim da conversa
  }
  useEffect(() => {
    window.ariseDesktop?.ai.status().then(status => setAiConfigured(status.configured)).catch(() => setAiConfigured(false))
    window.ariseDesktop?.ai.settingsGet().then(settings => setAiSettings({ gratis: '', criacao: { direta: true, limite: 0.6 }, ...settings })).catch(() => {})
  }, [])
  async function saveAISettings() {
    if (!window.ariseDesktop?.ai || aiSettingsBusy) return
    setAiSettingsBusy(true)
    try { const saved = await window.ariseDesktop.ai.settingsSave(aiSettings); setAiSettings({ gratis: '', criacao: { direta: true, limite: 0.6 }, ...saved }); notify('Configurações salvas.') }
    catch (error) { notify(`Não foi possível salvar os modelos: ${(error as Error).message}`) }
    finally { setAiSettingsBusy(false) }
  }
  // v73n: escolher a IA direto no topo (salva na hora e vale para todas as abas)
  async function chooseBrain(gratis: string) {
    if (!window.ariseDesktop?.ai) return
    try {
      const saved = await window.ariseDesktop.ai.settingsSave({ ...(await window.ariseDesktop.ai.settingsGet()), gratis } as typeof aiSettings)
      setAiSettings(old => ({ ...old, gratis }))
      notify(gratis ? 'IA gratuita ligada. Imagens e vozes da OpenAI continuam pagas.' : 'Voltou para a Luna.')
    } catch (error) { notify(`Não foi possível trocar a IA: ${(error as Error).message}`) }
  }
  useEffect(() => {
    function handleGlobalKeys(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
      if (event.key === 'Escape') setSearchOpen(false)
    }
    window.addEventListener('keydown', handleGlobalKeys)
    return () => window.removeEventListener('keydown', handleGlobalKeys)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function notify(text: string) { setToast(text) }

  async function copyMessage(text: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const field = document.createElement('textarea')
        field.value = text
        field.style.position = 'fixed'
        field.style.opacity = '0'
        document.body.appendChild(field)
        field.select()
        const copied = document.execCommand('copy')
        field.remove()
        if (!copied) throw new Error('A cópia não foi autorizada pelo sistema.')
      }
      notify('Resposta copiada para a área de transferência.')
    } catch (error) {
      notify(`Não foi possível copiar a resposta: ${(error as Error).message}`)
    }
  }
  async function createProject() {
    if (!projectName.trim() || projectBusy) return
    setProjectBusy(true)
    try {
      const draft = { id: `p${Date.now()}`, name: projectName.trim(), description: projectDescription.trim() || (sideKind === 'serie' ? 'Série animada' : sideKind === 'curtas' ? 'Curta em imagens' : sideKind === '2d' ? 'Vídeo 2D' : 'Novo espaço de produção'), mode: sideKind === 'serie' ? 'serie' as const : sideKind === 'curtas' ? 'curtas' as const : sideKind === '2d' ? '2d' as const : workMode, pinned: true, updated: 'Agora', ...(workMode === 'code' && (sideKind === 'code' || sideKind === '2d') ? { selectedSkillId: 'animated-shorts' } : {}) }
      const item = window.ariseDesktop ? await window.ariseDesktop.projects.create(draft) : draft
      setProjects(old => [item, ...old])
      setActiveProject(item.id)
      if (sideKind === 'curtas') {
        setProjectName(''); setProjectDescription(''); setModal(false); setEditingProject(null)
        setCurtasMessages([]); setPage('chat'); setWorkspaceTab('Code')
        notify('Curta criado. Escolha o personagem canônico e mande o roteiro, uma frase por linha.')
        return
      }
      if (sideKind === '2d') {
        setProjectName(''); setProjectDescription(''); setModal(false); setEditingProject(null)
        setCodeMessages([]); setPage('chat'); setWorkspaceTab('Code')
        notify('Vídeo 2D criado. Mande a ideia ou o roteiro: a Miku escolhe os personagens do catálogo.')
        return
      }
      if (sideKind === 'serie') {
        setProjectName(''); setProjectDescription(''); setModal(false); setEditingProject(null)
        setSerieMessages([]); setPage('chat'); setWorkspaceTab('Code')
        notify('Série criada. Conte a ideia para a Miku: ela monta a bíblia, o elenco e os episódios.')
        return
      }
      setProjectName('')
      setProjectDescription('')
      setModal(false)
      setEditingProject(null)
      setPage('project-detail')
      setProjectSessions([])
      setWorkspaceTab('Chat')
      notify('Projeto criado no computador, com pasta e arquivos iniciais.')
    } catch (error) {
      notify(`Erro ao criar projeto: ${(error as Error).message}`)
    } finally { setProjectBusy(false) }
  }

  function openEditProject(project: Project) {
    setEditingProject(project.id)
    setProjectName(project.name)
    setProjectDescription(project.description)
    setModal(true)
  }

  async function saveProject() {
    if (!projectName.trim() || !editingProject || projectBusy) return
    setProjectBusy(true)
    try {
      const existing = projects.find(p => p.id === editingProject)
      if (!existing) return
      const updated = window.ariseDesktop
        ? await window.ariseDesktop.projects.update({ ...existing, name: projectName.trim(), description: projectDescription.trim() || 'Novo espaço de produção' })
        : { ...existing, name: projectName.trim(), description: projectDescription.trim() || 'Novo espaço de produção', updated: 'Agora' }
      setProjects(old => old.map(p => p.id === updated.id ? updated : p))
      setProjectName('')
      setProjectDescription('')
      setEditingProject(null)
      setModal(false)
      notify('Projeto atualizado e salvo no computador.')
    } catch (error) {
      notify(`Erro ao atualizar projeto: ${(error as Error).message}`)
    } finally { setProjectBusy(false) }
  }

  async function openProject(id: string) {
    const target = projects.find(project => project.id === id)
    if (target?.mode === 'serie') { void switchSeriesMode(id); return }
    if (target?.mode === 'code') { openCodeProject(id); return }
    setWorkMode('chat')
    setActiveProject(id)
    setActiveSessionId('')
    setDetailExpanded(false)
    setEditingInstructions(false)
    setWorkspaceTab('Chat')
    setPage('project-detail')
    const sessions = await loadProjectSessions(id)
    const latest = sessions[0]
    if (latest) {
      setActiveSessionId(latest.id)
      setMessages(latest.messages)
    } else {
      setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
    }
  }

  function openAriseThreeProject(id: string) {
    pendingArchivedCodeTask.current = null
    setSelectedCodeTool('arise-three')
    setWorkMode('code')
    setActiveProject(id)
    setThreeMessages(readStorage<Message[]>(`arise.threeMessages.${id}`, []))
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
    setWorkspaceTab('Code')
    setPage('chat')
  }

  function openCodeProject(id: string) {
    pendingArchivedCodeTask.current = null
    setSelectedCodeTool(null)
    setWorkMode('code')
    setActiveProject(id)
    setCodeMessages(readStorage<Message[]>(`arise.codeMessages.${id}`, []))
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
    setWorkspaceTab('Code')
    setPage('chat')
  }

  function openArchivedCodeTask(task: CodeTaskArchive & { projectId: string; projectName: string }) {
    setSelectedCodeTool(null)
    setWorkMode('code')
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
    setWorkspaceTab('Code')
    setPage('chat')
    if (activeProject === task.projectId) {
      skipCodeConversationSave.current = true
      setCodeMessages(task.messages)
    } else {
      pendingArchivedCodeTask.current = { projectId: task.projectId, snapshot: task }
      setActiveProject(task.projectId)
    }
    notify(`Tarefa anterior de ${task.projectName} restaurada.`)
  }

  function openArchivedSerieTalk(task: CodeTaskArchive & { projectId: string; projectName: string }) {
    // a conversa atual vai para o histórico e a escolhida volta a ser a conversa da série
    const archiveKey = `arise.serieArchive.${task.projectId}`
    const archive = readStorage<CodeTaskArchive[]>(archiveKey, []).filter(item => item.id !== task.id)
    const current = readStorage<Message[]>(`arise.serieMessages.${task.projectId}`, [])
    const next = current.length ? [{ id: `serie-${Date.now()}`, createdAt: new Date().toISOString(), messages: current }, ...archive] : archive
    localStorage.setItem(archiveKey, JSON.stringify(next.slice(0, 200)))
    localStorage.setItem(`arise.serieMessages.${task.projectId}`, JSON.stringify(task.messages))
    void switchSeriesMode(task.projectId)
    notify(`Conversa anterior de ${task.projectName} restaurada.`)
  }
  function openCanonFromSidebar(tab: 'elenco' | 'biblioteca') {
    if (!currentProject || !seriesOverview) { notify(currentProject ? 'Crie a série com a Miku primeiro (conte a ideia no chat).' : 'Escolha ou crie uma série primeiro.'); return }
    setCanonTab(tab); setCanonOpen(true); setPage('chat')
  }

  async function loadProjectSessions(id: string): Promise<ProjectSession[]> {
    if (!window.ariseDesktop?.sessions) { setProjectSessions([]); return [] }
    try {
      const sessions = await window.ariseDesktop.sessions.list(id)
      const ownedSessions = sessions.map(session => ({ ...session, projectId: id }))
      setProjectSessions(ownedSessions)
      return ownedSessions
    } catch (error) {
      notify(`Não foi possível carregar as conversas: ${(error as Error).message}`)
      return []
    }
  }

  async function createProjectSession() {
    if (!currentProject || sessionBusy) return
    setSessionBusy(true)
    try {
      if (!window.ariseDesktop?.sessions) { notify('As sessões persistentes estão disponíveis no aplicativo desktop.'); return }
      const created = await window.ariseDesktop.sessions.create(currentProject.id)
      const session = { ...created, projectId: currentProject.id }
      setProjectSessions(old => [session, ...old])
      setActiveSessionId(session.id)
      setMessages(session.messages)
      setComposer('')
      setWorkspaceTab('Chat')
      setPage('chat')
      notify('Nova conversa criada dentro deste projeto.')
    } catch (error) { notify(`Erro ao criar conversa: ${(error as Error).message}`) }
    finally { setSessionBusy(false) }
  }

  async function openProjectSession(session: ProjectSession) {
    const sessionProjectId = session.projectId || currentProject?.id
    if (!sessionProjectId) { notify('Não foi possível identificar o projeto desta conversa.'); return }
    setWorkMode('chat')
    setActiveProject(sessionProjectId)
    try {
      // Re-read the persisted record from the conversation's owning project.
      const latestSessions = await window.ariseDesktop?.sessions.list(sessionProjectId) ?? projectSessions
      const ownedSessions = latestSessions.map(item => ({ ...item, projectId: sessionProjectId }))
      setProjectSessions(ownedSessions)
      const latest = ownedSessions.find(item => item.id === session.id)
      if (!latest) { notify('Esta conversa não foi encontrada no projeto de origem. Atualizei a lista; tente abri-la novamente.'); return }
      setActiveSessionId(latest.id)
      setMessages(Array.isArray(latest.messages) ? latest.messages : [])
      setComposer('')
      setWorkspaceTab('Chat')
      setPage('chat')
    } catch (error) { notify(`Não foi possível abrir a conversa: ${(error as Error).message}`) }
  }

  async function renameProjectSession(session: ProjectSession) {
    const title = window.prompt('Novo nome para esta conversa:', session.title || 'Nova conversa')
    if (title === null) return
    const cleanTitle = title.trim().slice(0, 100)
    if (!cleanTitle) { notify('O nome da conversa não pode ficar vazio.'); return }
    const sessionProjectId = session.projectId || currentProject?.id
    if (!sessionProjectId || !window.ariseDesktop?.sessions) return
    try {
      const saved = await window.ariseDesktop.sessions.save(sessionProjectId, { ...session, title: cleanTitle })
      setProjectSessions(items => items.map(item => item.id === saved.id ? { ...saved, projectId: sessionProjectId } : item))
      notify('Conversa renomeada.')
    } catch (error) { notify(`Não foi possível renomear a conversa: ${(error as Error).message}`) }
  }

  async function deleteProjectSession(session: ProjectSession) {
    const sessionProjectId = session.projectId || currentProject?.id
    if (!sessionProjectId || !window.ariseDesktop?.sessions) return
    if (!window.confirm(`Excluir a conversa “${session.title || 'Nova conversa'}”? Esta ação não poderá ser desfeita.`)) return
    try {
      await window.ariseDesktop.sessions.delete(sessionProjectId, session.id)
      setProjectSessions(items => items.filter(item => item.id !== session.id))
      if (activeSessionId === session.id) {
        setActiveSessionId('')
        setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
        setComposer('')
      }
      notify('Conversa excluída.')
    } catch (error) { notify(`Não foi possível excluir a conversa: ${(error as Error).message}`) }
  }

  async function saveInstructions() {
    if (!currentProject || projectBusy) return
    setProjectBusy(true)
    try {
      const draft = { ...currentProject, instructions: instructionsDraft.trim() }
      const saved = window.ariseDesktop ? await window.ariseDesktop.projects.update(draft) : draft
      setProjects(old => old.map(p => p.id === saved.id ? saved : p))
      setEditingInstructions(false)
      notify('Instruções do projeto salvas.')
    } catch (error) { notify(`Erro ao salvar instruções: ${(error as Error).message}`) }
    finally { setProjectBusy(false) }
  }

  async function pickChatAttachments(target: 'chat' | 'code') {
    const projectId = currentProject?.id || activeProject
    if (!window.ariseDesktop?.attachments || !projectId) { notify('Selecione um projeto antes de anexar arquivos.'); return }
    try {
      const files = await window.ariseDesktop.attachments.pick(projectId)
      if (!files.length) return
      if (target === 'chat') setPendingChatAttachments(old => [...old, ...files].slice(0, 20))
      else setPendingCodeAttachments(old => [...old, ...files].slice(0, 20))
      notify(`${files.length} arquivo(s) importado(s) para o projeto e pronto(s) para anexar.`)
    } catch (error) { notify(`Falha ao importar anexos: ${(error as Error).message}`) }
  }

  async function importDroppedAttachments(target: 'chat' | 'code', files: FileList | File[]) {
    const projectId = currentProject?.id || activeProject
    if (!window.ariseDesktop?.attachments || !projectId) return
    try {
      const imported = await window.ariseDesktop.attachments.importDropped(projectId, Array.from(files))
      if (target === 'chat') setPendingChatAttachments(old => [...old, ...imported].slice(0, 20))
      else setPendingCodeAttachments(old => [...old, ...imported].slice(0, 20))
      notify(`${imported.length} arquivo(s) importado(s).`)
    } catch (error) { notify(`Falha ao importar arquivos arrastados: ${(error as Error).message}`) }
  }

  async function sendMessage() {
    const text = composer.trim()
    if ((!text && !pendingChatAttachments.length) || aiBusy) return
    const finalText = thinkingMode ? `Responda com raciocínio cuidadoso, análise aprofundada e verificação de premissas.

${text}` : text
    if (!aiConfigured) { notify('Importe sua chave OPENAI_API_KEY em Configurações > Chaves de API antes de conversar.'); setPage('settings'); setPersonalizationTab('Chaves de API'); return }
    const projectId = activeChatSession?.projectId || currentProject?.id || ''
    const chatProject = activeChatProject || currentProject
    if (!projectId) { notify('O espaço de conversas ainda está sendo inicializado. Feche e abra novamente o CHAT; nenhum histórico foi alterado.'); return }
    let sessionId = activeSessionId
    let sessionCreated: ProjectSession | null = null
    if (!sessionId && projectId && window.ariseDesktop?.sessions) {
      try {
        sessionCreated = { ...(await window.ariseDesktop.sessions.create(projectId)), projectId }
        sessionId = sessionCreated.id
        setActiveSessionId(sessionId)
        setProjectSessions(old => [sessionCreated!, ...old.filter(item => item.id !== sessionCreated!.id)])
      } catch (error) {
        notify(`Não foi possível iniciar o histórico desta conversa: ${(error as Error).message}`)
        return
      }
    }
    const attachments = pendingChatAttachments
    const userMessages = [...messages, { role: 'user' as const, text: finalText || 'Analise os arquivos anexados.', ...(attachments.length ? { attachments } : {}) }]
    setMessages(userMessages)
    setPendingChatAttachments([])
    setComposer('')
    if (chatComposerRef.current) chatComposerRef.current.style.height = '28px'
    const imageRequest = chatImageGeneration && /\b(gere|gerar|crie|criar|produza|produzir|desenhe|desenhar|ilustre|ilustrar)\b.{0,90}\b(imagem|ilustra[cç][aã]o|arte|desenho|foto)\b|\b(imagem|ilustra[cç][aã]o|arte|desenho)\b.{0,90}\b(gere|gerar|crie|criar|produza|produzir|desenhe|desenhar)\b/i.test(text)
    setChatImageGenerating(imageRequest)
    setChatImageProgress(8)
    setAiBusy(true)
    const imageProgressTimer = imageRequest ? window.setInterval(() => setChatImageProgress(value => Math.min(92, value + (value < 35 ? 4 : value < 70 ? 2 : 1))), 900) : null
    setActivityEvents([])
    setAgentActivity({ mode: 'chat', stage: 'thinking', detail: 'Pensando na solicitação...' })
    try {
      const result = await window.ariseDesktop!.ai.chat({
        projectId,
        messages: userMessages,
        projectName: chatProject?.name || 'Projeto sem nome',
        projectDescription: chatProject?.description || '',
        projectInstructions: chatProject?.instructions || '',
        mode: 'chat',
        capabilities: { webSearch: chatWebSearch, imageGeneration: chatImageGeneration }
      })
      const nextMessages = [...userMessages, { role: 'assistant' as const, text: result.text, ...(result.attachments?.length ? { attachments: result.attachments } : {}) }]
      setMessages(nextMessages)
      if (result.pendingProposals?.length) setPendingProposals(old => [...old, ...result.pendingProposals!])
      if (result.pendingCommandProposals?.length) setPendingCommandProposals(old => [...old, ...result.pendingCommandProposals!])
      if (result.pendingBibleProposals?.length) setPendingBibleProposals(old => [...old, ...result.pendingBibleProposals!])
      if (sessionId && projectId && window.ariseDesktop?.sessions) {
        const existing = projectSessions.find(item => item.id === sessionId) || sessionCreated
        const saved = await window.ariseDesktop.sessions.save(projectId, { id: sessionId, title: existing?.title === 'Nova conversa' ? finalText.slice(0, 60) : (existing?.title || finalText.slice(0, 60)), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), messages: nextMessages })
        setProjectSessions(old => [{ ...saved, projectId }, ...old.filter(item => item.id !== saved.id)])
      }
    } catch (error) {
      const errorMessage = (error as Error).message || 'Erro desconhecido ao consultar a OpenAI.'
      const nextMessages = [...userMessages, { role: 'assistant' as const, text: `Não consegui concluir a solicitação. ${errorMessage}` }]
      setMessages(nextMessages)
      if (sessionId && projectId && window.ariseDesktop?.sessions) {
        try {
          const existing = projectSessions.find(item => item.id === sessionId) || sessionCreated
          const saved = await window.ariseDesktop.sessions.save(projectId, { id: sessionId, title: existing?.title === 'Nova conversa' ? text.slice(0, 60) : (existing?.title || text.slice(0, 60)), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), messages: nextMessages })
          setProjectSessions(old => [{ ...saved, projectId }, ...old.filter(item => item.id !== saved.id)])
        } catch { /* mantém a mensagem de erro visível */ }
      }
    } finally { if (imageProgressTimer !== null) window.clearInterval(imageProgressTimer); setChatImageGenerating(false); setAiBusy(false); setAgentActivity(null) }
  }

  function openGivemotionTool() {
    if (codeMessages.length) {
      const archiveKey = `arise.codeArchive.${activeProject}`
      const archive = readStorage<Array<{ id: string; createdAt: string; messages: Message[] }>>(archiveKey, [])
      localStorage.setItem(archiveKey, JSON.stringify([{ id: `tool-${Date.now()}`, createdAt: new Date().toISOString(), messages: codeMessages }, ...archive].slice(0, 100)))
    }
    skipCodeConversationSave.current = true
    setSelectedCodeTool('givemotion')
    setWorkMode('code')
    setPage('chat')
    setCodeMessages([{ role: 'assistant', text: '**givemotion · ferramenta de vídeo**\n\nEste chat está conectado diretamente ao motor givemotion. Não usarei Skills neste modo. Vou verificar a instalação e pedir somente os dados essenciais para criar seu vídeo. O motor cria motion graphics por HTML/CSS/JavaScript e renderiza localmente; não gera imagens/filmagens por IA.' }])
    setCodeWorkspaceOpen(false)
    setCodeWorkspaceTab('Arquivos')
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
  }

  async function sendCodeMessage() {
    const text = codeComposerRef.current?.value.trim() ?? ''
    if ((!text && !pendingCodeAttachments.length) || codeBusy) return
    if (!aiConfigured) { notify('Importe sua chave OPENAI_API_KEY em Configurações > Chaves de API antes de conversar.'); setWorkMode('chat'); setPage('settings'); setPersonalizationTab('Chaves de API'); return }
    const attachments = pendingCodeAttachments
    const currentConversation = selectedCodeTool === 'arise-three' ? threeMessages : selectedCodeTool === 'serie' ? serieMessages : selectedCodeTool === 'curtas' ? curtasMessages : codeMessages
    const userMessages = [...currentConversation, { role: 'user' as const, text: text || 'Analise os arquivos anexados.', ...(attachments.length ? { attachments } : {}) }]
    if (selectedCodeTool === 'arise-three') setThreeMessages(userMessages)
    else if (selectedCodeTool === 'serie') setSerieMessages(userMessages)
    else if (selectedCodeTool === 'curtas') setCurtasMessages(userMessages)
    else setCodeMessages(userMessages)
    setPendingCodeAttachments([])
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
    setCodeBusy(true)
    setActivityEvents([])
    setAgentActivity({ mode: 'code', stage: 'thinking', detail: 'Pensando na solicitação...' })
    try {
      const result = await window.ariseDesktop!.ai.chat({ projectId: currentProject?.id || '', messages: userMessages, projectName: currentProject?.name || 'Projeto sem nome', projectDescription: currentProject?.description || '', projectInstructions: currentProject?.instructions || '', mode: 'code', ...(selectedCodeTool === 'givemotion' ? { toolMode: 'givemotion' } : selectedCodeTool === 'arise-three' ? { toolMode: 'arise-three' } : selectedCodeTool === 'serie' ? { toolMode: 'serie' } : selectedCodeTool === 'curtas' ? { toolMode: 'curtas' } : selectedCodeTool === '2d' ? { toolMode: '2d' } : {}) })
      const assistantMessages = [...userMessages, { role: 'assistant' as const, text: result.text }]
      if (selectedCodeTool === 'arise-three') setThreeMessages(assistantMessages)
      else if (selectedCodeTool === 'serie') setSerieMessages(assistantMessages)
      else if (selectedCodeTool === 'curtas') setCurtasMessages(assistantMessages)
      else setCodeMessages(assistantMessages)
      if (result.pendingProposals?.length) setPendingProposals(old => [...old, ...result.pendingProposals!])
      if (result.pendingCommandProposals?.length) setPendingCommandProposals(old => [...old, ...result.pendingCommandProposals!])
      if (result.pendingBibleProposals?.length) setPendingBibleProposals(old => [...old, ...result.pendingBibleProposals!])
    } catch (error) {
      const failedMessages = [...userMessages, { role: 'assistant' as const, text: `Não consegui concluir a solicitação. ${(error as Error).message || 'Erro desconhecido.'}` }]
      if (selectedCodeTool === 'arise-three') setThreeMessages(failedMessages)
      else if (selectedCodeTool === 'serie') setSerieMessages(failedMessages)
      else if (selectedCodeTool === 'curtas') setCurtasMessages(failedMessages)
      else setCodeMessages(failedMessages)
    }
    finally { setCodeBusy(false); setAgentActivity(null) }
  }

  async function approveFileProposal(proposal: FileProposal) {
    if (!window.ariseDesktop?.agent) return
    setProposalBusy(proposal.id)
    try {
      const saved = await window.ariseDesktop.agent.applyProposal(proposal.projectId, { path: proposal.path, operation: proposal.operation, content: proposal.content, originalHash: proposal.originalHash })
      setPendingProposals(old => old.filter(item => item.id !== proposal.id))
      const actionLabel = proposal.operation === 'create' ? 'criado' : 'atualizado'
      const confirmation = `✅ **Arquivo ${actionLabel} com sucesso**\n\n\`${saved.path}\` foi ${actionLabel} no projeto após sua autorização.`
      const nextMessages = [...messages, { role: 'assistant' as const, text: confirmation }]
      setMessages(nextMessages)
      if (workMode === 'code') setCodeMessages(old => [...old, { role: 'assistant', text: confirmation }])
      setCodeFilesRevision(value => value + 1)
      if (activeSessionId && currentProject?.id === proposal.projectId && window.ariseDesktop?.sessions) {
        try {
          const existing = projectSessions.find(item => item.id === activeSessionId)
          const savedSession = await window.ariseDesktop.sessions.save(proposal.projectId, { id: activeSessionId, title: existing?.title || 'Conversa', createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), messages: nextMessages })
          setProjectSessions(old => [savedSession, ...old.filter(item => item.id !== savedSession.id)])
        } catch { /* a confirmação permanece visível nesta conversa */ }
      }
      notify(`Salvo com sucesso: ${saved.path}`)
    } catch (error) { notify(`Falha ao salvar: ${(error as Error).message}`) }
    finally { setProposalBusy(null) }
  }

  async function approveCommandProposal(proposal: CommandProposal) {
    if (!window.ariseDesktop?.agent?.runApprovedCommand) return
    setProposalBusy(proposal.id)
    try {
      const result = await window.ariseDesktop.agent.runApprovedCommand(proposal.projectId, { commandId: proposal.commandId, scope: proposal.scope, skillId: proposal.skillId, scriptPath: proposal.scriptPath })
      setPendingCommandProposals(old => old.filter(item => item.id !== proposal.id))
      const status = result.success ? 'concluído com sucesso' : result.timedOut ? 'interrompido por tempo limite' : `finalizado com código ${result.exitCode ?? 'indisponível'}`
      const output = [result.stdout ? `\n\nSaída:\n\n\`\`\`text\n${result.stdout}\n\`\`\`` : '', result.stderr ? `\n\nErros/avisos:\n\n\`\`\`text\n${result.stderr}\n\`\`\`` : ''].join('')
      const confirmation = `**Execução: ${result.command}**\n\nStatus: ${status}.\n\n${result.note || ''}${output}`
      const nextMessages = [...messages, { role: 'assistant' as const, text: confirmation }]
      setMessages(nextMessages)
      if (workMode === 'code') setCodeMessages(old => [...old, { role: 'assistant', text: confirmation }])
      setCodeFilesRevision(value => value + 1)
      if (activeSessionId && currentProject?.id === proposal.projectId && window.ariseDesktop?.sessions) {
        try {
          const existing = projectSessions.find(item => item.id === activeSessionId)
          const savedSession = await window.ariseDesktop.sessions.save(proposal.projectId, { id: activeSessionId, title: existing?.title || 'Conversa', createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(), messages: nextMessages })
          setProjectSessions(old => [savedSession, ...old.filter(item => item.id !== savedSession.id)])
        } catch { /* resultado permanece visível nesta conversa */ }
      }
      notify(result.success ? `Comando concluído: ${result.command}` : `Comando finalizado: ${result.command}`)
    } catch (error) { notify(`Falha na execução: ${(error as Error).message}`) }
    finally { setProposalBusy(null) }
  }

  function rejectCommandProposal(id: string) {
    setPendingCommandProposals(old => old.filter(item => item.id !== id))
    notify('Comando recusado. Nada foi executado.')
  }

  function rejectFileProposal(id: string) {
    setPendingProposals(old => old.filter(item => item.id !== id))
    notify('Proposta descartada. Nenhum arquivo foi alterado.')
  }

  async function approveBibleProposal(proposal: BibleProposal) {
    if (!window.ariseDesktop?.memory) return
    setProposalBusy(proposal.id)
    try {
      await window.ariseDesktop.memory.applyBibleProposal({ projectId: proposal.projectId, updates: proposal.updates })
      setPendingBibleProposals(old => old.filter(item => item.id !== proposal.id))
      const confirmation = `✅ **Bíblia do projeto atualizada**\n\n${proposal.fields.join(', ')} foram sincronizados com o SQLite e BIBLIA.md após sua aprovação.`
      if (currentProject?.id === proposal.projectId) {
        if (workMode === 'code') setCodeMessages(old => [...old, { role: 'assistant', text: confirmation }])
        else setMessages(old => [...old, { role: 'assistant', text: confirmation }])
      }
      notify('Bíblia atualizada e sincronizada após aprovação.')
    } catch (error) { notify(`Não foi possível atualizar a Bíblia: ${(error as Error).message}`) }
    finally { setProposalBusy(null) }
  }

  function rejectBibleProposal(id: string) {
    setPendingBibleProposals(old => old.filter(item => item.id !== id))
    notify('Proposta da Bíblia recusada. Nenhuma informação foi salva.')
  }

  async function importOpenAIKey() {
    try {
      const result = await window.ariseDesktop?.ai.importEnv()
      if (result?.imported) { setAiConfigured(true); notify('Chave OpenAI importada e armazenada com criptografia do sistema.') }
    } catch (error) { notify(`Não foi possível importar a chave: ${(error as Error).message}`) }
  }

  async function togglePin(id: string) {
    const project = projects.find(p => p.id === id)
    if (!project) return
    const updated = { ...project, pinned: !project.pinned, updated: 'Agora' }
    try {
      const saved = window.ariseDesktop ? await window.ariseDesktop.projects.update(updated) : updated
      setProjects(old => old.map(p => p.id === id ? saved : p))
    } catch (error) { notify(`Erro ao atualizar projeto: ${(error as Error).message}`) }
  }

  // v71f: Caçador de virais → cria o projeto na aba escolhida e manda o roteiro para a Miku (processo normal)
  const pendingAutoSend = useRef<{ projectId: string; text: string } | null>(null)
  async function sendToolStory(destino: 'code' | 'curtas' | 'serie' | '2d', titulo: string, texto: string) {
    if (!window.ariseDesktop) return
    try {
      const draft = { id: `p${Date.now()}`, name: titulo.trim().slice(0, 60) || 'História viral', description: destino === 'serie' ? 'Série animada' : destino === 'curtas' ? 'Curta em imagens' : destino === '2d' ? 'Vídeo 2D' : 'Novo espaço de produção', mode: destino, pinned: true, updated: 'Agora', ...(destino === 'code' || destino === '2d' ? { selectedSkillId: 'animated-shorts' } : {}) }
      const item = await window.ariseDesktop.projects.create(draft)
      await window.ariseDesktop.tools?.publishText?.(item.id, texto).catch(() => null) // v72b: título + descrição + hashtags em publicacao.txt
      setProjects(old => [item, ...old])
      setSelectedCodeTool(destino === 'code' ? null : destino)
      setWorkMode('code'); setPage('chat'); setWorkspaceTab('Code'); setActiveProject(item.id)
      if (destino === 'curtas') setCurtasMessages([]); else if (destino === 'serie') setSerieMessages([]); else setCodeMessages([])
      pendingAutoSend.current = { projectId: item.id, text: `Roteiro criado pelo Caçador de virais (história ORIGINAL, só inspirada no raciocínio de um short viral). Faça o vídeo com ele seguindo o processo normal: primeiro me pergunte qual voz usar e crie a voz, depois o visual e o render.${/^PERSONAGENS:/m.test(texto) ? ' A ficha PERSONAGENS e LUGARES abaixo manda: monte o elenco com exatamente esses personagens (cada um diferente dos outros; crie os que não existirem no catálogo) e um fundo novo para cada lugar.' : ''}\n\n${texto}` }
    } catch (error) { notify(`Não consegui criar o projeto: ${(error as Error).message}`) }
  }
  useEffect(() => {
    const p = pendingAutoSend.current
    if (!p || page !== 'chat' || workMode !== 'code' || currentProject?.id !== p.projectId || !codeComposerRef.current || codeBusy) return
    pendingAutoSend.current = null
    codeComposerRef.current.value = p.text
    void sendCodeMessage()
  })

  async function switchWorkMode(mode: 'chat' | 'code') {
    setSelectedCodeTool(null)
    setWorkMode(mode)
    setPage('chat')
    const nextProject = projects.find(project => project.mode === mode)
    if (!nextProject) {
      setActiveProject('')
      setProjectSessions([])
      setActiveSessionId('')
      if (mode === 'chat') setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
      else setCodeMessages([])
      return
    }
    setActiveProject(nextProject.id)
    if (mode === 'chat') {
      await loadProjectSessions(nextProject.id)
      setActiveSessionId('')
      setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }])
      setComposer('')
    } else {
      setCodeMessages([])
      if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
    }
  }

  async function switchSeriesMode(projectId?: string) {
    const seriesList = projects.filter(isSeriesProject)
    const target = (projectId ? projects.find(project => project.id === projectId) : undefined) || seriesList.find(project => project.id === activeProject) || seriesList[0]
    setSelectedCodeTool('serie')
    if (!target) {
      // nenhuma série ainda: a aba abre vazia e já pede o nome da primeira série
      setWorkMode('code'); setPage('chat'); setWorkspaceTab('Code'); setActiveProject(''); setSerieMessages([])
      setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true)
      return
    }
    setWorkMode('code')
    setPage('chat')
    setWorkspaceTab('Code')
    pendingArchivedCodeTask.current = null
    setActiveProject(target.id)
    setSerieMessages(readStorage<Message[]>(`arise.serieMessages.${target.id}`, []))
  }

  // v71k: abre a aba 2D (lista só projetos 2D; a conversa é a do CODE de cada projeto)
  async function switch2DMode(projectId?: string) {
    const list = projects.filter(p => p.mode === '2d')
    const target = (projectId ? projects.find(project => project.id === projectId) : undefined) || list.find(project => project.id === activeProject) || list[0]
    setSelectedCodeTool('2d')
    setWorkMode('code'); setPage('chat'); setWorkspaceTab('Code')
    if (!target) { setActiveProject(''); setCodeMessages([]); setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true); return }
    setActiveProject(target.id)
  }

  // v7: abre a aba CURTAS (lista só projetos de curtas)
  async function switchCurtasMode(projectId?: string) {
    const list = projects.filter(p => p.mode === 'curtas')
    const target = (projectId ? projects.find(project => project.id === projectId) : undefined) || list.find(project => project.id === activeProject) || list[0]
    setSelectedCodeTool('curtas')
    setWorkMode('code'); setPage('chat'); setWorkspaceTab('Code')
    if (!target) { setActiveProject(''); setCurtasMessages([]); setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true); return }
    setActiveProject(target.id)
    setCurtasMessages(readStorage<Message[]>(`arise.curtasMessages.${target.id}`, []))
  }

  async function switchAriseThreeMode() {
    const target = projects.find(project => project.id === activeProject) || projects.find(project => project.mode === 'code') || projects.find(project => !project.system)
    if (!target) {
      notify('Crie um projeto primeiro para salvar a galeria ARISE THREE.')
      setPage('projects')
      return
    }
    setSelectedCodeTool('arise-three')
    setWorkMode('code')
    setPage('chat')
    setWorkspaceTab('Code')
    pendingArchivedCodeTask.current = null
    setCodeWorkspaceOpen(true)
    setActiveProject(target.id)
    if (target.mode !== 'code') {
      try {
        const updated = { ...target, mode: 'code' as const, updated: 'Agora' }
        const saved = window.ariseDesktop ? await window.ariseDesktop.projects.update(updated) : updated
        setProjects(old => old.map(project => project.id === target.id ? saved : project))
      } catch (error) {
        notify(`Não foi possível abrir o projeto no ARISE THREE: ${(error as Error).message}`)
        setSelectedCodeTool(null)
        return
      }
    }
    setThreeMessages(readStorage<Message[]>(`arise.threeMessages.${target.id}`, []))
    if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
  }

  async function classifyProject(id: string, mode: 'chat' | 'code') {
    const project = projects.find(item => item.id === id)
    if (!project) return
    try {
      const updated = { ...project, mode, updated: 'Agora' }
      const saved = window.ariseDesktop ? await window.ariseDesktop.projects.update(updated) : updated
      setProjects(old => old.map(item => item.id === id ? saved : item))
      if (mode === workMode) { setActiveProject(id); if (mode === 'chat') { const sessions = await loadProjectSessions(id); if (sessions[0]) { setActiveSessionId(sessions[0].id); setMessages(sessions[0].messages) } else { setActiveSessionId(''); setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }]) } } else setCodeMessages(readStorage<Message[]>(`arise.codeMessages.${id}`, [])) }
      else if (activeProject === id) setActiveProject(projects.find(item => item.id !== id && item.mode === workMode)?.id ?? '')
      notify(`Projeto "${project.name}" classificado no ${mode.toUpperCase()}.`)
    } catch (error) { notify(`Não foi possível classificar o projeto: ${(error as Error).message}`) }
  }

  async function deleteProject(id: string) {
    const project = projects.find(p => p.id === id)
    if (!project) return
    if (!window.confirm(`Excluir o projeto "${project.name}" e sua pasta local? Esta ação não pode ser desfeita.`)) return
    try {
      if (window.ariseDesktop) await window.ariseDesktop.projects.delete(id)
      const next = projects.filter(p => p.id !== id)
      setProjects(next)
      if (activeProject === id) setActiveProject(next[0]?.id ?? '')
      notify('Projeto e pasta local excluídos.')
    } catch (error) { notify(`Erro ao excluir projeto: ${(error as Error).message}`) }
  }

  const filteredProjects = useMemo(() => {
    const matching = projects.filter(p => !p.system && `${p.name} ${p.description}`.toLowerCase().includes(searchTerm.toLowerCase()))
    return matching
  }, [projects, searchTerm])

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
      <div className="brand-row">
        <div className="brand-mark"><img src="./saturn.svg" alt="Saturn" /></div>
        {sidebarOpen && <div className="brand-name">ARISE <b>CODE</b><span>VIDEO DEVELOPMENT ENVIRONMENT</span></div>}
        <button className="icon-btn sidebar-toggle" title="Recolher menu" onClick={() => setSidebarOpen(!sidebarOpen)}>{sidebarOpen ? <PanelLeftClose size={17}/> : <PanelLeftOpen size={17}/>}</button>
      </div>
      <button className="new-chat" onClick={() => {
        if (workMode === 'code') {
          if (selectedCodeTool === 'serie') {
            const previous = readStorage<Message[]>(`arise.serieMessages.${activeProject}`, serieMessages)
            if (previous.length) {
              const archiveKey = `arise.serieArchive.${activeProject}`
              const archive = readStorage<Array<{ id: string; createdAt: string; messages: Message[] }>>(archiveKey, [])
              localStorage.setItem(archiveKey, JSON.stringify([{ id: `serie-${Date.now()}`, createdAt: new Date().toISOString(), messages: previous }, ...archive].slice(0, 200)))
            }
            setSerieMessages([])
            if (activeProject) localStorage.setItem(`arise.serieMessages.${activeProject}`, JSON.stringify([]))
            if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
            return
          }
          // v6.6: em CODE o botão do topo cria um PROJETO novo (cada vídeo = um projeto); tarefas antigas continuam nos Recentes
          if (selectedCodeTool !== 'arise-three' && selectedCodeTool !== 'givemotion') { setEditingProject(null); setProjectName(''); setProjectDescription(''); setModal(true); return }
          if (selectedCodeTool === 'arise-three') {
            const previous = readStorage<Message[]>(`arise.threeMessages.${activeProject}`, threeMessages)
            if (previous.length) {
              const archiveKey = `arise.threeArchive.${activeProject}`
              const archive = readStorage<Array<{ id: string; createdAt: string; messages: Message[] }>>(archiveKey, [])
              const snapshot = { id: `three-${Date.now()}`, createdAt: new Date().toISOString(), messages: previous }
              localStorage.setItem(archiveKey, JSON.stringify([snapshot, ...archive].slice(0, 100)))
            }
            setThreeMessages([])
            if (activeProject) localStorage.setItem(`arise.threeMessages.${activeProject}`, JSON.stringify([]))
            if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
            setPage('chat')
            notify('Nova tarefa ARISE THREE iniciada. A galeria anterior foi preservada no histórico.')
          } else {
            const previous = readStorage<Message[]>(`arise.codeMessages.${activeProject}`, [])
            if (previous.length) {
              const archiveKey = `arise.codeArchive.${activeProject}`
              const archive = readStorage<Array<{ id: string; createdAt: string; messages: Message[] }>>(archiveKey, [])
              const snapshot = { id: `code-${Date.now()}`, createdAt: new Date().toISOString(), messages: previous }
              localStorage.setItem(archiveKey, JSON.stringify([snapshot, ...archive].slice(0, 100)))
            }
            skipCodeConversationSave.current = true
            setCodeMessages([])
            if (codeComposerRef.current) { codeComposerRef.current.value = ''; codeComposerRef.current.style.height = '29px' }
            setPage('chat')
            notify('Nova tarefa CODE iniciada. A tarefa anterior foi preservada no arquivo local.')
          }
        }
        else { setActiveSessionId(''); setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Que bom ter você por aqui! Me conta: o que vamos explorar ou criar hoje?' }]); setPage('chat'); setComposer(''); setWorkspaceTab('Chat') }
      }}><Plus size={17}/>{sidebarOpen && (workMode === 'code' ? (selectedCodeTool === 'arise-three' ? 'Nova galeria' : selectedCodeTool === 'serie' ? 'Nova conversa' : selectedCodeTool === 'curtas' ? 'Novo curta' : selectedCodeTool === 'givemotion' ? 'Nova tarefa' : 'Novo projeto') : 'Novo chat')}</button>
      <nav className="main-nav">
        {(workMode === 'chat' ? navItems : sideKind === 'serie' ? [
          { id: 'serie-canon' as Page, label: 'Personagens canônicos', icon: Users },
          { id: 'serie-library' as Page, label: 'Biblioteca de modelos', icon: Archive },
          { id: 'settings' as Page, label: 'Skills e configurações', icon: Settings }
        ] : [
          { id: 'projects' as Page, label: 'Projetos', icon: Folder },
          { id: 'artifacts' as Page, label: 'Biblioteca', icon: Archive },
          { id: 'settings' as Page, label: 'Skills e configurações', icon: Settings }
        ]).map(item => <button key={item.id} className={`nav-item ${item.id === 'search' ? (searchOpen ? 'active' : '') : (page === item.id ? 'active' : '')}`} onClick={() => item.id === 'search' ? (setGlobalSearch(''), setSearchCategory('Todos'), setSearchOpen(true)) : (item.id as string) === 'serie-canon' || (item.id as string) === 'serie-library' ? openCanonFromSidebar((item.id as string) === 'serie-library' ? 'biblioteca' : 'elenco') : setPage(item.id)} title={item.label}>
          <item.icon size={17}/>{sidebarOpen && <span>{item.label}</span>}
        </button>)}
      </nav>
      <div className={`sidebar-scroll-area ${sidebarOpen ? '' : 'sidebar-scroll-hidden'}`} onScroll={handleSidebarScroll}>
      {sidebarOpen && (workMode === 'chat' ? <>
        <div className="side-section">
          <div className="section-heading"><span>PROJETOS</span><button className="tiny-icon" onClick={() => setModal(true)} title="Criar projeto"><Plus size={14}/></button></div>
          {visibleModeProjects.slice(0, sidebarVisibleCount).map(p => <ProjectSidebarItem key={p.id} project={p} active={activeProject === p.id} open={() => { void openProject(p.id) }} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)} pin={() => togglePin(p.id)}/>) }
        </div>
        <div className="side-section recent-section">
          <div className="section-heading"><span>CONVERSAS RECENTES</span><button className="tiny-icon" onClick={() => setPage('projects')} title="Ver projetos"><ArrowRight size={13}/></button></div>
          {projectSessions.slice(0, sidebarVisibleCount).map(session => <div key={session.id} className={`session-sidebar-row ${activeSessionId === session.id ? 'selected' : ''}`}><button className="project-link session-open" onClick={() => void openProjectSession(session)}><MessageSquare size={14}/><span>{session.title || 'Nova conversa'}</span></button><details className="session-sidebar-menu"><summary title="Mais opções" aria-label={`Opções da conversa ${session.title}`}><MoreHorizontal size={14}/></summary><div className="project-actions-popover"><button onClick={() => void renameProjectSession(session)}><Pencil size={14}/> Renomear</button><button className="danger" onClick={() => void deleteProjectSession(session)}><Trash2 size={14}/> Excluir conversa</button></div></details></div>)}
          {!projectSessions.length && <p className="empty-side">Nenhuma conversa neste projeto</p>}
        </div>
      </> : sideKind === 'curtas' ? <>
        <div className="side-section">
          <div className="section-heading"><span>MEUS CURTAS</span><button className="tiny-icon" onClick={() => { setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true) }} title="Criar curta"><Plus size={14}/></button></div>
          {visibleModeProjects.slice(0, sidebarVisibleCount).map(p => <ProjectSidebarItem key={p.id} project={p} active={activeProject === p.id} open={() => void switchCurtasMode(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)} pin={() => togglePin(p.id)}/>) }
          {!visibleModeProjects.length && <p className="empty-side">Nenhum curta ainda — clique em + para criar</p>}
        </div>
        <div className="side-section"><div className="section-heading"><span>PERSONAGENS CANÔNICOS</span></div><p className="empty-side">Pasta: curtas\\canonicos (peça à Miku para listar ou criar)</p></div>
      </> : sideKind === '2d' ? <>
        <div className="side-section">
          <div className="section-heading"><span>MEUS VÍDEOS 2D</span><button className="tiny-icon" onClick={() => { setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true) }} title="Novo vídeo 2D"><Plus size={14}/></button></div>
          {visibleModeProjects.slice(0, sidebarVisibleCount).map(p => <ProjectSidebarItem key={p.id} project={p} active={activeProject === p.id} open={() => void switch2DMode(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)} pin={() => togglePin(p.id)}/>)}
          {!visibleModeProjects.length && <p className="empty-side">Nenhum vídeo 2D ainda</p>}
        </div>
      </> : sideKind === 'serie' ? <>
        <div className="side-section">
          <div className="section-heading"><span>MINHAS SÉRIES</span><button className="tiny-icon" onClick={() => { setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true) }} title="Criar série"><Plus size={14}/></button></div>
          {visibleModeProjects.slice(0, sidebarVisibleCount).map(p => <ProjectSidebarItem key={p.id} project={p} active={activeProject === p.id} open={() => void switchSeriesMode(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)} pin={() => togglePin(p.id)}/>) }
          {!visibleModeProjects.length && <p className="empty-side">Nenhuma série ainda — clique em + para criar</p>}
        </div>
        <div className="side-section recent-section">
          <div className="section-heading"><span>EPISÓDIOS</span></div>
          {(seriesOverview?.episodesFlat || []).slice(0, sidebarVisibleCount).map((ep: any) => <button key={ep.code} className="project-link" title={ep.summary || ep.title || ep.code} onClick={() => { const el = codeComposerRef.current; if (el) { const text = `Vamos trabalhar no episódio ${ep.code}${ep.title ? ` (${ep.title})` : ''}: `; el.value = text; el.focus(); el.setSelectionRange(text.length, text.length) } }}><Film size={14}/><span>{String(ep.code).toUpperCase()}{ep.title ? ` · ${ep.title}` : ''}</span></button>)}
          {!(seriesOverview?.episodesFlat || []).length && <p className="empty-side">{currentProject ? 'Nenhum episódio ainda' : 'Escolha ou crie uma série'}</p>}
        </div>
        <div className="side-section recent-section">
          <div className="section-heading"><span>CONVERSAS ANTERIORES</span></div>
          {serieArchivedTalks.slice(0, sidebarVisibleCount).map(task => <button key={`${task.projectId}-${task.id}`} className="project-link" title={task.projectName} onClick={() => openArchivedSerieTalk(task)}><Clapperboard size={14}/><span>{task.messages.find(message => message.role === 'user')?.text.slice(0, 34) || task.projectName}</span></button>)}
          {!serieArchivedTalks.length && <p className="empty-side">Nenhuma conversa anterior da série</p>}
        </div>
      </> : <>
        <div className="side-section">
          <div className="section-heading"><span>FERRAMENTAS DE VÍDEO</span></div>
          <button className={`project-link ${selectedCodeTool === 'givemotion' ? 'selected' : ''}`} onClick={openGivemotionTool} title="Abrir givemotion no chat CODE"><Film size={14}/><span>givemotion</span></button>
        </div>
        <div className="side-section">
          <div className="section-heading"><span>PROJETOS DE CÓDIGO</span><button className="tiny-icon" onClick={() => setModal(true)} title="Criar projeto"><Plus size={14}/></button></div>
          {visibleModeProjects.slice(0, sidebarVisibleCount).map(p => <ProjectSidebarItem key={p.id} project={p} active={activeProject === p.id} open={() => openCodeProject(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)} pin={() => togglePin(p.id)}/>) }
        </div>
        <div className="side-section recent-section">
          <div className="section-heading"><span>RECENTES · CODE</span></div>
          {modeProjects.filter(p => Boolean(readStorage<Message[]>(`arise.codeMessages.${p.id}`, []).length)).slice(0, sidebarVisibleCount).map(p => <button key={p.id} className="project-link" onClick={() => openCodeProject(p.id)}><Terminal size={14}/><span>{readStorage<Message[]>(`arise.codeMessages.${p.id}`, []).find(m => m.role === 'user')?.text.slice(0, 34) || p.name}</span></button>)}
          {!modeProjects.some(p => readStorage<Message[]>(`arise.codeMessages.${p.id}`, []).length > 0) && <p className="empty-side">Nenhuma tarefa CODE recente</p>}
        </div>
        <div className="side-section recent-section">
          <div className="section-heading"><span>TAREFAS ANTERIORES</span></div>
          {codeArchivedTasks.slice(0, sidebarVisibleCount).map(task => <button key={`${task.projectId}-${task.id}`} className="project-link" title={task.projectName} onClick={() => openArchivedCodeTask(task)}><Terminal size={14}/><span>{task.messages.find(message => message.role === 'user')?.text.slice(0, 34) || task.projectName}</span></button>)}
          {!codeArchivedTasks.length && <p className="empty-side">Nenhuma tarefa anterior arquivada</p>}
        </div>
      </>)}
      </div>

      <div className="sidebar-bottom">
        <div className="profile-avatar">A</div>
        {sidebarOpen && <div className="profile-info"><strong>ARISE Workspace</strong><span>Criado por Rezin Arise</span></div>}
        <button className="tiny-icon" title="Configurações" onClick={() => setPage('settings')}><Settings size={16}/></button>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="topbar-left">
          {!sidebarOpen && <button className="icon-btn" onClick={() => setSidebarOpen(true)}><PanelLeftOpen size={18}/></button>}
          <span className="breadcrumb">ARISE CODE</span><ChevronRight size={14} className="crumb-chevron"/>
          <span className="breadcrumb current">{page === 'vozes' ? 'VOZES' : page === 'ferramentas' ? 'FERRAMENTAS' : selectedCodeTool === 'arise-three' ? 'ARISE THREE' : selectedCodeTool === 'serie' ? 'SÉRIE' : selectedCodeTool === 'curtas' ? 'CURTAS' : selectedCodeTool === '2d' ? '2D' : workMode === 'code' ? 'CODE' : pageTitle(page)}</span>
        </div>
        <div className="mode-switch" role="group" aria-label="Modo de trabalho">
          <button className={workMode === 'chat' && page !== 'vozes' && page !== 'ferramentas' ? 'mode-active' : ''} onClick={() => void switchWorkMode('chat')}><MessageSquare size={14}/> CHAT</button>
          <button className={page !== 'vozes' && page !== 'ferramentas' && workMode === 'code' && selectedCodeTool !== 'arise-three' && selectedCodeTool !== 'serie' && selectedCodeTool !== 'curtas' && selectedCodeTool !== '2d' ? 'mode-active' : ''} onClick={() => void switchWorkMode('code')}><Code2 size={14}/> CODE</button>
          {/* v4.0: MOTION e THREE ficam ocultos (tudo já está no CODE); o código continua no app */}
          <button className={page !== 'vozes' && page !== 'ferramentas' && selectedCodeTool === 'serie' && workMode === 'code' ? 'mode-active' : ''} onClick={() => void switchSeriesMode()}><Clapperboard size={14}/> SÉRIE</button>
          <button className={page !== 'vozes' && page !== 'ferramentas' && selectedCodeTool === 'curtas' && workMode === 'code' ? 'mode-active' : ''} onClick={() => void switchCurtasMode()}><Film size={14}/> CURTAS</button>
          {/* v71k: aba 2D (bonecos 2D do catálogo em cenário 3D) */}
          <button className={page !== 'vozes' && page !== 'ferramentas' && selectedCodeTool === '2d' && workMode === 'code' ? 'mode-active' : ''} onClick={() => void switch2DMode()}><Users size={14}/> 2D</button>
          {/* v71f: aba FERRAMENTAS (Caçador de virais) */}
          <button className={page === 'ferramentas' ? 'mode-active' : ''} onClick={() => setPage('ferramentas')}><Wrench size={14}/> FERRAMENTAS</button>
        </div>
        <div className="topbar-right">
          <select className="topbar-visualize-btn" style={{ colorScheme: 'dark', width: 138, padding: '0 6px' }} value={aiSettings.gratis || ''} disabled={codeBusy || aiBusy} onChange={e => void chooseBrain(e.target.value)} title={codeBusy || aiBusy ? 'Espere a Miku terminar para trocar a IA' : 'Qual IA pensa pela Miku (vale para todas as abas)'}>
            <option value="">IA: Luna</option><option value="gemini-3.5-flash-lite">IA: Gemini Lite</option><option value="gemini-3.8-flash">IA: Gemini Flash</option><option value="glm-4.7-flash">IA: GLM</option>
          </select>
          {page === 'chat' && <div className="conversation-export-anchor">
            <button type="button" className="conversation-export-btn" onClick={() => setExportMenuOpen(value => !value)} aria-expanded={exportMenuOpen} title="Exportar conversa"><Download size={14}/> Exportar conversa</button>
            {exportMenuOpen && <div className="conversation-export-menu"><button type="button" onClick={() => void exportConversation('txt')}><FileText size={15}/> Exportar como TXT</button><button type="button" onClick={() => void exportConversation('pdf')}><File size={15}/> Exportar como PDF</button></div>}
          </div>}
          <span className="local-indicator"><span className="status-dot"/> LOCAL</span>
          {workMode === 'code' && page === 'chat'
            ? <button type="button" className="topbar-visualize-btn" onClick={() => setCodeWorkspaceOpen(value => !value)} title={codeWorkspaceOpen ? 'Fechar painel' : 'Abrir arquivos, terminal e visualizações'}>{codeWorkspaceOpen ? <PanelRightClose size={15}/> : <PanelRightOpen size={15}/>} {codeWorkspaceOpen ? 'Fechar painel' : 'Visualizar'}</button>
            : <button className="icon-btn" title={rightRailOpen ? 'Recolher espaço de trabalho' : 'Abrir espaço de trabalho'} onClick={() => setRightRailOpen(value => !value)}>{rightRailOpen ? <PanelRightClose size={17}/> : <PanelRightOpen size={17}/>}</button>}
          <button className="icon-btn" title="Ajuda" onClick={() => notify('A central de ajuda será adicionada em uma próxima etapa.')}><Lightbulb size={17}/></button>
          <button className="icon-btn" title="Mais opções" onClick={() => notify('Mais opções serão adicionadas posteriormente.')}><MoreHorizontal size={18}/></button>
        </div>
      </header>

      <div className="content-area">
        {workMode === 'code' && page === 'chat' ? <div className="code-mode-shell code-agent-shell">
          {/* v6.6: cabecalho grande removido para ganhar espaco */}
          <div className={`code-workbench ${codeWorkspaceOpen ? 'workspace-open' : 'workspace-closed'}`}>
            <section className="code-agent-pane">
              {/* v6.6: barra do agente removida; o botao Visualizar foi para o topo */}
              <div className="code-agent-messages" ref={codeAgentMessagesRef} onScroll={updateCodeChatScrollButtons}>
                {selectedCodeTool === 'serie' && seriesOverview && <SeriesPanel series={seriesOverview} projectId={currentProject?.id ?? ''} onOpenCanon={() => setCanonOpen(true)}/>}
                {selectedCodeTool === 'serie' && seriesOverview && canonOpen && <CanonPanel key={canonTab} initialTab={canonTab} series={seriesOverview} projectId={currentProject?.id ?? activeProject} onClose={() => { setCanonOpen(false); setCanonTab('elenco') }} onChanged={() => void refreshSeries()} onAsk={text => { const el = codeComposerRef.current; if (el) { el.value = text; el.focus(); el.setSelectionRange(text.length, text.length) } setCanonOpen(false) }}/>}
                {activeCodeMessages.length === 0 && <div className="code-agent-welcome"><div className="welcome-emblem"><Code2 size={24}/></div><strong>{selectedCodeTool === 'arise-three' ? 'O que vamos reconstruir em 3D?' : selectedCodeTool === 'serie' ? (seriesOverview ? 'Qual é o próximo episódio?' : 'Vamos criar sua série?') : 'Como posso ajudar no desenvolvimento?'}</strong><p>{selectedCodeTool === 'serie' ? (seriesOverview ? 'Peça o próximo episódio, uma mudança na história ou corrija algo: eu lembro de tudo o que já aconteceu e do que está planejado.' : 'Me conte a ideia da série (o gancho, o tom e os personagens). Eu monto a bíblia da série, o elenco, os lugares e os primeiros episódios.') : selectedCodeTool === 'arise-three' ? 'Envie uma imagem de referência ou descreva o objeto/personagem. A Miku fará análise, modelagem procedural e preview local; se ainda não houver nome para a galeria, perguntará uma vez antes de começar.' : 'Posso analisar o projeto, investigar problemas e implementar melhorias com rigor técnico. Alterações sensíveis e comandos restritos continuam sujeitas à sua autorização.'}</p></div>}
                {activeCodeMessages.map((m, i) => <div key={i} className={`message-row ${m.role}`}><div className={`message-bubble ${m.role === 'assistant' ? 'assistant-message' : 'user-message'}`}>{m.role === 'assistant' ? <><MarkdownContent text={m.text} projectId={currentProject?.id ?? activeProject} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>{m.attachments?.length ? <div className="message-attachments">{m.attachments.map(item => <AttachmentPreview key={item.id} projectId={currentProject?.id ?? activeProject} attachment={item} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>)}</div> : null}<div className="message-actions"><button className="message-copy-btn" title="Copiar resposta" aria-label="Copiar resposta" onClick={() => copyMessage(m.text)}><Copy size={14}/></button></div></> : <><p>{m.text}</p>{m.attachments?.length ? <div className="message-attachments">{m.attachments.map(item => <AttachmentPreview key={item.id} projectId={currentProject?.id ?? activeProject} attachment={item} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>)}</div> : null}</>}</div></div>)}
                {selectedCodeTool === 'curtas' && currentProject?.id && <CurtasGallery projectId={currentProject.id} busy={codeBusy} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} notify={notify}/>}
                {liveStills && liveStills.images.length > 0 && !liveStills.approved && (codeBusy || chatVideoJobs.length > 0) && <StillsLive projectId={activeProject} episode={liveStills.episode} images={liveStills.images} total={liveStills.total} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })}/>}
                {(codeBusy || chatVideoJobs.length > 0) && <ProductionProgress events={activityEvents.filter(item => item.mode === 'code')} current={agentActivity?.mode === 'code' ? agentActivity : null} jobs={chatVideoJobs} total={videoProgress}/>}
                {codeBusy && <ActivityFeed events={activityEvents.filter(item => item.mode === 'code')} current={agentActivity?.mode === 'code' ? agentActivity : null}/>}
                {pendingProposals.filter(item => item.projectId === activeProject).map(proposal => <div className="file-proposal-card" key={proposal.id}><div className="file-proposal-heading"><ShieldCheck size={15}/><strong>Proposta de arquivo — aguardando autorização</strong></div><div className="file-proposal-path"><FileText size={13}/><span>{proposal.path}</span><small>{proposal.operation === 'create' ? 'Criar' : 'Atualizar'}</small></div><p>{proposal.summary}</p>{proposal.operation === 'update' && <details className="proposal-preview"><summary>Revisar alterações — original e versão proposta</summary><div className="proposal-preview-grid"><section><strong>Documento atual</strong><pre>{proposal.originalContent || '(vazio)'}</pre></section><section><strong>Versão proposta</strong><pre>{proposal.content}</pre></section></div></details>}<div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectFileProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => approveFileProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Salvando...' : 'Aprovar e salvar'}</button></div></div>)}
                {pendingCommandProposals.filter(item => item.projectId === activeProject).map(proposal => <div className="file-proposal-card command-proposal-card" key={proposal.id}><div className="file-proposal-heading"><ShieldCheck size={15}/><strong>{proposal.commandId === 'skill-script' ? 'Script de Skill — aguardando autorização' : 'Comando — aguardando autorização'}</strong></div><div className="command-scope-label">Ambiente: {proposal.scopeLabel}</div><div className="file-proposal-path"><Terminal size={13}/><span>{proposal.label}</span></div><pre className="command-preview">{proposal.command}</pre><p>{proposal.summary}</p><div className="command-risk"><strong>Atenção:</strong> {proposal.risk}</div><div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectCommandProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => approveCommandProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Executando...' : 'Aprovar e executar'}</button></div></div>)}
                {pendingBibleProposals.filter(item => item.projectId === activeProject).map(proposal => <div className="file-proposal-card" key={proposal.id}><div className="file-proposal-heading"><ShieldCheck size={15}/><strong>Atualização da Bíblia — aguardando aprovação</strong></div><div className="file-proposal-path"><FileText size={13}/><span>{proposal.fields.join(' · ')}</span></div><p>{proposal.summary}</p><details className="proposal-preview"><summary>Revisar conteúdo proposto</summary>{Object.entries(proposal.updates).map(([field, value]) => <section key={field}><strong>{({premise:'Premissa e objetivo',world:'Mundo e universo',characters:'Personagens e relações',timeline:'Cronologia',currentState:'Estado atual',rules:'Regras narrativas',openQuestions:'Questões em aberto'} as Record<string,string>)[field] || field}</strong><pre>{value}</pre></section>)}<small>Os dados atuais dos outros campos serão preservados. A Bíblia só será atualizada após sua aprovação.</small></details><div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectBibleProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => void approveBibleProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Salvando...' : 'Aprovar e sincronizar Bíblia'}</button></div></div>)}
                {(codeCanScrollUp || codeCanScrollDown) && <div className="code-scroll-controls" aria-label="Navegação da conversa CODE"><button type="button" onClick={() => moveCodeChatScroll('up')} disabled={!codeCanScrollUp} title="Ir para o começo da conversa" aria-label="Ir para o começo da conversa"><ArrowUp size={15}/></button><button type="button" onClick={() => moveCodeChatScroll('down')} disabled={!codeCanScrollDown} title="Ir para a última mensagem" aria-label="Ir para a última mensagem"><ArrowDown size={15}/></button></div>}
              </div>
              <div className="code-agent-composer" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) void importDroppedAttachments('code', e.dataTransfer.files) }}><textarea ref={codeComposerRef} defaultValue="" onChange={e => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 190)}px` }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendCodeMessage() } }} placeholder={selectedCodeTool === 'givemotion' ? 'Descreva o vídeo que deseja criar...' : selectedCodeTool === 'serie' ? 'Ex.: crie o próximo episódio · o Miles não fala assim · planeje a temporada 2...' : 'Descreva o que precisa desenvolver...'} rows={1}/><div>{pendingCodeAttachments.length > 0 && <div className="pending-media-previews" aria-label="Pré-visualização dos anexos CODE">{pendingCodeAttachments.map(item => <div className="pending-media-item" key={item.id}><AttachmentPreview projectId={currentProject?.id ?? activeProject} attachment={item} compact/><button type="button" className="pending-media-remove" onClick={() => setPendingCodeAttachments(old => old.filter(file => file.id !== item.id))} title={`Remover ${item.name}`} aria-label={`Remover ${item.name}`}><X size={13}/></button></div>)}</div>}<div className="composer-tools"><button type="button" className="tool-btn" onClick={() => void pickChatAttachments('code')} title="Anexar arquivo"><Paperclip size={17}/></button><small>Enter envia · Shift + Enter quebra linha</small>{aiSettings.criacao?.mostrarCusto !== false && projectCost && projectCost.total > 0 ? <span className="cost-badge" title={'Gasto estimado na OpenAI neste projeto:\n' + Object.entries(projectCost.porTipo).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}: US$ ${v.toFixed(3)}`).join('\n')}>Gasto: US$ {projectCost.total.toFixed(2).replace('.', ',')}</span> : null}{codeBusy && videoProgress && PROGRESS_MAX.get(videoProgress.episode || '?') ? <span className="production-total-badge" title="Progresso total do vídeo (só sobe)">{PROGRESS_MAX.get(videoProgress.episode || '?')!.pct}% do progresso total</span> : null}</div><button className="send-btn" onClick={sendCodeMessage} disabled={codeBusy} title="Enviar mensagem" aria-label="Enviar mensagem">{codeBusy ? <RotateCw size={17} className="spin"/> : <Send size={17}/>}</button></div></div>
            </section>
            {codeWorkspaceOpen && <section className="code-files-pane">
              <div className="code-mode-tabs">{['Arquivos', 'Terminal', 'Produções', 'Memória'].map(tab => <button key={tab} className={codeWorkspaceTab === tab ? 'selected' : ''} onClick={() => setCodeWorkspaceTab(tab)}>{tab === 'Arquivos' ? <FolderOpen size={15}/> : tab === 'Terminal' ? <Terminal size={15}/> : tab === 'Produções' ? <Clapperboard size={15}/> : <ShieldCheck size={15}/>} {tab}</button>)}</div>
              {codeWorkspaceTab === 'Arquivos' ? <WorkspacePanel key={`${activeProject}-${codeFilesRevision}`} tab="Arquivos" project={currentProject?.name ?? 'Projeto'} projectId={currentProject?.id ?? ''} notify={notify}/> : codeWorkspaceTab === 'Terminal' ? <WorkspacePanel tab="Terminal" project={currentProject?.name ?? 'Projeto'} projectId={currentProject?.id ?? ''} notify={notify}/> : codeWorkspaceTab === 'Produções' ? <TaskManagerPanel projectId={currentProject?.id ?? ''} projectName={currentProject?.name ?? 'Projeto sem nome'} notify={notify}/> : <MemoryPanel projectId={currentProject?.id ?? ''} notify={notify}/> }
            </section>}
          </div>
          <div className="code-mode-footnote"><ShieldCheck size={14}/> O agente usa as ferramentas seguras do projeto. Arquivos e comandos só são aplicados após sua autorização.</div>
        </div> : <>
        {page === 'chat' && <div className="chat-layout">
          <section className="chat-column">
            {workspaceTab !== 'Chat' && <>
              <div className="project-context">
                <button className="context-project" onClick={() => setExpandedProject(!expandedProject)}>
                  <div className="context-icon"><FolderOpen size={16}/></div>
                  <div><strong>{currentProject?.name ?? 'Sem projeto selecionado'}</strong><span>{currentProject?.description ?? 'Crie um projeto para começar'}</span></div>
                  <ChevronDown size={15} className={expandedProject ? '' : 'rotate-left'}/>
                </button>
                <button className="icon-btn" title="Criar projeto" onClick={() => setModal(true)}><Plus size={17}/></button>
              </div>
              {expandedProject && <div className="workspace-tabs">
                {['Chat', 'Arquivos', 'Produções', 'Terminal', 'Memória'].map(t => <button key={t} className={workspaceTab === t ? 'tab-active' : ''} onClick={() => setWorkspaceTab(t)}>{t}</button>)}
              </div>}
            </>}
            {workspaceTab === 'Chat' ? <div className="chat-body" ref={chatBodyRef} onScroll={updateChatScrollButtons}>
              {messages.length <= 1 && <div className="welcome-block">
                <div className="welcome-emblem"><Clapperboard size={28}/></div>
                <div className="eyebrow">MIKU · CHAT</div>
                <h1>Oi, eu sou a <span>Miku</span>.</h1>
                <p>Um espaço criativo para conversar, explorar ideias e transformar planos em produções.</p>
                <div className="starter-grid">
                  <button onClick={() => setComposer('Quero analisar um vídeo de referência e extrair sua estrutura.') }><Activity size={17}/><strong>Analisar referência</strong><span>Estudar cortes, ritmo e linguagem visual</span></button>
                  <button onClick={() => setComposer('Quero organizar uma nova série de animação.') }><Film size={17}/><strong>Criar uma série</strong><span>Personagens, bíblia e episódios</span></button>
                  <button onClick={() => setComposer('Quero planejar um vídeo novo do início ao fim.') }><WandSparkles size={17}/><strong>Planejar um vídeo</strong><span>Roteiro, cenas e produção</span></button>
                  <button onClick={() => { setPersonalizationTab('Skills'); setPage('settings') }}><Zap size={17}/><strong>Explorar Skills</strong><span>Conhecer procedimentos de produção</span></button>
                </div>
              </div>}
              <div className="messages-list">
                {chatVideoJobs.map((job: any) => {
                  const hasProgress = typeof job.progress === 'number' && Number.isFinite(job.progress)
                  const progress = hasProgress ? Math.max(0, Math.min(100, Math.round(job.progress))) : null
                  const completed = String(job.status || '').toLowerCase() === 'completed'
                  const title = job.kind === 'stills' ? 'Gerando stills' : job.kind === 'render' ? 'Renderizando vídeo' : job.kind === 'install' ? 'Preparando motor audiovisual' : 'Produção audiovisual em andamento'
                  return <div className="chat-video-job-card" key={job.id} role="status" aria-live="polite">
                    <div className="chat-video-job-heading"><span>{title}</span><strong>{progress !== null ? `${progress}%` : completed ? 'Concluído' : 'Em andamento'}</strong></div>
                    <div className={`chat-video-job-bar ${progress === null && !completed ? 'indeterminate' : ''}`}><span style={{ width: progress !== null ? `${progress}%` : completed ? '100%' : undefined }}/></div>
                    <div className="chat-video-job-detail"><span>{job.stage || 'Processando'}</span>{job.progressDetail ? <span>{job.progressDetail.current}/{job.progressDetail.total} unidades</span> : null}</div>
                    <p>{job.message || job.progressDetail ? (job.message || 'Processando unidades...') : 'Aguardando atualização do motor audiovisual.'}</p>
                  </div>
                })}
                {messages.map((m, i) => <div key={i} className={`message-row ${m.role} ${messages.length === 1 && i === 0 && m.role === 'assistant' ? 'welcome-message-row' : ''}`}>
                  <div className={`message-bubble ${m.role === 'assistant' ? 'assistant-message' : 'user-message'}`}>{m.role === 'assistant' ? <><MarkdownContent text={m.text} projectId={currentProject?.id ?? activeProject} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>{m.attachments?.length ? <div className="message-attachments">{m.attachments.map(item => <AttachmentPreview key={item.id} projectId={currentProject?.id ?? activeProject} attachment={item} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>)}</div> : null}<div className="message-actions"><button className="message-copy-btn" title="Copiar resposta" aria-label="Copiar resposta" onClick={() => copyMessage(m.text)}><Copy size={14}/></button></div></> : <><p>{m.text}</p>{m.attachments?.length ? <div className="message-attachments">{m.attachments.map(item => <AttachmentPreview key={item.id} projectId={currentProject?.id ?? activeProject} attachment={item} onOpenImage={(src, label, projectId) => setImageViewer({ src, label, projectId })} onShareImage={(src, label) => void shareImage(src, label)}/>)}</div> : null}</>}</div>
                </div>)}
                {aiBusy && (chatImageGenerating ? <div className="chat-image-generation-card" role="status" aria-live="polite"><div className="chat-image-generation-title">Criando imagem</div><div className="chat-image-pixels" aria-hidden="true">{Array.from({ length: 180 }, (_, index) => <i key={index} style={{ '--pixel-index': index } as React.CSSProperties}/>)}</div><div className="chat-image-generation-percent">{chatImageProgress}%</div><div className="chat-image-generation-caption">Processando sua criação · progresso estimado</div></div> : <ActivityFeed events={activityEvents.filter(item => item.mode === 'chat')} current={agentActivity?.mode === 'chat' ? agentActivity : null}/>)}
              </div>
              {pendingProposals.map(proposal => <div className="file-proposal-card" key={proposal.id}>
                <div className="file-proposal-heading"><ShieldCheck size={16}/><strong>Proposta de arquivo — aguardando sua autorização</strong></div>
                <div className="file-proposal-path"><FileText size={14}/><span>{proposal.path}</span><small>{proposal.operation === 'create' ? 'Criar' : 'Atualizar'}</small></div>
                <p>{proposal.summary}</p>
                {proposal.operation === 'update' && <details className="proposal-preview">
                  <summary>Revisar alterações — original e versão proposta</summary>
                  <div className="proposal-preview-grid">
                    <section><strong>Documento atual</strong><pre>{proposal.originalContent || '(vazio)'}</pre></section>
                    <section><strong>Versão proposta</strong><pre>{proposal.content}</pre></section>
                  </div>
                  <small>Confira o documento completo. A gravação só acontece após sua aprovação.</small>
                </details>}
                <div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectFileProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => approveFileProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Salvando...' : 'Aprovar e salvar'}</button></div>
              </div>)}
              {pendingCommandProposals.map(proposal => <div className="file-proposal-card command-proposal-card" key={proposal.id}>
                <div className="file-proposal-heading"><ShieldCheck size={16}/><strong>Comando — aguardando sua autorização</strong></div>
                <div className="command-scope-label">Ambiente: {proposal.scopeLabel}</div>
                <div className="file-proposal-path"><Terminal size={14}/><span>{proposal.label}</span><small>Executar</small></div>
                <pre className="command-preview">{proposal.command}</pre>
                <p>{proposal.summary}</p>
                <div className="command-risk"><strong>Atenção:</strong> {proposal.risk} A execução ocorrerá no ambiente indicado, com limite de 120 segundos.</div>
                <div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectCommandProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => approveCommandProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Executando...' : 'Aprovar e executar'}</button></div>
              </div>)}

                {pendingBibleProposals.filter(item => item.projectId === activeProject).map(proposal => <div className="file-proposal-card" key={proposal.id}><div className="file-proposal-heading"><ShieldCheck size={15}/><strong>Atualização da Bíblia — aguardando aprovação</strong></div><div className="file-proposal-path"><FileText size={13}/><span>{proposal.fields.join(' · ')}</span></div><p>{proposal.summary}</p><details className="proposal-preview"><summary>Revisar conteúdo proposto</summary>{Object.entries(proposal.updates).map(([field, value]) => <section key={field}><strong>{({premise:'Premissa e objetivo',world:'Mundo e universo',characters:'Personagens e relações',timeline:'Cronologia',currentState:'Estado atual',rules:'Regras narrativas',openQuestions:'Questões em aberto'} as Record<string,string>)[field] || field}</strong><pre>{value}</pre></section>)}<small>Os dados atuais dos outros campos serão preservados. A Bíblia só será atualizada após sua aprovação.</small></details><div className="file-proposal-actions"><button className="subtle-action" onClick={() => rejectBibleProposal(proposal.id)} disabled={proposalBusy === proposal.id}>Recusar</button><button className="primary-btn" onClick={() => void approveBibleProposal(proposal)} disabled={proposalBusy === proposal.id}>{proposalBusy === proposal.id ? 'Salvando...' : 'Aprovar e sincronizar Bíblia'}</button></div></div>)}
              {(canScrollUp || canScrollDown) && <div className="chat-scroll-controls" aria-label="Navegação da conversa">
                <button type="button" onClick={() => moveChatScroll('up')} disabled={!canScrollUp} title="Subir na conversa" aria-label="Subir na conversa"><ArrowUp size={16}/></button>
                <button type="button" onClick={() => moveChatScroll('down')} disabled={!canScrollDown} title="Ir para a última mensagem" aria-label="Ir para a última mensagem"><ArrowDown size={16}/></button>
              </div>}
            </div> : <WorkspacePanel tab={workspaceTab} project={currentProject?.name ?? 'Projeto'} projectId={currentProject?.id ?? ''} notify={notify}/>}
            <div className="composer-wrap">
              <div className="composer" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) void importDroppedAttachments('chat', e.dataTransfer.files) }}>
                <textarea ref={chatComposerRef} value={composer} onChange={e => { setComposer(e.target.value); e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 190)}px` }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }} placeholder="Converse com a Miku..." rows={1}/>
                  {pendingChatAttachments.length > 0 && <div className="pending-media-previews" aria-label="Pré-visualização dos anexos CHAT">{pendingChatAttachments.map(item => <div className="pending-media-item" key={item.id}><AttachmentPreview projectId={currentProject?.id ?? activeProject} attachment={item} compact/><button type="button" className="pending-media-remove" onClick={() => setPendingChatAttachments(old => old.filter(file => file.id !== item.id))} title={`Remover ${item.name}`} aria-label={`Remover ${item.name}`}><X size={13}/></button></div>)}</div>}
                <div className="composer-footer">
                  <div className="composer-tools">
                    <div className="chat-tools-anchor">
                      <button className="tool-btn composer-plus" onClick={() => setChatToolsOpen(v => !v)} title="Adicionar arquivos e ferramentas" aria-expanded={chatToolsOpen}><Plus size={19}/></button>
                      {chatToolsOpen && <div className="chat-tools-menu">
                        <button onClick={() => { setChatToolsOpen(false); void pickChatAttachments('chat') }}><Paperclip/><span><strong>Adicionar fotos, áudio, vídeo e arquivos</strong><small>Importar para o projeto e enviar à Luna</small></span></button>
                        <button onClick={() => { setChatToolsOpen(false); setPage('artifacts') }}><Archive/><span><strong>Adicionar da biblioteca</strong><small>Explore e pesquise seus arquivos</small></span></button>
                        <button onClick={() => { setChatImageGeneration(true); setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Gere uma imagem com base nesta solicitação. Crie a imagem diretamente, não apenas um prompt: `) }}><Image/><span><strong>Criar imagem</strong><small>Prepare um conceito e prompt visual</small></span></button>
                        <button onClick={() => { setChatWebSearch(true); setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Pesquise na web e apresente fontes para: `) }}><Search/><span><strong>Busca na web</strong><small>Preparar uma pesquisa com fontes</small></span></button>
                        <button className={chatWebSearch ? 'selected' : ''} onClick={() => setChatWebSearch(v => !v)}><Search/><span><strong>Busca na web (OpenAI)</strong><small>Pesquisa online disponível nesta conversa</small></span><small>{chatWebSearch ? 'Ativa' : 'Desativada'}</small></button>
                        <button className={chatImageGeneration ? 'selected' : ''} onClick={() => setChatImageGeneration(v => !v)}><Image/><span><strong>Geração de imagens (OpenAI)</strong><small>Geração e edição de imagens disponíveis nesta conversa</small></span><small>{chatImageGeneration ? 'Ativa' : 'Desativada'}</small></button>
                        <button onClick={() => { setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Faça uma pesquisa aprofundada sobre: inclua metodologia, fontes, evidências e lacunas.`) }}><Activity/><span><strong>Pesquisa aprofundada</strong><small>Estruture um relatório detalhado</small></span></button>
                        <button onClick={() => { setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Quero desenhar uma ideia. Ajude-me a especificar a imagem ou diagrama.`) }}><Pencil/><span><strong>Desenhar</strong><small>Planejar uma imagem ou diagrama</small></span></button>
                        <button className={thinkingMode ? 'selected' : ''} onClick={() => { setThinkingMode(v => !v); setChatToolsOpen(false) }}><Lightbulb/><span><strong>{thinkingMode ? 'Desativar Pense bem' : 'Pense bem'}</strong><small>Solicitar análise mais cuidadosa</small></span><small>{thinkingMode ? 'Ativo' : ''}</small></button>
                        <button onClick={() => { setChatToolsOpen(false); setPersonalizationTab('Skills'); setPage('settings') }}><Sparkles/><span><strong>Template Creator</strong><small>Explorar Skills e modelos reutilizáveis</small></span></button>
                        <button onClick={() => { setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Quero criar uma apresentação. Ajude a estruturar os slides e o conteúdo.`) }}><FileText/><span><strong>Presentations</strong><small>Planejar uma apresentação</small></span></button>
                        <button onClick={() => { setChatToolsOpen(false); setComposer(v => `${v}${v ? '\n\n' : ''}Quero trabalhar com um documento PDF. Ajude-me a definir a tarefa e o conteúdo.`) }}><File/><span><strong>PDF</strong><small>Preparar leitura ou criação de PDF</small></span></button>
                      </div>}
                    </div>
                    <span className="composer-hint">{thinkingMode ? 'Pense bem ativado · ' : ''}Enter envia · Shift + Enter quebra linha</span>
                  </div>
                  <button className="send-btn" onClick={sendMessage} disabled={(!composer.trim() && !pendingChatAttachments.length) || aiBusy} title="Enviar mensagem" aria-label="Enviar mensagem">{aiBusy ? <RotateCw size={17} className="spin"/> : <Send size={17}/>}</button>
                </div>
              </div>
              <div className="composer-note">{aiBusy ? 'Agente trabalhando...' : aiConfigured ? `OpenAI · ${'GPT-6 Luna'}` : 'Configure sua chave OpenAI em Configurações > Chaves de API.'}</div>
            </div>
          </section>
          {rightRailOpen && workspaceTab !== 'Chat' && <aside className="right-rail">
            <div className="rail-heading"><span>ESPAÇO DE TRABALHO</span><button className="tiny-icon" onClick={() => notify('Painel lateral preparado para expansão.')}><MoreHorizontal size={15}/></button></div>
            <div className="rail-card">
              <div className="rail-card-title"><FolderOpen size={15}/> Projeto atual</div>
              <strong>{currentProject?.name ?? 'Nenhum projeto'}</strong>
              <p>{currentProject?.description ?? 'Crie um projeto para organizar seus arquivos.'}</p>
              <button className="subtle-action" onClick={() => setWorkspaceTab('Arquivos')}>Abrir arquivos <ArrowRight size={13}/></button>
            </div>
            <div className="rail-card">
              <div className="rail-card-title"><ShieldCheck size={15}/> Memória do projeto</div>
              <div className="memory-file"><FileText size={14}/> BIBLIA.md <span>Preparado</span></div>
              <div className="memory-file"><FileText size={14}/> Regras e referências <span>Preparado</span></div>
              <p className="muted-small">Bíblia viva sincronizada com SQLite e BIBLIA.md.</p>
            </div>
            <div className="rail-card">
              <div className="rail-card-title"><Gauge size={15}/> Estado do ambiente</div>
              <div className="env-row"><span>Interface</span><b className="good">Operacional</b></div>
              <div className="env-row"><span>Agente IA</span><b className={aiConfigured ? 'good' : 'pending'}>{aiConfigured ? 'OpenAI ativa' : 'Configurar'}</b></div>
              <div className="env-row"><span>Renderização</span><b className="pending">Pendente</b></div>
            </div>
          </aside>}
        </div>}

        {page === 'search' && <div className="page-container">
          <PageHeading icon={<Search/>} title="Pesquisar" subtitle="Encontre projetos e conteúdos do seu espaço de trabalho."/>
          <div className="search-box"><Search size={18}/><input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Pesquisar projetos..."/></div>
          <div className="project-grid">{filteredProjects.map(p => <ProjectCard key={p.id} project={p} open={() => { openProject(p.id) }} pin={() => togglePin(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)}/>)}</div>
          {filteredProjects.length === 0 && <EmptyState title="Nada encontrado" detail="Tente outro termo de pesquisa."/>}
        </div>}

        {page === 'projects' && <div className="page-container projects-page">
          <div className="heading-row"><PageHeading icon={<Folder/>} title="Projetos" subtitle="Cada projeto mantém seu próprio contexto de trabalho."/><button className="primary-btn" onClick={() => { setProjectName(''); setProjectDescription(''); setEditingProject(null); setModal(true) }}><Plus size={16}/> Novo projeto</button></div>
          {unassignedProjects.length > 0 && <section className="unassigned-projects-panel"><div><strong>Projetos a classificar</strong><span>Escolha onde cada projeto antigo deve aparecer. Nenhum arquivo ou histórico será movido.</span></div>{unassignedProjects.map(project => <div className="unassigned-project-card" key={project.id}><strong>{project.name}</strong><div><button onClick={() => void classifyProject(project.id, 'chat')}>Adicionar ao CHAT</button><button onClick={() => void classifyProject(project.id, 'code')}>Adicionar ao CODE</button></div></div>)}</section>}
          <div className="projects-toolbar">
            <label className="projects-search"><Search size={16}/><input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Procurar projetos..."/>{searchTerm && <button onClick={() => setSearchTerm('')} title="Limpar pesquisa"><X size={14}/></button>}</label>
            <div className="projects-toolbar-controls">
              <div className="projects-filter-group" role="group" aria-label="Filtrar projetos">
                {['Todos', 'Fixados', 'Recentes'].map(filter => <button key={filter} className={projectFilter === filter ? 'selected' : ''} onClick={() => setProjectFilter(filter)}>{filter}</button>)}
              </div>
              <label className="projects-sort"><ListFilter size={14}/><select value={projectSort} onChange={e => setProjectSort(e.target.value)} aria-label="Ordenar projetos"><option value="recentes">Mais recentes</option><option value="nome">Nome</option></select></label>
            </div>
          </div>
          {(() => {
            const matching = modeProjects.filter(p => (projectFilter === 'Todos' || (projectFilter === 'Fixados' ? p.pinned : !p.pinned)) && `${p.name} ${p.description}`.toLowerCase().includes(searchTerm.toLowerCase())).sort((a,b) => projectSort === 'nome' ? a.name.localeCompare(b.name, 'pt-BR') : projects.indexOf(a)-projects.indexOf(b))
            const pinnedProjects = matching.filter(p => p.pinned)
            const recentProjects = matching.filter(p => !p.pinned)
            const renderCards = (items: Project[]) => <div className="project-grid">{items.map(p => <ProjectCard key={p.id} project={p} open={() => { openProject(p.id); setWorkspaceTab('Chat') }} pin={() => togglePin(p.id)} edit={() => openEditProject(p)} remove={() => deleteProject(p.id)}/>)}</div>
            return matching.length === 0
              ? <EmptyState title={projects.length ? "Nenhum projeto encontrado" : "Seu espaço começa aqui"} detail={projects.length ? "Experimente alterar a pesquisa ou o filtro selecionado." : "Crie um projeto para organizar conversas, arquivos e produções."}/>
              : <div className="project-sections">
                  {pinnedProjects.length > 0 && <section className="project-section"><div className="project-section-heading"><div><Pin size={14}/><h2>Fixados</h2></div><span>{pinnedProjects.length}</span></div>{renderCards(pinnedProjects)}</section>}
                  {recentProjects.length > 0 && <section className="project-section"><div className="project-section-heading"><div><Clock3 size={14}/><h2>Recentes</h2></div><span>{recentProjects.length}</span></div>{renderCards(recentProjects)}</section>}
                </div>
          })()}
        </div>}

        {page === 'project-detail' && <div className="page-container project-detail-page">
          {currentProject ? <>
            <button className="project-detail-back" onClick={() => setPage('projects')}><ArrowLeft size={15}/> Todos os projetos</button>
            <div className="project-detail-hero">
              <div className="project-detail-icon"><FolderOpen size={23}/></div>
              <div className="project-detail-title"><span className="eyebrow">ESPAÇO DO PROJETO</span><h1>{currentProject.name}</h1><p className={detailExpanded ? 'detail-description expanded' : 'detail-description'}>{currentProject.description}</p>
                {currentProject.description.length > 110 && <button className="detail-expand" onClick={() => setDetailExpanded(v => !v)}>{detailExpanded ? 'Mostrar menos' : 'Mostrar mais'} <ChevronDown size={13}/></button>}
              </div>
              <button className="secondary-btn" onClick={() => openEditProject(currentProject)}><Pencil size={14}/> Editar projeto</button>
            </div>
            <button className="project-new-session" onClick={createProjectSession} disabled={sessionBusy}><span><Plus size={19}/></span><div><strong>Nova sessão</strong><small>Iniciar uma conversa independente neste projeto</small></div><ArrowRight size={17}/></button>
            <div className="project-detail-grid">
              <section className="project-detail-panel"><div className="detail-panel-heading"><h2><FileText size={16}/> Instruções</h2>{!editingInstructions && <button className="detail-text-action" onClick={() => { setInstructionsDraft(currentProject.instructions ?? ''); setEditingInstructions(true) }}><Pencil size={13}/> Editar</button>}</div>
                {editingInstructions ? <><textarea className="detail-instructions-input" value={instructionsDraft} onChange={e => setInstructionsDraft(e.target.value)} placeholder="Descreva as regras, objetivos e orientações deste projeto..." rows={7}/><div className="detail-actions"><button className="secondary-btn" onClick={() => setEditingInstructions(false)}>Cancelar</button><button className="primary-btn" disabled={projectBusy} onClick={saveInstructions}><Save size={14}/> Salvar instruções</button></div></> : <p className="detail-panel-copy">{currentProject.instructions || 'Adicione instruções para organizar as regras e os objetivos deste projeto.'}</p>}
              </section>
              <section className="project-detail-panel"><div className="detail-panel-heading"><h2><FolderOpen size={16}/> Arquivos</h2><button className="detail-text-action" onClick={() => { setWorkspaceTab('Arquivos'); setPage('chat') }}>Abrir <ArrowRight size={13}/></button></div><p className="detail-panel-copy">Explore, crie e edite os arquivos locais deste projeto.</p><button className="detail-panel-link" onClick={() => { setWorkspaceTab('Arquivos'); setPage('chat') }}><Folder size={15}/> Explorar arquivos <ArrowRight size={14}/></button></section>
              <section className="project-detail-panel"><div className="detail-panel-heading"><h2><ShieldCheck size={16}/> Memória</h2></div><p className="detail-panel-copy">A integração da memória automática ainda está em preparação. Os arquivos locais do projeto continuam disponíveis no explorador.</p></section>
              <section className="project-detail-panel project-sessions-panel"><div className="detail-panel-heading"><h2><MessageSquare size={16}/> Conversas recentes</h2><span className="session-count">{projectSessions.length}</span></div>{projectSessions.length ? <div className="project-session-list">{projectSessions.slice(0, 6).map(session => <button key={session.id} className="project-session-item" onClick={() => openProjectSession(session)}><span className="session-item-icon"><MessageSquare size={14}/></span><span><strong>{session.title}</strong><small>{session.messages.length} mensagens · {new Date(session.updatedAt).toLocaleString('pt-BR')}</small></span><ArrowRight size={14}/></button>)}</div> : <p className="detail-panel-copy">Nenhuma conversa neste projeto ainda. Use “Nova sessão” para começar.</p>}</section>
            </div>
          </> : <EmptyState title="Nenhum projeto selecionado" detail="Escolha um projeto na lista para abrir seus detalhes."/>}
        </div>}

        {page === 'motion' && <AriseMotionScreen projectId={activeProject} onBack={() => setPage('chat')}/>}

        {page === 'artifacts' && <div className="page-container library-page"><LocalLibrary notify={notify}/></div>}
        {page === 'ferramentas' && <div className="page-container settings-page"><ToolsPage notify={notify} onSend={(d, t, x) => void sendToolStory(d, t, x)}/></div>}
        {page === 'vozes' && <div className="page-container settings-page"><VoicesPage notify={notify}/></div>}

        {/* v71d: Configurações com menu de seções na esquerda (estilo Claude) */}
        {page === 'settings' && <div className="page-container settings-page settings-v2">
          <nav className="settings-nav" aria-label="Seções das configurações">
            <h1>Configurações</h1>
            {SETTINGS_GROUPS.map(group => <div className="settings-nav-group" key={group.title}>
              <small>{group.title}</small>
              {group.items.map(item => <button key={item.id} className={personalizationTab === item.id ? 'active' : ''} onClick={() => { setPersonalizationTab(item.id); try { localStorage.setItem('arise-settings-section', item.id) } catch {} }}>{item.icon}<span>{item.id}</span></button>)}
            </div>)}
            <small style={{ display: 'block', marginTop: 18, opacity: .55 }}>© 2026 Rezin Arise<br/>Todos os direitos reservados</small>
          </nav>
          <section className="settings-content">
          {(() => { const sec = SETTINGS_GROUPS.flatMap(g => g.items).find(x => x.id === personalizationTab) ?? SETTINGS_GROUPS[0].items[0]; return <header className="settings-content-head"><h2>{sec.id}</h2><p>{sec.desc}</p></header> })()}
          {personalizationTab === 'Geral' && <>
            <div className="settings-card">
              <h3>Aparência</h3><p>Personalize a apresentação do ARISE CODE.</p>
              <SettingRow label="Tema" detail="A interface inicial utiliza o tema escuro."><select value={theme} onChange={e => { setTheme(e.target.value); notify(`Tema selecionado: ${e.target.value}.`) }}><option>Escuro</option><option>Claro (em breve)</option><option>Sistema (em breve)</option></select></SettingRow>
              <SettingRow label="Idioma" detail="Idioma dos textos da interface."><select value={language} onChange={e => { setLanguage(e.target.value); notify(`Idioma selecionado: ${e.target.value}.`) }}><option>Português</option><option>English (em breve)</option></select></SettingRow>
            </div>
            <div className="settings-card">
              <h3>Aplicativo</h3>
              <SettingRow label="Execução" detail="Aplicativo desktop com janela própria."><span className="value-pill">Electron · {window.ariseDesktop?.platform ?? 'preview'}</span></SettingRow>
              <SettingRow label="Versão" detail="Versão atual do ARISE CODE."><span className="value-pill">{window.ariseDesktop?.version ?? 'preview'} · CHAT + CODE</span></SettingRow>
            </div>
          </>}
          {personalizationTab === 'Modelos da IA' && <>
            <div className="settings-card">
              <h3>Agente e modelos</h3><p>Modelo e raciocínio usados pela Miku em cada modo.</p>
              <SettingRow label="Modelo do CHAT" detail="Mais rápido para conversas, ideias e planejamento leve.">
                <select value={aiSettings.chat.model} onChange={e => setAiSettings(old => ({ ...old, chat: { ...old.chat, model: e.target.value } }))}><option value="gpt-6-luna">GPT-6 Luna · Ativo</option></select>
              </SettingRow>
              <SettingRow label="Raciocínio do CHAT" detail="Ajuste o esforço de raciocínio do modelo selecionado.">
                <select value={aiSettings.chat.reasoning} onChange={e => setAiSettings(old => ({ ...old, chat: { ...old.chat, reasoning: e.target.value } }))}><option value="low">Baixo</option><option value="medium">Médio</option></select>
              </SettingRow>
              <SettingRow label="Modelo do CODE" detail="Configuração independente para análise e desenvolvimento.">
                <select value={aiSettings.code.model} onChange={e => setAiSettings(old => ({ ...old, code: { ...old.code, model: e.target.value } }))}><option value="gpt-6-luna">GPT-6 Luna · Ativo</option></select>
              </SettingRow>
              <SettingRow label="Raciocínio do CODE" detail="Maior esforço pode melhorar tarefas complexas e consumir mais tokens.">
                <select value={aiSettings.code.reasoning} onChange={e => setAiSettings(old => ({ ...old, code: { ...old.code, reasoning: e.target.value } }))}><option value="low">Baixo</option><option value="medium">Médio</option></select>
              </SettingRow>
              <div className="ai-key-actions"><button className="primary-btn" onClick={saveAISettings} disabled={aiSettingsBusy}>{aiSettingsBusy ? 'Salvando...' : 'Salvar modelos e raciocínio'}</button><span>Somente Luna está ativa nesta versão. Terra, Sol e Astra permanecem desativados.</span></div>
            </div>
          </>}
          {personalizationTab === 'Modelos da IA' && <div className="settings-card">
            {/* v73m: IA gratuita (teste) no lugar da Luna */}
            <h3>IA gratuita (teste)</h3><p>Troca o cérebro da Miku por uma IA sem custo. Antes, cole a chave em Chaves de API. Imagens e vozes da OpenAI continuam pagas.</p>
            <SettingRow label="Quem pensa no lugar da Miku" detail="As gratuitas têm limite de pedidos: ela pode esperar entre um passo e outro, ou parar no meio.">
              <select value={aiSettings.gratis || ''} onChange={e => setAiSettings(old => ({ ...old, gratis: e.target.value }))}><option value="">Luna (OpenAI, paga)</option><option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite (grátis)</option><option value="gemini-3.8-flash">Gemini 3.8 Flash (grátis, menos pedidos)</option><option value="glm-4.7-flash">GLM-4.7 Flash (grátis)</option></select>
            </SettingRow>
            <div className="ai-key-actions"><button className="primary-btn" onClick={saveAISettings} disabled={aiSettingsBusy}>{aiSettingsBusy ? 'Salvando...' : 'Salvar escolha'}</button></div>
            {/* v72o: criação direta + limite de gasto por criação */}
            <h3>Criação direta</h3><p>A Miku recebe o roteiro e faz o vídeo inteiro sozinha, sem pedir aprovação. Se aparecer um problema, ela resolve e guarda a solução para os próximos vídeos.</p>
            <SettingRow label="Criar sem pedir aprovação" detail="Ligado: as decisões (elenco, voz, cenários, fotos) já contam como aprovadas. Desligado: ela pergunta antes, como era.">
              <select value={aiSettings.criacao?.direta === false ? 'nao' : 'sim'} onChange={e => setAiSettings(old => ({ ...old, criacao: { ...(old.criacao || { limite: 0.6 }), direta: e.target.value === 'sim' } }))}><option value="sim">Ligado</option><option value="nao">Desligado</option></select>
            </SettingRow>
            <SettingRow label="Limite de gasto por criação (US$)" detail="Quanto cada vídeo pode gastar na OpenAI. Chegou no limite: ela para as ferramentas pagas e avisa o que faltou. Vale para 2D, CODE, SÉRIE e CURTAS.">
              <input type="number" min={0.05} max={100} step={0.05} value={aiSettings.criacao?.limite ?? 0.6} onChange={e => setAiSettings(old => ({ ...old, criacao: { ...(old.criacao || { direta: true }), limite: Number(e.target.value) } }))} style={{ width: 110, background: 'transparent', color: 'inherit', border: '1px solid rgba(255,255,255,.16)', borderRadius: 8, padding: '7px 10px' }}/>
            </SettingRow>
            <SettingRow label="Mostrar o gasto no chat de criação" detail="Ligado: aparece o selo &quot;Gasto: US$ X&quot; ao lado do campo de texto. Desligado: o selo some (o gasto continua sendo anotado e o limite continua valendo).">
              <select value={aiSettings.criacao?.mostrarCusto === false ? 'nao' : 'sim'} onChange={e => setAiSettings(old => ({ ...old, criacao: { ...(old.criacao || { direta: true, limite: 0.6 }), mostrarCusto: e.target.value === 'sim' } }))}><option value="sim">Ligado</option><option value="nao">Desligado</option></select>
            </SettingRow>
            <div className="ai-key-actions"><button className="primary-btn" onClick={saveAISettings} disabled={aiSettingsBusy}>{aiSettingsBusy ? 'Salvando...' : 'Salvar criação direta'}</button></div>
          </div>}
          {personalizationTab === 'Chaves de API' && <>
            {/* v71c: chaves de API (OpenAI, Poly Pizza, Sketchfab) */}
            <ApiKeysCard notify={notify} onOpenAIChange={setAiConfigured}/>
            <div className="settings-card">
              <h3>Importar de um arquivo .env</h3><p>Outra forma de configurar: escolha um arquivo .env com OPENAI_API_KEY, POLYPIZZA_API_KEY e SKETCHFAB_API_TOKEN.</p>
              <div className="connection-status"><span className={`status-dot ${aiConfigured ? '' : 'muted-dot'}`}/> {aiConfigured ? 'Chave OpenAI configurada' : 'Chave OpenAI não configurada'}</div>
              <div className="ai-key-actions"><button className="primary-btn" onClick={importOpenAIKey}><ShieldCheck size={14}/> Importar chave do arquivo .env</button><span>Selecione o .env do ARISE LUNA. A chave não será exibida nem salva em texto aberto.</span></div>
            </div>
          </>}
          {personalizationTab === 'Skills' && <>
            <SkillLibraryManager notify={notify}/>
            <details className="settings-more">
              <summary>Recursos em preparação (6)</summary>
              <div className="skill-grid">
                <Skill icon={<Activity/>} title="Inteligência de vídeo de referência" desc="Amostragem de quadros por segundo, candidatos a cortes, metadados, loudness e espectrograma no modo CODE."/>
                <Skill icon={<FileText/>} title="Roteiro audiovisual" desc="Organizar ideia, narrativa, cenas, falas e duração."/>
                <Skill icon={<Layers/>} title="Bíblia de projeto" desc="Definir identidade, personagens, regras e continuidade."/>
                <Skill icon={<Clapperboard/>} title="Storyboard" desc="Transformar roteiro em planos, cenas e instruções visuais."/>
                <Skill icon={<Code2/>} title="Animação por código" desc="Estruturar componentes, movimentos, câmeras e tempos."/>
                <Skill icon={<Gauge/>} title="Controle de qualidade" desc="Revisar quadros, sincronização, áudio e render final."/>
              </div>
            </details>
          </>}
          {personalizationTab === 'Workspaces' && <WorkspaceAccessPanel notify={notify}/>}
          {personalizationTab === 'Conectores' && <div className="settings-card"><EmptyState title="Nenhum conector disponível ainda" detail="As integrações com serviços e APIs serão adicionadas nesta área."/></div>}
          {personalizationTab === 'Plugins' && <div className="settings-card"><EmptyState title="Nenhum plugin instalado" detail="O catálogo de extensões será disponibilizado em uma próxima etapa."/></div>}
          </section>
        </div>}
        </>}
      </div>
    </main>

    {searchOpen && <div className="global-search-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSearchOpen(false) }}>
      <section className="global-search-modal" role="dialog" aria-modal="true" aria-label="Procurar no ARISE CODE">
        <div className="global-search-input-row">
          <Search size={18}/>
          <input autoFocus value={globalSearch} onChange={e => setGlobalSearch(e.target.value)} placeholder="Procurar no ARISE CODE..." />
          <button className="icon-btn" onClick={() => setSearchOpen(false)} title="Fechar"><X size={18}/></button>
        </div>
        <div className="global-search-categories">
          {['Todos', 'Artefatos', 'Sessões', 'Code', 'Projetos', 'Agendados'].map(category => <button key={category} className={searchCategory === category ? 'selected' : ''} onClick={() => setSearchCategory(category)}>{category}</button>)}
        </div>
        <div className="global-search-results">
          {(!globalSearch.trim() || projects.some(p => `${p.name} ${p.description}`.toLowerCase().includes(globalSearch.toLowerCase()))) && (searchCategory === 'Todos' || searchCategory === 'Projetos') && <>
            <div className="global-search-section-title">Projetos</div>
            {projects.filter(p => !globalSearch.trim() || `${p.name} ${p.description}`.toLowerCase().includes(globalSearch.toLowerCase())).map(project => <button className="global-search-result" key={project.id} onClick={() => { setSearchOpen(false); if (project.mode === 'serie') void switchSeriesMode(project.id); else if (project.mode === 'code') openCodeProject(project.id); else void openProject(project.id) }}><Folder size={17}/><span><strong>{project.name}</strong><small>{project.description}</small></span><ArrowRight size={14}/></button>)}
          </>}
          {(searchCategory === 'Todos' || searchCategory === 'Sessões') && (!globalSearch.trim() || 'conversa recente sessão análise de referência'.includes(globalSearch.toLowerCase())) && <>
            <div className="global-search-section-title">Recentes</div>
            <button className="global-search-result" onClick={() => { setPage('chat'); setWorkspaceTab('Chat'); setSearchOpen(false) }}><MessageSquare size={17}/><span><strong>Conversa atual</strong><small>{currentProject?.name ?? 'Espaço geral'} · sessão local</small></span><ArrowRight size={14}/></button>
          </>}
          {(searchCategory === 'Todos' || searchCategory === 'Artefatos') && (!globalSearch.trim() || 'biblia roteiro storyboard relatorio documento'.includes(globalSearch.toLowerCase())) && <button className="global-search-result" onClick={() => { setPage('artifacts'); setSearchOpen(false) }}><FileText size={17}/><span><strong>Biblioteca de artefatos</strong><small>Documentos e materiais do ambiente</small></span><ArrowRight size={14}/></button>}
          {globalSearch.trim() && !projects.some(p => `${p.name} ${p.description}`.toLowerCase().includes(globalSearch.toLowerCase())) && searchCategory !== 'Todos' && <div className="global-search-empty">Nenhum resultado encontrado nesta categoria.</div>}
          {searchCategory === 'Code' && <div className="global-search-empty">A pesquisa em código será habilitada quando o índice dos arquivos do projeto estiver conectado.</div>}
          {searchCategory === 'Agendados' && <div className="global-search-empty">Você ainda não possui tarefas agendadas. O agendador será integrado em uma próxima etapa.</div>}
          {(searchCategory === 'Todos' || searchCategory === 'Sessões') && <div className="global-search-actions">
            <div className="global-search-section-title">Ações</div>
            <button onClick={() => { setPage('chat'); setWorkspaceTab('Chat'); setSearchOpen(false); notify('A criação e o histórico de sessões independentes serão implementados na próxima etapa.') }}><Plus size={16}/> Nova sessão</button>
            <button onClick={() => { setSearchOpen(false); setPage('artifacts'); notify('O criador de documentos será implementado na biblioteca de artefatos.') }}><FileText size={16}/> Novo documento</button>
            <button onClick={() => { setSearchOpen(false); setPage('artifacts'); notify('A criação de apresentações será adicionada aos artefatos.') }}><LayoutDashboard size={16}/> Nova apresentação</button>
            <button onClick={() => { setSearchOpen(false); setPage('artifacts'); notify('O estúdio de design será adicionado aos artefatos.') }}><WandSparkles size={16}/> Novo design</button>
          </div>}
        </div>
        <div className="global-search-footer"><span>Fechar <kbd>Esc</kbd></span><span>Resultados em tempo real</span><span>Atalho <kbd>Ctrl</kbd> + <kbd>K</kbd></span></div>
      </section>
    </div>}
    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { setModal(false); setEditingProject(null); setProjectName(''); setProjectDescription('') } }}>
      <div className="modal">
        <div className="modal-head"><div><span className="eyebrow">{editingProject ? 'CONFIGURAÇÃO DO ESPAÇO' : 'NOVO ESPAÇO'}</span><h2>{editingProject ? 'Editar projeto' : 'Criar projeto'}</h2></div><button className="icon-btn" onClick={() => { setModal(false); setEditingProject(null); setProjectName(''); setProjectDescription('') }}><X size={18}/></button></div>
        <label>Nome do projeto<input autoFocus ref={el => { if (el && !el.dataset.focused) { el.dataset.focused = "1"; window.ariseDesktop?.refocus?.(); setTimeout(() => el.focus(), 60) } }} value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="Ex.: Série de animação"/></label>
        <label>Descrição <span className="optional">opcional</span><textarea value={projectDescription} onChange={e => setProjectDescription(e.target.value)} placeholder="Qual é o objetivo deste projeto?"/></label>
        <div className="modal-actions"><button className="secondary-btn" onClick={() => { setModal(false); setEditingProject(null); setProjectName(''); setProjectDescription('') }}>Cancelar</button><button className="primary-btn" disabled={!projectName.trim() || projectBusy} onClick={editingProject ? saveProject : createProject}>{editingProject ? <Check size={15}/> : <Plus size={15}/>} {projectBusy ? 'Salvando...' : editingProject ? 'Salvar alterações' : 'Criar projeto'}</button></div>
      </div>
    </div>}
    {imageViewer && <div className="image-viewer-backdrop" role="dialog" aria-modal="true" aria-label="Visualizar imagem" onMouseDown={event => { if (event.target === event.currentTarget) setImageViewer(null) }}>
      <section className="image-viewer-panel">
        <header className="image-viewer-toolbar"><div className="image-viewer-title"><Image size={16}/><span>{imageViewer.label.split(/[\\/]/).pop()}</span></div><div className="image-viewer-controls"><a href={imageViewer.src} download={imageViewer.label.split(/[\\/]/).pop() || 'imagem.png'} title="Baixar imagem"><Download size={17}/></a><button type="button" onClick={() => void shareGeneratedImage()} title="Compartilhar imagem"><Share2 size={17}/></button><button type="button" onClick={() => setImageViewer(null)} title="Fechar"><X size={18}/></button></div></header>
        <div className="image-viewer-stage"><img src={imageViewer.src} alt={imageViewer.label}/></div>
        <div className="image-viewer-editbar"><div className="image-edit-input"><WandSparkles size={17}/><input value={imageEditPrompt} onChange={event => setImageEditPrompt(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') prepareImageEdit() }} placeholder="Descreva as alterações que deseja fazer..."/><button type="button" onClick={prepareImageEdit} disabled={!imageEditPrompt.trim()}><Send size={16}/> Preparar edição</button></div><div className="image-viewer-footnote">A edição será enviada como um novo pedido no CHAT; a imagem original será preservada.</div></div>
      </section>
    </div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}

function pageTitle(page: Page) { return ({ chat: 'Conversa', search: 'Procurar', projects: 'Projetos', 'project-detail': 'Projeto', artifacts: 'Biblioteca', settings: 'Configurações', motion: 'ARISE MOTION', vozes: 'Vozes', ferramentas: 'Ferramentas' } as const)[page] }
// v71d: seções das Configurações (menu da esquerda)
const SETTINGS_GROUPS: Array<{ title: string; items: Array<{ id: string; icon: React.ReactNode; desc: string }> }> = [
  { title: 'APLICATIVO', items: [{ id: 'Geral', icon: <Settings size={15}/>, desc: 'Aparência, idioma e informações do ARISE CODE.' }] },
  { title: 'INTELIGÊNCIA', items: [
    { id: 'Modelos da IA', icon: <Sparkles size={15}/>, desc: 'Escolha o modelo e o raciocínio da Miku no CHAT e no CODE.' },
    { id: 'Chaves de API', icon: <ShieldCheck size={15}/>, desc: 'Chaves dos serviços usados pelo app. Ficam guardadas com criptografia neste computador.' }] },
  { title: 'RECURSOS', items: [
    { id: 'Skills', icon: <Zap size={15}/>, desc: 'Procedimentos que a Miku segue em cada tipo de trabalho.' },
    { id: 'Workspaces', icon: <Folder size={15}/>, desc: 'Pastas do computador que o app pode acessar.' },
    { id: 'Conectores', icon: <Layers size={15}/>, desc: 'Serviços externos e fontes de conteúdo ligados ao ARISE CODE.' },
    { id: 'Plugins', icon: <Boxes size={15}/>, desc: 'Extensões com ferramentas extras para o ambiente.' }] }
]
function PageHeading({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return <div className="page-heading"><div className="heading-icon">{icon}</div><div><h1>{title}</h1><p>{subtitle}</p></div></div>
}
function ProjectSidebarItem({ project, active, open, edit, remove, pin }: { project: Project; active: boolean; open: () => void; edit: () => void; remove: () => void; pin: () => void }) {
  return <div className={`project-sidebar-row ${active ? 'selected' : ''}`}><button className="project-sidebar-open" onClick={open}><Folder size={14}/><span>{project.name}</span></button><details className="project-sidebar-menu"><summary title="Mais opções"><MoreHorizontal size={14}/></summary><div className="project-actions-popover"><button onClick={edit}><Pencil size={14}/> Renomear / editar</button><button onClick={pin}><Pin size={14}/> {project.pinned ? 'Desafixar' : 'Fixar'}</button><button className="danger" onClick={remove}><Trash2 size={14}/> Excluir projeto</button></div></details></div>
}

function ProjectCard({ project, open, pin, edit, remove }: { project: Project; open: () => void; pin: () => void; edit: () => void; remove?: () => void }) {
  return <div className="project-card"><button className="project-card-main" onClick={open}><div className="project-card-icon"><FolderOpen size={19}/></div><div><strong>{project.name}</strong><span>{project.description}</span><small title={project.path || ''}>Atualizado {project.updated}{project.path ? ' · Pasta local criada' : ''}</small></div></button><details className="project-actions-menu"><summary title="Mais opções"><MoreHorizontal size={17}/></summary><div className="project-actions-popover"><button onClick={edit}><Pencil size={14}/> Renomear / editar</button><button onClick={pin}><Pin size={14}/> {project.pinned ? 'Desafixar' : 'Fixar'}</button>{remove && <button className="danger" onClick={remove}><Trash2 size={14}/> Excluir projeto</button>}</div></details></div>
}
function SkillLibraryManager({ notify }: { notify: (message: string) => void }) {
  const [items, setItems] = useState<Array<{ id: string; name: string; description: string; purpose: string; specialty: string; version: string }>>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const reload = async () => { try { setItems(await window.ariseDesktop?.skills.list() || []) } catch (error) { notify(`Não foi possível carregar as Skills: ${(error as Error).message}`) } }
  useEffect(() => { void reload() }, [])
  async function remove(item: typeof items[number]) {
    if (!window.confirm(`Excluir definitivamente a Skill "${item.name}" e seus arquivos? Esta ação não pode ser desfeita.`)) return
    setBusyId(item.id)
    try { const result = await window.ariseDesktop?.skills.delete(item.id); if (result?.deleted) { setItems(old => old.filter(skill => skill.id !== item.id)); notify(`Skill "${item.name}" excluída.`) } else notify('A Skill não foi encontrada.') }
    catch (error) { notify(`Não foi possível excluir a Skill: ${(error as Error).message}`) }
    finally { setBusyId(null) }
  }
  return <section className="skill-library-manager"><div className="skill-library-heading"><strong>Skills instaladas</strong><span>{items.length} no catálogo</span></div>{items.map(item => <div className="skill-library-row" key={item.id}><div><strong>{item.name}</strong><small>{item.id} · v{item.version || '1'}</small><p>{item.description || item.purpose}</p></div><details className="skill-actions-menu"><summary title="Mais opções"><MoreHorizontal size={17}/></summary><div className="project-actions-popover"><button className="danger" disabled={busyId === item.id || ['video-production','development','general','reference-video-intelligence'].includes(item.id)} title={['video-production','development','general','reference-video-intelligence'].includes(item.id) ? 'Skill protegida' : 'Excluir Skill'} onClick={() => void remove(item)}><Trash2 size={14}/> {busyId === item.id ? 'Excluindo…' : 'Excluir Skill'}</button></div></details></div>)}</section>
}

function Skill({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return <div className="skill-card"><div className="skill-icon">{icon}</div><div><strong>{title}</strong><p>{desc}</p><span className="coming-tag">ESTRUTURA PREPARADA</span></div></div>
}
function Artifact({ icon, name, kind, status }: { icon: React.ReactNode; name: string; kind: string; status: string }) {
  return <div className="artifact-card"><div className="artifact-icon">{icon}</div><div><strong>{name}</strong><span>{kind}</span></div><small>{status}</small></div>
}
function SettingRow({ label, detail, children }: { label: string; detail: string; children: React.ReactNode }) {
  return <div className="setting-row"><div><strong>{label}</strong><span>{detail}</span></div>{children}</div>
}
function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><div className="empty-icon"><Archive size={20}/></div><strong>{title}</strong><span>{detail}</span></div>
}
function TaskManagerPanel({ projectId, projectName, notify }: { projectId: string; projectName: string; notify: (s: string) => void }) {
  type Task = { id: string; projectId: string; title: string; description: string; specialist: string; status: string; steps: { title: string; status: string }[]; createdAt: string; updatedAt: string }
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [specialist, setSpecialist] = useState('core')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [goal, setGoal] = useState('')
  const goalInputRef = useRef<HTMLTextAreaElement | null>(null)
  const [planning, setPlanning] = useState(false)
  const [interviewOpen, setInterviewOpen] = useState(false)
  const [skillId, setSkillId] = useState('video-production')
  const [discoveryMessages, setDiscoveryMessages] = useState<Message[]>([])
  const [discoveryInput, setDiscoveryInput] = useState('')
  const [discoverySending, setDiscoverySending] = useState(false)
  const [plan, setPlan] = useState<{ summary: string; tasks: Array<{ title: string; description: string; specialist: string; dependsOn: number[]; steps: { title: string; status: string }[] }> } | null>(null)
  const [workflows, setWorkflows] = useState<any[]>([])
  const [interruptedVideoJobs, setInterruptedVideoJobs] = useState<any[]>([])
  const [activeVideoJobs, setActiveVideoJobs] = useState<any[]>([])
  const [activeJobsLoading, setActiveJobsLoading] = useState(false)
  const [interruptedJobsLoading, setInterruptedJobsLoading] = useState(false)
  const [learnings, setLearnings] = useState<any[]>([])
  const [experiences, setExperiences] = useState<any[]>([])
  const [workflowBusyId, setWorkflowBusyId] = useState<string | null>(null)
  const [workflowResult, setWorkflowResult] = useState('')
  const [workflowResolvingTaskId, setWorkflowResolvingTaskId] = useState<string | null>(null)
  async function refreshVideoJobs() {
    if (!window.ariseDesktop?.video?.listJobs) return
    setActiveJobsLoading(true)
    try {
      const items = await window.ariseDesktop.video.listJobs(projectId)
      setActiveVideoJobs(Array.isArray(items) ? items.filter((job: any) => ['queued', 'running', 'starting'].includes(String(job.status || '').toLowerCase())) : [])
    } catch (error) {
      notify(`Não foi possível atualizar o acompanhamento audiovisual: ${(error as Error).message}`)
    } finally { setActiveJobsLoading(false) }
  }
  useEffect(() => {
    void refreshVideoJobs()
    const timer = window.setInterval(() => { void refreshVideoJobs() }, 4000)
    return () => window.clearInterval(timer)
  }, [projectId])
  async function refresh() {
    if (!window.ariseDesktop?.tasks) { setLoading(false); notify('O gerenciador de tarefas não está disponível nesta execução.'); return }
    setLoading(true)
    try {
      const [taskItems, workflowItems, learningItems, experienceItems] = await Promise.all([window.ariseDesktop.tasks.list(projectId), window.ariseDesktop.workflows.list(projectId), window.ariseDesktop.workflows.learnings(projectId), window.ariseDesktop.workflows.experiences(projectId)])
      setTasks(taskItems); setWorkflows(workflowItems); setLearnings(learningItems); setExperiences(experienceItems)
      if (window.ariseDesktop.video?.listInterruptedJobs) {
        setInterruptedJobsLoading(true)
        try { setInterruptedVideoJobs(await window.ariseDesktop.video.listInterruptedJobs(projectId)) }
        catch (jobError) { setInterruptedVideoJobs([]); notify(`Não foi possível consultar jobs audiovisuais interrompidos: ${(jobError as Error).message}`) }
        finally { setInterruptedJobsLoading(false) }
      } else setInterruptedVideoJobs([])
    }
    catch (error) { notify(`Não foi possível carregar as tarefas: ${(error as Error).message}`) }
    finally { setLoading(false); setInterruptedJobsLoading(false) }
  }
  useEffect(() => { void refresh() }, [projectId])
  const skillProfiles: Record<string, { name: string; description: string; instructions: string }> = {
    'video-production': { name: 'Produção audiovisual', description: 'Roteiros, personagens, storyboard, áudio e produção com Remotion.', instructions: 'Conduza uma conversa natural de descoberta para produção audiovisual. Primeiro identifique o ponto de partida: a pessoa já tem narração, tem roteiro mas precisa de narração, ou precisa de ideias e roteiro. Pergunte uma coisa de cada vez e adapte a próxima pergunta à resposta. Descubra apenas o que for relevante: tema/ideia, público, duração, formato/plataforma, roteiro/narração, referências visuais, personagens/continuidade, estilo de animação, áudio e ferramentas. Remotion é o motor de vídeo preferencial para composição e renderização, salvo se o usuário indicar outra necessidade. Se a pessoa já tiver áudio ou materiais, não pergunte novamente por eles; pergunte como serão usados. Ofereça sugestões quando solicitado. Não despeje questionário, não repita perguntas respondidas, não gere tarefas nem afirme executar nada. Quando houver informação suficiente para planejar, resuma o briefing em linguagem natural e diga que pode preparar o plano; aguarde o usuário pedir para gerar o plano.' },
    development: { name: 'Desenvolvimento de software', description: 'Arquitetura, funcionalidades, integrações, testes e entrega.', instructions: 'Conduza uma conversa natural de descoberta para desenvolvimento. Pergunte uma coisa por vez, adapte-se às respostas e não repita informações. Entenda objetivo, código existente, stack, ambiente, requisitos, restrições, critérios de aceite e preferências de aprovação. Não despeje questionário nem gere tarefas antes de haver briefing suficiente. Resuma o entendimento e aguarde o usuário pedir o plano.' },
    general: { name: 'Planejamento geral', description: 'Organização de projetos, pesquisa, entregáveis e etapas.', instructions: 'Conduza uma conversa natural para entender o objetivo, materiais existentes, entregáveis, restrições, prazo e forma de colaboração. Pergunte uma coisa por vez, sem questionário rígido ou perguntas repetidas. Ofereça sugestões se solicitado. Quando houver informação suficiente, resuma o briefing e aguarde o pedido para gerar o plano.' }
  }
  async function sendDiscoveryMessage(text: string) {
    const clean = text.trim()
    if (!clean || discoverySending) return
    const nextMessages: Message[] = [...discoveryMessages, { role: 'user', text: clean }]
    setDiscoveryMessages(nextMessages); setDiscoveryInput(''); setDiscoverySending(true)
    try {
      const result = await window.ariseDesktop!.ai.chat({ projectId, projectName, projectDescription: 'Projeto ativo no ARISE CODE', mode: 'code', workflowPlanning: true, messages: nextMessages, projectInstructions: `MODO DE DESCOBERTA DE WORKFLOW (somente leitura). Não execute entrevista de Skill de produção. Consulte arquivos e documentos do projeto para fundamentar o planejamento. Não crie arquivos, tarefas ou workflows nesta conversa; isso será feito pelo botão Gerar plano. Não faça perguntas de intake audiovisual. Só pergunte se faltar um dado indispensável para definir as etapas. Objetivo inicial: ${goal}. Considere todo o histórico enviado.` })
      setDiscoveryMessages(current => [...current, { role: 'assistant', text: result.text }])
    } catch (error) { notify(`Não foi possível continuar a conversa: ${(error as Error).message}`) }
    finally { setDiscoverySending(false) }
  }
  function prepareInterview() {
    if (!goal.trim()) return
    const text = goal.toLowerCase()
    const isWorkflowPlanning = /workflow|multi[- ]step|fluxo multietapas|fluxo de trabalho|orquestrador|teste de fluxo/.test(text)
    const selected = isWorkflowPlanning ? 'general' : /vídeo|video|anima|remotion|episódio|roteiro|personagem|storyboard|audiovisual/.test(text) ? 'video-production' : /software|aplicativo|app|código|programa|site|sistema|api|banco de dados|desenvolv/.test(text) ? 'development' : 'general'
    setSkillId(selected); setDiscoveryMessages([]); setDiscoveryInput(''); setInterviewOpen(true); setPlan(null)
    const intro = `Quero começar um novo trabalho: ${goal.trim()}`
    void (async () => {
      setDiscoverySending(true)
      try {
        const result = await window.ariseDesktop!.ai.chat({ projectId, projectName, projectDescription: 'Projeto ativo no ARISE CODE', mode: 'code', workflowPlanning: true, messages: [{ role: 'user', text: intro }], projectInstructions: `MODO DE DESCOBERTA DE WORKFLOW (somente leitura). Não inicie entrevista de Skill audiovisual nem pergunte se o usuário já tem narração, roteiro ou ideias. Primeiro consulte a estrutura e os documentos relevantes do projeto. Interprete o objetivo como planejamento de workflow, não como início de produção. Não crie arquivos, tarefas ou workflows nesta conversa; isso será feito pelo botão Gerar plano. Se o objetivo estiver claro, não faça perguntas: apresente o entendimento e aguarde o pedido para gerar o plano. Objetivo inicial: ${goal.trim()}.` })
        setDiscoveryMessages([{ role: 'user', text: intro }, { role: 'assistant', text: result.text }])
      } catch (error) { notify(`Não foi possível iniciar a conversa: ${(error as Error).message}`) }
      finally { setDiscoverySending(false) }
    })()
  }
  async function generatePlan() {
    if (!goal.trim() || planning) return
    setPlanning(true); setPlan(null)
    try {
      const result = await window.ariseDesktop!.ai.plan({ projectId, projectName, projectDescription: 'Projeto ativo no ARISE CODE', goal: goal.trim(), skillId, skillName: skillProfiles[skillId].name, interviewAnswers: { conversation: discoveryMessages.map(message => `${message.role === 'user' ? 'Usuário' : 'Miku'}: ${message.text}`).join('\n\n') } })
      const createdTasks = await window.ariseDesktop!.tasks.createBatch(result.tasks.map(task => ({ ...task, projectId })))
      await window.ariseDesktop!.workflows.create({ projectId, goal: goal.trim(), summary: result.summary, tasks: createdTasks })
      setPlan({ summary: result.summary, tasks: result.tasks })
      setInterviewOpen(false)
      await refresh()
      notify('Fluxo multietapas criado e persistido. As dependências foram registradas automaticamente.')
    } catch (error) { notify(`Não foi possível gerar e registrar o plano: ${(error as Error).message}`) }
    finally { setPlanning(false) }
  }
  async function runWorkflow(workflow: any) {
    if (workflowBusyId) return
    const restartSensitiveTask = (workflow.tasks || []).find((task: any) => ['pending', 'running'].includes(task.status) && /reinicializa|rein[ií]cio|reiniciar.{0,30}aplicativo|fechar.{0,20}aplicativo/i.test(`${task.title || ''} ${task.description || ''}`))
    const userConfirmedRestart = restartSensitiveTask ? window.confirm(`Confirmação necessária para continuar o teste.\n\nVocê confirma que fechou completamente e abriu novamente o ARISE CODE?\n\nTarefa: ${restartSensitiveTask.title}\n\nEsta confirmação será registrada como relato explícito do usuário, não como evidência técnica independente.`) : false
    if (restartSensitiveTask && !userConfirmedRestart) return
    setWorkflowBusyId(workflow.id); setWorkflowResult('')
    try {
      let current = await window.ariseDesktop!.workflows.start(workflow.id, projectId)
      if (current.status === 'completed') {
        setWorkflowResult('Este workflow já estava concluído e verificado. A retomada não executou novamente nenhuma tarefa.')
        await refresh()
        notify('Workflow já concluído e verificado.')
        return
      }
      const executionNotes: string[] = []
      const maxTasksPerRun = 3
      let processed = 0
      while (processed < maxTasksPerRun) {
        const claim = await window.ariseDesktop!.workflows.claimNextTask(workflow.id, projectId)
        current = claim.workflow
        if (!claim.task) break
        const task = claim.task
        processed += 1
        const taskCheckpoints = (current.checkpoints || []).filter((item: any) => item.taskId === task.id).slice(-20)
        const resumeContext = task.resumeFromInterrupted
          ? `Esta tarefa foi interrompida anteriormente. Verifique primeiro os artefatos existentes e estes checkpoints antes de repetir qualquer ação: ${JSON.stringify(taskCheckpoints)}. Preserve resultados íntegros.`
          : 'Esta é uma execução de tarefa selecionada pelo orquestrador. Não execute outras tarefas do workflow.'
        const restartEvidence = userConfirmedRestart ? 'CONFIRMAÇÃO EXPLÍCITA DO USUÁRIO: o usuário confirmou nesta ação da interface que fechou completamente e reabriu o ARISE CODE. Registre isso como user_reported_confirmation, nunca como evidência técnica independente. Se esta tarefa aguardava essa confirmação e o arquivo/checkpoint estiver íntegro, registre checkpoint verification com evidência {status: \"verified\", userReportedRestart: true, independentRestartProof: false} e conclua a tarefa sem repetir o trabalho.' : 'Nenhuma confirmação adicional de reinicialização foi fornecida nesta retomada. Não invente evidências.'
        const instruction = `EXECUTE SOMENTE ESTA TAREFA DO WORKFLOW ${workflow.id}.
${restartEvidence}
Tarefa ID: ${task.id}
Título: ${task.title}
Descrição e resultado esperado: ${task.description || '(não especificado)'}
Especialista designado: ${task.specialist || 'core'}
Etapas planejadas: ${JSON.stringify(task.steps || [])}
Dependências já concluídas: ${JSON.stringify(task.dependsOn || [])}
${resumeContext}
O ORQUESTRADOR JÁ REGISTROU ESTA TAREFA COMO running e criou um checkpoint de seleção. Agora realize o trabalho concreto usando as ferramentas disponíveis. Não responda apenas com um plano. Não altere outras tarefas. Ao terminar, verifique o resultado; grave workflow_checkpoint com type=verification e evidência concreta; depois chame workflow_update_task com status=completed e um resumo verificável. Se não puder concluir, chame workflow_update_task com status=failed ou blocked e explique o motivo real. Nunca declare conclusão sem evidência. A confirmação do usuário de que o aplicativo foi reiniciado pode ser usada como relato do usuário, mas não invente evidência técnica que não esteja disponível.`
        const result = await window.ariseDesktop!.ai.chat({ projectId, projectName, projectDescription: 'Projeto ativo no ARISE CODE', mode: 'code', workflowId: workflow.id, messages: [{ role: 'user', text: instruction }] })
        const trace = Array.isArray(result.toolTrace) ? result.toolTrace : []
        const workflowTrace = trace.filter((item: any) => ['workflow_add_tasks', 'workflow_update_task', 'workflow_checkpoint', 'workflow_record_experience', 'workflow_record_learning'].includes(item.name))
        executionNotes.push(`Tarefa ${task.title}: ${result.text || 'Sem resposta textual.'}`)
        executionNotes.push(`Diagnóstico da chamada: workflowId=${workflow.id}; activeWorkflowTools=${workflowTrace.length}; toolCalls=${result.toolCallsExecuted ?? 'desconhecido'}; toolsUsed=${trace.map((item: any) => `${item.name}:${item.status}`).join(', ') || 'nenhuma ferramenta registrada'}.`)
        current = await window.ariseDesktop!.workflows.get(workflow.id, projectId)
        await refresh()
        const persistedTask = current.tasks.find((item: any) => item.id === task.id)
        const verification = (current.checkpoints || []).some((item: any) => item.taskId === task.id && item.type === 'verification' && item.evidence)
        if (persistedTask?.status === 'completed' && verification) {
          executionNotes.push(`Verificação persistida: tarefa ${task.id} concluída com checkpoint de verificação.`)
          continue
        }
        if (persistedTask?.status === 'completed' && !verification) {
          current = await window.ariseDesktop!.workflows.pause(workflow.id, projectId, `A tarefa ${task.title} foi marcada como concluída, mas não possui checkpoint de verificação com evidência. Revisão necessária.`)
          executionNotes.push(`Bloqueio de integridade: ${task.title} não possui checkpoint de verificação.`)
          break
        }
        if (persistedTask?.status === 'running') {
          const diagnostic = workflowTrace.length ? `O agente chamou ${workflowTrace.length} ferramenta(s) do workflow, mas não concluiu a tarefa.` : 'O agente não chamou nenhuma ferramenta do workflow nesta resposta; a execução intelectual não produziu atualização persistida.'
          current = await window.ariseDesktop!.workflows.prepareResume(workflow.id, projectId, `${diagnostic} Tarefa: ${task.title}. Resposta: ${String(result.text || '').slice(0, 900)}`)
          executionNotes.push(`Execução pausada: ${task.title} permaneceu em andamento sem conclusão verificável. ${diagnostic}`)
        } else {
          current = await window.ariseDesktop!.workflows.pause(workflow.id, projectId, `A tarefa ${task.title} terminou sem estado completed e checkpoint de verificação. Estado observado: ${persistedTask?.status || 'não encontrado'}. ${persistedTask?.error || ''}`)
          executionNotes.push(`Execução pausada: ${task.title} terminou no estado ${persistedTask?.status || 'desconhecido'}.`)
        }
        break
      }
      current = await window.ariseDesktop!.workflows.get(workflow.id, projectId)
      setWorkflowResult(executionNotes.join('\n\n') || (current.status === 'completed' ? 'Workflow concluído e verificado.' : `Nenhuma tarefa elegível. Estado: ${current.status}.`))
      await refresh()
      notify(current.status === 'completed' ? 'Workflow concluído com todas as etapas verificadas.' : `Execução encerrada no estado: ${current.status}. O progresso persistido foi preservado.`)
    } catch (error) {
      await window.ariseDesktop!.workflows.pause(workflow.id, projectId, (error as Error).message).catch(() => {})
      await refresh()
      notify(`O fluxo foi pausado por segurança: ${(error as Error).message}`)
    } finally { setWorkflowBusyId(null) }
  }
  async function resolveOperationalBlock(workflow: any, task: any) {
    const reason = String(task.blockReason || task.error || 'Motivo legado não classificado.')
    const confirmed = window.confirm(`A tarefa está bloqueada.

Tarefa: ${task.title}
Motivo registrado: ${reason}

Confirme somente se você verificou que esta tarefa NÃO exige aprovação, autorização de segurança, publicação, pagamento, exclusão ou outra ação sensível. A confirmação apenas reclassifica uma interrupção operacional para permitir retomada; não aprova ações protegidas.`)
    if (!confirmed) return
    setWorkflowResolvingTaskId(task.id)
    try {
      const resolution = await window.ariseDesktop!.workflows.resolveOperationalBlock(workflow.id, projectId, task.id, true)
      const persisted = await window.ariseDesktop!.workflows.get(workflow.id, projectId)
      const persistedTask = persisted.tasks.find((item: any) => item.id === task.id)
      if (!persistedTask) throw new Error('A tarefa não foi encontrada na leitura de retorno do workflow.')
      if (persistedTask.status !== 'pending' || persistedTask.blockType) {
        throw new Error(`A resolução não foi confirmada na persistência. Estado lido: status=${persistedTask.status}; blockType=${persistedTask.blockType || 'null'}.`)
      }
      await refresh()
      setWorkflowResult(`Bloqueio reclassificado e confirmado por leitura de retorno. Workflow: ${workflow.id}. Tarefa: ${task.id}. Estado persistido: pending. Checkpoint de recuperação: ${(resolution.checkpoints || []).slice(-1)[0]?.id || 'registrado'}. A retomada está disponível; nenhuma tarefa foi executada por esta ação.`)
      notify('Bloqueio resolvido e confirmado na persistência. Agora você pode retomar o workflow.')
    } catch (error) {
      const message = (error as Error).message
      setWorkflowResult(`Falha ao resolver bloqueio. Workflow: ${workflow.id}. Tarefa: ${task.id}. Erro: ${message}`)
      notify(`Não foi possível resolver o bloqueio: ${message}`)
    } finally { setWorkflowResolvingTaskId(null) }
  }
  async function createTask() {
    if (!title.trim() || saving) return
    setSaving(true)
    try {
      await window.ariseDesktop!.tasks.create({ projectId, title: title.trim(), description: description.trim(), specialist, steps: [] })
      setTitle(''); setDescription(''); setSpecialist('core')
      await refresh(); notify('Tarefa registrada no orquestrador.')
    } catch (error) { notify(`Não foi possível criar a tarefa: ${(error as Error).message}`) }
    finally { setSaving(false) }
  }
  async function changeStatus(task: Task, status: string) {
    const previous = tasks
    setTasks(current => current.map(item => item.id === task.id ? { ...item, status } : item))
    try {
      const updated = await window.ariseDesktop!.tasks.update(task.id, { status })
      setTasks(current => current.map(item => item.id === task.id ? { ...item, ...updated } : item))
      notify('Estado da tarefa atualizado e salvo.')
    } catch (error) {
      setTasks(previous)
      notify(`Não foi possível atualizar a tarefa: ${(error as Error).message}`)
    }
  }
  async function deleteTask(task: Task) {
    if (!window.confirm(`Excluir a tarefa "${task.title}"? Esta ação não poderá ser desfeita.`)) return
    setDeletingId(task.id)
    try {
      await window.ariseDesktop!.tasks.delete(task.id, projectId)
      setTasks(current => current.filter(item => item.id !== task.id))
      notify('Tarefa excluída.')
    } catch (error) { notify(`Não foi possível excluir a tarefa: ${(error as Error).message}`) }
    finally { setDeletingId(null) }
  }
  const labels: Record<string,string> = { planned: 'Planejada', awaiting_approval: 'Aguardando aprovação', running: 'Em andamento', completed: 'Concluída', failed: 'Falhou', cancelled: 'Cancelada' }
  return <div className="workspace-panel task-manager-panel">
    <div className="panel-title"><Activity size={18}/> Orquestrador de tarefas <button className="subtle-action" onClick={() => void refresh()}><RotateCw size={13}/> Atualizar</button></div>
    <p className="task-intro">Planeje trabalhos com IA ou registre tarefas manualmente. Gerar um plano não executa comandos nem altera arquivos.</p>
    <div className="task-plan-form"><label className="skill-selection-label">O que você deseja criar ou realizar?</label><textarea ref={goalInputRef} value={goal} onChange={e => { setGoal(e.target.value); setInterviewOpen(false); setDiscoveryMessages([]); setPlan(null) }} placeholder="Descreva o objetivo do fluxo multietapas que deseja executar..." rows={3}/><div className="task-plan-actions"><button className="primary-btn" onClick={prepareInterview} disabled={!goal.trim() || planning || discoverySending}><MessageSquare size={14}/> Conversar com o agente</button></div></div>
    {interviewOpen && <section className="skill-interview skill-discovery-chat"><div className="skill-interview-heading"><div><span className="skill-eyebrow">SKILL ATIVA</span><strong>{skillProfiles[skillId].name}</strong><p>{skillProfiles[skillId].description}</p></div><span className="skill-chip">Descoberta em andamento</span></div><div className="discovery-transcript">{discoveryMessages.map((message, index) => <article className={`discovery-message discovery-${message.role}`} key={index}><strong>{message.role === 'user' ? 'VOCÊ' : 'MIKU · CODE'}</strong><p>{message.text}</p></article>)}{discoverySending && <div className="discovery-thinking"><RotateCw size={14} className="spin"/> Miku está analisando...</div>}</div><div className="discovery-composer"><textarea value={discoveryInput} onChange={e => setDiscoveryInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendDiscoveryMessage(discoveryInput) } }} placeholder="Responda ou converse com a Miku..." rows={2}/><button className="primary-btn" onClick={() => void sendDiscoveryMessage(discoveryInput)} disabled={!discoveryInput.trim() || discoverySending}><Send size={14}/> Enviar</button></div><div className="task-plan-actions"><button className="subtle-action" onClick={() => { setInterviewOpen(false); setDiscoveryMessages([]) }}>Encerrar conversa</button><button className="primary-btn" onClick={() => void generatePlan()} disabled={planning || discoverySending || discoveryMessages.length < 2}>{planning ? <RotateCw size={14} className="spin"/> : <WandSparkles size={14}/>} {planning ? 'Preparando plano...' : 'Gerar plano com esta conversa'}</button></div><small>O agente conversa primeiro. Quando você solicitar o plano, as tarefas serão registradas automaticamente; ações sensíveis continuam protegidas.</small></section>}
    {plan && <section className="task-plan-preview"><div className="task-plan-preview-head"><strong>Plano registrado</strong><span>{plan.tasks.length} tarefas</span></div><p>{plan.summary}</p>{plan.tasks.map((task, index) => <article key={index}><strong>{index + 1}. {task.title}</strong><span>{task.description}</span><small>Especialista: {task.specialist} · {task.steps.length} etapas{task.dependsOn.length ? ` · Depende de: ${task.dependsOn.map(dep => dep + 1).join(', ')}` : ''}</small></article>)}<div className="task-plan-actions"><button className="subtle-action" onClick={() => setPlan(null)}>Fechar resumo</button></div><small>As tarefas já foram adicionadas ao projeto. Nenhum arquivo foi alterado nem comando executado por esta etapa de planejamento.</small></section>}
    <section className="workflow-list" style={{ marginBottom: 18 }}>
      <div className="task-list-heading"><strong>Produções audiovisuais em andamento</strong><span>{activeJobsLoading ? 'Atualizando...' : `${activeVideoJobs.length} ativas`}</span></div>
      {activeVideoJobs.length === 0 ? <div className="workflow-empty-state"><div><strong>Nenhuma produção em execução</strong><p>Jobs ativos aparecerão aqui. O painel consulta o estado registrado a cada quatro segundos.</p></div></div> : activeVideoJobs.map((job: any) => <article className="workflow-card" key={job.id}>
        <div className="workflow-card-head"><strong>{job.episode || job.title || job.kind || 'Produção audiovisual'}</strong><span className="workflow-status workflow-running">Em andamento</span></div>
        <small>Job: {job.id} · Início: {job.startedAt || 'Não informado'}</small>
        {typeof job.progress === 'number' ? <><div className="workflow-progress"><span style={{ width: `${Math.max(0, Math.min(100, job.progress))}%` }}/></div><small>{Math.max(0, Math.min(100, job.progress))}%{job.progressDetail ? ` · ${job.progressDetail.current}/${job.progressDetail.total} unidades` : ''}</small></> : null}
        <p style={{ margin: '8px 0', color: 'var(--text-secondary)' }}><strong>{job.stage || 'Processando'}</strong> · {job.message || 'Aguardando atualização do motor.'}</p>
        {Array.isArray(job.recentLogs) && job.recentLogs.length > 0 ? <details className="workflow-job-logs"><summary>Ver últimas linhas do log ({job.recentLogs.length})</summary><pre>{job.recentLogs.join('\n')}</pre></details> : null}
        <small>Última atualização: {job.updatedAt || 'Não informada'} · Logs registrados: {job.hasLogs ? 'Sim' : 'Não'}</small>
      </article>)}
    </section>
    <section className="workflow-list" style={{ marginBottom: 18 }}>
      <div className="task-list-heading"><strong>Jobs audiovisuais interrompidos</strong><span>{interruptedJobsLoading ? 'Consultando...' : `${interruptedVideoJobs.length} encontrados`}</span></div>
      {interruptedJobsLoading ? <div className="production-placeholder"><RotateCw className="spin" size={18}/><span>Consultando histórico de produção...</span></div> : interruptedVideoJobs.length === 0 ? <div className="workflow-empty-state"><div><strong>Nenhum job audiovisual interrompido</strong><p>Quando uma produção for interrompida, ela aparecerá aqui para inspeção antes de qualquer tentativa de retomada.</p></div></div> : interruptedVideoJobs.map((job: any) => <article className="workflow-card" key={job.id}>
        <div className="workflow-card-head"><strong>{job.episode || job.title || job.id}</strong><span className="workflow-status workflow-failed">Interrompido</span></div>
        <small>Job: {job.id} · Atualizado: {job.updatedAt || job.startedAt || 'Data não informada'}</small>
        <p style={{ margin: '8px 0', color: 'var(--text-secondary)' }}>{job.error || job.message || 'O processo foi encerrado antes de registrar conclusão.'}</p>
        <div className="workflow-integrity-warning"><strong>Retomada automática bloqueada</strong><span>Inspecione os arquivos de saída antes de reiniciar. Esta tela apenas consulta o estado registrado; não executa nem reinicia o job.</span></div>
        <small>Política: {job.recovery?.action || 'inspect_outputs_before_restarting'} · Logs registrados: {job.hasLogs ? 'Sim' : 'Não'}</small>
      </article>)}
    </section>
    <section className={`workflow-list ${workflows.length === 0 ? 'workflow-list-empty' : ''}`}>
      <div className="task-list-heading"><strong>Fluxos de trabalho</strong><span>{workflows.length} registrados</span></div>
      {workflows.length === 0 ? <div className="workflow-empty-state"><div><strong>Nenhum fluxo multietapas registrado</strong><p>As tarefas manuais abaixo não são fluxos executáveis. Para iniciar um workflow, descreva o objetivo, converse com o agente e clique em <b>Gerar plano com esta conversa</b>. O ARISE CODE registrará as dependências e exibirá aqui o progresso e o botão de execução.</p></div><button className="primary-btn" onClick={() => { if (goal.trim()) prepareInterview(); else { notify('Descreva primeiro o objetivo do fluxo no campo acima.'); goalInputRef.current?.focus() } }} disabled={planning || discoverySending}><WandSparkles size={13}/> Criar fluxo multietapas</button></div> : workflows.slice(0, 5).map((workflow: any) => <article className="workflow-card" key={workflow.id}>
        <div className="workflow-card-head"><strong>{workflow.summary || workflow.goal}</strong><span className={`workflow-status workflow-${workflow.status}`}>{workflow.status === 'completed' ? 'Concluído' : workflow.status === 'running' ? 'Em execução' : workflow.status === 'paused' ? 'Pausado' : workflow.status === 'failed' ? 'Com falha' : 'Pronto'}</span></div>
        <div className="workflow-progress"><span style={{ width: `${workflow.progress || 0}%` }}/></div>
        <small>{workflow.counts?.verifiedCompleted ?? workflow.counts?.completed ?? 0} de {workflow.counts?.total || workflow.tasks?.length || 0} tarefas verificadas · {workflow.progress || 0}%</small>
        {workflow.integrity && !workflow.integrity.allCompletionsVerified && <div className="workflow-integrity-warning"><strong>Verificação pendente</strong><span>{workflow.integrity.missingVerificationTaskIds.length} tarefa(s) aparecem como concluídas, mas não possuem checkpoint de verificação válido. Ao retomar, serão reabertas para inspeção dos resultados existentes.</span></div>}
        <div className="workflow-task-list">{(workflow.tasks || []).map((task: any, index: number) => <div key={task.id} className={`workflow-task-row ${task.status === 'blocked' ? 'workflow-task-blocked' : ''}`}><span>{index + 1}. {task.title}{task.status === 'blocked' && (task.blockReason || task.error) ? <small className="workflow-task-block-reason">{task.blockReason || task.error}</small> : null}</span><div className="workflow-task-state"><small>{task.status === 'completed' ? 'Concluída' : task.status === 'running' ? 'Em andamento' : task.status === 'failed' ? 'Falhou' : task.status === 'blocked' ? `Bloqueada${task.blockType ? ` · ${task.blockType}` : ' · motivo não classificado'}` : 'Pendente'}</small>{task.status === 'blocked' && !['approval', 'security'].includes(task.blockType) && <button className="subtle-action workflow-resolve-btn" disabled={workflowResolvingTaskId === task.id} onClick={() => void resolveOperationalBlock(workflow, task)}>{workflowResolvingTaskId === task.id ? <RotateCw size={11} className="spin"/> : <ShieldCheck size={11}/>} Revisar bloqueio</button>}</div></div>)}</div>
        <div className="task-plan-actions"><button className="primary-btn" onClick={() => void runWorkflow(workflow)} disabled={Boolean(workflowBusyId) || workflow.status === 'completed' || workflow.status === 'cancelled'}>{workflowBusyId === workflow.id ? <RotateCw size={13} className="spin"/> : <Zap size={13}/>} {workflowBusyId === workflow.id ? 'Executando fluxo...' : ['paused', 'running'].includes(workflow.status) ? 'Retomar fluxo' : 'Executar fluxo'}</button><button className="subtle-action" onClick={() => void refresh()}><RotateCw size={13}/> Atualizar</button></div>
      </article>)}
      {workflowResult && <div className="workflow-result"><strong>Retorno do agente</strong><MarkdownContent text={workflowResult}/></div>}
    </section>
    {learnings.length > 0 && <section className="workflow-learnings"><div className="task-list-heading"><strong>Aprendizados validados deste projeto</strong><span>{learnings.length} lições</span></div>{learnings.slice(0, 8).map((lesson: any) => <article key={lesson.id}><span>{lesson.category.replace(/_/g, ' ')}</span><strong>{lesson.problem}</strong><p>{lesson.solution}</p><small>Verificação: {lesson.verification}</small></article>)}</section>}
    {experiences.length > 0 && <section className="workflow-learnings workflow-experiences"><div className="task-list-heading"><strong>Experiências observadas · ainda não validadas</strong><span>{experiences.length} registros</span></div>{experiences.slice(0, 8).map((item: any) => <article key={item.id}><span>{item.category.replace(/_/g, ' ')} · observação</span><strong>{item.problem}</strong><p>{item.action}</p><small>Resultado observado: {item.outcome}{item.evidence ? ` · Evidência: ${item.evidence}` : ''}</small></article>)}</section>}
    <div className="task-create-form">
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Título da tarefa" maxLength={180}/>
      <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Descrição e resultado esperado (opcional)" rows={2}/>
      <div className="task-form-footer"><select value={specialist} onChange={e => setSpecialist(e.target.value)}><option value="core">Núcleo universal</option><option value="development">Desenvolvimento</option><option value="creative">Criação</option><option value="remotion">Remotion (planejado)</option></select><button className="primary-btn" onClick={() => void createTask()} disabled={!title.trim() || saving}><Plus size={14}/> {saving ? 'Registrando...' : 'Criar tarefa'}</button></div>
    </div>
    <div className="task-list-heading"><strong>Tarefas deste projeto</strong><span>{tasks.length} {tasks.length === 1 ? 'tarefa' : 'tarefas'}</span></div>
    {loading ? <div className="production-placeholder"><RotateCw className="spin" size={22}/><span>Carregando tarefas...</span></div> : tasks.length === 0 ? <div className="production-placeholder"><ListVideo size={28}/><strong>Nenhuma tarefa registrada</strong><span>Crie uma tarefa acima para começar a acompanhar o trabalho.</span></div> : <div className="task-list">{tasks.map(task => <article className="task-card" key={task.id}><div className="task-card-main"><strong>{task.title}</strong><span>{task.description || 'Sem descrição adicional.'}</span><small>Especialista: {task.specialist} · {task.steps.length} etapas</small></div><div className="task-card-controls"><span className={`task-status status-${task.status}`}>{labels[task.status] || task.status}</span><div className="task-card-actions"><select aria-label={`Estado de ${task.title}`} value={task.status} onChange={e => void changeStatus(task, e.target.value)}><option value="planned">Planejada</option><option value="awaiting_approval">Aguardando aprovação</option><option value="running">Em andamento</option><option value="completed">Concluída</option><option value="failed">Falhou</option><option value="cancelled">Cancelada</option></select><button className="task-delete-btn" title={`Excluir ${task.title}`} aria-label={`Excluir ${task.title}`} disabled={deletingId === task.id} onClick={() => void deleteTask(task)}><Trash2 size={14}/></button></div></div></article>)}</div>}
  </div>
}

function WorkspacePanel({ tab, project, projectId, notify }: { tab: string; project: string; projectId: string; notify: (s: string) => void }) {
  if (tab === 'Arquivos') return <ProjectFilesPanel project={project} projectId={projectId} notify={notify}/>
  if (tab === 'Produções') return <TaskManagerPanel projectId={projectId} projectName={project} notify={notify}/>
  if (tab === 'Tarefas') return <TaskManagerPanel projectId={projectId} projectName={project} notify={notify}/>
  if (tab === 'Memória') return <MemoryPanel projectId={projectId} notify={notify}/>
  if (tab === 'Terminal') return <div className="workspace-panel"><div className="panel-title"><Terminal size={18}/> Terminal <span className="terminal-badge">LOCAL · DESATIVADO</span></div><div className="terminal-preview"><div><i/><i/><i/><span>ARISE CODE — terminal</span></div><p><b>arise@local</b>:~$ <span>aguardando integração do executor</span></p><p className="terminal-muted">O terminal real será conectado com controles de segurança antes de executar comandos.</p></div></div>
  return <div className="workspace-panel"><div className="panel-title"><ShieldCheck size={18}/> Memória do projeto</div><div className="memory-list"><div><FileText size={16}/><span><b>BIBLIA.md</b><small>Regras e identidade do projeto</small></span><em>Documento do projeto</em></div><div><FileText size={16}/><span><b>Histórico de decisões</b><small>Decisões registradas no banco</small></span><em>SQLite</em></div><div><Zap size={16}/><span><b>Skills utilizadas</b><small>Procedimentos associados ao projeto</small></span><em>Catálogo</em></div></div><p className="panel-footnote">Acesse a aba Memória para consultar, registrar e gerenciar os registros persistentes deste projeto.</p></div>
}

function WorkspaceAccessPanel({ notify }: { notify: (s: string) => void }) {
  type RegisteredWorkspace = { id: string; name: string; root: string; access: 'read' | 'write'; addedAt: string }
  const [items, setItems] = useState<RegisteredWorkspace[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = async () => {
    if (!window.ariseDesktop?.workspaces) { setItems([]); setLoading(false); return }
    setLoading(true)
    try { setItems(await window.ariseDesktop.workspaces.list()) }
    catch (error) { notify(`Não foi possível consultar os workspaces: ${(error as Error).message}`) }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])

  const register = async () => {
    try {
      const result = await window.ariseDesktop!.workspaces.register()
      if (result.canceled) return
      if (result.duplicate) notify('Esta pasta já está registrada como workspace.')
      else if (result.registered) notify('Workspace registrado em modo somente leitura. Autorize escrita somente quando precisar editar.')
      await refresh()
    } catch (error) { notify(`Não foi possível registrar o workspace: ${(error as Error).message}`) }
  }

  const changeAccess = async (workspace: RegisteredWorkspace) => {
    if (busyId) return
    setBusyId(workspace.id)
    try {
      const access = workspace.access === 'write' ? 'read' : 'write'
      const result = await window.ariseDesktop!.workspaces.setAccess({ id: workspace.id, access })
      if (result.updated) {
        setItems(current => current.map(item => item.id === workspace.id ? { ...item, access } : item))
        notify(access === 'write' ? 'Permissão de escrita autorizada para este workspace.' : 'Workspace voltou ao modo somente leitura.')
      } else if (result.canceled) notify('Autorização cancelada. O workspace permanece somente leitura.')
      await refresh()
    } catch (error) { notify(`Não foi possível alterar a permissão: ${(error as Error).message}`) }
    finally { setBusyId(null) }
  }

  const unregister = async (workspace: RegisteredWorkspace) => {
    if (busyId) return
    const confirmed = window.confirm(`Remover o registro do workspace "${workspace.name}"? Os arquivos da pasta não serão apagados.`)
    if (!confirmed) return
    setBusyId(workspace.id)
    try {
      const result = await window.ariseDesktop!.workspaces.unregister(workspace.id)
      if (result.removed) { setItems(current => current.filter(item => item.id !== workspace.id)); notify('Registro removido. Nenhum arquivo da pasta foi apagado.') }
    } catch (error) { notify(`Não foi possível remover o workspace: ${(error as Error).message}`) }
    finally { setBusyId(null) }
  }

  return <div className="settings-card workspace-access-card">
    <h3>Permissões dos workspaces</h3>
    <p>Registre pastas que a Miku poderá consultar. Cada workspace começa em somente leitura. A escrita exige autorização explícita e confirmação do Windows.</p>
    <div className="workspace-access-actions"><button className="primary-btn" onClick={() => void register()} disabled={loading || !!busyId}><FolderPlus size={14}/> Registrar pasta</button><button className="subtle-action" onClick={() => void refresh()} disabled={loading || !!busyId}><RotateCw size={13}/> Atualizar</button></div>
    {loading ? <p className="panel-footnote">Carregando workspaces registrados...</p> : items.length === 0 ? <EmptyState title="Nenhum workspace registrado" detail="Registre a pasta do código-fonte para permitir que a Miku leia e, quando autorizado, proponha e aplique alterações."/> : <div className="workspace-access-list">{items.map(workspace => <article className="workspace-access-item" key={workspace.id}>
      <div className="workspace-access-info"><strong><FolderOpen size={15}/> {workspace.name}</strong><code>{workspace.root}</code><span className={workspace.access === 'write' ? 'workspace-write-state' : 'workspace-read-state'}>{workspace.access === 'write' ? 'ESCRITA AUTORIZADA' : 'SOMENTE LEITURA'}</span></div>
      <div className="workspace-access-controls"><button className={workspace.access === 'write' ? 'subtle-action danger-action' : 'primary-btn'} disabled={!!busyId} onClick={() => void changeAccess(workspace)}>{busyId === workspace.id ? 'Aguarde...' : workspace.access === 'write' ? 'Revogar escrita' : 'Autorizar escrita'}</button><button className="subtle-action danger-action" disabled={!!busyId} onClick={() => void unregister(workspace)}>Remover</button></div>
    </article>)}</div>}
    <div className="workspace-access-note"><ShieldCheck size={15}/><span>Mesmo com escrita autorizada, arquivos secretos, dependências, pastas de build, caminhos externos e links simbólicos continuam bloqueados. Atualizações exigem hash, backup e verificação após gravação.</span></div>
  </div>
}

function MemoryPanel({ projectId, notify }: { projectId: string; notify: (s: string) => void }) {
  const [records, setRecords] = useState<MemoryRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [type, setType] = useState<MemoryRecord['type']>('knowledge')
  const [classification, setClassification] = useState<'approved_decision' | 'verified_fact' | 'test_record' | 'suggestion' | 'inference' | 'imported_reference' | 'legacy_unclassified'>('verified_fact')
  const [confidence, setConfidence] = useState<'confirmed' | 'reported' | 'unverified' | 'inferred' | 'unknown'>('confirmed')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [section, setSection] = useState<'records' | 'bible'>('records')
  const [bibleLoading, setBibleLoading] = useState(false)
  const [bibleSaving, setBibleSaving] = useState(false)
  const [bible, setBible] = useState({ premise: '', world: '', characters: '', timeline: '', currentState: '', rules: '', openQuestions: '' })
  const refresh = async () => {
    if (!projectId || !window.ariseDesktop?.memory) { setRecords([]); setLoading(false); return }
    setLoading(true)
    try { setRecords(await window.ariseDesktop.memory.list({ projectId, limit: 200 })) }
    catch (error) { notify(`Erro ao consultar memória: ${(error as Error).message}`) }
    finally { setLoading(false) }
  }
  const loadBible = async () => {
    if (!projectId || !window.ariseDesktop?.memory) return
    setBibleLoading(true)
    try {
      const result = await window.ariseDesktop.memory.getProfile(projectId)
      const profile = result.profile || {}
      setBible({ premise: String(profile.premise || ''), world: String(profile.world || ''), characters: String(profile.characters || ''), timeline: String(profile.timeline || ''), currentState: String(profile.currentState || ''), rules: String(profile.rules || ''), openQuestions: String(profile.openQuestions || '') })
    } catch (error) { notify(`Erro ao carregar Bíblia: ${(error as Error).message}`) }
    finally { setBibleLoading(false) }
  }
  useEffect(() => { void refresh(); void loadBible() }, [projectId])
  const create = async () => {
    if (!title.trim() || !content.trim() || busy) return
    setBusy(true)
    try {
      await window.ariseDesktop!.memory.create({ projectId, type, title: title.trim(), content: content.trim(), status: type === 'decision' ? 'proposed' : 'active', classification: type === 'decision' ? 'suggestion' : classification, confidence, source: { type: 'user', reference: 'Registro manual pela aba Memória' } })
      const savedType = type
      setTitle(''); setContent(''); setType('knowledge'); setClassification('verified_fact'); setConfidence('confirmed'); await refresh(); notify(savedType === 'decision' ? 'Decisão registrada como proposta; a classificação só muda para approved_decision após aprovação.' : 'Registro salvo na memória persistente do projeto.')
    } catch (error) { notify(`Não foi possível salvar na memória: ${(error as Error).message}`) }
    finally { setBusy(false) }
  }
  const saveBible = async () => {
    if (!projectId || bibleSaving) return
    setBibleSaving(true)
    try {
      await window.ariseDesktop!.memory.saveBible({ projectId, bible })
      notify('Bíblia salva no SQLite e sincronizada com BIBLIA.md.')
    } catch (error) { notify(`Não foi possível salvar a Bíblia: ${(error as Error).message}`) }
    finally { setBibleSaving(false) }
  }
  const updateStatus = async (record: MemoryRecord, status: string) => {
    try { await window.ariseDesktop!.memory.updateStatus({ id: record.id, projectId, status }); await refresh(); notify('Status do registro atualizado.') }
    catch (error) { notify(`Erro ao atualizar registro: ${(error as Error).message}`) }
  }
  const remove = async (record: MemoryRecord) => {
    try { await window.ariseDesktop!.memory.delete({ id: record.id, projectId }); await refresh(); notify('Registro removido da memória.') }
    catch (error) { notify(`Erro ao remover registro: ${(error as Error).message}`) }
  }
  const filtered = records.filter(record => !query.trim() || `${record.title} ${record.content} ${record.type} ${record.status}`.toLowerCase().includes(query.toLowerCase()))
  const counts = records.reduce((acc, record) => { acc[record.type] = (acc[record.type] || 0) + 1; return acc }, {} as Record<string, number>)
  const bibleFields: { key: keyof typeof bible; label: string; hint: string; rows: number }[] = [
    { key: 'premise', label: 'Premissa e objetivo', hint: 'Qual é a ideia central da série ou projeto?', rows: 3 },
    { key: 'world', label: 'Mundo e universo', hint: 'Cenários, época, regras do mundo e limites do universo.', rows: 4 },
    { key: 'characters', label: 'Personagens e relações', hint: 'Personalidade, objetivos, relações, aparência e estado de cada personagem.', rows: 5 },
    { key: 'timeline', label: 'Cronologia de acontecimentos', hint: 'Eventos em ordem, episódios, datas e consequências estabelecidas.', rows: 4 },
    { key: 'currentState', label: 'Estado atual da história', hint: 'Onde cada personagem está, o que está acontecendo e situação atual.', rows: 4 },
    { key: 'rules', label: 'Regras narrativas e continuidade', hint: 'Regras aprovadas, fatos imutáveis e consequências que devem ser respeitadas.', rows: 4 },
    { key: 'openQuestions', label: 'Questões em aberto', hint: 'Mistérios, pontas soltas e decisões ainda não resolvidas.', rows: 3 }
  ]
  return <div className="workspace-panel memory-panel">
    <div className="panel-title"><ShieldCheck size={18}/> Memória persistente do projeto <span className="terminal-badge">SQLITE · {records.length} REGISTROS</span><button className="subtle-action" onClick={() => { void refresh(); void loadBible() }}>Atualizar</button></div>
    {!projectId ? <EmptyState title="Nenhum projeto selecionado" detail="Selecione um projeto para consultar sua memória."/> : <>
      <div className="memory-section-tabs"><button className={section === 'records' ? 'active' : ''} onClick={() => setSection('records')}>Registros e decisões</button><button className={section === 'bible' ? 'active' : ''} onClick={() => setSection('bible')}>Bíblia do projeto</button></div>
      {section === 'records' ? <>
        <div className="memory-stats">{(['decision','knowledge','entity','timeline','note'] as const).map(key => <div key={key}><b>{counts[key] || 0}</b><span>{{decision:'Decisões',knowledge:'Conhecimentos',entity:'Entidades',timeline:'Acontecimentos',note:'Notas'}[key]}</span></div>)}</div>
        <div className="memory-editor"><strong>Registrar informação</strong><div className="memory-form-row"><select value={type} onChange={e => { const nextType = e.target.value as MemoryRecord['type']; setType(nextType); if (nextType === 'decision') setClassification('suggestion'); else if (classification === 'approved_decision') setClassification('verified_fact') }}><option value="knowledge">Conhecimento</option><option value="decision">Decisão (aguarda aprovação)</option><option value="entity">Entidade</option><option value="timeline">Acontecimento</option><option value="note">Nota</option></select><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Título do registro"/></div><div className="memory-form-row"><select value={classification} onChange={e => setClassification(e.target.value as typeof classification)}><option value="verified_fact">Fato / conhecimento confirmado</option><option value="test_record">Registro de teste</option><option value="suggestion">Sugestão</option><option value="inference">Inferência</option><option value="imported_reference">Referência importada</option></select><select value={confidence} onChange={e => setConfidence(e.target.value as typeof confidence)}><option value="confirmed">Confirmado</option><option value="reported">Relatado</option><option value="unverified">Não verificado</option><option value="inferred">Inferido</option><option value="unknown">Desconhecido</option></select></div><textarea value={content} onChange={e => setContent(e.target.value)} placeholder="Descreva a informação e seu contexto..." rows={3}/><button className="primary-btn" onClick={create} disabled={busy || !title.trim() || !content.trim()}>{busy ? 'Salvando...' : 'Salvar na memória'}</button><small>Decisões são criadas como propostas e não entram no contexto do agente até serem aprovadas.</small></div>
        <div className="memory-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Pesquisar registros desta memória..."/><span>{filtered.length} encontrados</span></div>
        {loading ? <p className="panel-footnote">Carregando memória...</p> : filtered.length ? <div className="memory-records">{filtered.map(record => <article key={record.id}><div className="memory-record-head"><strong>{record.title}</strong><span>{record.type} · {record.status} · {record.classification || 'legacy_unclassified'}</span></div><p>{record.content}</p><small>Escopo: {record.scope || 'project'} · Confiança: {record.confidence || 'unknown'} · Origem: {record.source.type}{record.source.reference ? ` · ${record.source.reference}` : ''} · {new Date(record.updatedAt).toLocaleString('pt-BR')}</small><div className="memory-record-actions">{record.status === 'proposed' && <button className="subtle-action" onClick={() => void updateStatus(record, 'approved')}>Aprovar decisão</button>}{record.status === 'approved' && <button className="subtle-action" onClick={() => void updateStatus(record, 'archived')}>Arquivar</button>}{record.status === 'archived' && <button className="subtle-action" onClick={() => void updateStatus(record, 'active')}>Reativar</button>}<button className="subtle-action danger-action" onClick={() => void remove(record)}>Excluir</button></div></article>)}</div> : <EmptyState title="Memória ainda vazia" detail="Registre aqui conhecimentos, decisões e acontecimentos que o agente deverá considerar neste projeto."/>}
      </> : <>
        <div className="bible-intro"><strong>Bíblia viva do projeto</strong><p>Este documento mantém a identidade, os fatos e a continuidade do projeto. Ao salvar, os dados são gravados no SQLite e sincronizados com a seção gerenciada de BIBLIA.md, preservando o restante do arquivo.</p><span>O agente recebe estes dados como contexto no CHAT e no CODE.</span></div>
        {bibleLoading ? <p className="panel-footnote">Carregando Bíblia...</p> : <div className="bible-editor">{bibleFields.map(field => <label key={field.key}><strong>{field.label}</strong><textarea rows={field.rows} value={bible[field.key]} placeholder={field.hint} onChange={e => setBible(current => ({ ...current, [field.key]: e.target.value }))}/></label>)}<div className="bible-save-row"><small>Salvamento explícito · Projeto: {projectId}</small><button className="primary-btn" onClick={() => void saveBible()} disabled={bibleSaving}>{bibleSaving ? 'Salvando Bíblia...' : 'Salvar e sincronizar Bíblia'}</button></div></div>}
      </>}
    </>}
  </div>
}

function ProjectFilesPanel({ project, projectId, notify }: { project: string; projectId: string; notify: (s: string) => void }) {
  const [folderPath, setFolderPath] = useState('')
  const [entries, setEntries] = useState<DesktopFileEntry[]>([])
  const [selectedPath, setSelectedPath] = useState('')
  const [editorContent, setEditorContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [dialog, setDialog] = useState<'folder' | 'file' | 'delete' | 'discard' | null>(null)
  const [dialogValue, setDialogValue] = useState('')
  const [dialogEntry, setDialogEntry] = useState<DesktopFileEntry | null>(null)
  const [pendingOpen, setPendingOpen] = useState<DesktopFileEntry | null>(null)
  const [dialogBusy, setDialogBusy] = useState(false)

  async function refreshFiles() {
    if (!projectId || !window.ariseDesktop?.files) {
      notify('A comunicação com o aplicativo desktop não está disponível. Feche e abra novamente com npm run dev.')
      return
    }
    setLoading(true)
    try {
      const result = await window.ariseDesktop.files.list(projectId, folderPath)
      setEntries(result)
    } catch (error) {
      notify(`Erro ao listar arquivos: ${(error as Error).message}`)
    } finally { setLoading(false) }
  }

  useEffect(() => {
    setFolderPath('')
    setSelectedPath('')
    setEditorContent('')
    setDirty(false)
    setDialog(null)
  }, [projectId])

  useEffect(() => { void refreshFiles() }, [projectId, folderPath])

  async function loadFile(entry: DesktopFileEntry) {
    try {
      const result = await window.ariseDesktop!.files.read(projectId, entry.path)
      setSelectedPath(result.path)
      setEditorContent(result.content)
      setDirty(false)
    } catch (error) { notify(`Não foi possível abrir o arquivo: ${(error as Error).message}`) }
  }

  async function openFile(entry: DesktopFileEntry) {
    if (entry.type === 'folder') {
      if (dirty) {
        setPendingOpen(entry)
        setDialog('discard')
        return
      }
      setFolderPath(entry.path)
      return
    }
    if (dirty) {
      setPendingOpen(entry)
      setDialog('discard')
      return
    }
    await loadFile(entry)
  }

  async function saveFile() {
    if (!selectedPath || saving) return
    setSaving(true)
    try {
      await window.ariseDesktop!.files.write(projectId, selectedPath, editorContent)
      setDirty(false)
      notify('Arquivo salvo no projeto.')
      await refreshFiles()
    } catch (error) { notify(`Erro ao salvar arquivo: ${(error as Error).message}`) }
    finally { setSaving(false) }
  }

  function createEntry(kind: 'file' | 'folder') {
    setDialogValue('')
    setDialog(kind)
  }

  async function submitCreate() {
    const name = dialogValue.trim()
    if (!name || dialogBusy || (dialog !== 'file' && dialog !== 'folder')) return
    setDialogBusy(true)
    try {
      if (dialog === 'folder') await window.ariseDesktop!.files.createFolder(projectId, folderPath, name)
      else await window.ariseDesktop!.files.createFile(projectId, folderPath, name)
      setDialog(null)
      setDialogValue('')
      await refreshFiles()
      notify(dialog === 'folder' ? 'Pasta criada com sucesso.' : 'Arquivo criado com sucesso.')
    } catch (error) { notify(`Não foi possível criar: ${(error as Error).message}`) }
    finally { setDialogBusy(false) }
  }

  async function confirmDelete() {
    if (!dialogEntry || dialogBusy) return
    setDialogBusy(true)
    try {
      await window.ariseDesktop!.files.delete(projectId, dialogEntry.path)
      if (selectedPath === dialogEntry.path) {
        setSelectedPath('')
        setEditorContent('')
        setDirty(false)
      }
      setDialog(null)
      setDialogEntry(null)
      await refreshFiles()
      notify('Item excluído.')
    } catch (error) { notify(`Não foi possível excluir: ${(error as Error).message}`) }
    finally { setDialogBusy(false) }
  }

  function requestDelete(entry: DesktopFileEntry) {
    setDialogEntry(entry)
    setDialog('delete')
  }

  async function confirmDiscard() {
    if (!pendingOpen) {
      setDialog(null)
      return
    }
    const target = pendingOpen
    setPendingOpen(null)
    setDialog(null)
    setDirty(false)
    if (target.type === 'folder') {
      setSelectedPath('')
      setEditorContent('')
      setFolderPath(target.path)
    } else {
      await loadFile(target)
    }
  }

  const crumbs = folderPath ? folderPath.split('/').filter(Boolean) : []
  const selectedName = selectedPath.split('/').pop() || ''
  const formatSize = (size: number) => size < 1024 ? `${size} B` : size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`

  if (!projectId) return <div className="workspace-panel"><EmptyState title="Nenhum projeto selecionado" detail="Crie ou selecione um projeto para acessar seus arquivos."/></div>

  return <div className="workspace-panel files-workspace">
    <div className="panel-title"><FolderOpen size={18}/> Arquivos do projeto <span className="files-project-name">{project}</span>
      <button type="button" className="file-action" onClick={() => void refreshFiles()} title="Atualizar"><RotateCw size={14}/></button>
      <button type="button" className="file-action" onClick={() => createEntry('folder')} title="Nova pasta"><FolderPlus size={15}/></button>
      <button type="button" className="file-action file-action-primary" onClick={() => createEntry('file')} title="Novo arquivo"><FilePlus size={15}/></button>
    </div>
    <div className="file-breadcrumbs">
      <button type="button" onClick={() => { if (dirty) { setPendingOpen({name: project, path: '', type: 'folder', size: 0, modified: ''}); setDialog('discard') } else setFolderPath('') }} className={!folderPath ? 'crumb-current' : ''}>{project}</button>
      {crumbs.map((crumb, index) => {
        const pathValue = crumbs.slice(0, index + 1).join('/')
        return <span key={pathValue}><ChevronRight size={12}/><button type="button" className={index === crumbs.length - 1 ? 'crumb-current' : ''} onClick={() => { if (dirty) { setPendingOpen({name: crumb, path: pathValue, type: 'folder', size: 0, modified: ''}); setDialog('discard') } else setFolderPath(pathValue) }}>{crumb}</button></span>
      })}
    </div>
    <div className="files-browser">
      <div className="files-list-pane">
        <div className="files-list-heading"><span>NOME</span><span>TAMANHO</span></div>
        {folderPath && <button type="button" className="file-entry parent-entry" onClick={() => { if (dirty) { const parent = crumbs.slice(0, -1).join('/'); setPendingOpen({name: 'Voltar', path: parent, type: 'folder', size: 0, modified: ''}); setDialog('discard') } else setFolderPath(crumbs.slice(0, -1).join('/')) }}><ArrowLeft size={14}/><span>Voltar</span></button>}
        {loading && <div className="files-empty">Carregando arquivos...</div>}
        {!loading && entries.map(entry => <div className={`file-entry ${selectedPath === entry.path ? 'file-entry-selected' : ''}`} key={entry.path}>
          <button type="button" className="file-entry-main" onClick={() => void openFile(entry)}>
            {entry.type === 'folder' ? <Folder size={15}/> : <FileText size={15}/>}
            <span>{entry.name}</span>
          </button>
          <small>{entry.type === 'file' ? formatSize(entry.size) : '—'}</small>
          <button type="button" className="file-entry-delete" onClick={() => requestDelete(entry)} title="Excluir"><Trash2 size={13}/></button>
        </div>)}
        {!loading && entries.length === 0 && <div className="files-empty">Esta pasta está vazia.</div>}
      </div>
      <div className="file-editor-pane">
        {selectedPath ? <>
          <div className="file-editor-header"><div><FileText size={14}/><strong>{selectedName}</strong>{dirty && <em>Não salvo</em>}</div><button type="button" className="subtle-action" onClick={() => void saveFile()} disabled={!dirty || saving}><Save size={14}/>{saving ? 'Salvando...' : 'Salvar'}</button></div>
          <textarea className="file-editor" value={editorContent} onChange={event => { setEditorContent(event.target.value); setDirty(true) }} spellCheck={false}/>
          <div className="file-editor-footer">{selectedPath} · Editor de texto local</div>
        </> : <div className="file-editor-empty"><FileText size={27}/><strong>Selecione um arquivo</strong><span>Abra um arquivo de texto para visualizar e editar seu conteúdo.</span></div>}
      </div>
    </div>
    <div className="panel-footnote">Os arquivos são lidos e gravados na pasta isolada deste projeto. Limite atual do editor: 2 MB por arquivo.</div>

    {dialog && <div className="modal-backdrop file-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !dialogBusy) { setDialog(null); setDialogEntry(null); setPendingOpen(null) } }}>
      <div className="modal file-dialog" role="dialog" aria-modal="true">
        <div className="modal-head"><div><span className="eyebrow">ARISE CODE · ARQUIVOS</span><h2>{dialog === 'folder' ? 'Nova pasta' : dialog === 'file' ? 'Novo arquivo' : dialog === 'delete' ? 'Confirmar exclusão' : 'Descartar alterações?'}</h2></div><button type="button" className="icon-btn" onClick={() => { setDialog(null); setDialogEntry(null); setPendingOpen(null) }} disabled={dialogBusy}><X size={17}/></button></div>
        {(dialog === 'folder' || dialog === 'file') && <label className="file-dialog-label">Nome {dialog === 'folder' ? 'da pasta' : 'do arquivo'}
          <input autoFocus value={dialogValue} onChange={event => setDialogValue(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void submitCreate() }} placeholder={dialog === 'folder' ? 'Ex.: assets' : 'Ex.: roteiro.md'}/>
          <span className="optional">Será criado dentro da pasta atual do projeto.</span>
        </label>}
        {dialog === 'delete' && <p className="file-dialog-message">Deseja excluir <strong>{dialogEntry?.name}</strong>? Esta ação não pode ser desfeita. Pastas precisam estar vazias.</p>}
        {dialog === 'discard' && <p className="file-dialog-message">Existem alterações não salvas. Se continuar, elas serão descartadas.</p>}
        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={() => { setDialog(null); setDialogEntry(null); setPendingOpen(null) }} disabled={dialogBusy}>Cancelar</button>
          {dialog === 'folder' || dialog === 'file'
            ? <button type="button" className="primary-btn" onClick={() => void submitCreate()} disabled={!dialogValue.trim() || dialogBusy}>{dialogBusy ? 'Criando...' : 'Criar'}</button>
            : dialog === 'delete'
              ? <button type="button" className="primary-btn file-danger-btn" onClick={() => void confirmDelete()} disabled={dialogBusy}>{dialogBusy ? 'Excluindo...' : 'Excluir'}</button>
              : <button type="button" className="primary-btn" onClick={() => void confirmDiscard()}>Descartar e continuar</button>}
        </div>
      </div>
    </div>}
  </div>
}

// Painel do modo SÉRIE: resumo vivo da bíblia (episódios, elenco, lugares, pontas soltas, regras)
const STATUS_COLOR: Record<string, string> = { planejado: '#8a8f9c', roteiro: '#c9a227', stills: '#d9822b', voz: '#9a6ad8', renderizado: '#3fae6a', publicado: '#2f7ac9' }
// Tela de Canônicos: personagens da série organizados em grupos, com a folha de cada ficha, aprovação e ajustes
const CANON_FIELD: CSSProperties = { background: '#0f1217', color: '#e8ecf4', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 8, padding: '6px 10px', font: 'inherit', fontSize: 13 }
function CanonPanel({ series, projectId, onClose, onChanged, onAsk, initialTab = 'elenco' }: { series: any; projectId: string; onClose: () => void; onChanged: () => void; onAsk: (text: string) => void; initialTab?: 'elenco' | 'biblioteca' }) {
  const api = (window as any).ariseDesktop?.series
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [newGroup, setNewGroup] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [zoom, setZoom] = useState<string | null>(null)
  const [tab, setTab] = useState<'elenco' | 'biblioteca'>(initialTab)
  const [lib, setLib] = useState<any[] | null>(null)
  const [libFilter, setLibFilter] = useState<'todos' | 'human' | 'animal'>('todos')
  const [added, setAdded] = useState<Record<string, string>>({})
  useEffect(() => { if (tab === 'biblioteca' && !lib) void api.presets().then((list: any[]) => setLib(list)).catch((e: any) => setError(String(e?.message || e))) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups: Array<{ id: string; name: string; description?: string }> = series.groups || []
  const cast = Object.entries(series.cast || {}) as Array<[string, any]>
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); onChanged() } catch (e: any) { setError(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setBusy(false) } }
  const organize = (ops: any[]) => run(() => api.organize(projectId, ops))
  const sections = [...groups, { id: '', name: 'Sem grupo' }].map(g => ({ ...g, members: cast.filter(([, c]) => (c.group || '') === g.id) })).filter(g => g.id || g.members.length)
  const card = ([id, c]: [string, any]) => {
    const src = c.canonSheet ? (window.ariseDesktop?.media?.url(projectId, c.canonSheet) || '') : ''
    const state = c.canonApproved ? { t: 'Aprovada', bg: 'rgba(80,200,120,0.18)', fg: '#6fd39a' } : c.canonSheet ? { t: 'Aguardando aprovação', bg: 'rgba(240,160,64,0.18)', fg: '#f0a040' } : c.canon ? { t: 'Ficha sem folha', bg: 'rgba(240,160,64,0.12)', fg: '#e0b070' } : { t: 'Sem ficha', bg: 'rgba(255,255,255,0.08)', fg: '#aaa' }
    const name = c.displayName || id
    return (
      <div key={id} style={{ width: 250, border: `1px solid ${c.canonApproved ? 'rgba(80,200,120,0.45)' : 'rgba(255,255,255,0.1)'}`, borderRadius: 12, padding: 10, background: 'rgba(255,255,255,0.03)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {src ? <button type="button" onClick={() => setZoom(src)} title="Ver a folha inteira" style={{ all: 'unset', cursor: 'zoom-in' }}><img src={src} alt={`Ficha de ${name}`} style={{ width: '100%', borderRadius: 8, display: 'block' }}/></button>
          : <div style={{ height: 140, borderRadius: 8, background: 'rgba(255,255,255,0.04)', display: 'grid', placeItems: 'center', opacity: 0.6, fontSize: 12, textAlign: 'center', padding: 8 }}>{c.canon ? 'Ficha pronta, folha ainda não gerada' : 'Ainda sem ficha canônica'}</div>}
        <div><b style={{ fontSize: 14 }}>{name}</b> <span style={{ opacity: 0.55, fontSize: 11 }}>{id}{c.canonVersion ? ` · v${c.canonVersion}` : ''}</span></div>
        {c.role ? <div style={{ fontSize: 12, opacity: 0.75 }}>{String(c.role).slice(0, 90)}</div> : null}
        <span style={{ alignSelf: 'flex-start', padding: '1px 8px', borderRadius: 6, fontSize: 11, background: state.bg, color: state.fg }}>{state.t}</span>
        <label style={{ fontSize: 11, opacity: 0.8, display: 'flex', gap: 6, alignItems: 'center' }}>Grupo
          <select value={c.group || ''} disabled={busy} onChange={e => void organize([{ op: 'set_group', name: id, group: e.target.value }])} style={{ ...CANON_FIELD, flex: 1, padding: '3px 6px', fontSize: 12 }}>
            <option value="">Sem grupo</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {c.canonSheet && !c.canonApproved ? <button type="button" className="primary-btn" disabled={busy} onClick={() => void run(() => api.approve(projectId, id, true, 'aprovado pela tela de Canônicos'))}>Aprovar</button> : null}
          {c.canonApproved ? <button type="button" className="secondary-btn" disabled={busy} onClick={() => void run(() => api.approve(projectId, id, false, 'aprovação retirada pela tela de Canônicos'))}>Reabrir</button> : null}
          <button type="button" className="secondary-btn" disabled={busy} onClick={() => onAsk(c.canon ? `Ajuste a ficha canônica de ${name} (${id}): ` : `Crie a ficha canônica de ${name} (${id}) e gere a folha: `)}>{c.canon ? 'Pedir ajuste' : 'Criar ficha'}</button>
          {c.canon && !c.canonSheet ? <button type="button" className="secondary-btn" disabled={busy} onClick={() => onAsk(`Gere a folha da ficha canônica de ${name} (${id}) e me mostre.`)}>Gerar folha</button> : null}
        </div>
      </div>
    )
  }
  return (
    <div role="dialog" aria-label="Canônicos da série" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(8,10,14,0.78)', display: 'flex', alignItems: 'stretch', justifyContent: 'center', padding: 24 }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div style={{ width: 'min(1200px, 100%)', background: '#171a21', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div><div style={{ fontSize: 11, letterSpacing: 1, color: '#f0a040', fontWeight: 700 }}>SÉRIE · CANÔNICOS</div><div style={{ fontSize: 18, fontWeight: 700 }}>{series.title}</div></div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            <input value={newGroup} onChange={e => setNewGroup(e.target.value)} placeholder="Novo grupo (ex.: Família Silva)" style={{ ...CANON_FIELD, width: 230 }} onKeyDown={e => { if (e.key === 'Enter' && newGroup.trim()) { void organize([{ op: 'upsert_group', name: newGroup.trim() }]); setNewGroup('') } }}/>
            <button type="button" className="secondary-btn" disabled={busy || !newGroup.trim()} onClick={() => { void organize([{ op: 'upsert_group', name: newGroup.trim() }]); setNewGroup('') }}>+ Grupo</button>
            <button type="button" className="secondary-btn" onClick={() => onAsk('Crie um novo personagem para a série: ')}>+ Personagem</button>
            <button type="button" className="secondary-btn" onClick={onClose} aria-label="Fechar"><X size={16}/></button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, padding: '10px 18px 0' }}>
          {([['elenco', `Elenco da série (${cast.length})`], ['biblioteca', 'Biblioteca de modelos']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} style={{ cursor: 'pointer', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 700, border: '1px solid rgba(255,255,255,0.12)', background: tab === k ? 'rgba(240,160,64,0.18)' : 'transparent', color: tab === k ? '#f0c080' : '#c8ccd4' }}>{l}</button>
          ))}
        </div>
        {error ? <div style={{ padding: '8px 18px', color: '#ff8a7a', fontSize: 13 }}>{error}</div> : null}
        {tab === 'biblioteca' ? (
          <div style={{ overflowY: 'auto', padding: 18 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontSize: 13, opacity: 0.8 }}>Modelos prontos com ficha e folha. Adicione à série e depois aprove (ou peça ajustes à Miku).</span>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                {([['todos', 'Todos'], ['human', 'Pessoas'], ['animal', 'Animais']] as const).map(([k, l]) => <button key={k} type="button" className="subtle-action" style={{ fontWeight: libFilter === k ? 800 : 400, textDecoration: libFilter === k ? 'underline' : 'none' }} onClick={() => setLibFilter(k)}>{l}</button>)}
              </div>
            </div>
            {!lib ? <div style={{ opacity: 0.6 }}>Carregando biblioteca...</div> : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {lib.filter(p => libFilter === 'todos' || p.kind === libFilter).map(p => {
                  const inSeries = cast.some(([, c]) => c.fromPreset === p.id)
                  return (
                    <div key={p.id} style={{ width: 250, border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 10, background: 'rgba(255,255,255,0.03)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {p.image ? <button type="button" onClick={() => setZoom(p.image)} style={{ all: 'unset', cursor: 'zoom-in' }}><img src={p.image} alt={p.displayName} style={{ width: '100%', borderRadius: 8, display: 'block' }}/></button> : null}
                      <div><b>{p.displayName}</b> <span style={{ fontSize: 11, opacity: 0.55 }}>{p.kind === 'animal' ? `animal · ${p.type}` : 'pessoa'}</span></div>
                      <div style={{ fontSize: 12, opacity: 0.75, minHeight: 32 }}>{p.role}</div>
                      <div style={{ fontSize: 11, opacity: 0.6 }}>Grupo sugerido: {groups.find(g => g.id === p.group)?.name || p.group}</div>
                      <button type="button" className={inSeries ? 'secondary-btn' : 'primary-btn'} disabled={busy} onClick={() => void run(async () => { const r: any = await api.addPreset(projectId, p.id, {}); setAdded(a => ({ ...a, [p.id]: r?.displayName || p.displayName })) })}>{added[p.id] ? 'Adicionado ✓ (adicionar outro)' : inSeries ? 'Já está na série · adicionar cópia' : 'Adicionar à série'}</button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}
        <div style={{ overflowY: 'auto', padding: 18, display: tab === 'elenco' ? 'flex' : 'none', flexDirection: 'column', gap: 22 }}>
          {!cast.length && <div style={{ opacity: 0.7 }}>Nenhum personagem ainda. Use “+ Personagem” ou descreva o elenco para a Miku.</div>}
          {sections.map((g, gi) => (
            <section key={g.id || '_none'}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                {renaming === g.id && g.id ? <><input autoFocus style={CANON_FIELD} value={renameText} onChange={e => setRenameText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { void organize([{ op: 'upsert_group', id: g.id, name: renameText }]); setRenaming(null) } if (e.key === 'Escape') setRenaming(null) }}/><button type="button" className="secondary-btn" onClick={() => { void organize([{ op: 'upsert_group', id: g.id, name: renameText }]); setRenaming(null) }}>Salvar</button></>
                  : <h3 style={{ margin: 0, fontSize: 15 }}>{g.name} <span style={{ opacity: 0.5, fontWeight: 400 }}>· {g.members.length}</span></h3>}
                {g.id && renaming !== g.id ? <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                  <button type="button" className="subtle-action" title="Subir" disabled={busy || gi === 0} onClick={() => void organize([{ op: 'move_group', id: g.id, delta: -1 }])}>↑</button>
                  <button type="button" className="subtle-action" title="Descer" disabled={busy} onClick={() => void organize([{ op: 'move_group', id: g.id, delta: 1 }])}>↓</button>
                  <button type="button" className="subtle-action" onClick={() => { setRenaming(g.id); setRenameText(g.name) }}>Renomear</button>
                  <button type="button" className="subtle-action" disabled={busy} onClick={() => { if (window.confirm(`Apagar o grupo "${g.name}"? Os personagens dele ficam em "Sem grupo".`)) void organize([{ op: 'remove_group', id: g.id }]) }}>Apagar</button>
                  <button type="button" className="subtle-action" onClick={() => onAsk(`Crie um novo personagem no grupo ${g.name} (${g.id}): `)}>+ Personagem aqui</button>
                </div> : null}
              </div>
              {g.members.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>{g.members.map(card)}</div> : <div style={{ opacity: 0.45, fontSize: 12 }}>Nenhum personagem neste grupo.</div>}
            </section>
          ))}
        </div>
      </div>
      {zoom ? <div style={{ position: 'fixed', inset: 0, zIndex: 61, background: 'rgba(0,0,0,0.85)', display: 'grid', placeItems: 'center', cursor: 'zoom-out' }} onClick={() => setZoom(null)}><img src={zoom} alt="Folha canônica" style={{ maxWidth: '94vw', maxHeight: '92vh', borderRadius: 10 }}/></div> : null}
    </div>
  )
}

function SeriesPanel({ series, projectId, onOpenCanon }: { series: any; projectId: string; onOpenCanon: () => void }) {
  const [open, setOpen] = useState(true)
  const eps: any[] = series.episodesFlat || []
  const cast = Object.entries(series.cast || {}) as Array<[string, any]>
  const places = Object.entries(series.places || {}) as Array<[string, any]>
  const threads = (series.threads || []).filter((t: any) => t.status === 'aberta')
  return (
    <div className="series-panel" style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '10px 14px', margin: '4px 0 12px', background: 'rgba(255,170,60,0.04)', fontSize: 12.5 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" onClick={() => setOpen(v => !v)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 700, letterSpacing: 0.5, color: '#f0a040' }}>{open ? '▾' : '▸'} BÍBLIA DA SÉRIE · {eps.length} episódio(s) · {cast.length} personagem(ns) · {places.length} lugar(es)</button>
        <button type="button" onClick={onOpenCanon} style={{ marginLeft: 'auto', cursor: 'pointer', border: '1px solid rgba(240,160,64,0.5)', background: 'rgba(240,160,64,0.12)', color: '#f0c080', borderRadius: 8, padding: '4px 10px', fontSize: 12, fontWeight: 700 }}>CANÔNICOS · {cast.filter(([, c]) => c.canonApproved).length}/{cast.length} aprovados</button>
      </div>
      {open && cast.some(([, c]) => c.canonSheet) && <div style={{ display: 'flex', gap: 10, overflowX: 'auto', marginTop: 10, paddingBottom: 4 }}>
        {cast.filter(([, c]) => c.canonSheet).map(([id, c]) => { const src = window.ariseDesktop?.media?.url(projectId, c.canonSheet) || ''; return (
          <a key={id} href={src} target="_blank" rel="noreferrer" title={`Ficha canônica de ${c.displayName || id}`} style={{ flex: 'none', textDecoration: 'none', color: 'inherit' }}>
            <img src={src} alt={`Ficha de ${c.displayName || id}`} style={{ height: 120, borderRadius: 8, border: `2px solid ${c.canonApproved ? '#4fb27a' : '#f0a040'}`, display: 'block' }}/>
            <div style={{ fontSize: 11, marginTop: 3, opacity: 0.8 }}>{c.displayName || id} · {c.canonApproved ? 'aprovada' : 'aguardando'}</div>
          </a>) })}
      </div>}
      {open && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginTop: 10 }}>
        <div><div style={{ opacity: 0.6, marginBottom: 4 }}>EPISÓDIOS</div>{eps.length ? eps.map(e => <div key={e.code} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '2px 0' }}><span style={{ width: 8, height: 8, borderRadius: 8, background: STATUS_COLOR[e.status] || '#888', flex: 'none' }}/><b>{e.code}</b><span style={{ opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title || e.logline || ''}</span><span style={{ marginLeft: 'auto', opacity: 0.55 }}>{e.status}</span></div>) : <span style={{ opacity: 0.5 }}>nenhum ainda</span>}</div>
        <div><div style={{ opacity: 0.6, marginBottom: 4 }}>ELENCO</div>{cast.length ? cast.map(([id, c]) => <div key={id} style={{ margin: '2px 0' }}><b>{c.displayName || id}</b>{c.status && c.status !== 'ativo' ? <span style={{ color: '#e06a5a' }}> · {c.status}</span> : null}<span title="ficha canônica" style={{ marginLeft: 6, padding: '0 6px', borderRadius: 6, fontSize: 11, background: c.canonApproved ? 'rgba(80,200,120,0.18)' : c.canon ? 'rgba(240,160,64,0.18)' : 'rgba(255,255,255,0.08)', color: c.canonApproved ? '#6fd39a' : c.canon ? '#f0a040' : '#aaa' }}>{c.canonApproved ? 'ficha aprovada' : c.canonSheet ? 'aguardando aprovação' : c.canon ? 'ficha sem folha' : 'sem ficha'}</span><span style={{ opacity: 0.7 }}>{c.currentState ? ` — ${c.currentState}` : c.role ? ` — ${c.role}` : ''}</span></div>) : <span style={{ opacity: 0.5 }}>vazio</span>}</div>
        <div><div style={{ opacity: 0.6, marginBottom: 4 }}>LUGARES</div>{places.length ? places.map(([id, p]) => <div key={id} style={{ margin: '2px 0' }}><b>{id}</b><span style={{ opacity: 0.7 }}>{p.description ? ` — ${String(p.description).slice(0, 60)}` : ''}</span></div>) : <span style={{ opacity: 0.5 }}>nenhum</span>}</div>
        <div><div style={{ opacity: 0.6, marginBottom: 4 }}>PONTAS SOLTAS · REGRAS</div>{threads.map((t: any) => <div key={t.id} style={{ margin: '2px 0' }}>◦ {t.text}{t.payoffIn ? <span style={{ opacity: 0.6 }}> (pagar em {t.payoffIn})</span> : null}</div>)}{(series.rules || []).slice(-4).map((r: any, i: number) => <div key={i} style={{ margin: '2px 0', opacity: 0.8 }}>✓ {r.text}</div>)}{!threads.length && !(series.rules || []).length && <span style={{ opacity: 0.5 }}>nenhuma</span>}</div>
      </div>}
    </div>
  )
}
