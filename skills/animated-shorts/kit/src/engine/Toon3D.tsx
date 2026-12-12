// Personagem cartum 3D (v3.3), calibrado pelo vídeo de referência: cabeça esférica branca e grande com rosto
// animado (textura), corpo em forma de feijão com roupa pintada, chapéus 3D, braços e pernas em tubo preto,
// mãos brancas grandes, contorno grosso (casca invertida) e sombra real. Visto de qualquer ângulo.
// Usa os mesmos campos de figurino do personagem 2D (ToonSpec) e as mesmas expressões (ToonPose).
import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { Arm, Eyes, Mouth, Prop, ToonPose, ToonSpec } from "./draw";
import { LAYER_CHAR, V3 } from "./Stage";

const INK = "#24161a"; // v6b: contorno marrom-escuro (referência)
const FACE = "#fdf4e8"; // v6b: branco creme quente

// ---------- proporções (metros; k = spec.height) ----------
export const toon3dMetrics = (k = 1, wide = 1) => {
  const legLen = 0.64 * k; // v6: pernas longas e finas (traço)
  const bodyH = 0.72 * k; // v6b: corpo mais alto
  const bodyR = 0.215 * k * wide; // v6b: corpo mais estreito
  const headR = 0.37 * k; // v6b: cabeça ~1,7x a largura do corpo
  const bodyBase = legLen - 0.05 * k;
  const headY = bodyBase + bodyH * 0.9 + headR * 0.62;
  return { legLen, bodyH, bodyR, headR, bodyBase, headY };
};
// escala global: cabeça a ~1,1 m do chão (mesma faixa do personagem 2D, para o enquadramento continuar valendo)
export const T3D_SCALE = 0.9;
export const toon3dHeadHeight = (height = 1) => toon3dMetrics(height * T3D_SCALE).headY;

// ---------- materiais compartilhados ----------
const OUTLINE = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const LIMB = new THREE.MeshStandardMaterial({ color: "#151318", roughness: 0.55, metalness: 0.05 });
const HAND = new THREE.MeshStandardMaterial({ color: "#fbfaf6", roughness: 0.7, emissive: "#ffffff", emissiveIntensity: 0.12 });
const SHOE = new THREE.MeshStandardMaterial({ color: "#1b1820", roughness: 0.45 });
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const solid = (color: string, rough = 0.6, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + rough + JSON.stringify(extra);
  let m = matCache.get(key);
  // v8: bonecos "chapados" como na referência — sem reflexo forte (o brilho atrapalhava os olhos)
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: Math.max(rough, 0.7), ...extra, metalness: Math.min(extra.metalness ?? 0, 0.2) }); m.envMapIntensity = 0.25; matCache.set(key, m); }
  return m;
};
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 12, 1);
const UNIT_SPH = new THREE.SphereGeometry(1, 20, 14);

const shadeHex = (hex: string, k: number) => {
  const c = new THREE.Color(hex); c.multiplyScalar(k); return "#" + c.getHexString();
};

// ---------- textura do rosto (equiretangular: frente em x=256 de 1024, equador em y=256 de 512) ----------
const PX = 1024 / 360; // pixels por grau
const fx = (deg: number) => 256 + deg * PX; // ângulo horizontal (graus, + = direita da tela)
const fy = (lat: number) => 256 - lat * PX; // latitude (graus, + = para cima)

