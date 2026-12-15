// v71c: quadro "Chaves de API" em Personalização > Preferências.
// O usuário digita a chave, salva (fica criptografada no PC), testa e remove. A chave salva nunca volta para a tela.
import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Save, PlugZap, Trash2, ExternalLink, Loader2, Eye, EyeOff, RefreshCw, FolderOpen, HardDrive } from 'lucide-react'

const KEYS = [
  { name: 'OPENAI_API_KEY', label: 'OpenAI', detail: 'Usada pela Miku, imagens e vozes da OpenAI. Começa com "sk-".', site: 'https://platform.openai.com/api-keys' },
  { name: 'GEMINI_API_KEY', label: 'Gemini (grátis)', detail: 'IA gratuita para testar no lugar da Luna. Ligue em Modelos da IA.', site: 'https://aistudio.google.com/apikey' },
  { name: 'ZAI_API_KEY', label: 'GLM / Z.ai (grátis)', detail: 'Outra IA gratuita para testar. Ligue em Modelos da IA.', site: 'https://z.ai/manage-apikey/apikey-list' },
  { name: 'POLYPIZZA_API_KEY', label: 'Poly Pizza', detail: 'Busca de objetos 3D grátis (CODE).', site: 'https://poly.pizza/settings/api' },
  { name: 'YOUTUBE_API_KEY', label: 'YouTube', detail: 'Caçador de virais (FERRAMENTAS). Grátis: Google Cloud → YouTube Data API v3.', site: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com' },
  { name: 'SKETCHFAB_API_TOKEN', label: 'Sketchfab', detail: 'Download de objetos 3D grátis (CODE).', site: 'https://sketchfab.com/settings/password' },
  { name: 'HF_TOKEN', label: 'Hugging Face', detail: 'Animar personagem (FERRAMENTAS): mais cota grátis no See-Through. Crie um token do tipo Read.', site: 'https://huggingface.co/settings/tokens' }
]
const clean = (e: unknown) => String((e as Error)?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export default function ApiKeysCard({ notify, onOpenAIChange }: { notify: (message: string) => void; onOpenAIChange?: (configured: boolean) => void }) {
  const api = window.ariseDesktop?.ai.keys
  const [status, setStatus] = useState<Record<string, boolean>>({})
  const [values, setValues] = useState<Record<string, string | undefined>>({})
  const [shown, setShown] = useState<Record<string, string | undefined>>({}) // v71e: chave revelada (só depois do clique no olho)
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState<Record<string, { ok: boolean; message: string }>>({})

  const refresh = useCallback(async () => { if (!api) return; try { const s = await api.status(); setStatus(s); onOpenAIChange?.(Boolean(s.OPENAI_API_KEY)) } catch (e) { notify(clean(e)) } }, [api, notify, onOpenAIChange])
  useEffect(() => { void refresh() }, [refresh])

  async function save(name: string, label: string) {
    const value = (values[name] || '').trim()
    if (!value) { notify(`Cole a chave do ${label} no campo antes de salvar.`); return }
    setBusy(name)
    try { await api!.save(name, value); setValues(v => ({ ...v, [name]: undefined })); setShown(o => ({ ...o, [name]: undefined })); await refresh(); const r = await api!.test(name); setResult(o => ({ ...o, [name]: r })); notify(r.ok ? `Chave do ${label} salva e funcionando.` : `Chave do ${label} salva, mas o teste falhou: ${r.message}`) }
    catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function test(name: string) {
    setBusy(name)
    try { const r = await api!.test(name); setResult(o => ({ ...o, [name]: r })) } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }
  async function remove(name: string, label: string) {
    const ok = window.confirm(`Remover a chave do ${label} deste computador? Você vai precisar colar ela de novo para usar o ${label}.`)
    window.ariseDesktop?.refocus?.()
    if (!ok) return
    try { await api!.remove(name); setResult(o => { const n = { ...o }; delete n[name]; return n }); setShown(o => ({ ...o, [name]: undefined })); setValues(v => ({ ...v, [name]: undefined })); await refresh(); notify(`Chave do ${label} removida.`) } catch (e) { notify(clean(e)) }
  }

  async function toggleReveal(name: string) {
    if (shown[name] !== undefined) { setShown(o => ({ ...o, [name]: undefined })); return }
    try { setShown(o => ({ ...o, [name]: '' })); const v = await api!.reveal(name); setShown(o => ({ ...o, [name]: v })) } catch (e) { setShown(o => ({ ...o, [name]: undefined })); notify(clean(e)) }
  }
  const MASK = '••••••••••••••••••••••••'

  // v73i: Google Drive (sem chave: o app usa a pasta do programa "Google Drive para computador")
  const drive = window.ariseDesktop?.ai.drive
  const [drivePath, setDrivePath] = useState('')
  const [driveResult, setDriveResult] = useState<{ ok: boolean; message: string } | null>(null)
  useEffect(() => { void drive?.status().then(s => setDrivePath(s.pasta)).catch(() => {}) }, [drive])
  async function syncDrive() {
    setBusy('drive')
    try { const r = await drive!.sync(); setDrivePath(r.pasta); setDriveResult(r); notify(r.message) } catch (e) { notify(clean(e)) } finally { setBusy('') }
  }

  if (!api) return null
  return <div className="settings-card">
    <h3><KeyRound size={14}/> Chaves de API</h3>
    <p>Cole a chave de cada serviço e clique em Salvar. Ela fica guardada com criptografia neste computador e não aparece mais na tela.</p>
    {KEYS.map(k => <div className="setting-row api-key-row" key={k.name}>
      <div>
        <strong>{k.label} <em className={status[k.name] ? 'good' : 'pending'}>{status[k.name] ? '✓ configurada' : 'falta configurar'}</em></strong>
        <span>{k.detail} <a href={k.site} target="_blank" rel="noreferrer">Pegar a chave <ExternalLink size={10}/></a></span>
        {result[k.name] && <span className={result[k.name].ok ? 'good' : 'pending'}>Teste: {result[k.name].message}</span>}
      </div>
      <div className="api-key-actions">
        <div className="api-key-field">
          <input type={values[k.name] === undefined && shown[k.name] ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder={status[k.name] ? 'Colar nova chave para trocar' : 'Colar a chave aqui'}
            value={values[k.name] ?? (shown[k.name] || (status[k.name] ? MASK : ''))}
            onFocus={() => { if (values[k.name] === undefined && !shown[k.name]) setValues(v => ({ ...v, [k.name]: '' })) }}
            onBlur={() => { if (values[k.name] === '') setValues(v => ({ ...v, [k.name]: undefined })) }}
            onChange={e => setValues(v => ({ ...v, [k.name]: e.target.value }))} disabled={busy === k.name}/>
          {status[k.name] && values[k.name] === undefined && <button type="button" className="api-key-eye" onClick={() => void toggleReveal(k.name)} title={shown[k.name] !== undefined ? 'Esconder a chave' : 'Revelar a chave'}>{shown[k.name] !== undefined ? <EyeOff size={14}/> : <Eye size={14}/>}</button>}
        </div>
        <button className="primary-btn" onClick={() => void save(k.name, k.label)} disabled={busy === k.name}>{busy === k.name ? <Loader2 size={13} className="spin"/> : <Save size={13}/>} Salvar</button>
        <button className="secondary-btn" onClick={() => void test(k.name)} disabled={busy === k.name || !status[k.name]} title="Testar se a chave funciona"><PlugZap size={13}/> Testar</button>
        <button className="secondary-btn danger-hover" onClick={() => void remove(k.name, k.label)} disabled={busy === k.name || !status[k.name]} title="Remover a chave deste computador"><Trash2 size={13}/></button>
      </div>
    </div>)}
    {drive && <div className="setting-row api-key-row">
      <div>
        <strong><HardDrive size={12}/> Google Drive <em className={drivePath ? 'good' : 'pending'}>{drivePath ? '✓ sincronizado' : 'não encontrado'}</em></strong>
        <span>Opcional: guarda os vídeos prontos no seu Drive. Instale o programa, entre na sua conta Google e clique em Sincronizar. <a href="https://www.google.com/intl/pt-BR/drive/download/" target="_blank" rel="noreferrer">Baixar o Google Drive <ExternalLink size={10}/></a></span>
        {driveResult && <span className={driveResult.ok ? 'good' : 'pending'}>{driveResult.message}</span>}
      </div>
      <div className="api-key-actions">
        <button className="primary-btn" onClick={() => void syncDrive()} disabled={busy === 'drive'}>{busy === 'drive' ? <Loader2 size={13} className="spin"/> : <RefreshCw size={13}/>} Sincronizar</button>
        <button className="secondary-btn" onClick={() => void drive.open()} disabled={!drivePath} style={{ whiteSpace: 'nowrap' }} title="Abrir a pasta do ARISE CODE no Drive"><FolderOpen size={13}/> Abrir pasta</button>
      </div>
    </div>}
  </div>
}
