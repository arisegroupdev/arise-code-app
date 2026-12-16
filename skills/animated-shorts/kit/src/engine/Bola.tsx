// v9b (aba 2D): boneco 2D "cabeça de bola" desenhado POR CÓDIGO dentro do cenário 3D.
// Qualidade de desenho animado: cabeça levemente oval e torta com sombra suave (volume), olhos pequenos com
// pálpebra grossa, sobrancelhas em pincelada (afinam nas pontas), bocas grandes com dentes e língua,
// roupas com forma, gola/lapela, sombra de um lado e brilho, botões com reflexo, mãos pretas, chapéus com sombra.
// Personagens NOSSOS (não copiar personagens de outros canais — só o estilo).
import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LAYER_CHAR, type V3 } from "./Stage";

export type BolaHat = "none" | "beanie" | "tricorne" | "bandana" | "cap" | "chef" | "straw" | "top" | "cowboy" | "crown" | "helmet" | "bow";
export type BolaSpec = {
  shirt: string; stripes?: string; coat?: boolean; buttons?: string; collar?: string; belt?: string; apron?: boolean;
  hat?: BolaHat; hatColor?: string; feather?: string;
  hair?: string; hairStyle?: "none" | "tuft" | "long" | "spiky" | "curly" | "bun" | "ponytail" | "fringe";
  moustache?: boolean; beard?: boolean; glasses?: boolean;
  tie?: string; scarf?: string; dress?: boolean; lashes?: boolean; freckles?: boolean; blush?: boolean;
  pants?: string; height?: number;
  tilt?: number; // inclinação da cabeça (rad) — um pouco torta dá personalidade
  // v73a: personagem que NÃO é gente — objeto com rosto (item da lista ou "adesivo:<id>") ou bicho desenhado
  tipo?: "pessoa" | "objeto" | "bicho"; objeto?: string; bicho?: BolaBicho; pronto?: boolean;
};
export const BICHOS_2D = ["gato", "cachorro", "rato", "porco", "vaca", "galinha", "passaro", "peixe"] as const;
export type BolaBicho = (typeof BICHOS_2D)[number];
const COR_BICHO: Record<BolaBicho, [string, string]> = { gato: ["#f0a34a", "#c46a1c"], cachorro: ["#c8915a", "#7a4f2a"], rato: ["#a7a9b2", "#f3a6b4"], porco: ["#f7aebf", "#e07d96"], vaca: ["#fafafa", "#2a2a2a"], galinha: ["#fbfaf5", "#e2362f"], passaro: ["#4aa3e8", "#f6c23a"], peixe: ["#f28a2e", "#ffffff"] };
export type BolaFace = "normal" | "deboche" | "raiva" | "susto" | "risada" | "triste";
export type BolaArm = "down" | "point" | "up" | "hips" | "wave" | "shrug" | "think" | "head" | "facepalm" | "cross" | "clap" | "cheer";
export type BolaPose = { face?: BolaFace; armL?: BolaArm; armR?: BolaArm; talk?: number; look?: number; sweat?: boolean; vein?: boolean; segura?: string; mao?: "esquerda" | "direita"; t: number;
  antesL?: BolaArm; antesR?: BolaArm; troca?: number; beat?: number; // v73f: pose anterior, avanço 0..1 da troca e marcação da voz
  mudou?: number; reage?: number }; // v74: segundos desde a própria troca de cara/gesto e desde a troca de quem está ao lado
// v72f: objetos que o boneco SEGURA, desenhados no mesmo traço dele (a história aparece: rega, colhe, fotografa...)
export const ITENS_2D = ["regador", "regando", "cesta", "cesta_cheia", "camera", "celular", "pa", "muda", "alface", "cenoura", "flor", "livro", "xicara", "moeda", "carta", "guarda_chuva", "mangueira", "saco_dinheiro", "chave", "faca", "martelo", "placa", "lampada", "ventilador"] as const;
const PENDURA = new Set(["regador", "regando", "cesta", "cesta_cheia", "saco_dinheiro", "mangueira", "martelo", "pa"]);

const INK = "#151515";
const W = 768, H = 1024, SCALE = 2; // desenho em 2× para ficar nítido
type G = CanvasRenderingContext2D;

// ---------- utilidades ----------
const hex = (c: string) => { const rgb = c.match(/rgb\((\d+),(\d+),(\d+)\)/); if (rgb) return [+rgb[1], +rgb[2], +rgb[3]]; const m = c.replace("#", ""); const n = parseInt(m.length === 3 ? m.split("").map((x) => x + x).join("") : m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shade = (c: string, k: number) => { const [r, g, b] = hex(c); const f = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); return `rgb(${f(r)},${f(g)},${f(b)})`; };
const line = (g: G, w = 9, color = INK) => { g.lineWidth = w; g.strokeStyle = color; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(); };
const oval = (g: G, x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); };
const vgrad = (g: G, y0: number, y1: number, c: string, light = 0.25, dark = -0.25) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, shade(c, light)); gr.addColorStop(0.5, shade(c, 0)); gr.addColorStop(1, shade(c, dark)); return gr; };

/** Pincelada: curva com espessura que afina nas pontas (sobrancelhas, bigode, pálpebras). */
function brush(g: G, x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, thick: number, color = INK) {
  const N = 16, L: number[][] = [], R: number[][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * x1 + 2 * u * t * cx + t * t * x2, y = u * u * y1 + 2 * u * t * cy + t * t * y2;
    const dx = 2 * u * (cx - x1) + 2 * t * (x2 - cx), dy = 2 * u * (cy - y1) + 2 * t * (y2 - cy); const d = Math.hypot(dx, dy) || 1;
    const w = thick * (0.28 + 0.72 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.92 + 0.04)))) / 2;
    L.push([x - (dy / d) * w, y + (dx / d) * w]); R.push([x + (dy / d) * w, y - (dx / d) * w]);
  }
  g.beginPath(); g.moveTo(L[0][0], L[0][1]); for (const p of L) g.lineTo(p[0], p[1]); for (const p of R.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fillStyle = color; g.fill();
}

// ---------- rosto (coordenadas locais: centro da cabeça = 0,0) ----------
type EyeCfg = { rx: number; ry: number; lid: number; tilt: number; pupil: number; py: number };
const EYES: Record<Exclude<BolaFace, "risada">, EyeCfg> = {
  normal: { rx: 29, ry: 27, lid: 0.3, tilt: 0.05, pupil: 12, py: 3 },
  deboche: { rx: 30, ry: 26, lid: 0.56, tilt: -0.1, pupil: 12, py: 7 },
  raiva: { rx: 29, ry: 25, lid: 0.42, tilt: 0.42, pupil: 9, py: 4 },
  susto: { rx: 36, ry: 40, lid: 0, tilt: 0, pupil: 8, py: 0 },
  triste: { rx: 29, ry: 27, lid: 0.34, tilt: -0.34, pupil: 9, py: 6 },
};
const SKIN = "#f4f5f7";

function eye(g: G, s: -1 | 1, face: BolaFace, look: number, blink: boolean, lashes = false) {
  const x = s * 58, y = -18;
  if (face === "risada") { g.beginPath(); g.moveTo(x - 30, y + 10); g.quadraticCurveTo(x, y - 26, x + 30, y + 10); line(g, 10); return; }
  const c = EYES[face];
  if (blink) { brush(g, x - 32, y + 2, x, y + 12, x + 32, y + 2, 11); return; }
  oval(g, x, y, c.rx, c.ry); g.fillStyle = "#ffffff"; g.fill();
  const px = x + look * 12 + (face === "raiva" ? -s * 4 : 0), py = y + c.py;
  oval(g, px, py, c.pupil, c.pupil * 1.08); g.fillStyle = INK; g.fill();
  oval(g, px - c.pupil * 0.35, py - c.pupil * 0.4, c.pupil * 0.28, c.pupil * 0.28); g.fillStyle = "#ffffff"; g.fill();
  // pálpebra: raiva = desce para o meio; triste = sobe no meio
  if (c.lid > 0) {
    const ly = y - c.ry + c.ry * 2 * c.lid;
    const inner = ly + c.tilt * c.rx, outer = ly - c.tilt * c.rx; // lado de dentro (perto do nariz) x lado de fora
    const yl = s < 0 ? outer : inner, yr = s < 0 ? inner : outer;
    g.save(); oval(g, x, y, c.rx, c.ry); g.clip();
    g.beginPath(); g.moveTo(x - c.rx - 4, y - c.ry - 4); g.lineTo(x + c.rx + 4, y - c.ry - 4); g.lineTo(x + c.rx + 4, yr); g.lineTo(x - c.rx - 4, yl); g.closePath();
    g.fillStyle = SKIN; g.fill(); g.restore();
    brush(g, x - c.rx - 2, yl, x, (yl + yr) / 2 - 3, x + c.rx + 2, yr, 9);
  }
  oval(g, x, y, c.rx, c.ry); line(g, 5.5);
  if (lashes) for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + s * (0.7 + i * 0.32); const ex = x + Math.cos(a) * c.rx, ey = y + Math.sin(a) * c.ry; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a) * 15, ey + Math.sin(a) * 15 - 3); line(g, 5); }
}

function brows(g: G, face: BolaFace) {
  const B: Record<BolaFace, [number, number, number, number, number, number, number]> = {
    // x1,y1 (fora), cx,cy, x2,y2 (dentro), espessura — lado esquerdo; o direito é espelhado
    normal: [-96, -66, -62, -82, -28, -70, 15],
    deboche: [-94, -60, -60, -64, -26, -60, 15],
    raiva: [-100, -84, -62, -74, -22, -50, 18],
    susto: [-94, -92, -60, -112, -28, -98, 15],
    risada: [-94, -80, -60, -96, -28, -86, 15],
    triste: [-96, -60, -62, -70, -24, -86, 15],
  };
  const [x1, y1, cx, cy, x2, y2, t] = B[face];
  brush(g, x1, y1, cx, cy, x2, y2, t);
  if (face === "deboche") brush(g, 26, -86, 60, -104, 96, -82, t);
  else brush(g, -x1, y1, -cx, cy, -x2, y2, t);
}

