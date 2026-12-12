// 2D cartoon people drawn in code. v3.2: estilo calibrado pelo vídeo de referência — cabeça branca grande com
// sombra em crescente, olhos com pálpebra, sobrancelhas grossas, tronco feijão com volume, chapéus com brilho,
// membros de palito com mãos redondas e pés pequenos, contorno grosso.
// Drawn fresh every frame, so walking, blinking, talking and props are just numbers.

export type Hat = "none" | "top" | "bowler" | "flatcap" | "stripecap" | "cabbie" | "boater" | "helmet" | "kabuto" | "jingasa" | "headband";
export type Eyes = "dot" | "wide" | "closed" | "half" | "angry" | "happy" | "sad" | "smug";
export type Mouth = "smile" | "flat" | "open" | "frown" | "o" | "grin" | "wavy" | "teeth";
export type Arm = "down" | "hips" | "wave" | "point" | "hold" | "up" | "cross" | "shrug" | "drink" | "warm";
export type Prop = "none" | "newspaper" | "mug" | "teacup" | "sandwich" | "coin" | "cane" | "whip" | "plate" | "sword" | "bomb" | "torch" | "scroll" | "tray";

export type ToonSpec = {
  hat: Hat; hatColor?: string; band?: string;
  coat: string; vest?: string; scarf?: string; buttons?: string;
  hair?: string; moustache?: boolean; whiskers?: boolean; beard?: boolean; stubble?: boolean; glasses?: boolean;
  height?: number; // 0.6 (child) .. 1.0
  wide?: number; // body width factor
  hairStyle?: "side" | "fringe" | "curly" | "bald" | "bun" | "long" | "topknot"; // v3.2 (+ v6: coque e comprido)
  collar?: "vest" | "shirt" | "tie" | "bowtie" | "plain" | "kimono"; // v3.2
  pattern?: "plain" | "dots" | "pinstripe" | "stripes" | "plaid" | "armor"; // v3.2
  chain?: boolean; // v3.2: corrente de relógio
  swords?: boolean; // v6.2: duas espadas embainhadas na cintura (samurai)
  belt?: string; sash?: string; shoulders?: "none" | "armor" | "epaulette" | "pads"; // v6.3: cinto, faixa transversal e ombreiras
};
export type ToonPose = {
  t: number; // seconds (drives blink, idle, walk)
  walk?: number; // 0 = stand, 1 = walk cycle speed
  eyes?: Eyes; mouth?: Mouth; talk?: boolean;
  mouthOpen?: number; // v3.5: 0..1 abertura vinda das sílabas da fala (sincronia labial); sem valor, abre e fecha em ritmo fixo
  armL?: Arm; armR?: Arm; prop?: Prop; propHand?: "L" | "R";
  look?: number; // -1 .. 1 pupils left/right
  shiver?: boolean; sit?: boolean;
  faceTint?: string; // cor do rosto (ex.: roxo de raiva); padrão branco
};

const INK = "#161212";
const LW = 9;

const darker = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
};

function hand(g: CanvasRenderingContext2D, x: number, y: number, r = 15) {
  g.fillStyle = "#fbfaf6"; g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
}

function limb(g: CanvasRenderingContext2D, pts: number[][], w = LW) {
  g.strokeStyle = INK; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 3) g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  else for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.stroke();
}

