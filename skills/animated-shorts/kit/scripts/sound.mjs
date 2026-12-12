// Music + ambience + sound effects, all made in code (free, no licence worries).
// Usage: node scripts/sound.mjs ep1   -> public/ep1/bed.wav (everything except the voice)
// Reads episodes/<ep>/timing.json (shot start times) and episodes/<ep>/sound.json:
//   { "bpm": 108, "key": "D", "music": 0.16, "amb": { "<shot id>": "wind" | "pub" | "room" | "desk" },
//     "sfx": [ { "shot": 12, "at": 0.9, "type": "coin" }, ... ], "auto": true }
// v3.6: efeitos AUTOMÁTICOS lidos do scenes.json (explosão, trem, moeda, caminhada, emoções, câmera rápida...),
// cada um no instante da ação e curto; ambiente em rajadas (nada de chiado contínuo); música abaixa sob a voz.
import fs from "node:fs";
import path from "node:path";

const ep = process.argv[2] || "ep1";
const SR = 44100;
const T = JSON.parse(fs.readFileSync(path.join("episodes", ep, "timing.json"), "utf8"));
const soundPath = path.join("episodes", ep, "sound.json");
const S = fs.existsSync(soundPath) ? JSON.parse(fs.readFileSync(soundPath, "utf8")) : {}; // v3.6: opcional
const TAIL = 0.7, total = T.total + TAIL, N = Math.ceil(total * SR);
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const shotStart = (id) => { const i = T.shots.findIndex((s) => s.id === id); return i <= 0 ? 0 : T.shots[i].start; };
const shotEnd = (id) => { const i = T.shots.findIndex((s) => s.id === id); return i + 1 < T.shots.length ? T.shots[i + 1].start : total; };
const add = (buf, t0, gain = 1, pan = 0) => { const o = Math.round(t0 * SR); const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = 0; i < buf.length && o + i < N; i++) if (o + i >= 0) { L[o + i] += buf[i] * gl; R[o + i] += buf[i] * gr; } };

// ---- instruments ----
const pluck = (f, dur = 0.6, bright = 0.5) => { // Karplus-Strong pizzicato
  const n = Math.round(dur * SR), p = Math.max(2, Math.round(SR / f)), d = new Float32Array(p), out = new Float32Array(n);
  for (let i = 0; i < p; i++) d[i] = rnd() * 2 - 1;
  let idx = 0, last = 0;
  for (let i = 0; i < n; i++) { const v = d[idx]; const nv = (v * bright + last * (1 - bright)) * 0.996; last = v; d[idx] = nv; out[i] = v * Math.exp(-i / (SR * dur * 0.35)); idx = (idx + 1) % p; }
  return out;
};
const bell = (f, dur = 1.2) => { const n = Math.round(dur * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 6)) * Math.exp(-t * 3.2) * Math.min(1, t * 400); } return o; };
const noise = (dur, shape) => { const n = Math.round(dur * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (rnd() * 2 - 1) * shape(i / SR, dur); return o; };
const lowpass = (x, fc) => { const a = 1 - Math.exp((-2 * Math.PI * fc) / SR); let y = 0; const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); o[i] = y; } return o; };
const bandpass = (x, lo, hi) => { const l = lowpass(x, hi), h = lowpass(l, lo); return l.map((v, i) => v - h[i]); };
const tone = (f0, f1, dur, decay = 8) => { const n = Math.round(dur * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, f = f0 + (f1 - f0) * (t / dur); ph += (2 * Math.PI * f) / SR; o[i] = Math.sin(ph) * Math.exp(-t * decay) * Math.min(1, t * 300); } return o; };

// ---- music: light pizzicato, I-V-vi-IV ----
const KEYS = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0 };
const root = KEYS[S.key || "D"] / 2, semi = (n) => root * 2 ** (n / 12);
const prog = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const beat = 60 / (S.bpm || 108);
const mus = { L: new Float32Array(N), R: new Float32Array(N) };
const addM = (buf, t0, g, pan = 0) => { const o = Math.round(t0 * SR); for (let i = 0; i < buf.length && o + i < N; i++) { mus.L[o + i] += buf[i] * g * (1 - Math.max(0, pan)); mus.R[o + i] += buf[i] * g * (1 + Math.min(0, pan)); } };
let mel = 4;
// v6.6: clima de suspense (noite/prisão/mistério) = pad grave e suave, sem pizzicato agudo contínuo
const SCN = (() => { try { return JSON.parse(fs.readFileSync(path.join("episodes", ep, "scenes.json"), "utf8")); } catch { return null; } })();
const nightish = SCN && (SCN.scenes || []).filter((x) => x.time === "night" || x.time === "interior").length > (SCN.scenes || []).length / 2;
// v72p (pedido do usuário): o padrão agora é PIANO calmo e baixinho (os "plins" do pizzicato soavam como efeitos sonoros).
// "mood": "light" ou "suspense" no sound.json trazem as trilhas antigas. Tudo gerado aqui: sem direitos de terceiros.
// v72u: aba 2D (bonecos "bola") = SEMPRE piano, do acervo catalog.pianos (sound.json "piano": "<id>")
const BOLA = SCN && SCN.characterStyle === "bola";
const MOOD = BOLA ? "piano" : S.mood || "piano";
const PIANOS = (() => { try { return JSON.parse(fs.readFileSync(path.join("src", "scene", "catalog.json"), "utf8")).pianos || {}; } catch { return {}; } })();
const PI = PIANOS[S.piano] || PIANOS[nightish ? "noite" : "calmo"] || null;
if (MOOD === "piano") console.log(`[sound] piano: ${PI ? (S.piano && PIANOS[S.piano] ? S.piano : nightish ? "noite" : "calmo") : "padrão"}`);
// piano: harmônicos levemente desafinados (como corda de verdade), ataque macio de martelo e decaimento longo
const piano = (f, dur = 2.6, vel = 0.7) => { const n = Math.round(dur * SR), o = new Float32Array(n);
  const H = [1, 0.42, 0.22, 0.12, 0.07, 0.04, 0.025], B = 0.0003;
  for (let k = 1; k <= H.length; k++) { const fk = f * k * Math.sqrt(1 + B * k * k); if (fk > 5000) break; const a = H[k - 1] * (0.6 + 0.4 * vel), dec = 0.9 + 0.55 * k + f / 900, det = 1 + 0.0007 * (k % 2 ? 1 : -1);
    for (let i = 0; i < n; i++) { const t = i / SR; o[i] += a * (Math.sin(2 * Math.PI * fk * t) + 0.6 * Math.sin(2 * Math.PI * fk * det * t)) * Math.exp(-t * dec); } }
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= Math.min(1, t / 0.006) * Math.min(1, (dur - t) / 0.4) * 0.55; }
  return o; };