function mouth(g: G, face: BolaFace, open: number) {
  const my = 86;
  const inside = "#5c1119", tongue = "#e5677a";
  const openShape = (w: number, h: number, y = my, skew = 0) => {
    const path = () => { g.beginPath(); g.moveTo(-w, y + skew); g.bezierCurveTo(-w * 0.5, y - h * 0.12, w * 0.5, y - h * 0.12, w, y - skew); g.bezierCurveTo(w * 0.95, y + h * 0.9, w * 0.4, y + h, 0, y + h); g.bezierCurveTo(-w * 0.4, y + h, -w * 0.95, y + h * 0.9, -w, y + skew); g.closePath(); };
    path(); g.fillStyle = inside; g.fill();
    g.save(); path(); g.clip();
    oval(g, w * 0.08, y + h * 1.0, w * 0.62, h * 0.42); g.fillStyle = tongue; g.fill();
    oval(g, w * 0.08 - w * 0.2, y + h * 0.86, w * 0.16, h * 0.08); g.fillStyle = "#f59aa6"; g.fill();
    g.fillStyle = "#ffffff"; g.fillRect(-w, y - h * 0.3, w * 2, h * 0.28 + 4);
    g.restore();
    path(); line(g, 8);
  };
  // v71z: quem NÃO está falando fica de boca fechada (antes risada/susto ficavam abertas e pareciam falar com a voz dos outros)
  if (face === "risada") { if (open > 0.12) return openShape(70 + open * 34, 30 + open * 88, 58); g.beginPath(); g.moveTo(-70, my - 14); g.quadraticCurveTo(0, my + 44, 70, my - 14); line(g, 10); return; }
  if (face === "raiva") return openShape(80, 66 + open * 24, 70, 10);
  if (face === "susto") { const h = 8 + open * 38; oval(g, 0, my + 14, 14 + open * 12, h / 2 + 6); g.fillStyle = inside; g.fill(); g.save(); g.clip(); oval(g, 0, my + 34, 16, 10); g.fillStyle = tongue; g.fill(); g.restore(); oval(g, 0, my + 14, 14 + open * 12, h / 2 + 6); line(g, 7); return; }
  if (open > 0.12) return openShape(30 + open * 18, 16 + open * 46);
  if (face === "deboche") { brush(g, -38, my + 8, 4, my + 16, 42, my - 10, 9); return; }
  if (face === "triste") { brush(g, -34, my + 16, 0, my - 4, 34, my + 16, 9); return; }
  brush(g, -32, my + 2, 0, my + 18, 32, my + 2, 9);
}

// ---------- chapéus (x0 = centro, top = topo da cabeça) ----------
function hat(g: G, spec: BolaSpec, top: number) {
  const c = spec.hatColor ?? "#2a2a33";
  switch (spec.hat) {
    case "beanie": {
      const dome = () => { g.beginPath(); g.moveTo(-176, top + 112); g.bezierCurveTo(-178, top - 20, -80, top - 58, 0, top - 58); g.bezierCurveTo(80, top - 58, 178, top - 20, 176, top + 112); g.closePath(); };
      dome(); g.fillStyle = vgrad(g, top - 58, top + 112, c, 0.18, -0.2); g.fill();
      g.save(); dome(); g.clip(); g.fillStyle = shade(c, -0.22); g.beginPath(); g.ellipse(120, top + 60, 90, 140, 0.2, 0, Math.PI * 2); g.fill(); g.restore();
      dome(); line(g, 9);
      g.beginPath(); g.roundRect(-182, top + 72, 364, 56, 22); g.fillStyle = vgrad(g, top + 72, top + 128, shade(c, -0.06), 0.15, -0.25); g.fill(); line(g, 8);
      for (let x = -160; x <= 160; x += 22) { g.beginPath(); g.moveTo(x, top + 80); g.lineTo(x + 2, top + 120); line(g, 3, shade(c, -0.35)); }
      oval(g, 0, top - 66, 30, 26); g.fillStyle = vgrad(g, top - 92, top - 40, spec.feather ?? "#ffffff", 0.2, -0.25); g.fill(); line(g, 7);
      break;
    }
    case "tricorne": {
      const brim = () => { g.beginPath(); g.moveTo(-236, top + 66); g.bezierCurveTo(-200, top - 40, -120, top - 120, -20, top - 92); g.bezierCurveTo(60, top - 130, 190, top - 70, 236, top + 66); g.bezierCurveTo(120, top + 16, -120, top + 16, -236, top + 66); g.closePath(); };
      brim(); g.fillStyle = vgrad(g, top - 130, top + 66, c, 0.22, -0.3); g.fill();
      g.save(); brim(); g.clip(); g.fillStyle = shade(c, 0.12); g.beginPath(); g.ellipse(-90, top - 30, 120, 50, -0.3, 0, Math.PI * 2); g.fill(); g.restore();
      brim(); line(g, 9);
      g.beginPath(); g.moveTo(-200, top + 50); g.bezierCurveTo(-100, top + 4, 100, top + 4, 200, top + 50); line(g, 9, "#d6a531");
      if (spec.feather) {
        g.beginPath(); g.moveTo(60, top - 70); g.bezierCurveTo(140, top - 210, 250, top - 190, 290, top - 150); g.bezierCurveTo(220, top - 140, 150, top - 90, 60, top - 70); g.closePath();
        g.fillStyle = vgrad(g, top - 210, top - 70, spec.feather, 0.2, -0.2); g.fill(); line(g, 6);
        g.beginPath(); g.moveTo(70, top - 76); g.quadraticCurveTo(180, top - 160, 282, top - 150); line(g, 3, shade(spec.feather, -0.35));
      }
      break;
    }
    case "bandana": {
      const b = () => { g.beginPath(); g.moveTo(-180, top + 118); g.bezierCurveTo(-180, top - 20, -60, top - 30, 0, top - 30); g.bezierCurveTo(60, top - 30, 180, top - 20, 180, top + 118); g.bezierCurveTo(60, top + 70, -60, top + 70, -180, top + 118); g.closePath(); };
      b(); g.fillStyle = vgrad(g, top - 30, top + 118, c, 0.2, -0.25); g.fill();
      g.save(); b(); g.clip(); g.fillStyle = "rgba(255,255,255,0.8)"; for (let i = 0; i < 9; i++) { oval(g, -150 + (i % 5) * 75 + (i > 4 ? 36 : 0), top + 10 + (i > 4 ? 50 : 0), 9, 9); g.fill(); } g.restore();
      b(); line(g, 9);
      g.beginPath(); g.moveTo(170, top + 96); g.quadraticCurveTo(230, top + 90, 250, top + 150); g.quadraticCurveTo(210, top + 130, 172, top + 116); g.closePath(); g.fillStyle = shade(c, -0.15); g.fill(); line(g, 7);
      break;
    }
    case "cap": {
      const d = () => { g.beginPath(); g.moveTo(-170, top + 90); g.bezierCurveTo(-170, top - 40, 170, top - 40, 172, top + 90); g.closePath(); };
      d(); g.fillStyle = vgrad(g, top - 40, top + 90, c); g.fill(); d(); line(g, 9);
      g.beginPath(); g.moveTo(40, top + 86); g.quadraticCurveTo(200, top + 64, 262, top + 104); g.quadraticCurveTo(160, top + 112, 40, top + 106); g.closePath(); g.fillStyle = shade(c, -0.25); g.fill(); line(g, 8);
      break;
    }
    case "straw": {
      const sc = spec.hatColor ?? "#e2c06a";
      oval(g, 0, top + 74, 260, 50); g.fillStyle = vgrad(g, top + 24, top + 124, sc, 0.2, -0.3); g.fill(); line(g, 9);
      const crown = () => { g.beginPath(); g.moveTo(-132, top + 74); g.bezierCurveTo(-136, top - 60, 136, top - 60, 132, top + 74); g.closePath(); };
      crown(); g.fillStyle = vgrad(g, top - 60, top + 74, sc); g.fill(); crown(); line(g, 9);
      g.beginPath(); g.rect(-132, top + 34, 264, 30); g.fillStyle = spec.feather ?? "#b5292e"; g.fill(); line(g, 6);
      break;
    }
    case "chef": {
      for (const [x, y, r] of [[-96, -20, 74], [96, -20, 74], [0, -66, 90]] as const) { oval(g, x, top + y, r, r * 0.86); g.fillStyle = vgrad(g, top + y - r, top + y + r, "#f4f4f4", 0.4, -0.12); g.fill(); line(g, 8); }
      g.beginPath(); g.roundRect(-140, top + 6, 280, 96, 10); g.fillStyle = vgrad(g, top + 6, top + 102, "#f0f0f0", 0.4, -0.15); g.fill(); line(g, 8);
      for (const x of [-70, 0, 70]) { g.beginPath(); g.moveTo(x, top + 20); g.lineTo(x, top + 92); line(g, 3, "#c7cbd1"); }
      break;
    }
    case "top": { // cartola
      oval(g, 0, top + 62, 210, 34); g.fillStyle = vgrad(g, top + 28, top + 96, c, 0.15, -0.3); g.fill(); line(g, 9);
      const cr = () => { g.beginPath(); g.moveTo(-124, top + 60); g.lineTo(-132, top - 190); g.quadraticCurveTo(0, top - 214, 132, top - 190); g.lineTo(124, top + 60); g.quadraticCurveTo(0, top + 80, -124, top + 60); g.closePath(); };
      cr(); g.fillStyle = vgrad(g, top - 200, top + 60, c, 0.18, -0.25); g.fill();
      g.save(); cr(); g.clip(); g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(-100, top - 200, 34, 260); g.fillStyle = spec.feather ?? "#8e1b24"; g.fillRect(-140, top + 4, 280, 34); g.restore();
      cr(); line(g, 9); break;
    }
    case "cowboy": {
      const br = () => { g.beginPath(); g.moveTo(-260, top + 20); g.bezierCurveTo(-200, top + 110, 200, top + 110, 260, top + 20); g.bezierCurveTo(200, top + 60, -200, top + 60, -260, top + 20); g.closePath(); };
      const cr = () => { g.beginPath(); g.moveTo(-130, top + 60); g.bezierCurveTo(-150, top - 60, -100, top - 120, -40, top - 96); g.quadraticCurveTo(0, top - 70, 40, top - 96); g.bezierCurveTo(100, top - 120, 150, top - 60, 130, top + 60); g.closePath(); };
      cr(); g.fillStyle = vgrad(g, top - 120, top + 60, c, 0.2, -0.25); g.fill(); cr(); line(g, 9);
      g.beginPath(); g.moveTo(-134, top + 30); g.quadraticCurveTo(0, top + 50, 134, top + 30); line(g, 16, shade(c, -0.45));
      br(); g.fillStyle = vgrad(g, top + 10, top + 100, c, 0.12, -0.3); g.fill(); br(); line(g, 9); break;
    }
    case "crown": {
      const cw = () => { g.beginPath(); g.moveTo(-120, top + 60); g.lineTo(-136, top - 70); g.lineTo(-70, top - 10); g.lineTo(0, top - 96); g.lineTo(70, top - 10); g.lineTo(136, top - 70); g.lineTo(120, top + 60); g.quadraticCurveTo(0, top + 80, -120, top + 60); g.closePath(); };
      cw(); g.fillStyle = vgrad(g, top - 96, top + 70, "#f2c232", 0.35, -0.3); g.fill(); cw(); line(g, 8);
      for (const [x, y, col] of [[-136, -70, "#d8262e"], [0, -96, "#2b63c9"], [136, -70, "#d8262e"], [0, 34, spec.feather ?? "#2f9e5a"]] as const) { oval(g, x, top + y, 14, 14); g.fillStyle = col; g.fill(); line(g, 5); oval(g, x - 4, top + y - 4, 4, 4); g.fillStyle = "#fff"; g.fill(); }
      break;
    }
    case "helmet": { // capacete de mineiro com lanterna
      const hc = spec.hatColor ?? "#f2c232";
      const d = () => { g.beginPath(); g.moveTo(-186, top + 96); g.bezierCurveTo(-190, top - 60, 190, top - 60, 186, top + 96); g.closePath(); };
      d(); g.fillStyle = vgrad(g, top - 60, top + 96, hc, 0.3, -0.25); g.fill();
      g.save(); d(); g.clip(); g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.ellipse(-80, top - 2, 30, 60, -0.5, 0, Math.PI * 2); g.fill(); g.restore();
      d(); line(g, 9);
      g.beginPath(); g.roundRect(-210, top + 80, 420, 30, 14); g.fillStyle = shade(hc, -0.15); g.fill(); line(g, 8);
      g.beginPath(); g.roundRect(-46, top - 4, 92, 70, 16); g.fillStyle = "#3a3a40"; g.fill(); line(g, 7);
      oval(g, 0, top + 30, 28, 26); g.fillStyle = "#fff6c2"; g.fill(); line(g, 6); break;
    }
    case "bow": { // laço no cabelo
      const bc = spec.hatColor ?? "#e0457b"; g.save(); g.translate(96, top + 34); g.rotate(0.35);
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(sx * 40, -60, sx * 96, -40, sx * 86, 0); g.bezierCurveTo(sx * 96, 40, sx * 40, 60, 0, 0); g.closePath(); g.fillStyle = vgrad(g, -50, 50, bc, 0.25, -0.2); g.fill(); line(g, 7); }
      oval(g, 0, 0, 20, 22); g.fillStyle = shade(bc, -0.1); g.fill(); line(g, 7); g.restore(); break;
    }
    default: break;
  }
}