function drawFace(g: CanvasRenderingContext2D, s: ToonSpec, eyes: Eyes, mouth: Mouth, look: number, tint?: string) {
  const face = tint ?? FACE;
  g.fillStyle = face; g.fillRect(0, 0, 1024, 512);
  g.lineCap = "round"; g.lineJoin = "round";
  // v6: o cabelo é uma peça 3D (HairCap), não pintura no rosto
  const lx = look * 10;
  const ey = 4, ex = 15;
  // v6b: traços do rosto ~1,35x maiores (referência: olhos, sobrancelhas, bigode e boca grandes)
  g.save(); g.translate(fx(0), fy(-4)); g.scale(1.35, 1.35); g.translate(-fx(0), -fy(-4));
  // v6b: bochechas rosadas (blush) — por baixo de tudo
  const mad = !!tint; // v7c: rosto colorido = raiva → sem blush e sobrancelha em V (referência)
  for (const side of (mad ? [] : [-1, 1])) {
    const bx = fx(side * 27 + lx), by = fy(-7);
    const grd = g.createRadialGradient(bx, by, 2, bx, by, 26);
    grd.addColorStop(0, "rgba(242,120,130,0.55)"); grd.addColorStop(1, "rgba(242,120,130,0)");
    g.fillStyle = grd; g.beginPath(); g.ellipse(bx, by, 30, 18, 0, 0, Math.PI * 2); g.fill();
  }
  for (const side of [-1, 1]) {
    const x = fx(side * ex + lx), y = fy(ey);
    g.fillStyle = INK; g.strokeStyle = INK;
    if (eyes === "closed") { g.lineWidth = 10; g.beginPath(); g.moveTo(x - 18, y + 2); g.quadraticCurveTo(x, y + 11, x + 18, y + 2); g.stroke(); }
    else if (eyes === "happy") {
      // arco grosso ^^ com cilinhos nas pontas
      g.lineWidth = 11; g.beginPath(); g.arc(x, y + 12, 18, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(x + side * 17, y + 4); g.lineTo(x + side * 26, y - 2); g.stroke();
    }
    else if (eyes === "wide") {
      g.fillStyle = "#ffffff"; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + lx * 0.6, y + 3, 12, 0, Math.PI * 2); g.fill();
    } else {
      g.beginPath(); g.ellipse(x, y, 10, 15, 0, 0, Math.PI * 2); g.fill();
      if (eyes === "angry" || (mad && eyes !== "sad")) {
        // v7c: olho de raiva da referência — pálpebra inclinada para o centro, cortando o topo do olho
        g.fillStyle = face; g.beginPath(); g.moveTo(x - 22, y - 26); g.lineTo(x + 22, y - 26);
        g.lineTo(x + 22, y + (side > 0 ? -17 : 9)); g.lineTo(x - 22, y + (side > 0 ? 9 : -17)); g.closePath(); g.fill();
        g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); g.moveTo(x - 20, y + (side > 0 ? 8 : -15)); g.lineTo(x + 20, y + (side > 0 ? -15 : 8)); g.stroke();
      } else if (eyes === "half" || eyes === "smug") {
        g.fillStyle = face; g.fillRect(x - 18, y - 24, 36, 22);
        g.strokeStyle = INK; g.lineWidth = 9; g.beginPath();
        g.moveTo(x - 19, y - 1 + (eyes === "smug" ? side * 2 : 0)); g.lineTo(x + 19, y - 3 - (eyes === "smug" ? side * 2 : 0)); g.stroke();
      }
    }
    // v6b: sobrancelhas grossas, curtas e curvas, bem marcadas
    g.strokeStyle = INK; g.lineWidth = 14; g.lineCap = "round"; g.beginPath();
    const by = fy(mad ? ey + 12 : ey + 19) - (side > 0 ? 3 : 0); // v7c: na raiva a sobrancelha desce (fica visível sob o boné)
    if (eyes === "angry" || (mad && eyes !== "sad" && eyes !== "wide")) { g.moveTo(x - side * 20, by + 8); g.lineTo(x + side * 14, by - 10); } // v7c: V de raiva (antes saía invertido = cara de preocupado)
    else if (eyes === "sad") { g.moveTo(x - side * 18, by + 8); g.lineTo(x + side * 14, by - 8); }
    else if (eyes === "wide") { g.moveTo(x - 16, by - 10); g.quadraticCurveTo(x, by - 22, x + 16, by - 10); }
    else if (eyes === "smug") { g.moveTo(x - 15, by + (side > 0 ? -8 : 2)); g.quadraticCurveTo(x, by - 6 + (side > 0 ? -8 : 2), x + 15, by + (side > 0 ? -6 : 4)); }
    else { g.moveTo(x - 15, by + 3); g.quadraticCurveTo(x, by - 7, x + 15, by + 1); }
    g.stroke();
  }
  if (s.glasses) { g.strokeStyle = INK; g.lineWidth = 7; for (const side of [-1, 1]) { g.beginPath(); g.arc(fx(side * ex + lx), fy(ey), 24, 0, Math.PI * 2); g.stroke(); } g.beginPath(); g.moveTo(fx(-ex + lx) + 24, fy(ey)); g.lineTo(fx(ex + lx) - 24, fy(ey)); g.stroke(); }
  const my = fy(s.moustache ? -22 : -17), mx = fx(lx * 0.4);
  // boca primeiro (o bigode fica por cima)
  g.lineWidth = 9; g.strokeStyle = INK; g.fillStyle = "#3a1016";
  const tongue = (cx: number, cy: number, w: number, h: number) => { g.save(); g.clip(); g.fillStyle = "#e8707e"; g.beginPath(); g.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
  g.beginPath();
  if (mouth === "smile") { g.arc(mx + 2, my - 20, 26, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); }
  else if (mouth === "grin") {
    g.moveTo(mx - 34, my - 8); g.quadraticCurveTo(mx, my + 34, mx + 34, my - 8); g.closePath(); g.fill();
    tongue(mx, my + 16, 18, 10); g.beginPath(); g.moveTo(mx - 34, my - 8); g.quadraticCurveTo(mx, my + 34, mx + 34, my - 8); g.closePath(); g.stroke();
    g.fillStyle = "#fff"; g.fillRect(mx - 24, my - 7, 48, 8);
  }
  else if (mouth === "open") { g.ellipse(mx, my + 2, 20, 22, 0, 0, Math.PI * 2); g.fill(); tongue(mx, my + 14, 13, 9); g.beginPath(); g.ellipse(mx, my + 2, 20, 22, 0, 0, Math.PI * 2); g.stroke(); }
  else if (mouth === "o") { g.ellipse(mx, my, 12, 15, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (mouth === "frown") { g.arc(mx, my + 20, 20, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); }
  else if (mouth === "wavy") { g.moveTo(mx - 22, my); g.quadraticCurveTo(mx - 11, my - 10, mx, my); g.quadraticCurveTo(mx + 11, my + 10, mx + 22, my); g.stroke(); }
  else if (mouth === "teeth") {
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect(mx - 40, my - 17, 80, 34, 9); g.fill(); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(mx - 40, my); g.lineTo(mx + 40, my); for (let q = -3; q <= 3; q++) { g.moveTo(mx + q * 11, my - 17); g.lineTo(mx + q * 11, my + 17); } g.stroke();
  } else { g.moveTo(mx - 15, my); g.lineTo(mx + 15, my); g.stroke(); }
  if (s.moustache) {
    // v6b: bigode grande com pontas enroladas em espiral e brilho
    const mc = s.hair ?? "#3a2418"; g.fillStyle = mc; g.strokeStyle = INK; g.lineWidth = 5;
    const top = fy(-12);
    g.save(); g.translate(mx, top + 6); g.scale(1.45, 1.3); g.translate(-mx, -(top + 6));
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(mx, top - 2);
      g.bezierCurveTo(mx + side * 18, top - 10, mx + side * 34, top - 4, mx + side * 40, top + 8);
      g.bezierCurveTo(mx + side * 44, top + 16, mx + side * 34, top + 20, mx + side * 30, top + 13);
      g.bezierCurveTo(mx + side * 22, top + 16, mx + side * 10, top + 16, mx, top + 10); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.arc(mx + side * 38, top + 9, 6, 0, Math.PI * 1.6 * side, side < 0); g.stroke();
      g.strokeStyle = "rgba(255,240,220,0.45)"; g.lineWidth = 3; g.beginPath(); g.moveTo(mx + side * 8, top + 1); g.quadraticCurveTo(mx + side * 20, top - 4, mx + side * 30, top + 1); g.stroke();
      g.strokeStyle = INK; g.lineWidth = 5;
    }
    g.restore();
  }
  g.restore();
  // v6.6: barba fica SÓ no queixo/costeletas (abaixo da boca, sem cobrir o rosto); stubble = barba por fazer (sombra pontilhada)
  if (s.stubble || s.beard) {
    const col = s.hair ?? "#3a2a1e";
    const rr = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
    g.save(); g.globalAlpha = s.beard ? 0.25 : 0.55; g.fillStyle = col;
    for (let i = 0; i < 1400; i++) {
      const a = (rr(i) - 0.5) * 104, lat = -30 - rr(i + 7) * 34 + (Math.abs(a) > 34 ? 18 * rr(i + 3) : 0);
      if (Math.abs(a) < 22 && lat > -36) continue; // não suja a boca
      g.beginPath(); g.arc(fx(a), fy(lat), 1.6, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  if (s.beard) { // barba curta e arredondada no queixo + faixa fina no maxilar (não cobre boca nem bochechas)
    const col = s.hair ?? "#5a3a26";
    g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 4;
    g.beginPath();
    for (let a = -40; a <= 40; a += 4) { const k = a / 40; g.lineTo(fx(a), fy(-38 - (1 - k * k) * 2 + ((a / 4) % 2 ? 1.5 : 0))); }
    for (let a = 40; a >= -40; a -= 4) { const k = a / 40; g.lineTo(fx(a), fy(-48 - (1 - k * k) * 18)); }
    g.closePath(); g.fill(); g.stroke();
  }
}

// ---------- textura da roupa (frente em x=512 de 1024; topo do corpo em y=0) ----------
// v6.3: acessórios de figurino desenhados por cima da roupa (cinto com fivela, faixa transversal)
function drawBody(g: CanvasRenderingContext2D, s: ToonSpec) {
  drawBodyBase(g, s);
  const W = 1024, H = 512, cx = 512;
  if (s.sash) {
    g.save(); g.strokeStyle = INK; g.lineWidth = 6; g.fillStyle = s.sash;
    g.beginPath(); g.moveTo(cx - 150, -10); g.lineTo(cx - 90, -10); g.lineTo(cx + 170, H * 0.78); g.lineTo(cx + 110, H * 0.78); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  if (s.belt) {
    const y = H * 0.74;
    g.fillStyle = s.belt; g.fillRect(0, y, W, 40); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(-4, y, W + 8, 40);
    g.fillStyle = "#d8b048"; g.fillRect(cx - 26, y - 4, 52, 48); g.strokeRect(cx - 26, y - 4, 52, 48);
    g.fillStyle = s.belt; g.fillRect(cx - 12, y + 10, 24, 20);
  }
}
function drawBodyBase(g: CanvasRenderingContext2D, s: ToonSpec) {
  const W = 1024, H = 512, cx = 512;
  g.fillStyle = s.coat; g.fillRect(0, 0, W, H);
  if (s.pattern === "dots") { g.fillStyle = "rgba(0,0,0,0.14)"; for (let y = 6; y < H; y += 16) for (let x = ((y / 16) % 2) * 8; x < W; x += 16) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); } }
  else if (s.pattern === "stripes") { g.fillStyle = "rgba(0,0,0,0.16)"; for (let x = 0; x < W; x += 28) g.fillRect(x, 0, 12, H); g.fillStyle = "rgba(255,255,255,0.08)"; for (let x = 14; x < W; x += 28) g.fillRect(x, 0, 3, H); }
  else if (s.pattern === "plaid") { g.fillStyle = "rgba(0,0,0,0.18)"; for (let x = 0; x < W; x += 64) g.fillRect(x, 0, 22, H); for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 22); g.strokeStyle = "rgba(255,255,255,0.18)"; g.lineWidth = 2; for (let x = 40; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 40; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
  else if (s.pattern === "armor") {
    // v6c: armadura de placas (fileiras horizontais com amarração colorida)
    const lace = s.band ?? "#e8d8a0";
    for (let y = 0; y < H; y += 46) {
      g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(0, y + 38, W, 8);
      g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, y + 2, W, 6);
      g.fillStyle = lace; for (let x = 8; x < W; x += 30) { g.fillRect(x, y + 12, 6, 20); }
    }
  }
  else if (s.pattern === "pinstripe") { g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = 3; for (let x = 0; x < W; x += 18) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } }
  g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = INK;
  const collar = s.collar ?? (s.vest ? "vest" : "shirt");
  if (collar !== "plain" && collar !== "kimono" && s.pattern !== "armor") {
    const vy = collar === "vest" ? H * 0.5 : H * 0.36;
    g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(cx - 70, 0); g.lineTo(cx, vy); g.lineTo(cx + 70, 0); g.closePath(); g.fill();
    if (collar === "vest" && s.vest) {
      g.fillStyle = s.vest; g.beginPath(); g.moveTo(cx - 70, 0); g.lineTo(cx, vy); g.lineTo(cx + 70, 0); g.lineTo(cx + 62, H * 0.98); g.lineTo(cx - 62, H * 0.98); g.closePath(); g.fill();
      g.lineWidth = 5; g.stroke();
      g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(cx - 34, 0); g.lineTo(cx, H * 0.24); g.lineTo(cx + 34, 0); g.closePath(); g.fill();
    }
    if (collar === "tie" || (collar === "vest" && !s.scarf)) {
      g.fillStyle = collar === "tie" && s.band ? s.band : "#2a2430";
      g.beginPath(); g.moveTo(cx - 10, 6); g.lineTo(cx + 10, 6); g.lineTo(cx + 15, H * 0.3); g.lineTo(cx, H * 0.36); g.lineTo(cx - 15, H * 0.3); g.closePath(); g.fill(); g.lineWidth = 3; g.stroke();
    }
    if (collar === "bowtie") { g.fillStyle = "#1c1a22"; g.beginPath(); g.moveTo(cx, 18); g.lineTo(cx - 30, 4); g.lineTo(cx - 30, 34); g.closePath(); g.moveTo(cx, 18); g.lineTo(cx + 30, 4); g.lineTo(cx + 30, 34); g.closePath(); g.fill(); }
  }
  if (collar === "kimono") {
    // v6c: quimono/gola cruzada (esquerda sobre a direita) + faixa na cintura — sem botões nem bolsos ocidentais
    g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(cx - 80, 0); g.lineTo(cx + 30, H * 0.5); g.lineTo(cx + 60, H * 0.5); g.lineTo(cx - 40, 0); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(cx - 80, 0); g.lineTo(cx + 30, H * 0.5); g.moveTo(cx + 80, 0); g.lineTo(cx - 6, H * 0.34); g.stroke();
    g.fillStyle = s.scarf ?? s.band ?? "#7a1a22"; g.fillRect(0, H * 0.6, W, 56); g.lineWidth = 6; g.strokeRect(-4, H * 0.6, W + 8, 56);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, H - 14, W, 14);
    return;
  }
  if (s.pattern === "armor") { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, H - 14, W, 14); g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(cx - 90, 0); g.lineTo(cx, 70); g.lineTo(cx + 90, 0); g.stroke(); return; }
  // v6b: roupa desenhada como ilustração — lapelas e bolsos contornados com traço grosso, botões grandes em fileira dupla
  g.lineWidth = 8; g.strokeStyle = INK;
  g.beginPath(); g.moveTo(cx - 92, 0); g.lineTo(cx - 24, H * 0.48); g.moveTo(cx + 92, 0); g.lineTo(cx + 24, H * 0.48); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(cx, H * 0.48); g.lineTo(cx, H); g.stroke();
  for (const sd of [-1, 1]) { g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(cx + sd * 150 - (sd > 0 ? 0 : 64), H * 0.7, 64, 34); }
  const bcol = s.buttons ?? "#1c1416";
  for (let q = 0; q < 3; q++) for (const sd of [-1, 1]) {
    const bx = cx + sd * 38, by = H * (0.42 + q * 0.17);
    g.fillStyle = bcol; g.beginPath(); g.arc(bx, by, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.arc(bx - 4, by - 5, 4, 0, Math.PI * 2); g.fill();
  }
  if (s.chain) { g.strokeStyle = "#e9c35a"; g.lineWidth = 6; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(cx + 38, H * 0.6); g.quadraticCurveTo(cx + 90, H * 0.8, cx + 140, H * 0.64); g.stroke(); g.setLineDash([]); }
  g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, H - 14, W, 14);
}

