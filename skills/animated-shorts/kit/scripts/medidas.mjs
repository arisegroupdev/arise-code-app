// v6.2: MEDIDAS — compara o vídeo renderizado com o ALVO (método "meça o vídeo que estourou contra o seu").
// Uso: node scripts/medidas.mjs --ep=<episódio> [--video=caminho.mp4]
// Escreve episodes/<ep>/out/medidas.md, medidas.json e lista-de-planos.md (a "lista de planos" do roteiro).
// Alvo padrão = números medidos nos shorts que estouraram; um episodes/<ep>/alvo.json pode trocar qualquer número.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ep = arg("ep");
if (!ep) { console.error("use --ep=<episódio>"); process.exit(1); }
const epDir = path.join(root, "episodes", ep);
const video = path.resolve(arg("video", path.join(epDir, "out", `${ep}-short.mp4`)));
const readJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return d; } };
const scenes = readJson(path.join(epDir, "scenes.json"), { scenes: [] });
const timing = readJson(path.join(epDir, "timing.json"), { shots: [], total: 0 });
const shotsTxt = readJson(path.join(epDir, "shots.json"), []);
const ALVO = {
  // v6.6b: ritmo mais calmo (o usuário achou cortes e zoom rápidos demais): 4–8 mudanças/10 s e tomadas de 1,6–3 s
  // v7 (medido no vídeo de referência: ~5 s por plano, ~11 cortes/min + trocas de expressão): planos de 3–6 s
  duracao: [45, 75], mudancasPor10s: [2, 5], medianaSegmento: [3.0, 6.0], closePct: 20, reacoes: 8,
  vaoDb: [6, 18], lufs: [-15.5, -12.5], loopSsim: 0.45,
  ...readJson(path.join(epDir, "alvo.json"), {}),
};