// ---------- braços e mãos ----------
function item(g: G, kind: string, x: number, y: number, s: -1 | 1, t: number) {
  const fillL = (c: string, y0: number, y1: number, w = 7) => { g.fillStyle = vgrad(g, y0, y1, c, 0.3, -0.3); g.fill(); line(g, w); };
  g.save(); g.translate(x, y);
  switch (kind) {
    case "regador": case "regando": {
      g.save(); g.translate(s * 30, 64);
      g.beginPath(); g.moveTo(s * 40, -20); g.lineTo(s * 118, -78); g.lineTo(s * 128, -66); g.lineTo(s * 50, 4); g.closePath(); fillL("#3f9a5a", -80, 4, 6);
      g.beginPath(); g.roundRect(-52, -46, 104, 92, 18); fillL("#49b36a", -46, 46);
      g.beginPath(); g.arc(-s * 6, -46, 40, Math.PI * 1.05, Math.PI * 1.95); line(g, 12); g.beginPath(); g.arc(-s * 6, -46, 40, Math.PI * 1.05, Math.PI * 1.95); line(g, 5, "#49b36a");
      oval(g, s * 126, -74, 12, 8, s * -0.6); fillL("#2f7a46", -82, -66, 5);
      if (kind === "regando") for (let i = 0; i < 9; i++) { const k = ((t * 2.2 + i / 9) % 1); const dx = s * (132 + i % 3 * 10 + k * 40), dy = -60 + k * 260; oval(g, dx, dy, 7, 11); g.fillStyle = "#6fc3ff"; g.fill(); line(g, 3, "#2a6fb0"); }
      g.restore(); break; }
    case "cesta": case "cesta_cheia": {
      g.save(); g.translate(s * 20, 80);
      if (kind === "cesta_cheia") for (const [ox, c] of [[-40, "#6fbf3a"], [0, "#e8452c"], [40, "#f08a1c"], [-18, "#8bd14a"], [22, "#6fbf3a"]] as [number, string][]) { oval(g, ox, -44 - Math.abs(ox) * 0.2, 26, 24); fillL(c, -70, -20, 5); }
      g.beginPath(); g.arc(0, -30, 70, Math.PI * 1.08, Math.PI * 1.92); line(g, 13); g.beginPath(); g.arc(0, -30, 70, Math.PI * 1.08, Math.PI * 1.92); line(g, 6, "#c08a4a");
      g.beginPath(); g.moveTo(-80, -30); g.lineTo(80, -30); g.lineTo(62, 46); g.lineTo(-62, 46); g.closePath(); fillL("#c98b45", -30, 46);
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 28, -28); g.lineTo(i * 22, 44); line(g, 3, "#8a5a28"); }
      g.restore(); break; }
    case "camera": { g.beginPath(); g.roundRect(-58, -78, 116, 76, 14); fillL("#3a3d44", -78, -2); oval(g, 0, -40, 26, 26); fillL("#8fb6d8", -66, -14, 6); oval(g, -8, -48, 7, 7); g.fillStyle = "#fff"; g.fill(); g.beginPath(); g.roundRect(-46, -92, 30, 16, 5); fillL("#2a2c31", -92, -76, 5); break; }
    case "celular": { g.beginPath(); g.roundRect(-30, -116, 60, 110, 12); fillL("#2b2e35", -116, -6); g.beginPath(); g.roundRect(-22, -104, 44, 84, 6); g.fillStyle = "#7fd0ff"; g.fill(); break; }
    case "pa": { g.save(); g.translate(s * 10, 40); g.beginPath(); g.moveTo(0, -120); g.lineTo(0, 150); line(g, 16); g.beginPath(); g.moveTo(0, -120); g.lineTo(0, 150); line(g, 8, "#b0773c"); g.beginPath(); g.moveTo(-34, 150); g.lineTo(34, 150); g.quadraticCurveTo(30, 230, 0, 250); g.quadraticCurveTo(-30, 230, -34, 150); fillL("#9aa3ad", 150, 250); g.restore(); break; }
    case "muda": case "flor": { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 8, -60, 0, -110); line(g, 9); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 8, -60, 0, -110); line(g, 4, "#3c9a3c");
      if (kind === "flor") { for (let i = 0; i < 6; i++) { oval(g, Math.cos(i) * 26, -120 + Math.sin(i) * 26, 18, 13, i); fillL("#ff7aa8", -146, -94, 5); } oval(g, 0, -120, 14, 14); fillL("#ffd23f", -134, -106, 5); }
      else { oval(g, -26, -84, 30, 15, -0.5); fillL("#5cc04a", -100, -68, 6); oval(g, 26, -100, 30, 15, 0.5); fillL("#6fd05a", -116, -84, 6); oval(g, 0, 10, 30, 18); fillL("#6b4a2b", -8, 28, 6); }
      break; }
    case "alface": { for (const [ox, oy, r] of [[-30, -40, 40], [30, -40, 40], [0, -70, 44], [0, -30, 46]] as [number, number, number][]) { oval(g, ox, oy, r, r * 0.85); fillL("#79c94a", oy - r, oy + r, 6); } break; }
    case "cenoura": { g.beginPath(); g.moveTo(-22, -20); g.lineTo(22, -20); g.lineTo(0, 110); g.closePath(); fillL("#f07a1c", -20, 110); for (const a of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo(0, -20); g.lineTo(Math.sin(a) * 60, -20 - Math.cos(a) * 70); line(g, 12); g.beginPath(); g.moveTo(0, -20); g.lineTo(Math.sin(a) * 60, -20 - Math.cos(a) * 70); line(g, 6, "#4caf3a"); } break; }
    case "livro": { g.beginPath(); g.roundRect(-56, -96, 112, 84, 8); fillL("#c0392b", -96, -12); g.beginPath(); g.moveTo(0, -96); g.lineTo(0, -12); line(g, 5); break; }
    case "xicara": { g.beginPath(); g.moveTo(-36, -80); g.lineTo(36, -80); g.lineTo(28, -10); g.lineTo(-28, -10); g.closePath(); fillL("#f4f1ea", -80, -10); g.beginPath(); g.arc(s * 40, -50, 16, -1.4, 1.4); line(g, 8); for (const ox of [-12, 10]) { g.beginPath(); g.moveTo(ox, -92); g.quadraticCurveTo(ox + 12 * Math.sin(t * 3), -116, ox, -140); line(g, 4, "#bbb"); } break; }
    case "moeda": { oval(g, 0, -50, 34, 34); fillL("#f2c230", -84, -16); oval(g, 0, -50, 20, 20); line(g, 4, "#b8860b"); break; }
    case "carta": { g.beginPath(); g.roundRect(-60, -92, 120, 80, 6); fillL("#f7f2e2", -92, -12); g.beginPath(); g.moveTo(-60, -92); g.lineTo(0, -48); g.lineTo(60, -92); line(g, 5); break; }
    case "guarda_chuva": { // v72i: braço para cima e cabo curto: a cobertura fica ACIMA da cabeça (antes ficava escondida atrás dela)
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 20, -200); line(g, 9); g.beginPath(); g.arc(-s * 20, -200, 140, Math.PI, 0); g.closePath(); fillL("#2f6fd0", -340, -200);
      for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(-s * 20, -340); g.quadraticCurveTo(-s * 20 + k * 60, -260, -s * 20 + k * 120, -200); line(g, 4, "#1d4a94"); } g.beginPath(); g.arc(-s * 14, 0, 16, 0, Math.PI); line(g, 8); break; }
    case "mangueira": { g.save(); g.translate(s * 20, 20); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 120, 40, -s * 60, 160, s * 80, 220); line(g, 20); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 120, 40, -s * 60, 160, s * 80, 220); line(g, 12, "#3fa34d"); g.restore(); break; }
    case "saco_dinheiro": { g.save(); g.translate(s * 20, 90); oval(g, 0, 0, 64, 70); fillL("#c9a46a", -70, 70); g.font = "bold 70px sans-serif"; g.fillStyle = INK; g.textAlign = "center"; g.fillText("$", 0, 26); g.restore(); break; }
    case "chave": { oval(g, 0, -70, 24, 24); line(g, 10, "#e0b23a"); g.beginPath(); g.moveTo(0, -46); g.lineTo(0, 30); g.lineTo(18, 30); line(g, 9, "#e0b23a"); break; }
    case "faca": { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -40); line(g, 14, "#5a3a22"); g.beginPath(); g.moveTo(-10, -40); g.lineTo(10, -40); g.lineTo(4, -150); g.closePath(); fillL("#cfd6de", -150, -40, 5); break; }
    case "martelo": { g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 140); line(g, 16); g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 140); line(g, 8, "#b0773c"); g.beginPath(); g.roundRect(-50, 130, 100, 40, 8); fillL("#7d8590", 130, 170); break; }
    case "lampada": { const gl = 0.6 + 0.4 * Math.abs(Math.sin(t * 3)); oval(g, 0, -110, 70 * gl, 70 * gl); g.fillStyle = "rgba(255,236,120,0.35)"; g.fill(); oval(g, 0, -110, 40, 44); fillL("#fff2a0", -154, -66); g.beginPath(); g.roundRect(-20, -72, 40, 40, 6); fillL("#9aa3ad", -72, -32, 6); break; }
    case "ventilador": { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -70); line(g, 12); oval(g, 0, -140, 70, 70); fillL("#bfe3ff", -210, -70); for (let i = 0; i < 3; i++) { const a = t * 18 + (i * Math.PI * 2) / 3; oval(g, Math.cos(a) * 34, -140 + Math.sin(a) * 34, 30, 13, a); fillL("#4a90d9", -170, -110, 5); } oval(g, 0, -140, 12, 12); g.fillStyle = INK; g.fill(); break; }
    default: { // v72h: ADESIVO = desenho novo criado para a história (public/adesivos/<id>.png), segurado pela mão
      const im = kind.startsWith("adesivo:") ? ADESIVO_IMG.get(kind.slice(8)) : undefined;
      if (im && im.width) { const k = 190 / Math.max(im.width, im.height); const w = im.width * k, h = im.height * k; g.drawImage(im, s > 0 ? 0 : -w, -h * 0.55, w, h); }
      break;
    }
    case "placa": { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -120); line(g, 10); g.beginPath(); g.roundRect(-90, -230, 180, 110, 10); fillL("#f3e3b5", -230, -120); break; }
  }
  g.restore();
}