const pad = (f, dur) => { const n = Math.round(dur * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, env = Math.min(1, t / 0.8) * Math.min(1, (dur - t) / 0.8); o[i] = (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.001 * t) + 0.2 * Math.sin(2 * Math.PI * f * 0.5 * t)) * env; } return o; };
if (MOOD === "piano") {
  // v72u: estilo do acervo (padrao: valsa, arpejo, esparso, acordes, saltitante, caixinha, ostinato)
  const pr = PI ? PI.acordes : nightish ? [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]] : [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
  const pb = 60 / (S.bpm || (PI && PI.bpm) || 66), pad_ = (PI && PI.padrao) || "valsa", mp = PI ? PI.melodia : 0.4;
  const r0 = KEYS[(PI && PI.tom) || S.key || "D"] / 2, nt = (n) => r0 * 2 ** (n / 12);
  const menor = pr[0][1] - pr[0][0] === 3;
  const sc = menor ? [0, 2, 3, 7, 8, 12, 14, 15] : [0, 2, 4, 7, 9, 12, 14, 16];
  const P = (n, dur, vel, at, g, pan = 0) => addM(piano(nt(n), dur, vel), at, g, pan);
  for (let bar = 0, t = 0; t < total; bar++, t = bar * 4 * pb) {
    const ch = pr[bar % pr.length], top = ch.slice(0, 3);
    if (pad_ === "valsa") {
      P(ch[0], 4 * pb + 1.5, 0.55, t, 0.5, -0.15);
      [ch[0] + 12, ch[1] + 12, ch[2] + 12, (ch[3] ?? ch[1]) + 12].forEach((n, i) => P(n, 2.4, 0.4, t + (i + 0.5) * pb, 0.22, (i - 1.5) * 0.12));
    } else if (pad_ === "arpejo") {
      P(ch[0], 4 * pb + 1.5, 0.5, t, 0.42, -0.15);
      const up = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[1] + 24];
      up.forEach((n, i) => P(n, 1.8, 0.35, t + i * pb * 0.5, 0.16, (i % 4 - 1.5) * 0.1));
    } else if (pad_ === "esparso") {
      P(ch[0], 4 * pb + 2.5, 0.45, t, 0.42, -0.1);
      P(ch[1] + 12, 3.5, 0.3, t + 1.5 * pb, 0.17, 0.12);
      if (bar % 2) P(ch[2] + 24, 3.5, 0.3, t + 3 * pb, 0.12, 0.2);
    } else if (pad_ === "acordes") {
      P(ch[0], 4 * pb + 2, 0.5, t, 0.4, -0.1);
      for (const n of top) P(n + 12, 4 * pb + 1, 0.35, t + 0.02, 0.17, (n % 3 - 1) * 0.12);
      P(ch[0] + 12, 2 * pb + 1, 0.3, t + 2 * pb, 0.12);
    } else if (pad_ === "saltitante") {
      P(ch[0], 1.2, 0.55, t, 0.42, -0.15); P(ch[2], 1.2, 0.5, t + 2 * pb, 0.36, -0.15);
      for (const b of [1, 3]) for (const n of top) P(n + 12, 0.45, 0.45, t + b * pb, 0.14, (n % 3 - 1) * 0.15);
    } else if (pad_ === "caixinha") {
      P(ch[0] + 12, 4 * pb + 1, 0.4, t, 0.25, -0.1);
      for (let e = 0; e < 8; e++) if (e % 2 === 0 || rnd() < 0.35) P(top[e % 3] + 24 + (e > 3 ? 12 : 0), 1.1, 0.4, t + e * pb * 0.5, 0.12, (e % 2 ? 0.2 : -0.2));
    } else if (pad_ === "ostinato") {
      P(ch[0], 4 * pb + 1, 0.55, t, 0.42, -0.1);
      for (let e = 0; e < 8; e++) P((e % 4 === 3 ? ch[1] : ch[0]) + 12, 0.7, 0.4, t + e * pb * 0.5, 0.15, (e % 2 ? 0.15 : -0.15));
    }
    if (rnd() < mp) { const n = sc[Math.floor(rnd() * sc.length)] + 24; P(n, 3, 0.5, t + (rnd() < 0.5 ? 2 : 3) * pb, 0.16, 0.2); }
  }
} else if (MOOD === "suspense") {
  for (let bar = 0, t = 0; t < total; bar++, t = bar * 4 * beat) {
    const ch = [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]][bar % 4]; // menor, tenso
    for (const n of ch) addM(pad(semi(n), 4 * beat + 0.6), t, 0.16, n % 2 ? 0.2 : -0.2);
    if (bar % 2 === 0) addM(pluck(semi(ch[0] + 12), 0.8, 0.25), t + 2 * beat, 0.22, 0.1); // uma nota baixa e abafada
  }
} else
for (let bar = 0, t = 0; t < total; bar++, t = bar * 4 * beat) {
  const ch = prog[bar % 4];
  // v3.9: sem baixo grave contínuo (grave só no impacto): a "base" toca uma oitava acima e só no tempo 1
  addM(pluck(semi(ch[0]), 0.6, 0.35), t, 0.55);
  for (const b of [1, 3]) for (const n of ch) addM(pluck(semi(n), 0.25, 0.6), t + b * beat, 0.28, n % 2 ? 0.3 : -0.3);
  for (let e = 0; e < 8; e++) {
    if (rnd() < 0.3) continue;
    mel = Math.max(2, Math.min(scale.length - 1, mel + Math.floor(rnd() * 3) - 1));
    const n = e % 2 === 0 ? ch[Math.floor(rnd() * 3)] + 12 : scale[mel] + 12;
    addM(pluck(semi(n), 0.3, 0.45), t + e * beat * 0.5, 0.26, 0.15);
  }
  if (bar % 2 === 1) addM(bell(semi(ch[2] + 12), 1.4), t + 3.5 * beat, 0.07, -0.2); // v6.6: sino uma oitava abaixo e mais baixo (era o agudo constante)
}
// small room reverb on the music
for (const ch of [mus.L, mus.R]) for (const [dt, g] of (MOOD === "piano" ? [[0.037, 0.3], [0.061, 0.26], [0.089, 0.22], [0.131, 0.18], [0.197, 0.13], [0.271, 0.09]] : [[0.031, 0.35], [0.053, 0.28], [0.079, 0.2], [0.113, 0.14]])) { const d = Math.round(dt * SR); for (let i = N - 1; i >= d; i--) ch[i] += ch[i - d] * g; }
const fadeIn = 0.15 * SR, fadeOut = 1.2 * SR;
const MUSIC = { L: new Float32Array(N), R: new Float32Array(N) };
// passa-alta em ~200 Hz: a trilha não ocupa o grave (reservado aos impactos)
const lp2m = (x, fc) => lowpass(lowpass(x, fc), fc);
const hp2 = (x, fc) => { const l = lowpass(lowpass(x, fc), fc); return x.map((v, i) => v - l[i]); };
mus.L = hp2(mus.L, MOOD === "piano" ? 90 : 200); mus.R = hp2(mus.R, MOOD === "piano" ? 90 : 200);
// v6.6: corta o brilho/chiado da trilha (o ruído de ataque do pizzicato enchia 4–16 kHz o vídeo todo)
mus.L = lp2m(mus.L, 4200); mus.R = lp2m(mus.R, 4200);
for (let i = 0; i < N; i++) { const k = Math.min(1, i / fadeIn, (N - i) / fadeOut); MUSIC.L[i] = mus.L[i] * k * (S.music ?? 0.12); MUSIC.R[i] = mus.R[i] * k * (S.music ?? 0.12); }

