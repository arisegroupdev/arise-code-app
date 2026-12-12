const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

function run(executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { windowsHide: true, cwd: options.cwd })
    let stdout = ''
    let stderr = ''
    const timeout = setTimeout(() => { child.kill(); reject(new Error(`${executable} excedeu o tempo limite de análise.`)) }, options.timeout || 180000)
    child.stdout.on('data', chunk => { if (stdout.length < 2_000_000) stdout += chunk.toString() })
    child.stderr.on('data', chunk => { if (stderr.length < 4_000_000) stderr += chunk.toString() })
    child.on('error', error => { clearTimeout(timeout); reject(new Error(`Não foi possível iniciar ${executable}. Verifique se FFmpeg e FFprobe estão instalados e no PATH. (${error.message})`)) })
    child.on('close', code => { clearTimeout(timeout); if (code === 0) resolve({ stdout, stderr }); else reject(new Error(`${executable} terminou com código ${code}: ${(stderr || stdout).slice(-1800)}`)) })
  })
}

function safeName(value) {
  return path.basename(value, path.extname(value)).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'referencia'
}

async function analyzeReferenceVideo({ projectRoot, relativePath }) {
  const rel = String(relativePath || '').replace(/\\/g, '/')
  if (!rel || rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(part => part === '..')) throw new Error('Informe um caminho relativo válido dentro do projeto.')
  const source = path.resolve(projectRoot, rel)
  if (source !== projectRoot && !source.startsWith(projectRoot + path.sep)) throw new Error('O vídeo precisa estar dentro da pasta do projeto.')
  const stat = await fs.stat(source)
  if (!stat.isFile()) throw new Error('O caminho informado não é um arquivo.')
  if (stat.size > 1024 * 1024 * 1024) throw new Error('O vídeo ultrapassa o limite de 1 GB desta análise.')
  const ext = path.extname(source).toLowerCase()
  if (!['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v'].includes(ext)) throw new Error('Formato não suportado. Use MP4, MOV, MKV, WEBM, AVI ou M4V.')
  const output = path.join(projectRoot, 'analysis', 'reference-video', `${safeName(source)}-${Date.now()}`)
  const frames = path.join(output, 'frames-1s')
  const cuts = path.join(output, 'scene-cuts')
  await fs.mkdir(frames, { recursive: true })
  await fs.mkdir(cuts, { recursive: true })

  const probe = await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', source], { timeout: 60000 })
  const metadata = JSON.parse(probe.stdout)
  const video = (metadata.streams || []).find(stream => stream.codec_type === 'video')
  const audio = (metadata.streams || []).find(stream => stream.codec_type === 'audio')
  if (!video) throw new Error('O arquivo não contém uma faixa de vídeo reconhecível.')
  const duration = Number(metadata.format?.duration || video.duration || 0)
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Não foi possível determinar a duração do vídeo.')
  if (duration > 3600) throw new Error('A análise automática está limitada a vídeos de até 60 minutos.')

  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source, '-vf', "fps=1,scale='min(960,iw)':-2,format=yuvj420p", '-c:v', 'mjpeg', '-threads:v', '1', '-q:v', '4', '-start_number', '0', path.join(frames, 'frame-%05d.jpg')], { timeout: 240000 })
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source, '-vf', "fps=2,select='gt(scene,0.35)',scale='min(640,iw)':-2,format=yuvj420p", '-c:v', 'mjpeg', '-threads:v', '1', '-fps_mode', 'vfr', '-frames:v', '500', '-q:v', '5', path.join(cuts, 'cut-%04d.jpg')], { timeout: 240000 })

  let loudness = 'Não há faixa de áudio.'
  let spectrogram = ''
  if (audio) {
    const audioRun = await run('ffmpeg', ['-hide_banner', '-i', source, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeout: 240000 }).catch(error => ({ stderr: `Falha na medição EBU R128: ${error.message}` }))
    const lines = (audioRun.stderr || '').split(/\r?\n/)
    const summaryStart = lines.findLastIndex(line => /Integrated loudness|Integrated:/i.test(line))
    loudness = (summaryStart >= 0 ? lines.slice(summaryStart, summaryStart + 12) : lines.slice(-24)).join('\n').trim() || 'Medição EBU R128 sem resumo reconhecível.'
    const spectrumPath = path.join(output, 'audio-spectrogram.png')
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source, '-vn', '-lavfi', 'showspectrumpic=s=1600x600:legend=1:scale=log', '-frames:v', '1', spectrumPath], { timeout: 120000 }).then(() => { spectrogram = path.relative(projectRoot, spectrumPath).split(path.sep).join('/') }).catch(() => {})
  }

  const countFiles = async folder => (await fs.readdir(folder)).filter(name => /\.jpg$/i.test(name)).length
  const frameCount = await countFiles(frames)
  const cutCount = await countFiles(cuts)
  const relativeOutput = path.relative(projectRoot, output).split(path.sep).join('/')
  const report = `# Análise de vídeo de referência\n\n- Arquivo: ${rel}\n- Duração: ${duration.toFixed(2)} s\n- Resolução: ${video.width || '?'} × ${video.height || '?'}\n- FPS informado: ${video.r_frame_rate || 'não identificado'}\n- Codec de vídeo: ${video.codec_name || 'não identificado'}\n- Áudio: ${audio ? `${audio.codec_name || 'presente'} · ${audio.sample_rate || '?'} Hz · ${audio.channels || '?'} canais` : 'não encontrado'}\n- Frames amostrados: ${frameCount} (1 por segundo)\n- Cortes/candidatos de mudança de cena: ${cutCount} (limiar FFmpeg scene 0.35; revisar manualmente)\n\n## Áudio — EBU R128\n\n\`\`\`text\n${loudness}\n\`\`\`\n\n${spectrogram ? `## Espectrograma\n\nArquivo: ${spectrogram}\n\n` : ''}## Arquivos gerados\n\n- Frames: ${relativeOutput}/frames-1s/\n- Candidatos a cortes: ${relativeOutput}/scene-cuts/\n- Metadados: ${relativeOutput}/metadata.json\n\n## Limitações\n\nA amostragem de 1 frame por segundo é uma visão geral, não uma transcrição visual completa. A detecção automática de cortes pode gerar falsos positivos ou deixar transições suaves de fora. A leitura de narrativa, enquadramento, intenção, retenção e sincronização exige revisão humana dos quadros e do áudio.\n`
  await fs.writeFile(path.join(output, 'metadata.json'), JSON.stringify({ source: rel, duration, video, audio: audio || null, frameCount, cutCount, loudness, spectrogram }, null, 2), 'utf8')
  await fs.writeFile(path.join(output, 'REPORT.md'), report, 'utf8')
  return { source: rel, output: relativeOutput, durationSeconds: Number(duration.toFixed(2)), resolution: `${video.width || '?'}x${video.height || '?'}`, fps: video.r_frame_rate || 'unknown', frameCount, sceneCutCandidates: cutCount, hasAudio: Boolean(audio), spectrogram, reportPath: `${relativeOutput}/REPORT.md`, message: 'Análise técnica concluída. Revise os quadros e candidatos a cortes antes de tirar conclusões narrativas.' }
}

module.exports = { analyzeReferenceVideo }
