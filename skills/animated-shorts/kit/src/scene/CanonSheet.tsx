// Ficha canônica de um personagem (estilo humano): giro do corpo (frente, 3/4, perfil, costas) + 4 expressões.
// É a imagem que o usuário aprova na SÉRIE antes de o personagem entrar nos episódios.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Stage, type Look } from "../engine/Stage";
import { Human3D, type HumanExpr, type HumanSpec } from "../engine/Human3D";
import { Toon3D, toon3dHeadHeight } from "../engine/Toon3D";
import type { ToonSpec, Eyes, Mouth } from "../engine/draw";
import { GrinCat } from "../engine/GrinCat";
import { Animal3D, ANIMALS, animalHeight, animalLength } from "./animals";
import type { AnimalAction } from "./types";

// ficha de animal: { kind: "animal", type: <animal do catálogo> | "grincat", color?, scale? }
export type AnimalCanon = { kind: "animal"; type: string; color?: string; scale?: number };

// v6: ficha no estilo das referências (cabeça branca, corpo cápsula) — { kind: "toon", hat, coat, ... } (mesmo formato do cast 3d)
export type ToonCanon = ToonSpec & { kind?: "toon"; voice?: string; speed?: number };
export const isToonCanon = (s: unknown): s is ToonCanon => !!s && typeof s === "object" && ((s as { kind?: string }).kind === "toon" || ((s as { coat?: string }).coat !== undefined && (s as { kind?: string }).kind !== "animal"));
export type CanonSheetProps = { name: string; displayName?: string; spec: HumanSpec | AnimalCanon | ToonCanon; note?: string };
const LOOK: Look = {
  sun: { pos: [3, 5, 7], color: "#fff4e6", intensity: 2.1, shadow: 5 }, hemi: { sky: "#cfdcf5", ground: "#5a4a44", intensity: 0.95 }, ambient: 0.22,
  fog: "#3a3f4a", fogNear: 30, fogFar: 80, exposure: 1.02, ink: 0.3, aperture: 0.02, vignette: 0.15, saturation: 1,
};
const VIEWS: [string, number][] = [["frente", 0], ["3/4", 0.65], ["perfil", Math.PI / 2], ["costas", Math.PI]];
const FACES: [string, HumanExpr][] = [["neutra", "neutral"], ["feliz", "smile"], ["surpresa", "surprise"], ["brava", "angry"]];
export const CANON_W = 1920, CANON_H = 1620;

const Label: React.FC<{ x: number; y: number; w: number; text: string }> = ({ x, y, w, text }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, textAlign: "center", color: "#e8ecf4", font: "600 28px Arial, sans-serif", textShadow: "0 2px 6px #000" }}>{text}</div>
);

const AnimalSheet: React.FC<{ spec: AnimalCanon; top: number; bodyH: number; faceH: number }> = ({ spec, top, bodyH, faceH }) => {
  const sc = spec.scale ?? 1;
  const grin = spec.type === "grincat";
  const h = grin ? 0.66 * sc : animalHeight(spec.type, sc), len = grin ? 0.6 * sc : animalLength(spec.type, sc);
  const gap = Math.max(len * 1.15, h * 0.95) + 0.15;
  const def = ANIMALS[spec.type];
  const acts: [string, AnimalAction, number][] = def
    ? ([["parado", "idle", 0], ["andando", "walk", 0.45], [def.clips.run ? "correndo" : def.clips.jump ? "pulando" : "comendo", def.clips.run ? "run" : def.clips.jump ? "jump" : "eat", 0.35], [def.sound && def.sound !== "none" ? "fazendo som" : "outro ângulo", "idle", 0.5]] as [string, AnimalAction, number][])
    : [["sorriso", "idle", 0], ["sorriso largo", "idle", 0], ["lambendo", "idle", 0], ["olhar", "idle", 0]];
  // distância da câmera: cabe 4 bichos lado a lado
  const span = gap * 4, dist = Math.max(4, (span / 2) / Math.tan((7 * Math.PI) / 180)) * 1.02;
  const fovB = (2 * Math.atan((span / (CANON_W / bodyH)) / 2 / dist) * 180) / Math.PI;
  const fovF = (2 * Math.atan((span / (CANON_W / faceH)) / 2 / dist) * 180) / Math.PI;
  const body = (yaw: number, i: number, act: AnimalAction = "idle", off = 0, label = "") => grin
    ? <GrinCat key={i + label} pos={[(i - 1.5) * gap, 0, 0]} yaw={yaw} scale={sc} t={1} grin={label === "sorriso largo" ? 1 : 0.35} lick={label === "lambendo" ? 0.5 : 0} squint={label === "olhar" ? 0.5 : 0} glow={1.2} />
    : <Animal3D key={i + label} a={{ type: spec.type, action: act, color: spec.color, scale: sc, sound: label === "fazendo som" ? [0] : undefined }} pos={[(i - 1.5) * gap, 0, 0]} yaw={yaw} seed={i} offset={off} />;
  return (
    <>
      <div style={{ position: "absolute", left: 0, top }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: bodyH }} dur={1} cam={{ from: [0, h * 0.75, dist], to: [0, h * 0.75, dist], lookFrom: [0, h * 0.42, 0], fov: fovB, sway: 0 }}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#5c606c" roughness={0.95} /></mesh>
          {VIEWS.map(([, yaw], i) => body(yaw, i))}
        </Stage>
      </div>
      {VIEWS.map(([l], i) => <Label key={l} x={i * 480} y={top + bodyH - 56} w={480} text={l} />)}
      <div style={{ position: "absolute", left: 0, top: top + bodyH }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: faceH }} dur={1} cam={{ from: [0, h * 0.7, dist], to: [0, h * 0.7, dist], lookFrom: [0, h * 0.45, 0], fov: fovF, sway: 0 }}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#4a4e59" roughness={0.95} /></mesh>
          {acts.map(([l, a, off], i) => body(grin ? 0.35 : 0.6, i, a, off, l))}
        </Stage>
      </div>
      {acts.map(([l], i) => <Label key={l + i} x={i * 480} y={top + bodyH + faceH - 50} w={480} text={l} />)}
    </>
  );
};

