// v5: personagem 3D de proporção humana estilizada (estilo "humano" da SÉRIE).
// Cabeça proporcional, corpo feminino/masculino, 7 penteados, roupas (macacão, camiseta, camisa, suéter, vestido,
// terno, regata) com estampas, calça/short/saia, sapatos, barba/bigode, óculos, brincos e pingente,
// 8 expressões e poses de braço. Tudo procedural, animado pelo frame do Remotion.
// A "ficha canônica" de um personagem da série é exatamente um HumanSpec (validado por scripts/scene-schema.cjs).
import React, { useMemo } from "react";
import * as THREE from "three";
import { make, shade } from "./tex";

export type HumanExpr = "calm" | "neutral" | "smile" | "surprise" | "shock" | "angry" | "sad" | "worried";
export type HumanPose = "down" | "hair" | "mouth" | "hip" | "wave" | "cross" | "point" | "think";
export type HairStyle = "long_wavy" | "long_straight" | "bob" | "short" | "ponytail" | "bun" | "bald";
export type TopType = "romper" | "tshirt" | "tank" | "shirt" | "sweater" | "dress" | "suit";
export type BottomType = "shorts" | "pants" | "skirt";
export type HumanAge = "child" | "teen" | "adult" | "elder";
export type HumanSpec = {
  body?: "female" | "male"; age?: HumanAge;
  skin?: string; iris?: string; lips?: string;
  hair?: string; hairHi?: string; hairStyle?: HairStyle; bangs?: boolean;
  facialHair?: "none" | "stubble" | "beard" | "moustache";
  top?: { type?: TopType; color?: string; pattern?: "none" | "bows" | "stripes" | "dots" | "plaid"; patternColor?: string; sleeves?: "long" | "short" | "none"; accent?: string };
  bottom?: { type?: BottomType; color?: string };
  shoes?: string;
  accessories?: { pendant?: string; glasses?: string; earrings?: boolean };
  height?: number; build?: number;
  // compatibilidade com a primeira versão (recriação)
  outfit?: string; pattern?: string;
};
export type HumanProps = {
  spec: HumanSpec; pos?: [number, number, number]; yaw?: number; t?: number;
  expr?: HumanExpr; exprTo?: HumanExpr; exprK?: number;
  pose?: HumanPose; poseTo?: HumanPose; poseK?: number;
  look?: [number, number]; pendant?: boolean; headTurn?: number; headTilt?: number; talk?: number;
  walk?: number; // >0: caminhando (passadas por segundo); pernas e braços balançam
  posture?: "stand" | "sit" | "crouch"; lean?: number; shiver?: boolean;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

// ---------- ficha completa (padrões) ----------
type Full = {
  body: "female" | "male"; age: HumanAge; skin: string; iris: string; lips: string; hair: string; hairHi: string; hairStyle: HairStyle; bangs: boolean;
  facialHair: "none" | "stubble" | "beard" | "moustache";
  top: { type: TopType; color: string; pattern: "none" | "bows" | "stripes" | "dots" | "plaid"; patternColor: string; sleeves: "long" | "short" | "none"; accent: string };
  bottom: { type: BottomType; color: string }; shoes: string; pendant: string | null; glasses: string | null; earrings: boolean; height: number; build: number;
};
export function fullSpec(s: HumanSpec): Full {
  const male = s.body === "male";
  const topType: TopType = s.top?.type ?? (s.outfit ? "romper" : male ? "tshirt" : "tshirt");
  const age: HumanAge = s.age ?? "adult";
  const AGE_H: Record<HumanAge, number> = { child: 0.64, teen: 0.92, adult: male ? 1.06 : 1, elder: male ? 1.02 : 0.97 };
  return {
    body: male ? "male" : "female", age,
    skin: s.skin ?? "#efc6ad", iris: s.iris ?? "#5c4a30", lips: s.lips ?? (male ? shade(s.skin ?? "#efc6ad", 0.82) : "#c4636c"),
    hair: s.hair ?? (age === "elder" ? "#c9c6c2" : "#3a2418"), hairHi: s.hairHi ?? shade(s.hair ?? (age === "elder" ? "#c9c6c2" : "#3a2418"), age === "elder" ? 1.15 : 1.7), hairStyle: s.hairStyle ?? (male ? "short" : "long_wavy"), bangs: s.bangs ?? !male,
    facialHair: s.facialHair ?? "none",
    top: { type: topType, color: s.top?.color ?? s.outfit ?? "#e8e4e8", pattern: s.top?.pattern ?? (s.pattern ? "bows" : "none"), patternColor: s.top?.patternColor ?? s.pattern ?? "#d0567c",
      sleeves: s.top?.sleeves ?? (topType === "tank" ? "none" : topType === "tshirt" ? "short" : "long"), accent: s.top?.accent ?? (topType === "suit" ? "#7a1f2a" : "#ffffff") },
    bottom: { type: s.bottom?.type ?? (male ? "pants" : "pants"), color: s.bottom?.color ?? "#2c3a55" },
    shoes: s.shoes ?? "#2a2220", pendant: s.accessories?.pendant ?? null, glasses: s.accessories?.glasses ?? null, earrings: s.accessories?.earrings ?? false,
    height: s.height ?? AGE_H[age], build: s.build ?? (age === "child" ? 0.92 : 1),
  };
}
const HEAD_K = 1.1; // cabeça levemente maior que a real (personagem estilizado)
const HEAD_BY_AGE: Record<HumanAge, number> = { child: 1.45, teen: 1.18, adult: HEAD_K, elder: HEAD_K };
const onePiece = (t: TopType) => t === "romper" || t === "dress";

// ---------- rosto (canvas 1024x512 na esfera; centro do rosto em u=0.25) ----------
type FaceState = { open: number; brow: number; tilt: number; mouthW: number; mouthH: number; smile: number; lookX: number; lookY: number };
const EXPR: Record<HumanExpr, FaceState> = {
  calm: { open: 0.12, brow: 0, tilt: 0, mouthW: 0.9, mouthH: 0, smile: 0.55, lookX: 0, lookY: -0.3 },
  neutral: { open: 0.85, brow: 0, tilt: 0, mouthW: 0.85, mouthH: 0, smile: 0.15, lookX: 0, lookY: 0 },
  smile: { open: 0.7, brow: 0.15, tilt: 0, mouthW: 1.1, mouthH: 0.3, smile: 1, lookX: 0, lookY: 0 },
  surprise: { open: 1.15, brow: 0.7, tilt: 0, mouthW: 0.55, mouthH: 0.35, smile: 0, lookX: 0, lookY: 0.05 },
  shock: { open: 1.3, brow: 1, tilt: 0.2, mouthW: 0.62, mouthH: 0.95, smile: -0.2, lookX: 0, lookY: 0.05 },
  angry: { open: 0.7, brow: -0.2, tilt: -1, mouthW: 0.8, mouthH: 0.08, smile: -0.6, lookX: 0, lookY: 0 },
  sad: { open: 0.6, brow: 0.2, tilt: 1, mouthW: 0.75, mouthH: 0, smile: -0.7, lookX: 0, lookY: -0.4 },
  worried: { open: 0.95, brow: 0.45, tilt: 0.8, mouthW: 0.7, mouthH: 0.06, smile: -0.35, lookX: 0.4, lookY: 0 },
};
const mixFace = (a: FaceState, b: FaceState, k: number): FaceState => {
  const o = {} as FaceState; for (const key of Object.keys(a) as (keyof FaceState)[]) o[key] = lerp(a[key], b[key], k); return o;
};

function drawFace(g: CanvasRenderingContext2D, s: Full, f: FaceState) {
  const W = 1024, H = 512, cx = 256, cy = 262, male = s.body === "male";
  g.fillStyle = s.skin; g.fillRect(0, 0, W, H);
  const side = (x0: number, x1: number, rev: boolean) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(rev ? 1 : 0, shade(s.skin, 0.86)); gr.addColorStop(rev ? 0 : 1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); };
  side(cx - 200, cx - 60, false); side(cx + 60, cx + 200, true);
  if (!male) for (const sx of [-1, 1]) { const gr = g.createRadialGradient(cx + sx * 66, cy + 48, 2, cx + sx * 66, cy + 48, 38); gr.addColorStop(0, "rgba(235,120,120,0.32)"); gr.addColorStop(1, "rgba(235,120,120,0)"); g.fillStyle = gr; g.fillRect(cx + sx * 66 - 40, cy + 8, 80, 80); }
  // barba por fazer / barba (sombra pintada; a barba cheia também tem volume em 3D)
  if (s.facialHair === "stubble" || s.facialHair === "beard") {
    const n = s.facialHair === "beard" ? 5200 : 2600;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI, r = 70 + Math.random() * 120; const x = cx + Math.cos(a) * r * 0.95, y = cy + 40 + Math.sin(a) * r * 0.75; if (y < cy + 45 || Math.abs(x - cx) > 150) continue; g.fillStyle = `rgba(30,20,15,${s.facialHair === "beard" ? 0.35 : 0.16})`; g.fillRect(x, y, 2, 2); }
  }
  if (s.age === "elder") {
    g.strokeStyle = shade(s.skin, 0.72); g.lineWidth = 2; g.lineCap = "round";
    for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(cx - 60 + k * 6, cy - 66 - k * 9); g.quadraticCurveTo(cx, cy - 72 - k * 9, cx + 60 - k * 6, cy - 66 - k * 9); g.stroke(); }
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx + sx * 22, cy + 50); g.quadraticCurveTo(cx + sx * 40, cy + 75, cx + sx * 42, cy + 100); g.stroke();
      for (const k of [0, 1]) { g.beginPath(); g.moveTo(cx + sx * (84 + k * 6), cy - 12 + k * 10); g.lineTo(cx + sx * (98 + k * 6), cy - 18 + k * 12); g.stroke(); } }
  }
  const ex = 48, ey = cy - 6, ew = male ? 28 : 31, eh = (male ? 15 : 18) * Math.max(0.06, f.open);
  for (const sx of [-1, 1]) {
    const x = cx + sx * ex;
    g.fillStyle = shade(s.skin, 0.88); g.beginPath(); g.ellipse(x, ey - 4, ew + 6, 19, 0, Math.PI, 0); g.fill();
    if (f.open > 0.18) {
      g.save(); g.beginPath(); g.ellipse(x, ey, ew, eh, 0, 0, Math.PI * 2); g.clip();
      g.fillStyle = "#f6f2ec"; g.fillRect(x - ew, ey - 24, ew * 2, 48);
      const ix = x + f.lookX * 9, iy = ey + f.lookY * 5, ir = f.open > 1.1 ? 13 : 15;
      g.fillStyle = s.iris; g.beginPath(); g.arc(ix, iy, ir, 0, Math.PI * 2); g.fill();
      g.strokeStyle = shade(s.iris, 0.55); g.lineWidth = 2; g.stroke();
      g.fillStyle = "#120c0c"; g.beginPath(); g.arc(ix, iy, ir * 0.48, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath(); g.arc(ix - 3.5, iy - 4, 3, 0, Math.PI * 2); g.fill();
      // sombra da pálpebra de cima sobre o olho
      const lid = g.createLinearGradient(0, ey - eh, 0, ey - eh + 8); lid.addColorStop(0, "rgba(60,30,30,0.35)"); lid.addColorStop(1, "rgba(60,30,30,0)"); g.fillStyle = lid; g.fillRect(x - ew, ey - eh, ew * 2, 10);
      g.restore();
      g.strokeStyle = "#1a1010"; g.lineCap = "round"; g.lineWidth = male ? 2.6 : 3.6;
      g.beginPath(); g.ellipse(x, ey, ew + 1, eh + 1, 0, Math.PI * 1.04, Math.PI * 1.96); g.stroke();
      if (!male) { g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + sx * (ew - 2), ey - eh * 0.6); g.lineTo(x + sx * (ew + 7), ey - eh * 0.6 - 5); g.stroke(); }
      g.lineWidth = 1.4; g.strokeStyle = "rgba(60,30,30,0.5)"; g.beginPath(); g.ellipse(x, ey, ew, eh, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
      // vinco da pálpebra
      g.strokeStyle = shade(s.skin, 0.75); g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, ey - 3, ew + 2, eh + 7, 0, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    } else {
      g.strokeStyle = "#1a1010"; g.lineWidth = 4; g.lineCap = "round";
      g.beginPath(); g.ellipse(x, ey - 2, ew, 6, 0, Math.PI * 0.05, Math.PI * 0.95); g.stroke();
      if (!male) { g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 9, ey + 4 - Math.abs(k)); g.lineTo(x + k * 10, ey + 9 - Math.abs(k)); g.stroke(); } }
    }
    // sobrancelha: altura (brow) e inclinação (tilt: + triste/preocupado, − bravo)
    g.strokeStyle = shade(s.hair, 0.6); g.lineWidth = male ? 8 : 6; g.lineCap = "round";
    const by = ey - 32 - f.brow * 12, inner = x - sx * 24, outer = x + sx * 26;
    g.beginPath(); g.moveTo(inner, by + 4 - f.tilt * 8 + f.brow * 2); g.quadraticCurveTo(x, by - 6 - f.tilt * 2, outer, by + 3 + f.tilt * 5); g.stroke();
  }
  const ng = g.createRadialGradient(cx, cy + 48, 1, cx, cy + 48, 18); ng.addColorStop(0, shade(s.skin, 0.8)); ng.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = ng; g.fillRect(cx - 20, cy + 30, 40, 36);
  g.strokeStyle = shade(s.skin, 0.7); g.lineWidth = 2; g.lineCap = "round"; g.beginPath(); g.moveTo(cx - 8, cy + 52); g.quadraticCurveTo(cx, cy + 57, cx + 8, cy + 52); g.stroke();
  if (s.facialHair === "moustache" || s.facialHair === "beard") { g.fillStyle = shade(s.hair, 0.8); g.beginPath(); g.moveTo(cx - 34, cy + 80); g.quadraticCurveTo(cx - 18, cy + 62, cx, cy + 68); g.quadraticCurveTo(cx + 18, cy + 62, cx + 34, cy + 80); g.quadraticCurveTo(cx, cy + 74, cx - 34, cy + 80); g.fill(); }
  const my = cy + 88, mw = 34 * f.mouthW, mh = 24 * f.mouthH;
  if (mh > 3) {
    g.fillStyle = "#3a1015"; g.beginPath(); g.ellipse(cx, my + mh * 0.25 - f.smile * 3, mw * 0.75, mh, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f4efe8"; g.fillRect(cx - mw * 0.55, my + mh * 0.25 - mh - f.smile * 3, mw * 1.1, Math.min(7, mh * 0.45));
    if (f.mouthH > 0.3) { g.fillStyle = "#c2505e"; g.beginPath(); g.ellipse(cx, my + mh * 0.95, mw * 0.4, mh * 0.25, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = s.lips; g.lineWidth = male ? 3 : 5; g.beginPath(); g.ellipse(cx, my + mh * 0.25 - f.smile * 3, mw * 0.78, mh + 2, 0, 0, Math.PI * 2); g.stroke();
  } else {
    g.fillStyle = s.lips; g.beginPath();
    g.moveTo(cx - mw, my - f.smile * 6); g.quadraticCurveTo(cx - mw * 0.4, my - 9, cx, my - 5); g.quadraticCurveTo(cx + mw * 0.4, my - 9, cx + mw, my - f.smile * 6);
    g.quadraticCurveTo(cx, my + (male ? 7 : 13) + f.smile * 2, cx - mw, my - f.smile * 6); g.fill();
    g.strokeStyle = shade(s.lips, 0.6); g.lineWidth = 2; g.beginPath(); g.moveTo(cx - mw + 2, my - f.smile * 6); g.quadraticCurveTo(cx, my + f.smile * 5, cx + mw - 2, my - f.smile * 6); g.stroke();
  }
}
const faceTex = (s: Full, f: FaceState) => {
  const key = `hface${s.body}${s.age}${s.skin}${s.iris}${s.hair}${s.lips}${s.facialHair}|${(Object.values(f) as number[]).map((v) => v.toFixed(2)).join(",")}`;
  return make(key, 1024, 512, (g) => drawFace(g, s, f));
};

// ---------- tecidos ----------
const patternTex = (base: string, pattern: Full["top"]["pattern"], pc: string) => make(`fab${base}${pattern}${pc}`, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.035)" : "rgba(255,255,255,0.05)"; g.fillRect(r() * 512, r() * 512, 2, 2); }
  g.fillStyle = pc; g.strokeStyle = pc;
  if (pattern === "bows") for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.save(); g.translate(x * 64 + (y % 2) * 32 + 16, y * 64 + 22); g.rotate((r() - 0.5) * 0.6);
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(sx * 10, -6); g.lineTo(sx * 10, 6); g.closePath(); g.fill(); }
    g.beginPath(); g.arc(0, 0, 2.6, 0, Math.PI * 2); g.fill(); g.restore();
  }
  if (pattern === "stripes") for (let y = 0; y < 512; y += 48) g.fillRect(0, y, 512, 18);
  if (pattern === "dots") for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 64 + (y % 2) * 32 + 16, y * 64 + 32, 7, 0, Math.PI * 2); g.fill(); }
  if (pattern === "plaid") { g.globalAlpha = 0.45; for (let k = 0; k < 512; k += 64) { g.fillRect(k, 0, 18, 512); g.fillRect(0, k, 512, 18); } g.globalAlpha = 0.8; g.lineWidth = 2; for (let k = 32; k < 512; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); } g.globalAlpha = 1; }
}, [3, 3]);

