// Texturas extras para os cenários do scenes.json (pintadas em canvas, como o resto do kit).
import { make, shade } from "../engine/tex";

const speck = (g: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, a: number) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,240,220,${a * r()})`;
    const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s);
  }
};

// Camadas de rocha de cânion (faixas horizontais onduladas, vermelho/laranja/roxo)
export const strata = (palette: string[] = ["#b8432c", "#d9683a", "#8e3a3a", "#e58b4b", "#a24a5a", "#c75a34"], rep: [number, number] = [1, 1]) =>
  make("strata" + palette.join(""), 1024, 1024, (g, r) => {
    let y = 0;
    while (y < 1024) {
      const hBand = 18 + r() * 70; const col = palette[Math.floor(r() * palette.length)];
      g.fillStyle = col; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + y) * 6 + (r() - 0.5) * 4);
      g.lineTo(1024, y + hBand + 8); g.lineTo(0, y + hBand + 8); g.closePath(); g.fill();
      g.strokeStyle = "rgba(40,10,20,0.35)"; g.lineWidth = 2 + r() * 2; g.stroke();
      for (let k = 0; k < 6; k++) { g.fillStyle = shade(col, 1.25); g.globalAlpha = 0.25; g.fillRect(r() * 1024, y + r() * hBand, 40 + r() * 160, 2 + r() * 3); }
      g.globalAlpha = 1; y += hBand;
    }
    speck(g, r, 1024, 1024, 2500, 0.12);
  }, rep);

export const sand = (base = "#d99a5b", rep: [number, number] = [8, 8]) =>
  make("sand" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) { g.strokeStyle = shade(base, 0.85 + r() * 0.3); g.lineWidth = 3 + r() * 5; g.globalAlpha = 0.35; g.beginPath(); const y = r() * 512; g.moveTo(0, y); g.bezierCurveTo(170, y + (r() - 0.5) * 40, 340, y + (r() - 0.5) * 40, 512, y); g.stroke(); }
    g.globalAlpha = 1; speck(g, r, 512, 512, 3000, 0.15);
  }, rep);

export const ballast = (base = "#8b7a72", rep: [number, number] = [1, 30]) =>
  make("ballast" + base, 512, 512, (g, r) => {
    g.fillStyle = shade(base, 0.6); g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      const x = r() * 512, y = r() * 512, s = 6 + r() * 14;
      g.fillStyle = shade(base, 0.75 + r() * 0.6, (r() - 0.5) * 0.04); g.strokeStyle = "rgba(30,20,20,0.6)"; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.3), r() * 3, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }, rep);

export const stoneSlabs = (base = "#b8ab98", rep: [number, number] = [4, 20]) =>
  make("slabs" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) for (let x = 0; x < 512; x += 128) { g.fillStyle = shade(base, 0.9 + r() * 0.2); g.fillRect(x + 3, y + 3, 122, 122); }
    g.strokeStyle = "rgba(40,30,30,0.5)"; g.lineWidth = 4;
    for (let i = 0; i <= 512; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    speck(g, r, 512, 512, 1500, 0.1);
  }, rep);

export const checker = (a = "#e8e4dc", b = "#3a5a9a", rep: [number, number] = [10, 10]) =>
  make("checker" + a + b, 256, 256, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  }, rep);

// Calçamento claro de cidade (v3.6): pedras arredondadas pequenas, rejunte bege (não preto)
export const townCobbles = (base = "#d8ccb6", rep: [number, number] = [40, 40]) =>
  make("towncob" + base, 1024, 1024, (g, r) => {
    g.fillStyle = shade(base, 0.72); g.fillRect(0, 0, 1024, 1024);
    const rows = 14, cols = 10, cw = 1024 / cols, rh = 1024 / rows;
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < cols + 1; x++) {
        const ox = (y % 2) * cw * 0.5, cx = x * cw + ox + cw / 2, cy = y * rh + rh / 2;
        const k = 0.9 + r() * 0.2;
        const grd = g.createRadialGradient(cx - cw * 0.12, cy - rh * 0.18, 2, cx, cy, cw * 0.55);
        grd.addColorStop(0, shade(base, k * 1.08)); grd.addColorStop(1, shade(base, k * 0.86));
        g.fillStyle = grd; g.beginPath();
        g.ellipse(cx, cy, cw * 0.45 + r() * 2, rh * 0.42 + r() * 2, (r() - 0.5) * 0.15, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(90,70,50,0.35)"; g.lineWidth = 3; g.stroke();
      }
    speck(g, r, 1024, 1024, 3000, 0.08);
  }, rep);
