import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Download, Film, FolderOpen, Play, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import './motion.css'

type Props = { projectId?: string | null; onBack?: () => void }
type EngineStatus = { installed: boolean; repositoryReady: boolean; pythonReady: boolean; ffmpegAvailable: boolean; ffmpegPath?: string | null; installRoot: string; note: string }
type DemoResult = { success: boolean; output: string; outputDirectory: string; stdout?: string; stderr?: string }

export default function AriseMotionScreen({ projectId, onBack }: Props) {
  const [status, setStatus] = useState<EngineStatus | null>(null)
  const [busy, setBusy] = useState<'status' | 'install' | 'demo' | null>('status')
  const [result, setResult] = useState<DemoResult | null>(null)
  const [message, setMessage] = useState('Verificando o motor local...')
  const api = window.ariseDesktop?.stickmanVideo

  const refresh = useCallback(async () => {
    if (!api) { setMessage('A integraÃ§Ã£o do motor nÃ£o estÃ¡ disponÃ­vel. Aplique o patch ARISE MOTION.'); setBusy(null); return }
    setBusy('status')
    try {
      const next = await api.status()
      setStatus(next)
      setMessage(next.note)
    } catch (error) {
      setMessage((error as Error).message || 'NÃ£o foi possÃ­vel verificar o motor.')
    } finally { setBusy(null) }
  }, [api])

  useEffect(() => { void refresh() }, [refresh])

  async function install() {
    if (!api) return
    setBusy('install'); setResult(null); setMessage('Baixando o repositÃ³rio e preparando o ambiente Python. Isso pode levar alguns minutos...')
    try {
      const installed = await api.install()
      setMessage(installed.note)
      await refresh()
    } catch (error) { setMessage((error as Error).message || 'A instalaÃ§Ã£o falhou.') }
    finally { setBusy(null) }
  }

  async function generateDemo() {
    if (!api) return
    if (!projectId) { setMessage('Selecione um projeto no ARISE CODE antes de gerar o vÃ­deo.'); return }
    setBusy('demo'); setResult(null); setMessage('Renderizando a demonstraÃ§Ã£o original do Stickman Video Director...')
    try {
      const output = await api.demo(projectId)
      setResult(output)
      setMessage(`DemonstraÃ§Ã£o concluÃ­da. VÃ­deo salvo em ${output.output}`)
    } catch (error) { setMessage((error as Error).message || 'A renderizaÃ§Ã£o falhou.') }
    finally { setBusy(null); await refresh() }
  }

  const videoUrl = result && projectId ? window.ariseDesktop?.media.url(projectId, result.output) : undefined
  const ready = Boolean(status?.installed && status?.ffmpegAvailable)

  return (
    <div className="arise-motion-screen motion-director-screen">
      <header className="motion-heading">
        <div className="motion-heading-left">
          <button className="motion-back" onClick={onBack} title="Voltar ao ARISE CODE"><ArrowLeft size={16}/></button>
          <div className="motion-mark"><Film size={19}/></div>
          <div><span className="motion-eyebrow">ARISE CODE Â· MOTOR LOCAL</span><h1>ARISE MOTION</h1><p>Stickman Video Director Â· primeiro teste de renderizaÃ§Ã£o</p></div>
        </div>
        <div className={`motion-local-badge ${ready ? 'motion-ready' : ''}`}><span/> {ready ? 'MOTOR PRONTO' : 'PREPARAÃ‡ÃƒO'}</div>
      </header>

      <div className="motion-director-layout">
        <section className="motion-director-main">
          <div className="motion-director-card motion-demo-card">
            <div className="motion-demo-card-head"><div><span className="motion-eyebrow">PILOTO 01</span><h2>Gerar demonstraÃ§Ã£o do motor</h2></div><div className="motion-demo-icon"><FolderOpen size={22}/></div></div>
            <p>Executa a demonstraÃ§Ã£o oficial do repositÃ³rio: uma animaÃ§Ã£o de aproximadamente 24,5 segundos, com vÃ¡rias cenas, aÃ§Ãµes, cÃ¢mera e efeitos.</p>
            {result && videoUrl ? <video className="motion-rendered-video" src={videoUrl} controls preload="metadata"/> : <div className="motion-demo-placeholder"><Film size={42}/><strong>O vÃ­deo renderizado aparecerÃ¡ aqui</strong><span>Primeiro vamos preparar o motor e gerar a demonstraÃ§Ã£o real.</span></div>}
            <div className="motion-demo-actions">
              <button className="motion-primary-action" onClick={() => void generateDemo()} disabled={busy !== null || !ready || !projectId}><Play size={15}/>{busy === 'demo' ? 'Renderizando...' : 'Gerar vÃ­deo de demonstraÃ§Ã£o'}</button>
              <button className="motion-secondary-action" onClick={() => void install()} disabled={busy !== null || Boolean(status?.installed)}><Download size={15}/>{busy === 'install' ? 'Preparando...' : status?.installed ? 'Motor instalado' : 'Instalar e preparar motor'}</button>
            </div>
            {!projectId && <div className="motion-inline-warning">Selecione um projeto no ARISE CODE para salvar o MP4 dentro dele.</div>}
          </div>

          <div className="motion-director-card motion-engine-status-card">
            <div className="motion-card-title-row"><h3>DiagnÃ³stico do motor</h3><button className="motion-refresh" onClick={() => void refresh()} disabled={busy !== null}><RefreshCw size={14}/></button></div>
            <div className="motion-status-grid">
              <div><span>RepositÃ³rio</span><strong>{status?.repositoryReady ? 'Baixado' : 'NÃ£o instalado'}</strong></div>
              <div><span>Python isolado</span><strong>{status?.pythonReady ? 'Preparado' : 'Pendente'}</strong></div>
              <div><span>FFmpeg</span><strong>{status?.ffmpegAvailable ? 'Encontrado' : 'NÃ£o encontrado'}</strong></div>
            </div>
            <div className="motion-status-message"><Sparkles size={15}/><span>{message}</span></div>
            {status?.installRoot && <div className="motion-install-path">Motor: {status.installRoot}</div>}
          </div>
        </section>

        <aside className="motion-director-side">
          <div className="motion-director-card">
            <div className="motion-side-label">O QUE ESTE TESTE ENTREGA</div>
            <ul className="motion-feature-list">
              <li><ShieldCheck size={15}/> Personagem articulado e aÃ§Ãµes prontas</li>
              <li><ShieldCheck size={15}/> CÃ¢mera com movimento e shake</li>
              <li><ShieldCheck size={15}/> CenÃ¡rios, props e clima estilizados</li>
              <li><ShieldCheck size={15}/> MP4 H.264 renderizado localmente</li>
            </ul>
            <div className="motion-side-note">Este primeiro teste usa a demo pronta do autor. Depois conectaremos a criaÃ§Ã£o de cenas personalizadas ao agente Miku.</div>
          </div>
          <div className="motion-director-card motion-license-card"><span>REPOSITÃ“RIO</span><strong>sg9215 / stickman-video-skill</strong><a href="https://github.com/sg9215/stickman-video-skill" target="_blank" rel="noreferrer">Abrir no GitHub â†—</a><small>MIT Â· Python + Pillow + FFmpeg</small></div>
        </aside>
      </div>
    </div>
  )
}