// tronco: lathe (u = ângulo, 0 = frente; v = de baixo para cima). Pinta roupa de cima, decote, botões/gravata e a peça de baixo.
const neckV = (u: number, type: TopType) => {
  const d = Math.min(u, 1 - u);
  if (type === "romper" || type === "dress") return 0.80 - 0.13 * Math.max(0, 1 - d / 0.09) - 0.02 * Math.cos(u * Math.PI * 4);
  if (type === "tank") return 0.9 - 0.06 * Math.max(0, 1 - d / 0.07) - (Math.abs(Math.sin(u * Math.PI * 2)) > 0.8 ? 0.14 : 0);
  if (type === "suit" || type === "shirt") return 0.93 - 0.1 * Math.max(0, 1 - d / 0.05);
  return 0.93 - 0.04 * Math.max(0, 1 - d / 0.07); // gola redonda
};
const torsoTex = (s: Full) => make(`torso${JSON.stringify([s.skin, s.top, s.bottom, s.body])}`, 1024, 1024, (g) => {
  const fab = patternTex(s.top.color, s.top.pattern, s.top.patternColor).image as HTMLCanvasElement;
  for (let y = 0; y < 1024; y += 512) for (let x = 0; x < 1024; x += 512) g.drawImage(fab, x, y);
  const curve = (fn: (u: number) => number) => { g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= 1024; x += 8) g.lineTo(x, (1 - fn(x / 1024)) * 1024); g.lineTo(1024, 0); g.closePath(); };
  // camisa branca dentro do terno + gravata
  if (s.top.type === "suit") {
    g.fillStyle = "#f2f0ea"; curve((u) => { const d = Math.min(u, 1 - u); return 0.93 - 0.5 * Math.max(0, 1 - d / 0.06); }); g.fill();
    g.fillStyle = s.top.accent; for (const bx of [0, 1024]) { g.beginPath(); g.moveTo(bx - 14, 70); g.lineTo(bx + 14, 70); g.lineTo(bx + 18, 420); g.lineTo(bx, 460); g.lineTo(bx - 18, 420); g.closePath(); g.fill(); }
    g.strokeStyle = shade(s.top.color, 0.6); g.lineWidth = 6; for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(sg * 62 + (sg < 0 ? 1024 : 0), 70); g.lineTo((sg < 0 ? 1024 : 0), 520); g.stroke(); }
  }
  if (s.top.type === "shirt") { g.fillStyle = "rgba(255,255,255,0.9)"; for (const bx of [0, 1024]) for (let y = 160; y < 620; y += 90) { g.beginPath(); g.arc(bx, y, 6, 0, Math.PI * 2); g.fill(); } }
  // pele do decote
  g.fillStyle = s.skin; curve((u) => neckV(u, s.top.type)); g.fill();
  g.strokeStyle = s.top.type === "romper" || s.top.type === "dress" ? "rgba(255,255,255,0.9)" : shade(s.top.color, 0.75); g.lineWidth = 7;
  g.beginPath(); for (let x = 0; x <= 1024; x += 8) { const y = (1 - neckV(x / 1024, s.top.type)) * 1024 + 4; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
  if (s.top.type === "romper") { g.fillStyle = s.top.patternColor; const by = (1 - 0.66) * 1024; for (const bx of [0, 1024]) for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + sx * 22, by - 12); g.lineTo(bx + sx * 22, by + 12); g.closePath(); g.fill(); } }
  // peça de baixo (calça/short/saia) e cinto
  if (!onePiece(s.top.type)) {
    g.fillStyle = s.bottom.color; g.fillRect(0, 1024 * (1 - 0.36), 1024, 1024 * 0.36);
    g.fillStyle = shade(s.bottom.color, 0.6); g.fillRect(0, 1024 * (1 - 0.37), 1024, 14);
  }
  const gr = g.createLinearGradient(0, 600, 0, 720); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.08)"); g.fillStyle = gr; g.fillRect(0, 600, 1024, 120);
});

