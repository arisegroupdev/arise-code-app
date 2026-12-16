'use strict'

// v71a: VOZ CLONADA local (Chatterbox multilíngue, MIT). Usada pelo CURTAS, CODE e SÉRIE.
// - Vozes guardadas: <dados>/vozes/<nome>.wav (trecho limpo de 6–20 s da gravação do usuário) + <nome>.json
// - speak(): gera um .wav por frase chamando electron/voz-clonada.py no Python da pasta tools/voz-clonada
// Só clona a voz do próprio usuário ou de quem deu permissão (a Miku confirma isso ao salvar).
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

const NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/
const FFMPEG = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
// v72x: limpeza da gravação (referência do clone e narração do "trocar a voz")
const LIMPEZA_VOZ = 'highpass=f=80,lowpass=f=11500,adeclick,afftdn=nr=22:nf=-32:tn=1,anlmdn=s=0.0008,agate=threshold=0.02:range=0.03:ratio=5:attack=6:release=160,deesser=i=0.4'

function run(cmd, args, { onLine = () => {}, env, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true, shell: false, env: env || process.env, ...(cwd ? { cwd } : {}) })
    let tail = '', buf = ''
    const take = chunk => {
      const s = chunk.toString(); tail = (tail + s).slice(-6000); buf += s
      let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i).trim()); buf = buf.slice(i + 1) }
    }
    child.stdout.on('data', take); child.stderr.on('data', take)
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve(tail) : reject(new Error((tail.match(/ERRO (.*)/)?.[1]) || `Falhou (código ${code}): ${tail.slice(-800)}`)))
  })
}

const { cortarSobras } = require('./voz-sobras.cjs')

