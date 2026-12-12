import { spawn } from 'node:child_process'
import { access, stat, readFile } from 'node:fs/promises'
import path from 'node:path'

function run(command, args, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = '', stderr = '', settled = false
    const timer = setTimeout(() => { if (!settled) { settled = true; child.kill(); reject(new Error(`${command} excedeu ${timeoutMs} ms.`)) } }, timeoutMs)
    child.stdout.on('data', chunk => { stdout += chunk.toString(); if (stdout.length > 2_000_000) child.kill() })
    child.stderr.on('data', chunk => { stderr += chunk.toString(); if (stderr.length > 2_000_000) child.kill() })
    child.on('error', error => { if (!settled) { settled = true; clearTimeout(timer); reject(error) } })
    child.on('close', code => { if (!settled) { settled = true; clearTimeout(timer); resolve({ code, stdout, stderr }) } })
  })
}

const input = process.argv[2]
if (!input) {
  console.error('Uso: node scripts/validate-video.mjs <caminho-do-video.mp4>')
  process.exit(2)
}
const video = path.resolve(input)
try {
  await access(video)
  const info = await stat(video)
  if (!info.isFile() || info.size < 1024) throw new Error('Arquivo inexistente, não regular ou pequeno demais para ser um vídeo válido.')
  const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,format_name:stream=codec_type,codec_name,width,height,r_frame_rate', '-of', 'json', video], 30000)
  if (probe.code !== 0) throw new Error(`FFprobe falhou: ${probe.stderr.trim()}`)
  let metadata
  try { metadata = JSON.parse(probe.stdout) } catch { throw new Error('FFprobe retornou metadados JSON inválidos.') }
  const streams = metadata.streams || []
  const videoStream = streams.find(stream => stream.codec_type === 'video')
  if (!videoStream) throw new Error('Nenhuma faixa de vídeo foi encontrada.')
  const duration = Number(metadata.format?.duration)
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Duração do vídeo inválida.')
  const decode = await run('ffmpeg', ['-hide_banner', '-v', 'error', '-i', video, '-map', '0:v:0', '-map', '0:a?', '-f', 'null', '-'], Math.max(180000, Math.min(900000, Math.ceil(duration * 3000))))
  if (decode.code !== 0 || decode.stderr.trim()) throw new Error(`Decodificação integral falhou (código ${decode.code}): ${decode.stderr.trim() || 'erro não especificado'}`)
  const report = {
    valid: true,
    file: video,
    bytes: info.size,
    durationSeconds: Number(duration.toFixed(3)),
    format: metadata.format?.format_name || null,
    video: { codec: videoStream.codec_name || null, width: videoStream.width || null, height: videoStream.height || null, frameRate: videoStream.r_frame_rate || null },
    audioPresent: streams.some(stream => stream.codec_type === 'audio'),
    fullDecode: 'passed',
    validatedAt: new Date().toISOString()
  }
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  console.error(`VALIDAÇÃO DE VÍDEO FALHOU: ${error.message}`)
  process.exit(1)
}