// ---------- peças ----------
const Hull: React.FC<{ geometry: THREE.BufferGeometry; scale: number }> = ({ geometry, scale }) => (
  <mesh geometry={geometry} material={OUTLINE} scale={1 + (scale - 1) * 1.6} /> // v7c: contorno ~60% mais grosso (referência)
);

const Seg: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; r: number; material?: THREE.Material }> = ({ a, b, r, material = LIMB }) => {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, d.length());
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  return <mesh geometry={UNIT_CYL} material={material} position={mid} quaternion={q} scale={[r, len, r]} castShadow />;
};
const Ball: React.FC<{ at: THREE.Vector3; r: number; material?: THREE.Material; outline?: number }> = ({ at, r, material = LIMB, outline }) => (
  <group position={at}>
    <mesh geometry={UNIT_SPH} material={material} scale={r} castShadow />
    {outline ? <mesh geometry={UNIT_SPH} material={OUTLINE} scale={r * outline} /> : null}
  </group>
);

// alvos da mão em relação ao ombro (x para fora, y para cima, z para a frente), metros com k=1
const ARM_TARGETS: Record<Arm, { hand: V3; elbow: V3 }> = {
  down: { hand: [0.1, -0.42, 0.06], elbow: [0.17, -0.2, -0.01] }, // v6b: cotovelo para fora, mão perto do quadril (referência)
  hips: { hand: [0.03, -0.3, 0.06], elbow: [0.24, -0.15, -0.03] },
  wave: { hand: [0.24, 0.36, 0.06], elbow: [0.27, 0.04, 0.02] },
  point: { hand: [0.46, 0.08, 0.2], elbow: [0.23, 0.0, 0.08] },
  hold: { hand: [-0.06, -0.16, 0.3], elbow: [0.14, -0.2, 0.12] },
  up: { hand: [0.16, 0.46, 0.04], elbow: [0.2, 0.2, 0.0] },
  cross: { hand: [-0.14, -0.15, 0.25], elbow: [0.1, -0.2, 0.2] },
  shrug: { hand: [0.36, 0.04, 0.12], elbow: [0.2, -0.16, 0.04] },
  drink: { hand: [-0.08, 0.3, 0.3], elbow: [0.14, -0.08, 0.2] },
  warm: { hand: [-0.07, -0.2, 0.27], elbow: [0.15, -0.18, 0.12] },
};