function createVoiceClone({ toolsDir, voicesDir, scriptFile }) {
  const python = path.join(toolsDir, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
  const installed = () => fs.stat(python).then(s => s.isFile()).catch(() => false)

  async function listVoices() {
    const files = await fs.readdir(voicesDir).catch(() => [])
    const out = []
    for (const f of files.filter(x => x.endsWith('.json'))) {
      try { const j = JSON.parse(await fs.readFile(path.join(voicesDir, f), 'utf8')); out.push({ nome: j.nome, descricao: j.descricao || '', segundos: j.segundos }) } catch {}
    }
    return { instalado: await installed(), vozes: out, note: out.length ? 'Use o "nome" como voz clonada.' : 'Nenhuma voz clonada salva. Peça ao usuário uma gravação de 10 a 20 s da voz (dele ou de alguém que autorizou) e salve com voice_clone_save.' }
  }

  /** Guarda uma voz: corta até 20 s, tira silêncios das pontas, limpa ruído, mono 24 kHz. */
  async function saveVoice({ nome, arquivo, descricao = '', autorizada }) {
    const id = String(nome || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
    if (!NAME.test(id)) throw new Error('Nome da voz inválido (use letras e números, ex.: "minha-voz").')
    if (autorizada !== true) throw new Error('Só posso clonar a voz do próprio usuário ou de alguém que autorizou. Confirme com o usuário e chame de novo com autorizada: true.')
    if (!(await fs.stat(arquivo).catch(() => null))?.isFile()) throw new Error(`Gravação não encontrada: ${arquivo}`)
    await fs.mkdir(voicesDir, { recursive: true })
    const dest = path.join(voicesDir, `${id}.wav`)
    // v72x: guarda SÓ a voz — tira zumbido grave, chiado agudo, estalos, ruído de fundo (aprende o ruído), "sss",
    // o que sobra entre as palavras (gate) e pausas longas; assim o clone copia a voz, não o barulho da sala
    await run(FFMPEG, ['-loglevel', 'error', '-y', '-i', arquivo, '-af', LIMPEZA_VOZ + ',silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.1:stop_periods=-1:stop_duration=0.35:stop_threshold=-42dB:stop_silence=0.2,loudnorm=I=-18:TP=-2', '-t', '20', '-ac', '1', '-ar', '24000', dest])
    const info = await run(FFMPEG, ['-hide_banner', '-i', dest, '-f', 'null', '-']).catch(e => e.message)
    const m = String(info).match(/time=(\d+):(\d+):([\d.]+)/g)?.pop()?.match(/(\d+):(\d+):([\d.]+)/)
    const segundos = m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0
    if (segundos && segundos < 5) { await fs.rm(dest, { force: true }); throw new Error(`A gravação tem só ${segundos.toFixed(1)} s de fala. Peça de 10 a 20 s.`) }
    await fs.writeFile(path.join(voicesDir, `${id}.json`), JSON.stringify({ nome: id, descricao: String(descricao).slice(0, 200), segundos: Math.round(segundos * 10) / 10, autorizada: true, criada: new Date().toISOString() }, null, 2), 'utf8')
    return { nome: id, segundos: Math.round(segundos * 10) / 10, note: `Voz "${id}" guardada. Use-a como voz clonada.` }
  }

  /**
   * Fala cada linha com a voz clonada. linhas = [{ n, texto }]. Devolve os arquivos (um por linha), na ordem.
   * Lento no processador: ~vários segundos por frase. progress(i, total).
   */
  async function speak({ voz, linhas, pasta, idioma = 'pt', emocao = 0.5, progress = () => {} }) {
    if (!(await installed())) throw new Error('A voz clonada ainda não está instalada neste computador.')
    const id = String(voz || '').toLowerCase()
    const ref = path.join(voicesDir, `${id}.wav`)
    if (!NAME.test(id) || !(await fs.stat(ref).catch(() => null))) throw new Error(`Voz clonada "${voz}" não existe. Veja voice_clone_list.`)
    await fs.mkdir(pasta, { recursive: true })
    const emo = Math.max(0.25, Math.min(1.2, Number(emocao) || 0.5))
    // v71t: memória de falas — mesma voz + mesma frase + mesma emoção = reaproveita (não fala de novo nem carrega o modelo)
    const cacheDir = path.join(pasta, 'memoria'); await fs.mkdir(cacheDir, { recursive: true })
    const st = await fs.stat(ref)
    const chave = l => require('node:crypto').createHash('sha1').update([id, st.size, Math.round(st.mtimeMs), idioma, emo, String(l.texto).trim()].join('|')).digest('hex').slice(0, 20)
    const dest = l => path.join(pasta, `${String(l.n).padStart(2, '0')}.wav`)
    const falta = []
    for (const l of linhas) {
      const c = path.join(cacheDir, chave(l) + '.wav')
      if (await fs.stat(c).catch(() => null)) await fs.copyFile(c, dest(l))
      else { await fs.rm(dest(l), { force: true }); falta.push(l) }
    }
    const prontas = linhas.length - falta.length
    progress(prontas, linhas.length)
    if (falta.length) {
      const pedido = path.join(pasta, 'pedido.json')
      await fs.writeFile(pedido, JSON.stringify({ referencia: ref, idioma, saida: pasta, emocao: emo, linhas: falta.map(l => ({ n: l.n, texto: String(l.texto) })) }), 'utf8')
      const env = { ...process.env, HF_HOME: path.join(toolsDir, 'modelos'), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
      await run(python, ['-I', scriptFile, pedido], { env, onLine: line => { const m = line.match(/^PROGRESSO (\d+)\/(\d+)/); if (m) progress(prontas + +m[1], linhas.length) } })
      for (const l of falta) await fs.copyFile(dest(l), path.join(cacheDir, chave(l) + '.wav')).catch(() => {})
    }
    return linhas.map(dest)
  }

  // trabalhos longos (a voz clonada é lenta no processador): a Miku acompanha com voice_clone_status
  const jobs = new Map()
  function startJob(label, total, fn) {
    const id = `voz-${Date.now().toString(36)}`
    const job = { id, label, done: 0, total, status: 'rodando', result: null, error: null, started: Date.now() }
    jobs.set(id, job)
    job.promise = fn((d, t) => { job.done = d; job.total = t }).then(r => { job.status = 'pronto'; job.result = r }, e => { job.status = 'erro'; job.error = e.message })
    return id
  }
  async function jobStatus({ jobId, waitSeconds = 120 }) {
    const job = jobs.get(String(jobId))
    if (!job) throw new Error('Trabalho de voz não encontrado (o app foi reiniciado?). Gere de novo.')
    if (job.status === 'rodando') await Promise.race([job.promise, new Promise(r => setTimeout(r, Math.min(240, Math.max(5, Number(waitSeconds) || 120)) * 1000))])
    const { promise, ...pub } = job
    return { ...pub, segundos: Math.round((Date.now() - job.started) / 1000) }
  }

  /** CODE/SÉRIE: fala cada tomada de episodes/<ep>/shots.json com a voz clonada e grava public/<ep>/voice.wav + timing.json. */
  // v71q: vozes = { narrator: 'joao', lia: 'suze', ... } → cada tomada fala com a voz do seu "speaker" (sem speaker = narrador)
  function episodeVoice({ engineDir, episode, voz, vozes = null, emocao }) {
    return startJob(`voz clonada ${episode}`, 0, async progress => {
      const shots = JSON.parse(await fs.readFile(path.join(engineDir, 'episodes', episode, 'shots.json'), 'utf8'))
      if (!Array.isArray(shots) || !shots.length) throw new Error('shots.json sem tomadas.')
      const linhas = shots.map((sh, i) => ({ n: i + 1, texto: String(sh.say ?? sh.text ?? '').replace(/_/g, ' ').trim() || '...' }))
      const pub = path.join(engineDir, 'public', episode)
      const pasta = path.join(pub, 'voz-clonada')
      const mapa = {}; for (const [k, v] of Object.entries(vozes && typeof vozes === 'object' ? vozes : {})) if (v) mapa[String(k).toLowerCase()] = String(v).toLowerCase()
      const padrao = String(voz || mapa.narrator || mapa.narrador || Object.values(mapa)[0] || '').toLowerCase()
      const quem = sh => { const sp = String(sh.speaker || 'narrator').toLowerCase(); return { sp: sp === 'narrador' ? 'narrator' : sp, v: mapa[sp] || (sp === 'narrator' ? mapa.narrador : '') || padrao } }
      const falta = [...new Set(shots.map(sh => quem(sh)).filter(x => !x.v).map(x => x.sp))]
      if (!padrao && falta.length) throw new Error(`Falta a voz de: ${falta.join(', ')}. Passe vozes { personagem: voz }.`)
      const grupos = new Map(); shots.forEach((sh, i) => { const v = quem(sh).v; if (!grupos.has(v)) grupos.set(v, []); grupos.get(v).push(linhas[i]) })
      const files = new Array(shots.length); let feitas = 0
      for (const [v, ls] of grupos) {
        const fs2 = await speak({ voz: v, linhas: ls, pasta: path.join(pasta, v), emocao, progress: d => progress(feitas + d, shots.length) })
        ls.forEach((l, j) => { files[l.n - 1] = fs2[j] }); feitas += ls.length
      }
      const varias = grupos.size > 1
      // junta com pausa curta, polimento leve (graves limpos, sem chiado de "s", brilho) e volume uniforme
      const GAP = 0.12, SR = 24000, timing = []
      let t = 0
      for (const [i, f] of files.entries()) {
        const info = await run(FFMPEG, ['-hide_banner', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB:stop_silence=0.15' + (varias ? ',loudnorm=I=-18:TP=-2' : '') + ',atempo=1.1', '-ac', '1', '-ar', String(SR), '-y', f.replace(/\.wav$/, '.cut.wav')])
        void info
        const d = await duration(f.replace(/\.wav$/, '.cut.wav'))
        const text = String(shots[i].text ?? linhas[i].texto)
        const ws = text.split(/\s+/).filter(Boolean), tot = ws.reduce((a, w) => a + w.length + 2, 0) || 1
        let c = t
        const words = ws.map(w => { const dd = d * (w.length + 2) / tot; const o = { w, start: +c.toFixed(3), end: +(c + dd).toFixed(3) }; c += dd; return o })
        timing.push({ id: shots[i].id, start: +t.toFixed(3), end: +(t + d).toFixed(3), speaker: quem(shots[i]).sp, voice: `clonada:${quem(shots[i]).v}`, words })
        t += d + GAP
      }
      const cuts = files.map(f => f.replace(/\.wav$/, '.cut.wav'))
      const filt = cuts.map((_, i) => `[${i}:a]apad=pad_dur=${GAP}[a${i}]`).join(';') + ';' + cuts.map((_, i) => `[a${i}]`).join('') + `concat=n=${cuts.length}:v=0:a=1,highpass=f=70,afftdn=nr=18:nf=-38:tn=1,agate=threshold=0.015:range=0.02:ratio=6:attack=8:release=180,deesser=i=0.3,equalizer=f=3200:t=q:w=1.2:g=1.5,acompressor=threshold=0.15:ratio=2.5:attack=5:release=120,atrim=0:${t.toFixed(3)}[out]`
      await run(FFMPEG, ['-loglevel', 'error', '-y', ...cuts.flatMap(f => ['-i', f]), '-filter_complex', filt, '-map', '[out]', '-ac', '1', '-ar', String(SR), path.join(pub, 'voice.wav')])
      await fs.rm(path.join(pub, 'mix.wav'), { force: true })
      await fs.writeFile(path.join(engineDir, 'episodes', episode, 'timing.json'), JSON.stringify({ voice: `clonada:${padrao}`, speed: 1, voiceMode: varias ? 'mixed' : 'narration', voices: Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, `clonada:${v}`])), total: +t.toFixed(3), precisao: 'estimada', shots: timing }, null, 1))
      // v71z: legenda exata sozinha — Whisper local (no PC, grátis) marca o tempo de cada palavra; se falhar, fica a estimativa
      let legenda = 'estimada'
      const alinhador = path.join(engineDir, 'scripts', 'align-local.mjs')
      if (await fs.access(alinhador).then(() => true, () => false)) {
        progress(shots.length, shots.length)
        legenda = await run(process.env.npm_node_execpath || 'node', [alinhador, episode, 'whisper'], { cwd: engineDir }).then(() => 'exata (Whisper)', () => 'estimada')
      }
      // v74d: corta os ruídos que a voz clonada inventa depois das frases (precisa dos tempos exatos)
      let total = t
      if (legenda === 'exata (Whisper)') {
        const r = await cortarSobras(path.join(pub, 'voice.wav'), path.join(engineDir, 'episodes', episode, 'timing.json')).catch(() => null)
        if (r?.total) total = r.total
      }
      return { voz: padrao, vozes: mapa, total: +total.toFixed(1), tomadas: timing.length, legenda, note: 'voice.wav e timing.json prontos (legenda ' + legenda + '). Para legenda exata, rode align_video_voice com method "whisper". Siga para o som e o render.' }
    })
  }
  async function duration(f) {
    const out = await run(FFMPEG, ['-hide_banner', '-i', f, '-f', 'null', '-']).catch(e => e.message)
    const m = String(out).match(/time=(\d+):(\d+):([\d.]+)/g)?.pop()?.match(/(\d+):(\d+):([\d.]+)/)
    return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0
  }

  // v71b: aba VOZES — ouvir, testar e apagar (apagar só com o OK do usuário na tela)
  const voiceFile = (voz, ext = 'wav') => { const id = String(voz || '').toLowerCase(); if (!NAME.test(id)) throw new Error('Nome de voz inválido.'); return path.join(voicesDir, `${id}.${ext}`) }
  async function voiceAudio(voz) { return `data:audio/wav;base64,${(await fs.readFile(voiceFile(voz))).toString('base64')}` }
  async function deleteVoice(voz) {
    for (const f of [voiceFile(voz), voiceFile(voz, 'json'), voiceFile(voz, 'teste.wav')]) await fs.rm(f, { force: true })
    return { apagada: String(voz).toLowerCase() }
  }
  async function testVoice({ voz, texto }) {
    const pasta = path.join(voicesDir, '_teste')
    await fs.rm(pasta, { recursive: true, force: true })
    const [f] = await speak({ voz, linhas: [{ n: 1, texto: String(texto || 'Olá! Esta é a minha voz clonada no ARISE CODE.').slice(0, 300) }], pasta })
    await fs.copyFile(f, voiceFile(voz, 'teste.wav'))
    await fs.rm(pasta, { recursive: true, force: true })
    return { audio: `data:audio/wav;base64,${(await fs.readFile(voiceFile(voz, 'teste.wav'))).toString('base64')}` }
  }

  /**
   * v71p: TROCAR A VOZ — o usuário narra e a voz guardada repete do mesmo jeito (ritmo, pausas, entonação, sotaque).
   * Salva em <vozes>/convertidas/<voz>-<data>.wav. Lento no processador (medido: 20 s de áudio ≈ 3 min).
   */
  async function convertVoice({ voz, arquivo, progress = () => {} }) {
    if (!(await installed())) throw new Error('A voz clonada ainda não está instalada neste computador.')
    const ref = voiceFile(voz)
    if (!(await fs.stat(ref).catch(() => null))) throw new Error(`Voz "${voz}" não existe.`)
    if (!(await fs.stat(arquivo).catch(() => null))?.isFile()) throw new Error('Gravação não encontrada.')
    const pasta = path.join(voicesDir, 'convertidas'); await fs.mkdir(pasta, { recursive: true })
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
    const fonte = path.join(pasta, `_fonte-${stamp}.wav`), bruto = path.join(pasta, `_bruto-${stamp}.wav`)
    const dest = path.join(pasta, `${String(voz).toLowerCase()}-${stamp}.wav`)
    // gravação limpa (graves, ruído) e no máximo 5 min
    await run(FFMPEG, ['-loglevel', 'error', '-y', '-i', arquivo, '-af', LIMPEZA_VOZ, '-t', '300', '-ac', '1', '-ar', '24000', fonte])
    const seg = await duration(fonte)
    if (seg < 0.5) { await fs.rm(fonte, { force: true }); throw new Error('A gravação está vazia.') }
    const pedido = path.join(pasta, `_pedido-${stamp}.json`)
    await fs.writeFile(pedido, JSON.stringify({ referencia: ref, converter: fonte, saida_arquivo: bruto }), 'utf8')
    const env = { ...process.env, HF_HOME: path.join(toolsDir, 'modelos'), HF_HUB_OFFLINE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
    try {
      await run(python, ['-I', scriptFile, pedido], { env, onLine: line => { const m = line.match(/^PROGRESSO (\d+)\/(\d+)/); if (m) progress(+m[1], +m[2]) } })
      // polimento leve e volume uniforme (igual às outras vozes)
      await run(FFMPEG, ['-loglevel', 'error', '-y', '-i', bruto, '-af', 'highpass=f=70,deesser=i=0.3,loudnorm=I=-16:TP=-1.5', '-ac', '1', '-ar', '24000', dest])
    } finally { for (const f of [fonte, bruto, pedido]) await fs.rm(f, { force: true }) }
    return { arquivo: dest, segundos: Math.round(seg * 10) / 10, audio: `data:audio/wav;base64,${(await fs.readFile(dest)).toString('base64')}` }
  }

  /**
   * v72x: TEXTO PARA VOZ — o usuário escreve e a voz guardada lê (só o áudio, sem vídeo).
   * Divide em frases (≤ 250 letras), fala cada uma (memória de falas = frase repetida sai na hora), junta com pausa curta,
   * limpa e nivela. Salva em <vozes>/falas/<voz>-<data>.wav.
   */
  async function textToSpeech({ voz, texto, emocao = 0.5, progress = () => {} }) {
    const limpo = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 5000)
    if (!limpo) throw new Error('Escreva o texto que a voz vai ler.')
    const frases = []
    for (const f of limpo.match(/[^.!?…]+[.!?…]*["”')]*\s*/g) || [limpo]) {
      let s = f.trim(); if (!s) continue
      while (s.length > 250) { const corte = Math.max(s.lastIndexOf(',', 250), s.lastIndexOf(' ', 250), 120); frases.push(s.slice(0, corte + 1).trim()); s = s.slice(corte + 1).trim() }
      if (s) frases.push(s)
    }
    const id = String(voz || '').toLowerCase()
    const pasta = path.join(voicesDir, 'falas'); const trabalho = path.join(pasta, '_trabalho', id)
    const files = await speak({ voz: id, linhas: frases.map((t, i) => ({ n: i + 1, texto: t })), pasta: trabalho, emocao, progress })
    const cuts = []
    for (const f of files) {
      const c = f.replace(/\.wav$/, '.cut.wav')
      await run(FFMPEG, ['-loglevel', 'error', '-y', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB:stop_silence=0.15', '-ac', '1', '-ar', '24000', c])
      cuts.push(c)
    }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
    const dest = path.join(pasta, `${id}-${stamp}.wav`)
    const filt = cuts.map((_, i) => `[${i}:a]apad=pad_dur=0.25[a${i}]`).join(';') + ';' + cuts.map((_, i) => `[a${i}]`).join('') + `concat=n=${cuts.length}:v=0:a=1,highpass=f=70,afftdn=nr=18:nf=-38:tn=1,agate=threshold=0.015:range=0.02:ratio=6:attack=8:release=180,deesser=i=0.3,loudnorm=I=-16:TP=-1.5[out]`
    try { await run(FFMPEG, ['-loglevel', 'error', '-y', ...cuts.flatMap(f => ['-i', f]), '-filter_complex', filt, '-map', '[out]', '-ac', '1', '-ar', '24000', dest]) }
    finally { for (const c of cuts) await fs.rm(c, { force: true }) }
    return { arquivo: dest, segundos: Math.round(await duration(dest) * 10) / 10, frases: frases.length, audio: `data:audio/wav;base64,${(await fs.readFile(dest)).toString('base64')}` }
  }

  return { installed, listVoices, saveVoice, speak, startJob, jobStatus, episodeVoice, voiceAudio, deleteVoice, testVoice, convertVoice, textToSpeech }
}

const VOICE_CLONE_TOOLS = [
  { type: 'function', name: 'voice_clone_list', description: 'Lista as vozes clonadas salvas neste computador (voz clonada local, grátis). Use ao perguntar ao usuário qual voz usar.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  { type: 'function', name: 'voice_clone_save', description: 'Guarda uma voz para clonar a partir de uma gravação de 10 a 20 s anexada ao chat (caminho no projeto). SÓ a voz do próprio usuário ou de alguém que autorizou: pergunte antes e passe autorizada: true. Nunca vozes de famosos ou de outros canais.', parameters: { type: 'object', properties: { nome: { type: 'string', description: 'ex.: "minha-voz"' }, arquivo: { type: 'string', description: 'Caminho da gravação dentro do projeto.' }, descricao: { type: 'string' }, autorizada: { type: 'boolean' } }, required: ['nome', 'arquivo', 'autorizada'], additionalProperties: false } },
  { type: 'function', name: 'voice_clone_status', description: 'Acompanha um trabalho de voz clonada (episódio do CODE/SÉRIE). Espera até waitSeconds (máx. 240) e devolve o andamento ou o resultado.', parameters: { type: 'object', properties: { jobId: { type: 'string' }, waitSeconds: { type: 'integer' } }, required: ['jobId'], additionalProperties: false } }
]
const VOICE_CLONE_CODE_TOOL = { type: 'function', name: 'generate_cloned_video_voice', description: 'CODE/SÉRIE/2D: narra o episódio (episodes/<ep>/shots.json) com vozes clonadas locais em português (uma voz por personagem: use vozes) e grava voice.wav + timing.json, já com polimento. Lento no processador (falas já feitas com a mesma voz, texto e emoção são reaproveitadas na hora: refazer só muda as frases novas): devolve jobId; acompanhe com voice_clone_status. Use no lugar de generate_video_voice quando o usuário escolher voz clonada.', parameters: { type: 'object', properties: { episode: { type: 'string' }, voz: { type: 'string', description: 'Voz padrão (narrador) — nome de voice_clone_list.' }, vozes: { type: 'object', description: 'Uma voz por quem fala: { "narrator": "joao", "lia": "suze", "caio": "joao" } (chaves = speaker do shots.json; sem speaker = narrator).', additionalProperties: { type: 'string' } }, emocao: { type: 'number', description: '0.25 calma … 1.2 intensa (padrão 0.5).' } }, required: ['episode'], additionalProperties: false } }

module.exports = { createVoiceClone, VOICE_CLONE_TOOLS, VOICE_CLONE_CODE_TOOL }
