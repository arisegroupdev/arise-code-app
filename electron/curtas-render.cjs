'use strict'
// v7 Parte 3: voz (sintética por linha ou gravação do usuário), efeitos/trilha e render ffmpeg com zoom lento + legenda palavra a palavra.
// v72y: vídeo final sem marcas nos metadados (encoder, assinatura x264, nomes das trilhas)
const SEM_MARCA = ['-bsf:v', 'filter_units=remove_types=6', '-map_metadata', '-1', '-metadata:s', 'handler_name=', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact']
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

const run = (cmd, args) => new Promise((resolve, reject) => { const ch = spawn(cmd, args, { windowsHide: true }); let err = ''; ch.stderr.on('data', c => { err += c }); ch.once('error', reject); ch.once('close', c => c === 0 ? resolve(err) : reject(new Error(`${cmd} falhou: ${err.slice(-500)}`))) })
const ff = (args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])
async function duration(file) { const err = await run('ffmpeg', ['-hide_banner', '-i', file, '-f', 'null', '-']).catch(e => String(e.message)); const m = /time=(\d+):(\d+):([\d.]+)/g; let last = null, x; while ((x = m.exec(err))) last = x; if (last) return +last[1] * 3600 + +last[2] * 60 + +last[3]; const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(err); return d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0 }
// v70e: volume medido "com portão" (ignora os silêncios) e pico, em escala linear (1 = 0 dB)
async function levels(inArgs) {
  const err = await run('ffmpeg', ['-hide_banner', '-nostats', ...inArgs, '-af', 'aformat=channel_layouts=mono,silenceremove=stop_periods=-1:stop_duration=0.15:stop_threshold=-45dB,astats', '-f', 'null', '-']).catch(e => String(e.message))
  const last = (rx) => { const all = [...err.matchAll(rx)]; const x = all.length ? parseFloat(all.at(-1)[1]) : NaN; return Number.isFinite(x) ? 10 ** (x / 20) : 0.001 }
  return { rms: last(/RMS level dB:\s*(-?[\d.]+)/g), peak: last(/Peak level dB:\s*(-?[\d.]+)/g) }
}
// v70e: volume percebido (LUFS) do arquivo inteiro
async function loudness(file) { const err = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-']).catch(e => String(e.message)); const m = [...err.matchAll(/\bI:\s*(-?[\d.]+)\s*LUFS/g)].at(-1); return m ? +m[1] : null }
// v70e: limpeza da voz. Gravação: corta ronco grave, tira chiado/ruído de fundo, suaviza o "sss", nivela e dá presença. Sintética: só um polimento leve.
// (medido: distância voz × ruído de 27 dB → 65 dB; 60 s de gravação levam ~18 s)
const VOZ_LIMPA = 'highpass=f=80,anlmdn=s=7:p=0.002:r=0.006,afftdn=nr=20:nf=-50:tn=1,deesser=i=0.4,acompressor=threshold=0.1:ratio=3:attack=5:release=120:makeup=2,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3200:t=q:w=1.2:g=2.5,agate=threshold=0.02:ratio=4:range=0.1:attack=5:release=150'
const VOZ_TTS = 'highpass=f=70,deesser=i=0.3,equalizer=f=3200:t=q:w=1.2:g=1.5'
// v70e: proporções da mistura (iguais ao Cartoon Audio Short): trilha e efeitos a 50% da voz; pico do efeito no máx. 70% do pico da voz; efeito 2 quadros antes da palavra
const BED_RATIO = 0.5, SFX_RATIO = 0.5, PEAK_CAP = 0.7, ANTES = 2 / 30, ALVO_LUFS = -14
// v70h: MOVIMENTOS DE CÂMERA (com aceleração suave de cinema: começa e termina devagar)
const CAMERAS = ['aproxima', 'afasta', 'esquerda', 'direita', 'sobe', 'desce', 'parada', 'impacto']
const TRANSICOES = ['corte', 'fade', 'flash']
const camOf = (c) => { const s = normW(c || ''); if (!s) return ''; if (CAMERAS.includes(s)) return s; if (/^(zoomin|push|aproxim|entra)/.test(s)) return 'aproxima'; if (/^(zoomout|pull|afast|sai)/.test(s)) return 'afasta'; if (/^(esq|left|panesq)/.test(s)) return 'esquerda'; if (/^(dir|right)/.test(s)) return 'direita'; if (/^(sob|cima|up|tiltup)/.test(s)) return 'sobe'; if (/^(desc|baixo|down)/.test(s)) return 'desce'; if (/^(par|fix|static|estat)/.test(s)) return 'parada'; if (/^(imp|punch|soco)/.test(s)) return 'impacto'; return '' }
const trOf = (t) => { const s = normW(t || ''); return TRANSICOES.includes(s) ? s : /^(seco|cut)/.test(s) ? 'corte' : /^(escur|preto|black|dissol)/.test(s) ? 'fade' : /^(clar|branc|white)/.test(s) ? 'flash' : '' }
function moveFor(cam, frames) {
  const E = `(0.5-0.5*cos(PI*on/${frames}))`, C = { x: `'iw/2-(iw/zoom/2)'`, y: `'ih/2-(ih/zoom/2)'` }
  switch (cam) {
    case 'afasta': return { z: `'1.12-0.12*${E}'`, ...C }
    case 'esquerda': return { z: `'1.12'`, x: `'(iw-iw/zoom)*(1-${E})'`, y: C.y }
    case 'direita': return { z: `'1.12'`, x: `'(iw-iw/zoom)*${E}'`, y: C.y }
    case 'sobe': return { z: `'1.12'`, x: C.x, y: `'(ih-ih/zoom)*(1-${E})'` }
    case 'desce': return { z: `'1.12'`, x: C.x, y: `'(ih-ih/zoom)*${E}'` }
    case 'parada': return { z: `'1.02+0.02*${E}'`, ...C }
    case 'impacto': return { z: `'1+0.16*min(1,on/6)+0.03*${E}'`, ...C } // soco rápido de zoom e segura
    default: return { z: `'1+0.12*${E}'`, ...C } // aproxima
  }
}
const weight = (w) => Math.max(1, String(w).replace(/[^\p{L}\p{N}]/gu, '').length) + 1.5
function wordsIn(text, start, end) { const ws = String(text).trim().split(/\s+/).filter(Boolean); const W = ws.map(weight), tot = W.reduce((a, b) => a + b, 0) || 1; let t = start; const span = Math.max(0.2, end - start); return ws.map((w, i) => { const d = (W[i] / tot) * span; const r = { w, start: t, end: t + d * 0.94 }; t += d; return r }) }

// v70h: TEMPO REAL DAS PALAVRAS — casa as palavras do roteiro com as ouvidas na transcrição (alinhamento por programação dinâmica).
// O texto da legenda é sempre o do roteiro; só o tempo vem da transcrição. Palavras sem par recebem o tempo interpolado.
const normW = (w) => String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
function simW(a, b) { if (!a || !b) return 0; if (a === b) return 1; if (a.length > 2 && b.length > 2 && (a.startsWith(b) || b.startsWith(a))) return 0.7; let same = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) same++; return same / Math.max(a.length, b.length) >= 0.6 ? 0.5 : 0 }
function alignWords(script, heard) {
  const n = script.length, m = heard.length, S = script.map(normW), H = heard.map(h => normW(h.word))
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), P = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
  for (let i = 1; i <= n; i++) { D[i][0] = i; P[i][0] = 1 } for (let j = 1; j <= m; j++) { D[0][j] = j; P[0][j] = 2 }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = simW(S[i - 1], H[j - 1]), diag = D[i - 1][j - 1] + (s > 0 ? 1 - s : 1.4), up = D[i - 1][j] + 1, left = D[i][j - 1] + 1
    if (diag <= up && diag <= left) { D[i][j] = diag; P[i][j] = s > 0 ? 3 : 0 } else if (up <= left) { D[i][j] = up; P[i][j] = 1 } else { D[i][j] = left; P[i][j] = 2 }
  }
  const out = new Array(n).fill(null); let i = n, j = m, hits = 0
  while (i > 0 && j > 0) { const p = P[i][j]; if (p === 3) { out[i - 1] = heard[j - 1]; hits++; i--; j-- } else if (p === 0) { i--; j-- } else if (p === 1) i--; else j-- }
  return { out, ratio: n ? hits / n : 0 }
}
// v70h: devolve as linhas com as palavras no tempo real (ou null se a transcrição falhar/não bater — aí fica a estimativa)
async function wordTimes({ openAIFetch, readOpenAIKey }, voiceFile, lines) {
  try {
    if (!openAIFetch || !readOpenAIKey) return null
    const key = await readOpenAIKey(); if (!key) return null
    // v70m: volume normalizado só para a transcrição (gravação baixa confunde o reconhecimento)
    const small = voiceFile.replace(/\.wav$/i, '-16k.wav'); await ff(['-i', voiceFile, '-af', 'loudnorm=I=-16:TP=-1.5', '-ac', '1', '-ar', '16000', small])
    const form = new FormData()
    form.append('file', new Blob([await fs.readFile(small)], { type: 'audio/wav' }), 'voz.wav')
    form.append('model', 'whisper-1'); form.append('language', 'pt'); form.append('response_format', 'verbose_json'); form.append('timestamp_granularities[]', 'word')
    // v70m: SEM "prompt" — no teste real a transcrição copiava palavras do roteiro em lugares errados
    const res = await openAIFetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(180000) }, { label: 'Tempo das palavras' })
    await fs.rm(small, { force: true })
    if (!res.ok) return null
    const heard = ((await res.json().catch(() => ({}))).words || []).filter(w => Number.isFinite(w.start) && Number.isFinite(w.end))
    if (!heard.length) return null
    if (process.env.ARISE_DEBUG_WORDS) await fs.writeFile(process.env.ARISE_DEBUG_WORDS, JSON.stringify(heard)).catch(() => {})
    const flat = lines.flatMap((l, li) => String(l.frase).trim().split(/\s+/).filter(Boolean).map(w => ({ w, li })))
    const { out, ratio } = alignWords(flat.map(x => x.w), heard)
    if (ratio < 0.5) return null
    // interpola as palavras sem par entre os vizinhos que têm tempo
    const T = out.map(h => h ? { start: h.start, end: h.end } : null)
    for (let k = 0; k < T.length; k++) if (!T[k]) {
      const a = k - 1; let b = k; while (b < T.length && !T[b]) b++ // buraco = palavras k..b-1
      const g = b - k, t0 = a >= 0 ? T[a].end : (b < T.length ? Math.max(0, T[b].start - 0.35 * g) : 0), t1 = b < T.length ? T[b].start : t0 + 0.35 * g
      const d = Math.max(0.08, (t1 - t0) / g)
      for (let p = 0; p < g; p++) T[k + p] = { start: t0 + d * p, end: t0 + d * (p + 1) }
      k = b - 1
    }
    for (let k = 0; k < T.length; k++) { if (k && T[k].start < T[k - 1].start) T[k].start = T[k - 1].start + 0.01; if (T[k].end <= T[k].start) T[k].end = T[k].start + 0.12 }
    return { ratio, lines: lines.map((_, li) => flat.map((x, k) => ({ ...x, ...T[k] })).filter(x => x.li === li).map(x => ({ w: x.w, start: +x.start.toFixed(3), end: +x.end.toFixed(3) }))) }
  } catch { return null }
}

