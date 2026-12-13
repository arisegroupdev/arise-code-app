'use strict'

// v71r: FERRAMENTAS → Edição em massa.
// O usuário coloca vídeos do computador → escolhe a pose (PNG) da personagem que fica por cima →
// a Miku (Luna) escreve título, descrição e hashtags novos → render em lote (ffmpeg) com música neutra →
// envio pela ferramenta "Publicar nas redes" (Make). Nada é baixado da internet: só arquivos do computador.
// Pasta: <dados>/edicao-massa/{lote.json, config.json, poses/, musicas/, miniaturas/, prontos/}
const fs = require('node:fs/promises')
const path = require('node:path')
const { execFile } = require('node:child_process')

const VIDEO_EXT = ['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi']
const POSE_EXT = ['.png', '.webp', '.jpg', '.jpeg'] // v71u: imagens comuns também (o editor tira o fundo)
const PNG_EXT = ['.png', '.webp']
const MUSIC_EXT = ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac']
const W = 1080, H = 1920

const run = (cmd, args, timeout = 30 * 60 * 1000) => new Promise((resolve, reject) => {
  execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 20 * 1024 * 1024 }, (err, stdout, stderr) => err ? reject(new Error(String(stderr || err.message).split('\n').filter(Boolean).slice(-4).join(' ').slice(0, 600))) : resolve(String(stdout)))
})
const safeName = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'video'

const DEFAULT_CONFIG = { layout: 'topo', lado: 'centro', tamanho: 40, musica: '', volumeMusica: 15, manterAudio: true, idioma: 'português do Brasil', hashtagsFixas: '' }

