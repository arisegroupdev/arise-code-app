// Monta o arquivo de props do Remotion para um episódio por dados (scenes.json).
// Uso: node scripts/build-props.mjs --ep=ep2 [--draft-timing]
//   Saída: out/props/<ep>.json  { episode, data: { episode, scenes, timing, audio } }
//   --draft-timing: se ainda não há timing.json (voz não gerada), estima a duração pelas palavras,
//   para permitir gerar stills antes da narração. O render final exige timing.json real.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { validateScenes } = require("./scene-schema.cjs");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// v71z (kit 8.6): a boca segue a VOZ GRAVADA, não o tempo estimado das palavras. Lê o voice.wav (PCM 16 bits)
// e guarda o volume a cada 20 ms (0 = boca fechada, 1 = bem aberta), relativo ao volume típico da fala.
export function voiceEnvelope(file, rate = 50) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") return null;
    let p = 12, ch = 1, sr = 24000, bits = 16, data = null;
    while (p + 8 <= b.length) {
      const id = b.toString("ascii", p, p + 4), size = b.readUInt32LE(p + 4);
      if (id === "fmt ") { ch = b.readUInt16LE(p + 10); sr = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
      if (id === "data") { data = b.subarray(p + 8, Math.min(b.length, p + 8 + size)); break; }
      p += 8 + size + (size % 2);
    }
    if (!data || bits !== 16) return null;
    const step = Math.round(sr / rate), frames = Math.floor(data.length / 2 / ch), db = [];
    for (let i = 0; i < frames; i += step) {
      let s = 0, n = 0;
      for (let j = i; j < Math.min(frames, i + step); j++) { const x = data.readInt16LE(j * 2 * ch) / 32768; s += x * x; n++; }
      db.push(10 * Math.log10(s / Math.max(1, n) + 1e-10));
    }
    const top = [...db].sort((a, c) => a - c)[Math.floor(db.length * 0.95)] ?? -20;
    let last = 0;
    return { rate, v: db.map((d) => { const k = Math.max(0, Math.min(1, (d - (top - 24)) / 20)); last = k > last ? k : last * 0.55 + k * 0.45; return Math.round(last * 100) / 100; }) };
  } catch { return null; }
}

// v71z: legenda no tempo da voz — com tempo ESTIMADO, cada palavra é encaixada só nos trechos com som da tomada
// (pulando as pausas), pelo número de sílabas. Não baixa nada e não gasta OpenAI.
const silabas = (w = "") => Math.max(1, (String(w).toLowerCase().match(/[aeiouyáéíóúâêôãõà]+/g) || []).length);
export function alignByVoice(timing, env) {
  if (!env || !timing?.shots || !["estimada", undefined].includes(timing.precisao)) return timing;
  const at = (t) => env.v[Math.round(t * env.rate)] ?? 0, dt = 1 / env.rate, LIM = 0.12;
  // espalha as palavras num trecho [a, b] pelo tempo COM SOM (pula micro-pausas), pelo número de sílabas
  const spread = (ws, a, b, out) => {
    const segs = [];
    for (let t = a; t < b; t += dt) { if (at(t) < LIM) continue; const l = segs[segs.length - 1]; if (l && t - l[1] <= 0.08) l[1] = t + dt; else segs.push([t, t + dt]); }
    const ok = segs.filter(([x, y]) => y - x >= 0.04); const total = ok.reduce((m, [x, y]) => m + y - x, 0);
    const peso = ws.map((w) => silabas(w.w) + 0.3), soma = peso.reduce((x, y) => x + y, 0);
    const tempo = (f) => { if (total < 0.05) return a + f * (b - a); let r = f * total; for (const [x, y] of ok) { if (r <= y - x) return x + r; r -= y - x; } return ok[ok.length - 1][1]; };
    let acc = 0;
    ws.forEach((w, k) => { const s0 = tempo(acc / soma); acc += peso[k]; const e0 = tempo(acc / soma); out.push({ ...w, start: +s0.toFixed(3), end: +Math.max(s0 + 0.05, e0).toFixed(3) }); });
  };
  const shots = timing.shots.map((s) => {
    if (!s.words?.length) return s;
    // pausas reais dentro da fala (>= 60 ms sem som), fora das pontas
    const pausas = []; let ini = null;
    for (let t = s.start + 0.1; t < s.end - 0.1; t += dt) { if (at(t) < LIM) { if (ini === null) ini = t; } else { if (ini !== null && t - ini >= 0.06) pausas.push([ini, t]); ini = null; } }
    // frases: quebra depois de , ; : . ! ? …
    const quebras = s.words.map((w, k) => (/[,;:.!?…]$/.test(w.w) && k < s.words.length - 1 ? k : -1)).filter((k) => k >= 0);
    // usa as N maiores pausas (na ordem do tempo) como fronteiras das frases
    const escolhidas = quebras.length && pausas.length >= quebras.length
      ? [...pausas].sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, quebras.length).sort((x, y) => x[0] - y[0]) : null;
    const out = [];
    if (!escolhidas) spread(s.words, s.start, s.end, out);
    else {
      let k0 = 0, t0 = s.start;
      quebras.forEach((k, q) => { spread(s.words.slice(k0, k + 1), t0, escolhidas[q][0], out); k0 = k + 1; t0 = escolhidas[q][1]; });
      spread(s.words.slice(k0), t0, s.end, out);
    }
    return { ...s, words: out };
  });
  return { ...timing, shots, precisao: "voz" };
}