export const CanonSheet: React.FC<CanonSheetProps> = ({ name, displayName, spec, note }) => {
  if ((spec as AnimalCanon).kind === "animal") {
    return (
      <AbsoluteFill style={{ backgroundColor: "#232731" }}>
        <div style={{ position: "absolute", left: 40, top: 26, color: "#fff", font: "700 44px Arial, sans-serif" }}>{displayName || name}<span style={{ color: "#9aa4b8", font: "400 28px Arial, sans-serif", marginLeft: 18 }}>ficha canônica · animal · {name}</span></div>
        {note ? <div style={{ position: "absolute", right: 40, top: 40, color: "#9aa4b8", font: "400 24px Arial, sans-serif" }}>{note}</div> : null}
        <AnimalSheet spec={spec as AnimalCanon} top={100} bodyH={900} faceH={620} />
      </AbsoluteFill>
    );
  }
  if (isToonCanon(spec)) return <ToonSheetView name={name} displayName={displayName} spec={spec} note={note} />;
  return <HumanSheetView name={name} displayName={displayName} spec={spec as HumanSpec} note={note} />;
};

const TOON_FACES: [string, Eyes, Mouth][] = [["neutra", "dot", "flat"], ["feliz", "happy", "grin"], ["surpresa", "wide", "open"], ["brava", "angry", "teeth"]];
const ToonSheetView: React.FC<{ name: string; displayName?: string; spec: ToonCanon; note?: string }> = ({ name, displayName, spec, note }) => {
  const hk = spec.height ?? 1;
  const head = toon3dHeadHeight(hk);
  const h = head + 0.55 * hk; // até o topo do chapéu
  const bodyH = 1000, faceH = 520, top = 100;
  const gap = 1.25 * hk;
  // giro: o Toon3D sempre se vira para a câmera; "turn" soma o giro de cada vista (turn × 0,85 rad)
  const TURN = [0, 0.78, 1.85, 3.7];
  return (
    <AbsoluteFill style={{ backgroundColor: "#232731" }}>
      <div style={{ position: "absolute", left: 40, top: 26, color: "#fff", font: "700 44px Arial, sans-serif" }}>{displayName || name}<span style={{ color: "#9aa4b8", font: "400 28px Arial, sans-serif", marginLeft: 18 }}>ficha canônica · {name}</span></div>
      {note ? <div style={{ position: "absolute", right: 40, top: 40, color: "#9aa4b8", font: "400 24px Arial, sans-serif" }}>{note}</div> : null}
      <div style={{ position: "absolute", left: 0, top }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: bodyH }} dur={1}
          cam={{ from: [0, 0.5 * h, 30], to: [0, 0.5 * h, 30], lookFrom: [0, 0.5 * h, 0], fov: (2 * Math.atan(Math.max(h * 1.22, (4 * gap * 1.04) / (CANON_W / bodyH)) / 2 / 30) * 180) / Math.PI, sway: 0 }}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[30, 30]} /><meshStandardMaterial color="#5c606c" roughness={0.95} /></mesh>
          <mesh position={[0, 3, -4]}><planeGeometry args={[30, 10]} /><meshStandardMaterial color="#454a57" roughness={1} /></mesh>
          {VIEWS.map(([, ], i) => <Toon3D key={i} spec={spec} pos={[(i - 1.5) * gap, 0, 0]} seed={i + 1} turn={TURN[i]} pose={{ eyes: "dot", mouth: "flat" }} />)}
        </Stage>
      </div>
      {VIEWS.map(([l], i) => <Label key={l} x={i * 480} y={top + bodyH - 56} w={480} text={l} />)}
      <div style={{ position: "absolute", left: 0, top: top + bodyH }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: faceH }} dur={1}
          cam={{ from: [0, head + 0.1, 30], to: [0, head + 0.1, 30], lookFrom: [0, head + 0.1, 0], fov: (2 * Math.atan((0.5 * hk + 0.6) / 2 / 30) * 180) / Math.PI, sway: 0 }}>
          <mesh position={[0, 1.6, -3]}><planeGeometry args={[30, 10]} /><meshStandardMaterial color="#3b404c" roughness={1} /></mesh>
          {TOON_FACES.map(([, e, m], i) => <Toon3D key={i} spec={spec} pos={[(i - 1.5) * 0.98 * hk, 0, 0]} seed={i + 5} pose={{ eyes: e, mouth: m }} />)}
        </Stage>
      </div>
      {TOON_FACES.map(([l], i) => <Label key={l} x={i * 480} y={top + bodyH + faceH - 50} w={480} text={l} />)}
    </AbsoluteFill>
  );
};