// silêncios → corta a gravação do usuário nas pausas (uma fala por linha)
async function alignByPauses(file, lines) {
  const err = await run('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.25', '-f', 'null', '-']).catch(e => String(e.message))
  const sil = []; let cur = null
  for (const ln of err.split(/\r?\n/)) { const a = /silence_start:\s*([\d.]+)/.exec(ln); if (a) cur = { start: +a[1] }; const b = /silence_end:\s*([\d.]+)/.exec(ln); if (b && cur) { cur.end = +b[1]; sil.push(cur); cur = null } }
  const total = await duration(file)
  const speechStart = sil[0] && sil[0].start < 0.05 ? sil[0].end : 0
  const speechEnd = sil.length && sil.at(-1).end >= total - 0.05 ? sil.at(-1).start : total
  const W = lines.map(l => l.split(/\s+/).reduce((a, w) => a + weight(w), 0)), totW = W.reduce((a, b) => a + b, 0)
  const gaps = sil.filter(g => g.start > speechStart + 0.2 && g.end < speechEnd - 0.2).map(g => ({ ...g, mid: (g.start + g.end) / 2, used: false }))
  const out = []; let acc = 0, prev = speechStart, start = speechStart
  for (let k = 0; k < lines.length; k++) {
    let end = speechEnd, next = speechEnd
    if (k < lines.length - 1) {
      acc += W[k]; const expected = speechStart + (acc / totW) * (speechEnd - speechStart)
      let best = null, bd = Infinity; for (const g of gaps) { if (g.used || g.mid <= prev + 0.2) continue; const d = Math.abs(g.mid - expected); if (d < bd) { bd = d; best = g } }
      if (best && bd < Math.max(1.5, (W[k] / totW) * (speechEnd - speechStart) * 0.6)) { best.used = true; end = best.start; next = best.end; prev = best.mid } else { end = next = expected; prev = expected }
    }
    out.push({ start, end }); start = next
  }
  return { total, spans: out }
}

