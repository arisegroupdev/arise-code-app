// v71b: aba VOZES — gravar ou enviar a voz, guardar como voz clonada, ouvir, testar e apagar.
// A Miku usa estas vozes no CODE, na SÉRIE e no CURTAS (pergunta qual usar quando chega um roteiro).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Square, Upload, Play, Wand2, Trash2, AudioLines, Loader2 } from 'lucide-react'

type Voz = { nome: string; descricao: string; segundos: number }
const LEITURA = 'Oi! Esta é a minha voz para os vídeos do ARISE CODE. Eu gosto de contar histórias com calma, com emoção e com clareza. Às vezes a história é engraçada, às vezes dá medo, e às vezes ela surpreende no final. Vamos começar?'

export default function VoicesPage({ notify }: { notify: (message: string) => void }) {
  const api = window.ariseDesktop?.voices
  const [vozes, setVozes] = useState<Voz[]>([]); const [instalado, setInstalado] = useState(true)
  const [nome, setNome] = useState(''); const [descricao, setDescricao] = useState(''); const [autorizada, setAutorizada] = useState(false)
  const [gravando, setGravando] = useState(false); const [segundos, setSegundos] = useState(0); const [salvando, setSalvando] = useState(false)
  const [testando, setTestando] = useState(''); const [textoTeste, setTextoTeste] = useState('Ninguém sabia o que tinha naquele porão.')
  const [vozTroca, setVozTroca] = useState(''); const [trocando, setTrocando] = useState(''); const [gravTroca, setGravTroca] = useState(false); const [segTroca, setSegTroca] = useState(0)
  const [resultado, setResultado] = useState<{ arquivo: string; segundos: number; audio: string } | null>(null)
  const [textoFala, setTextoFala] = useState(''); const [vozFala, setVozFala] = useState(''); const [falando, setFalando] = useState('')
  const [fala, setFala] = useState<{ arquivo: string; segundos: number; audio: string } | null>(null)
  const recTroca = useRef<MediaRecorder | null>(null); const partesTroca = useRef<Blob[]>([]); const timerTroca = useRef<number | null>(null)
  const rec = useRef<MediaRecorder | null>(null); const partes = useRef<Blob[]>([]); const timer = useRef<number | null>(null); const player = useRef<HTMLAudioElement | null>(null)

  const atualizar = useCallback(async () => { if (!api) return; try { const r = await api.list(); setVozes(r.vozes); setInstalado(r.instalado) } catch (e) { notify(`Vozes: ${(e as Error).message}`) } }, [api, notify])
  useEffect(() => { void atualizar(); return () => { if (timer.current) window.clearInterval(timer.current); rec.current?.stream.getTracks().forEach(t => t.stop()) } }, [atualizar])

  const podeSalvar = () => { if (!nome.trim()) { notify('Dê um nome para a voz (ex.: minha voz).'); return false } if (!autorizada) { notify('Marque que a voz é sua ou de alguém que autorizou.'); return false } return true }
  const tocar = (src: string) => { player.current?.pause(); player.current = new Audio(src); void player.current.play() }

  async function salvarGravacao(blob: Blob) {
    setSalvando(true)
    try { const r = await api!.saveRecording({ data: new Uint8Array(await blob.arrayBuffer()), nome, descricao, autorizada: true }); notify(`Voz "${r.nome}" guardada (${r.segundos} s).`); setNome(''); setDescricao(''); setAutorizada(false); await atualizar() }
    catch (e) { notify(`Não deu para guardar: ${(e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`) }
    finally { setSalvando(false) }
  }
  async function comecar() {
    if (!podeSalvar()) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
      const r = new MediaRecorder(stream); partes.current = []
      r.ondataavailable = e => { if (e.data.size) partes.current.push(e.data) }
      r.onstop = () => { stream.getTracks().forEach(t => t.stop()); const blob = new Blob(partes.current, { type: r.mimeType || 'audio/webm' }); void salvarGravacao(blob) }
      r.start(); rec.current = r; setGravando(true); setSegundos(0)
      timer.current = window.setInterval(() => setSegundos(s => { if (s + 1 >= 25) parar(); return s + 1 }), 1000)
    } catch (e) { notify(`Não consegui usar o microfone: ${(e as Error).message}`) }
  }
  function parar() { if (timer.current) { window.clearInterval(timer.current); timer.current = null } if (rec.current && rec.current.state !== 'inactive') rec.current.stop(); setGravando(false) }
  async function enviarArquivo() {
    if (!podeSalvar()) return
    setSalvando(true)
    try { const r = await api!.saveFile({ nome, descricao, autorizada: true }); if (!r.canceled) { notify(`Voz "${r.nome}" guardada (${r.segundos} s).`); setNome(''); setDescricao(''); setAutorizada(false); await atualizar() } }
    catch (e) { notify(`Não deu para guardar: ${(e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`) }
    finally { setSalvando(false) }
  }
  async function ouvir(v: Voz) { try { tocar(await api!.audio(v.nome)) } catch (e) { notify((e as Error).message) } }
  async function testar(v: Voz) {
    setTestando(v.nome); notify('Gerando a frase de teste… leva cerca de 1 minuto e meio neste computador.')
    try { const r = await api!.test(v.nome, textoTeste); tocar(r.audio) } catch (e) { notify(`Teste falhou: ${(e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`) }
    finally { setTestando('') }
  }
  async function apagar(v: Voz) {
    if (!window.confirm(`Apagar a voz "${v.nome}"? Ela some da lista e não dá para desfazer.`)) { window.ariseDesktop?.refocus?.(); return }
    window.ariseDesktop?.refocus?.()
    try { await api!.remove(v.nome); notify(`Voz "${v.nome}" apagada.`); await atualizar() } catch (e) { notify((e as Error).message) }
  }

  // v72x: texto para voz
  async function falar() {
    setFalando('Gerando… pode continuar usando o app.'); setFala(null)
    const off = api!.onConvertProgress(p => setFalando(`Gerando… frase ${Math.min(p.feito + 1, p.total)} de ${p.total}`))
    try { const r = await api!.speak({ voz: vozFala, texto: textoFala }); setFala(r); tocar(r.audio); notify('Áudio pronto! Está tocando.') }
    catch (e) { notify(`Não deu para gerar o áudio: ${(e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`) }
    finally { off(); setFalando('') }
  }

  // v71p: trocar a voz
  async function converter(blob?: Blob) {
    setTrocando('Convertendo… pode continuar usando o app.'); setResultado(null)
    const off = api!.onConvertProgress(p => setTrocando(`Convertendo… parte ${p.feito} de ${p.total}`))
    try {
      const r = await api!.convert({ voz: vozTroca, ...(blob ? { data: new Uint8Array(await blob.arrayBuffer()) } : {}) })
      if (!r.canceled && r.arquivo && r.audio) { setResultado({ arquivo: r.arquivo, segundos: r.segundos || 0, audio: r.audio }); tocar(r.audio); notify('Voz trocada! Está tocando.') }
    } catch (e) { notify(`Não deu para trocar a voz: ${(e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`) }
    finally { off(); setTrocando('') }
  }
  async function gravarTroca() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
      const r = new MediaRecorder(stream); partesTroca.current = []
      r.ondataavailable = e => { if (e.data.size) partesTroca.current.push(e.data) }
      r.onstop = () => { stream.getTracks().forEach(t => t.stop()); void converter(new Blob(partesTroca.current, { type: r.mimeType || 'audio/webm' })) }
      r.start(); recTroca.current = r; setGravTroca(true); setSegTroca(0)
      timerTroca.current = window.setInterval(() => setSegTroca(s => { if (s + 1 >= 300) pararTroca(); return s + 1 }), 1000)
    } catch (e) { notify(`Não consegui usar o microfone: ${(e as Error).message}`) }
  }
  function pararTroca() { if (timerTroca.current) { window.clearInterval(timerTroca.current); timerTroca.current = null } if (recTroca.current && recTroca.current.state !== 'inactive') recTroca.current.stop(); setGravTroca(false) }

  if (!api) return <div className="voices-page"><p>Esta aba só funciona no aplicativo.</p></div>
  return <div className="voices-page">
    <div className="page-heading"><div className="heading-icon"><AudioLines/></div><div><h1>Vozes</h1><p>Grave ou envie uma voz. A Miku usa estas vozes no CODE, na SÉRIE e no CURTAS.</p></div></div>
    {!instalado && <div className="info-banner"><AudioLines size={18}/><div><strong>Voz clonada não instalada</strong><span>O programa de voz não foi encontrado neste computador.</span></div></div>}

    <div className="settings-card">
      <h3>Nova voz</h3>
      <p>Fale de 10 a 20 segundos, sem música. O app guarda só a voz: tira chiado, estalos, barulho de fundo e pausas longas. Só use a sua voz ou a de alguém que autorizou.</p>
      <div className="voices-form">
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome da voz (ex.: minha voz)" maxLength={40} disabled={gravando || salvando}/>
        <input value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Descrição (opcional: grave, calma, narrador...)" maxLength={200} disabled={gravando || salvando}/>
      </div>
      <label className="voices-check"><input type="checkbox" checked={autorizada} onChange={e => setAutorizada(e.target.checked)} disabled={gravando || salvando}/> Esta voz é minha ou eu tenho autorização da pessoa.</label>
      <div className="voices-read"><small>Leia em voz alta:</small><p>{LEITURA}</p></div>
      <div className="voices-actions">
        {!gravando
          ? <button className="primary-btn" onClick={() => void comecar()} disabled={salvando}><Mic size={14}/> Gravar</button>
          : <button className="primary-btn voices-rec" onClick={parar}><Square size={13}/> Parar ({segundos} s)</button>}
        <button className="secondary-btn" onClick={() => void enviarArquivo()} disabled={gravando || salvando}><Upload size={14}/> Enviar arquivo de áudio</button>
        {gravando && <span className={segundos >= 10 ? 'good' : 'pending'}>{segundos < 10 ? `Continue falando… (mínimo 10 s)` : 'Já pode parar quando quiser (até 20 s).'}</span>}
        {salvando && <span className="pending"><Loader2 size={12} className="spin"/> Limpando e guardando a voz…</span>}
      </div>
    </div>

    <div className="settings-card">
      <h3>Vozes salvas ({vozes.length})</h3>
      <p>Frase do teste: <input className="voices-test-text" value={textoTeste} onChange={e => setTextoTeste(e.target.value)} maxLength={300}/></p>
      {vozes.length === 0 && <div className="setting-row"><span>Nenhuma voz guardada ainda.</span></div>}
      {vozes.map(v => <div className="setting-row" key={v.nome}>
        <div><strong>{v.nome}</strong><span>{v.descricao || 'sem descrição'} · {v.segundos} s de gravação</span></div>
        <div className="voices-row-actions">
          <button className="secondary-btn" onClick={() => void ouvir(v)} title="Ouvir a gravação original"><Play size={13}/> Ouvir</button>
          <button className="secondary-btn" onClick={() => void testar(v)} disabled={!!testando} title="Gerar uma frase com a voz clonada (~1,5 min)">{testando === v.nome ? <><Loader2 size={13} className="spin"/> Gerando…</> : <><Wand2 size={13}/> Testar</>}</button>
          <button className="secondary-btn danger-hover" onClick={() => void apagar(v)} disabled={!!testando} title="Apagar esta voz"><Trash2 size={13}/></button>
        </div>
      </div>)}
    </div>

    {/* v72x: TEXTO PARA VOZ — você escreve, a voz escolhida lê (só o áudio) */}
    <div className="settings-card">
      <h3>Texto para voz</h3>
      <p>Escreva o texto e a voz escolhida lê. Sai só o áudio (.wav), já limpo. Leva cerca de 1 minuto e meio por frase neste computador; frases repetidas saem na hora.</p>
      <textarea className="voices-tts-text" value={textoFala} onChange={e => setTextoFala(e.target.value)} maxLength={5000} rows={5} placeholder="Escreva aqui o que a voz vai falar…" disabled={!!falando}/>
      <div className="voices-actions">
        <select value={vozFala} onChange={e => setVozFala(e.target.value)} disabled={!!falando}>
          <option value="">Escolha a voz…</option>
          {vozes.map(v => <option key={v.nome} value={v.nome}>{v.nome}</option>)}
        </select>
        <button className="primary-btn" onClick={() => void falar()} disabled={!!falando || !vozFala || !textoFala.trim()}><Wand2 size={14}/> Gerar áudio</button>
        <small>{textoFala.length}/5000</small>
        {falando && <span className="pending"><Loader2 size={12} className="spin"/> {falando}</span>}
      </div>
      {fala && <div className="setting-row">
        <div><strong>Pronto: {fala.arquivo.split(/[\\/]/).pop()}</strong><span>{fala.segundos} s · guardado na pasta de falas</span></div>
        <div className="voices-row-actions">
          <button className="secondary-btn" onClick={() => tocar(fala.audio)}><Play size={13}/> Ouvir</button>
          <button className="secondary-btn" onClick={() => void api.show(fala.arquivo)}><Upload size={13}/> Mostrar na pasta</button>
        </div>
      </div>}
    </div>

    {/* v71p: TROCAR A VOZ — você narra, a voz escolhida repete do mesmo jeito */}
    <div className="settings-card">
      <h3>Voz para voz (trocar a voz)</h3>
      <p>Narre do seu jeito (ritmo, pausas, emoção, sotaque) e a voz escolhida repete a mesma fala. Leva alguns minutos neste computador (no teste: 20 s de narração ≈ 3 min). Grave num lugar quieto.</p>
      <div className="voices-actions">
        <select value={vozTroca} onChange={e => setVozTroca(e.target.value)} disabled={!!trocando || gravTroca}>
          <option value="">Escolha a voz…</option>
          {vozes.map(v => <option key={v.nome} value={v.nome}>{v.nome}</option>)}
        </select>
        {!gravTroca
          ? <button className="primary-btn" onClick={() => void gravarTroca()} disabled={!!trocando || !vozTroca}><Mic size={14}/> Gravar narração</button>
          : <button className="primary-btn voices-rec" onClick={pararTroca}><Square size={13}/> Parar e converter ({segTroca} s)</button>}
        <button className="secondary-btn" onClick={() => void converter()} disabled={!!trocando || gravTroca || !vozTroca}><Upload size={14}/> Enviar narração</button>
        {trocando && <span className="pending"><Loader2 size={12} className="spin"/> {trocando}</span>}
      </div>
      {resultado && <div className="setting-row">
        <div><strong>Pronto: {resultado.arquivo.split(/[\\/]/).pop()}</strong><span>{resultado.segundos} s · guardado na pasta de vozes convertidas</span></div>
        <div className="voices-row-actions">
          <button className="secondary-btn" onClick={() => tocar(resultado.audio)}><Play size={13}/> Ouvir</button>
          <button className="secondary-btn" onClick={() => void api.show(resultado.arquivo)}><Upload size={13}/> Mostrar na pasta</button>
        </div>
      </div>}
    </div>
  </div>
}