const run = (cmd, args, ms = 600000) => new Promise((resolve) => {
  let out = "";
  const ch = spawn(cmd, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  ch.stdout.on("data", (c) => { out += c; }); ch.stderr.on("data", (c) => { out += c; });
  const t = setTimeout(() => ch.kill(), ms);
  ch.on("error", () => { clearTimeout(t); resolve(""); });
  ch.on("close", () => { clearTimeout(t); resolve(out); });
});
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString("pt-BR");
const total = Number(timing.total) || 0;
const shotTime = Object.fromEntries((timing.shots || []).map((s) => [s.id, s]));
const words = (timing.shots || []).flatMap((s) => s.words || []);
const PT = { close: "close", medium: "médio", full: "corpo inteiro", wide: "aberto (geral)", establishing: "estabelecimento" };

// ---- lista de planos (início, duração, enquadramento, corte na palavra, o que mostra)
const rows = [];
for (const sc of scenes.scenes || []) {
  const t = shotTime[sc.shot]; if (!t) continue;
  const start = Number(t.start) || 0, end = Number(t.end) || start;
  const naPalavra = words.some((w) => Math.abs(w.start - start) < 0.12) ? "sim" : "não";
  const who = (sc.actors || []).map((a) => a.who + (a.then?.length ? ` (${a.then.length} troca${a.then.length > 1 ? "s" : ""} de rosto)` : "")).join(", ");
  const obj = [...(sc.props || []).map((p) => p.type), ...(sc.animals || []).map((a) => a.who || a.type)].join(", ");
  const fala = (shotsTxt.find((s) => s.id === sc.shot)?.text || "").slice(0, 60);
  rows.push({ shot: sc.shot, cont: !!sc.continue, start, dur: end - start, enq: PT[sc.camera?.shot] || sc.camera?.shot || "?", naPalavra, mostra: [sc.set, who, obj && `objetos: ${obj}`, sc.focus === "props" && "CLOSE DE OBJETO", fala && `“${fala}”`].filter(Boolean).join(" · ") });
}

// ---- medidas
const m = {};
m.duracao = total;
// mudanças na tela: cortes detectados no vídeo final (inclui cortes internos da cobertura) + trocas de expressão
let cuts = [];
if (fs.existsSync(video)) {
  const out = await run("ffmpeg", ["-hide_banner", "-i", video, "-vf", "scale=160:-2,select='gt(scene,0.12)',showinfo", "-an", "-f", "null", "-"]);
  cuts = [...out.matchAll(/pts_time:([0-9.]+)/g)].map((x) => Number(x[1]));
}
const shotStarts = rows.filter((r) => !r.cont).map((r) => r.start) /* v7: "continue" não é corte */.filter((s) => s > 0.05);
const cutTimes = [...new Set([...cuts.map((c) => Math.round(c * 4) / 4), ...shotStarts.map((c) => Math.round(c * 4) / 4)])].sort((a, b) => a - b);
const exprChanges = (scenes.scenes || []).reduce((n, sc) => n + (sc.actors || []).reduce((k, a) => k + (a.then?.length || 0), 0), 0);
m.mudancasPor10s = total ? ((cutTimes.length + exprChanges) / total) * 10 : 0;
const segs = []; let prev = 0; for (const c of [...cutTimes, total]) { if (c - prev > 0.05) segs.push(c - prev); prev = c; }
m.medianaSegmento = median(segs);
const closeTime = rows.filter((r) => r.enq === "close" && !/CLOSE DE OBJETO/.test(r.mostra)).reduce((s, r) => s + r.dur, 0);
m.closePct = total ? (closeTime / total) * 100 : 0;
const first = (scenes.scenes || [])[0];
m.primeiroQuadro = first ? `${PT[first.camera?.shot] || first.camera?.shot}${first.actors?.length ? " com personagem" : " sem personagem"}` : "?";
m.primeiroOk = !!(first && first.actors?.length && ["close", "medium"].includes(first.camera?.shot));
m.reacoes = exprChanges + (scenes.scenes || []).reduce((n, sc) => n + (sc.actors || []).filter((a) => a.emotion && a.emotion !== "none").length, 0);
// som nos vãos entre falas (RMS a cada 0,1 s) e volume integrado
if (fs.existsSync(video)) {
  const out = await run("ffmpeg", ["-hide_banner", "-i", video, "-vn", "-af", "asetnsamples=4800,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level,ebur128", "-f", "null", "-"]);
  const vals = []; let lastT = null;
  for (const mm of out.matchAll(/pts_time:([0-9.]+)|RMS_level=(-?[0-9.]+|-inf)/g)) { if (mm[1] !== undefined) lastT = Number(mm[1]); else if (lastT != null && mm[2] !== "-inf") { vals.push({ t: lastT, db: Number(mm[2]) }); lastT = null; } }
  const inWord = (t) => words.some((w) => t >= w.start - 0.02 && t + 0.1 <= w.end + 0.02);
  const gap = (t) => !words.some((w) => t + 0.1 > w.start - 0.02 && t < w.end + 0.02);
  const sp = median(vals.filter((v) => inWord(v.t)).map((v) => v.db)), gp = median(vals.filter((v) => gap(v.t)).map((v) => v.db));
  m.vaoDb = Number.isFinite(sp) && Number.isFinite(gp) && sp !== 0 && gp !== 0 ? sp - gp : null;
  if (process.env.MED_DEBUG) console.log("vals", vals.length, sp, gp);
  const I = out.match(/I:\s+(-?[0-9.]+) LUFS\s*\n\s*Threshold[^\n]*\n\s*\n\s*Loudness range/) || [...out.matchAll(/I:\s+(-?[0-9.]+) LUFS/g)].pop();
  m.lufs = I ? Number(I[1]) : null;
  // final emendando no começo: semelhança do último quadro com o primeiro
  const ss = await run("ffmpeg", ["-hide_banner", "-i", video, "-sseof", "-0.1", "-i", video, "-filter_complex", "[0:v]trim=start_frame=0:end_frame=1,scale=270:480,setpts=PTS-STARTPTS[a];[1:v]trim=end_frame=1,scale=270:480,setpts=PTS-STARTPTS[b];[a][b]ssim", "-f", "null", "-"]);
  const sm = ss.match(/All:([0-9.]+)/); m.loopSsim = sm ? Number(sm[1]) : null;
}
const allText = shotsTxt.map((s) => s.text || "").join(" ").toLowerCase();
const midText = shotsTxt.slice(0, -1).map((s) => s.text || "").join(" ").toLowerCase();
m.inscricaoNoMeio = /subscrib|inscrev|inscreva|se inscreve/.test(midText);
m.comentarioNoFim = /comment|comenta|coment/.test((shotsTxt.at(-1)?.text || "").toLowerCase()) || /comment below|comente/.test(allText);

const between = (v, [a, b]) => v != null && v >= a && v <= b;
const linhas = [
  ["Duração", `${ALVO.duracao[0]}–${ALVO.duracao[1]} s`, `${f1(m.duracao)} s`, between(m.duracao, ALVO.duracao), "conte a história inteira até o final; não corte o desfecho"],
  ["Mudanças na tela a cada 10 s", `${ALVO.mudancasPor10s[0]}–${ALVO.mudancasPor10s[1]}`, `${f1(m.mudancasPor10s)} (${cutTimes.length} cortes + ${exprChanges} trocas de rosto)`, between(m.mudancasPor10s, ALVO.mudancasPor10s), m.mudancasPor10s > ALVO.mudancasPor10s[1] ? "rápido demais: junte falas em tomadas de 5–8 palavras" : "divida tomadas longas e use \"then\" nos atores"],
  ["Tomada: mediana", `${f1(ALVO.medianaSegmento[0])}–${f1(ALVO.medianaSegmento[1])} s`, `${f1(m.medianaSegmento)} s`, between(m.medianaSegmento, ALVO.medianaSegmento), m.medianaSegmento < ALVO.medianaSegmento[0] ? "cortes rápidos demais: tomadas de 5–8 palavras" : "tomadas mais curtas, cortando na palavra"],
  ["Rosto em close", `≥ ${ALVO.closePct}% do tempo`, `${f1(m.closePct)}%`, m.closePct >= ALVO.closePct, "mais tomadas camera close nos momentos de emoção"],
  ["Primeiro quadro", "rosto grande (close/médio com personagem)", m.primeiroQuadro, m.primeiroOk, "a 1ª tomada é close do personagem principal"],
  ["Reações (trocas de rosto/emoção)", `≥ ${ALVO.reacoes}`, String(m.reacoes), m.reacoes >= ALVO.reacoes, "quem escuta reage: then com wide/sweat, angry/vein, happy/grin"],
  ["Som nos vãos entre falas", `${ALVO.vaoDb[0]}–${ALVO.vaoDb[1]} dB abaixo da fala`, m.vaoDb == null ? "sem vãos (narração contínua)" : `${f1(m.vaoDb)} dB`, m.vaoDb == null || between(m.vaoDb, ALVO.vaoDb), "música/ambiente contínuos e efeito nos vãos"],
  ["Volume", `${ALVO.lufs[0]} a ${ALVO.lufs[1]} LUFS`, m.lufs == null ? "sem medida" : `${f1(m.lufs)} LUFS`, m.lufs == null || between(m.lufs, ALVO.lufs), "ajuste o master"],
  ["Pedido de inscrição no meio", "nenhum", m.inscricaoNoMeio ? "TEM" : "nenhum", !m.inscricaoNoMeio, "tire o pedido de inscrição do meio"],
  ["Final emenda no começo (loop)", `semelhança ≥ ${ALVO.loopSsim}`, m.loopSsim == null ? "sem medida" : f1(m.loopSsim), m.loopSsim == null || m.loopSsim >= ALVO.loopSsim, "a última tomada repete lugar/câmera/personagem da 1ª e a última frase leva de volta ao começo"],
];
const fails = linhas.filter((l) => !l[3]);
let md = `# Medidas: ${ep}\n\nALVO × ESTE VÍDEO · ${fails.length ? `**${fails.length} não bate(m)**` : "**tudo bate**"}\n\n| Medida | Alvo | Este vídeo | Bate? |\n|---|---|---|---|\n`;
for (const l of linhas) md += `| ${l[0]} | ${l[1]} | ${l[2]} | ${l[3] ? "sim" : "**NÃO**"} |\n`;
if (fails.length) { md += `\n## O que corrigir antes de entregar\n`; for (const l of fails) md += `- **${l[0]}:** ${l[4]}.\n`; }
md += `\nPedido de comentário no fim: ${m.comentarioNoFim ? "sim" : "não (recomendado: peça um comentário de UMA palavra na última fala)"}\n`;
let lp = `# Lista de planos: ${ep}\n\n| Início | Dur. | Enquadramento | Corte na palavra | O que mostra |\n|---|---|---|---|---|\n`;
for (const r of rows) lp += `| ${r.start.toFixed(2)} | ${r.dur.toFixed(2)} | ${r.enq} | ${r.naPalavra} | ${r.mostra.replace(/\|/g, "/")} |\n`;
const outDir = path.join(epDir, "out"); fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "medidas.md"), md);
fs.writeFileSync(path.join(outDir, "lista-de-planos.md"), lp);
fs.writeFileSync(path.join(outDir, "medidas.json"), JSON.stringify({ alvo: ALVO, medidas: m, falhas: fails.map((l) => l[0]), linhas: linhas.map(([medida, alvo, valor, bate]) => ({ medida, alvo, valor, bate })) }, null, 2));
console.log(`[medidas] ${fails.length ? `${fails.length} medida(s) NÃO batem: ${fails.map((l) => l[0]).join("; ")}` : "todas as medidas batem"} — veja episodes/${ep}/out/medidas.md`);
