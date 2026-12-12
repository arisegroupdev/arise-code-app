// v71u: editor de arte da Edição em massa (estilo Canva).
// Prévia 9:16 desenhada num canvas (1080×1920): o que se vê é o que sai no vídeo.
// Ao salvar: arte de baixo (atrás do vídeo) e arte de cima viram PNGs transparentes que o ffmpeg cola no vídeo.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Type, User, ImagePlus, Shapes, Smile, Layers, Music, Undo2, Redo2, Copy, Trash2, Save, X, Wand2, Crop, FlipHorizontal, ArrowUpToLine, ArrowDownToLine, Eye, EyeOff, ChevronUp, ChevronDown, AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline, CaseUpper, Loader2, FileText, CopyCheck } from 'lucide-react'

const W = 1080, H = 1920
const FONTS = ['Impact', 'Arial Black', 'Arial', 'Verdana', 'Trebuchet MS', 'Segoe UI', 'Georgia', 'Times New Roman', 'Comic Sans MS', 'Courier New']
const CORES = ['#ffffff', '#000000', '#ffd23f', '#ff8a1f', '#e24b4a', '#ff5fa2', '#7f77dd', '#378add', '#1d9e75', '#97c459']
const EMOJIS = ['😂', '😱', '🔥', '👀', '❤️', '😍', '🤯', '😡', '👍', '💯', '⭐', '✨', '💥', '❗', '❓', '👉', '👇', '🎉', '💀', '😭', '🤔', '🙏', '💰', '🚀']
const SHAPES: Array<[NonNullable<ArtLayer['shape']>, string]> = [['rect', 'Retângulo'], ['round', 'Faixa'], ['circle', 'Círculo'], ['triangle', 'Triângulo'], ['star', 'Estrela'], ['arrow', 'Seta']]
const ESTILOS: Array<{ label: string; p: Partial<ArtLayer> }> = [
  { label: 'VIRAL', p: { font: 'Impact', color: '#ffd23f', stroke: '#000000', strokeW: 10, upper: true, size: 120 } },
  { label: 'Uau!', p: { font: 'Arial Black', color: '#ffffff', bg: '#e24b4a', size: 90 } },
  { label: 'Parte 2', p: { font: 'Arial Black', color: '#ffffff', bg: '#378add', size: 80 } },
  { label: 'Olha isso', p: { font: 'Comic Sans MS', bold: true, color: '#ffffff', stroke: '#ff5fa2', strokeW: 8, size: 90 } }
]
type Rail = 'texto' | 'poses' | 'imagem' | 'formas' | 'adesivos' | 'camadas' | 'musica'
type Design = { layers: ArtLayer[]; fundo: string; audio: { musica: string; volume: number; manterAudio: boolean } }
const uid = () => Math.random().toString(36).slice(2, 9)
const clean = (e: unknown) => String((e as Error)?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

// ---------- imagens ----------
const IMG_CACHE = new Map<string, HTMLImageElement>()
function loadImg(src: string): Promise<HTMLImageElement> {
  const c = IMG_CACHE.get(src); if (c?.complete && c.naturalWidth) return Promise.resolve(c)
  return new Promise((res, rej) => { const i = c || new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('imagem')); if (!c) { i.src = src; IMG_CACHE.set(src, i) } })
}

// ---------- texto ----------
const MEASURE = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d')! : null
const fontOf = (L: ArtLayer) => `${L.italic ? 'italic ' : ''}${L.bold ? 'bold ' : ''}${L.size || 80}px "${L.font || 'Arial'}"`
const padOf = (L: ArtLayer) => (L.size || 80) * (L.bg ? 0.3 : 0.12)
function textLines(ctx: CanvasRenderingContext2D, L: ArtLayer) {
  ctx.font = fontOf(L); (ctx as unknown as { letterSpacing: string }).letterSpacing = `${L.spacing || 0}px`
  const max = Math.max(40, L.w * W - padOf(L) * 2)
  const out: string[] = []
  for (const para of (L.upper ? (L.text || '').toUpperCase() : (L.text || '')).split('\n')) {
    let cur = ''
    for (const word of para.split(' ')) { const t = cur ? `${cur} ${word}` : word; if (cur && ctx.measureText(t).width > max) { out.push(cur); cur = word } else cur = t }
    out.push(cur)
  }
  return out
}
function fixText(L: ArtLayer): ArtLayer { if (L.kind !== 'text' || !MEASURE) return L; const n = textLines(MEASURE, L).length; return { ...L, h: (n * (L.size || 80) * 1.2 + padOf(L) * 2) / H } }