// ---- ambience per shot (v3.6: em rajadas e bem baixo; sem chiado agudo contínuo) ----
const lp2 = (x, fc) => lowpass(lowpass(x, fc), fc); // 12 dB/oitava: corta o chiado
const gusts = (t, id) => { const g = Math.max(0, Math.sin(t * 0.9 + id * 1.7)) ** 3 * 0.8 + Math.max(0, Math.sin(t * 0.37 + id)) ** 4 * 0.5; return 0.15 + g; };
// v8: o ambiente de ruído (vento/sala) soava como um chiado de água sem fim → só toca se o sound.json pedir "ambiente": true
for (const [id, kind] of Object.entries(S.ambiente === true ? (S.amb || {}) : {})) {
  const a = shotStart(+id), b = shotEnd(+id), d = b - a + 0.15;
  const edge = (t) => Math.min(1, t / 0.25, (d - t) / 0.3);
  // v3.9: ambiente sem grave (passa-banda), baixinho
  if (kind === "wind") add(bandpass(noise(d, (t) => gusts(t, +id) * edge(t)), 220, 900), a, 0.07, -0.1);
  if (kind === "pub") add(bandpass(noise(d, (t) => (0.75 + 0.25 * Math.sin(t * 2.1)) * edge(t)), 250, 1400), a, 0.06);
  if (kind === "room") add(bandpass(noise(d, edge), 220, 700), a, 0.03);
  if (kind === "desk") add(bandpass(noise(d, edge), 220, 600), a, 0.02);
}