// v73f: braço com COTOVELO. e = cotovelo, h = mão (a partir do ombro); frente = passa na frente da cabeça
type Braco = { e: [number, number]; h: [number, number]; frente?: boolean };
function braco(kind: BolaArm, s: -1 | 1, t: number, segura?: string): Braco {
  const w = Math.sin(t * 3.1 + s) * 14;
  switch (kind) {
    case "point": return { e: [s * 100, 26], h: [s * 206, -46 + w] };
    case "up": return segura === "guarda_chuva" ? { e: [s * 160, -40], h: [s * 205, -204] } /* v74: ao lado da cabeça, o chapéu não esconde */ : { e: [s * 152, -34], h: [s * 224, -214 + w] }; // por FORA da cabeça
    case "hips": return { e: [s * 108, 70], h: [s * 24, 134] };
    case "wave": return { e: [s * 154, -8], h: [s * 236 + Math.sin(t * 9) * 36, -128] };
    case "shrug": return { e: [s * 96, 64], h: [s * 156, -20 + w] };
    case "think": return { e: [s * 96, 78 + w * 0.3], h: [s * 6, -50 + w * 0.3], frente: true }; // mão no queixo
    case "head": return { e: [s * 198, -76], h: [s * 112, -268 + w * 0.6], frente: true }; // mãos na cabeça
    case "facepalm": return { e: [s * 118, 36], h: [-s * 30, -268 + w * 0.3], frente: true }; // mão na testa
    case "cross": return { e: [s * 104, 76], h: [-s * 94, 62 + s * 16] }; // braços cruzados
    case "clap": return { e: [s * 110, 66], h: [s * (Math.abs(Math.sin(t * 11)) * 52 - 46), 36] }; // bate palma
    case "cheer": { const k = Math.sin(t * 10 + s); return { e: [s * 158, -40 - k * 14], h: [s * 204 + k * 16, -236 - k * 34] }; } // comemora
    default: return { e: [s * 66, 92], h: [s * 118, 186 + w * 0.4] }; // down: aberto, por fora da roupa
  }
}
// gente tem poses que só funcionam no corpo dela: bicho e objeto usam a mais parecida
const simples = (a: BolaArm | undefined): BolaArm => ({ think: "hips", head: "up", facepalm: "up", cross: "hips", clap: "point", cheer: "wave" } as Partial<Record<BolaArm, BolaArm>>)[a ?? "down"] ?? a ?? "down";
/** pose de agora: viaja da anterior até a nova (passa um pouco e volta) e marca o ritmo da voz. */
function bracoAgora(kind: BolaArm, antes: BolaArm | undefined, k: number, s: -1 | 1, t: number, beat: number, segura?: string): Braco {
  const b = braco(kind, s, t, segura);
  if (antes && antes !== kind && k < 1) {
    const a = braco(antes, s, t, segura), x = k - 1, e = 1 + 2.7 * x * x * x + 1.7 * x * x;
    const mix = (p: [number, number], q: [number, number]): [number, number] => [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e];
    return { e: mix(a.e, b.e), h: mix(a.h, b.h), frente: k > 0.5 ? b.frente : a.frente };
  }
  const parado = b.frente || kind === "cross" || kind === "hips" || segura === "guarda_chuva";
  const m = parado ? 0 : beat * (kind === "down" ? 0.8 : 1);
  return { e: [b.e[0] + s * 10 * m, b.e[1] - 16 * m], h: [b.h[0] + s * 22 * m, b.h[1] - 40 * m], frente: b.frente };
}
function arm(g: G, s: -1 | 1, b: Braco, kind: BolaArm, sx: number, sy: number, t: number, segura?: string) {
  const ex = sx + b.e[0], ey = sy + b.e[1], hx = sx + b.h[0], hy = sy + b.h[1];
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + b.e[0] * 0.75, sy + b.e[1] * 0.75); g.quadraticCurveTo(ex, ey, ex + (hx - ex) * 0.25, ey + (hy - ey) * 0.25); g.lineTo(hx, hy); line(g, 11);
  const ang = Math.atan2(hy - ey, hx - ex);
  if (segura) item(g, segura, hx, hy, s, t);
  g.save(); g.translate(hx, hy); g.rotate(ang);
  oval(g, 4, 0, 17, 14); g.fillStyle = INK; g.fill();
  oval(g, -2, -12 * s * (kind === "point" ? -1 : 1), 8, 6, 0.6); g.fill();
  g.restore();
}