function createBatchEditor({ dataDir, openAIFetch, readOpenAIKey, model = 'gpt-6-luna', ffmpeg = 'ffmpeg', ffprobe = 'ffprobe' }) {
  const root = () => path.join(dataDir(), 'edicao-massa')
  const dir = n => path.join(root(), n)
  const loteFile = () => path.join(root(), 'lote.json')
  const cfgFile = () => path.join(root(), 'config.json')
  const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')) } catch { return d } }
  const writeJson = async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f + '.tmp', JSON.stringify(v, null, 1)); await fs.rename(f + '.tmp', f) }
  const readLote = async () => { const l = await readJson(loteFile(), []); return Array.isArray(l) ? l : [] }
  const readConfig = async () => ({ ...DEFAULT_CONFIG, ...(await readJson(cfgFile(), {})) })
  // fila: um trabalho de cada vez no lote (render e textos não se atropelam)
  let fila = Promise.resolve()
  const naFila = fn => { const p = fila.then(fn, fn); fila = p.catch(() => {}); return p }

  async function listFiles(sub, exts) {
    const files = await fs.readdir(dir(sub)).catch(() => [])
    return files.filter(f => exts.includes(path.extname(f).toLowerCase())).sort()
  }
  async function dataUrl(file, mime) { try { return `data:${mime};base64,${(await fs.readFile(file)).toString('base64')}` } catch { return '' } }

  /** v73k: prévia do cartão com a arte do editor, tirada de um quadro do PRÓPRIO vídeo. */
  async function previaArte(it) {
    const previa = path.join(dir('artes'), `${it.id}-previa.jpg`)
    await run(ffmpeg, ['-loglevel', 'error', '-y', '-ss', String(Math.min(1, (it.segundos || 0) / 3)), '-i', it.arquivo, '-i', it.arte.baixo, '-i', it.arte.cima,
      '-filter_complex', `${filtroArte(it.design)};[v]scale=360:-2[p]`, '-map', '[p]', '-frames:v', '1', '-q:v', '4', previa], 60000)
    it.arte.previa = previa
  }

  async function state() {
    const lote = await readLote()
    let novas = 0 // arte aplicada sem prévia: monta agora
    for (const it of lote) if (it.design && it.arte?.cima && !it.arte.previa) await previaArte(it).then(() => novas++).catch(() => {})
    if (novas) await writeJson(loteFile(), lote)
    const items = await Promise.all(lote.map(async it => ({ ...it, miniatura: it.thumb ? await dataUrl(it.thumb, 'image/jpeg') : '', previa: it.arte?.previa ? await dataUrl(it.arte.previa, 'image/jpeg') : '' })))
    const poses = await Promise.all((await listFiles('poses', POSE_EXT)).map(async f => ({ nome: f, imagem: await dataUrl(path.join(dir('poses'), f), f.endsWith('.webp') ? 'image/webp' : /\.jpe?g$/i.test(f) ? 'image/jpeg' : 'image/png') })))
    return { items, poses, musicas: await listFiles('musicas', MUSIC_EXT), config: await readConfig(), pasta: root() }
  }

  async function probe(file) {
    const out = await run(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file], 60000)
    const j = JSON.parse(out)
    return { segundos: Math.round(Number(j.format?.duration || 0) * 10) / 10, temAudio: (j.streams || []).some(s => s.codec_type === 'audio'), temVideo: (j.streams || []).some(s => s.codec_type === 'video') }
  }

  /** Coloca vídeos do computador no lote (o arquivo original não é copiado nem mexido). */
  async function addVideos(files) {
    const lote = await readLote(); const novos = []; const erros = []
    await fs.mkdir(dir('miniaturas'), { recursive: true })
    for (const f of files.slice(0, 100)) {
      if (!VIDEO_EXT.includes(path.extname(f).toLowerCase())) { erros.push(`${path.basename(f)}: não é vídeo`); continue }
      if (lote.some(x => x.arquivo === f)) continue
      try {
        const info = await probe(f)
        if (!info.temVideo || info.segundos < 1) throw new Error('sem imagem')
        const id = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
        const thumb = path.join(dir('miniaturas'), `${id}.jpg`)
        await run(ffmpeg, ['-loglevel', 'error', '-y', '-ss', String(Math.min(1, info.segundos / 3)), '-i', f, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', thumb], 60000).catch(() => {})
        const nome = path.basename(f, path.extname(f))
        const it = { id, arquivo: f, nome, ...info, thumb, tituloOriginal: nome.replace(/[_-]+/g, ' ').trim(), descricaoOriginal: '', titulo: '', descricao: '', hashtags: '', pose: 'auto', status: 'novo', saida: '', erro: '', criado: new Date().toISOString() }
        lote.push(it); novos.push(id)
      } catch (e) { erros.push(`${path.basename(f)}: ${e.message}`) }
    }
    await writeJson(loteFile(), lote)
    return { adicionados: novos.length, erros }
  }

  const EDITAVEL = ['tituloOriginal', 'descricaoOriginal', 'titulo', 'descricao', 'hashtags', 'pose']
  async function update(id, patch = {}) {
    const lote = await readLote(); const it = lote.find(x => x.id === id)
    if (!it) throw new Error('Vídeo não está no lote.')
    for (const k of EDITAVEL) if (k in patch) it[k] = String(patch[k] ?? '').slice(0, k.startsWith('descricao') ? 3000 : 300)
    if ('pose' in patch && it.status === 'pronto') it.status = 'textos' // mudou a pose: precisa renderizar de novo
    await writeJson(loteFile(), lote); return it
  }
  /** Tira do lote (o vídeo original no computador NÃO é apagado; a miniatura sai). */
  async function remove(id) {
    const lote = await readLote(); const it = lote.find(x => x.id === id)
    if (it?.thumb) await fs.rm(it.thumb, { force: true })
    for (const p of Object.values(it?.arte || {})) await fs.rm(String(p), { force: true })
    await writeJson(loteFile(), lote.filter(x => x.id !== id)); return true
  }
  async function saveConfig(input = {}) {
    const c = await readConfig()
    const n = { ...c, layout: input.layout === 'canto' ? 'canto' : 'topo', lado: ['esquerda', 'direita', 'centro'].includes(input.lado) ? input.lado : c.lado, tamanho: Math.max(20, Math.min(60, Number(input.tamanho) || c.tamanho)), musica: String(input.musica ?? c.musica), volumeMusica: Math.max(0, Math.min(60, Number(input.volumeMusica ?? c.volumeMusica))), manterAudio: input.manterAudio !== false, idioma: String(input.idioma || c.idioma).slice(0, 40), hashtagsFixas: String(input.hashtagsFixas ?? c.hashtagsFixas).slice(0, 200) }
    await writeJson(cfgFile(), n); return n
  }

  async function addAssets(sub, exts, files) {
    await fs.mkdir(dir(sub), { recursive: true }); let n = 0
    for (const f of files.slice(0, 100)) {
      if (!exts.includes(path.extname(f).toLowerCase())) continue
      const dest = path.join(dir(sub), `${safeName(path.basename(f, path.extname(f)))}${path.extname(f).toLowerCase()}`)
      await fs.copyFile(f, dest); n++
    }
    return { adicionados: n }
  }
  const assetPath = (sub, nome) => { const p = path.join(dir(sub), path.basename(String(nome || ''))); if (!p.startsWith(dir(sub) + path.sep)) throw new Error('Nome inválido.'); return p }
  const removeAsset = async (sub, nome) => { await fs.rm(assetPath(sub, nome), { force: true }); return true }

  /** A Miku escreve título, descrição e hashtags NOVOS (mesmo sentido e impacto) para vários vídeos numa chamada só. */
  async function writeTexts(ids) {
    return naFila(async () => {
      const key = await readOpenAIKey(); if (!key) throw new Error('Falta a chave da OpenAI (Configurações → Chaves de API).')
      const lote = await readLote(); const cfg = await readConfig()
      const alvo = lote.filter(x => !ids?.length || ids.includes(x.id))
      if (!alvo.length) throw new Error('Nenhum vídeo no lote.')
      let feitos = 0
      for (let i = 0; i < alvo.length; i += 15) {
        const parte = alvo.slice(i, i + 15)
        const rules = [
          `Você escreve textos de postagem para TikTok/Shorts em ${cfg.idioma}.`,
          'Para cada vídeo recebe o título e a descrição atuais. Escreva textos NOVOS com o MESMO sentido e o mesmo impacto (curiosidade, gancho), com outras palavras — não copie frases.',
          'titulo: até 90 caracteres, forte nos primeiros 3 segundos de leitura. descricao: 1 a 3 linhas, termina com uma pergunta ou chamada para comentar. hashtags: 5 a 8, separadas por espaço, começando com #, misturando gerais e do assunto.',
          'Responda SÓ com JSON: {"videos":[{"id":"...","titulo":"...","descricao":"...","hashtags":"#a #b"}]}'
        ].join('\n')
        const input = JSON.stringify(parte.map(x => ({ id: x.id, titulo: x.tituloOriginal || x.nome, descricao: x.descricaoOriginal || '', duracao_s: x.segundos })))
        const res = await openAIFetch('https://api.openai.com/v1/responses', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, reasoning: { effort: 'low' }, store: false, max_output_tokens: 4000, instructions: rules, input, text: { format: { type: 'json_object' } } }),
          signal: AbortSignal.timeout(180000)
        }, { label: 'Edição em massa' })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.error?.message || `A OpenAI respondeu com erro ${res.status}.`)
        const text = String(data.output_text || (data.output || []).flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('')).trim()
        let j; try { j = JSON.parse(text.replace(/^```(json)?|```$/g, '')) } catch { throw new Error('A Miku devolveu os textos num formato errado. Tente de novo.') }
        const atual = await readLote()
        for (const v of j.videos || []) {
          const it = atual.find(x => x.id === v.id); if (!it) continue
          const fixas = cfg.hashtagsFixas.trim()
          it.titulo = String(v.titulo || '').slice(0, 150); it.descricao = String(v.descricao || '').slice(0, 2000)
          it.hashtags = [String(v.hashtags || ''), fixas].filter(Boolean).join(' ').slice(0, 300)
          if (it.status === 'novo' || it.status === 'erro') it.status = 'textos'
          feitos++
        }
        await writeJson(loteFile(), atual)
      }
      return { feitos }
    })
  }

  /** Monta o filtro do ffmpeg: personagem por cima + vídeo + fundo desfocado. */
  function filtro(cfg, temPose) {
    const ph = Math.round(H * cfg.tamanho / 100)
    if (cfg.layout === 'canto') {
      const x = cfg.lado === 'esquerda' ? '30' : cfg.lado === 'centro' ? '(W-w)/2' : 'W-w-30'
      return { ph, v: `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:2,eq=brightness=-0.12[bg];[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[base]` + (temPose ? `;[1:v]scale=-1:${ph}[p];[base][p]overlay=${x}:H-h-40:format=auto[v]` : ';[base]null[v]') }
    }
    // topo: a personagem fica em cima, "olhando" o vídeo, que fica embaixo
    const vh = Math.round(H * (1 - cfg.tamanho / 100) + 60)
    const x = cfg.lado === 'esquerda' ? '20' : cfg.lado === 'direita' ? 'W-w-20' : '(W-w)/2'
    return { ph, v: `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:2,eq=brightness=-0.15[bg];[0:v]scale=${W}:${vh}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:H-h[base]` + (temPose ? `;[1:v]scale=-1:${ph}[p];[base][p]overlay=${x}:max(0\\,H-${vh}-h+70):format=auto[v]` : ';[base]null[v]') }
  }

  /** Renderiza os vídeos escolhidos, um de cada vez. progress({ id, feito, total, nome }). */
  async function render(ids, progress = () => {}) {
    return naFila(async () => {
      const cfg = await readConfig(); const poses = await listFiles('poses', POSE_EXT)
      const lote = await readLote(); const alvo = lote.filter(x => !ids?.length || ids.includes(x.id))
      if (!alvo.length) throw new Error('Nenhum vídeo no lote.')
      await fs.mkdir(dir('prontos'), { recursive: true })
      const musica = cfg.musica ? assetPath('musicas', cfg.musica) : ''
      if (musica && !(await fs.stat(musica).catch(() => null))) throw new Error(`Música "${cfg.musica}" não encontrada.`)
      let ok = 0, falhas = 0
      for (const [i, it0] of alvo.entries()) {
        progress({ id: it0.id, feito: i, total: alvo.length, nome: it0.nome })
        const pngs = poses.filter(p => PNG_EXT.includes(path.extname(p).toLowerCase()))
        const poseNome = it0.pose === 'nenhuma' ? '' : it0.pose && it0.pose !== 'auto' ? it0.pose : (pngs.length ? pngs[lote.indexOf(it0) % pngs.length] : '')
        const pose = poseNome ? assetPath('poses', poseNome) : ''
        const temPose = !!pose && !!(await fs.stat(pose).catch(() => null))
        const saida = path.join(dir('prontos'), `${safeName(it0.titulo || it0.nome)}-${it0.id}.mp4`)
        // v71u: vídeo com arte do editor = fundo + arte de baixo + vídeo (posição/tamanho do editor) + arte de cima
        const arte = it0.design && it0.arte?.cima && (await fs.stat(it0.arte.cima).catch(() => null)) ? it0.arte : null
        const au = arte && it0.design.audio ? it0.design.audio : null
        const musicaIt = au ? (au.musica === 'lote' ? musica : au.musica ? assetPath('musicas', au.musica) : '') : musica
        const volIt = au && au.musica !== 'lote' ? Number(au.volume ?? cfg.volumeMusica) : cfg.volumeMusica
        const manter = au ? au.manterAudio !== false : cfg.manterAudio
        const f = arte ? { v: filtroArte(it0.design) } : filtro(cfg, temPose)
        const args = ['-loglevel', 'error', '-y', '-i', it0.arquivo]
        if (arte) args.push('-i', arte.baixo, '-i', arte.cima)
        else if (temPose) args.push('-i', pose)
        if (musicaIt) args.push('-stream_loop', '-1', '-i', musicaIt)
        const mi = arte ? 3 : temPose ? 2 : 1
        let audio = ''
        const vol = (volIt / 100).toFixed(2)
        const musica_ = musicaIt
        if (musica_ && manter && it0.temAudio) audio = `;[0:a]volume=1[a0];[${mi}:a]volume=${vol}[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`
        else if (musica_) audio = `;[${mi}:a]volume=${vol}[a]`
        else if (manter && it0.temAudio) audio = ';[0:a]anull[a]'
        args.push('-filter_complex', f.v + audio, '-map', '[v]')
        if (audio) args.push('-map', '[a]', '-c:a', 'aac', '-b:a', '160k')
        args.push('-t', String(it0.segundos), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', saida)
        const atual = await readLote(); const it = atual.find(x => x.id === it0.id)
        try {
          await run(ffmpeg, args)
          if (it) { it.saida = saida; it.status = 'pronto'; it.erro = ''; it.poseUsada = arte ? 'arte do editor' : poseNome }
          ok++
        } catch (e) { if (it) { it.status = 'erro'; it.erro = e.message } falhas++ }
        await writeJson(loteFile(), atual)
      }
      progress({ id: '', feito: alvo.length, total: alvo.length, nome: '' })
      return { prontos: ok, falhas, pasta: dir('prontos') }
    })
  }

  /** v71u: filtro com a arte do editor. design.video = { x, y (centro, 0–1), w (largura, 0–1), flip }; design.fundo = 'desfocado' | '#rrggbb'. */
  function filtroArte(d) {
    const v = d.video || { x: 0.5, y: 0.5, w: 1 }
    const vw = Math.max(16, Math.round(W * Math.max(0.05, Math.min(3, Number(v.w) || 1)) / 2) * 2)
    const cx = Math.round(W * (Number(v.x) || 0.5)), cy = Math.round(H * (Number(v.y) || 0.5))
    const cor = /^#[0-9a-f]{6}$/i.test(String(d.fundo || '')) ? d.fundo.slice(1) : ''
    const bg = cor ? `color=c=0x${cor}:s=${W}x${H}:r=30[bg]` : `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=20:2,eq=brightness=-0.15[bg]`
    return `${bg};[bg][1:v]overlay=0:0:shortest=0[b1];[0:v]scale=${vw}:-2${v.flip ? ',hflip' : ''}[fg];[b1][fg]overlay=${cx}-w/2:${cy}-h/2:eof_action=pass[b2];[b2][2:v]overlay=0:0:format=auto[v]`
  }
  const pngData = s => { const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(String(s || '')); if (!m) throw new Error('Imagem da arte inválida.'); return Buffer.from(m[2], 'base64') }
  /** Salva a arte de um vídeo: design (JSON do editor) + baixo.png/cima.png (1080×1920 transparentes) + prévia pequena. */
  async function saveDesign(id, design, imagens = {}) {
    const lote = await readLote(); const it = lote.find(x => x.id === id)
    if (!it) throw new Error('Vídeo não está no lote.')
    await fs.mkdir(dir('artes'), { recursive: true })
    const arte = { baixo: path.join(dir('artes'), `${id}-baixo.png`), cima: path.join(dir('artes'), `${id}-cima.png`), previa: path.join(dir('artes'), `${id}-previa.jpg`) }
    await fs.writeFile(arte.baixo, pngData(imagens.baixo)); await fs.writeFile(arte.cima, pngData(imagens.cima))
    if (imagens.previa) await fs.writeFile(arte.previa, pngData(imagens.previa))
    it.design = design; it.arte = arte
    if (it.status === 'pronto') it.status = it.titulo ? 'textos' : 'novo' // mudou a arte: renderizar de novo
    await writeJson(loteFile(), lote); return { ok: true }
  }
  /** "Usar em todos": copia a arte de um vídeo para outros (o vídeo de cada um continua o dele). */
  async function applyDesign(fromId, ids) {
    const lote = await readLote(); const src = lote.find(x => x.id === fromId)
    if (!src?.design || !src.arte) throw new Error('Salve a arte deste vídeo primeiro.')
    let n = 0
    for (const it of lote) {
      if (it.id === fromId || (ids?.length && !ids.includes(it.id))) continue
      const arte = { baixo: path.join(dir('artes'), `${it.id}-baixo.png`), cima: path.join(dir('artes'), `${it.id}-cima.png`), previa: path.join(dir('artes'), `${it.id}-previa.jpg`) }
      await fs.copyFile(src.arte.baixo, arte.baixo); await fs.copyFile(src.arte.cima, arte.cima); await fs.rm(arte.previa, { force: true }) // a prévia nova é montada em state()
      it.design = JSON.parse(JSON.stringify(src.design)); it.arte = { baixo: arte.baixo, cima: arte.cima }
      if (it.status === 'pronto') it.status = it.titulo ? 'textos' : 'novo'
      n++
    }
    await writeJson(loteFile(), lote); return { aplicados: n }
  }
  /** Guarda uma imagem feita no editor (ex.: depois de tirar o fundo) junto das poses. Devolve o nome do arquivo. */
  async function addImageData(nome, data) {
    await fs.mkdir(dir('poses'), { recursive: true })
    let base = safeName(String(nome || 'imagem').replace(/\.[a-z0-9]+$/i, '')), dest = path.join(dir('poses'), base + '.png'), i = 2
    while (await fs.stat(dest).catch(() => null)) dest = path.join(dir('poses'), `${base}-${i++}.png`)
    await fs.writeFile(dest, pngData(data)); return path.basename(dest)
  }

  /** v71v: tira vários do lote e apaga o vídeo EDITADO (prontos/) e a arte; o vídeo original do computador nunca é mexido. */
  async function removeMany(ids) {
    const lote = await readLote(); const fora = lote.filter(x => ids.includes(x.id))
    for (const it of fora) {
      for (const p of [it.thumb, it.saida, ...Object.values(it.arte || {})]) if (p && String(p).startsWith(root())) await fs.rm(String(p), { force: true })
    }
    await writeJson(loteFile(), lote.filter(x => !ids.includes(x.id))); return { removidos: fora.length }
  }
  /** Vídeos editados (prontos) desses ids, para baixar. */
  async function prontos(ids) {
    const lote = await readLote(); const out = []
    for (const it of lote.filter(x => !ids?.length || ids.includes(x.id))) if (it.saida && (await fs.stat(it.saida).catch(() => null))) out.push({ arquivo: it.saida, nome: `${safeName(it.titulo || it.nome)}.mp4` })
    return out
  }

  async function markSent(id, resultado) {
    const lote = await readLote(); const it = lote.find(x => x.id === id); if (!it) return null
    it.status = 'enviado'; it.enviadoEm = new Date().toISOString(); it.resultado = resultado || {}
    await writeJson(loteFile(), lote); return it
  }

  return {
    state, addVideos, update, remove, removeMany, prontos, saveConfig, writeTexts, render, markSent, filtro, filtroArte, saveDesign, applyDesign, addImageData,
    addPoses: files => addAssets('poses', POSE_EXT, files), removePose: n => removeAsset('poses', n),
    addMusicas: files => addAssets('musicas', MUSIC_EXT, files), removeMusica: n => removeAsset('musicas', n),
    VIDEO_EXT, POSE_EXT, MUSIC_EXT
  }
}

module.exports = { createBatchEditor }
