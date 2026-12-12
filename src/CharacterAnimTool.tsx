// v71x: Animar personagem 2D — imagem → See-Through (camadas) → editor Stretchy Studio com movimentos prontos e vídeo.
import { useEffect, useState } from 'react'
import { FolderOpen, Play, Plus, RefreshCw, Trash2, Wand2 } from 'lucide-react'

export default function CharacterAnimTool({ notify }: { notify: (m: string) => void }) {
  const api = window.ariseDesktop?.anim2d
  const [lista, setLista] = useState<Anim2dChar[]>([])
  const [nome, setNome] = useState('')
  const [busy, setBusy] = useState('')
  const [prog, setProg] = useState('')

  const carregar = async () => { if (api) setLista(await api.list()) }
  useEffect(() => {
    carregar()
    const a = api?.onProgress(setProg); const b = api?.onChanged(carregar)
    return () => { a?.(); b?.() }
  }, [])

  async function criar() {
    if (!api) return
    setBusy('criar'); setProg('')
    try {
      const r = await api.create(nome.trim())
      if (r.id) { setNome(''); notify('Personagem separado em camadas. Clique em "Abrir no editor".') }
    } catch (e) { notify('Não deu certo: ' + (e as Error).message) } finally { setBusy(''); setProg(''); carregar() }
  }
  async function refazer(id: string) {
    if (!api) return
    setBusy(id); setProg('')
    try { await api.retry(id); notify('Camadas prontas.') } catch (e) { notify('Não deu certo: ' + (e as Error).message) } finally { setBusy(''); setProg(''); carregar() }
  }
  async function apagar(c: Anim2dChar) {
    if (!api || !confirm(`Mandar "${c.nome}" para a Lixeira do Windows? (camadas, esqueleto e ${c.videos.length} vídeo(s) — dá para recuperar pela Lixeira)`)) return
    await api.remove(c.id); carregar()
  }

  if (!api) return <p>Esta ferramenta só funciona no aplicativo.</p>
  return <div className="anim2d">
    <div className="anim2d-novo">
      <div>
        <strong>Novo personagem</strong>
        <small>Use uma imagem do personagem <b>de frente, corpo inteiro, braços um pouco abertos</b>. Ela vai para o See-Through (site grátis da Hugging Face), que separa cabelo, rosto, olhos, boca, roupa, braços e pernas. Leva de 1 a 3 minutos.</small>
      </div>
      <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome (ex.: Mika)" disabled={!!busy}/>
      <button className="primary-button" onClick={criar} disabled={!!busy}><Plus size={14}/> {busy === 'criar' ? 'Separando...' : 'Escolher imagem'}</button>
    </div>
    {prog && <div className="anim2d-prog">{prog}</div>}
    {!lista.length && !busy && <p className="anim2d-vazio">Nenhum personagem ainda.</p>}
    <div className="anim2d-grid">
      {lista.map(c => <div className="anim2d-card" key={c.id}>
        <div className="anim2d-thumb">{c.previa ? <img src={c.previa} alt=""/> : <Wand2/>}</div>
        <div className="anim2d-info">
          <strong>{c.nome}</strong>
          <small>{c.temProjeto ? 'Esqueleto salvo' : c.temCamadas ? `${c.camadas || ''} camadas prontas — falta montar o esqueleto` : 'Camadas não separadas'}</small>
          <div className="anim2d-acts">
            {c.temCamadas
              ? <button className="primary-button" onClick={() => api.open(c.id)}><Play size={13}/> Abrir no editor</button>
              : <button className="primary-button" onClick={() => refazer(c.id)} disabled={!!busy}><RefreshCw size={13}/> {busy === c.id ? 'Separando...' : 'Separar camadas'}</button>}
            <button onClick={() => api.show(c.id)} title="Abrir a pasta"><FolderOpen size={13}/></button>
            <button onClick={() => apagar(c)} title="Mandar para a Lixeira"><Trash2 size={13}/></button>
          </div>
          {c.videos.length > 0 && <div className="anim2d-videos">
            {c.videos.map(v => <button key={v.nome} onClick={() => api.show(c.id, v.arquivo)} title="Mostrar na pasta">🎬 {v.nome}</button>)}
          </div>}
        </div>
      </div>)}
    </div>
    <details className="anim2d-ajuda"><summary>Como usar o editor</summary>
      <ol>
        <li>Na 1ª vez: clique em <b>Continue</b>, confira os pontos amarelos do esqueleto (ombro, cotovelo, pescoço, quadril) arrastando se precisar e clique em <b>Finish Setup</b>.</li>
        <li>No painel azul <b>ARISE</b> (canto de baixo): clique nos movimentos na ordem, escolha os segundos e clique em <b>Ver a animação</b>.</li>
        <li><b>Salvar personagem</b> guarda o esqueleto (na próxima vez ele abre pronto).</li>
        <li><b>Gerar vídeo</b> cria um .mp4 (fundo verde, branco ou preto) e um .webm transparente — aparecem aqui embaixo do personagem.</li>
      </ol>
    </details>
  </div>
}