const HeldProp: React.FC<{ prop: Prop; at: THREE.Vector3; side: number; k: number; t: number }> = ({ prop, at, side, k, t }) => {
  const s = k;
  switch (prop) {
    case "coin": return <mesh position={[at.x, at.y + 0.08 * s + Math.abs(Math.sin(t * 3)) * 0.04, at.z + 0.03]} rotation={[Math.PI / 2, t * 4, 0]}><cylinderGeometry args={[0.06 * s, 0.06 * s, 0.015 * s, 20]} /><meshStandardMaterial color="#e9c35a" metalness={0.8} roughness={0.25} emissive="#7a5a10" emissiveIntensity={0.3} /></mesh>;
    case "newspaper": return <group position={[at.x - side * 0.1 * s, at.y + 0.1 * s, at.z + 0.06]}><mesh><boxGeometry args={[0.36 * s, 0.46 * s, 0.01]} /><meshStandardMaterial color="#efe9da" roughness={0.9} /></mesh><mesh position={[0, 0.16 * s, 0.006]}><boxGeometry args={[0.3 * s, 0.05 * s, 0.002]} /><meshStandardMaterial color="#2a2430" /></mesh>{[0.05, -0.02, -0.09, -0.16].map((y) => <mesh key={y} position={[0, y * s, 0.006]}><boxGeometry args={[0.28 * s, 0.018 * s, 0.002]} /><meshStandardMaterial color="#7a746a" /></mesh>)}</group>;
    case "mug": case "teacup": return <mesh position={[at.x, at.y + 0.05 * s, at.z + 0.05]}><cylinderGeometry args={[0.06 * s, 0.05 * s, 0.12 * s, 16]} /><meshStandardMaterial color={prop === "mug" ? "#8a5a3a" : "#f4f0e6"} roughness={0.5} /></mesh>;
    case "cane": return <Seg a={new THREE.Vector3(at.x, at.y, at.z)} b={new THREE.Vector3(at.x + side * 0.05, 0.02, at.z + 0.05)} r={0.018 * s} material={solid("#3a2418", 0.5)} />;
    case "sandwich": return <mesh position={[at.x, at.y + 0.04 * s, at.z + 0.06]}><boxGeometry args={[0.16 * s, 0.07 * s, 0.12 * s]} /><meshStandardMaterial color="#e0b070" /></mesh>;
    case "plate": return <mesh position={[at.x, at.y + 0.02, at.z + 0.08]}><cylinderGeometry args={[0.13 * s, 0.1 * s, 0.02 * s, 24]} /><meshStandardMaterial color="#f4f0e6" /></mesh>;
    case "sword": return (
      <group position={[at.x, at.y, at.z + 0.04]} rotation={[0, 0, side * -0.25]}>
        <mesh position={[0, -0.06 * s, 0]}><cylinderGeometry args={[0.018 * s, 0.018 * s, 0.2 * s, 8]} /><meshStandardMaterial color="#1c1416" /></mesh>
        <mesh position={[0, 0.05 * s, 0]}><cylinderGeometry args={[0.05 * s, 0.05 * s, 0.015 * s, 16]} /><meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.3} /></mesh>
        <mesh position={[0, 0.42 * s, 0]} scale={[1, 1, 0.25]}><boxGeometry args={[0.05 * s, 0.72 * s, 0.05 * s]} /><meshStandardMaterial color="#e8ecf2" metalness={0.9} roughness={0.15} /></mesh>
      </group>
    );
    case "bomb": return (
      <group position={[at.x, at.y + 0.1 * s, at.z + 0.06]}>
        <mesh castShadow><sphereGeometry args={[0.13 * s, 24, 16]} /><meshStandardMaterial color="#17171c" metalness={0.4} roughness={0.35} /></mesh>
        <mesh position={[0, 0.14 * s, 0]}><cylinderGeometry args={[0.035 * s, 0.035 * s, 0.05 * s, 12]} /><meshStandardMaterial color="#3a3a40" /></mesh>
        <mesh position={[0.03 * s, 0.2 * s, 0]} rotation={[0, 0, -0.5]}><cylinderGeometry args={[0.007 * s, 0.007 * s, 0.1 * s, 6]} /><meshStandardMaterial color="#c9a070" /></mesh>
      </group>
    );
    case "torch": return (
      <group position={[at.x, at.y, at.z + 0.04]}>
        <mesh position={[0, 0.15 * s, 0]}><cylinderGeometry args={[0.025 * s, 0.03 * s, 0.5 * s, 8]} /><meshStandardMaterial color="#5a3a22" /></mesh>
        <mesh position={[0, 0.46 * s + Math.sin(t * 13) * 0.01, 0]}><coneGeometry args={[0.07 * s, 0.22 * s, 10]} /><meshStandardMaterial color="#ffb040" emissive="#ff8a20" emissiveIntensity={3} /></mesh>
        <pointLight position={[0, 0.5 * s, 0.1]} intensity={3} distance={5} decay={2} color="#ff9a40" />
      </group>
    );
    case "scroll": return <mesh position={[at.x, at.y + 0.04 * s, at.z + 0.06]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.04 * s, 0.04 * s, 0.3 * s, 14]} /><meshStandardMaterial color="#efe2c0" roughness={0.8} /></mesh>;
    case "tray": return (
      <group position={[at.x, at.y + 0.02, at.z + 0.1]} rotation={[0.25, 0, 0]}>
        <mesh><boxGeometry args={[0.36 * s, 0.015 * s, 0.26 * s]} /><meshStandardMaterial color="#8a8478" metalness={0.6} roughness={0.5} /></mesh>
        <mesh position={[0, 0.012 * s, 0]}><boxGeometry args={[0.3 * s, 0.012 * s, 0.2 * s]} /><meshStandardMaterial color="#7a5a3a" roughness={0.9} /></mesh>
      </group>
    );
    case "whip": return <Seg a={new THREE.Vector3(at.x, at.y, at.z)} b={new THREE.Vector3(at.x + side * 0.4 * s, at.y + 0.3 * s, at.z + 0.1)} r={0.012 * s} material={solid("#3a2418", 0.6)} />;
    default: return null;
  }
};