// ---------- boneco inteiro ----------
export function drawBola(g: G, spec: BolaSpec, pose: BolaPose) {
  const t = pose.t, face = pose.face ?? "normal";
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(g.canvas.width / W, 0, 0, g.canvas.height / H, 0, 0);
  if (spec.tipo === "objeto" && spec.objeto) return drawObjeto(g, spec, pose);
  if (spec.tipo === "bicho") return drawBicho(g, spec, pose);
  const cx = W / 2;
  const laugh = face === "risada" ? Math.abs(Math.sin(t * 12)) * 8 : 0;
  const bob = Math.sin(t * 2.4) * 4 - laugh;
  const beat = pose.beat ?? 0;
  const hy = 356 + bob + beat * 16, rx = 178, ry = 186;
  const shoulderY = 560 + bob * 0.5, hemY = spec.dress ? 840 : 800, footY = 990;
  const coat = !!spec.coat;

  // pernas e sapatos
  for (const s of [-1, 1] as const) {
    if (spec.pants) {
      g.beginPath(); g.moveTo(cx + s * 8, hemY - 20); g.lineTo(cx + s * 52, hemY - 20); g.lineTo(cx + s * 46, 900); g.lineTo(cx + s * 18, 900); g.closePath();
      g.fillStyle = vgrad(g, hemY - 20, 900, spec.pants, 0.12, -0.25); g.fill(); line(g, 8);
      g.beginPath(); g.moveTo(cx + s * 32, 900); g.lineTo(cx + s * 36, footY - 16); line(g, 9);
    } else { g.beginPath(); g.moveTo(cx + s * 26, hemY - 10); g.lineTo(cx + s * 36, footY - 16); line(g, 9); }
    oval(g, cx + s * 50, footY - 10, 28, 13); g.fillStyle = INK; g.fill();
    oval(g, cx + s * 44, footY - 15, 9, 3); g.fillStyle = "rgba(255,255,255,0.33)"; g.fill();
  }

  // roupa
  const body = () => {
    const top = 58, bot = spec.dress ? 134 : coat ? 104 : 88;
    g.beginPath(); g.moveTo(cx - 40, shoulderY - 30);
    g.bezierCurveTo(cx - top - 20, shoulderY - 26, cx - top - 6, shoulderY + 10, cx - top - 2, shoulderY + 40);
    g.bezierCurveTo(cx - bot + 8, shoulderY + 120, cx - bot, hemY - 60, cx - bot, hemY);
    g.quadraticCurveTo(cx, hemY + (coat ? 10 : 16), cx + bot, hemY);
    g.bezierCurveTo(cx + bot, hemY - 60, cx + bot - 8, shoulderY + 120, cx + top + 2, shoulderY + 40);
    g.bezierCurveTo(cx + top + 6, shoulderY + 10, cx + top + 20, shoulderY - 26, cx + 40, shoulderY - 30);
    g.closePath();
  };
  body(); g.fillStyle = vgrad(g, shoulderY - 30, hemY, spec.shirt, 0.1, -0.18); g.fill();
  g.save(); body(); g.clip();
  if (spec.stripes) { g.fillStyle = spec.stripes; for (let y = shoulderY - 10; y < hemY + 20; y += 42) { g.beginPath(); g.moveTo(cx - 140, y); g.quadraticCurveTo(cx, y + 10, cx + 140, y); g.lineTo(cx + 140, y + 19); g.quadraticCurveTo(cx, y + 29, cx - 140, y + 19); g.fill(); } }
  if (spec.apron) { g.beginPath(); g.roundRect(cx - 62, shoulderY + 10, 124, hemY - shoulderY + 20, 18); g.fillStyle = vgrad(g, shoulderY, hemY, "#fafafa", 0.3, -0.12); g.fill(); line(g, 6); }
  g.fillStyle = "rgba(20,10,30,0.22)"; g.beginPath(); g.ellipse(cx + 120, shoulderY + 150, 90, 260, 0.1, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.ellipse(cx - 96, shoulderY + 90, 26, 150, 0.08, 0, Math.PI * 2); g.fill();
  if (spec.belt) { g.fillStyle = spec.belt; g.fillRect(cx - 140, hemY - 74, 280, 24); g.fillStyle = "#d9b13b"; g.fillRect(cx - 14, hemY - 76, 28, 28); }
  g.restore();
  body(); line(g, 9);
  if (spec.belt) { g.beginPath(); g.rect(cx - 13, hemY - 75, 26, 26); line(g, 5); }
  if (spec.tie) {
    g.beginPath(); g.moveTo(cx - 10, shoulderY - 6); g.lineTo(cx - 22, shoulderY + 150); g.lineTo(cx, shoulderY + 178); g.lineTo(cx + 22, shoulderY + 150); g.lineTo(cx + 10, shoulderY - 6); g.closePath();
    g.fillStyle = vgrad(g, shoulderY, shoulderY + 178, spec.tie, 0.2, -0.25); g.fill(); line(g, 6);
    g.beginPath(); g.moveTo(cx - 18, shoulderY - 30); g.lineTo(cx + 18, shoulderY - 30); g.lineTo(cx + 11, shoulderY - 4); g.lineTo(cx - 11, shoulderY - 4); g.closePath(); g.fillStyle = shade(spec.tie, -0.1); g.fill(); line(g, 6);
  }
  if (coat) {
    g.beginPath(); g.moveTo(cx, hemY + 4); g.lineTo(cx, shoulderY + 150); line(g, 6);
    for (const s of [-1, 1] as const) {
      g.beginPath(); g.moveTo(cx + s * 34, shoulderY - 28); g.lineTo(cx + s * 70, shoulderY + 20); g.lineTo(cx + s * 4, shoulderY + 150); g.lineTo(cx + s * 4, shoulderY - 10); g.closePath();
      g.fillStyle = vgrad(g, shoulderY - 30, shoulderY + 150, shade(spec.shirt, s < 0 ? 0.12 : -0.08).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_m, r, gg, b) => "#" + [r, gg, b].map((v: string) => (+v).toString(16).padStart(2, "0")).join("")), 0.1, -0.15); g.fill(); line(g, 6);
    }
  } else if (spec.collar) {
    g.beginPath(); g.moveTo(cx - 44, shoulderY - 28); g.lineTo(cx, shoulderY + 30); g.lineTo(cx + 44, shoulderY - 28); g.lineTo(cx + 22, shoulderY - 30); g.lineTo(cx, shoulderY + 4); g.lineTo(cx - 22, shoulderY - 30); g.closePath();
    g.fillStyle = spec.collar; g.fill(); line(g, 6);
  }
  if (spec.buttons) for (let i = 0; i < 3; i++) { const bx = cx + (coat ? 26 : 0), by = shoulderY + 64 + i * 56 + (coat ? 60 : 0); if (by > hemY - 20) break; oval(g, bx, by, 10, 10); g.fillStyle = vgrad(g, by - 10, by + 10, spec.buttons, 0.35, -0.3); g.fill(); line(g, 4); oval(g, bx - 3, by - 3, 3, 3); g.fillStyle = "#fff"; g.fill(); }

  if (spec.scarf) {
    g.save(); g.translate(cx + 30, shoulderY - 14); g.rotate(0.12); g.beginPath(); g.roundRect(-16, 0, 34, 120, 10); g.fillStyle = vgrad(g, 0, 120, spec.scarf, 0.15, -0.25); g.fill(); line(g, 6);
    for (let y = 100; y < 124; y += 8) { g.beginPath(); g.moveTo(-14, y); g.lineTo(16, y); line(g, 3, shade(spec.scarf, -0.35)); } g.restore();
    g.beginPath(); g.roundRect(cx - 74, shoulderY - 48, 148, 40, 18); g.fillStyle = vgrad(g, shoulderY - 48, shoulderY - 8, spec.scarf, 0.2, -0.2); g.fill(); line(g, 7);
  }
  const naEsq = pose.segura && pose.mao === "esquerda", naDir = pose.segura && !naEsq;
  const armSeg = (a: BolaArm | undefined) => pose.segura === "guarda_chuva" ? "up" : a ?? (PENDURA.has(pose.segura!) ? "down" : "shrug"); // mostra o objeto na frente do peito
  const bracos = ([-1, 1] as const).map((s) => {
    const na = s < 0 ? naEsq : naDir, a = s < 0 ? pose.armL : pose.armR;
    const kind: BolaArm = na ? armSeg(a) : a ?? "down", segura = na ? pose.segura : undefined;
    const b = bracoAgora(kind, s < 0 ? pose.antesL : pose.antesR, pose.troca ?? 1, s, t, pose.beat ?? 0, segura);
    return { s, b, kind, segura };
  });
  const desenha = (x: (typeof bracos)[number]) => arm(g, x.s, x.b, x.kind, cx + x.s * 56, shoulderY - 6, t, x.segura);
  bracos.filter((x) => !x.b.frente).forEach(desenha);

  // cabelo comprido atrás da cabeça
  if (spec.hair && spec.hairStyle === "long") {
    const hp = () => { g.beginPath(); g.moveTo(cx - rx - 8, hy - 40); g.bezierCurveTo(cx - rx - 46, hy + 120, cx - rx - 10, hy + 200, cx - rx + 40, hy + 214); g.lineTo(cx + rx - 40, hy + 214); g.bezierCurveTo(cx + rx + 10, hy + 200, cx + rx + 46, hy + 120, cx + rx + 8, hy - 40); g.closePath(); };
    hp(); g.fillStyle = vgrad(g, hy - 40, hy + 214, spec.hair, 0.15, -0.3); g.fill(); hp(); line(g, 8);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + s * (rx - 6 - i * 10), hy + 60 + i * 30); g.quadraticCurveTo(cx + s * (rx + 18 - i * 6), hy + 150, cx + s * (rx - 20 - i * 14), hy + 200); line(g, 3, shade(spec.hair, -0.35)); }
  }

  // cabeça levemente oval e torta + sombra suave = volume
  const tilt = (spec.tilt ?? 0.05) + (face === "raiva" ? 0.04 : face === "triste" ? -0.04 : 0) + Math.sin(t * 1.3) * 0.035 + beat * 0.06 * (Math.sin(t * 0.9) > 0 ? 1 : -1);
  g.save(); g.translate(cx, hy); g.rotate(tilt);
  const hc = spec.hair ?? "#3b2a20", hs = spec.hairStyle;
  if (spec.hair && hs === "curly") for (let i = 0; i <= 12; i++) { const a = Math.PI * (1.04 + i * 0.075); const r = 44 + (i % 2) * 8; oval(g, Math.cos(a) * (rx + 4), Math.sin(a) * (ry - 6) + 10, r, r); g.fillStyle = vgrad(g, -ry - 40, ry * 0.4, hc, 0.15, -0.3); g.fill(); line(g, 7); }
  if (spec.hair && hs === "bun") { oval(g, 0, -ry - 34, 66, 56); g.fillStyle = vgrad(g, -ry - 90, -ry + 20, hc, 0.18, -0.25); g.fill(); line(g, 8); g.beginPath(); g.moveTo(-40, -ry - 40); g.quadraticCurveTo(0, -ry - 64, 40, -ry - 30); line(g, 3, shade(hc, -0.35)); }
  if (spec.hair && hs === "ponytail") { g.beginPath(); g.moveTo(rx * 0.55, -ry * 0.72); g.bezierCurveTo(rx + 110, -ry * 0.9, rx + 120, ry * 0.2, rx + 40, ry * 0.6); g.bezierCurveTo(rx + 60, ry * 0.1, rx + 40, -ry * 0.3, rx * 0.7, -ry * 0.3); g.closePath(); g.fillStyle = vgrad(g, -ry, ry * 0.6, hc, 0.15, -0.3); g.fill(); line(g, 8); oval(g, rx * 0.82, -ry * 0.62, 18, 24, 0.5); g.fillStyle = spec.hatColor && spec.hat === "none" ? spec.hatColor : "#e0457b"; g.fill(); line(g, 6); }
  const head = () => { g.beginPath(); g.moveTo(0, -ry); g.bezierCurveTo(rx * 0.58, -ry, rx, -ry * 0.62, rx, -ry * 0.02); g.bezierCurveTo(rx, ry * 0.6, rx * 0.56, ry, -4, ry); g.bezierCurveTo(-rx * 0.6, ry, -rx * 1.02, ry * 0.58, -rx, -ry * 0.04); g.bezierCurveTo(-rx * 0.98, -ry * 0.64, -rx * 0.56, -ry, 0, -ry); g.closePath(); };
  head();
  const hg = g.createRadialGradient(-rx * 0.35, -ry * 0.42, 10, -rx * 0.1, -ry * 0.1, rx * 1.35);
  hg.addColorStop(0, "#ffffff"); hg.addColorStop(0.55, SKIN); hg.addColorStop(0.85, "#d9dde3"); hg.addColorStop(1, "#bcc2cb");
  g.fillStyle = hg; g.fill();
  if (spec.hair && spec.hairStyle === "spiky") { g.save(); head(); g.clip(); g.beginPath(); g.moveTo(-rx, -ry * 0.2); for (let i = -4; i <= 4; i++) { g.lineTo(i * 42 - 21, -ry * 0.55 + Math.abs(i) * 6); g.lineTo(i * 42, -ry - 10); } g.lineTo(rx, -ry * 0.2); g.lineTo(rx, -ry - 40); g.lineTo(-rx, -ry - 40); g.closePath(); g.fillStyle = vgrad(g, -ry, -ry * 0.4, spec.hair, 0.15, -0.25); g.fill(); g.restore(); }
  if (spec.hair && hs && ["curly", "bun", "ponytail", "fringe", "long"].includes(hs)) {
    g.save(); head(); g.clip(); g.beginPath(); g.moveTo(-rx - 20, -ry * 0.3);
    if (hs === "fringe") { for (let i = 0; i <= 8; i++) { const x = -rx + i * (rx * 2 / 8); g.quadraticCurveTo(x - rx / 8, -ry * 0.28 - 30, x, -ry * 0.5 + (i % 2 ? 20 : 0)); } }
    else if (hs === "curly") { for (let i = 0; i <= 7; i++) { const x = -rx + i * (rx * 2 / 7); g.quadraticCurveTo(x - rx / 7, -ry * 0.44, x, -ry * 0.58); } }
    else { g.lineTo(-rx * 0.7, -ry * 0.38); g.quadraticCurveTo(-rx * 0.2, -ry * 0.48, rx * 0.05, -ry * 0.78); g.quadraticCurveTo(rx * 0.35, -ry * 0.45, rx * 0.95, -ry * 0.36); }
    g.lineTo(rx + 20, -ry * 0.3); g.lineTo(rx + 20, -ry - 40); g.lineTo(-rx - 20, -ry - 40); g.closePath();
    g.fillStyle = vgrad(g, -ry, -ry * 0.3, hc, 0.18, -0.2); g.fill(); line(g, 6); g.restore();
  }
  head(); line(g, 10);
  if (spec.hair && spec.hairStyle === "tuft") { brush(g, -30, -ry + 8, -16, -ry - 52, 8, -ry + 2, 12, INK); brush(g, 4, -ry + 4, 26, -ry - 44, 44, -ry + 10, 11, INK); }

  const blink = face !== "risada" && (((t + 0.7) % 3.4) < 0.11 || (pose.mudou !== undefined && pose.mudou < 0.08));
  brows(g, face);
  eye(g, -1, face, pose.look ?? (Math.sin(t * 0.9) > 0.88 ? 0.8 : Math.sin(t * 0.9) < -0.88 ? -0.8 : 0), blink, !!spec.lashes); eye(g, 1, face, pose.look ?? (Math.sin(t * 0.9) > 0.88 ? 0.8 : Math.sin(t * 0.9) < -0.88 ? -0.8 : 0), blink, !!spec.lashes);
  if (spec.blush && face !== "risada") for (const sx of [-1, 1]) { oval(g, sx * 108, 34, 24, 12); g.fillStyle = "rgba(255,120,130,0.3)"; g.fill(); }
  if (spec.freckles) for (const sx of [-1, 1]) for (const [fx, fy] of [[96, 30], [116, 40], [104, 50], [124, 26]]) { oval(g, sx * fx, fy, 3.5, 3.5); g.fillStyle = "#c98a6a"; g.fill(); }
  const talk = Math.max(0, Math.min(1, pose.talk ?? 0));
  if (spec.beard) { g.beginPath(); g.moveTo(-rx * 0.8, 40); g.bezierCurveTo(-rx * 0.7, ry * 1.15, rx * 0.7, ry * 1.15, rx * 0.8, 40); g.bezierCurveTo(rx * 0.45, 158, -rx * 0.45, 158, -rx * 0.8, 40); g.closePath(); g.fillStyle = vgrad(g, 40, ry * 1.1, spec.hair ?? "#5a3a26"); g.fill(); line(g, 7); }
  mouth(g, face, talk);
  if (spec.moustache) { const mc = spec.hair ?? INK; brush(g, -6, 66, -50, 46, -96, 78, 26, mc); brush(g, 6, 66, 50, 46, 96, 78, 26, mc); }
  if (spec.glasses) for (const s of [-1, 1]) { oval(g, s * 58, -18, 44, 40); line(g, 6); }
  if (face === "risada") for (const s of [-1, 1]) { oval(g, s * 112, 30, 26, 14); g.fillStyle = "rgba(255,110,120,0.35)"; g.fill(); }
  hat(g, spec, -ry);
  if (pose.vein || face === "raiva") { const vx = 104, vy = -118; g.lineWidth = 8; g.strokeStyle = "#d8262e"; g.lineCap = "round"; for (const [a, b, c2, d] of [[-18, -6, -6, -18], [6, -18, 18, -6], [18, 6, 6, 18], [-6, 18, -18, 6]]) { g.beginPath(); g.moveTo(vx + a, vy + b); g.quadraticCurveTo(vx, vy, vx + c2, vy + d); g.stroke(); } }
  if (pose.sweat || face === "susto") { const sx = rx - 14, sy = -64 + ((t * 40) % 46); g.beginPath(); g.moveTo(sx, sy - 34); g.bezierCurveTo(sx + 28, sy, sx + 18, sy + 18, sx, sy + 18); g.bezierCurveTo(sx - 18, sy + 18, sx - 28, sy, sx, sy - 34); g.fillStyle = "#86cdfa"; g.fill(); line(g, 5); oval(g, sx - 6, sy + 2, 4, 7); g.fillStyle = "#fff"; g.fill(); }
  g.restore();
  bracos.filter((x) => x.b.frente).forEach(desenha); // v73f: mão no queixo, na testa e na cabeça ficam na frente
}

