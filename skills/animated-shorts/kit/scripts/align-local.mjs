// v6.6: sincroniza a SUA gravação com o roteiro, 100% no computador (sem OpenAI).
// Uso: node scripts/align-local.mjs <ep> pausas|whisper
//   pausas  — corta a gravação nas pausas e encaixa cada trecho na tomada certa (grave uma fala por tomada, com pausa entre elas).
//             Cortes de cena exatos; legenda palavra a palavra aproximada (distribuída pelo tamanho das palavras).
//   whisper — Whisper local (transformers.js; baixa ~150 MB uma vez) com tempo de cada palavra; casa as palavras com o roteiro.
//             Palavras que não forem reconhecidas são encaixadas pelas pausas/vizinhas.
// Lê public/<ep>/voice.wav e episodes/<ep>/shots.json; grava episodes/<ep>/timing.json.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = (cmd, args, binary = false) => new Promise((resolve, reject) => {
  const ch = spawn(cmd, args, { windowsHide: true });
  const out = []; let err = "";
  ch.stdout.on("data", (c) => out.push(c)); ch.stderr.on("data", (c) => { err += c; });
  ch.once("error", reject);
  ch.once("close", (code) => code === 0 ? resolve(binary ? Buffer.concat(out) : { out: Buffer.concat(out).toString(), err }) : reject(new Error(`${cmd} falhou: ${err.slice(-600)}`)));
});
export const norm = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
const weight = (w) => Math.max(1, norm(w).length) + 1.5; // palavras longas levam mais tempo; +pausa curta

// trechos com fala a partir do silencedetect
export function speechSegments(silences, total) {
  const segs = []; let t = 0;
  for (const s of silences) { if (s.start - t > 0.08) segs.push({ start: t, end: s.start }); t = s.end; }
  if (total - t > 0.08) segs.push({ start: t, end: total });
  return segs;
}
async function detectSilences(file) {
  const { err } = await run("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=noise=-35dB:d=0.22", "-f", "null", "-"]);
  const sil = []; let cur = null;
  for (const line of err.split(/\r?\n/)) {
    const a = line.match(/silence_start:\s*([\d.]+)/); if (a) cur = { start: +a[1] };
    const b = line.match(/silence_end:\s*([\d.]+)/); if (b && cur) { cur.end = +b[1]; sil.push(cur); cur = null; }
  }
  const dur = err.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  const total = dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : (sil.at(-1)?.end ?? 0);
  if (cur) cur.end = total, sil.push(cur);
  return { silences: sil, total };
}

// PAUSAS: escolhe, para cada fronteira entre tomadas, a pausa mais próxima do ponto esperado (proporcional ao texto)
export function alignByPauses(shots, silences, total) {
  const segs = speechSegments(silences, total);
  if (!segs.length) throw new Error("Não encontrei fala na gravação (tudo silêncio?).");
  const speechStart = segs[0].start, speechEnd = segs.at(-1).end;
  const W = shots.map((s) => String(s.text).trim().split(/\s+/).reduce((a, w) => a + weight(w), 0));
  const totalW = W.reduce((a, b) => a + b, 0);
  // tempo de FALA acumulado → tempo real
  const speechLen = segs.reduce((a, s) => a + (s.end - s.start), 0);
  const atSpeech = (x) => { let acc = 0; for (const s of segs) { const d = s.end - s.start; if (acc + d >= x) return s.start + (x - acc); acc += d; } return speechEnd; };
  const gaps = silences.filter((g) => g.start > speechStart && g.end < speechEnd).map((g) => ({ ...g, mid: (g.start + g.end) / 2, used: false }));
  const bounds = []; let accW = 0, prev = speechStart;
  for (let k = 0; k < shots.length - 1; k++) {
    accW += W[k];
    const expected = atSpeech((accW / totalW) * speechLen);
    let best = null, bd = Infinity;
    for (const g of gaps) { if (g.used || g.mid <= prev + 0.15) continue; const d = Math.abs(g.mid - expected); if (d < bd) { bd = d; best = g; } }
    const tol = Math.max(1.2, (W[k] / totalW) * speechLen * 0.6);
    if (best && bd <= tol) { best.used = true; bounds.push({ end: best.start, next: best.end }); prev = best.mid; }
    else { bounds.push({ end: expected, next: expected }); prev = expected; }
  }
  const out = [];
  let start = speechStart;
  shots.forEach((s, k) => {
    const end = k < bounds.length ? bounds[k].end : speechEnd;
    const words = String(s.text).trim().split(/\s+/);
    const ww = words.map(weight), sw = ww.reduce((a, b) => a + b, 0);
    let t = start; const span = Math.max(0.2, end - start);
    const wt = words.map((w, i) => { const d = (ww[i] / sw) * span; const r = { w, start: +t.toFixed(3), end: +(t + d * 0.92).toFixed(3) }; t += d; return r; });
    out.push({ id: s.id, start: +start.toFixed(3), end: +end.toFixed(3), words: wt });
    start = k < bounds.length ? bounds[k].next : end;
  });
  return out;
}