// ---------- desenho ----------
function shapePath(ctx: CanvasRenderingContext2D, s: ArtLayer['shape'], w: number, h: number) {
  ctx.beginPath()
  if (s === 'circle') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
  else if (s === 'round') ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) / 2)
  else if (s === 'triangle') { ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath() }
  else if (s === 'star') { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r) } ctx.closePath() }
  else if (s === 'arrow') { ctx.moveTo(-w / 2, -h * 0.18); ctx.lineTo(w * 0.15, -h * 0.18); ctx.lineTo(w * 0.15, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(w * 0.15, h / 2); ctx.lineTo(w * 0.15, h * 0.18); ctx.lineTo(-w / 2, h * 0.18); ctx.closePath() }
  else ctx.rect(-w / 2, -h / 2, w, h)
}
function drawLayer(ctx: CanvasRenderingContext2D, L: ArtLayer, src: (n: string) => HTMLImageElement | undefined, thumb?: HTMLImageElement) {
  if (L.hidden) return
  const w = L.w * W, h = L.h * H
  ctx.save(); ctx.globalAlpha = L.opacity ?? 1; ctx.translate(L.x * W, L.y * H); ctx.rotate((L.rot || 0) * Math.PI / 180)
  if (L.flip && L.kind !== 'text') ctx.scale(-1, 1)
  if (L.kind === 'video') { if (thumb) ctx.drawImage(thumb, -w / 2, -h / 2, w, h); else { ctx.fillStyle = '#555'; ctx.fillRect(-w / 2, -h / 2, w, h) } }
  else if (L.kind === 'image') {
    const img = L.src ? src(L.src) : undefined
    if (img?.naturalWidth) { const c = L.crop || { l: 0, t: 0, r: 0, b: 0 }, nw = img.naturalWidth, nh = img.naturalHeight; ctx.drawImage(img, c.l * nw, c.t * nh, nw * (1 - c.l - c.r), nh * (1 - c.t - c.b), -w / 2, -h / 2, w, h) }
  } else if (L.kind === 'sticker') { ctx.font = `${h * 0.85}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L.emoji || '⭐', 0, h * 0.05) }
  else if (L.kind === 'shape') {
    shapePath(ctx, L.shape, w, h); ctx.fillStyle = L.fill || '#ff8a1f'; ctx.fill()
    if (L.strokeW) { ctx.lineWidth = L.strokeW; ctx.strokeStyle = L.stroke || '#000'; ctx.lineJoin = 'round'; ctx.stroke() }
  } else if (L.kind === 'text') {
    const lines = textLines(ctx, L), size = L.size || 80, pad = padOf(L), lh = size * 1.2
    if (L.bg) { ctx.fillStyle = L.bg; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.25); ctx.fill() }
    ctx.textBaseline = 'middle'; ctx.textAlign = L.align || 'center'
    const x = L.align === 'left' ? -w / 2 + pad : L.align === 'right' ? w / 2 - pad : 0
    lines.forEach((ln, i) => {
      const y = -h / 2 + pad + lh * i + lh / 2
      if (L.strokeW) { ctx.lineWidth = L.strokeW * 2; ctx.strokeStyle = L.stroke || '#000'; ctx.lineJoin = 'round'; ctx.strokeText(ln, x, y) }
      if (L.shadow) { ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetX = size * 0.05; ctx.shadowOffsetY = size * 0.07 }
      ctx.fillStyle = L.color || '#fff'; ctx.fillText(ln, x, y)
      ctx.shadowColor = 'transparent'
      if (L.underline) { const tw = ctx.measureText(ln).width, x0 = L.align === 'left' ? x : L.align === 'right' ? x - tw : x - tw / 2; ctx.fillRect(x0, y + size * 0.45, tw, Math.max(3, size * 0.07)) }
    })
  }
  ctx.restore()
}
function drawAll(ctx: CanvasRenderingContext2D, d: Design, src: (n: string) => HTMLImageElement | undefined, thumb?: HTMLImageElement) {
  ctx.clearRect(0, 0, W, H)
  if (/^#[0-9a-f]{6}$/i.test(d.fundo)) { ctx.fillStyle = d.fundo; ctx.fillRect(0, 0, W, H) }
  else if (thumb) { ctx.save(); ctx.filter = 'blur(28px) brightness(0.85)'; const s = Math.max(W / thumb.naturalWidth, H / thumb.naturalHeight) * 1.08; ctx.drawImage(thumb, (W - thumb.naturalWidth * s) / 2, (H - thumb.naturalHeight * s) / 2, thumb.naturalWidth * s, thumb.naturalHeight * s); ctx.restore() }
  else { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, W, H) }
  for (const L of d.layers) drawLayer(ctx, L, src, thumb)
}

/** Tira o fundo: apaga a cor da borda que encosta nas beiradas (fundo liso funciona melhor) e corta a sobra. */
function removerFundo(img: HTMLImageElement, crop: ArtLayer['crop'], forca: number) {
  const c = crop || { l: 0, t: 0, r: 0, b: 0 }, nw = img.naturalWidth, nh = img.naturalHeight
  const sw = nw * (1 - c.l - c.r), sh = nh * (1 - c.t - c.b), k = Math.min(1, 1600 / Math.max(sw, sh))
  const cw = Math.max(1, Math.round(sw * k)), ch = Math.max(1, Math.round(sh * k))
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch
  const ctx = cv.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(img, c.l * nw, c.t * nh, sw, sh, 0, 0, cw, ch)
  const im = ctx.getImageData(0, 0, cw, ch), p = im.data, N = cw * ch
  // cores da borda (as que mais aparecem)
  const conta = new Map<number, [number, number, number, number]>(); let borda = 0, transp = 0
  const add = (i: number) => { borda++; if (p[i * 4 + 3] < 20) { transp++; return } const q = ((p[i * 4] >> 4) << 8) | ((p[i * 4 + 1] >> 4) << 4) | (p[i * 4 + 2] >> 4); const v = conta.get(q) || [0, 0, 0, 0]; v[0]++; v[1] += p[i * 4]; v[2] += p[i * 4 + 1]; v[3] += p[i * 4 + 2]; conta.set(q, v) }
  for (let x = 0; x < cw; x++) { add(x); add((ch - 1) * cw + x) } for (let y = 1; y < ch - 1; y++) { add(y * cw); add(y * cw + cw - 1) }
  if (transp > borda * 0.6) return null
  // só as cores que dominam a borda (até cobrir 60% dela): o corpo que encosta na beirada não conta como fundo
  const ordem = [...conta.values()].sort((a, b) => b[0] - a[0]), ref: number[][] = []; let soma = transp
  for (const v of ordem) { if (soma >= borda * 0.6 || v[0] < borda * 0.08) break; ref.push([v[1] / v[0], v[2] / v[0], v[3] / v[0]]); soma += v[0] }
  if (!ref.length) return null
  const tol = forca * forca * 3
  const perto = (i: number, t = tol) => p[i * 4 + 3] < 20 || ref.some(r => { const a = p[i * 4] - r[0], b = p[i * 4 + 1] - r[1], d = p[i * 4 + 2] - r[2]; return a * a + b * b + d * d < t })
  const fundo = new Uint8Array(N), fila = new Int32Array(N); let ini = 0, fim = 0
  const pega = (i: number) => { if (!fundo[i] && perto(i)) { fundo[i] = 1; fila[fim++] = i } }
  for (let x = 0; x < cw; x++) { pega(x); pega((ch - 1) * cw + x) } for (let y = 0; y < ch; y++) { pega(y * cw); pega(y * cw + cw - 1) }
  while (ini < fim) { const i = fila[ini++], x = i % cw; if (x > 0) pega(i - 1); if (x < cw - 1) pega(i + 1); if (i >= cw) pega(i - cw); if (i < N - cw) pega(i + cw) }
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1
  for (let i = 0; i < N; i++) {
    if (fundo[i]) { p[i * 4 + 3] = 0; continue }
    const x = i % cw, y = (i / cw) | 0
    const viz = (x > 0 && fundo[i - 1]) || (x < cw - 1 && fundo[i + 1]) || (y > 0 && fundo[i - cw]) || (y < ch - 1 && fundo[i + cw])
    if (viz && perto(i, tol * 2.6)) p[i * 4 + 3] = Math.min(p[i * 4 + 3], 120) // borda suave
    if (p[i * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return null
  ctx.putImageData(im, 0, 0)
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return { data: out.toDataURL('image/png'), box: { x0: x0 / cw, y0: y0 / ch, x1: (x1 + 1) / cw, y1: (y1 + 1) / ch } }
}

type Props = {
  items: BatchItem[]; id: string; poses: Array<{ nome: string; imagem: string }>; musicas: string[]; cfg: BatchConfig
  notify: (m: string) => void; onClose: () => void; onSwitch: (id: string) => void; onTexts: (id: string) => void; reload: () => Promise<void>
}

export default function ArtEditor({ items, id, poses, musicas, cfg, notify, onClose, onSwitch, onTexts, reload }: Props) {
  const api = window.ariseDesktop!.batch!
  const it = items.find(x => x.id === id)!
  const idx = items.findIndex(x => x.id === id)
  const [extra, setExtra] = useState<Record<string, string>>({})
  const fontes = useMemo(() => ({ ...Object.fromEntries(poses.map(p => [p.nome, p.imagem])), ...extra }), [poses, extra])
  const [, setTick] = useState(0)
  const [thumb, setThumb] = useState<HTMLImageElement>()
  const [d, setD] = useState<Design | null>(null)
  const [selId, setSelId] = useState('')
  const [rail, setRail] = useState<Rail>('texto')
  const [busy, setBusy] = useState('')
  const [dirty, setDirty] = useState(false)
  const [cropOn, setCropOn] = useState(false)
  const [forca, setForca] = useState(32)
  const [guia, setGuia] = useState<{ x?: boolean; y?: boolean }>({})
  const past = useRef<Design[]>([]), future = useRef<Design[]>([])
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), textArea = useRef<HTMLTextAreaElement>(null)
  const drag = useRef<null | { mode: string; px: number; py: number; L: ArtLayer; snap: Design }>(null)
  const src = (n: string) => { const s = fontes[n]; if (!s) return undefined; const i = IMG_CACHE.get(s); if (i?.naturalWidth) return i; void loadImg(s).then(() => setTick(t => t + 1)).catch(() => {}); return undefined }
  const aspectOf = (n: string, crop?: ArtLayer['crop']) => { const i = src(n); if (!i) return 1; const c = crop || { l: 0, t: 0, r: 0, b: 0 }; return (i.naturalWidth * (1 - c.l - c.r)) / (i.naturalHeight * (1 - c.t - c.b)) }

  // abre: carrega a miniatura do vídeo e a arte salva (ou monta uma a partir da configuração do lote)
  useEffect(() => {
    let vivo = true
    setD(null); setSelId(''); past.current = []; future.current = []; setDirty(false); setCropOn(false)
    void (async () => {
      const th = it.miniatura ? await loadImg(it.miniatura).catch(() => undefined) : undefined
      await Promise.all(poses.map(p => loadImg(p.imagem).catch(() => null)))
      if (!vivo) return
      setThumb(th)
      const asp = th ? th.naturalWidth / th.naturalHeight : 9 / 16
      if (it.design?.layers?.length) { setD({ layers: it.design.layers.map(l => l.kind === 'video' ? { ...l, h: l.w * W / asp / H } : fixText(l)), fundo: it.design.fundo || 'desfocado', audio: it.design.audio || { musica: 'lote', volume: cfg.volumeMusica, manterAudio: cfg.manterAudio } }); return }
      const layers: ArtLayer[] = []
      const topo = cfg.layout === 'topo', ph = cfg.tamanho / 100
      let vw = 1, vh = vw * W / asp / H
      const lim = topo ? 1 - ph + 0.03 : 1
      if (vh > lim) { vh = lim; vw = vh * H * asp / W }
      layers.push({ id: 'video', kind: 'video', x: 0.5, y: topo ? 1 - vh / 2 : 0.5, w: vw, h: vh, rot: 0, opacity: 1 })
      const pngs = poses.filter(p => /\.(png|webp)$/i.test(p.nome))
      const pose = it.pose === 'nenhuma' ? '' : it.pose !== 'auto' && fontes[it.pose] ? it.pose : (pngs.length ? pngs[Math.max(0, idx) % pngs.length].nome : '')
      if (pose) {
        const i = IMG_CACHE.get(fontes[pose]); const a = i?.naturalWidth ? i.naturalWidth / i.naturalHeight : 0.7
        const h = ph, w = h * H * a / W
        const x = cfg.lado === 'esquerda' ? w / 2 + 0.02 : cfg.lado === 'direita' ? 1 - w / 2 - 0.02 : 0.5
        const y = topo ? Math.max(h / 2, 1 - vh - h / 2 + 70 / H) : 1 - h / 2 - 40 / H
        layers.push({ id: uid(), kind: 'image', src: pose, x, y, w, h, rot: 0, opacity: 1 })
      }
      setD({ layers, fundo: 'desfocado', audio: { musica: 'lote', volume: cfg.volumeMusica, manterAudio: cfg.manterAudio } })
    })()
    return () => { vivo = false }
  }, [id])

  // desenha a prévia
  useEffect(() => { const c = canvas.current; if (!c || !d) return; const ctx = c.getContext('2d')!; ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0); drawAll(ctx, d, src, thumb) })

  const sel = d?.layers.find(l => l.id === selId)
  const commit = (fn: (x: Design) => Design) => setD(cur => { if (!cur) return cur; past.current.push(clone(cur)); if (past.current.length > 80) past.current.shift(); future.current = []; setDirty(true); return fn(clone(cur)) })
  const mudar = (p: Partial<ArtLayer>) => commit(x => ({ ...x, layers: x.layers.map(l => l.id === selId ? fixText({ ...l, ...p }) : l) }))
  const undo = () => setD(cur => { const p = past.current.pop(); if (!p || !cur) return cur; future.current.push(clone(cur)); setDirty(true); return p })
  const redo = () => setD(cur => { const f = future.current.pop(); if (!f || !cur) return cur; past.current.push(clone(cur)); setDirty(true); return f })
  const addLayer = (L: Omit<ArtLayer, 'id' | 'rot' | 'opacity'> & Partial<ArtLayer>) => { const n = fixText({ rot: 0, opacity: 1, ...L, id: uid() } as ArtLayer); commit(x => ({ ...x, layers: [...x.layers, n] })); setSelId(n.id) }
  const apagar = () => { if (!sel) return; if (sel.kind === 'video') { notify('O vídeo não sai da arte; mude o tamanho ou a posição.'); return } commit(x => ({ ...x, layers: x.layers.filter(l => l.id !== selId) })); setSelId('') }
  const duplicar = () => { if (!sel || sel.kind === 'video') return; const n = { ...clone(sel), id: uid(), x: Math.min(0.95, sel.x + 0.03), y: Math.min(0.97, sel.y + 0.03) }; commit(x => ({ ...x, layers: [...x.layers, n] })); setSelId(n.id) }
  const mover = (dir: 'frente' | 'tras' | 'sobe' | 'desce', lid = selId) => commit(x => {
    const a = [...x.layers], i = a.findIndex(l => l.id === lid); if (i < 0) return x
    const [L] = a.splice(i, 1)
    const j = dir === 'frente' ? a.length : dir === 'tras' ? 0 : dir === 'sobe' ? Math.min(a.length, i + 1) : Math.max(0, i - 1)
    a.splice(j, 0, L); return { ...x, layers: a }
  })

  // ---------- salvar ----------
  async function salvar(silencioso = false) {
    if (!d) return false
    setBusy('salvar')
    try {
      const vi = d.layers.findIndex(l => l.kind === 'video'), V = d.layers[vi]
      const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d')!
      ctx.clearRect(0, 0, W, H); for (const L of d.layers.slice(0, vi)) drawLayer(ctx, L, src); const baixo = c.toDataURL('image/png')
      ctx.clearRect(0, 0, W, H); for (const L of d.layers.slice(vi + 1)) drawLayer(ctx, L, src); const cima = c.toDataURL('image/png')
      const pv = document.createElement('canvas'); pv.width = 270; pv.height = 480; const pc = pv.getContext('2d')!; pc.setTransform(270 / W, 0, 0, 480 / H, 0, 0); drawAll(pc, d, src, thumb)
      const design: ArtDesign = { layers: d.layers, fundo: d.fundo, video: { x: V.x, y: V.y, w: V.w, flip: !!V.flip }, audio: d.audio }
      await api.saveDesign(id, design, { baixo, cima, previa: pv.toDataURL('image/jpeg', 0.82) })
      setDirty(false); if (!silencioso) notify('Arte salva. Renderize o vídeo para ela entrar.')
      return true
    } catch (e) { notify(clean(e)); return false } finally { setBusy('') }
  }
  const sair = async (depois: () => void) => { if (dirty && !(await salvar(true))) return; await reload(); depois() }
  async function usarEmTodos() {
    const outros = items.length - 1
    if (!outros) { notify('Só há este vídeo no lote.'); return }
    const ok = confirm(`Usar esta arte nos outros ${outros} vídeo(s)? A arte que eles têm hoje será trocada por esta (cada um continua com o seu vídeo).`); window.ariseDesktop?.refocus?.()
    if (!ok || !(await salvar(true))) return
    setBusy('todos'); try { const r = await api.applyDesign(id, []); notify(`Arte aplicada em ${r.aplicados} vídeo(s).`); await reload() } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function tirarFundo() {
    if (!sel || sel.kind !== 'image' || !sel.src) return
    const img = src(sel.src); if (!img) return
    setBusy('fundo')
    try {
      await new Promise(r => setTimeout(r, 30))
      const r = removerFundo(img, sel.crop, forca)
      if (!r) { notify('Esta imagem já está sem fundo (ou o fundo não é liso). Tente mudar a força.'); return }
      const nome = await api.addImageData(sel.src.replace(/(-sem-fundo)?(-\d+)?\.[a-z]+$/i, '') + '-sem-fundo', r.data)
      await loadImg(r.data); setExtra(e => ({ ...e, [nome]: r.data }))
      const L = sel, bw = r.box.x1 - r.box.x0, bh = r.box.y1 - r.box.y0
      const lx = ((r.box.x0 + r.box.x1) / 2 - 0.5) * L.w * W * (L.flip ? -1 : 1), ly = ((r.box.y0 + r.box.y1) / 2 - 0.5) * L.h * H
      const a = (L.rot || 0) * Math.PI / 180
      mudar({ src: nome, crop: undefined, w: L.w * bw, h: L.h * bh, x: L.x + (lx * Math.cos(a) - ly * Math.sin(a)) / W, y: L.y + (lx * Math.sin(a) + ly * Math.cos(a)) / H })
      setCropOn(false); notify('Fundo tirado (a imagem nova ficou salva nas suas imagens). Não gostou? Desfazer.')
    } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }

  // ---------- mouse na prévia ----------
  const pos = (e: { clientX: number; clientY: number }) => { const r = stage.current!.getBoundingClientRect(); return { px: (e.clientX - r.left) / r.width * W, py: (e.clientY - r.top) / r.height * H } }
  const hit = (px: number, py: number) => { for (const L of [...(d?.layers || [])].reverse()) { if (L.hidden) continue; const a = -(L.rot || 0) * Math.PI / 180, dx = px - L.x * W, dy = py - L.y * H, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(lx) <= L.w * W / 2 && Math.abs(ly) <= L.h * H / 2) return L } return undefined }
  function down(e: React.PointerEvent, mode?: string) {
    if (!d) return
    e.stopPropagation(); e.preventDefault()
    const { px, py } = pos(e)
    let L = mode ? sel : hit(px, py)
    if (!L) { setSelId(''); return }
    setSelId(L.id); L = clone(L)
    drag.current = { mode: mode || 'move', px, py, L, snap: clone(d) };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  function move(e: React.PointerEvent) {
    const g = drag.current; if (!g || !d) return
    const { px, py } = pos(e), L0 = g.L, cx = L0.x * W, cy = L0.y * H
    let p: Partial<ArtLayer> = {}
    if (g.mode === 'move') {
      let x = L0.x + (px - g.px) / W, y = L0.y + (py - g.py) / H
      const gx = Math.abs(x - 0.5) * W < 14, gy = Math.abs(y - 0.5) * H < 14
      if (gx) x = 0.5; if (gy) y = 0.5; setGuia({ x: gx, y: gy }); p = { x, y }
    } else if (g.mode === 'rot') {
      let r = Math.atan2(py - cy, px - cx) * 180 / Math.PI + 90; r = ((r + 540) % 360) - 180
      for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(r - s) < 4) r = s
      p = { rot: Math.round(r) }
    } else {
      const a = -(L0.rot || 0) * Math.PI / 180, dx = px - cx, dy = py - cy, lx = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)), ly = Math.abs(dx * Math.sin(a) + dy * Math.cos(a))
      if (g.mode === 'e') p = L0.kind === 'text' ? { w: Math.max(0.1, lx * 2 / W) } : { w: Math.max(0.02, lx * 2 / W) }
      else if (g.mode === 's') p = { h: Math.max(0.01, ly * 2 / H) }
      else {
        const d0 = Math.hypot(g.px - cx, g.py - cy) || 1, s = Math.max(0.05, Math.hypot(dx, dy) / d0)
        p = { w: L0.w * s, h: L0.h * s }
        if (L0.kind === 'text') p.size = Math.max(14, Math.round((L0.size || 80) * s))
      }
    }
    setD(cur => cur && ({ ...cur, layers: cur.layers.map(l => l.id === L0.id ? fixText({ ...l, ...p }) : l) }))
  }
  function up() {
    const g = drag.current; drag.current = null; setGuia({})
    if (g && d && JSON.stringify(g.snap) !== JSON.stringify(d)) { past.current.push(g.snap); future.current = []; setDirty(true) }
  }

  // teclado
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName)) return
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo() }
      else if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicar() }
      else if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); void salvar() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); apagar() }
      else if (sel && e.key.startsWith('Arrow')) { e.preventDefault(); const s = (e.shiftKey ? 20 : 3); mudar({ x: sel.x + (e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0) / W, y: sel.y + (e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0) / H }) }
      else if (e.key === 'Escape') setSelId('')
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  if (!d) return <div className="ae-wrap"><div className="ae-box ae-loading"><Loader2 size={18} className="spin"/> Abrindo o editor…</div></div>

  const imagens = Object.keys(fontes)
  const nomeCamada = (L: ArtLayer) => L.kind === 'video' ? 'Vídeo' : L.kind === 'text' ? `Texto: ${(L.text || '').slice(0, 18)}` : L.kind === 'image' ? `Imagem: ${(L.src || '').replace(/\.[a-z]+$/i, '').slice(0, 16)}` : L.kind === 'sticker' ? `Adesivo ${L.emoji}` : `Forma: ${SHAPES.find(s => s[0] === L.shape)?.[1] || ''}`
  const cor = (v: string | undefined, set: (c: string) => void, vazio?: string) => <div className="ae-cores">
    {vazio && <button className={`ae-sw ae-sw-none${!v ? ' on' : ''}`} title={vazio} onClick={() => set('')}>×</button>}
    {CORES.map(c => <button key={c} className={`ae-sw${v === c ? ' on' : ''}`} style={{ background: c }} onClick={() => set(c)}/>)}
    <input type="color" value={v || '#ffffff'} onChange={e => set(e.target.value)} title="Outra cor"/>
  </div>
  const novoTexto = (size: number, text: string, extraP: Partial<ArtLayer> = {}) => addLayer({ kind: 'text', text, x: 0.5, y: 0.12, w: 0.86, h: 0.1, font: 'Impact', size, color: '#ffffff', stroke: '#000000', strokeW: Math.round(size / 12), align: 'center', spacing: 0, ...extraP })
  const RAILS: Array<[Rail, string, JSX.Element]> = [['texto', 'Texto', <Type size={18}/>], ['poses', 'Poses', <User size={18}/>], ['imagem', 'Imagem', <ImagePlus size={18}/>], ['formas', 'Formas', <Shapes size={18}/>], ['adesivos', 'Adesivos', <Smile size={18}/>], ['camadas', 'Camadas', <Layers size={18}/>], ['musica', 'Música', <Music size={18}/>]]
  const galeria = (lista: string[]) => <div className="ae-galeria">
    {lista.map(n => <div key={n} className="ae-gal-item" title={n} onClick={() => { const a = aspectOf(n), h = 0.3; addLayer({ kind: 'image', src: n, x: 0.5, y: 0.35, w: h * H * a / W, h }) }}>
      <img src={fontes[n]} alt=""/>
      {!extra[n] && <button title="Tirar das suas imagens" onClick={e => { e.stopPropagation(); const ok = confirm(`Tirar "${n}" das suas imagens? (Se já estiver numa arte salva, a arte continua.)`); window.ariseDesktop?.refocus?.(); if (ok) void api.removePose(n).then(reload).catch(er => notify(clean(er))) }}><X size={10}/></button>}
    </div>)}
  </div>

  const dispH = 'min(72vh, 680px)'
  const S = sel
  return <div className="ae-wrap">
    <div className="ae-box">
      <div className="ae-top">
        <strong>Editar vídeo {idx + 1} de {items.length}</strong>
        <button title="Desfazer (Ctrl+Z)" onClick={undo} disabled={!past.current.length}><Undo2 size={15}/></button>
        <button title="Refazer (Ctrl+Y)" onClick={redo} disabled={!future.current.length}><Redo2 size={15}/></button>
        <button onClick={duplicar} disabled={!S || S.kind === 'video'} title="Duplicar (Ctrl+D)"><Copy size={14}/> Duplicar</button>
        <button className="ae-danger" onClick={apagar} disabled={!S || S.kind === 'video'} title="Apagar (Delete)"><Trash2 size={14}/> Apagar</button>
        <span className="ae-fill"/>
        {busy && <Loader2 size={15} className="spin"/>}
        {dirty && <small className="ae-dirty">não salvo</small>}
        <button onClick={() => void sair(() => onTexts(id))} title="Título, descrição e hashtags"><FileText size={14}/> Textos da postagem</button>
        <button onClick={() => void usarEmTodos()} disabled={!!busy}><CopyCheck size={14}/> Usar em todos</button>
        <button className="ae-primary" onClick={() => void salvar()} disabled={!!busy}><Save size={14}/> Salvar</button>
        <button title="Fechar (salva sozinho)" onClick={() => void sair(onClose)}><X size={16}/></button>
      </div>
      <div className="ae-body">
        <nav className="ae-rail">{RAILS.map(([k, n, ic]) => <button key={k} className={rail === k ? 'on' : ''} onClick={() => setRail(k)}>{ic}<span>{n}</span></button>)}</nav>

        <aside className="ae-panel">
          {rail === 'texto' && <>
            <h4>Adicionar texto</h4>
            <button className="ae-big" style={{ fontSize: 18, fontWeight: 800 }} onClick={() => novoTexto(110, 'TÍTULO AQUI', { upper: true })}>Título</button>
            <button className="ae-big" style={{ fontSize: 14, fontWeight: 700 }} onClick={() => novoTexto(70, 'Subtítulo aqui', { font: 'Arial Black', y: 0.22 })}>Subtítulo</button>
            <button className="ae-big" style={{ fontSize: 12 }} onClick={() => novoTexto(46, 'Texto pequeno', { font: 'Arial', bold: true, strokeW: 4, y: 0.3 })}>Texto pequeno</button>
            <h4>Estilos prontos</h4>
            <div className="ae-estilos">{ESTILOS.map(s => <button key={s.label} style={{ fontFamily: s.p.font, color: s.p.color, background: s.p.bg || '#2c2c2a', WebkitTextStroke: s.p.strokeW ? `1px ${s.p.stroke}` : undefined, fontWeight: 800 }} onClick={() => novoTexto(s.p.size || 90, s.label, { ...s.p, strokeW: s.p.strokeW || 0 })}>{s.label}</button>)}</div>
          </>}
          {rail === 'poses' && <>
            <h4>Poses (PNG sem fundo)</h4>
            <p className="ae-hint">Clique para colocar no vídeo.</p>
            {galeria(imagens.filter(n => /\.(png|webp)$/i.test(n)))}
            <button className="ae-big" onClick={() => void api.addPoses().then(r => { if (r.adicionados) notify(`${r.adicionados} imagem(ns) adicionada(s).`); return reload() }).catch(e => notify(clean(e)))}><ImagePlus size={14}/> Adicionar do computador</button>
          </>}
          {rail === 'imagem' && <>
            <h4>Imagens</h4>
            <button className="ae-big" onClick={() => void api.addPoses().then(r => { if (r.adicionados) notify(`${r.adicionados} imagem(ns) adicionada(s). Clique nela para colocar.`); return reload() }).catch(e => notify(clean(e)))}><ImagePlus size={14}/> Enviar imagem do computador</button>
            <p className="ae-hint">PNG, WebP ou JPG. Com fundo? Coloque no vídeo e use "Tirar fundo".</p>
            {galeria(imagens)}
          </>}
          {rail === 'formas' && <>
            <h4>Formas</h4>
            <div className="ae-formas">{SHAPES.map(([s, n]) => <button key={s} onClick={() => addLayer({ kind: 'shape', shape: s, x: 0.5, y: 0.4, w: s === 'round' ? 0.8 : s === 'arrow' ? 0.35 : 0.3, h: s === 'round' ? 0.07 : s === 'arrow' ? 0.08 : 0.3 * W / H, fill: s === 'round' ? '#e24b4a' : '#ff8a1f', strokeW: 0, stroke: '#000000' })}>
              <svg viewBox="-12 -12 24 24" width="34" height="34"><path d={s === 'circle' ? 'M-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' : s === 'round' ? 'M-6 -4h12a4 4 0 0 1 0 8h-12a4 4 0 0 1 0 -8z' : s === 'triangle' ? 'M0 -10L10 9H-10z' : s === 'star' ? 'M0 -10L2.6 -3.5L9.5 -3.1L4.2 1.3L5.9 8.1L0 4.3L-5.9 8.1L-4.2 1.3L-9.5 -3.1L-2.6 -3.5z' : s === 'arrow' ? 'M-10 -3H2V-9L10 0L2 9V3H-10z' : 'M-9 -9H9V9H-9z'} fill="currentColor"/></svg><span>{n}</span></button>)}</div>
          </>}
          {rail === 'adesivos' && <>
            <h4>Adesivos</h4>
            <div className="ae-emojis">{EMOJIS.map(e => <button key={e} onClick={() => addLayer({ kind: 'sticker', emoji: e, x: 0.75, y: 0.3, w: 0.18, h: 0.18 * W / H })}>{e}</button>)}</div>
          </>}
          {rail === 'camadas' && <>
            <h4>Camadas</h4>
            <p className="ae-hint">A de cima fica na frente.</p>
            <div className="ae-camadas">{[...d.layers].reverse().map(L => <div key={L.id} className={`ae-camada${L.id === selId ? ' on' : ''}`} onClick={() => setSelId(L.id)}>
              <span>{nomeCamada(L)}</span>
              <button title={L.hidden ? 'Mostrar' : 'Esconder'} onClick={e => { e.stopPropagation(); commit(x => ({ ...x, layers: x.layers.map(l => l.id === L.id ? { ...l, hidden: !l.hidden } : l) })) }}>{L.hidden ? <EyeOff size={13}/> : <Eye size={13}/>}</button>
              <button title="Subir" onClick={e => { e.stopPropagation(); mover('sobe', L.id) }}><ChevronUp size={13}/></button>
              <button title="Descer" onClick={e => { e.stopPropagation(); mover('desce', L.id) }}><ChevronDown size={13}/></button>
              {L.kind !== 'video' && <button title="Apagar" onClick={e => { e.stopPropagation(); commit(x => ({ ...x, layers: x.layers.filter(l => l.id !== L.id) })); if (selId === L.id) setSelId('') }}><Trash2 size={13}/></button>}
            </div>)}</div>
          </>}
          {rail === 'musica' && <>
            <h4>Música deste vídeo</h4>
            <label className="ae-field">Música<select value={d.audio.musica} onChange={e => commit(x => ({ ...x, audio: { ...x.audio, musica: e.target.value } }))}>
              <option value="lote">A do lote ({cfg.musica || 'sem música'})</option><option value="">Sem música</option>{musicas.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
            {d.audio.musica !== 'lote' && d.audio.musica && <label className="ae-field">Volume: {d.audio.volume}%<input type="range" min={0} max={60} value={d.audio.volume} onChange={e => commit(x => ({ ...x, audio: { ...x.audio, volume: +e.target.value } }))}/></label>}
            <label className="ae-check"><input type="checkbox" checked={d.audio.manterAudio} onChange={e => commit(x => ({ ...x, audio: { ...x.audio, manterAudio: e.target.checked } }))}/> Manter o áudio original</label>
            <button className="ae-big" onClick={() => void api.addMusicas().then(r => { if (r.adicionados) notify(`${r.adicionados} música(s) adicionada(s).`); return reload() }).catch(e => notify(clean(e)))}><Music size={14}/> Adicionar música</button>
          </>}
          <h4>Vídeos do lote</h4>
          <div className="ae-lote">{items.map(v => <button key={v.id} className={v.id === id ? 'on' : ''} title={v.titulo || v.tituloOriginal} onClick={() => v.id !== id && void sair(() => onSwitch(v.id))}><img src={v.previa || v.miniatura} alt=""/></button>)}</div>
        </aside>

        <main className="ae-stage-wrap" onPointerDown={() => setSelId('')}>
          <div ref={stage} className="ae-stage" style={{ height: dispH }} onPointerDown={e => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onDoubleClick={e => { const { px, py } = pos(e); const L = hit(px, py); if (L?.kind === 'text') setTimeout(() => textArea.current?.focus(), 30) }}>
            <canvas ref={canvas} width={540} height={960}/>
            {guia.x && <div className="ae-guia-v"/>}{guia.y && <div className="ae-guia-h"/>}
            {S && !S.hidden && <div className="ae-sel" style={{ left: `${S.x * 100}%`, top: `${S.y * 100}%`, width: `${S.w * 100}%`, height: `${S.h * 100}%`, transform: `translate(-50%,-50%) rotate(${S.rot || 0}deg)` }}>
              {['nw', 'ne', 'sw', 'se'].map(h => <span key={h} className={`ae-h ae-h-${h}`} onPointerDown={e => down(e, 'scale')}/>)}
              {(S.kind === 'shape' || S.kind === 'text') && <span className="ae-h ae-h-e" onPointerDown={e => down(e, 'e')}/>}
              {S.kind === 'shape' && <span className="ae-h ae-h-s" onPointerDown={e => down(e, 's')}/>}
              {S.kind !== 'video' && <span className="ae-rot" title="Girar" onPointerDown={e => down(e, 'rot')}>↻</span>}
            </div>}
          </div>
        </main>

        <aside className="ae-props">
          {!S && <>
            <h4>Fundo do vídeo</h4>
            <label className="ae-check"><input type="radio" checked={d.fundo === 'desfocado'} onChange={() => commit(x => ({ ...x, fundo: 'desfocado' }))}/> O próprio vídeo, desfocado</label>
            <label className="ae-check"><input type="radio" checked={d.fundo !== 'desfocado'} onChange={() => commit(x => ({ ...x, fundo: '#111111' }))}/> Uma cor</label>
            {d.fundo !== 'desfocado' && cor(d.fundo, c => commit(x => ({ ...x, fundo: c || '#111111' })))}
            <p className="ae-hint">Clique em algo na prévia para editar. Arraste para mover, puxe os cantos para aumentar e use ↻ para girar. Teclas: Delete apaga, Ctrl+Z desfaz, setas movem.</p>
          </>}
          {S?.kind === 'video' && <>
            <h4>Vídeo</h4>
            <div className="ae-row">
              <button onClick={() => mudar({ x: 0.5, y: 1 - S.h * (1 / S.w) / 2 * 1, w: 1, h: S.h / S.w })}>Embaixo</button>
              <button onClick={() => mudar({ x: 0.5, y: 0.5, w: 1, h: S.h / S.w })}>No meio</button>
              <button onClick={() => mudar({ x: 0.5, y: S.h / S.w / 2, w: 1, h: S.h / S.w })}>Em cima</button>
              <button onClick={() => { const k = Math.max(1 / S.w, 1 / S.h); mudar({ x: 0.5, y: 0.5, w: S.w * k, h: S.h * k }) }}>Tela cheia</button>
            </div>
            <div className="ae-row"><button onClick={() => mudar({ flip: !S.flip })}><FlipHorizontal size={14}/> Espelhar</button></div>
          </>}
          {S?.kind === 'image' && <>
            <h4>Imagem</h4>
            <button className="ae-big ae-accent" onClick={() => void tirarFundo()} disabled={!!busy}>{busy === 'fundo' ? <Loader2 size={14} className="spin"/> : <Wand2 size={14}/>} Tirar fundo</button>
            <label className="ae-field">Força do "tirar fundo": {forca}<input type="range" min={10} max={80} value={forca} onChange={e => setForca(+e.target.value)}/></label>
            <div className="ae-row"><button className={cropOn ? 'on' : ''} onClick={() => setCropOn(v => !v)}><Crop size={14}/> Recortar</button><button onClick={() => mudar({ flip: !S.flip })}><FlipHorizontal size={14}/> Espelhar</button></div>
            {cropOn && (['l', 't', 'r', 'b'] as const).map(k => <label className="ae-field" key={k}>{({ l: 'Esquerda', t: 'Cima', r: 'Direita', b: 'Baixo' })[k]}: {Math.round((S.crop?.[k] || 0) * 100)}%<input type="range" min={0} max={45} value={Math.round((S.crop?.[k] || 0) * 100)} onChange={e => { const crop = { l: 0, t: 0, r: 0, b: 0, ...S.crop, [k]: +e.target.value / 100 }; const a = aspectOf(S.src!, crop); mudar({ crop, h: S.w * W / a / H }) }}/></label>)}
          </>}
          {S?.kind === 'text' && <>
            <h4>Texto</h4>
            <textarea ref={textArea} rows={3} value={S.text} onChange={e => mudar({ text: e.target.value })}/>
            <div className="ae-row"><select value={S.font} onChange={e => mudar({ font: e.target.value })} style={{ flex: 1 }}>{FONTS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}</select>
              <input type="number" min={14} max={400} value={S.size} onChange={e => mudar({ size: Math.max(14, Math.min(400, +e.target.value || 14)) })} style={{ width: 62 }}/></div>
            <div className="ae-row ae-tog">
              <button className={S.bold ? 'on' : ''} onClick={() => mudar({ bold: !S.bold })} title="Negrito"><Bold size={14}/></button>
              <button className={S.italic ? 'on' : ''} onClick={() => mudar({ italic: !S.italic })} title="Itálico"><Italic size={14}/></button>
              <button className={S.underline ? 'on' : ''} onClick={() => mudar({ underline: !S.underline })} title="Sublinhado"><Underline size={14}/></button>
              <button className={S.upper ? 'on' : ''} onClick={() => mudar({ upper: !S.upper })} title="Tudo maiúsculo"><CaseUpper size={14}/></button>
              <button className={S.align === 'left' ? 'on' : ''} onClick={() => mudar({ align: 'left' })}><AlignLeft size={14}/></button>
              <button className={(S.align || 'center') === 'center' ? 'on' : ''} onClick={() => mudar({ align: 'center' })}><AlignCenter size={14}/></button>
              <button className={S.align === 'right' ? 'on' : ''} onClick={() => mudar({ align: 'right' })}><AlignRight size={14}/></button>
            </div>
            <h5>Cor da letra</h5>{cor(S.color, c => mudar({ color: c || '#ffffff' }))}
            <h5>Contorno</h5>{cor(S.strokeW ? S.stroke : '', c => mudar(c ? { stroke: c, strokeW: S.strokeW || Math.round((S.size || 80) / 12) } : { strokeW: 0 }), 'Sem contorno')}
            {!!S.strokeW && <label className="ae-field">Grossura: {S.strokeW}<input type="range" min={1} max={30} value={S.strokeW} onChange={e => mudar({ strokeW: +e.target.value })}/></label>}
            <h5>Fundo do texto</h5>{cor(S.bg, c => mudar({ bg: c }), 'Sem fundo')}
            <label className="ae-check"><input type="checkbox" checked={!!S.shadow} onChange={e => mudar({ shadow: e.target.checked })}/> Sombra</label>
            <label className="ae-field">Espaço entre letras: {S.spacing || 0}<input type="range" min={-5} max={40} value={S.spacing || 0} onChange={e => mudar({ spacing: +e.target.value })}/></label>
          </>}
          {S?.kind === 'shape' && <>
            <h4>Forma</h4>
            <h5>Cor</h5>{cor(S.fill, c => mudar({ fill: c || '#ff8a1f' }))}
            <h5>Contorno</h5>{cor(S.strokeW ? S.stroke : '', c => mudar(c ? { stroke: c, strokeW: S.strokeW || 8 } : { strokeW: 0 }), 'Sem contorno')}
            {!!S.strokeW && <label className="ae-field">Grossura: {S.strokeW}<input type="range" min={1} max={40} value={S.strokeW} onChange={e => mudar({ strokeW: +e.target.value })}/></label>}
            <div className="ae-row"><button onClick={() => mudar({ flip: !S.flip })}><FlipHorizontal size={14}/> Espelhar</button></div>
          </>}
          {S?.kind === 'sticker' && <><h4>Adesivo {S.emoji}</h4><div className="ae-row"><button onClick={() => mudar({ flip: !S.flip })}><FlipHorizontal size={14}/> Espelhar</button></div></>}
          {S && S.kind !== 'video' && <>
            <label className="ae-field">Transparência: {Math.round((S.opacity ?? 1) * 100)}%<input type="range" min={5} max={100} value={Math.round((S.opacity ?? 1) * 100)} onChange={e => mudar({ opacity: +e.target.value / 100 })}/></label>
            <label className="ae-field">Girar: {S.rot || 0}°<input type="range" min={-180} max={180} value={S.rot || 0} onChange={e => mudar({ rot: +e.target.value })}/></label>
          </>}
          {S && <>
            <h5>Posição</h5>
            <div className="ae-row"><button onClick={() => mover('frente')}><ArrowUpToLine size={14}/> Frente</button><button onClick={() => mover('tras')}><ArrowDownToLine size={14}/> Trás</button></div>
          </>}
        </aside>
      </div>
    </div>
  </div>
}