// ---- sound effects ----
const FX = {
  whoosh: () => lowpass(noise(0.45, (t, d) => Math.sin((Math.PI * t) / d) ** 2), 1400),
  coin: () => { const o = bell(2637, 0.6); const b = bell(3520, 0.5); return o.map((v, i) => v + (b[i] || 0) * 0.6); },
  pop: () => tone(900 + rnd() * 500, 300, 0.09, 30),
  thump: () => { const o = tone(120, 45, 0.35, 9); const n = lowpass(noise(0.12, (t, d) => 1 - t / d), 900); return o.map((v, i) => v + (n[i] || 0) * 0.8); },
  knock: () => tone(260, 180, 0.12, 35),
  tick: () => tone(1800, 1500, 0.05, 60),
  hoof: () => { const o = tone(380, 220, 0.08, 45); return o.map((v) => v * 0.9); },
  chatter: () => { const o = new Float32Array(Math.round(0.9 * SR)); for (let k = 0; k < 14; k++) { const c = tone(2000 + rnd() * 300, 1600, 0.02, 120); o.set(c.map((v, i) => v + (o[Math.round(k * 0.06 * SR) + i] || 0)), Math.round(k * 0.06 * SR)); } return o; },
  bite: () => lowpass(noise(0.12, (t, d) => (1 - t / d) * (t < 0.01 ? t / 0.01 : 1)), 2500),
  shimmer: () => { const o = new Float32Array(Math.round(1.6 * SR)); [0, 4, 7, 12, 16].forEach((n, k) => { const b = bell(semi(n + 24), 1.2); for (let i = 0; i < b.length && i + k * 3000 < o.length; i++) o[i + k * 3000] += b[i] * 0.6; }); return o; },
  // v3.6
  swoosh: () => { const d = 0.42, n = Math.round(d * SR), o = new Float32Array(n); let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const t = i / SR, e = Math.sin((Math.PI * t) / d) ** 2, fc = 350 + 2600 * Math.sin((Math.PI * t) / d), a = 1 - Math.exp((-2 * Math.PI * fc) / SR); y1 += a * ((rnd() * 2 - 1) - y1); y2 += a * (y1 - y2); o[i] = (y1 - y2 * 0.6) * e * 1.6; } return o; },
  boom: () => { const o = tone(70, 28, 1.4, 2.6); const n = lp2(noise(1.2, (t, d) => Math.exp(-t * 4) * Math.min(1, t * 300)), 700); return o.map((v, i) => v * 1.2 + (n[i] || 0) * 1.4); },
  chug: () => bandpass(noise(0.13, (t, d) => Math.exp(-t * 28) * Math.min(1, t * 600)), 180, 1400),
  whistle: () => { const d = 1.1, n = Math.round(d * SR), o = new Float32Array(n); let p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const t = i / SR, v = 1 + 0.006 * Math.sin(t * 34), e = Math.min(1, t / 0.08, (d - t) / 0.25); p1 += (2 * Math.PI * 880 * v) / SR; p2 += (2 * Math.PI * 1108 * v) / SR; o[i] = (Math.sin(p1) + 0.8 * Math.sin(p2) + 0.3 * Math.sin(3 * p1)) * e * 0.5 + (rnd() * 2 - 1) * 0.05 * e; } return o; },
  hiss: () => { const x = noise(0.7, (t, d) => Math.min(1, t / 0.05) * Math.exp(-t * 3.2)); const l = lowpass(x, 2200); return x.map((v, i) => (v - l[i]) * 0.8); },
  step: () => { const o = tone(150, 85, 0.09, 40); const n = lowpass(noise(0.05, (t, d) => 1 - t / d), 1800); return o.map((v, i) => v + (n[i] || 0) * 0.5); },
  creak: () => { const d = 0.4, n = Math.round(d * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, f = 260 - 90 * (t / d) + 25 * Math.sin(t * 90); ph += (2 * Math.PI * f) / SR; o[i] = (Math.sin(ph) + 0.4 * Math.sin(2.01 * ph)) * Math.min(1, t / 0.03, (d - t) / 0.08) * (0.6 + 0.4 * Math.sin(t * 170)); } return o; },
  twinkle: () => { const o = new Float32Array(Math.round(0.9 * SR)); [12, 16, 19, 24].forEach((n, k) => { const b = bell(semi(n + 24), 0.6); const off = k * 2400; for (let i = 0; i < b.length && i + off < o.length; i++) o[i + off] += b[i] * 0.5; }); return o; },
  drip: () => lowpass(tone(700, 1300, 0.09, 30), 2500), // v6.6: gota mais grave (antes subia até 2,2 kHz)
  crackle: () => { const o = new Float32Array(Math.round(0.9 * SR)); for (let k = 0; k < 18; k++) { const c = bandpass(noise(0.012, (t, d) => 1 - t / d), 800, 6000); const off = Math.floor(rnd() * (o.length - c.length)); for (let i = 0; i < c.length; i++) o[off + i] += c[i] * (0.4 + rnd() * 0.6); } return o; },
  clink: () => { const a = bell(2900, 0.35), b = bell(4100, 0.3); return a.map((v, i) => v + (b[i] || 0) * 0.5); },
  rustle: () => bandpass(noise(0.35, (t, d) => Math.sin((Math.PI * t) / d) * (0.6 + 0.4 * rnd())), 1200, 4500),
  // v3.9: impactos de cinema — os ÚNICOS sons com grave forte
  cine_hit: () => { const o = tone(58, 32, 1.6, 2.2); const n = lp2(noise(0.5, (t) => Math.exp(-t * 9) * Math.min(1, t * 400)), 900); const c = bandpass(noise(0.06, (t, d) => 1 - t / d), 1500, 7000); return o.map((v, i) => v * 1.3 + (n[i] || 0) * 1.2 + (c[i] || 0) * 0.6); },
  braam: () => { const d = 2.2, n = Math.round(d * SR), o = new Float32Array(n); let p1 = 0, p2 = 0, p3 = 0; for (let i = 0; i < n; i++) { const t = i / SR, e = Math.min(1, t / 0.08) * Math.exp(-t * 1.1); p1 += (2 * Math.PI * 55) / SR; p2 += (2 * Math.PI * 82.4) / SR; p3 += (2 * Math.PI * 110.6) / SR; const saw = (p) => ((p / Math.PI) % 2) - 1; o[i] = (saw(p1) * 0.6 + saw(p2) * 0.45 + saw(p3) * 0.3) * e; } return lp2(o, 700).map((v) => v * 1.4); },
  fuse: () => { const x = noise(1.2, (t, d) => 0.6 + 0.4 * Math.sin(t * 40)); const l = lowpass(x, 3000); return x.map((v, i) => (v - l[i]) * 0.6); },
};
// ---- v4.1: vozes de animais (síntese: pulsos glotais + formantes, cada som curto e no instante da ação) ----
const reson = (x, fcOf, bw) => { // ressonador de 2 polos com frequência variável no tempo
  const o = new Float32Array(x.length); let y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const fc = typeof fcOf === "function" ? fcOf(i / SR) : fcOf; const r = Math.exp((-Math.PI * bw) / SR), c = 2 * r * Math.cos((2 * Math.PI * fc) / SR);
    const y = (1 - r) * x[i] + c * y1 - r * r * y2; y2 = y1; y1 = y; o[i] = y; }
  return o;
};
const norm = (o, peak = 1) => { let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); const k = m > 0 ? peak / m : 1; return o.map((v) => v * k); };
const mixInto = (dst, src, off, g = 1) => { const o = Math.round(off * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; };
// voz: f0(t) Hz, env(t) 0..1, formantes [[f(t)|f, largura, ganho]], ruído (sopro/aspereza)
const voice = (dur, f0, env, formants, { breath = 0.08, rough = 0, harm = 30 } = {}) => {
  const n = Math.round(dur * SR), src = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, f = f0(t); ph += (2 * Math.PI * f) / SR; const K = Math.min(harm, Math.floor(5000 / f));
    let v = 0; for (let k = 1; k <= K; k++) v += Math.sin(k * ph) / k;
    const am = rough ? 1 - rough * 0.5 * (1 + Math.sin(2 * Math.PI * 55 * t + Math.sin(t * 300))) : 1;
    src[i] = (v * am + (rnd() * 2 - 1) * breath * 3) * env(t, dur); }
  const out = new Float32Array(n);
  for (const [f, bw, g] of formants) { const r = reson(src, f, bw); for (let i = 0; i < n; i++) out[i] += r[i] * g; }
  return norm(out);
};
const att = (a, r) => (t, d) => Math.min(1, t / a) * Math.min(1, Math.max(0, (d - t) / r));
const ANIMAL_FX = {
  bark: () => { const one = (p) => voice(0.17, (t) => p * (1 - t * 1.6), (t, d) => Math.min(1, t / 0.006) * Math.exp(-t * 14), [[700, 260, 1], [1350, 300, 0.7], [2700, 500, 0.35]], { breath: 0.35, rough: 0.3 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(0.5 * SR)), one(560), 0), one(500), 0.24)); },
  yip: () => { const one = (p) => voice(0.12, (t) => p * (1 + t * 2), (t, d) => Math.min(1, t / 0.005) * Math.exp(-t * 18), [[1100, 300, 1], [2300, 400, 0.6]], { breath: 0.25 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(0.36 * SR)), one(900), 0), one(820), 0.18)); },
  meow: () => voice(0.75, (t) => 520 + 230 * Math.sin(Math.PI * Math.min(1, t / 0.6)) - 80 * Math.max(0, t - 0.45), att(0.04, 0.2),
    [[(t) => 450 + 500 * Math.sin(Math.PI * Math.min(1, t / 0.7)), 180, 1], [(t) => 1900 - 900 * Math.min(1, t / 0.7), 260, 0.7], [3000, 500, 0.25]], { breath: 0.05 }),
  coo: () => { const one = (d, p) => voice(d, (t) => p + 40 * Math.sin(Math.PI * t / d), (t, dd) => Math.min(1, t / 0.05, (dd - t) / 0.12) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 18 * t)), [[380, 120, 1], [800, 200, 0.25]], { breath: 0.02, harm: 4 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(1.05 * SR)), one(0.55, 270), 0), one(0.38, 250), 0.62)); },
  squeak: () => { const o = new Float32Array(Math.round(0.4 * SR)); for (let k = 0; k < 3; k++) mixInto(o, tone(3000 + k * 250, 3700 + k * 200, 0.08, 18), k * 0.13, 0.9); return norm(o); },
  neigh: () => voice(1.05, (t) => (620 - 260 * (t / 1.05)) * (1 + 0.22 * Math.sin(2 * Math.PI * (11 + 4 * t) * t)), (t, d) => Math.min(1, t / 0.03) * Math.max(0, 1 - t / d) ** 0.7 * (0.6 + 0.4 * Math.abs(Math.sin(2 * Math.PI * 7 * t))),
    [[900, 300, 1], [1700, 350, 0.6], [2800, 500, 0.3]], { breath: 0.18, rough: 0.2 }),
  moo: () => voice(1.3, (t) => 118 + 22 * Math.sin(Math.PI * Math.min(1, t / 0.9)) - 20 * Math.max(0, t - 0.9), att(0.12, 0.35),
    [[(t) => 320 + 260 * Math.sin(Math.PI * Math.min(1, t / 1.0)), 120, 1], [(t) => 760 + 200 * Math.sin(Math.PI * Math.min(1, t / 1.1)), 160, 0.6], [2400, 400, 0.15]], { breath: 0.06, harm: 40 }),
  oink: () => { const one = (p, d) => voice(d, (t) => p * (1 - 0.3 * t / d), (t, dd) => Math.min(1, t / 0.01) * Math.max(0, 1 - t / dd), [[420, 130, 1], [1150, 200, 0.7], [2300, 300, 0.3]], { breath: 0.5, rough: 0.7 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(0.5 * SR)), one(190, 0.16), 0), one(170, 0.2), 0.24)); },
  baa: () => voice(0.72, (t) => 330 * (1 + 0.07 * Math.sin(2 * Math.PI * 9 * t)) * (1 - 0.1 * t), (t, d) => att(0.03, 0.15)(t, d) * (0.55 + 0.45 * Math.abs(Math.sin(2 * Math.PI * 4.5 * t))),
    [[800, 200, 1], [1350, 250, 0.7], [2600, 400, 0.3]], { breath: 0.1, rough: 0.15 }),
  bleat: () => voice(0.4, (t) => 620 * (1 + 0.05 * Math.sin(2 * Math.PI * 10 * t)), att(0.02, 0.12), [[950, 250, 1], [1900, 350, 0.5]], { breath: 0.12 }),
  cluck: () => { const o = new Float32Array(Math.round(0.75 * SR));
    for (let k = 0; k < 3; k++) mixInto(o, voice(0.06, (t) => 420 - 900 * t, (t, d) => Math.min(1, t / 0.004) * Math.exp(-t * 40), [[650, 200, 1], [1600, 300, 0.6]], { breath: 0.3 }), k * 0.14);
    mixInto(o, voice(0.26, (t) => 480 + 400 * Math.min(1, t / 0.1), att(0.01, 0.1), [[700, 220, 1], [1700, 300, 0.7]], { breath: 0.2, rough: 0.2 }), 0.42); return norm(o); },
  croak: () => { const one = (d, p) => voice(d, () => p, (t, dd) => Math.min(1, t / 0.01, (dd - t) / 0.04) * (0.4 + 0.6 * (Math.sin(2 * Math.PI * 32 * t) > 0 ? 1 : 0.2)), [[520, 150, 1], [1400, 250, 0.5]], { breath: 0.15, rough: 0.5 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(0.5 * SR)), one(0.12, 180), 0), one(0.25, 120), 0.18)); },
  blub: () => { const o = new Float32Array(Math.round(0.4 * SR)); for (let k = 0; k < 3; k++) mixInto(o, tone(300 + k * 120, 900 + k * 200, 0.06, 25), k * 0.1, 0.8); return norm(o); },
  tweet: () => { const o = new Float32Array(Math.round(0.5 * SR)); [0, 0.11, 0.22, 0.33].forEach((at, k) => { const d = k === 3 ? 0.1 : 0.07, n = Math.round(d * SR), c = new Float32Array(n); let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / SR, f = 3300 + 1600 * (t / d) + 300 * Math.sin(2 * Math.PI * 60 * t); ph += (2 * Math.PI * f) / SR; c[i] = (Math.sin(ph) + 0.2 * Math.sin(2 * ph)) * Math.sin(Math.PI * t / d); }
      mixInto(o, c, at, 0.9); }); return norm(o); },
  caw: () => { const one = () => voice(0.3, (t) => 470 - 120 * t, att(0.01, 0.12), [[1000, 180, 1], [1800, 300, 0.8], [2800, 400, 0.4]], { breath: 0.4, rough: 0.8, harm: 50 });
    return norm(mixInto(mixInto(new Float32Array(Math.round(0.8 * SR)), one(), 0), one(), 0.42)); },
  howl: () => voice(2.0, (t) => t < 0.45 ? 380 + 300 * (t / 0.45) : 680 - 220 * ((t - 0.45) / 1.55) ** 1.4, (t, d) => Math.min(1, t / 0.15) * Math.min(1, (d - t) / 0.5) * (1 + 0.04 * Math.sin(2 * Math.PI * 5 * t)),
    [[(t) => 420 + 300 * Math.min(1, t / 0.5), 150, 1], [1100, 250, 0.3]], { breath: 0.04, harm: 6 }),
  // passos dos bichos
  hooves: () => { const o = tone(320 + rnd() * 120, 200, 0.07, 50); const n = bandpass(noise(0.04, (t, d) => 1 - t / d), 600, 3000); return o.map((v, i) => v * 0.8 + (n[i] || 0) * 0.5); },
  paws: () => lowpass(noise(0.05, (t, d) => (1 - t / d) ** 2), 1400),
  flap: () => bandpass(noise(0.09, (t, d) => Math.sin(Math.PI * t / d)), 300, 2200),
};
Object.assign(FX, ANIMAL_FX);
// v7: sons REAIS gravados (Kenney, CC0, em public/sfx-cc0). Se o arquivo existir, troca o sintetizado por uma
// variação aleatória da gravação, com o MESMO pico do sintetizado (a calibração de volume abaixo continua valendo).
{
  const dir = path.join("public", "sfx-cc0"), seq = (p, n, a = 0) => Array.from({ length: n }, (_, i) => `${p}${String(i + a).padStart(3, "0")}`);
  const REAL = { coin: ["handleCoins", "handleCoins2"], step: Array.from({ length: 10 }, (_, i) => `footstep0${i}`), thump: seq("impactPunch_heavy_", 5),
    knock: seq("impactWood_light_", 5), creak: ["creak1", "creak2", "creak3"], clink: seq("impactGlass_light_", 5), tick: ["tick_001", "tick_002", "tick_004"],
    rustle: ["cloth1", "cloth2", "cloth3", "cloth4"], hoof: seq("impactPlank_medium_", 5) };
  const { execFileSync } = await import("node:child_process"), cache = {};
  const load = (n) => { if (n in cache) return cache[n]; const f = path.join(dir, n + ".ogg"); let x = null;
    if (fs.existsSync(f)) try { const b = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", f, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 64 << 20 });
      x = new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice(); } catch { x = null; }
    return (cache[n] = x); };
  const peak = (o) => { let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); return m; };
  let used = 0;
  for (const [k, names] of Object.entries(REAL)) {
    if (!FX[k] || !names.some((n) => load(n))) continue;
    const synth = FX[k], ref = peak(synth()) || 1;
    FX[k] = () => { const ok = names.filter((n) => load(n)); const x = load(ok[Math.floor(rnd() * ok.length)]); const p = peak(x) || 1; return x.map((v) => (v * ref) / p); };
    used++;
  }
  if (used) console.log(`[sound] ${used} efeitos com gravação real (CC0)`);
}