// ---------- v73a: rosto reaproveitado (objetos e bichos) ----------
function rosto(g: G, spec: BolaSpec, pose: BolaPose, k: number, opt: { bico?: string; boca?: boolean } = {}) {
  const face = pose.face ?? "normal", t = pose.t;
  g.save(); g.scale(k, k);
  const blink = face !== "risada" && (((t + 0.7) % 3.4) < 0.11 || (pose.mudou !== undefined && pose.mudou < 0.08));
  brows(g, face);
  eye(g, -1, face, pose.look ?? (Math.sin(t * 0.9) > 0.88 ? 0.8 : Math.sin(t * 0.9) < -0.88 ? -0.8 : 0), blink, !!spec.lashes); eye(g, 1, face, pose.look ?? (Math.sin(t * 0.9) > 0.88 ? 0.8 : Math.sin(t * 0.9) < -0.88 ? -0.8 : 0), blink, !!spec.lashes);
  if (face === "risada" || spec.blush) for (const sx of [-1, 1]) { oval(g, sx * 108, 30, 24, 13); g.fillStyle = "rgba(255,110,120,0.35)"; g.fill(); }
  const talk = Math.max(0, Math.min(1, pose.talk ?? 0));
  if (opt.bico) { // bico: fecha em triângulo, abre com a fala/susto/risada
    const ab = Math.max(talk, face === "susto" || face === "risada" ? 0.6 : 0) * 30;
    g.beginPath(); g.moveTo(-40, 34); g.lineTo(40, 34); g.lineTo(0, 92 - ab * 0.3); g.closePath(); g.fillStyle = vgrad(g, 34, 92, opt.bico, 0.25, -0.2); g.fill(); line(g, 7);
    if (ab > 4) { g.beginPath(); g.moveTo(-30, 46 + ab * 0.4); g.lineTo(30, 46 + ab * 0.4); g.lineTo(0, 100 + ab * 0.8); g.closePath(); g.fillStyle = shade(opt.bico, -0.12); g.fill(); line(g, 7); }
  } else if (opt.boca !== false) mouth(g, face, talk);
  if (spec.glasses) for (const sx of [-1, 1]) { oval(g, sx * 58, -18, 44, 40); line(g, 6); }
  if (pose.vein || face === "raiva") { const vx = 104, vy = -118; g.lineWidth = 8; g.strokeStyle = "#d8262e"; g.lineCap = "round"; for (const [a1, b1, c2, d] of [[-18, -6, -6, -18], [6, -18, 18, -6], [18, 6, 6, 18], [-6, 18, -18, 6]]) { g.beginPath(); g.moveTo(vx + a1, vy + b1); g.quadraticCurveTo(vx, vy, vx + c2, vy + d); g.stroke(); } }
  if (pose.sweat || face === "susto") { const sx = 150, sy = -64 + ((t * 40) % 46); g.beginPath(); g.moveTo(sx, sy - 34); g.bezierCurveTo(sx + 28, sy, sx + 18, sy + 18, sx, sy + 18); g.bezierCurveTo(sx - 18, sy + 18, sx - 28, sy, sx, sy - 34); g.fillStyle = "#86cdfa"; g.fill(); line(g, 5); }
  g.restore();
}
// perninhas de palito com sapatinho preto
function perninhas(g: G, cx: number, y0: number, footY: number, abre: number, t: number, cor = INK) {
  for (const s of [-1, 1] as const) { g.beginPath(); g.moveTo(cx + s * abre * 0.6, y0); g.lineTo(cx + s * abre, footY - 14); line(g, 10, cor); oval(g, cx + s * (abre + 14), footY - 8, 24, 11); g.fillStyle = INK; g.fill(); }
  void t;
}
// medida do desenho de um item (caixa onde há tinta), guardada por item
const CAIXA = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
function caixaDoItem(kind: string) {
  const c0 = CAIXA.get(kind); if (c0) return c0;
  if (typeof document === "undefined") return { x0: -100, y0: -200, x1: 100, y1: 50 };
  const c = document.createElement("canvas"); c.width = 900; c.height = 900; const g = c.getContext("2d")!;
  g.translate(450, 500); item(g, kind === "regando" ? "regador" : kind, 0, 0, 1, 0);
  const d = g.getImageData(0, 0, 900, 900).data; let x0 = 900, y0 = 900, x1 = 0, y1 = 0;
  for (let y = 0; y < 900; y += 2) for (let x = 0; x < 900; x += 2) if (d[(y * 900 + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return { x0: -100, y0: -200, x1: 100, y1: 50 }; // adesivo ainda carregando: não guarda
  const r = { x0: x0 - 450, y0: y0 - 500, x1: x1 - 450, y1: y1 - 500 };
  CAIXA.set(kind, r); return r;
}
/** OBJETO COM ROSTO: o desenho do item (ou adesivo) grande, com olhos/boca, bracinhos, perninhas e um pulinho. */
function drawObjeto(g: G, spec: BolaSpec, pose: BolaPose) {
  const t = pose.t, face = pose.face ?? "normal", kind = spec.objeto!;
  const cx = W / 2, footY = 990, legH = 150;
  const bx = caixaDoItem(kind), bw = bx.x1 - bx.x0, bh = bx.y1 - bx.y0;
  if (spec.pronto) { // v73c: adesivo que JÁ É o personagem (bicho com cara e corpo): só o desenho, sem rosto/bracinhos/perninhas por cima
    const kp = Math.min(640 / bw, (footY - 80) / bh);
    const pulo = face === "risada" ? Math.abs(Math.sin(t * 12)) * 18 : face === "susto" ? Math.abs(Math.sin(t * 20)) * 8 : Math.abs(Math.sin(t * 2.4)) * 10;
    const sq = 1 + Math.sin(t * 4.8) * 0.025, gira = Math.sin(t * 1.9) * 0.035 + (face === "triste" ? 0.06 : 0);
    g.save(); g.translate(cx, footY - pulo); g.rotate(gira); g.scale(kp * (2 - sq), kp * sq * (face === "triste" ? 0.94 : 1));
    g.translate(-(bx.x0 + bw / 2), -bx.y1); item(g, kind, 0, 0, 1, t); g.restore();
    return;
  }
  const k = Math.min(500 / bw, (footY - legH - 150) / bh); // ocupa o quadro acima das perninhas
  const pulo = face === "risada" ? Math.abs(Math.sin(t * 12)) * 14 : Math.abs(Math.sin(t * 2.4)) * 10;
  const squash = 1 + Math.sin(t * 4.8) * 0.02;
  const baseY = footY - legH - pulo, topY = baseY - bh * k;
  // bracinhos atrás do objeto (palito), saindo dos lados na metade de baixo
  const meioY = topY + bh * k * 0.62, lado = (bw * k) / 2 - 6;
  perninhas(g, cx, baseY - 6, footY, 46, t);
  g.save(); g.translate(cx, baseY); g.scale(k * (2 - squash), k * squash);
  g.translate(-(bx.x0 + bw / 2), -bx.y1); item(g, kind === "regando" ? "regador" : kind, 0, 0, 1, t);
  g.restore();
  for (const s of [-1, 1] as const) { g.save(); g.translate(cx + s * lado, meioY); g.scale(0.62, 0.62); const kd = simples(s < 0 ? pose.armL : pose.armR); arm(g, s, bracoAgora(kd, simples(s < 0 ? pose.antesL : pose.antesR), pose.troca ?? 1, s, t, pose.beat ?? 0), kd, 0, 0, t); g.restore(); }
  // rosto no meio do objeto (um pouco acima do centro)
  g.save(); g.translate(cx, topY + bh * k * 0.56); g.rotate(spec.tilt ?? 0.04);
  rosto(g, spec, pose, Math.max(0.42, Math.min(0.95, Math.min(bw, bh) * k / 400)));
  g.restore();
  hatSobre(g, spec, cx, topY);
}
function hatSobre(g: G, spec: BolaSpec, cx: number, topY: number) { if (spec.hat && spec.hat !== "none") { g.save(); g.translate(cx, topY + 20); g.scale(0.7, 0.7); hat(g, spec, 0); g.restore(); } }
// patinha grossa colorida (bichos): mesmas poses dos braços, mais curta
function patinha(g: G, s: -1 | 1, kind: BolaArm, sx: number, sy: number, t: number, cor: string) {
  const wob = Math.sin(t * 2.1 + s) * 3;
  const P: Partial<Record<BolaArm, [number, number]>> = { down: [s * 40, 110 + wob], point: [s * 130, -20 + wob], up: [s * 40, -130 + wob], hips: [s * 10, 80], wave: [s * 70 + Math.sin(t * 9) * 18, -100], shrug: [s * 90, -20 + wob] };
  const [hx, hy] = P[kind] ?? [s * 40, 110];
  for (const [w, c] of [[34, INK], [22, cor]] as [number, string][]) { g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + hx * 0.6, sy + hy * 0.3, sx + hx, sy + hy); line(g, w, c); }
  oval(g, sx + hx, sy + hy, 15, 13); g.fillStyle = cor; g.fill(); line(g, 6);
}
/** BICHO 2D no traço dos bonecos: cabeça grande colorida (orelhas, focinho/bico), corpinho, patas, rabo e o mesmo rosto. */
function drawBicho(g: G, spec: BolaSpec, pose: BolaPose) {
  const t = pose.t, face = pose.face ?? "normal", b: BolaBicho = spec.bicho && (BICHOS_2D as readonly string[]).includes(spec.bicho) ? spec.bicho : "gato";
  const [c1d, c2d] = COR_BICHO[b]; const c1 = spec.shirt && spec.shirt !== "#7a8aa0" ? spec.shirt : c1d, c2 = spec.stripes ?? c2d;
  const cx = W / 2, footY = 990;
  const pulo = face === "risada" ? Math.abs(Math.sin(t * 12)) * 12 : 0, bob = Math.sin(t * 2.4) * 4 - pulo;
  const ave = b === "galinha" || b === "passaro", peixe = b === "peixe";
  const hy = (peixe ? 470 : 452) + bob, rx = ave ? 150 : 165, ry = ave ? 150 : 150;
  const fill = (y0: number, y1: number, c = c1) => { g.fillStyle = vgrad(g, y0, y1, c, 0.18, -0.22); g.fill(); };
  // rabo (atrás)
  g.save();
  if (b === "gato" || b === "cachorro") { g.beginPath(); g.moveTo(cx + 90, 800); g.bezierCurveTo(cx + 230, 790, cx + 220, 640 + Math.sin(t * 4) * 20, cx + 170 + Math.sin(t * 4) * 16, 600); line(g, 36); g.beginPath(); g.moveTo(cx + 90, 800); g.bezierCurveTo(cx + 230, 790, cx + 220, 640 + Math.sin(t * 4) * 20, cx + 170 + Math.sin(t * 4) * 16, 600); line(g, 22, b === "gato" ? c1 : c2); }
  if (b === "rato") { g.beginPath(); g.moveTo(cx + 80, 860); g.bezierCurveTo(cx + 260, 900, cx + 240, 700, cx + 300, 640 + Math.sin(t * 3) * 20); line(g, 9, "#d98a9c"); }
  if (b === "porco") { g.beginPath(); g.moveTo(cx + 96, 780); g.bezierCurveTo(cx + 150, 740, cx + 170, 820, cx + 130, 820); g.bezierCurveTo(cx + 100, 810, cx + 130, 760, cx + 170, 760); line(g, 9, "#d9708a"); }
  if (b === "vaca") { g.beginPath(); g.moveTo(cx + 96, 760); g.quadraticCurveTo(cx + 170, 800 + Math.sin(t * 3) * 14, cx + 160, 900); line(g, 9); oval(g, cx + 160, 910, 14, 20); g.fillStyle = INK; g.fill(); }
  if (ave) for (const k of [-1, 0, 1]) { oval(g, cx + 130 + k * 6, 760 + k * 40, 70, 24, -0.5 + k * 0.35); fill(700, 820, b === "galinha" ? "#efe9dc" : shade(c1, -0.15).replace(/rgb((d+),(d+),(d+))/, (_m, r, gg, bb) => "#" + [r, gg, bb].map((v: string) => (+v).toString(16).padStart(2, "0")).join(""))); line(g, 7); }
  if (peixe) { const ab = Math.sin(t * 6) * 0.25; g.save(); g.translate(cx + 220, hy); g.rotate(ab); g.beginPath(); g.moveTo(-30, 0); g.lineTo(110, -110); g.quadraticCurveTo(70, 0, 110, 110); g.closePath(); fill(hy - 110, hy + 110); line(g, 9); g.restore(); }
  g.restore();
  // corpo e patas / pernas
  if (!peixe) {
    if (ave) { for (const s of [-1, 1] as const) { g.beginPath(); g.moveTo(cx + s * 34, 830); g.lineTo(cx + s * 40, footY - 20); line(g, 10, "#e08a1c"); for (const a of [-0.6, 0, 0.6]) { g.beginPath(); g.moveTo(cx + s * 40, footY - 20); g.lineTo(cx + s * 40 + Math.sin(a) * 34, footY - 20 + Math.cos(a) * 20); line(g, 8, "#e08a1c"); } } }
    else for (const s of [-1, 1] as const) { g.beginPath(); g.roundRect(cx + s * 70 - 28, 830, 56, footY - 840, 22); fill(830, footY, s < 0 ? c1 : shade(c1, -0.06).replace(/rgb((d+),(d+),(d+))/, (_m, r, gg, bb) => "#" + [r, gg, bb].map((v: string) => (+v).toString(16).padStart(2, "0")).join(""))); line(g, 8); oval(g, cx + s * 70, footY - 14, 34, 16); g.fillStyle = b === "porco" || b === "vaca" ? "#4a3a33" : shade(c1, -0.2); g.fill(); line(g, 6); }
    const corpo = () => { oval(g, cx, 720 + bob * 0.5, ave ? 150 : 140, ave ? 150 : 140); };
    corpo(); fill(580, 860);
    g.save(); corpo(); g.clip();
    if (b === "vaca") for (const [ox, oy, r] of [[-70, 680, 50], [60, 760, 60], [10, 640, 30]] as [number, number, number][]) { oval(g, cx + ox, oy, r, r * 0.8, 0.4); g.fillStyle = c2; g.fill(); }
    if (b === "gato") for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 140, 650 + i * 50); g.quadraticCurveTo(cx - 90, 660 + i * 50, cx - 70, 640 + i * 50); line(g, 12, c2); }
    oval(g, cx, 760, 80, 90); g.fillStyle = b === "vaca" || ave ? "rgba(255,255,255,0.0)" : "rgba(255,255,255,0.35)"; g.fill();
    g.fillStyle = "rgba(20,10,30,0.18)"; g.beginPath(); g.ellipse(cx + 110, 740, 60, 160, 0.1, 0, Math.PI * 2); g.fill();
    g.restore(); corpo(); line(g, 9);
    // patas da frente (ou asas)
    for (const s of [-1, 1] as const) {
      const kind = simples(s < 0 ? pose.armL : pose.armR);
      if (ave) { g.save(); g.translate(cx + s * 140, 690); g.rotate(s * (kind === "up" || kind === "wave" ? -1.1 + Math.sin(t * 9) * 0.3 : kind === "down" ? 0.2 : -0.5)); oval(g, s * 20, 50, 44, 90, s * 0.25); fill(640, 790, b === "galinha" ? "#efe9dc" : c1); line(g, 8); g.restore(); }
      else patinha(g, s, kind, cx + s * 110, 640 + bob * 0.5, t, c1);
    }
  }
  // orelhas atrás da cabeça
  for (const s of [-1, 1] as const) {
    if (b === "gato") { g.beginPath(); g.moveTo(cx + s * 70, hy - 120); g.lineTo(cx + s * 150, hy - 220); g.lineTo(cx + s * 160, hy - 70); g.closePath(); fill(hy - 220, hy - 70); line(g, 9); g.beginPath(); g.moveTo(cx + s * 100, hy - 120); g.lineTo(cx + s * 144, hy - 180); g.lineTo(cx + s * 146, hy - 100); g.closePath(); g.fillStyle = "#f7a6b8"; g.fill(); }
    if (b === "rato") { oval(g, cx + s * 150, hy - 140, 90, 90); fill(hy - 230, hy - 50); line(g, 9); oval(g, cx + s * 150, hy - 140, 56, 56); g.fillStyle = c2; g.fill(); }
    if (b === "porco") { g.beginPath(); g.moveTo(cx + s * 80, hy - 120); g.lineTo(cx + s * 150, hy - 190); g.lineTo(cx + s * 150, hy - 90); g.closePath(); fill(hy - 190, hy - 90); line(g, 8); }
    if (b === "vaca") { g.beginPath(); g.moveTo(cx + s * 70, hy - 130); g.quadraticCurveTo(cx + s * 130, hy - 190, cx + s * 110, hy - 240); g.quadraticCurveTo(cx + s * 150, hy - 190, cx + s * 100, hy - 110); g.closePath(); g.fillStyle = "#f3e6c2"; g.fill(); line(g, 7); oval(g, cx + s * 190, hy - 70, 60, 26, s * 0.3); fill(hy - 100, hy - 40); line(g, 8); }
  }
  // cabeça
  const cabeca = () => { if (peixe) { oval(g, cx, hy, 210, 170); return; } oval(g, cx, hy, rx, ry); };
  cabeca(); const hg = g.createRadialGradient(cx - rx * 0.35, hy - ry * 0.42, 10, cx - rx * 0.1, hy - ry * 0.1, rx * 1.4);
  hg.addColorStop(0, shade(c1, 0.35)); hg.addColorStop(0.6, c1); hg.addColorStop(1, shade(c1, -0.22)); g.fillStyle = hg; g.fill();
  if (peixe) { g.save(); cabeca(); g.clip(); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx + 40 + i * 50, hy - 170); g.quadraticCurveTo(cx + 80 + i * 50, hy, cx + 40 + i * 50, hy + 170); line(g, 26, c2); } g.restore(); }
  cabeca(); line(g, 10);
  if (b === "cachorro") for (const s of [-1, 1] as const) { g.save(); g.translate(cx + s * 140, hy - 90); g.rotate(s * (0.25 + Math.sin(t * 3) * 0.05)); oval(g, s * 10, 80, 44, 100); fill(hy - 90, hy + 90, c2); line(g, 9); g.restore(); }
  if (b === "galinha") { for (const k of [-1, 0, 1]) { oval(g, cx + k * 34, hy - ry - 10 + Math.abs(k) * 14, 30, 36); fill(hy - ry - 50, hy - ry + 20, c2); line(g, 7); } oval(g, cx, hy + 120, 20, 30); fill(hy + 90, hy + 150, c2); line(g, 6); }
  if (b === "passaro") { g.beginPath(); g.moveTo(cx - 10, hy - ry + 6); g.quadraticCurveTo(cx + 20, hy - ry - 60, cx + 50, hy - ry - 40); line(g, 9); }
  // focinho / nariz (antes da boca)
  g.save(); g.translate(cx, hy); g.rotate(spec.tilt ?? 0.04);
  const k = peixe ? 0.95 : 0.88;
  if (b === "vaca") { oval(g, 0, 96 * k, 120, 70); g.fillStyle = vgrad(g, 30, 160, "#f6b9c4", 0.2, -0.15); g.fill(); line(g, 8); for (const s of [-1, 1]) { oval(g, s * 40, 80 * k, 12, 16); g.fillStyle = "#7a3a48"; g.fill(); } }
  if (b === "porco") { oval(g, 0, 44, 52, 36); g.fillStyle = vgrad(g, 8, 80, c2, 0.2, -0.15); g.fill(); line(g, 7); for (const s of [-1, 1]) { oval(g, s * 18, 44, 9, 13); g.fillStyle = "#8a3a50"; g.fill(); } }
  rosto(g, spec, { ...pose, t }, k, ave ? { bico: b === "galinha" ? "#f2a21c" : "#f6c23a" } : b === "vaca" ? { boca: true } : {});
  if (b === "gato" || b === "rato" || b === "cachorro") { g.save(); g.scale(k, k); g.beginPath(); g.moveTo(-16, 26); g.lineTo(16, 26); g.lineTo(0, 44); g.closePath(); g.fillStyle = b === "cachorro" ? INK : "#e7778e"; g.fill(); line(g, 5);
    if (b !== "cachorro") for (const s of [-1, 1]) for (const d of [-12, 4, 20]) { g.beginPath(); g.moveTo(s * 70, 40 + d * 0.6); g.lineTo(s * 170, 30 + d * 1.6); line(g, 4); } g.restore(); }
  g.restore();
  hatSobre(g, spec, cx, hy - ry + 10);
}