export function draftTiming(shots) {
  let t = 0;
  const out = [];
  for (const s of shots) {
    const words = String(s.text).split(/\s+/).filter(Boolean);
    const start = t;
    const ws = words.map((w) => {
      const syl = Math.max(1, (w.toLowerCase().match(/[aeiouyáéíóúâêôãõà]+/g) || []).length);
      const d = 0.12 + syl * 0.14;
      const o = { w, start: +t.toFixed(3), end: +(t + d).toFixed(3) };
      t += d;
      return o;
    });
    out.push({ id: s.id, start: +start.toFixed(3), end: +t.toFixed(3), words: ws, ...(s.speaker ? { speaker: s.speaker } : {}) });
    t += 0.06;
  }
  return { draft: true, total: +t.toFixed(3), shots: out };
}

export function buildProps(episode, { draftTimingAllowed = false } = {}) {
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(episode)) throw new Error("Identificador de episódio inválido.");
  const epDir = path.join(root, "episodes", episode);
  const read = (file, label) => {
    let text;
    try { text = fs.readFileSync(path.join(epDir, file), "utf8"); } catch { throw new Error(`${label} não encontrado em episodes/${episode}/${file}.`); }
    try { return JSON.parse(text); } catch (e) { throw new Error(`${label} contém JSON inválido: ${e.message}`); }
  };
  const shots = read("shots.json", "shots.json");
  if (!Array.isArray(shots) || !shots.length) throw new Error(`episodes/${episode}/shots.json precisa ter pelo menos uma tomada.`);
  const scenes = read("scenes.json", "scenes.json");
  const result = validateScenes(scenes, { shotIds: new Set(shots.map((s) => s.id)), shots });
  if (!result.ok) throw new Error(`scenes.json inválido (${result.errors.length} problema(s)):\n- ${result.errors.join("\n- ")}`);
  let timing;
  const timingPath = path.join(epDir, "timing.json");
  if (fs.existsSync(timingPath)) {
    timing = JSON.parse(fs.readFileSync(timingPath, "utf8"));
    const ids = new Set(timing.shots?.map((s) => s.id));
    const missing = shots.filter((s) => !ids.has(s.id)).map((s) => s.id);
    if (missing.length) {
      if (!draftTimingAllowed) throw new Error(`timing.json está desatualizado (faltam as tomadas ${missing.join(", ")}). Gere a voz novamente.`);
      timing = draftTiming(shots);
    }
  } else if (draftTimingAllowed) timing = draftTiming(shots);
  else throw new Error(`episodes/${episode}/timing.json não existe. Gere a voz antes de renderizar.`);
  // v3.5: quem fala cada tomada vem sempre do shots.json atual (o timing guarda só os tempos)
  const speakerOf = new Map(shots.map((s) => [s.id, s.speaker]));
  timing = { ...timing, voiceMode: scenes.voiceMode ?? "narration", shots: timing.shots.map((s) => ({ ...s, speaker: (scenes.voiceMode ?? "narration") === "narration" ? undefined : speakerOf.get(s.id) })) };
  const pub = path.join(root, "public", episode);
  const audio = fs.existsSync(path.join(pub, "mix.wav")) ? `${episode}/mix.wav` : fs.existsSync(path.join(pub, "voice.wav")) ? `${episode}/voice.wav` : null;
  const mouth = timing.draft ? null : voiceEnvelope(path.join(pub, "voice.wav"));
  if (mouth) timing = alignByVoice(timing, mouth);
  const data = { episode, scenes, timing, audio: timing.draft ? null : audio, mouth };
  const outDir = path.join(root, "out", "props");
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${episode}.json`);
  fs.writeFileSync(file, JSON.stringify({ episode, data }), "utf8");
  return { file, data };
}

export const isSceneEpisode = (episode) => fs.existsSync(path.join(root, "episodes", episode, "scenes.json"));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ep = (process.argv.find((a) => a.startsWith("--ep=")) || "--ep=").slice(5);
  try {
    const { file, data } = buildProps(ep, { draftTimingAllowed: process.argv.includes("--draft-timing") });
    console.log(`[props] ${path.relative(root, file)} — ${data.scenes.scenes.length} cenas, ${data.timing.total}s${data.timing.draft ? " (timing estimado)" : ""}, áudio: ${data.audio || "nenhum"}`);
  } catch (error) { console.error(error.message); process.exit(1); }
}