// WHISPER: casa as palavras reconhecidas (com tempo) com as palavras do roteiro; as que faltarem são interpoladas
// v71z: casamento por ALINHAMENTO DE SEQUÊNCIA (como um "diff"): o roteiro inteiro × o que o Whisper ouviu.
// Antes uma janela de 6 palavras se perdia com erros do Whisper ("A Lia" → "Ali", "Caio" → "cara") e a legenda pulava.
const simil = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; if (a.includes(b) || b.includes(a)) return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++; return k >= 3 ? k / Math.max(a.length, b.length) : 0; };
export function alignWithWords(shots, recognized, fallback, windows) {
  const flat = shots.flatMap((s) => String(s.text).trim().split(/\s+/).map((w) => ({ id: s.id, w, n: norm(w) })));
  const rec = recognized.map((r) => ({ ...r, n: norm(r.text) })).filter((r) => r.n);
  const A = flat.length, R = rec.length, GAP = -0.4;
  const S = Array.from({ length: A + 1 }, () => new Float32Array(R + 1)), T = Array.from({ length: A + 1 }, () => new Uint8Array(R + 1));
  for (let i = 1; i <= A; i++) { S[i][0] = i * GAP; T[i][0] = 1; } for (let j = 1; j <= R; j++) { S[0][j] = j * GAP; T[0][j] = 2; }
  for (let i = 1; i <= A; i++) for (let j = 1; j <= R; j++) {
    const m = S[i - 1][j - 1] + (simil(flat[i - 1].n, rec[j - 1].n) >= 0.5 ? 1 : -0.6), u = S[i - 1][j] + GAP, l = S[i][j - 1] + GAP;
    if (m >= u && m >= l) { S[i][j] = m; T[i][j] = 0; } else if (u >= l) { S[i][j] = u; T[i][j] = 1; } else { S[i][j] = l; T[i][j] = 2; }
  }
  let matched = 0;
  for (let i = A, j = R; i > 0 || j > 0;) {
    const t = i > 0 && j > 0 ? T[i][j] : i > 0 ? 1 : 2;
    if (t === 0) { const f = flat[i - 1], r = rec[j - 1]; if (simil(f.n, r.n) >= 0.5) matched++; f.start = r.start; f.end = r.end; i--; j--; }
    else if (t === 1) i--; else j--;
  }
  // cada palavra fica dentro da janela da sua tomada (tempo exato da voz gerada), quando houver
  const win = new Map((windows || []).map((w) => [w.id, w]));
  for (const f of flat) { const w = win.get(f.id); if (w && f.start != null && (f.start < w.start - 0.15 || f.start > w.end + 0.05)) { f.start = null; f.end = null; } }
  // palavras sem tempo: entre as vizinhas (ou pelo alinhamento por pausas)
  const fb = fallback ? fallback.flatMap((s) => s.words) : [];
  flat.forEach((f, i) => { if (f.start == null && !windows && fb[i]) { f.start = fb[i].start; f.end = fb[i].end; } });
  for (let i = 0; i < flat.length; i++) if (flat[i].start == null) {
    const w = win.get(flat[i].id); const p = flat[i - 1], nx = flat.slice(i + 1).find((x) => x.start != null);
    const a = p && (!w || p.id === flat[i].id) ? p.end : w ? w.start : p ? p.end : 0;
    const b = nx && (!w || nx.id === flat[i].id) ? nx.start : w ? w.end : a + 0.4;
    const gap = flat.slice(i).findIndex((x) => x.start != null || (w && x.id !== flat[i].id)); const k = Math.max(1, gap < 0 ? flat.length - i : gap);
    flat[i].start = a; flat[i].end = Math.max(a + 0.05, a + (b - a) / k);
  }
  for (let i = 1; i < flat.length; i++) if (flat[i].start < flat[i - 1].end - 0.01) flat[i - 1].end = Math.max(flat[i - 1].start + 0.04, flat[i].start);
  const out = shots.map((s) => { const ws = flat.filter((f) => f.id === s.id).map((f) => ({ w: f.w, start: +f.start.toFixed(3), end: +Math.max(f.start + 0.04, f.end).toFixed(3) })); const w = win.get(s.id); return { id: s.id, start: w ? w.start : ws[0]?.start ?? 0, end: w ? w.end : ws.at(-1)?.end ?? 0, words: ws }; });
  return { shots: out, matchRatio: matched / Math.max(1, flat.length) };
}