const hairTex = (hair: string, hi: string) => make(`hairs${hair}${hi}`, 256, 512, (g, r) => {
  g.fillStyle = hair; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 260; i++) { g.strokeStyle = r() < 0.7 ? shade(hair, 0.7 + r() * 0.25) : hi; g.globalAlpha = 0.12 + r() * 0.2; g.lineWidth = 1 + r() * 2.2; const x = r() * 256; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 30, 170, x + (r() - 0.5) * 30, 340, x + (r() - 0.5) * 20, 512); g.stroke(); }
  g.globalAlpha = 1;
}, [1, 1]);

// ---------- geometria ----------
const lathe = (pts: [number, number][], seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
function taperTube(curve: THREE.Curve<THREE.Vector3>, r0: number | ((q: number) => number), r1: number, seg = 32, radial = 10, flat = 1) {
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const P = g.attributes.position as THREE.BufferAttribute;
  const frames = curve.computeFrenetFrames(seg, false);
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(i / seg); const rr = typeof r0 === "function" ? r0(i / seg) : lerp(r0, r1, i / seg);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j; const p = V(P.getX(idx), P.getY(idx), P.getZ(idx)).sub(c);
      const pn = p.dot(frames.normals[i]), pb = p.dot(frames.binormals[i]);
      const q = c.clone().addScaledVector(frames.normals[i], pn * rr).addScaledVector(frames.binormals[i], pb * rr * flat);
      P.setXYZ(idx, q.x, q.y, q.z);
    }
  }
  g.computeVertexNormals(); return g;
}
// deformação da cabeça (mandíbula afinada, queixo à frente) aplicada à cabeça e à barba
const deformHead = (g: THREE.BufferGeometry) => {
  const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (y < 0) { const k = Math.min(1, -y); x *= 1 - 0.2 * k * k; z *= 1 - 0.08 * k; if (z > 0) z += 0.05 * k * Math.max(0, 1 - Math.abs(x) * 2); y *= 1 - 0.06 * k; }
    if (y > 0.2 && z > 0) z *= 0.97;
    P.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
};
const headGeo = deformHead(new THREE.SphereGeometry(1, 64, 48));
// barba: faixa de baixo do rosto (abaixo da boca, ao longo da mandíbula até as orelhas)
const beardGeo = deformHead(new THREE.SphereGeometry(1, 48, 20, -Math.PI * 0.14, Math.PI * 1.28, Math.PI * 0.69, Math.PI * 0.31));
// linha do cabelo: com franja (cobre a testa) ou testa livre (com risca de lado)
const hairlineAt = (x: number, z: number, bangs: boolean, short: boolean) => {
  const front = Math.max(0, z) / Math.max(0.0001, Math.hypot(x, z));
  const ang = Math.atan2(x, z);
  const top = bangs ? 0.34 + 0.07 * Math.pow(Math.abs(Math.sin(ang * 8)), 0.6) - 0.05 * Math.cos(ang * 2) : 0.6 + 0.08 * Math.sin(ang * 3 + 0.6);
  const sideLow = short ? 0.05 : -0.3;
  return z > 0 ? lerp(sideLow, top, Math.pow(front, 3)) : short ? lerp(sideLow, -0.55, Math.min(1, -z * 1.6)) : -1.1;
};
const hairShellGeo = (vol: number) => {
  const g = new THREE.SphereGeometry(1, 96, 64); const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const front = Math.max(0, z) / Math.max(0.0001, Math.hypot(x, z));
    const v = 1 + vol * (1 - front) * (0.5 + 0.5 * Math.max(0, y));
    P.setXYZ(i, x * v, y * (1 + vol * 0.6 * (1 - front)), z * v);
  }
  g.computeVertexNormals(); return g;
};
const SHELL = { thin: hairShellGeo(0.02), mid: hairShellGeo(0.035), full: hairShellGeo(0.055) };
const hairlineAlpha = (bangs: boolean, short: boolean) => make(`hairline-${bangs}-${short}`, 1024, 512, (g) => {
  const img = g.createImageData(1024, 512);
  for (let py = 0; py < 512; py++) for (let px = 0; px < 1024; px++) {
    const phi = (px / 1024) * Math.PI * 2, theta = (py / 512) * Math.PI;
    const x = -Math.cos(phi) * Math.sin(theta), y = Math.cos(theta), z = Math.sin(phi) * Math.sin(theta);
    const on = y >= hairlineAt(x, z, bangs, short) ? 255 : 0;
    const k = (py * 1024 + px) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = on; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
});

// ---------- poses (cotovelo, punho e rotação da mão; lado direito, o esquerdo espelha) ----------
type ArmPose = { elbow: [number, number, number]; wrist: [number, number, number]; hand: [number, number, number] };
const DOWN: ArmPose = { elbow: [0.2, 1.1, -0.03], wrist: [0.22, 0.86, 0.02], hand: [0, 0, -0.25] };
const ARM: Record<HumanPose, { R: ArmPose; L: ArmPose }> = {
  down: { R: DOWN, L: DOWN },
  hair: { R: { elbow: [0.25, 1.52, -0.06], wrist: [0.1, 1.64, -0.11], hand: [0.4, 0.6, 1.4] }, L: { elbow: [0.25, 1.5, -0.03], wrist: [0.11, 1.6, -0.1], hand: [0.4, 0.6, 1.4] } },
  mouth: { R: { elbow: [0.16, 1.2, 0.16], wrist: [0.04, 1.43, 0.17], hand: [-1.3, 0.2, 0.2] }, L: { elbow: [0.2, 1.1, -0.01], wrist: [0.2, 0.88, 0.05], hand: [0, 0, -0.25] } },
  hip: { R: { elbow: [0.3, 1.12, -0.04], wrist: [0.18, 0.95, 0.03], hand: [0, 0.4, -0.9] }, L: DOWN },
  wave: { R: { elbow: [0.32, 1.38, 0.02], wrist: [0.34, 1.66, 0.06], hand: [0, 0, 3.0] }, L: DOWN },
  cross: { R: { elbow: [0.2, 1.12, 0.1], wrist: [-0.06, 1.2, 0.16], hand: [0, 0, 1.4] }, L: { elbow: [0.2, 1.14, 0.1], wrist: [-0.05, 1.22, 0.14], hand: [0, 0, 1.4] } },
  point: { R: { elbow: [0.22, 1.3, 0.16], wrist: [0.24, 1.36, 0.42], hand: [-1.5, 0, 0] }, L: DOWN },
  think: { R: { elbow: [0.18, 1.2, 0.16], wrist: [0.05, 1.47, 0.12], hand: [-1.2, 0, 0.4] }, L: { elbow: [0.18, 1.1, 0.1], wrist: [-0.02, 1.15, 0.14], hand: [0, 0, 1.4] } },
};
const mixArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => ({
  elbow: a.elbow.map((v, i) => lerp(v, b.elbow[i], k)) as ArmPose["elbow"], wrist: a.wrist.map((v, i) => lerp(v, b.wrist[i], k)) as ArmPose["wrist"], hand: a.hand.map((v, i) => lerp(v, b.hand[i], k)) as ArmPose["hand"],
});
const Hand: React.FC<{ at: THREE.Vector3; rot: [number, number, number]; side: 1 | -1; mat: THREE.Material }> = ({ at, rot, side, mat }) => (
  <group position={at} rotation={rot} scale={[side, 1, 1]}>
    <mesh material={mat} position={[0, -0.04, 0]} scale={[0.038, 0.05, 0.018]}><sphereGeometry args={[1, 16, 12]} /></mesh>
    {[-0.022, -0.007, 0.008, 0.022].map((x, i) => <mesh key={i} material={mat} position={[x, -0.1 + Math.abs(x) * 0.5, 0]} rotation={[0.15, 0, 0]}><capsuleGeometry args={[0.0075, 0.05 - Math.abs(x) * 0.5, 4, 8]} /></mesh>)}
    <mesh material={mat} position={[0.035, -0.05, 0.01]} rotation={[0, 0, 0.7]}><capsuleGeometry args={[0.009, 0.035, 4, 8]} /></mesh>
  </group>
);

// ---------- cabelo (mechas por estilo) ----------
const rnd = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
function hairLocks(style: HairStyle) {
  const locks: THREE.BufferGeometry[] = [];
  if (style === "long_wavy" || style === "long_straight" || style === "bob") {
    const NB = style === "bob" ? 30 : 34, wavy = style === "long_wavy";
    for (let i = 0; i < NB; i++) {
      const a = -Math.PI * 0.56 + (i / (NB - 1)) * Math.PI * 1.12;
      const sx = Math.sin(a), cz = -Math.cos(a);
      const root = V(sx * 0.092, 1.67 - Math.abs(sx) * 0.03, cz * 0.088 - 0.012);
      const len = style === "bob" ? 0.13 + Math.abs(sx) * 0.05 : 0.5 + rnd(i) * 0.12;
      const pts: THREE.Vector3[] = [root];
      for (let j = 1; j <= 7; j++) {
        const q = j / 7, y = root.y - q * len * 1.2;
        const wave = wavy ? Math.sin(q * 10 + i * 1.7) * 0.02 * q : 0;
        const spread = Math.min(1, q * 2.5), out = 0.115 + 0.04 * spread;
        pts.push(V(sx * out * (0.9 + 0.25 * spread) + wave * Math.cos(a), y, -Math.abs(cz) * 0.06 - (style === "bob" ? 0.05 : 0.1) * spread - 0.02 + wave * 0.5));
      }
      locks.push(taperTube(new THREE.CatmullRomCurve3(pts), 0.04 + rnd(i + 5) * 0.012, style === "bob" ? 0.02 : 0.008, 40, 10, 0.4));
    }
    if (style !== "bob") for (const sg of [-1, 1]) for (let j = 0; j < 4; j++) {
      const root = V(sg * (0.085 + j * 0.004), 1.66 - j * 0.012, -0.03 + j * 0.012);
      const pts: THREE.Vector3[] = [root, V(sg * (0.11 + j * 0.006), 1.55, 0.0 + j * 0.01)];
      for (let k2 = 1; k2 <= 5; k2++) { const q = k2 / 5; pts.push(V(sg * (0.12 + j * 0.012 + q * 0.03) + (wavy ? Math.sin(q * 9 + j) * 0.012 : 0), 1.5 - q * 0.33, 0.03 + j * 0.018 + q * 0.04)); }
      locks.push(taperTube(new THREE.CatmullRomCurve3(pts), 0.026, 0.005, 36, 8, 0.6));
    }
  }
  if (style === "ponytail") {
    const pts = [V(0, 1.68, -0.1), V(0, 1.64, -0.16), V(0, 1.5, -0.17), V(0.01, 1.36, -0.15), V(0.02, 1.26, -0.13)];
    locks.push(taperTube(new THREE.CatmullRomCurve3(pts), (q) => 0.035 + Math.sin(q * Math.PI) * 0.025 - q * 0.02, 0, 40, 14, 0.8));
  }
  return locks;
}

// ---------- personagem ----------
export const Human3D: React.FC<HumanProps> = ({ spec, pos = [0, 0, 0], yaw = 0, t = 0, expr = "neutral", exprTo, exprK = 0, pose = "down", poseTo, poseK = 0, look, pendant, headTurn = 0, headTilt = 0, talk = 0, walk = 0, posture = "stand", lean = 0, shiver = false }) => {
  const s = useMemo(() => fullSpec(spec), [JSON.stringify(spec)]); // eslint-disable-line react-hooks/exhaustive-deps
  const male = s.body === "male", b = s.build;
  const sw = male ? 1.16 : 1; // ombros mais largos no corpo masculino
  const pendantColor = s.pendant ?? (pendant ? "#3fe0ff" : null);
  const M = useMemo(() => {
    const skin = new THREE.MeshStandardMaterial({ color: s.skin, roughness: 0.62 });
    const topMat = new THREE.MeshStandardMaterial({ map: patternTex(s.top.color, s.top.pattern, s.top.patternColor), roughness: 0.85 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: onePiece(s.top.type) ? s.top.color : s.bottom.color, map: onePiece(s.top.type) ? patternTex(s.top.color, s.top.pattern, s.top.patternColor) : null, roughness: 0.85 });
    if (onePiece(s.top.type)) bottomMat.color.set("#ffffff");
    const torso = new THREE.MeshStandardMaterial({ map: torsoTex(s), roughness: 0.8 });
    const hair = new THREE.MeshStandardMaterial({ map: hairTex(s.hair, s.hairHi), roughness: 0.45, metalness: 0.05 });
    const am = hairlineAlpha(s.bangs, s.hairStyle === "short"); am.colorSpace = THREE.NoColorSpace;
    const hairShell = new THREE.MeshStandardMaterial({ map: hairTex(s.hair, s.hairHi), alphaMap: am, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.05 });
    const shoes = new THREE.MeshStandardMaterial({ color: s.shoes, roughness: 0.5 });
    const gem = new THREE.MeshStandardMaterial({ color: pendantColor ?? "#3fe0ff", emissive: pendantColor ?? "#3fe0ff", emissiveIntensity: 1.4, roughness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: "#c9a45a", metalness: 0.85, roughness: 0.3 });
    const frame = new THREE.MeshStandardMaterial({ color: s.glasses ?? "#222", metalness: 0.3, roughness: 0.4 });
    const lens = new THREE.MeshStandardMaterial({ color: "#d8e6f0", transparent: true, opacity: 0.18, roughness: 0.05 });
    const skirtMat = bottomMat.clone(); skirtMat.side = THREE.DoubleSide;
    return { skin, topMat, bottomMat, skirtMat, torso, hair, hairShell, shoes, gem, gold, frame, lens };
  }, [s, pendantColor]);
  const G = useMemo(() => {
    const torso = male
      ? lathe([[0.001, 0.75], [0.1 * b, 0.752], [0.142 * b, 0.775], [0.152 * b, 0.84], [0.148 * b, 0.91], [0.142 * b, 0.99], [0.145 * b, 1.06], [0.158 * b, 1.15], [0.17 * b, 1.23], [0.176 * b, 1.3], [0.178 * b, 1.36], [0.14, 1.41], [0.075, 1.44], [0.048, 1.465], [0.001, 1.47]], 64)
      : lathe([[0.001, 0.75], [0.1 * b, 0.752], [0.152 * b, 0.775], [0.168 * b, 0.84], [0.163 * b, 0.91], [0.14 * b, 0.99], [0.122 * b, 1.06], [0.133 * b, 1.15], [0.148 * b, 1.23], [0.147 * b, 1.3], [0.156 * b, 1.36], [0.12, 1.405], [0.07, 1.435], [0.042, 1.46], [0.001, 1.465]], 64);
    torso.scale(1, 1, male ? 0.68 : 0.72);
    const neck = new THREE.CylinderGeometry(male ? 0.055 : 0.043, male ? 0.066 : 0.052, 0.12, 20); // v5.2: pescoço mais grosso (close não fica "pescoço de girafa")
    const legR = (q: number) => q < 0.5 ? lerp(0.078 * b, 0.048, smooth(q / 0.5)) : q < 0.72 ? lerp(0.048, 0.054, Math.sin(((q - 0.5) / 0.22) * Math.PI / 2)) : lerp(0.054, 0.03, smooth((q - 0.72) / 0.28));
    const legCurve = (sg: number) => new THREE.CatmullRomCurve3([V(sg * 0.085, 0.8, 0), V(sg * 0.09, 0.56, 0.01), V(sg * 0.093, 0.34, 0.012), V(sg * 0.095, 0.16, -0.012), V(sg * 0.097, -0.04, -0.01)]);
    const legs = [legCurve(-1), legCurve(1)].map((c) => taperTube(c, legR, 0, 40, 18));
    const pants = [legCurve(-1), legCurve(1)].map((c) => taperTube(c, (q) => legR(q) * 1.18 + 0.006, 0, 40, 18));
    const skirt = s.bottom.type === "skirt" || s.top.type === "dress" ? lathe([[0.29 * b, s.age === "elder" ? 0.46 : 0.54], [0.265 * b, 0.62], [0.2 * b, 0.84], [0.165 * b, 0.99]], 48) : null; // de baixo para cima: normais para fora
    return { torso, neck, legs, pants, skirt, locks: hairLocks(s.hairStyle) };
  }, [male, b, s.bottom.type, s.top.type, s.facialHair, s.hairStyle]);

  const f = mixFace(EXPR[expr], EXPR[exprTo ?? expr], Math.round(smooth(Math.min(1, Math.max(0, exprK))) * 8) / 8);
  if (look) { f.lookX = look[0]; f.lookY = look[1]; }
  if (talk > 0) { f.mouthH = Math.max(f.mouthH, Math.round(talk * 4) / 4 * 0.5); f.mouthW = Math.max(f.mouthW, 0.7); }
  const blink = ((t * 0.33) % 1) > 0.965 && f.open > 0.3 ? 0.08 : 1;
  const face = faceTex(s, { ...f, open: f.open * blink });
  const ap = (side: "R" | "L") => mixArm(ARM[pose][side], ARM[poseTo ?? pose][side], smooth(Math.min(1, Math.max(0, poseK))));
  const breathe = 1 + Math.sin(t * 2.1) * 0.008;
  const sway = Math.sin(t * 0.8) * 0.012;
  const pantsOn = !onePiece(s.top.type) && s.bottom.type === "pants";
  const shortsOn = !onePiece(s.top.type) && s.bottom.type === "shorts" || s.top.type === "romper";
  const sleeveMat = M.topMat;

  const arm = (side: "R" | "L") => {
    const sg = side === "R" ? 1 : -1; const p = ap(side);
    const sh = V(sg * 0.165 * b * sw, 1.37, -0.01), el = V(sg * p.elbow[0] * (male ? 1.08 : 1), p.elbow[1], p.elbow[2]), wr = V(sg * p.wrist[0] * (male ? 1.05 : 1), p.wrist[1], p.wrist[2]);
    if ((poseTo ?? pose) === "hair") { wr.x += Math.sin(t * 3 + sg) * 0.012; wr.y += Math.cos(t * 2.6 + sg) * 0.01; }
    if ((poseTo ?? pose) === "wave" && side === "R") wr.x += Math.sin(t * 9) * 0.05;
    if (walk > 0 && (poseTo ?? pose) === "down") { const sw2 = Math.sin(t * walk * Math.PI * 2 + (side === "R" ? 0 : Math.PI)) * 0.16; wr.z += sw2; el.z += sw2 * 0.45; }
    const upper = new THREE.CatmullRomCurve3([sh, sh.clone().lerp(el, 0.5).add(V(sg * 0.01, 0, -0.01)), el]);
    const lower = new THREE.CatmullRomCurve3([el, el.clone().lerp(wr, 0.5), wr]);
    const upMat = s.top.sleeves === "none" ? M.skin : sleeveMat, lowMat = s.top.sleeves === "long" ? sleeveMat : M.skin;
    const ar = male ? 1.15 : 1;
    return (
      <group key={side}>
        <mesh material={upMat} geometry={taperTube(upper, 0.05 * ar, 0.042 * ar, 12, 12)} castShadow />
        <mesh material={lowMat} position={el} scale={0.043 * ar}><sphereGeometry args={[1, 12, 10]} /></mesh>
        <mesh material={lowMat} geometry={taperTube(lower, 0.042 * ar, 0.033 * ar, 12, 12)} castShadow />
        <mesh material={s.top.type === "romper" ? M.skin : upMat} position={sh} scale={[0.05 * ar, 0.048 * ar, 0.048 * ar]}><sphereGeometry args={[1, 16, 12]} /></mesh>
        <Hand at={wr} rot={[p.hand[0], sg * p.hand[1], sg * p.hand[2]]} side={sg as 1 | -1} mat={M.skin} />
      </group>
    );
  };
  const shellGeo = s.hairStyle === "short" ? SHELL.mid : s.hairStyle === "ponytail" || s.hairStyle === "bun" ? SHELL.thin : SHELL.full;

  return (
    <group position={[pos[0] + (shiver ? Math.sin(t * 60) * 0.006 : 0), pos[1], pos[2]]} rotation={[0, yaw, 0]} scale={s.height}>
      <group position={[0, posture === "sit" ? -0.36 : posture === "crouch" ? -0.22 : walk > 0 ? Math.abs(Math.sin(t * walk * Math.PI * 2)) * 0.02 : 0, 0]} rotation={[posture === "crouch" ? 0.22 : 0, 0, sway + lean * 0.12]}>
        {/* pernas (pele ou calça), sapatos e barra do short — cada perna gira no quadril (andar, sentar, agachar) */}
        {[-1, 1].map((sg, i) => {
          const legA = posture === "sit" ? -1.45 : posture === "crouch" ? -0.75 + (sg > 0 ? 0.15 : 0) : walk > 0 ? Math.sin(t * walk * Math.PI * 2 + (sg > 0 ? 0 : Math.PI)) * 0.42 : 0;
          return (
            <group key={sg} position={[sg * 0.085, 0.8, 0]} rotation={[legA, 0, 0]}><group position={[-sg * 0.085, -0.8, 0]}>
              <mesh material={pantsOn ? M.bottomMat : M.skin} geometry={(pantsOn ? G.pants : G.legs)[i]} castShadow />
              <mesh material={M.shoes} position={[sg * 0.098, -0.055, 0.04]} scale={[0.045, 0.035, 0.11]}><sphereGeometry args={[1, 14, 10]} /></mesh>
              {shortsOn ? <mesh material={M.bottomMat} position={[sg * 0.087, 0.75, 0.003]} rotation={[0, 0, sg * 0.05]}><cylinderGeometry args={[0.088 * b, 0.096 * b, 0.1, 20, 1, true]} /></mesh> : null}
            </group></group>
          );
        })}
        {G.skirt ? <mesh material={M.skirtMat} geometry={G.skirt} scale={[1, 1, 0.8]} castShadow /> : null}
        {pantsOn || shortsOn ? <mesh material={M.bottomMat} position={[0, 0.775, -0.005]} scale={[0.15 * b, 0.075, 0.1]}><sphereGeometry args={[1, 20, 12]} /></mesh> : null}
        <mesh material={M.torso} geometry={G.torso} scale={[sw > 1 ? 1 : 1, breathe, 1 + (breathe - 1) * 2]} castShadow />
        <mesh material={M.skin} geometry={G.neck} position={[0, 1.49, 0]} />
        {pendantColor ? (
          <group position={[0, 1.33, 0.105]}>
            {[-1, 1].map((sg) => <mesh key={sg} material={M.gold} geometry={new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.018, 0), V(sg * 0.035, 0.07, -0.02), V(sg * 0.05, 0.13, -0.06)]), 12, 0.0018, 5)} />)}
            <mesh material={M.gold} scale={[0.017, 0.022, 0.01]}><sphereGeometry args={[1, 12, 10]} /></mesh>
            <mesh material={M.gem} position={[0, 0, 0.008]} scale={[0.011, 0.015, 0.008]}><sphereGeometry args={[1, 12, 10]} /></mesh>
          </group>
        ) : null}
        {arm("R")}{arm("L")}
        {/* cabeça */}
        <group position={[0, 1.545, 0.008]} rotation={[headTilt + (s.age === "elder" ? 0.08 : 0), headTurn, 0]} scale={HEAD_BY_AGE[s.age]}>
          <mesh geometry={headGeo} position={[0, 0.075, 0]} scale={[male ? 0.095 : 0.092, s.hairStyle === "bald" ? 0.1 : 0.108, 0.098]} castShadow>
            <meshStandardMaterial map={face} roughness={0.6} />
          </mesh>
          {[-1, 1].map((sg) => <mesh key={sg} material={M.skin} position={[sg * 0.088, 0.07, -0.005]} scale={[0.013, 0.024, 0.017]}><sphereGeometry args={[1, 10, 8]} /></mesh>)}
          {s.earrings ? [-1, 1].map((sg) => <mesh key={"e" + sg} material={M.gold} position={[sg * 0.092, 0.045, 0]} scale={0.008}><sphereGeometry args={[1, 10, 8]} /></mesh>) : null}
          {s.facialHair === "beard" ? <mesh geometry={beardGeo} material={M.hair} position={[0, 0.075, 0.002]} scale={[0.1, 0.113, 0.106]} /> : null}
          {s.hairStyle !== "bald" ? <mesh geometry={shellGeo} material={M.hairShell} position={[0, 0.08, -0.004]} scale={[0.1, 0.116, 0.106]} castShadow /> : null}
          {s.hairStyle === "bun" ? <mesh material={M.hair} position={[0, 0.19, -0.06]} scale={[0.052, 0.045, 0.05]}><sphereGeometry args={[1, 24, 16]} /></mesh> : null}
          {s.hairStyle === "ponytail" ? <mesh material={M.gold} position={[0, 0.135, -0.1]} rotation={[1.1, 0, 0]}><torusGeometry args={[0.022, 0.006, 8, 20]} /></mesh> : null}
          {s.glasses ? (
            <group position={[0, 0.082, 0.098]}>
              {[-1, 1].map((sg) => (
                <group key={sg} position={[sg * 0.045, 0, -Math.abs(sg) * 0.006]} rotation={[0, sg * 0.25, 0]}>
                  <mesh material={M.frame}><torusGeometry args={[0.021, 0.0024, 8, 28]} /></mesh>
                  <mesh material={M.lens}><circleGeometry args={[0.02, 24]} /></mesh>
                </group>
              ))}
              <mesh material={M.frame} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.002, 0.002, 0.024, 6]} /></mesh>
              {[-1, 1].map((sg) => <mesh key={"h" + sg} material={M.frame} position={[sg * 0.075, 0, -0.05]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.002, 0.002, 0.1, 6]} /></mesh>)}
            </group>
          ) : null}
        </group>
        <group position={[0, 1.545, 0]} scale={HEAD_BY_AGE[s.age]}><group position={[0, -1.545, 0]}>
          {G.locks.map((g, i) => <mesh key={i} geometry={g} material={M.hair} castShadow />)}
        </group></group>
      </group>
    </group>
  );
};

export const HUMAN_OPTIONS = {
  body: ["female", "male"], age: ["child", "teen", "adult", "elder"], hairStyle: ["long_wavy", "long_straight", "bob", "short", "ponytail", "bun", "bald"],
  facialHair: ["none", "stubble", "beard", "moustache"], top: ["romper", "tshirt", "tank", "shirt", "sweater", "dress", "suit"],
  pattern: ["none", "bows", "stripes", "dots", "plaid"], sleeves: ["long", "short", "none"], bottom: ["shorts", "pants", "skirt"],
  expressions: Object.keys(EXPR), poses: Object.keys(ARM),
};

// altura (m) do centro da cabeça de um personagem humano (para foco da câmera, balões e efeitos)
export const humanHeadHeight = (spec: HumanSpec) => { const f = fullSpec(spec); return (1.545 + 0.085 * HEAD_BY_AGE[f.age]) * f.height; };
