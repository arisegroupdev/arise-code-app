// One-word captions (the measured style: one or two words at a time, heavy white type, dark outline, ~70% down).
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, staticFile, delayRender, continueRender } from "remotion";

// Fonte embutida no kit (public/fonts, licença OFL): o render não depende de internet.
const fontFamily = "MontserratLocal, Arial Black, sans-serif";
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Carregando fonte local da legenda");
  Promise.all(
    (["800", "900"] as const).map((weight) => {
      const face = new FontFace("MontserratLocal", `url(${staticFile(`fonts/montserrat-latin-${weight}-normal.woff2`)}) format("woff2")`, { weight });
      return face.load().then((loaded) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(loaded); });
    }),
  ).then(() => continueRender(handle)).catch((error) => { console.warn("Fonte local da legenda indisponível; usando fallback.", error); continueRender(handle); });
}

export type Word = { w: string; start: number; end: number; color?: string };

// Short words ride along with the next word so nothing flashes for 2 frames
export function groupWords(words: Word[], minDur = 0.22): Word[] {
  const out: Word[] = [];
  for (const w of words) {
    const last = out[out.length - 1];
    if (last && last.color === w.color && last.end - last.start < minDur && (last.w + " " + w.w).length <= 14 && !/[.?!]$/.test(last.w)) { last.w += " " + w.w; last.end = w.end; }
    else out.push({ ...w });
  }
  return out;
}

export const Captions: React.FC<{ words: Word[]; y?: number; size?: number }> = ({ words, y = 0.8, size = 70 }) => {   // 2026-11-05 user: smaller and lower so the picture stays clear (was 0.75 / 86)
  const frame = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();
  const t = frame / fps;
  const g = groupWords(words);
  const cur = g.find((w) => t >= w.start && t < w.end + 0.04);
  if (!cur) return null;
  const k = interpolate(t - cur.start, [0, 0.07, 0.13], [0.8, 1.08, 1], { extrapolateRight: "clamp" });
  const text = cur.w.replace(/[,]$/, "");
  const scale = Math.min(width, height) / 1080;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: height * y, left: 0, right: 0, textAlign: "center", transform: `translateY(-50%) scale(${k})` }}>
        <span style={{ fontFamily, fontWeight: 900, fontSize: size * scale, color: cur.color ?? "#ffffff", letterSpacing: -0.5,
          WebkitTextStroke: `${11 * scale}px #111014`, paintOrder: "stroke fill", textShadow: `0 ${6 * scale}px ${10 * scale}px rgba(0,0,0,0.45)` }}>{text}</span>
      </div>
    </AbsoluteFill>
  );
};