// 2026-11-05 user: effects were too loud -> all about 5 dB lower
const SFXK = 0.4;   // 2026-11-05 user (2nd time): effects still too loud → 0.56 → 0.4
// v3.6: calibrado para picos entre −9 dBFS (estrondo) e −25 dBFS (detalhes), com a voz em torno de −6 dBFS de pico
const GAIN = { whoosh: 0.35 * SFXK, coin: 0.12 * SFXK, pop: 0.12 * SFXK, thump: 0.4 * SFXK, knock: 0.25 * SFXK, tick: 0.18 * SFXK, hoof: 0.22 * SFXK, chatter: 0.12 * SFXK, bite: 0.25 * SFXK, shimmer: 0.12 * SFXK,
  swoosh: 0.3 * SFXK, boom: 0.4 * SFXK, chug: 0.5 * SFXK, whistle: 0.16 * SFXK, hiss: 0.22 * SFXK, step: 0.18 * SFXK, creak: 0.12 * SFXK, twinkle: 0.12 * SFXK, drip: 0.14 * SFXK, crackle: 0.3 * SFXK, clink: 0.09 * SFXK, rustle: 0.12 * SFXK, fuse: 0.12 * SFXK, cine_hit: 0.45 * SFXK, braam: 0.3 * SFXK,
  // v4.1: animais — a voz do bicho é "fala": um pouco mais alta que os detalhes, abaixo dos impactos
  bark: 0.3 * SFXK, yip: 0.26 * SFXK, meow: 0.26 * SFXK, coo: 0.2 * SFXK, squeak: 0.14 * SFXK, neigh: 0.3 * SFXK, moo: 0.34 * SFXK, oink: 0.28 * SFXK, baa: 0.26 * SFXK, bleat: 0.22 * SFXK,
  cluck: 0.22 * SFXK, croak: 0.26 * SFXK, blub: 0.14 * SFXK, tweet: 0.12 * SFXK, caw: 0.24 * SFXK, howl: 0.3 * SFXK, hooves: 0.16 * SFXK, paws: 0.1 * SFXK, flap: 0.14 * SFXK };