// Chapéus 3D (base na altura do topo da cabeça)
const Hat3D: React.FC<{ s: ToonSpec; r: number }> = ({ s, r }) => {
  const hc = s.hatColor ?? "#2a2a33";
  const m = solid(hc, 0.45);
  const band = s.band ? solid(s.band, 0.5) : null;
  const stripeTex = useMemo(() => {
    if (s.hat !== "stripecap") return null;
    const c = document.createElement("canvas"); c.width = 512; c.height = 64;
    const g = c.getContext("2d")!; g.fillStyle = hc; g.fillRect(0, 0, 512, 64); g.fillStyle = s.band ?? "#e8e4dc";
    for (let x = 0; x < 512; x += 32) g.fillRect(x, 0, 14, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, [s.hat, hc, s.band]);
  const geos = useMemo(() => ({
    topCrown: new THREE.CylinderGeometry(r * 0.6, r * 0.64, r * 1.12, 32),
    brim: new THREE.CylinderGeometry(r * 1.0, r * 1.0, r * 0.07, 40),
    band: new THREE.CylinderGeometry(r * 0.645, r * 0.645, r * 0.2, 32),
    dome: new THREE.SphereGeometry(r * 0.74, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    domeBand: new THREE.CylinderGeometry(r * 0.75, r * 0.75, r * 0.16, 32),
    capCrown: new THREE.SphereGeometry(r * 1.0, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    visor: new THREE.CylinderGeometry(r * 0.62, r * 0.62, r * 0.05, 24, 1, false, -Math.PI / 2, Math.PI),
    button: new THREE.SphereGeometry(r * 0.09, 12, 8),
    cabCrown: new THREE.CylinderGeometry(r * 0.98, r * 0.84, r * 0.42, 32),
    cabBand: new THREE.CylinderGeometry(r * 0.855, r * 0.855, r * 0.14, 32),
    helmet: new THREE.SphereGeometry(r * 0.88, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    boaterCrown: new THREE.CylinderGeometry(r * 0.66, r * 0.66, r * 0.36, 32),
    boaterBrim: new THREE.CylinderGeometry(r * 1.15, r * 1.15, r * 0.05, 40),
  }), [r]);
  const O = 1.1;
  switch (s.hat) {
    case "top": return (
      <group>
        <group position={[0, r * 0.6, 0]}><mesh geometry={geos.topCrown} material={m} castShadow /><Hull geometry={geos.topCrown} scale={O} /></group>
        {band ? <mesh geometry={geos.band} material={band} position={[0, r * 0.15, 0]} /> : null}
        <group position={[0, r * 0.03, 0]}><mesh geometry={geos.brim} material={m} castShadow /><Hull geometry={geos.brim} scale={1.06} /></group>
      </group>
    );
    case "bowler": return (
      <group>
        <group position={[0, r * 0.02, 0]} scale={[1, 0.95, 1]}><mesh geometry={geos.dome} material={m} castShadow /><Hull geometry={geos.dome} scale={O} /></group>
        {band ? <mesh geometry={geos.domeBand} material={band} position={[0, r * 0.08, 0]} /> : null}
        <group position={[0, r * 0.02, 0]} scale={[1, 1, 1.05]}><mesh geometry={geos.brim} material={m} castShadow /><Hull geometry={geos.brim} scale={1.06} /></group>
      </group>
    );
    case "flatcap": case "stripecap": {
      const crownMat = stripeTex ? new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 }) : m;
      return (
        <group position={[0, -r * 0.05, r * 0.05]} rotation={[-0.12, 0, 0]}>
          <group scale={[1.02, 0.42, 1.08]}><mesh geometry={geos.capCrown} material={crownMat} castShadow /><Hull geometry={geos.capCrown} scale={O} /></group>
          <mesh geometry={geos.button} material={m} position={[0, r * 0.42, 0]} />
          <group position={[0, r * 0.02, r * 0.78]} rotation={[0.3, 0, 0]}><mesh geometry={geos.visor} material={solid(shadeHex(hc, 0.7), 0.4)} castShadow /><Hull geometry={geos.visor} scale={1.06} /></group>
        </group>
      );
    }
    case "cabbie": return (
      <group position={[0, -r * 0.02, 0]}>
        <group position={[0, r * 0.24, 0]}><mesh geometry={geos.cabCrown} material={m} castShadow /><Hull geometry={geos.cabCrown} scale={1.05} /></group>
        {band ? <mesh geometry={geos.cabBand} material={band} position={[0, r * 0.1, 0]} /> : null}
        <mesh position={[0, r * 0.26, r * 0.86]}><sphereGeometry args={[r * 0.09, 12, 8]} /><meshStandardMaterial color="#e9c35a" metalness={0.7} roughness={0.3} /></mesh>
        <group position={[0, r * 0.02, r * 0.6]} rotation={[0.35, 0, 0]}><mesh geometry={geos.visor} material={solid("#121016", 0.2, { metalness: 0.3 })} castShadow /><Hull geometry={geos.visor} scale={1.06} /></group>
      </group>
    );
    case "helmet": return (
      <group>
        <group scale={[1, 1.05, 1.08]}><mesh geometry={geos.helmet} material={m} castShadow /><Hull geometry={geos.helmet} scale={O} /></group>
        <group position={[0, 0, 0]}><mesh geometry={geos.brim} material={m} /><Hull geometry={geos.brim} scale={1.06} /></group>
        <mesh geometry={geos.button} material={m} position={[0, r * 0.92, 0]} />
      </group>
    );
    case "kabuto": {
      // v6c: capacete de samurai — tigela escura com aba de nuca em placas e crista dourada em V
      const gold = solid(s.band ?? "#d4a637", 0.3, { metalness: 0.7 });
      return (
        <group>
          <group scale={[1.02, 1.0, 1.06]}><mesh geometry={geos.helmet} material={m} castShadow /><Hull geometry={geos.helmet} scale={O} /></group>
          {[0, 1, 2].map((q) => <mesh key={q} position={[0, -r * (0.05 + q * 0.16), -r * 0.08]} scale={[1, 0.18, 1]}><cylinderGeometry args={[r * (0.98 + q * 0.08), r * (1.02 + q * 0.08), r * 0.9, 32, 1, true, Math.PI * 0.55, Math.PI * 0.9]} /><meshStandardMaterial color={shadeHex(hc, 1 - q * 0.08)} side={THREE.DoubleSide} roughness={0.5} /></mesh>)}
          {[-1, 1].map((sd) => <mesh key={sd} material={gold} position={[sd * r * 0.32, r * 0.95, r * 0.55]} rotation={[0.2, 0, sd * -0.45]}><boxGeometry args={[r * 0.08, r * 0.9, r * 0.04]} /></mesh>)}
          <mesh material={gold} position={[0, r * 0.52, r * 0.78]}><sphereGeometry args={[r * 0.12, 14, 10]} /></mesh>
        </group>
      );
    }
    case "jingasa": return (
      // v6c: chapéu cônico largo (ashigaru / camponês)
      <group position={[0, r * 0.12, 0]}>
        <mesh material={m} position={[0, r * 0.3, 0]} castShadow><coneGeometry args={[r * 1.12, r * 0.62, 40, 1, true]} /></mesh>
        <mesh material={OUTLINE} position={[0, r * 0.3, 0]} scale={1.065}><coneGeometry args={[r * 1.12, r * 0.62, 40, 1, true]} /></mesh>
        {band ? <mesh material={band} position={[0, r * 0.6, 0]}><sphereGeometry args={[r * 0.1, 12, 8]} /></mesh> : null}
      </group>
    );
    case "headband": return (
      // v6c: faixa na testa (hachimaki) com nó atrás
      <group position={[0, -r * 0.3, 0]}>
        <mesh material={m}><cylinderGeometry args={[r * 1.0, r * 1.0, r * 0.16, 40, 1, true]} /></mesh>
        <mesh material={OUTLINE} scale={[1.05, 1.18, 1.05]}><cylinderGeometry args={[r * 1.0, r * 1.0, r * 0.16, 40, 1, true]} /></mesh>
        {band ? <mesh material={band} position={[0, 0, r * 1.0]}><sphereGeometry args={[r * 0.09, 12, 8]} /></mesh> : null}
        {[-1, 1].map((sd) => <mesh key={sd} material={m} position={[sd * r * 0.12, -r * 0.12, -r * 1.02]} rotation={[0.5, 0, sd * 0.5]}><boxGeometry args={[r * 0.1, r * 0.34, r * 0.03]} /></mesh>)}
      </group>
    );
    case "boater": return (
      <group>
        <group position={[0, r * 0.2, 0]}><mesh geometry={geos.boaterCrown} material={m} castShadow /><Hull geometry={geos.boaterCrown} scale={1.05} /></group>
        {band ? <mesh geometry={geos.domeBand} material={band} position={[0, r * 0.1, 0]} scale={[0.9, 1, 0.9]} /> : null}
        <group position={[0, r * 0.02, 0]}><mesh geometry={geos.boaterBrim} material={m} castShadow /><Hull geometry={geos.boaterBrim} scale={1.05} /></group>
      </group>
    );
    default: return null;
  }
};

// v6: cabelo 3D — calota sobre a cabeça, linha do cabelo alta na testa e baixa atrás (com contorno)
const hairGeoCache = new Map<string, THREE.BufferGeometry>();
function hairGeo(style: string, r: number) {
  const key = style + r.toFixed(4);
  const hit = hairGeoCache.get(key); if (hit) return hit;
  const R = r * 1.035;
  const g = new THREE.SphereGeometry(R, 72, 36, 0, Math.PI * 2, 0, Math.PI * 0.72);
  const pos = g.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let th = Math.acos(Math.max(-1, Math.min(1, v.y / R)));
    const az = Math.atan2(v.x, v.z); // 0 = frente
    const front = Math.cos(az); // 1 frente, -1 trás
    // limite (theta, a partir do topo): testa ~ 0.30π, lados 0.5π, nuca 0.66π
    const fr = front > 0 ? Math.pow(front, 0.45) : 0; // testa alta, laterais caem rápido para a altura da orelha
    let lim = front > 0 ? 0.47 * Math.PI - fr * (style === "fringe" ? 0.15 : 0.23) * Math.PI : 0.47 * Math.PI + (-front) * 0.17 * Math.PI;
    if (style === "fringe" && front > 0.55) lim += (Math.abs(Math.sin(az * 9)) * 0.03) * Math.PI; // franja em mechas
    if (style === "side" && front > 0.3) lim -= Math.max(0, Math.sin(az)) * 0.05 * Math.PI; // risca de lado
    th = Math.min(th, lim);
    const bump = style === "curly" ? 1 + 0.06 * Math.max(0, Math.sin(az * 7) * Math.sin(th * 9)) : 1;
    const rr = R * bump;
    pos.setXYZ(i, rr * Math.sin(th) * Math.sin(az), rr * Math.cos(th), rr * Math.sin(th) * Math.cos(az));
  }
  g.computeVertexNormals();
  hairGeoCache.set(key, g); return g;
}
const HairCap: React.FC<{ s: ToonSpec; r: number }> = ({ s, r }) => {
  const style = s.hairStyle ?? (s.hair ? "side" : "bald");
  if (!s.hair || style === "bald") return null;
  if (style === "topknot") {
    const m = solid(s.hair, 0.75);
    return (
      <group>
        {[-1, 1].map((sd) => <mesh key={sd} material={m} position={[sd * r * 0.62, r * 0.45, -r * 0.4]} scale={[r * 0.38, r * 0.42, r * 0.6]}><sphereGeometry args={[1, 18, 12]} /></mesh>)}
        <mesh material={m} position={[0, r * 0.42, -r * 0.8]} scale={[r * 0.6, r * 0.45, r * 0.3]}><sphereGeometry args={[1, 18, 12]} /></mesh>
        <group position={[0, r * 1.02, -r * 0.05]} rotation={[0.25, 0, 0]}><mesh material={m} scale={[r * 0.09, r * 0.09, r * 0.34]}><capsuleGeometry args={[1, 1, 6, 12]} /></mesh></group>
      </group>
    );
  }
  if (s.hat && s.hat !== "none" && s.hat !== "headband" && style !== "curly") {
    // v6b: de chapéu, só as costeletas/tufos escuros aparecem dos lados (como nas referências)
    const m = solid(s.hair, 0.75);
    return (
      <group>
        {[-1, 1].map((sd) => (
          <group key={sd} position={[sd * r * 0.93, r * 0.36, -r * 0.12]} rotation={[0, sd * 0.5, sd * 0.5]}>
            <mesh material={m} scale={[r * 0.07, r * 0.2, r * 0.16]}><sphereGeometry args={[1, 14, 10]} /></mesh>
            <mesh material={OUTLINE} scale={[r * 0.07 * 1.4, r * 0.2 * 1.12, r * 0.16 * 1.15]}><sphereGeometry args={[1, 14, 10]} /></mesh>
          </group>
        ))}
      </group>
    );
  }
  const g = hairGeo(style === "bun" || style === "long" ? "side" : style, r);
  const m = solid(s.hair, 0.75);
  return (
    <group>
      <mesh geometry={g} material={m} castShadow />
      <mesh geometry={g} material={OUTLINE} scale={1.08} />
      {style === "bun" ? <group position={[0, r * 0.98, -r * 0.18]}><mesh material={m} scale={r * 0.36} castShadow><sphereGeometry args={[1, 20, 14]} /></mesh><mesh material={OUTLINE} scale={r * 0.36 * 1.08}><sphereGeometry args={[1, 20, 14]} /></mesh></group> : null}
      {style === "long" ? <group position={[0, -r * 0.35, -r * 0.42]} rotation={[0.12, 0, 0]}><mesh material={m} scale={[r * 0.98, r * 1.05, r * 0.5]} castShadow><sphereGeometry args={[1, 24, 16]} /></mesh><mesh material={OUTLINE} scale={[r * 0.98 * 1.04, r * 1.05 * 1.03, r * 0.5 * 1.08]}><sphereGeometry args={[1, 24, 16]} /></mesh></group> : null}
    </group>
  );
};

export type Toon3DAction = "stand" | "talk" | "walk" | "sit" | "crouch";
type Path = { from: V3; to: V3; start?: number; end?: number };

export const Toon3D: React.FC<{
  spec: ToonSpec; pose?: Omit<ToonPose, "t">; pos: V3; path?: Path; seed?: number;
  turn?: number; // -1..1: gira o corpo para a direita/esquerda da câmera (3/4)
  lean?: number; // -1..1: inclina o tronco para a frente (para a câmera) / para trás
  action?: Toon3DAction; facePoint?: V3 | null; // se dado, o corpo vira para esse ponto (ex.: outro personagem)
}> = ({ spec, pose = {}, pos, path, seed = 0, turn = 0, lean = 0, action = "stand", facePoint = null }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps + seed * 1.37;
  const k = (spec.height ?? 1) * T3D_SCALE;
  const M = toon3dMetrics(k, spec.wide ?? 1);
  const root = useRef<THREE.Group>(null);
  const yawRef = useRef(0);

  // caminho de caminhada
  let p: V3 = pos; let walking = false; let moveDir: V3 | null = null;
  if (path) {
    const s0 = path.start ?? 0, e0 = path.end ?? s0 + 3;
    const kk = Math.min(1, Math.max(0, (frame / fps - s0) / (e0 - s0)));
    p = [path.from[0] + (path.to[0] - path.from[0]) * kk, path.from[1] + (path.to[1] - path.from[1]) * kk, path.from[2] + (path.to[2] - path.from[2]) * kk];
    walking = kk > 0 && kk < 1;
    if (walking) moveDir = [path.to[0] - path.from[0], 0, path.to[2] - path.from[2]];
  }
  const sit = action === "sit" || !!pose.sit;
  const crouch = action === "crouch";
  const talk = action === "talk" || !!pose.talk;

  // texturas (rosto redesenhado só quando a expressão muda)
  const face = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return { c, g: c.getContext("2d")!, tex, key: "" };
  }, []);
  const blink = (t % 3.7) < 0.12;
  const eyes: Eyes = blink ? "closed" : pose.eyes ?? "dot";
  const mouth: Mouth = talk ? (pose.mouthOpen !== undefined ? (pose.mouthOpen > 0.6 ? "open" : pose.mouthOpen > 0.25 ? "o" : "flat") : Math.sin(t * 22) > 0.1 ? "open" : "flat") : pose.mouth ?? "smile";
  const faceKey = [eyes, mouth, (pose.look ?? 0).toFixed(2), pose.faceTint ?? "", JSON.stringify(spec)].join("|");
  if (face.key !== faceKey) { drawFace(face.g, spec, eyes, mouth, pose.look ?? 0, pose.faceTint); face.tex.needsUpdate = true; face.key = faceKey; }
  const bodyTex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
    drawBody(c.getContext("2d")!, spec);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
  }, [JSON.stringify(spec)]);

  const geos = useMemo(() => {
    const prof: THREE.Vector2[] = [];
    const R = M.bodyR, H = M.bodyH;
    const curve = (y: number) => { // largura do feijão em função da altura (0..1)
      if (y < 0.08) return R * (0.55 + y / 0.08 * 0.42);
      if (y < 0.55) return R * (0.97 + Math.sin((y - 0.08) / 0.47 * Math.PI / 2) * 0.03);
      return R * (1.0 - Math.pow((y - 0.55) / 0.45, 2.2) * 0.3);
    };
    prof.push(new THREE.Vector2(0.0001, 0));
    for (let i = 0; i <= 24; i++) { const y = i / 24; prof.push(new THREE.Vector2(curve(y), y * H)); }
    prof.push(new THREE.Vector2(0.0001, H));
    const body = new THREE.LatheGeometry(prof, 40);
    const head = new THREE.SphereGeometry(M.headR, 48, 32);
    return { body, head };
  }, [M.bodyR, M.bodyH, M.headR]);

  // v8: rosto fosco e claro por igual (sem reflexo do céu em cima dos olhos)
  const faceMat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ map: face.tex, color: "#e4e2de", roughness: 1, emissive: "#fff6ea", emissiveMap: face.tex, emissiveIntensity: 0.2 }); m.envMapIntensity = 0.05; return m; }, [face.tex]);
  const bodyMat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 1, emissive: "#ffffff", emissiveMap: bodyTex, emissiveIntensity: 0.16 }); m.envMapIntensity = 0.2; return m; }, [bodyTex]);

  // ---- pose do corpo ----
  const breath = Math.sin(t * 2.2) * 0.012;
  const bob = walking ? Math.abs(Math.sin(t * 8)) * 0.04 : 0;
  const bodyBase = sit ? 0.2 * k : crouch ? 0.24 * k : M.bodyBase + bob;
  const idleRock = Math.sin(t * 1.7) * 0.03 + (talk ? Math.sin(t * 4.3) * 0.03 : 0);
  const forward = idleRock + (lean * 0.32) + (crouch ? 0.22 : 0) + (talk ? Math.sin(t * 3.1) * 0.03 : 0);
  const headNod = talk ? Math.sin(t * 6.3) * 0.05 : Math.sin(t * 1.3) * 0.02;
  const torsoTop = bodyBase + M.bodyH * 0.9;

  // ombros e quadris em coordenadas do personagem
  const shoulderY = bodyBase + M.bodyH * 0.68;
  const hipY = bodyBase + 0.04 * k;
  const armFor = (side: -1 | 1, a: Arm) => {
    const T = ARM_TARGETS[a] ?? ARM_TARGETS.down;
    const swing = walking ? Math.sin(t * 8 + (side > 0 ? Math.PI : 0)) * 0.12 : Math.sin(t * 2.2 + side) * 0.012;
    const wave = a === "wave" ? Math.sin(t * 9) * 0.06 : 0;
    // v3.4: quem fala gesticula (mãos sobem e descem em ritmo de fala), quem escuta balança levemente
    const gest = talk && (a === "down" || a === "point" || a === "shrug") ? Math.max(0, Math.sin(t * 4.3 + side * 1.7)) * 0.16 : 0;
    const S = new THREE.Vector3(side * M.bodyR * 0.86, shoulderY, 0.02);
    const E = new THREE.Vector3(S.x + side * T.elbow[0] * k, S.y + T.elbow[1] * k, S.z + T.elbow[2] * k + swing * 0.5);
    const Hh = new THREE.Vector3(S.x + side * (T.hand[0] * k + wave + gest * 0.4), S.y + T.hand[1] * k + gest * k, S.z + T.hand[2] * k + swing + gest * 0.8 * k);
    E.y += gest * 0.4 * k; E.z += gest * 0.3 * k;
    if (crouch && a === "down") { Hh.set(side * 0.16 * k, 0.34 * k, 0.26 * k); E.set(side * 0.3 * k, shoulderY - 0.12 * k, 0.12 * k); }
    return { S, E, H: Hh };
  };
  const aL = armFor(-1, pose.armL ?? "down"), aR = armFor(1, pose.armR ?? "down");

  const legFor = (side: -1 | 1) => {
    const hip = new THREE.Vector3(side * 0.1 * k * (spec.wide ?? 1), hipY, 0);
    if (sit) {
      const knee = new THREE.Vector3(side * 0.14 * k, 0.34 * k, 0.3 * k);
      const foot = new THREE.Vector3(side * 0.16 * k, 0.05 * k, 0.4 * k);
      return { hip, knee, foot };
    }
    if (crouch) {
      const knee = new THREE.Vector3(side * 0.2 * k, 0.38 * k, 0.28 * k);
      const foot = new THREE.Vector3(side * 0.17 * k, 0.05 * k, 0.06 * k);
      return { hip, knee, foot };
    }
    const sw = walking ? Math.sin(t * 8 + (side > 0 ? Math.PI : 0)) * 0.16 : 0;
    const lift = walking ? Math.max(0, Math.cos(t * 8 + (side > 0 ? Math.PI : 0))) * 0.06 : 0;
    const foot = new THREE.Vector3(side * 0.13 * k, 0.05 * k + lift, 0.03 + sw);
    const bend = side > 0 && !walking ? 0.05 : 0.02; // contrapposto
    const knee = new THREE.Vector3((hip.x + foot.x) / 2 + side * bend * 0.5, (hip.y + foot.y) / 2, (hip.z + foot.z) / 2 + bend + sw * 0.3);
    return { hip, knee, foot };
  };
  const lL = legFor(-1), lR = legFor(1);

  // ---- orientação: para a câmera (+ giro 3/4) ou para outro personagem / direção da caminhada ----
  useFrame(({ camera }) => {
    if (!root.current) return;
    const px = root.current.position.x, pz = root.current.position.z;
    let yaw: number;
    if (moveDir && (moveDir[0] || moveDir[2])) yaw = Math.atan2(moveDir[0], moveDir[2]);
    else if (facePoint) {
      const toCam = Math.atan2(camera.position.x - px, camera.position.z - pz);
      const toPt = Math.atan2(facePoint[0] - px, facePoint[2] - pz);
      let d = toPt - toCam; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      yaw = toCam + Math.max(-0.9, Math.min(0.9, d * 0.6)); // vira para o outro sem dar as costas à câmera
    } else yaw = Math.atan2(camera.position.x - px, camera.position.z - pz) + turn * 0.85;
    root.current.rotation.y = yaw; yawRef.current = yaw;
  });

  // todos os meshes do personagem na camada de personagens (sem o traço do cenário; o contorno é a casca)
  useLayoutEffect(() => { root.current?.traverse((o) => o.layers.set(LAYER_CHAR)); });

  const prop = pose.prop ?? "none";
  const propHand = (pose.propHand ?? "R") === "R" ? aR : aL;
  const propSide = (pose.propHand ?? "R") === "R" ? 1 : -1;
  const limbR = 0.024 * k; // v6b: traço preto grosso (~7% da largura da cabeça)
  const handR = 0.042 * k;
  const pivot = new THREE.Vector3(0, hipY, 0);
  return (
    <group ref={root} position={[p[0], p[1], p[2]]}>
      {/* pernas e sapatos (fora da inclinação do tronco) */}
      {[lL, lR].map((L, i) => (
        <group key={"leg" + i}>
          <Seg a={L.hip} b={L.knee} r={limbR} /><Seg a={L.knee} b={L.foot} r={limbR} />
          <Ball at={L.knee} r={limbR} />
          <mesh geometry={UNIT_SPH} material={SHOE} position={[L.foot.x, L.foot.y - 0.02 * k, L.foot.z + 0.035 * k]} scale={[0.045 * k, 0.03 * k, 0.085 * k]} castShadow />
        </group>
      ))}
      {sit ? <mesh position={[0, 0.1 * k, -0.02]} castShadow receiveShadow><boxGeometry args={[0.6 * k, 0.2 * k, 0.4 * k]} /><meshStandardMaterial color="#7a5233" roughness={0.9} /></mesh> : null}
      {/* tronco, braços, cabeça e chapéu inclinam juntos a partir do quadril */}
      <group position={pivot} rotation={[forward, 0, -lean * 0.08]}>
        <group position={[0, -pivot.y, 0]}>
          <group position={[0, bodyBase, 0]} rotation={[0, Math.PI, 0]} scale={[1, 1 + breath, 1]}>
            <mesh geometry={geos.body} material={bodyMat} castShadow />
            <mesh geometry={geos.body} material={OUTLINE} scale={[1.14, 1.04, 1.14]} position={[0, -0.008, 0]} />
          </group>
          {spec.swords ? (
            // v6.2: daishō — espada longa e curta embainhadas no lado esquerdo da cintura, inclinadas para trás
            <group position={[M.bodyR * 0.95, bodyBase + M.bodyH * 0.38, 0.02 * k]} rotation={[0, 0, 0]}>
              {[[0.95, 0.03, 0.0], [0.62, -0.03, 0.05]].map(([len, dz, dy], q) => (
                <group key={q} position={[0, dy * k, dz * k]} rotation={[0.25, 0, Math.PI / 2 - 0.35]}>
                  <mesh position={[0, -len * 0.18 * k, 0]} castShadow><cylinderGeometry args={[0.032 * k, 0.036 * k, len * 0.62 * k, 10]} /><meshStandardMaterial color="#1a1416" roughness={0.4} /></mesh>
                  <mesh position={[0, len * 0.14 * k, 0]}><cylinderGeometry args={[0.05 * k, 0.05 * k, 0.014 * k, 16]} /><meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.3} /></mesh>
                  <mesh position={[0, len * 0.26 * k, 0]}><cylinderGeometry args={[0.02 * k, 0.02 * k, len * 0.22 * k, 8]} /><meshStandardMaterial color="#e8e0cc" roughness={0.7} /></mesh>
                  <mesh position={[0, len * 0.26 * k, 0]} scale={[1.25, 1.02, 1.25]}><cylinderGeometry args={[0.02 * k, 0.02 * k, len * 0.22 * k, 8]} /><meshBasicMaterial color={INK} side={THREE.BackSide} /></mesh>
                </group>
              ))}
            </group>
          ) : null}
          {(spec.shoulders ?? (spec.pattern === "armor" ? "armor" : "none")) !== "none" ? [aL, aR].map((A, i) => {
            const kind = spec.shoulders ?? "armor";
            const col = kind === "epaulette" ? "#d4a637" : spec.coat;
            const sd = i === 0 ? -1 : 1;
            return (
              <group key={"sh" + i} position={[A.S.x + sd * 0.02 * k, A.S.y + (kind === "armor" ? -0.05 : 0.02) * k, A.S.z]} rotation={[0, 0, sd * (kind === "armor" ? 0.5 : 0.25)]}>
                {kind === "armor" ? [0, 1, 2].map((q) => (
                  <mesh key={q} position={[sd * q * 0.012 * k, -q * 0.05 * k, 0]} castShadow>
                    <boxGeometry args={[0.15 * k, 0.05 * k, 0.17 * k]} /><meshStandardMaterial color={q % 2 ? shadeHex(col, 0.75) : col} roughness={0.5} />
                  </mesh>
                )) : (
                  <mesh scale={[0.1 * k, 0.035 * k, 0.11 * k]} castShadow><sphereGeometry args={[1, 16, 10]} /><meshStandardMaterial color={col} metalness={kind === "epaulette" ? 0.6 : 0} roughness={0.4} /></mesh>
                )}
                {kind === "epaulette" ? [-2, -1, 0, 1, 2].map((q) => <mesh key={q} position={[q * 0.02 * k, -0.05 * k, 0.09 * k]}><cylinderGeometry args={[0.006 * k, 0.006 * k, 0.06 * k, 6]} /><meshStandardMaterial color="#d4a637" metalness={0.6} roughness={0.4} /></mesh>) : null}
              </group>
            );
          }) : null}
          {spec.pattern === "armor" ? (
            // v6.3: kusazuri — saia de placas da armadura em volta do quadril
            <group position={[0, bodyBase + 0.02 * k, 0]}>
              {[0, 1, 2, 3, 4, 5].map((q) => {
                const a = (q / 6) * Math.PI * 2 + 0.3;
                return (
                  <group key={q} position={[Math.sin(a) * M.bodyR * 0.98, -0.06 * k, Math.cos(a) * M.bodyR * 0.98]} rotation={[0, a, 0]}>
                    <mesh rotation={[0.18, 0, 0]} castShadow><boxGeometry args={[M.bodyR * 0.9, 0.17 * k, 0.025 * k]} /><meshStandardMaterial color={q % 2 ? shadeHex(spec.coat, 0.8) : spec.coat} roughness={0.5} /></mesh>
                    <mesh rotation={[0.18, 0, 0]} scale={[1.06, 1.08, 1.6]}><boxGeometry args={[M.bodyR * 0.9, 0.17 * k, 0.025 * k]} /><meshBasicMaterial color={INK} side={THREE.BackSide} /></mesh>
                  </group>
                );
              })}
            </group>
          ) : null}
          {[aL, aR].map((A, i) => (
            <group key={"arm" + i}>
              <Seg a={A.S} b={A.E} r={limbR} /><Seg a={A.E} b={A.H} r={limbR} />
              <Ball at={A.E} r={limbR} />
              <Ball at={A.H} r={handR} />
            </group>
          ))}
          {prop !== "none" ? <HeldProp prop={prop} at={propHand.H} side={propSide} k={k} t={t} /> : null}
          <group position={[0, torsoTop + M.headR * 0.62 - M.bodyH * 0.0, 0]} rotation={[headNod, (pose.look ?? 0) * 0.45, -0.04]}>
            <group scale={[1.13, 0.93, 1.04]}>
              <mesh geometry={geos.head} material={faceMat} castShadow />
              <mesh geometry={geos.head} material={OUTLINE} scale={1.1} />
              <HairCap s={spec} r={M.headR} />
            </group>
            <group position={[0, M.headR * 0.56, 0]} rotation={[-0.05, 0, -0.08]} scale={[1.26, 1.12, 1.2]}>
              <Hat3D s={spec} r={M.headR} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