// v71y: sombra redonda e macia no chão (sem ela o boneco parecia um adesivo flutuando)
let SOMBRA: THREE.CanvasTexture | null = null;
const sombraTex = () => {
  if (SOMBRA || typeof document === "undefined") return SOMBRA;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(20,10,30,1)"); r.addColorStop(0.45, "rgba(20,10,30,0.75)"); r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (SOMBRA = new THREE.CanvasTexture(c));
};
// v72h: adesivos (imagens PNG transparentes do objeto, no traço dos bonecos) — carregados uma vez, o quadro espera
export const ADESIVO_RE = /^adesivo:[a-z0-9_-]{1,40}$/;
const ADESIVO_IMG = new Map<string, HTMLImageElement>();
const ADESIVO_P = new Map<string, Promise<void>>();
export function carregaAdesivo(id: string): Promise<void> {
  let p = ADESIVO_P.get(id);
  if (!p) { p = new Promise<void>((res) => { const im = new Image(); im.onload = () => { ADESIVO_IMG.set(id, im); res(); }; im.onerror = () => { console.error("adesivo não encontrado:", id); res(); }; im.src = staticFile(`adesivos/${id}.png`); }); ADESIVO_P.set(id, p); }
  return p;
}
const useAdesivo = (segura?: string) => {
  const id = segura && ADESIVO_RE.test(segura) ? segura.slice(8) : "";
  const [, bump] = React.useState(0);
  if (id && !ADESIVO_IMG.has(id)) { const h = delayRender(`adesivo ${id}`, { timeoutInMilliseconds: 60000 }); carregaAdesivo(id).then(() => { bump((n) => n + 1); continueRender(h); }); }
};

