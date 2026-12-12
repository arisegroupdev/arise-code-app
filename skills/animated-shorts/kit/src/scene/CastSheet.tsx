// Folha de elenco: cada personagem do scenes.json em 5 expressões, em 2D (sem 3D), para revisar o visual
// antes de gerar as cenas. Composição "CastSheet" (1920x1080).
import React from "react";
import { AbsoluteFill } from "remotion";
import { drawToon, ToonPose, ToonSpec } from "../engine/draw";
import type { SceneData } from "./types";
import { drawBola, bolaSpecOf, type BolaFace } from "../engine/Bola";

// v71k: elenco da aba 2D (bonecos do catálogo)
const BOLA_FACES: Array<[string, BolaFace]> = [["neutro", "normal"], ["irônico", "deboche"], ["susto", "susto"], ["raiva", "raiva"], ["alegria", "risada"]];
const BolaSheetCard: React.FC<{ spec: unknown; face: BolaFace; size: number }> = ({ spec, face, size }) => (
  <canvas width={768} height={1024} style={{ width: size * 0.75, height: size }} ref={(c) => { if (c) drawBola(c.getContext("2d")!, bolaSpecOf(spec), { face, t: 1 }); }} />
);

const POSES: { label: string; pose: Omit<ToonPose, "t">; t: number }[] = [
  { label: "neutro", pose: { eyes: "dot", mouth: "smile" }, t: 0.5 },
  { label: "irônico", pose: { eyes: "smug", mouth: "flat", armR: "hips" }, t: 1.1 },
  { label: "susto", pose: { eyes: "wide", mouth: "o", armL: "up", armR: "up" }, t: 1.7 },
  { label: "raiva", pose: { eyes: "angry", mouth: "teeth", armR: "point", faceTint: "#9b62d6" }, t: 2.3 },
  { label: "alegria", pose: { eyes: "happy", mouth: "grin", armR: "wave" }, t: 2.9 },
];

const Card: React.FC<{ spec: ToonSpec; pose: Omit<ToonPose, "t">; t: number; size: number }> = ({ spec, pose, t, size }) => (
  <canvas width={768} height={1024} style={{ width: size * 0.75, height: size }}
    ref={(c) => { if (c) drawToon(c.getContext("2d")!, spec, { ...pose, t }); }} />
);

export const CastSheet: React.FC<{ data?: SceneData | null; cast?: Record<string, ToonSpec>; size?: number }> = ({ data, cast, size = 200 }) => {
  const entries = Object.entries(cast ?? (data?.scenes.cast as Record<string, ToonSpec> | undefined) ?? {});
  const cols = Math.max(1, entries.length);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#e9e3d6, #cfc6b4)", fontFamily: "sans-serif", padding: 30 }}>
      <div style={{ fontSize: 34, fontWeight: 900, color: "#222", marginBottom: 10 }}>Elenco{data?.episode ? ` — ${data.episode}` : ""}</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 12 }}>
        {entries.map(([name, spec]) => (
          <div key={name} style={{ background: "rgba(255,255,255,0.45)", borderRadius: 14, padding: 8, textAlign: "center" }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: "#222" }}>{name}</div>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center" }}>
              {data?.scenes.characterStyle === "bola" ? BOLA_FACES.map(([label, f]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <BolaSheetCard spec={spec} face={f} size={size} />
                  <div style={{ fontSize: 15, color: "#444", marginTop: -6 }}>{label}</div>
                </div>
              )) : POSES.map((p) => (
                <div key={p.label} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <Card spec={spec} pose={p.pose} t={p.t} size={size} />
                  <div style={{ fontSize: 15, color: "#444", marginTop: -6 }}>{p.label}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
