// Folha de giro da personagem nova (frente, 3/4, perfil, costas) e das expressões — para ajustar o modelo.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Stage, type Look } from "../engine/Stage";
import { Human3D, type HumanExpr, type HumanPose } from "../engine/Human3D";
import { GrinCat } from "../engine/GrinCat";

const LOOK: Look = { sun: { pos: [3, 5, 6], color: "#fff2e0", intensity: 2.2, shadow: 4 }, hemi: { sky: "#c8d8ff", ground: "#4a3a3a", intensity: 0.9 }, ambient: 0.2, fog: "#5a6070", fogNear: 20, fogFar: 60, exposure: 1, ink: 0.3, aperture: 0.05, vignette: 0.3 };
const SPEC = { skin: "#efc6ad", hair: "#4e0c14", hairHi: "#9a2230", outfit: "#eeeaee", pattern: "#e26a96", iris: "#5c4a30", lips: "#c4636c" };
const Panel: React.FC<{ yaw: number; expr?: HumanExpr; pose?: HumanPose; close?: boolean; cat?: boolean }> = ({ yaw, expr = "neutral", pose = "down", close, cat }) => (
  <AbsoluteFill>
    <Stage look={LOOK} cam={close ? { from: [0, 1.6, 0.75], to: [0, 1.6, 0.75], lookFrom: [0, 1.6, 0], fov: 30, sway: 0 } : { from: [0, 1.0, 3.2], to: [0, 1.0, 3.2], lookFrom: [0, 0.85, 0], fov: 38, sway: 0 }} dur={1}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[10, 10]} /><meshStandardMaterial color="#7a7068" /></mesh>
      {cat ? <GrinCat pos={[0, 0, 0]} yaw={yaw} scale={2.2} grin={0.9} t={1} /> : <Human3D spec={SPEC} yaw={yaw} expr={expr} pose={pose} pendant t={1} />}
    </Stage>
  </AbsoluteFill>
);
const PANELS: React.ComponentProps<typeof Panel>[] = [
  { yaw: 0 }, { yaw: 0.6, pose: "hip" }, { yaw: Math.PI / 2, pose: "mouth" }, { yaw: Math.PI, pose: "hair" },
  { yaw: 0, close: true, expr: "calm" }, { yaw: 0, close: true, expr: "surprise" }, { yaw: 0, close: true, expr: "shock" }, { yaw: 0.5, cat: true },
];
export const HumanSheet: React.FC<{ panel?: number }> = ({ panel = 0 }) => <AbsoluteFill><Panel {...PANELS[panel]} /></AbsoluteFill>;