const useCard = () => useMemo(() => {
  const c = document.createElement("canvas"); c.width = W * SCALE; c.height = H * SCALE;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  return { g: c.getContext("2d")!, tex, depth };
}, []);

/** Boneco 2D no mundo 3D. h = altura em metros. Sempre de frente para a câmera; flip espelha. */
export type BolaPath = { from: V3; to: V3; start: number; end: number };
/** altura relativa na tela: gente 1; bicho e objeto menores (usado também pela câmera). */
export const bolaScale = (spec: BolaSpec) => (spec.height ?? 1) * (spec.tipo === "bicho" ? (spec.bicho === "rato" || spec.bicho === "passaro" ? 0.42 : spec.bicho === "vaca" ? 0.8 : 0.58) : spec.tipo === "objeto" ? 0.62 : 1);

export const Bola2D: React.FC<{ spec: BolaSpec; pose?: Omit<BolaPose, "t">; pos: V3; h?: number; flip?: boolean; seed?: number; light?: number; path?: BolaPath }> = ({ spec, pose = {}, pos: pos0, h = 1.7, flip, seed = 0, light = 0.5, path }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const card = useCard(); const grp = useRef<THREE.Group>(null);
  useAdesivo(pose.segura);
  useAdesivo(spec.tipo === "objeto" ? spec.objeto : undefined); // v73a: objeto com rosto feito de adesivo
  // andando: vai de path.from até a posição final com um pulinho a cada passo
  const tt = frame / fps; let pos = pos0;
  if (path) { const k = Math.min(1, Math.max(0, (tt - path.start) / Math.max(0.01, path.end - path.start))); const e = k * k * (3 - 2 * k); const hop = k > 0 && k < 1 ? Math.abs(Math.sin(tt * 9)) * 0.05 : 0; pos = [path.from[0] + (path.to[0] - path.from[0]) * e, path.from[1] + (path.to[1] - path.from[1]) * e + hop, path.from[2] + (path.to[2] - path.from[2]) * e]; }
  drawBola(card.g, spec, { ...pose, t: tt + seed * 1.37 });
  card.tex.needsUpdate = true;
  useFrame(({ camera }) => { if (grp.current) grp.current.rotation.y = Math.atan2(camera.position.x - grp.current.position.x, camera.position.z - grp.current.position.z); });
  const hh = h * bolaScale(spec), ww = hh * (W / H); // v73a: bicho e objeto menores que gente
  // v73e: o corpo vive: "pulo" elástico no começo da tomada e balanço com o pé parado no chão
  const pop = tt < 0.4 ? Math.sin((tt / 0.4) * Math.PI) : 0;
  // v74: antecipação ao trocar de cara/gesto (encolhe e estica) e pulinho de quem reage ao vizinho
  const enc = pose.mudou !== undefined && pose.mudou < 0.3 ? (pose.mudou < 0.1 ? -Math.sin((pose.mudou / 0.1) * Math.PI) : 0.7 * Math.sin(((pose.mudou - 0.1) / 0.2) * Math.PI)) : 0;
  const eco = pose.reage !== undefined && pose.reage >= 0 && pose.reage < 0.42 ? Math.sin((pose.reage / 0.42) * Math.PI) : 0;
  const lean = Math.sin(tt * 2.2 + seed) * 0.035 + eco * 0.07 * (pose.look && pose.look > 0 ? -1 : 1), sy = 1 + pop * 0.08 + Math.sin(tt * 4.4 + seed) * 0.012 + enc * 0.075 + eco * 0.04, sx = 1 - pop * 0.05 - enc * 0.045;
  return (
    <group ref={grp} position={[pos[0], pos[1] - hh * 0.012 + eco * hh * 0.055, pos[2]]}>
      <mesh position={[0, hh * 0.012 + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[ww * 0.95, ww * 0.7]} />
        <meshBasicMaterial map={sombraTex()} transparent opacity={1} depthWrite={false} toneMapped={false} />
      </mesh>
      <group rotation={[0, 0, lean]} scale={[sx, sy, 1]}>
      <mesh layers={LAYER_CHAR} position={[0, hh / 2, 0]} scale={[flip ? -1 : 1, 1, 1]} castShadow customDepthMaterial={card.depth}>
        <planeGeometry args={[ww, hh]} />
        <meshStandardMaterial map={card.tex} alphaTest={0.5} side={THREE.DoubleSide} roughness={1} metalness={0} emissive="#ffffff" emissiveMap={card.tex} emissiveIntensity={light} />
      </mesh>
      </group>
    </group>
  );
};

// ---------- catálogo (v9c): a Miku escolhe um personagem e pode trocar roupa/cabelo/chapéu ----------
import CATALOGO from "./bola-catalogo.json";
export type BolaPersonagem = { id: string; nome: string; papel: string; tags: string[]; spec: BolaSpec };
export const BOLA_CATALOGO = CATALOGO.personagens as BolaPersonagem[];
/** Personagem do catálogo + trocas (ex.: { hat: "none", shirt: "#c00" }). Id desconhecido = erro claro. */
export function personagem(id: string, troca: Partial<BolaSpec> = {}): BolaSpec {
  const p = BOLA_CATALOGO.find((x) => x.id === id);
  if (!p) throw new Error(`Personagem 2D "${id}" não está no catálogo (bola-catalogo.json).`);
  return { ...p.spec, ...troca };
}

// ---------- ponte com o scenes.json (characterStyle "bola") ----------
/** cast do scenes.json: { "bola": "<id do catálogo>", "troca"?: { ...peças } } ou { "bola": "novo", "nome", "spec": { ...peças } } */
export function bolaSpecOf(c: unknown): BolaSpec {
  const x = (c ?? {}) as { bola?: string; troca?: Partial<BolaSpec>; spec?: Partial<BolaSpec> };
  // v72z: personagem NOVO (não existe no catálogo): { "bola": "novo", "nome", "spec": { peças } }
  if (x.bola === "novo" && x.spec) return { shirt: "#7a8aa0", ...x.spec, ...(x.troca ?? {}) } as BolaSpec;
  try { if (x.bola) return personagem(x.bola, x.troca ?? {}); } catch { /* id fora do catálogo: boneco simples */ }
  return { shirt: "#7a8aa0", ...(x.troca ?? {}) };
}
type ActorLike = { eyes?: string; mouth?: string; emotion?: string; armL?: string; armR?: string; look?: number; segura?: string; mao?: "esquerda" | "direita" };
export const ARM_OK: BolaArm[] = ["down", "point", "up", "hips", "wave", "shrug", "think", "head", "facepalm", "cross", "clap", "cheer"];
const armOf = (a?: string): BolaArm | undefined => (!a ? undefined : (ARM_OK as string[]).includes(a) ? (a as BolaArm) : "down");
/** Traduz eyes/mouth/emotion/braços do scenes.json para o boneco 2D. */
export function bolaPose(a: ActorLike, talk: number): Omit<BolaPose, "t"> {
  const e = a.eyes, m = a.mouth, em = a.emotion;
  const face: BolaFace = e === "angry" || em === "fume" || em === "vein" || m === "teeth" ? "raiva"
    : e === "wide" || m === "o" ? "susto"
    : e === "happy" || m === "grin" ? "risada"
    : e === "sad" || em === "tears" || m === "frown" ? "triste"
    : e === "smug" || e === "half" ? "deboche" : "normal";
  return { face, armL: armOf(a.armL), armR: armOf(a.armR), talk, look: a.look, sweat: em === "sweat", vein: em === "vein", segura: a.segura && ((ITENS_2D as readonly string[]).includes(a.segura) || ADESIVO_RE.test(a.segura)) ? a.segura : undefined, mao: a.mao };
}