// efeitos gerados no PC (sem baixar nada): sino, impacto, metal, passos, trilha grave
const SFX = {
  sino: 'aevalsrc=0.5*(sin(2*PI*660*t)+0.5*sin(2*PI*1320*t)+0.3*sin(2*PI*1980*t))*exp(-2.2*t):d=2.2',
  impacto: 'aevalsrc=0.9*sin(2*PI*(60-30*t)*t)*exp(-5*t):d=1.2',
  metal: 'anoisesrc=d=0.6:c=pink:a=0.6,bandpass=f=2400:w=900,volume=1.6,afade=t=out:st=0.05:d=0.5',
  correntes: 'anoisesrc=d=1.2:c=white:a=0.35,bandpass=f=3200:w=1500,tremolo=f=14:d=0.9,afade=t=out:st=0.6:d=0.6',
  passos: 'anoisesrc=d=1.6:c=brown:a=0.8,lowpass=f=400,tremolo=f=2.2:d=1,afade=t=out:st=1.2:d=0.4',
  porta: 'anoisesrc=d=0.9:c=brown:a=0.9,lowpass=f=700,afade=t=out:st=0.2:d=0.7',
  vento: 'anoisesrc=d=3:c=pink:a=0.25,lowpass=f=600,afade=t=in:d=0.8,afade=t=out:st=2:d=1'
}
const SFX_RX = [
  [/\bsino|bell/i, 'sino'], [/\bcorrente|chain/i, 'correntes'], [/\bestal|bateu|batida|impact|explod|tremeu|trem[ie]|caiu|queda/i, 'impacto'],
  [/\bmetal|bandeja|trilho|grade|ferro|tray|rail/i, 'metal'], [/\bcorr(eu|endo|er)|fugi|passo|andou|caminh|ran\b|run/i, 'passos'], [/\bporta|abriu|fechou|door/i, 'porta'], [/\bvento|noite|frio|wind/i, 'vento']
]