async function whisperWords(file, language) {
  let tr;
  try { tr = await import("@huggingface/transformers"); } catch { throw new Error("O módulo de IA local (@huggingface/transformers) não está instalado no motor. Rode a preparação do motor de vídeo de novo."); }
  const pcm = await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], true);
  const audio = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 4));
  console.log("[whisper] carregando o modelo local (na primeira vez ele é baixado, ~150 MB)...");
  const model = process.env.ARISE_WHISPER_MODEL || "onnx-community/whisper-base_timestamped";
  let asr;
  try { asr = await tr.pipeline("automatic-speech-recognition", model, { dtype: "q8" }); }
  catch { asr = await tr.pipeline("automatic-speech-recognition", model); } // sem versão compacta: usa a completa
  console.log("[whisper] transcrevendo...");
  const res = await asr(audio, { return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5, ...(language ? { language, task: "transcribe" } : {}) });
  return (res.chunks || []).map((c) => ({ text: c.text, start: c.timestamp?.[0] ?? null, end: c.timestamp?.[1] ?? null })).filter((c) => c.start != null);
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const ep = process.argv[2], method = process.argv[3] || "pausas";
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(ep || "")) throw new Error("Episódio inválido.");
  if (!["pausas", "whisper"].includes(method)) throw new Error('Método inválido: use "pausas" ou "whisper".');
  const wav = path.join(root, "public", ep, "voice.wav");
  if (!fs.existsSync(wav)) throw new Error("Não achei public/" + ep + "/voice.wav — importe sua gravação primeiro.");
  const shots = JSON.parse(fs.readFileSync(path.join(root, "episodes", ep, "shots.json"), "utf8")).map((s) => ({ id: s.id, text: String(s.say || s.text || "").trim() })).filter((s) => s.text);
  const { silences, total } = await detectSilences(wav);
  const byPauses = alignByPauses(shots, silences, total);
  let shotsOut = byPauses, ratio = null;
  if (method === "whisper") {
    const lang = /[ãõçáéíóúâêô]/i.test(shots.map((s) => s.text).join(" ")) ? "portuguese" : "english";
    const words = await whisperWords(wav, lang);
    // voz GERADA (voz clonada/TTS): o timing.json já tem o começo/fim exato de cada tomada — mantém e só acerta as palavras
    let antes = null; try { antes = JSON.parse(fs.readFileSync(path.join(root, "episodes", ep, "timing.json"), "utf8")); } catch {}
    const gerada = antes && antes.voice !== "user_recording" && Array.isArray(antes.shots) && shots.every((s) => antes.shots.some((x) => x.id === s.id)) ? antes : null;
    const r = alignWithWords(shots, words, byPauses, gerada?.shots); ratio = r.matchRatio;
    if (gerada) {
      const novo = { ...gerada, precisao: "whisper", matchRatio: ratio, shots: gerada.shots.map((x) => ({ ...x, words: r.shots.find((y) => y.id === x.id)?.words ?? x.words })) };
      const alvo = path.join(root, "episodes", ep, "timing.json");
      fs.writeFileSync(alvo + ".arise-tmp", JSON.stringify(novo, null, 1)); fs.renameSync(alvo + ".arise-tmp", alvo);
      console.log(`[whisper] ${Math.round(ratio * 100)}% das palavras do roteiro reconhecidas — tempos das tomadas mantidos (voz gerada)`);
      console.log(`[alinhamento] OK (whisper) — ${novo.shots.length} tomadas, ${(+novo.total).toFixed(1)} s`);
      return;
    }
    shotsOut = r.shots;
    console.log(`[whisper] ${Math.round(ratio * 100)}% das palavras do roteiro reconhecidas na gravação`);
  }
  const out = { voice: "user_recording", method, speed: 1, total: +Math.max(total, shotsOut.at(-1).end).toFixed(3), matchRatio: ratio, shots: shotsOut };
  const target = path.join(root, "episodes", ep, "timing.json");
  fs.writeFileSync(target + ".arise-tmp", JSON.stringify(out, null, 1)); fs.renameSync(target + ".arise-tmp", target);
  console.log(`[alinhamento] OK (${method}) — ${shotsOut.length} tomadas, ${out.total.toFixed(1)} s`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(`[alinhamento] ERRO: ${e.message}`); process.exit(1); });