const HumanSheetView: React.FC<{ name: string; displayName?: string; spec: HumanSpec; note?: string }> = ({ name, displayName, spec, note }) => {
  const AH = { child: 0.64, teen: 0.92, adult: spec.body === "male" ? 1.06 : 1, elder: spec.body === "male" ? 1.02 : 0.97 };
  const h = spec.height ?? AH[spec.age ?? "adult"];
  const bodyH = 1000, faceH = 520, top = 100;
  const headK = spec.age === "child" ? 1.32 : spec.age === "teen" ? 1.07 : 1;
  const faceY = (1.545 + 0.08 * headK * 1.1) * h;
  return (
    <AbsoluteFill style={{ backgroundColor: "#232731" }}>
      <div style={{ position: "absolute", left: 40, top: 26, color: "#fff", font: "700 44px Arial, sans-serif" }}>{displayName || name}<span style={{ color: "#9aa4b8", font: "400 28px Arial, sans-serif", marginLeft: 18 }}>ficha canônica · {name}</span></div>
      {note ? <div style={{ position: "absolute", right: 40, top: 40, color: "#9aa4b8", font: "400 24px Arial, sans-serif" }}>{note}</div> : null}
      {/* giro do corpo: os 4 lado a lado num só palco, câmera de lente longa (quase sem perspectiva) */}
      <div style={{ position: "absolute", left: 0, top }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: bodyH }} dur={1}
          cam={{ from: [0, 0.9 * h, 11], to: [0, 0.9 * h, 11], lookFrom: [0, 0.86 * h, 0], fov: 10.5 * h, sway: 0 }}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[30, 30]} /><meshStandardMaterial color="#5c606c" roughness={0.95} /></mesh>
          <mesh position={[0, 3, -4]}><planeGeometry args={[30, 10]} /><meshStandardMaterial color="#454a57" roughness={1} /></mesh>
          {VIEWS.map(([, yaw], i) => <Human3D key={i} spec={spec} pos={[(i - 1.5) * 0.95 * h, 0, 0]} yaw={yaw} t={1} expr="neutral" />)}
        </Stage>
      </div>
      {VIEWS.map(([l], i) => <Label key={l} x={i * 480} y={top + bodyH - 56} w={480} text={l} />)}
      {/* expressões: 4 cópias só com a cabeça enquadrada */}
      <div style={{ position: "absolute", left: 0, top: top + bodyH }}>
        <Stage look={LOOK} size={{ width: CANON_W, height: faceH }} dur={1}
          cam={{ from: [0, faceY, 6], to: [0, faceY, 6], lookFrom: [0, faceY, 0], fov: 3.4 * headK, sway: 0 }}>
          <mesh position={[0, 1.6, -3]}><planeGeometry args={[30, 10]} /><meshStandardMaterial color="#3b404c" roughness={1} /></mesh>
          {FACES.map(([, e], i) => <Human3D key={i} spec={spec} pos={[(i - 1.5) * 0.3 * headK, 0, 0]} t={1} expr={e} />)}
        </Stage>
      </div>
      {FACES.map(([l], i) => <Label key={l} x={i * 480} y={top + bodyH + faceH - 50} w={480} text={l} />)}
    </AbsoluteFill>
  );
};