function createCurtasRender({ dirFor, openAIFetch, readOpenAIKey, readJson, writeJson, voiceClone = null }) {
  // VOZ SINTÉTICA: uma chamada por linha → tempo exato de cada imagem
  async function voiceSynthetic(projectId, plan, { voz = 'nova', instrucoes = '', clone = '' } = {}, progress = () => {}) {
    const dir = await dirFor(projectId); const vdir = path.join(dir, 'voz'); await fs.mkdir(vdir, { recursive: true })
    let parts = []
    // v71a: voz clonada local (Chatterbox) — mesmas etapas depois: junta, polimento, tempo real das palavras
    if (clone) { if (!voiceClone) throw new Error('Voz clonada indisponível.'); await fs.rm(vdir, { recursive: true, force: true }); parts = await voiceClone.speak({ voz: clone, linhas: plan.linhas.map(l => ({ n: l.n, texto: l.frase })), pasta: vdir, progress }) }
    const key = clone ? '' : await readOpenAIKey(); if (!clone && !key) throw new Error('A chave da OpenAI não está configurada.')
    for (const [i, l] of (clone ? [] : plan.linhas).entries()) {
      const res = await openAIFetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: process.env.ARISE_TTS_MODEL || 'gpt-4o-mini-tts', voice: voz, input: l.frase, response_format: 'wav', instructions: instrucoes || 'Narradora brasileira, português do Brasil, tom de suspense, ritmo envolvente, sem pausas longas.' }), signal: AbortSignal.timeout(120000) }, { label: 'Voz do curta' })
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || `A voz respondeu ${res.status}.`) }
      const f = path.join(vdir, `${String(l.n).padStart(2, '0')}.wav`); await fs.writeFile(f, Buffer.from(await res.arrayBuffer())); parts.push(f); progress(i + 1, plan.linhas.length)
    }
    const GAP = 0.18, timing = []; let t = 0.25
    const list = []
    for (const [i, f] of parts.entries()) { const d = await duration(f); timing.push({ n: plan.linhas[i].n, start: t, end: t + d, words: wordsIn(plan.linhas[i].frase, t, t + d) }); list.push(f); t += d + GAP }
    const out = path.join(dir, 'voz.wav')
    const inputs = list.flatMap(f => ['-i', f])
    const filt = list.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,apad=pad_dur=${GAP}[a${i}]`).join(';') + ';' + list.map((_, i) => `[a${i}]`).join('') + `concat=n=${list.length}:v=0:a=1,${VOZ_TTS},adelay=250|250[out]`
    await ff([...inputs, '-filter_complex', filt, '-map', '[out]', out])
    const real = await wordTimes({ openAIFetch, readOpenAIKey }, out, plan.linhas) // v70h: tempo real de cada palavra
    if (real) timing.forEach((tm, i) => { if (real.lines[i].length) tm.words = real.lines[i] })
    const precisao = real ? 'transcricao' : 'estimada'
    await writeJson(path.join(dir, 'tempos.json'), { voz: clone ? 'clonada' : 'sintetica', ...(clone ? { vozClonada: clone } : {}), total: t + 0.4, precisao, linhas: timing })
    return { total: t + 0.4, linhas: timing.length, precisao }
  }
  // GRAVAÇÃO DO USUÁRIO: copia e corta nas pausas
  async function voiceRecording(projectId, plan, arquivoAbs) {
    const dir = await dirFor(projectId); const out = path.join(dir, 'voz.wav')
    const orig = path.join(dir, 'voz-original.wav') // guarda a gravação como veio
    await ff(['-i', arquivoAbs, '-ac', '1', '-ar', '48000', orig])
    await ff(['-i', orig, '-af', VOZ_LIMPA, '-ar', '48000', out]).catch(() => fs.copyFile(orig, out))
    const { total, spans } = await alignByPauses(out, plan.linhas.map(l => l.frase))
    const timing = spans.map((sp, i) => ({ n: plan.linhas[i].n, start: sp.start, end: sp.end, words: wordsIn(plan.linhas[i].frase, sp.start, sp.end) }))
    // v70h: com a transcrição, cada frase começa e termina onde as palavras dela são faladas de verdade (não só pelas pausas)
    const real = await wordTimes({ openAIFetch, readOpenAIKey }, out, plan.linhas)
    if (real) timing.forEach((tm, i) => { const w = real.lines[i]; if (!w.length) return; tm.words = w; tm.start = Math.max(i ? timing[i - 1].end : 0, w[0].start - 0.08); tm.end = w.at(-1).end })
    const precisao = real ? 'transcricao' : 'estimada'
    await writeJson(path.join(dir, 'tempos.json'), { voz: 'gravacao', total, precisao, linhas: timing })
    return { total, linhas: timing.length, precisao }
  }

  // RENDER: zoom lento (entra/sai alternado), corte seco ou fade curto, efeitos pelo roteiro, legenda amarela palavra a palavra
  async function render(projectId, plan, idx, progress = () => {}, planned = []) {
    const dir = await dirFor(projectId)
    const T = await readJson(path.join(dir, 'tempos.json'), null); if (!T) throw new Error('Gere a voz antes (curtas_make_voice).')
    const segDir = path.join(dir, 'render'); await fs.rm(segDir, { recursive: true, force: true }); await fs.mkdir(segDir, { recursive: true })
    const FPS = 30, segs = []
    for (const [i, l] of plan.linhas.entries()) {
      const img = idx.linhas[l.n]; if (!img) throw new Error(`Falta a imagem da linha ${l.n}.`)
      const tm = T.linhas[i]; const start = i === 0 ? 0 : tm.start; const end = i === plan.linhas.length - 1 ? T.total : T.linhas[i + 1].start
      const d = Math.max(0.6, end - start), frames = Math.round(d * FPS)
      // v70h: câmera e transição escolhidas pela direção (plano); sem escolha, alterna aproxima/afasta como antes
      const cam = camOf(l.camera) || (i % 2 === 0 ? 'aproxima' : 'afasta')
      const tr = trOf(l.transicao) || (i % 3 === 2 ? 'fade' : 'corte')
      const { z, x, y } = moveFor(cam, frames)
      const fade = i === 0 ? '' : tr === 'fade' ? ',fade=t=in:st=0:d=0.25' : tr === 'flash' ? ',fade=t=in:st=0:d=0.15:color=white' : ''
      const out = path.join(segDir, `${String(i + 1).padStart(3, '0')}.mp4`)
      await ff(['-loop', '1', '-i', path.join(dir, img.file), '-t', d.toFixed(3), '-vf', `scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,zoompan=z=${z}:x=${x}:y=${y}:d=${frames}:s=1080x1920:fps=${FPS}${fade},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-an', out])
      segs.push(out); progress(i + 1, plan.linhas.length)
    }
    await fs.writeFile(path.join(segDir, 'lista.txt'), segs.map(s => `file '${s.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
    // legenda ASS palavra a palavra (amarela, um pouco abaixo do meio, menor — igual ao CODE)
    const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}` }
    const ev = T.linhas.flatMap(l => l.words.map((w, k) => `Dialogue: 0,${ts(w.start)},${ts(k < l.words.length - 1 ? l.words[k + 1].start : w.end + 0.15)},W,,0,0,0,,${w.w.replace(/[{}]/g, '')}`))
    const ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: W,Arial,74,&H0000E6FF,&H0000E6FF,&H00000000,&H64000000,1,0,0,0,100,100,0,0,1,5,2,2,60,60,640,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join('\n')}\n`
    await fs.writeFile(path.join(segDir, 'legenda.ass'), ass, 'utf8')
    // efeitos pelo roteiro (no máx. 1 por linha) + trilha grave
    // efeitos: os escolhidos pela Miku (arquivo do acervo, na palavra certa) ou, se não houver, automáticos pelas palavras da frase
    const norm = (w) => String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
    const fx = []
    if (planned.length) {
      for (const e of planned) {
        const i = plan.linhas.findIndex(l => l.n === Number(e.linha)); if (i < 0) continue
        const tl = T.linhas[i]; let t = tl.start
        if (e.palavra) { const w = tl.words.find(x => norm(x.w).startsWith(norm(e.palavra))); if (w) t = w.start - ANTES }
        t += Number(e.atraso) || 0
        fx.push({ t: Math.max(0, t), file: e.arquivo, k: e.nome, vol: Math.max(0.05, Math.min(1.5, Number(e.volume) || 0.5)) })
      }
    } else plan.linhas.forEach((l, i) => { const hit = SFX_RX.find(([rx]) => rx.test(l.frase)); if (!hit) return; const w = T.linhas[i].words.find(x => hit[0].test(x.w)); fx.push({ t: Math.max(0, w ? w.start - ANTES : T.linhas[i].start + 0.1), k: hit[1], vol: 0.45 }) })
    const total = T.total
    // v70e: VIRADA — a trilha para, entra um impacto grave e fica só um zumbido baixo até o fim (padrão: última linha)
    const nv = plan.virada != null ? Number(plan.virada) : (plan.linhas.length >= 4 ? plan.linhas.at(-1).n : null)
    const vi = nv == null ? -1 : plan.linhas.findIndex(l => l.n === nv)
    const tv = vi > 0 ? Math.max(0.5, T.linhas[vi].start - ANTES) : null
    if (tv != null && !fx.some(f => Math.abs(f.t - tv) < 0.4)) fx.push({ t: tv, k: 'impacto', vol: 0.6 })
    // v71w (pedido do usuário): SÓ A VOZ — sem efeitos, trilha e zumbido (plan.efeitos === true religa)
    const soVoz = plan.efeitos !== true; if (soVoz) fx.length = 0
    // v70e: TRAVA DE VOLUME — mede a voz e põe trilha e efeitos a 50% dela (nenhum pico de efeito passa de 70% do pico da voz)
    const VR = await levels(['-i', path.join(dir, 'voz.wav')])
    const bed = `aevalsrc=0.05*sin(2*PI*55*t)*(0.6+0.4*sin(2*PI*0.08*t))+0.03*sin(2*PI*82.4*t):d=${total.toFixed(2)}`
    const bedFile = path.join(segDir, 'trilha.wav'); await ff(['-f', 'lavfi', '-i', bed, '-ar', '48000', '-ac', '1', bedFile])
    const bedGain = soVoz ? 0 : (VR.rms * BED_RATIO) / Math.max(1e-4, (await levels(['-i', bedFile])).rms)
    const cache = new Map()
    for (const f of fx) {
      const key = f.file || f.k
      if (!cache.has(key)) cache.set(key, await levels(f.file ? ['-i', f.file] : ['-f', 'lavfi', '-i', SFX[f.k]]))
      const L = cache.get(key)
      f.gain = Math.min((f.vol / 0.5) * SFX_RATIO * VR.rms / Math.max(1e-4, L.rms), PEAK_CAP * VR.peak / Math.max(1e-4, L.peak))
    }
    const drone = !soVoz && tv != null ? `aevalsrc=0.05*sin(2*PI*41.2*t)*(0.7+0.3*sin(2*PI*0.5*t)):d=${Math.max(0.5, total - tv).toFixed(2)}` : null
    const sfxInputs = fx.flatMap(f => f.file ? ['-i', f.file] : ['-f', 'lavfi', '-i', SFX[f.k]])
    const base = drone ? 3 : 2 // 0 = voz, 1 = trilha, [2 = zumbido], depois os efeitos
    const ms = (s) => Math.round(s * 1000)
    const mixParts = [`[0:a]aresample=48000,aformat=channel_layouts=stereo[v]`, `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${bedGain.toFixed(4)}${tv != null ? `,afade=t=out:st=${tv.toFixed(3)}:d=0.12` : ''}[b]`,
      ...(drone ? [`[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=${(bedGain * 0.5).toFixed(4)},afade=t=in:d=0.4,adelay=${ms(tv)}|${ms(tv)}[d]`] : []),
      ...fx.map((f, i) => `[${base + i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${f.gain.toFixed(4)},adelay=${ms(f.t)}|${ms(f.t)}[s${i}]`)]
    const mixWav = path.join(segDir, 'mix.wav')
    await ff(['-i', path.join(dir, 'voz.wav'), '-i', bedFile, ...(drone ? ['-f', 'lavfi', '-i', drone] : []), ...sfxInputs,
      '-filter_complex', `${mixParts.join(';')};[v][b]${drone ? '[d]' : ''}${fx.map((_, i) => `[s${i}]`).join('')}amix=inputs=${base + fx.length}:normalize=0:duration=longest,atrim=end=${total.toFixed(3)}[aout]`, '-map', '[aout]', mixWav])
    // v70e: VOLUME FINAL — um ganho fixo até -14 LUFS + limitador de pico em -1 dB (sem "bombear" a voz)
    const lufs = await loudness(mixWav)
    const gainDb = lufs == null ? 0 : Math.max(-20, Math.min(30, ALVO_LUFS - lufs))
    const subPath = path.join(segDir, 'legenda.ass').replace(/\\/g, '/').replace(/:/g, '\\:')
    const outFile = path.join(dir, 'curta.mp4')
    await ff(['-f', 'concat', '-safe', '0', '-i', path.join(segDir, 'lista.txt'), '-i', mixWav,
      '-filter_complex', `[0:v]subtitles='${subPath}'[vout];[1:a]volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.891:attack=5:release=50:level=false[aout]`, '-map', '[vout]', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '192k', '-shortest', ...SEM_MARCA, '-movflags', '+faststart', outFile])
    // v70s: versão limpa (sem áudio e sem legenda) — só junta as cenas, sem recodificar
    await ff(['-f', 'concat', '-safe', '0', '-i', path.join(segDir, 'lista.txt'), '-c', 'copy', '-an', ...SEM_MARCA, '-movflags', '+faststart', path.join(dir, 'curta-sem-audio-sem-legenda.mp4')]).catch(() => {})
    return { arquivo: outFile, duracao: total, efeitos: fx.map(f => f.k), virada: nv, audio: { lufsAntes: lufs, ganhoDb: +gainDb.toFixed(1) } }
  }
  return { voiceSynthetic, voiceRecording, render }
}

module.exports = { createCurtasRender, alignWords, CAMERAS, TRANSICOES, camOf, trOf }