// efeitos vão num barramento próprio (não entram na normalização do fundo, então não "somem" nem estouram)
const SL = new Float32Array(N), SR_ = new Float32Array(N);
const addS = (buf, t0, gain = 1, pan = 0) => { const o = Math.round(t0 * SR); const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = 0; i < buf.length && o + i < N; i++) if (o + i >= 0) { SL[o + i] += buf[i] * gl; SR_[o + i] += buf[i] * gr; } };
const fire = (type, t0, gain = 1, pan = 0) => { if (FX[type]) addS(FX[type](), t0, gain * GAIN[type], pan); };

// ---- v3.6: efeitos automáticos a partir do scenes.json ----
const scenesPath = path.join("episodes", ep, "scenes.json");
const SC = fs.existsSync(scenesPath) ? JSON.parse(fs.readFileSync(scenesPath, "utf8")) : null;
const catPath = path.join("src", "scene", "catalog.json");
const CAT = fs.existsSync(catPath) ? JSON.parse(fs.readFileSync(catPath, "utf8")) : null;
const autoLog = [];
// envelope de silêncio (v3.9): zera música, ambiente e efeitos numa janela (a voz continua)
const QUIET = new Float32Array(N).fill(1);
const silence = (t0, t1) => { const r = Math.round(0.08 * SR), i0 = Math.max(0, Math.round(t0 * SR)), i1 = Math.min(N, Math.round(t1 * SR));
  for (let i = Math.max(0, i0 - r); i < Math.min(N, i1 + Math.round(0.03 * SR)); i++) { const k = i < i0 ? 1 - (i - (i0 - r)) / r : i >= i1 ? (i - i1) / Math.round(0.03 * SR) : 0; QUIET[i] = Math.min(QUIET[i], Math.max(0, Math.min(1, k))); } };