function drawProp(g: CanvasRenderingContext2D, p: Prop, x: number, y: number, t: number, side = 1) {
  if (p === "newspaper") x += side < 0 ? 0 : -124;
  g.lineWidth = 6; g.strokeStyle = INK;
  if (p === "newspaper") {
    g.save(); g.translate(x + 62, y - 10); g.rotate(-0.08);
    g.fillStyle = "#efe8d6"; g.fillRect(-70, -95, 140, 170); g.strokeRect(-70, -95, 140, 170);
    g.fillStyle = INK; g.font = "900 22px Georgia"; g.textAlign = "center"; g.fillText("THE GLOBE", 0, -62);
    g.fillRect(-55, -50, 110, 4);
    for (let i = 0; i < 7; i++) { g.fillStyle = "rgba(20,20,20,0.55)"; g.fillRect(-55, -36 + i * 14, i % 3 === 2 ? 70 : 110, 6); }
    g.restore();
  } else if (p === "mug") {
    g.fillStyle = "#d9c89a"; g.beginPath(); g.roundRect(x - 22, y - 50, 44, 58, 6); g.fill(); g.stroke();
    g.fillStyle = "#fff8e6"; g.beginPath(); g.ellipse(x, y - 52, 26, 12, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(x + 26, y - 22, 14, -1.2, 1.2); g.stroke();
  } else if (p === "teacup") {
    g.fillStyle = "#f4f1ea"; g.beginPath(); g.moveTo(x - 26, y - 34); g.quadraticCurveTo(x - 24, y + 4, x, y + 4); g.quadraticCurveTo(x + 24, y + 4, x + 26, y - 34); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x, y + 8, 36, 8, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    for (let i = 0; i < 2; i++) { // steam
      g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 5;
      g.beginPath(); const sx = x - 8 + i * 16; g.moveTo(sx, y - 44);
      g.bezierCurveTo(sx - 12, y - 64 - Math.sin(t * 3 + i) * 6, sx + 12, y - 80, sx, y - 100); g.stroke();
    }
  } else if (p === "sandwich") {
    g.fillStyle = "#e9c27a"; g.beginPath(); g.moveTo(x - 40, y + 10); g.lineTo(x + 40, y + 10); g.lineTo(x, y - 40); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#7cb24a"; g.fillRect(x - 30, y - 2, 60, 7);
    g.fillStyle = "#d65a4a"; g.fillRect(x - 24, y + 4, 48, 5);
  } else if (p === "coin") {
    g.fillStyle = "#f2c64b"; g.beginPath(); g.arc(x, y - 12, 18, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (p === "cane") {
    limb(g, [[x, y], [x + 6, y + 260]], 10);
  } else if (p === "whip") {
    limb(g, [[x, y], [x + 30, y - 160]], 6);
    limb(g, [[x + 30, y - 160], [x + 100 + Math.sin(t * 4) * 20, y - 200], [x + 150, y - 140]], 3);
  } else if (p === "plate") {
    g.fillStyle = "#f4f1ea"; g.beginPath(); g.ellipse(x, y - 4, 48, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#c98b4a"; g.beginPath(); g.ellipse(x - 8, y - 14, 22, 10, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

// ---------- v3.2: estilo "cartum 3D" (cabeça grande com sombra em crescente, tronco feijão com volume,
// olhos com pálpebra, chapéus com brilho, membros de palito, pés pequenos) ----------
const FACE = "#fdfcf8";

// Geometria do corpo — compartilhada com o enquadramento (src/scene/framing.ts) para achar a cabeça no 3D.
export const toonMetrics = (height = 1, sit = false) => {
  const H = 900 * height, ground = 1000;
  const headR = H * 0.19;
  const legLen = sit ? H * 0.16 : H * 0.27;
  const torsoH = H * 0.29;
  const hipY = ground - legLen;
  const torsoTop = hipY - torsoH + 10;
  const headY = torsoTop - headR * 0.7;
  return { H, ground, headR, legLen, torsoH, hipY, torsoTop, headY };
};
// distância (em px do cartão de 1024) entre o chão e o centro da cabeça
export const toonHeadFromGround = (height = 1) => { const m = toonMetrics(height); return m.ground - m.headY; };

function shadedFill(g: CanvasRenderingContext2D, base: string, x0: number, x1: number) {
  const grd = g.createLinearGradient(x0, 0, x1, 0);
  grd.addColorStop(0, shadeHex(base, 1.12)); grd.addColorStop(0.45, base); grd.addColorStop(1, shadeHex(base, 0.68));
  return grd;
}
function shadeHex(hex: string, k: number) {
  if (!hex.startsWith("#")) return hex;
  return darker(hex, k);
}

// Draws one character into a 768 x 1024 canvas (room for pointing arms); feet stand on y = 1000.
export function drawToon(g: CanvasRenderingContext2D, s: ToonSpec, p: ToonPose) {
  g.clearRect(0, 0, 768, 1024);
  g.lineCap = "round"; g.lineJoin = "round";
  const sit = !!p.sit;
  const M = toonMetrics(s.height ?? 1, sit);
  const { H, ground, headR } = M;
  const cx = 384;
  const W = s.wide ?? 1;
  const walk = p.walk ?? 0, ph = p.t * 7.5 * (walk || 1);
  const bob = walk ? Math.abs(Math.sin(ph)) * 10 : Math.sin(p.t * 2.2) * 3;
  const shiverX = p.shiver ? Math.sin(p.t * 60) * 3 : 0;
  const hipY = M.hipY - bob * 0.3;
  const torsoH = M.torsoH, torsoW = H * 0.27 * W;
  const torsoTop = M.torsoTop - bob * 0.3;
  const headY = M.headY - bob * 0.5;
  const hx = cx + shiverX;
  const OUT = Math.max(7, headR * 0.065); // espessura do contorno

  // ---- pernas (palito, joelho levemente dobrado, pé pequeno) ----
  const legSpread = torsoW * 0.2;
  for (const side of [-1, 1]) {
    const sw = walk ? Math.sin(ph + (side > 0 ? Math.PI : 0)) : 0;
    const hipX = cx + side * legSpread;
    const fx = cx + side * (legSpread + 8) + sw * 46, fy = ground - (walk ? Math.max(0, Math.cos(ph + (side > 0 ? Math.PI : 0))) * 18 : 0);
    if (sit) {
      const kx = hipX + 70, ky = hipY + 4;
      limb(g, [[hipX, hipY - 4], [kx, ky], [kx + 4, ground - 4]], 8);
      g.fillStyle = INK; g.beginPath(); g.ellipse(kx + 14, ground - 4, 15, 8, 0, 0, Math.PI * 2); g.fill();
    } else {
      // contrapposto: a perna direita dobra um pouco (idle), a esquerda fica reta
      const bend = walk ? sw * 10 : side > 0 ? 16 + Math.sin(p.t * 1.1) * 3 : 4;
      const kx = (hipX + fx) / 2 + side * bend, ky = (hipY + fy) / 2;
      limb(g, [[hipX, hipY - 6], [kx, ky], [fx, fy - 5]], 8);
      g.fillStyle = INK; g.beginPath(); g.ellipse(fx + side * 5, fy - 5, 15, 8, 0, 0, Math.PI * 2); g.fill();
    }
  }

  // ---- braços ----
  const shY = torsoTop + torsoH * 0.24;
  const arm = (side: -1 | 1, a: Arm) => {
    const sx = hx + side * torsoW * 0.44, sy = shY;
    const swing = walk ? Math.sin(ph + (side < 0 ? 0 : Math.PI)) * 40 : Math.sin(p.t * 2.2 + side) * 4;
    let ex: number, ey: number, hx2: number, hy: number;
    const L = H * 0.27;
    switch (a) {
      case "hips": ex = sx + side * 58; ey = sy + L * 0.42; hx2 = sx + side * 14; hy = sy + L * 0.78; break;
      case "wave": { const w = Math.sin(p.t * 9) * 18; ex = sx + side * 80; ey = sy - 24; hx2 = sx + side * 108 + w; hy = sy - L * 0.85; break; }
      case "point": ex = sx + side * L * 0.5; ey = sy - 6; hx2 = sx + side * L * 0.95; hy = sy - 30; break;
      case "hold": ex = sx + side * 50; ey = sy + L * 0.55; hx2 = sx + side * 16 + side * -60; hy = sy + L * 0.42; break;
      case "up": ex = sx + side * 74; ey = sy - L * 0.45; hx2 = sx + side * 100; hy = sy - L * 0.98; break;
      case "cross": ex = sx + side * 38; ey = sy + L * 0.45; hx2 = cx - side * torsoW * 0.15; hy = sy + L * 0.35; break;
      case "shrug": ex = sx + side * 62; ey = sy + L * 0.2; hx2 = sx + side * 96; hy = sy - 12; break;
      case "drink": ex = sx + side * 58; ey = sy + L * 0.4; hx2 = hx + side * headR * 0.55; hy = headY + headR * 0.78; break;
      case "warm": ex = sx + side * 44; ey = sy + L * 0.5; hx2 = cx + side * 18; hy = sy + L * 0.25; break;
      default: ex = sx + side * 22 + swing * 0.3; ey = sy + L * 0.5; hx2 = sx + side * 20 + swing; hy = sy + L * 0.98;
    }
    return { sx, sy, ex, ey, hx: hx2, hy };
  };
  const aL = arm(-1, p.armL ?? "down"), aR = arm(1, p.armR ?? "down");
  const front = (a: Arm) => ["hold", "cross", "drink", "warm"].includes(a);
  const drawArm = (A: ReturnType<typeof arm>) => { limb(g, [[A.sx, A.sy], [A.ex, A.ey], [A.hx, A.hy]], 8); };
  if (!front(p.armL ?? "down")) { drawArm(aL); hand(g, aL.hx, aL.hy, 14); }
  if (!front(p.armR ?? "down")) { drawArm(aR); hand(g, aR.hx, aR.hy, 14); }

  // ---- tronco em forma de feijão (mais largo embaixo) com volume ----
  const tw = torsoW, th = torsoH + 14, tt = torsoTop;
  const bean = () => {
    g.beginPath();
    g.moveTo(hx - tw * 0.38, tt + 4);
    g.bezierCurveTo(hx - tw * 0.52, tt + th * 0.25, hx - tw * 0.58, tt + th * 0.82, hx - tw * 0.4, tt + th);
    g.quadraticCurveTo(hx, tt + th * 1.08, hx + tw * 0.4, tt + th);
    g.bezierCurveTo(hx + tw * 0.58, tt + th * 0.82, hx + tw * 0.52, tt + th * 0.25, hx + tw * 0.38, tt + 4);
    g.quadraticCurveTo(hx, tt - th * 0.08, hx - tw * 0.38, tt + 4);
    g.closePath();
  };
  bean(); g.fillStyle = shadedFill(g, s.coat, hx - tw * 0.58, hx + tw * 0.58); g.fill();
  g.save(); bean(); g.clip();
  // padrão de tecido
  if (s.pattern === "dots") {
    g.fillStyle = "rgba(0,0,0,0.13)";
    for (let y = tt; y < tt + th; y += 14) for (let x = hx - tw * 0.6 + ((y / 14) % 2) * 7; x < hx + tw * 0.6; x += 14) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  } else if (s.pattern === "pinstripe") {
    g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 3;
    for (let x = hx - tw * 0.6; x < hx + tw * 0.6; x += 16) { g.beginPath(); g.moveTo(x, tt); g.lineTo(x + 4, tt + th); g.stroke(); }
  }
  // sombra lateral forte (volume) + luz de borda
  const vol = g.createRadialGradient(hx - tw * 0.25, tt + th * 0.3, tw * 0.15, hx + tw * 0.1, tt + th * 0.55, tw * 0.85);
  vol.addColorStop(0, "rgba(255,255,255,0.10)"); vol.addColorStop(0.6, "rgba(0,0,0,0)"); vol.addColorStop(1, "rgba(10,0,30,0.28)");
  g.fillStyle = vol; g.fillRect(hx - tw, tt - 10, tw * 2, th + 30);
  // gola em V: camisa + colete/gravata
  const collar = s.collar ?? (s.vest ? "vest" : "shirt");
  if (collar !== "plain") {
    const vy = tt + th * (collar === "vest" ? 0.62 : 0.42);
    g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(hx - tw * 0.2, tt); g.lineTo(hx, vy * 0.55 + tt * 0.45); g.lineTo(hx + tw * 0.2, tt); g.closePath(); g.fill();
    if (collar === "vest" && s.vest) {
      g.fillStyle = shadedFill(g, s.vest, hx - tw * 0.2, hx + tw * 0.2);
      g.beginPath(); g.moveTo(hx - tw * 0.2, tt + 2); g.lineTo(hx, vy * 0.55 + tt * 0.45); g.lineTo(hx + tw * 0.2, tt + 2);
      g.lineTo(hx + tw * 0.17, tt + th * 0.98); g.lineTo(hx - tw * 0.17, tt + th * 0.98); g.closePath(); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
      g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(hx - tw * 0.11, tt + 2); g.lineTo(hx, tt + th * 0.3); g.lineTo(hx + tw * 0.11, tt + 2); g.closePath(); g.fill();
    }
    if (collar === "tie" || (collar === "vest" && !s.scarf)) {
      g.fillStyle = s.band && collar === "tie" ? s.band : "#2a2430";
      g.beginPath(); g.moveTo(hx - 7, tt + 6); g.lineTo(hx + 7, tt + 6); g.lineTo(hx + 10, tt + th * 0.3); g.lineTo(hx, tt + th * 0.36); g.lineTo(hx - 10, tt + th * 0.3); g.closePath(); g.fill();
    }
    if (collar === "bowtie") {
      g.fillStyle = "#1c1a22"; g.strokeStyle = INK; g.lineWidth = 3;
      g.beginPath(); g.moveTo(hx, tt + 14); g.lineTo(hx - 20, tt + 4); g.lineTo(hx - 20, tt + 26); g.closePath(); g.moveTo(hx, tt + 14); g.lineTo(hx + 20, tt + 4); g.lineTo(hx + 20, tt + 26); g.closePath(); g.fill();
    }
  }
  g.restore();
  bean(); g.strokeStyle = INK; g.lineWidth = OUT; g.stroke();
  // lapelas
  g.lineWidth = 4; g.strokeStyle = INK;
  g.beginPath(); g.moveTo(hx - tw * 0.24, tt + 6); g.lineTo(hx - tw * 0.06, tt + th * 0.46); g.moveTo(hx + tw * 0.24, tt + 6); g.lineTo(hx + tw * 0.06, tt + th * 0.46); g.stroke();
  // bolso com aba
  g.lineWidth = 4; g.beginPath(); g.moveTo(hx - tw * 0.42, tt + th * 0.68); g.lineTo(hx - tw * 0.2, tt + th * 0.66); g.stroke();
  // botões
  g.fillStyle = s.buttons ?? "#e9c35a";
  const bxs = collar === "vest" ? hx + tw * 0.08 : hx + tw * 0.09;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(bxs, tt + th * (0.52 + i * 0.14), 6.5, 0, Math.PI * 2); g.fill(); g.lineWidth = 3; g.stroke(); }
  // corrente de relógio
  if (s.chain) {
    g.strokeStyle = "#e9c35a"; g.lineWidth = 4; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(bxs, tt + th * 0.66); g.quadraticCurveTo(hx + tw * 0.25, tt + th * 0.82, hx + tw * 0.38, tt + th * 0.66); g.stroke(); g.setLineDash([]);
  }
  // lenço de pescoço (triângulo)
  if (s.scarf) {
    g.fillStyle = shadedFill(g, s.scarf, hx - 40, hx + 40); g.strokeStyle = INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(hx - tw * 0.3, tt + 2); g.quadraticCurveTo(hx, tt + 18, hx + tw * 0.3, tt + 2); g.lineTo(hx + 6, tt + th * 0.3); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.5)"; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(hx - 18 + i * 12, tt + 16 + (i % 2) * 8, 2.5, 0, Math.PI * 2); g.fill(); }
  }

  if (front(p.armL ?? "down")) { drawArm(aL); }
  if (front(p.armR ?? "down")) { drawArm(aR); }

  // ---- cabeça: branca, grande, sombra em crescente na borda inferior direita ----
  const face = p.faceTint ?? FACE;
  const headPath = () => { g.beginPath(); g.ellipse(hx, headY, headR * 1.02, headR, 0, 0, Math.PI * 2); };
  g.save(); headPath(); g.clip();
  g.fillStyle = shadeHex(face.startsWith("#") ? face : FACE, 0.84); g.fillRect(hx - headR * 1.2, headY - headR * 1.2, headR * 2.4, headR * 2.4);
  g.fillStyle = face; g.beginPath(); g.ellipse(hx - headR * 0.13, headY - headR * 0.12, headR * 1.0, headR * 0.98, 0, 0, Math.PI * 2); g.fill();
  // brilho suave
  const hl = g.createRadialGradient(hx - headR * 0.35, headY - headR * 0.45, 0, hx - headR * 0.35, headY - headR * 0.45, headR * 0.8);
  hl.addColorStop(0, "rgba(255,255,255,0.35)"); hl.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = hl; g.fillRect(hx - headR, headY - headR, headR * 2, headR * 2);
  // cabelo: mecha assimétrica na lateral/topo (estilo "side"), franja ou nada
  const hairStyle = s.hairStyle ?? (s.hair ? "side" : "bald");
  if (s.hair && hairStyle !== "bald") {
    g.fillStyle = s.hair; g.strokeStyle = INK; g.lineWidth = 4;
    if (hairStyle === "side") {
      g.beginPath();
      g.moveTo(hx + headR * 0.05, headY - headR * 1.05);
      g.quadraticCurveTo(hx + headR * 1.2, headY - headR * 1.0, hx + headR * 1.08, headY + headR * 0.05);
      g.lineTo(hx + headR * 0.84, headY - headR * 0.02); g.lineTo(hx + headR * 0.8, headY - headR * 0.28); g.lineTo(hx + headR * 0.62, headY - headR * 0.3);
      g.lineTo(hx + headR * 0.58, headY - headR * 0.52); g.lineTo(hx + headR * 0.35, headY - headR * 0.55);
      g.quadraticCurveTo(hx + headR * 0.2, headY - headR * 0.8, hx + headR * 0.05, headY - headR * 1.05);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(hx + headR * (0.5 + i * 0.15), headY - headR * 0.85); g.quadraticCurveTo(hx + headR * (0.7 + i * 0.12), headY - headR * 0.6, hx + headR * (0.75 + i * 0.1), headY - headR * 0.4); g.stroke(); }
    } else if (hairStyle === "fringe") {
      g.beginPath();
      g.moveTo(hx - headR * 1.05, headY - headR * 0.2);
      g.quadraticCurveTo(hx - headR * 0.9, headY - headR * 1.15, hx + headR * 0.2, headY - headR * 1.05);
      g.lineTo(hx + headR * 0.05, headY - headR * 0.6); g.lineTo(hx - headR * 0.2, headY - headR * 0.72); g.lineTo(hx - headR * 0.42, headY - headR * 0.48);
      g.lineTo(hx - headR * 0.62, headY - headR * 0.62); g.lineTo(hx - headR * 0.82, headY - headR * 0.22); g.closePath(); g.fill(); g.stroke();
    } else if (hairStyle === "curly") {
      for (let i = 0; i < 9; i++) { const a = Math.PI * (1.05 + i * 0.11); g.beginPath(); g.arc(hx + Math.cos(a) * headR * 0.95, headY + Math.sin(a) * headR * 0.95, headR * 0.2, 0, Math.PI * 2); g.fill(); g.stroke(); }
    }
  }
  g.restore();
  headPath(); g.strokeStyle = INK; g.lineWidth = OUT * 1.15; g.stroke();

  if (s.whiskers) {
    g.fillStyle = "#e8e3da"; g.strokeStyle = INK; g.lineWidth = 4;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(hx + side * headR * 0.95, headY - headR * 0.2);
      g.quadraticCurveTo(hx + side * headR * 1.22, headY + headR * 0.55, hx + side * headR * 0.45, headY + headR * 0.8);
      g.quadraticCurveTo(hx + side * headR * 0.75, headY + headR * 0.2, hx + side * headR * 0.95, headY - headR * 0.2); g.fill(); g.stroke();
    }
  }

  // ---- rosto ----
  const blink = (p.t % 3.7) < 0.12;
  const eyes: Eyes = blink ? "closed" : p.eyes ?? "dot";
  const ex = headR * 0.31, ey = headY + headR * 0.0, look = (p.look ?? 0) * 7;
  const pr = headR * 0.095; // raio da pupila
  for (const side of [-1, 1]) {
    const x = hx + side * ex + look;
    g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = "round";
    if (eyes === "closed") { g.lineWidth = 6; g.beginPath(); g.moveTo(x - 14, ey + 2); g.quadraticCurveTo(x, ey + 8, x + 14, ey + 2); g.stroke(); }
    else if (eyes === "happy") { g.lineWidth = 7; g.beginPath(); g.arc(x, ey + 8, 14, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    else if (eyes === "wide") {
      const R = headR * 0.21;
      g.fillStyle = "#ffffff"; g.lineWidth = 7; g.beginPath(); g.arc(x, ey, R, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + look * 0.6, ey + 2, R * 0.36, 0, Math.PI * 2); g.fill();
    } else {
      // pupila oval com brilho
      g.beginPath(); g.ellipse(x, ey, pr, pr * 1.35, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x - pr * 0.3, ey - pr * 0.5, pr * 0.28, 0, Math.PI * 2); g.fill();
      if (eyes === "half" || eyes === "smug") {
        // pálpebra caída: cobre a metade de cima da pupila com a cor do rosto + linha grossa
        g.fillStyle = face; g.fillRect(x - pr * 1.8, ey - pr * 2.2, pr * 3.6, pr * 2.05);
        g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - pr * 1.9, ey - pr * 0.1 + (eyes === "smug" ? side * 2 : 0)); g.lineTo(x + pr * 1.9, ey - pr * 0.25 - (eyes === "smug" ? side * 2 : 0)); g.stroke();
      }
    }
    // sobrancelhas grossas e curtas, assimétricas
    g.strokeStyle = INK; g.lineWidth = 13; g.lineCap = "round";
    const by = ey - headR * 0.38 - (side > 0 ? 6 : 0);
    g.beginPath();
    if (eyes === "angry") { g.moveTo(x - side * 20, by - 10); g.lineTo(x + side * 14, by + 8); }
    else if (eyes === "sad") { g.moveTo(x - side * 18, by + 8); g.lineTo(x + side * 14, by - 8); }
    else if (eyes === "wide") { g.moveTo(x - 16, by - 12); g.quadraticCurveTo(x, by - 22, x + 16, by - 12); }
    else if (eyes === "smug") { g.moveTo(x - 16, by + (side > 0 ? -8 : 2)); g.quadraticCurveTo(x, by - 6 + (side > 0 ? -8 : 2), x + 16, by + (side > 0 ? -6 : 4)); }
    else { g.moveTo(x - 16, by + 2); g.quadraticCurveTo(x, by - 6, x + 16, by); }
    g.stroke();
  }
  if (s.glasses) { g.lineWidth = 6; g.strokeStyle = INK; for (const side of [-1, 1]) { g.beginPath(); g.arc(hx + side * ex + look, ey, headR * 0.22, 0, Math.PI * 2); g.stroke(); } g.beginPath(); g.moveTo(hx - ex + headR * 0.22, ey); g.lineTo(hx + ex - headR * 0.22, ey); g.stroke(); }
  // bigode
  if (s.moustache) {
    g.fillStyle = s.hair ?? "#4a2f22"; g.strokeStyle = INK; g.lineWidth = 4;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(hx, headY + headR * 0.3);
      g.quadraticCurveTo(hx + side * headR * 0.32, headY + headR * 0.16, hx + side * headR * 0.5, headY + headR * 0.38);
      g.quadraticCurveTo(hx + side * headR * 0.26, headY + headR * 0.46, hx, headY + headR * 0.38); g.fill(); g.stroke();
    }
  }
  // boca (pequena)
  let mouth: Mouth = p.mouth ?? "smile";
  if (p.talk) mouth = Math.sin(p.t * 22) > 0.1 ? "open" : "flat";
  const my = headY + headR * (s.moustache ? 0.55 : 0.46);
  g.lineWidth = 6; g.strokeStyle = INK; g.fillStyle = "#4a1418";
  g.beginPath();
  if (mouth === "smile") { g.arc(hx + 4, my - 14, 18, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); }
  else if (mouth === "grin") { g.moveTo(hx - 22, my - 6); g.quadraticCurveTo(hx, my + 20, hx + 22, my - 6); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.fillRect(hx - 14, my - 5, 28, 6); }
  else if (mouth === "open") { g.ellipse(hx, my, 11, 12, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = "#e0606a"; g.beginPath(); g.ellipse(hx, my + 5, 6, 4, 0, 0, Math.PI * 2); g.fill(); }
  else if (mouth === "o") { g.ellipse(hx, my, 8, 10, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  else if (mouth === "frown") { g.arc(hx, my + 14, 14, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); }
  else if (mouth === "wavy") { g.moveTo(hx - 16, my); g.quadraticCurveTo(hx - 8, my - 7, hx, my); g.quadraticCurveTo(hx + 8, my + 7, hx + 16, my); g.stroke(); }
  else if (mouth === "teeth") {
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(hx - 32, my - 16, 64, 32, 8); g.fill(); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(hx - 32, my); g.lineTo(hx + 32, my); for (let i = -3; i <= 3; i++) { g.moveTo(hx + i * 9, my - 16); g.lineTo(hx + i * 9, my + 16); } g.stroke();
  }
  else { g.moveTo(hx - 12, my); g.lineTo(hx + 12, my); g.stroke(); }
  if (s.beard) {
    g.fillStyle = s.hair ?? "#5a3a26"; g.strokeStyle = INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(hx - headR * 0.62, headY + headR * 0.48); g.quadraticCurveTo(hx, headY + headR * 1.45, hx + headR * 0.62, headY + headR * 0.48);
    g.quadraticCurveTo(hx, headY + headR * 0.82, hx - headR * 0.62, headY + headR * 0.48); g.fill(); g.stroke();
  }

  // ---- chapéus com volume (leve inclinação) ----
  const hc = s.hatColor ?? "#2a2a33";
  g.save(); g.translate(hx, headY); g.rotate(-0.07); g.translate(-hx, -headY);
  const top = headY - headR * 0.74;
  const hatGrad = (x0: number, x1: number) => shadedFill(g, hc, x0, x1);
  g.lineWidth = OUT; g.strokeStyle = INK;
  if (s.hat === "top") {
    g.fillStyle = hatGrad(hx - headR * 0.62, hx + headR * 0.62); g.beginPath(); g.roundRect(hx - headR * 0.6, top - headR * 1.12, headR * 1.2, headR * 1.18, 8); g.fill(); g.stroke();
    if (s.band) { g.fillStyle = s.band; g.fillRect(hx - headR * 0.6 + 4, top - headR * 0.3, headR * 1.2 - 8, headR * 0.2); }
    g.fillStyle = "rgba(255,255,255,0.2)"; g.fillRect(hx - headR * 0.42, top - headR * 1.05, headR * 0.12, headR * 0.9);
    g.fillStyle = hatGrad(hx - headR, hx + headR); g.beginPath(); g.ellipse(hx, top + 2, headR * 1.0, headR * 0.16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (s.hat === "bowler") {
    g.fillStyle = hatGrad(hx - headR, hx + headR);
    g.beginPath(); g.moveTo(hx - headR * 1.05, top + 6); g.quadraticCurveTo(hx, top + headR * 0.28, hx + headR * 1.05, top + 6); g.quadraticCurveTo(hx + headR * 0.95, top - headR * 0.08, hx + headR * 0.75, top - 2);
    g.lineTo(hx - headR * 0.75, top - 2); g.quadraticCurveTo(hx - headR * 0.95, top - headR * 0.08, hx - headR * 1.05, top + 6); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = hatGrad(hx - headR * 0.75, hx + headR * 0.75);
    g.beginPath(); g.moveTo(hx - headR * 0.74, top); g.bezierCurveTo(hx - headR * 0.78, top - headR * 0.9, hx + headR * 0.78, top - headR * 0.9, hx + headR * 0.74, top); g.closePath(); g.fill(); g.stroke();
    if (s.band) { g.fillStyle = s.band; g.beginPath(); g.moveTo(hx - headR * 0.74, top - 4); g.lineTo(hx + headR * 0.74, top - 4); g.lineTo(hx + headR * 0.72, top - headR * 0.16); g.lineTo(hx - headR * 0.72, top - headR * 0.16); g.closePath(); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.28)"; g.beginPath(); g.ellipse(hx - headR * 0.28, top - headR * 0.48, headR * 0.22, headR * 0.1, -0.4, 0, Math.PI * 2); g.fill();
  } else if (s.hat === "flatcap" || s.hat === "stripecap") {
    // boné de jornaleiro: copa fofa + botão + aba
    const crown = () => { g.beginPath(); g.ellipse(hx + headR * 0.08, top - headR * 0.18, headR * 1.08, headR * 0.5, -0.05, Math.PI * 0.98, Math.PI * 2.02); g.quadraticCurveTo(hx + headR * 0.1, top + headR * 0.22, hx - headR * 0.98, top - headR * 0.1); g.closePath(); };
    crown(); g.fillStyle = hatGrad(hx - headR, hx + headR * 1.1); g.fill();
    if (s.hat === "stripecap") {
      g.save(); crown(); g.clip(); g.strokeStyle = s.band ?? "#e8e4dc"; g.lineWidth = 8;
      for (let i = -7; i <= 7; i++) { g.beginPath(); g.moveTo(hx + i * 4, top - headR * 0.75); g.quadraticCurveTo(hx + i * 18, top - headR * 0.4, hx + i * 30, top + headR * 0.25); g.stroke(); }
      g.restore();
    }
    crown(); g.strokeStyle = INK; g.lineWidth = OUT; g.stroke();
    g.fillStyle = hatGrad(hx - headR, hx + headR); g.beginPath(); g.arc(hx + headR * 0.05, top - headR * 0.66, headR * 0.09, 0, Math.PI * 2); g.fill(); g.stroke();
    // aba na frente, centralizada, apontando um pouco para baixo
    g.fillStyle = shadeHex(hc, 0.72); g.beginPath(); g.moveTo(hx - headR * 0.72, top + headR * 0.05); g.quadraticCurveTo(hx + headR * 0.05, top + headR * 0.42, hx + headR * 0.8, top + headR * 0.05); g.quadraticCurveTo(hx + headR * 0.05, top + headR * 0.18, hx - headR * 0.72, top + headR * 0.05); g.fill(); g.stroke();
  } else if (s.hat === "cabbie") {
    // quepe: copa achatada mais larga em cima, faixa, distintivo e pala brilhante
    g.fillStyle = hatGrad(hx - headR, hx + headR);
    g.beginPath(); g.moveTo(hx - headR * 0.82, top + headR * 0.12); g.lineTo(hx - headR * 1.02, top - headR * 0.42); g.quadraticCurveTo(hx, top - headR * 0.68, hx + headR * 1.02, top - headR * 0.42); g.lineTo(hx + headR * 0.82, top + headR * 0.12); g.closePath(); g.fill(); g.stroke();
    if (s.band) { g.fillStyle = s.band; g.beginPath(); g.moveTo(hx - headR * 0.85, top - headR * 0.02); g.lineTo(hx + headR * 0.85, top - headR * 0.02); g.lineTo(hx + headR * 0.82, top + headR * 0.1); g.lineTo(hx - headR * 0.82, top + headR * 0.1); g.closePath(); g.fill(); }
    g.fillStyle = "#e9c35a"; g.beginPath(); g.ellipse(hx, top - headR * 0.18, headR * 0.12, headR * 0.09, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 3; g.stroke();
    g.lineWidth = OUT; g.fillStyle = "#15131a"; g.beginPath(); g.moveTo(hx - headR * 0.75, top + headR * 0.12); g.quadraticCurveTo(hx + headR * 0.1, top + headR * 0.42, hx + headR * 0.85, top + headR * 0.12); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.ellipse(hx - headR * 0.15, top + headR * 0.2, headR * 0.3, headR * 0.04, 0.1, 0, Math.PI * 2); g.fill();
  } else if (s.hat === "helmet") {
    g.fillStyle = hatGrad(hx - headR, hx + headR); g.beginPath(); g.ellipse(hx, top + 6, headR * 0.95, headR * 0.15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(hx - headR * 0.72, top + 4); g.bezierCurveTo(hx - headR * 0.8, top - headR * 1.25, hx + headR * 0.8, top - headR * 1.25, hx + headR * 0.72, top + 4); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(hx, top - headR * 0.98, headR * 0.12, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = s.band ?? "#d9d9e0"; g.beginPath(); g.moveTo(hx, top - headR * 0.6); g.lineTo(hx + headR * 0.18, top - headR * 0.3); g.lineTo(hx, top - headR * 0.05); g.lineTo(hx - headR * 0.18, top - headR * 0.3); g.closePath(); g.fill(); g.lineWidth = 4; g.stroke();
  } else if (s.hat === "boater") {
    g.fillStyle = hatGrad(hx - headR, hx + headR); g.beginPath(); g.ellipse(hx, top + 2, headR * 1.15, headR * 0.16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(hx - headR * 0.6, top - headR * 0.42, headR * 1.2, headR * 0.44, 4); g.fill(); g.stroke();
    if (s.band) { g.fillStyle = s.band; g.fillRect(hx - headR * 0.6 + 3, top - headR * 0.14, headR * 1.2 - 6, headR * 0.13); }
  }
  g.restore();

  // objetos na mão
  const prop = p.prop ?? "none";
  if (prop !== "none") {
    const H2 = (p.propHand ?? "R") === "R" ? aR : aL;
    drawProp(g, prop, H2.hx, H2.hy, p.t, (p.propHand ?? "R") === "R" ? 1 : -1);
  }
  if (front(p.armL ?? "down")) hand(g, aL.hx, aL.hy, 14);
  if (front(p.armR ?? "down")) hand(g, aR.hx, aR.hy, 14);
  return { headTopY: top - headR, headY, hipY };
}

// A cartoon horse (side view), drawn in the same ink style. Faces right.
export function drawHorse(g: CanvasRenderingContext2D, t: number, walk = 0, color = "#7a4a2c", blanket?: string) {
  g.clearRect(0, 0, 1024, 1024);
  const ground = 1000, ph = t * 6 * (walk || 1), bob = walk ? Math.sin(ph * 2) * 6 : Math.sin(t * 1.8) * 2;
  const bodyY = 560 + bob, bx = 470;
  g.lineCap = "round"; g.strokeStyle = INK;
  const leg = (x: number, phase: number, back: boolean) => {
    const sw = walk ? Math.sin(ph + phase) * 40 : 0;
    const kx = x + sw * 0.5, ky = bodyY + 220, fx = x + sw, fy = ground - 14 - (walk ? Math.max(0, Math.cos(ph + phase)) * 22 : 0);
    g.lineWidth = 34; g.strokeStyle = back ? darker(color, 0.75) : color;
    g.beginPath(); g.moveTo(x, bodyY + 60); g.quadraticCurveTo(kx, ky, fx, fy); g.stroke();
    g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.moveTo(x - 17, bodyY + 60); g.quadraticCurveTo(kx - 17, ky, fx - 17, fy); g.stroke();
    g.beginPath(); g.moveTo(x + 17, bodyY + 60); g.quadraticCurveTo(kx + 17, ky, fx + 17, fy); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.roundRect(fx - 22, fy - 6, 46, 24, 6); g.fill();
  };
  leg(bx - 190, Math.PI, true); leg(bx + 170, 0, true);
  // tail
  g.strokeStyle = "#2b1b12"; g.lineWidth = 26; g.beginPath(); g.moveTo(bx - 280, bodyY - 40); g.quadraticCurveTo(bx - 360, bodyY + 40 + Math.sin(t * 3) * 10, bx - 330, bodyY + 200); g.stroke();
  // body
  g.fillStyle = color; g.lineWidth = 9; g.strokeStyle = INK;
  g.beginPath(); g.ellipse(bx, bodyY, 300, 135, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  if (blanket) { g.fillStyle = blanket; g.beginPath(); g.roundRect(bx - 120, bodyY - 132, 220, 170, 20); g.fill(); g.lineWidth = 6; g.stroke(); }
  // neck + head
  g.fillStyle = color; g.lineWidth = 9;
  g.beginPath(); g.moveTo(bx + 180, bodyY - 70); g.lineTo(bx + 290, bodyY - 300); g.lineTo(bx + 380, bodyY - 270); g.lineTo(bx + 300, bodyY + 10); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(bx + 370, bodyY - 280, 120, 62, 0.45, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "#2b1b12"; g.beginPath(); g.moveTo(bx + 230, bodyY - 250); g.quadraticCurveTo(bx + 280, bodyY - 380, bx + 320, bodyY - 330); g.lineTo(bx + 220, bodyY - 120); g.closePath(); g.fill(); g.lineWidth = 5; g.stroke();
  // ear, eye, nostril
  g.fillStyle = color; g.lineWidth = 7; g.beginPath(); g.moveTo(bx + 300, bodyY - 320); g.lineTo(bx + 310, bodyY - 390); g.lineTo(bx + 340, bodyY - 325); g.fill(); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.ellipse(bx + 360, bodyY - 300, 10, 13, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(bx + 455, bodyY - 238, 7, 5, 0.4, 0, Math.PI * 2); g.fill();
  // bridle
  g.strokeStyle = "#3a2214"; g.lineWidth = 8; g.beginPath(); g.moveTo(bx + 320, bodyY - 310); g.lineTo(bx + 430, bodyY - 210); g.stroke();
  leg(bx - 150, 0, false); leg(bx + 210, Math.PI, false);
}
