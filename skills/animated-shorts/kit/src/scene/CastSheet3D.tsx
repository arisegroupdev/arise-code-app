// Folha de elenco 3D (v3.3): cada personagem do scenes.json em 4 expressões, renderizado no mesmo motor 3D das
// cenas, para revisar o visual antes de gerar as tomadas. Composição "CastSheet3D" (1920x1080).
import React from "react";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import type { ToonPose, ToonSpec } from "../engine/draw";
import { Toon3D, Toon3DAction } from "../engine/Toon3D";
import type { SceneData } from "./types";

const POSES: { label: string; pose: Omit<ToonPose, "t">; action?: Toon3DAction; turn: number }[] = [
  { label: "neutro", pose: { eyes: "dot", mouth: "smile" }, turn: 0.25 },
  { label: "irônico", pose: { eyes: "smug", mouth: "flat", armR: "hips", armL: "hips" }, turn: -0.35 },
  { label: "susto", pose: { eyes: "wide", mouth: "o", armL: "up", armR: "up" }, turn: 0 },
  { label: "raiva", pose: { eyes: "angry", mouth: "teeth", armR: "point" }, turn: 0.45 }, // v6.6d: sem rosto roxo na folha (confundia com a cor do personagem)
];
const CELL_W = 1.0, CELL_H = 1.75;

export const CastSheet3D: React.FC<{ data?: SceneData | null; cast?: Record<string, ToonSpec> }> = ({ data, cast }) => {
  const entries = Object.entries(cast ?? (data?.scenes.cast as Record<string, ToonSpec> | undefined) ?? {}).slice(0, 6);
  const W = 1920, H = 1080;
  const cols = Math.max(1, entries.length) * 2; // cada personagem ocupa 2 colunas x 2 linhas
  const viewW = Math.max(cols * CELL_W + 0.4, (2 * CELL_H + 0.6) * (W / H));
  const viewH = viewW * (H / W);
  const x0 = -(cols * CELL_W) / 2 + CELL_W / 2;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#efe9dc, #cfc6b4)", fontFamily: "sans-serif" }}>
      <ThreeCanvas width={W} height={H} orthographic flat shadows
        camera={{ position: [0, 1.2, 30], zoom: W / viewW, near: 0.1, far: 100 }}
        onCreated={({ camera, gl }) => { camera.layers.enableAll(); camera.lookAt(0, 1.2, 0); gl.setClearColor(0x000000, 0); gl.toneMapping = THREE.NoToneMapping; }}>
        <hemisphereLight args={["#fff6e8", "#8a7a90", 1.3]} />
        <directionalLight position={[4, 8, 10]} intensity={2.2} color="#fff1dc" />
        <ambientLight intensity={0.25} />
        <group position={[0, -viewH / 2 + 1.2 + 0.3 - 0.0, 0]}>
          {entries.map(([name, spec], m) => POSES.map((p, k) => {
            const col = m * 2 + (k % 2), row = Math.floor(k / 2);
            const y = row === 0 ? viewH - 0.45 - CELL_H - 0.3 : 0;
            return <Toon3D key={name + k} spec={spec} pose={p.pose} pos={[x0 + col * CELL_W, y, 0]} seed={m * 5 + k} turn={p.turn} action={p.action ?? "stand"} />;
          }))}
        </group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 24, top: 14, fontSize: 30, fontWeight: 900, color: "#222" }}>Elenco 3D{data?.episode ? ` — ${data.episode}` : ""} <span style={{ fontSize: 20, fontWeight: 600, color: "#555" }}>· {entries.length} personagem(ns), cada um em 4 expressões de teste</span></div>
      {entries.map(([name], m) => (
        <div key={name} style={{ position: "absolute", top: 56, left: `${(((x0 + (m * 2 + 0.5) * CELL_W) / viewW) + 0.5) * 100}%`, transform: "translateX(-50%)", fontSize: 26, fontWeight: 800, color: "#222", background: "rgba(255,255,255,0.6)", borderRadius: 10, padding: "2px 12px" }}>{name}</div>
      ))}
      <div style={{ position: "absolute", right: 24, bottom: 12, fontSize: 16, color: "#555" }}>{POSES.map((p) => p.label).join(" · ")} (esq→dir, cima→baixo)</div>
    </AbsoluteFill>
  );
};