if (SC && S.auto !== false) {
  const FAST = new Set(["whip_in", "swoop", "fly_along", "flyover", "rail_run"]);
  const PAN = { left: -0.5, right: 0.5, center: 0, behind: 0, far: 0, track: 0 };
  let prevSet = null, seenLoco = false;
  const order = (SC.scenes || []).slice().sort((x, y) => shotStart(x.shot) - shotStart(y.shot));
  for (const sc of order) {
    const a = shotStart(sc.shot), b = shotEnd(sc.shot), dur = b - a;
    const ev = (type, at, gain = 1, pan = 0) => { if (at < dur + 0.2) { fire(type, a + at, gain, pan); autoLog.push(`${sc.shot}@${at.toFixed(2)} ${type}`); } };
    // transição: troca de cenário ou câmera rápida → um whoosh curto que termina no corte
    if (sc.continue) { /* v7: mesmo plano da anterior, sem corte → sem whoosh */ }
    else if (prevSet !== null && (sc.set !== prevSet || FAST.has(sc.camera?.move))) ev("swoosh", -0.28, sc.set !== prevSet ? 1 : 0.8);
    else if (FAST.has(sc.camera?.move)) ev("swoosh", 0.05, 0.8);
    prevSet = sc.set;
    // v3.9: revelação/susto — silêncio total (trilha, ambiente e efeitos) antes, impacto grave no instante
    if (sc.reveal) { silence(a - (sc.revealGap ?? 0.6), a); ev(sc.revealSound === "braam" ? "braam" : "cine_hit", 0); }
    for (const f of sc.fx || []) {
      const at = f.at ?? 0.3, k = f.strength ?? 1;
      if (f.type === "explosion" || f.type === "shake") silence(a + at - 0.35, a + at);
      if (f.type === "explosion") { ev("boom", at, k); ev("crackle", at + 0.25, 0.7 * k); }
      else if (f.type === "shake") ev("thump", at, k);
      else if (f.type === "flash") ev("pop", at, 0.8);
      else if (f.type === "confetti") { for (let i = 0; i < 4; i++) ev("pop", at + i * 0.11, 0.9); ev("shimmer", at + 0.1, 0.8); }
      else if (f.type === "dust") ev("swoosh", at, 0.5);
      else if (f.type === "sparks") ev("crackle", at, 0.8 * k);
    }
    for (const p of sc.props || []) {
      if (p.type === "locomotive") {
        if (p.moving) { for (let t = 0.1; t < dur; t += 0.27) ev("chug", t, 0.7 + 0.3 * Math.sin(t * 6)); if (!seenLoco) ev("whistle", 0.25); }
        else ev("hiss", 0.4, 0.6);
        seenLoco = true;
      }
      if (p.type === "dynamite") ev("fuse", 0.2);
    }
    // v4.1: animais — a voz no instante pedido ("sound") e passos/asas enquanto se movem
    const ANI = (CAT && CAT.animals && CAT.animals.types) || {};
    (sc.animals || []).forEach((an, i) => {
      // v5: animal do elenco ("who") → tipo da ficha canônica; o gato sorridente mia como gato
      const ty = an.type ?? SC.cast?.[an.who]?.canon?.type;
      const def = ANI[ty === "grincat" ? "cat" : ty]; if (!def) return;
      const pan = an.place === "left" ? -0.45 : an.place === "right" ? 0.45 : (i % 2 ? 0.2 : -0.2);
      const times = an.sound === true ? [0.35] : typeof an.sound === "number" ? [an.sound] : Array.isArray(an.sound) ? an.sound : [];
      const n = Math.min(3, an.count || 1);
      for (const t of times) if (def.sound && def.sound !== "none") for (let c = 0; c < n; c++) ev(def.sound, t + c * 0.17, c ? 0.6 : 1, pan + c * 0.15);
      const clips = def.clips || {};
      const act = an.action && (clips[an.action] || (an.action === "run" && clips.walk)) ? an.action : null;
      const moving = act === "walk" || act === "run" || act === "fly";
      if (moving) {
        const travel = act === "run" ? 1.5 : act === "fly" ? 2.2 : 3.4, t0 = 0.12;
        const step = def.gait === "hooves" ? (act === "run" ? 0.13 : 0.3) : def.gait === "paws" ? (act === "run" ? 0.11 : 0.26) : def.gait === "flap" ? 0.16 : 0;
        const kind = def.gait === "flap" ? "flap" : def.gait;
        if (step && FX[kind]) for (let t = t0; t < Math.min(dur, t0 + travel); t += step) ev(kind, t, 0.7 + 0.3 * Math.sin(t * 9), pan);
      }
    });
    (sc.actors || []).forEach((ac, i) => {
      const pan = PAN[ac.at ?? ""] ?? (i % 2 ? 0.25 : -0.25);
      if (ac.action === "walk_left" || ac.action === "walk_right") { const end = Math.min(2.2, dur * 0.6); for (let t = 0.05; t < end; t += 0.32) ev("step", t, 0.8, pan); }
      if (ac.action === "sit" || ac.sit) ev("creak", 0.15, 1, pan);
      if (ac.action === "crouch") ev("rustle", 0.1, 1, pan);
      if (ac.emotion === "fume") ev("hiss", 0.3, 1, pan);
      if (ac.emotion === "sweat" && a - (globalThis.__lastDrip ?? -99) > 6) { globalThis.__lastDrip = a; ev("drip", 0.45, 0.7, pan); } // v6.6: no máximo uma gota a cada 6 s
      if (ac.emotion === "sparkle") ev("twinkle", 0.2, 1, pan);
      if (ac.prop === "coin") ev("coin", 0.25, 1, pan);
      if (ac.prop === "mug" || ac.prop === "teacup") ev("clink", 0.35, 1, pan);
    });
  }
}
for (const c of S.sfx || []) {
  const t0 = shotStart(c.shot) + (c.at || 0);
  const n = c.repeat || 1;
  for (let k = 0; k < n; k++) addS(FX[c.type](), t0 + k * (c.every || 0.25) + (c.jitter ? rnd() * c.jitter : 0), (c.gain ?? 1) * GAIN[c.type], c.pan || 0);
}

// ---- final mix: voice at a loud, clear level, everything else BED_DB under it, soft limiter ----
const readWav = (f) => { const b = fs.readFileSync(f); let o = 12, fmt = null, data = null;
  while (o < b.length - 8) { const id = b.toString("ascii", o, o + 4), sz = b.readUInt32LE(o + 4); if (id === "fmt ") fmt = { ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12) }; if (id === "data") data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz % 2); }
  const n = data.length / 2 / fmt.ch, x = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let c = 0; c < fmt.ch; c++) v += data.readInt16LE((i * fmt.ch + c) * 2); x[i] = v / fmt.ch / 32768; } return { x, sr: fmt.sr }; };
