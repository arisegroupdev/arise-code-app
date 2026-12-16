// v74d: a voz clonada às vezes inventa ruídos depois do fim da frase ("sons de efeito" que ninguém pediu).
// Com os tempos exatos das palavras (Whisper), cada tomada do voice.wav é cortada pouco depois da última palavra
// (e pouco antes da primeira); a legenda anda junto. Só vale para WAV PCM 16 bits mono.
const fs = require('node:fs/promises')

const ANTES = 0.15, DEPOIS = 0.18, PAUSA = 0.12, FADE = 0.03

async function cortarSobras(wavFile, timingFile) {
  const t = JSON.parse(await fs.readFile(timingFile, 'utf8'))
  const b = await fs.readFile(wavFile)
  let p = 12
  while (p + 8 <= b.length && b.toString('ascii', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4)
  if (p + 8 > b.length || b.readUInt16LE(22) !== 1 || b.readUInt16LE(34) !== 16) return { cortado: 0 }
  const sr = b.readUInt32LE(24), pcm = b.subarray(p + 8), total = Math.floor(pcm.length / 2)
  const partes = [], pausa = Buffer.alloc(Math.round(PAUSA * sr) * 2)
  let agora = 0
  for (const shot of t.shots) {
    const w = shot.words || []
    const de = w.length ? Math.max(shot.start, w[0].start - ANTES) : shot.start
    const ate = w.length ? Math.min(shot.end, w[w.length - 1].end + DEPOIS) : shot.end
    const i0 = Math.max(0, Math.round(de * sr)), i1 = Math.min(total, Math.round(ate * sr))
    const seg = Buffer.from(pcm.subarray(i0 * 2, Math.max(i0, i1) * 2)), n = seg.length / 2, f = Math.min(Math.round(FADE * sr), n >> 1)
    for (let k = 0; k < f; k++) for (const i of [k, n - 1 - k]) seg.writeInt16LE(Math.round(seg.readInt16LE(i * 2) * (k / f)), i * 2)
    const dur = n / sr, anda = agora - i0 / sr
    for (const x of w) { x.start = +Math.max(agora, x.start + anda).toFixed(3); x.end = +Math.min(agora + dur, x.end + anda).toFixed(3) }
    shot.start = +agora.toFixed(3); shot.end = +(agora + dur).toFixed(3)
    partes.push(seg, pausa); agora += dur + PAUSA
  }
  const dados = Buffer.concat(partes), antes = total / sr
  const cab = Buffer.from(b.subarray(0, p + 8))
  cab.writeUInt32LE(cab.length - 8 + dados.length, 4); cab.writeUInt32LE(dados.length, p + 4)
  await fs.writeFile(wavFile, Buffer.concat([cab, dados]))
  if (typeof t.total === 'number') t.total = +agora.toFixed(3)
  await fs.writeFile(timingFile, JSON.stringify(t, null, 2))
  return { cortado: +(antes - agora).toFixed(2), total: +agora.toFixed(2) }
}

module.exports = { cortarSobras }
