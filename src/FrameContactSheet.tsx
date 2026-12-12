import { useEffect, useState } from 'react'
import { Download, Image as ImageIcon, Loader2, X } from 'lucide-react'
import './FrameContactSheet.css'

type StillEntry = { id: number; file: string; path: string; width: number; height: number; bytes: number }
type Props = { projectId: string; episode?: string; onClose: () => void; notify: (message: string) => void }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Não foi possível decodificar ${src.split('/').pop() || 'uma imagem'}.`))
    image.src = src
  })
}

export default function FrameContactSheet({ projectId, episode = 'ep4', onClose, notify }: Props) {
  const [episodeId, setEpisodeId] = useState(episode)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sheetUrls, setSheetUrls] = useState<string[]>([])
  const [count, setCount] = useState(0)
  const [dimensions, setDimensions] = useState('')

  useEffect(() => {
    let cancelled = false
    async function build() {
      setLoading(true); setError(''); setSheetUrls([])
      try {
        const desktop = window.ariseDesktop as any
        if (!desktop?.video?.listStills) throw new Error('A listagem de frames não está disponível nesta versão do aplicativo.')
        const result = await desktop.video.listStills(projectId, 'animated-shorts', episodeId.trim())
        const stills = (result?.images || []) as StillEntry[]
        if (!stills.length) throw new Error(`Nenhum PNG foi encontrado para ${episode}.`)
        const decoded = await Promise.all(stills.map(async still => ({ still, image: await loadImage(desktop.media.url(projectId, `video-production/animated-shorts/${still.path}`)) })))
        if (cancelled) return
        const columns = 5
        const pages: string[] = []
        for (let offset = 0; offset < decoded.length; offset += 30) {
          const batch = decoded.slice(offset, offset + 30)
          const rows = Math.ceil(batch.length / columns)
          const cellW = 380, cellH = 690, margin = 44, headerH = 118, gap = 24
          const canvas = document.createElement('canvas')
          canvas.width = margin * 2 + columns * cellW + (columns - 1) * gap
          canvas.height = headerH + margin + rows * cellH + (rows - 1) * gap + margin
          const ctx = canvas.getContext('2d')
          if (!ctx) throw new Error('Não foi possível criar a composição da folha de contato.')
          ctx.fillStyle = '#111318'; ctx.fillRect(0, 0, canvas.width, canvas.height)
          const pageNumber = pages.length + 1
          ctx.fillStyle = '#f4f4f5'; ctx.font = 'bold 42px Segoe UI, Arial'
          ctx.fillText(`ARISE CODE · ${episodeId.trim().toUpperCase()} · FOLHA ${pageNumber}`, margin, 62)
          ctx.fillStyle = '#a1a1aa'; ctx.font = '22px Segoe UI, Arial'
          ctx.fillText(`${batch.length} frames · ${offset + 1}–${offset + batch.length} de ${decoded.length} · originais preservados`, margin, 98)
          batch.forEach(({ still, image }, index) => {
            const col = index % columns, row = Math.floor(index / columns)
            const x = margin + col * (cellW + gap), y = headerH + margin + row * (cellH + gap)
            ctx.fillStyle = '#20232a'; ctx.fillRect(x, y, cellW, cellH)
            ctx.fillStyle = '#f59e0b'; ctx.font = 'bold 24px Segoe UI, Arial'
            ctx.fillText(`SHOT ${String(still.id).padStart(2, '0')}`, x + 18, y + 36)
            const box = { x: x + 18, y: y + 54, w: cellW - 36, h: cellH - 72 }
            const scale = Math.min(box.w / image.naturalWidth, box.h / image.naturalHeight)
            const w = image.naturalWidth * scale, h = image.naturalHeight * scale
            ctx.drawImage(image, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h)
          })
          pages.push(canvas.toDataURL('image/png'))
        }
        if (cancelled) return
        setCount(decoded.length)
        setDimensions(`${pages.length} folha(s), até 30 frames por folha`)
        setSheetUrls(pages)
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause)) }
      finally { if (!cancelled) setLoading(false) }
    }
    void build()
    return () => { cancelled = true }
  }, [projectId, episodeId])

  function download() {
    if (!sheetUrls.length) return
    sheetUrls.forEach((url, index) => {
      const anchor = document.createElement('a')
      anchor.href = url; anchor.download = `${episodeId.trim()}-contact-sheet-${index + 1}.png`; anchor.click()
    })
    notify(`${sheetUrls.length} folha(s) com ${count} frames de ${episodeId.trim()} exportada(s) como PNG.`)
  }

  return <div className="modal-backdrop frame-sheet-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="frame-sheet-modal" role="dialog" aria-modal="true" aria-label="Galeria de inspeção de frames">
      <header className="frame-sheet-head"><div><span className="eyebrow">ARISE CODE · INSPEÇÃO VISUAL</span><h2>Folha de frames — {episodeId.toUpperCase()}</h2><p>Todos os frames do episódio em uma única imagem, sem modificar os PNGs originais.</p><label className="frame-sheet-episode">Episódio <input value={episodeId} onChange={event => setEpisodeId(event.target.value)} placeholder="ep4"/></label></div><button className="icon-btn" onClick={onClose} title="Fechar"><X size={18}/></button></header>
      {loading && <div className="frame-sheet-state"><Loader2 className="spin" size={24}/> Decodificando e compondo os frames originais...</div>}
      {error && <div className="frame-sheet-error"><ImageIcon size={20}/><strong>Não foi possível gerar a folha</strong><p>{error}</p><small>Nenhum arquivo original foi alterado.</small></div>}
      {sheetUrls.length > 0 && <><div className="frame-sheet-meta"><span>{count} frames decodificados</span><span>{dimensions}</span></div>{sheetUrls.map((url, index) => <div className="frame-sheet-preview" key={index}><p>Folha {index + 1} de {sheetUrls.length}</p><img src={url} alt={`Folha ${index + 1} de contato com frames do ${episodeId}`}/></div>)}<footer className="frame-sheet-actions"><button className="secondary-btn" onClick={onClose}>Fechar</button><button className="primary-btn" onClick={download}><Download size={15}/> Baixar folhas PNG</button></footer></>}
    </section>
  </div>
}
