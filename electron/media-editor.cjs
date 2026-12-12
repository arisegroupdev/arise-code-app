'use strict'

const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'])
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v'])
const MAX_INPUT_BYTES = 1024 * 1024 * 1024
const MAX_DURATION_SECONDS = 4 * 60 * 60

function run(executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd: options.cwd, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    const timeout = setTimeout(() => { child.kill(); reject(new Error(`${executable} excedeu o limite de processamento.`)) }, options.timeoutMs || 30 * 60 * 1000)
    child.stdout.on('data', chunk => { if (stdout.length < 2_000_000) stdout += chunk.toString() })
    child.stderr.on('data', chunk => { if (stderr.length < 2_000_000) stderr += chunk.toString() })
    child.once('error', error => { clearTimeout(timeout); reject(new Error(`Não foi possível iniciar ${executable}. Verifique se FFmpeg/FFprobe estão instalados e no PATH. ${error.message}`)) })
    child.once('close', code => {
      clearTimeout(timeout)
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(`${executable} terminou com código ${code}: ${(stderr || stdout).slice(-1600)}`))
    })
  })
}

function safeBaseName(value) {
  return path.basename(value, path.extname(value)).normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'midia'
}

function createMediaEditor({ safeProjectPath, assertNoSymlinkPath, runProcess = run }) {
  async function probe(target) {
    const result = await runProcess('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', target], { timeoutMs: 60000 })
    let parsed
    try { parsed = JSON.parse(result.stdout) } catch { throw new Error('FFprobe retornou metadados inválidos.') }
    const duration = Number(parsed.format?.duration || (parsed.streams || []).find(item => item.duration)?.duration || 0)
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Não foi possível determinar a duração da mídia.')
    return { metadata: parsed, duration }
  }

  async function trim({ projectId, relativePath, startSeconds, endSeconds }) {
    const relative = String(relativePath || '').replace(/\\/g, '/')
    if (!relative) throw new Error('Informe o caminho relativo da mídia dentro do projeto.')
    const { base, target } = safeProjectPath(projectId, relative)
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target)
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_INPUT_BYTES) throw new Error('O arquivo está vazio ou ultrapassa o limite de 1 GB.')
    const ext = path.extname(target).toLowerCase()
    const isAudio = AUDIO_EXTENSIONS.has(ext)
    const isVideo = VIDEO_EXTENSIONS.has(ext)
    if (!isAudio && !isVideo) throw new Error('Formato não suportado para corte de áudio/vídeo.')

    const start = Number(startSeconds)
    const end = Number(endSeconds)
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error('Informe início e fim válidos; o fim precisa ser maior que o início.')
    if (end - start < 0.1) throw new Error('O trecho precisa ter pelo menos 0,1 segundo.')

    const source = await probe(target)
    if (source.duration > MAX_DURATION_SECONDS) throw new Error('A mídia ultrapassa o limite de 4 horas.')
    if (end > source.duration + 0.05) throw new Error(`O fim solicitado (${end}s) ultrapassa a duração da mídia (${source.duration.toFixed(2)}s).`)
    const hasAudio = (source.metadata.streams || []).some(stream => stream.codec_type === 'audio')
    const hasVideo = (source.metadata.streams || []).some(stream => stream.codec_type === 'video')
    if (isAudio && !hasAudio) throw new Error('O arquivo não contém uma faixa de áudio reconhecível.')
    if (isVideo && !hasVideo) throw new Error('O arquivo não contém uma faixa de vídeo reconhecível.')

    const outputDirectory = path.join(base, 'media', 'edited')
    await assertNoSymlinkPath(base, outputDirectory, false)
    await fs.mkdir(outputDirectory, { recursive: true })
    await assertNoSymlinkPath(base, outputDirectory)
    const outputExt = isAudio ? '.m4a' : '.mp4'
    const outputName = `${safeBaseName(target)}-cortado-${Date.now()}${outputExt}`
    const output = path.join(outputDirectory, outputName)
    const duration = end - start
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', start.toFixed(3), '-i', target, '-t', duration.toFixed(3)]
    if (isAudio) args.push('-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output)
    else {
      args.push('-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output)
    }
    try {
      await runProcess('ffmpeg', args, { cwd: base, timeoutMs: 30 * 60 * 1000 })
      const outputStat = await fs.stat(output)
      if (!outputStat.isFile() || outputStat.size <= 0) throw new Error('O FFmpeg terminou, mas o arquivo de saída não foi confirmado.')
      const resultProbe = await probe(output)
      if (Math.abs(resultProbe.duration - duration) > Math.max(1.5, duration * 0.08)) throw new Error(`A duração exportada (${resultProbe.duration.toFixed(2)}s) divergiu do trecho solicitado (${duration.toFixed(2)}s).`)
      return {
        success: true,
        source: relative,
        output: path.relative(base, output).split(path.sep).join('/'),
        mediaType: isAudio ? 'audio' : 'video',
        startSeconds: start,
        endSeconds: end,
        durationSeconds: Number(resultProbe.duration.toFixed(3)),
        bytes: outputStat.size,
        originalPreserved: true,
        verified: true,
        note: 'Corte concluído em processo oculto do Windows; o arquivo original foi preservado.'
      }
    } catch (error) {
      await fs.rm(output, { force: true }).catch(() => {})
      throw error
    }
  }

  async function extractFrame({ projectId, relativePath, timestampSeconds, format = 'png' }) {
    const relative = String(relativePath || '').replace(/\\/g, '/')
    if (!relative) throw new Error('Informe o caminho relativo do vídeo dentro do projeto.')
    const { base, target } = safeProjectPath(projectId, relative)
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target)
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_INPUT_BYTES) throw new Error('O vídeo está vazio ou ultrapassa o limite de 1 GB.')
    if (!VIDEO_EXTENSIONS.has(path.extname(target).toLowerCase())) throw new Error('Extração de frame aceita somente arquivos de vídeo suportados.')

    const timestamp = Number(timestampSeconds)
    if (!Number.isFinite(timestamp) || timestamp < 0) throw new Error('Informe um instante válido em segundos, maior ou igual a zero.')
    const source = await probe(target)
    if (source.duration > MAX_DURATION_SECONDS) throw new Error('O vídeo ultrapassa o limite de 4 horas.')
    if (timestamp >= source.duration) throw new Error(`O instante solicitado (${timestamp}s) precisa ser menor que a duração do vídeo (${source.duration.toFixed(2)}s).`)
    const hasVideo = (source.metadata.streams || []).some(stream => stream.codec_type === 'video')
    if (!hasVideo) throw new Error('O arquivo não contém uma faixa de vídeo reconhecível.')

    const imageFormat = String(format || 'png').toLowerCase()
    if (!['png', 'jpg'].includes(imageFormat)) throw new Error('Formato de imagem inválido. Escolha PNG ou JPG.')
    const outputDirectory = path.join(base, 'media', 'frames')
    await assertNoSymlinkPath(base, outputDirectory, false)
    await fs.mkdir(outputDirectory, { recursive: true })
    await assertNoSymlinkPath(base, outputDirectory)
    const stamp = timestamp.toFixed(3).replace('.', 's').replace(/0+$/, '')
    const outputName = `${safeBaseName(target)}-frame-${stamp}-${Date.now()}.${imageFormat}`
    const output = path.join(outputDirectory, outputName)
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', target, '-ss', timestamp.toFixed(3), '-map', '0:v:0', '-frames:v', '1', '-an', '-sn', '-dn']
    if (imageFormat === 'jpg') args.push('-q:v', '2')
    args.push(output)
    try {
      await runProcess('ffmpeg', args, { cwd: base, timeoutMs: 5 * 60 * 1000 })
      const outputStat = await fs.stat(output)
      if (!outputStat.isFile() || outputStat.size < 8) throw new Error('O FFmpeg terminou, mas a imagem extraída não foi confirmada.')
      const header = await fs.open(output, 'r')
      const signature = Buffer.alloc(8)
      try { await header.read(signature, 0, 8, 0) } finally { await header.close() }
      const validPng = imageFormat === 'png' && signature.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      const validJpg = imageFormat === 'jpg' && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
      if (!validPng && !validJpg) throw new Error('O arquivo gerado não possui uma assinatura PNG/JPG válida.')
      return {
        success: true,
        source: relative,
        output: path.relative(base, output).split(path.sep).join('/'),
        mediaType: 'image',
        timestampSeconds: timestamp,
        format: imageFormat,
        bytes: outputStat.size,
        originalPreserved: true,
        verified: true,
        note: 'Frame extraído como imagem em processo oculto; o vídeo original permaneceu intacto.'
      }
    } catch (error) {
      await fs.rm(output, { force: true }).catch(() => {})
      throw error
    }
  }

  async function createContactSheet({ projectId, paths, columns = 3 }) {
    if (!Array.isArray(paths) || paths.length < 1 || paths.length > 30) throw new Error('Informe de 1 a 30 imagens para compor a folha de contato.')
    const cols = Math.max(1, Math.min(6, Math.floor(Number(columns) || 3)))
    const entries = []
    for (const value of paths) {
      const relative = String(value || '').replace(/\\/g, '/')
      if (!relative) throw new Error('A lista contém um caminho de imagem vazio.')
      const { base, target } = safeProjectPath(projectId, relative)
      await assertNoSymlinkPath(base, target)
      const stat = await fs.stat(target)
      if (!stat.isFile() || stat.size <= 0 || stat.size > 40 * 1024 * 1024) throw new Error(`Imagem inválida ou acima de 40 MB: ${relative}`)
      if (!['.png', '.jpg', '.jpeg', '.webp'].includes(path.extname(target).toLowerCase())) throw new Error(`Formato não suportado na folha de contato: ${relative}`)
      entries.push({ base, target, relative })
    }
    const base = entries[0].base
    if (entries.some(item => item.base !== base)) throw new Error('Todas as imagens precisam pertencer ao mesmo projeto.')
    const outputDirectory = path.join(base, 'media', 'contact-sheets')
    await assertNoSymlinkPath(base, outputDirectory, false)
    await fs.mkdir(outputDirectory, { recursive: true })
    await assertNoSymlinkPath(base, outputDirectory)
    const outputName = `folha-frames-${Date.now()}.png`
    const output = path.join(outputDirectory, outputName)
    const rows = Math.ceil(entries.length / cols)
    const args = ['-hide_banner', '-loglevel', 'error', '-y']
    for (const entry of entries) args.push('-i', entry.target)
    const fontPath = path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', 'arial.ttf')
    const ffmpegFontPath = fontPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'")
    const filters = []
    for (let i = 0; i < entries.length; i++) {
      const label = path.basename(entries[i].target).replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28)
      filters.push(`[${i}:v]scale=320:220:force_original_aspect_ratio=decrease,pad=320:220:(ow-iw)/2:(oh-ih)/2:color=0x20232a,drawtext=fontfile='${ffmpegFontPath}':text='${label}':x=8:y=8:fontsize=14:fontcolor=white:box=1:boxcolor=black@0.65,setsar=1[v${i}]`)
    }
    const layout = entries.map((_, i) => `${(i % cols) * 320}_${Math.floor(i / cols) * 220}`).join('|')
    const inputs = entries.map((_, i) => `[v${i}]`).join('')
    filters.push(`${inputs}xstack=inputs=${entries.length}:layout=${layout}:fill=0x111318[out]`)
    args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1', '-update', '1', output)
    try {
      await runProcess('ffmpeg', args, { cwd: base, timeoutMs: 5 * 60 * 1000 })
      const stat = await fs.stat(output)
      if (!stat.isFile() || stat.size < 8) throw new Error('A folha de contato não foi criada corretamente.')
      const handle = await fs.open(output, 'r'); const signature = Buffer.alloc(8)
      try { await handle.read(signature, 0, 8, 0) } finally { await handle.close() }
      if (!signature.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('A saída não possui assinatura PNG válida.')
      return { success: true, output: path.relative(base, output).split(path.sep).join('/'), mediaType: 'image', format: 'png', imageCount: entries.length, columns: cols, rows, sources: entries.map(item => item.relative), bytes: stat.size, originalsPreserved: true, verified: true, displayInstruction: `Mostre a imagem no chat usando ![Folha de contato com ${entries.length} frames](${path.relative(base, output).split(path.sep).join('/')}). Não responda somente com o caminho.` }
    } catch (error) { await fs.rm(output, { force: true }).catch(() => {}); throw error }
  }

  return { trim, extractFrame, createContactSheet }
}

module.exports = { createMediaEditor }