const V = readWav(path.join("public", ep, "voice.wav"));
const vox = new Float32Array(N); for (let i = 0; i < N; i++) { const p = (i * V.sr) / SR, j = Math.floor(p), f = p - j; vox[i] = j + 1 < V.x.length ? V.x[j] * (1 - f) + V.x[j + 1] * f : 0; }
const med = (a) => { const F = Math.round(SR * 0.05), d = []; for (let i = 0; i + F <= a.length; i += F) { let s = 0; for (let j = 0; j < F; j++) s += a[i + j] ** 2; const db = 10 * Math.log10(s / F + 1e-12); if (db > -50) d.push(db); } d.sort((a, b) => a - b); return d[Math.floor(d.length / 2)] ?? -60; };
// fundo = música + ambiente; a normalização usa só ele (efeitos têm barramento próprio)
const bedMono = new Float32Array(N); for (let i = 0; i < N; i++) bedMono[i] = (L[i] + R[i] + MUSIC.L[i] + MUSIC.R[i]) / 2;
const vg = 10 ** ((-17 - med(vox)) / 20), bg = 10 ** ((-17 - (S.bedDb ?? 13) - med(bedMono)) / 20);
// v3.6: ducking — a música abaixa até DUCK dB enquanto há voz (ataque 60 ms, retorno 350 ms) e volta nas pausas
// v6.6b: trilha 13 dB sob a voz e abaixa mais 6 dB enquanto ela fala (a v6.6 deixou a trilha alta demais)
const DUCK = S.duckDb ?? 6;
const duck = new Float32Array(N); { const aA = 1 - Math.exp(-1 / (0.06 * SR)), aR = 1 - Math.exp(-1 / (0.35 * SR)); let env = 0, gate = 10 ** (-38 / 20) / vg;
  for (let i = 0; i < N; i++) { const v = Math.abs(vox[i]) > gate ? 1 : 0; env += (v > env ? aA : aR) * (v - env); duck[i] = 10 ** ((-DUCK * Math.min(1, env * 1.4)) / 20); } }
// efeitos: ganho fixo (picos entre −9 e −26 dBFS conforme o tipo), independente do volume da voz gravada
const sg = 1.6 * (S.sfxLevel ?? 1);
// v8.5 (pedido do usuário): SÓ A VOZ — sem efeitos, ambiente nem música, a não ser que o sound.json peça "efeitos": true
const so = S.efeitos === true ? 1 : 0;
// v71z (pedido do usuário): MÚSICA BEM LEVE de fundo mesmo sem efeitos — 18 dB abaixo da voz e abaixa mais 8 dB enquanto ela fala.
// Desliga com "musica": false no sound.json. A trilha é gerada aqui (notas sintetizadas), sem direitos de terceiros.
const mo = so ? 0 : S.musica === false && !BOLA ? 0 : 1; // v72u: na aba 2D o piano é obrigatório
const musMono = new Float32Array(N); for (let i = 0; i < N; i++) musMono[i] = (MUSIC.L[i] + MUSIC.R[i]) / 2;
// v72u: ARISE_SO_PIANO=1 gera só a trilha (amostras do acervo para o usuário ouvir)
const SO_PIANO = process.env.ARISE_SO_PIANO === "1";
const bgm = SO_PIANO ? 10 ** ((-19 - med(musMono)) / 20) : mo ? 10 ** ((-17 - (S.musicaDb ?? (MOOD === "piano" ? 21 : 18)) - med(musMono)) / 20) : 0;
const duckM = new Float32Array(N); { const aA = 1 - Math.exp(-1 / (0.06 * SR)), aR = 1 - Math.exp(-1 / (0.4 * SR)); let env = 0, gate = 10 ** (-38 / 20) / vg;
  for (let i = 0; i < N; i++) { const v = Math.abs(vox[i]) > gate ? 1 : 0; env += (v > env ? aA : aR) * (v - env); duckM[i] = 10 ** ((-8 * Math.min(1, env * 1.4)) / 20); } }
const ML = new Float32Array(N), MR = new Float32Array(N);
const lim = (v) => (Math.abs(v) < 0.7 ? v : Math.sign(v) * (0.7 + 0.28 * Math.tanh((Math.abs(v) - 0.7) / 0.28)));
for (let i = 0; i < N; i++) {
  const q = QUIET[i];
  if (SO_PIANO) { ML[i] = lim(MUSIC.L[i] * bgm); MR[i] = lim(MUSIC.R[i] * bgm); continue; }
  ML[i] = lim(vox[i] * vg + ((L[i] + MUSIC.L[i] * duck[i]) * bg * q + SL[i] * sg * q) * so + MUSIC.L[i] * duckM[i] * bgm * mo);
  MR[i] = lim(vox[i] * vg + ((R[i] + MUSIC.R[i] * duck[i]) * bg * q + SR_[i] * sg * q) * so + MUSIC.R[i] * duckM[i] * bgm * mo);
}
if (autoLog.length) console.log("efeitos automáticos:", autoLog.join(", "));
const wr = (f, A, B) => { const b = Buffer.alloc(44 + N * 4); b.write("RIFF", 0); b.writeUInt32LE(36 + N * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, A[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, B[i])) * 32767), 46 + i * 4); } fs.writeFileSync(f, b); };
wr(path.join("public", ep, "mix.wav.arise-tmp"), ML, MR);
fs.renameSync(path.join("public", ep, "mix.wav.arise-tmp"), path.join("public", ep, "mix.wav"));
console.log("mix.wav: voice at -17 dB, bed", S.bedDb ?? 13, "dB under");

// ---- write the bed on its own (peak-safe) ----
for (let i = 0; i < N; i++) { const q = QUIET[i] * so; L[i] = (L[i] + MUSIC.L[i] * duck[i] + SL[i] * (sg / Math.max(bg, 1e-9))) * q; R[i] = (R[i] + MUSIC.R[i] * duck[i] + SR_[i] * (sg / Math.max(bg, 1e-9))) * q; }
let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
const k = pk > 0.95 ? 0.95 / pk : 1;
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * k)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * k)) * 32767), 46 + i * 4); }
fs.mkdirSync(path.join("public", ep), { recursive: true });
fs.writeFileSync(path.join("public", ep, "bed.wav.arise-tmp"), buf);
fs.renameSync(path.join("public", ep, "bed.wav.arise-tmp"), path.join("public", ep, "bed.wav"));
console.log("bed.wav", total.toFixed(1) + "s", "peak scale", k.toFixed(2));
