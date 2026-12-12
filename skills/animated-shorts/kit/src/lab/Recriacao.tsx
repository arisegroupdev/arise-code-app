// Recriação do clipe de referência (Dreamina, 30 s) no motor Three.js + Remotion, plano a plano:
//  0–5 s   de costas no espelho arrumando o cabelo (reflexo real mostra o rosto)
//  5–10 s  câmera contorna o ombro; o reflexo vira o assunto (calma → abre os olhos)
//  10–17 s close no reflexo: estranha, se assusta, boca aberta
//  17–19 s contraplano: o gato do sorriso sentado na cama, olhos acesos
//  19–20 s ela tapa a boca; o rosto do gato começa a surgir
//  20–30 s dupla exposição: rosto gigante do gato sobre ela — lambe os beiços e abre o sorriso de dentes
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Stage, type CamKeys, type Look, type V3 } from "../engine/Stage";
import { Human3D, type HumanExpr, type HumanPose, type HumanSpec } from "../engine/Human3D";
import { GrinCat } from "../engine/GrinCat";
import { Bedroom, ROOM } from "./bedroom";

export const RECRIACAO_FRAMES = 900;

const HEROINE: HumanSpec = { skin: "#efc6ad", hair: "#4e0c14", hairHi: "#9a2230", outfit: "#eeeaee", pattern: "#e26a96", iris: "#5c4a30", lips: "#c4636c" };

const NIGHT: Look = {
  sun: { pos: [-3, 4, 9], color: "#8fa4c4", intensity: 0.85, shadow: 6 },
  hemi: { sky: "#4a5566", ground: "#141214", intensity: 0.6 }, ambient: 0.1,
  fog: "#0e1216", fogNear: 7, fogFar: 20, exposure: 1.12, ink: 0.18, aperture: 0.55, vignette: 0.95, saturation: 0.74, bloom: 0.55,
  warm: "#ffcf9a", cool: "#3c5aa0",
};

// linha do tempo das expressões e poses (segundos do vídeo)
type Key<T> = [number, T];
const at = <T,>(keys: Key<T>[], t: number, blend = 0.8): { a: T; b: T; k: number } => {
  let i = 0; while (i + 1 < keys.length && keys[i + 1][0] <= t) i++;
  const next = keys[i + 1];
  if (!next) return { a: keys[i][1], b: keys[i][1], k: 0 };
  const k = Math.min(1, Math.max(0, (t - (next[0] - blend)) / blend));
  return { a: keys[i][1], b: next[1], k };
};
const EXPRS: Key<HumanExpr>[] = [[0, "calm"], [9.3, "neutral"], [12, "surprise"], [14.6, "shock"], [22.6, "surprise"]];
const POSES: Key<HumanPose>[] = [[0, "hair"], [4.2, "down"], [19.6, "mouth"], [20.8, "down"]];

const Heroine: React.FC<{ t: number; pos?: [number, number, number] }> = ({ t, pos = ROOM.heroine }) => {
  const e = at(EXPRS, t, 0.9), p = at(POSES, t, 1.2);
  return <Human3D spec={HEROINE} pos={pos} yaw={Math.PI} t={t} expr={e.a} exprTo={e.b} exprK={e.k} pose={p.a} poseTo={p.b} poseK={p.k} pendant
    headTilt={t < 4 ? -0.12 + Math.sin(t * 1.1) * 0.05 : t > 10 && t < 17 ? 0.04 : 0} headTurn={t < 4 ? Math.sin(t * 0.9) * 0.15 : 0} look={t > 10 && t < 17 ? [0, 0.05] : undefined} />;
};

const Shot: React.FC<{ from: number; dur: number; cam: CamKeys; focus?: V3; look?: Look; cat?: boolean; heroine?: [number, number, number] }> = ({ from, dur, cam, focus, look = NIGHT, cat = true, heroine }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const t = (from + frame) / fps;
  return (
    <Stage look={look} cam={cam} dur={dur} focusPoint={focus}>
      <Bedroom />
      <Heroine t={t} pos={heroine} />
      {cat && t >= 16.8 ? <GrinCat pos={ROOM.cat} yaw={Math.PI + 0.15} scale={1.25} t={t} grin={0.35} glow={1.6} /> : null}
      {cat ? <pointLight position={[ROOM.cat[0] - 0.3, 1.5, ROOM.cat[2] - 1.0]} color="#9fb8dc" intensity={1.6} distance={2.6} decay={1.5} /> : null}
      {cat ? <pointLight position={[ROOM.cat[0] + 0.5, 1.2, ROOM.cat[2] + 0.6]} color="#4fc6e8" intensity={1.2} distance={2} decay={1.5} /> : null}
    </Stage>
  );
};

// close do rosto do gato (camada de cima da dupla exposição)
const CatFace: React.FC<{ from: number; dur: number }> = ({ from, dur }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const t = (from + frame) / fps;
  const lick = t > 22.5 && t < 23.9 ? (t - 22.5) / 1.4 : 0;
  const grin = interpolate(t, [19, 24.8, 26.4, 30], [0.25, 0.3, 1, 1.05], { extrapolateRight: "clamp" });
  const squint = interpolate(t, [24.5, 27, 30], [0, 0.45, 0.6], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const look: Look = { sun: { pos: [2, 3, 5], color: "#9bb8e8", intensity: 1.3, shadow: 3 }, hemi: { sky: "#3f5d84", ground: "#0b0b10", intensity: 0.7 }, ambient: 0.1, fog: "#05080c", fogNear: 2, fogFar: 8, exposure: 1.1, ink: 0.15, aperture: 0.15, vignette: 1.1, saturation: 0.95, bloom: 0.8, cool: "#2f6fa0" };
  return (
    <Stage look={look} cam={{ from: [0, -0.06, 1.6], to: [0, -0.06, 1.5], lookFrom: [0, -0.06, 0], fov: 34, ease: "linear", sway: 0.15 }} dur={dur} focusPoint={[0, 0, 0.12]}>
      <pointLight position={[-0.4, 0.5, 0.6]} color="#5ad2ff" intensity={1.4} distance={2.5} />
      <pointLight position={[0.5, -0.3, 0.7]} color="#ffe2b0" intensity={0.5} distance={2} />
      <GrinCat headOnly pos={[0, 0, 0]} scale={1.7} t={t} grin={grin} lick={lick} squint={squint} glow={2.2} />
    </Stage>
  );
};

const H = ROOM.heroine, MZ = ROOM.mirrorZ, C = ROOM.cat;
const face: V3 = [H[0], 1.63, H[2]];

export const Recriacao: React.FC<{ audio?: boolean }> = ({ audio = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = (x: number) => Math.round(x * fps);
  // dupla exposição: entra em 19,2 s e domina a partir de 21 s
  const catOpacity = interpolate(frame / fps, [19.2, 21, 30], [0, 0.58, 0.66], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.sin) });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {/* 1) de costas, espelho com o reflexo */}
      <Sequence from={0} durationInFrames={s(5)} name="1 costas no espelho">
        <Shot from={0} dur={s(5)} cam={{ from: [0.58, 1.45, 0.42], to: [0.5, 1.45, 0.22], lookFrom: [0.04, 1.32, MZ], lookTo: [0.05, 1.35, MZ], fov: 46, ease: "linear", sway: 0.3 }} focus={[0, 1.5, H[2]]} />
      </Sequence>
      {/* 2) contorna o ombro: reflexo em foco */}
      <Sequence from={s(5)} durationInFrames={s(5)} name="2 reflexo">
        <Shot from={s(5)} dur={s(5)} cam={{ from: [0.32, 1.55, -0.18], to: [0.3, 1.56, -0.34], lookFrom: [0.12, 1.5, MZ], lookTo: [0.12, 1.53, MZ], fov: 34, ease: "linear", sway: 0.3 }} focus={[0.12, 1.55, MZ]} />
      </Sequence>
      {/* 3) close no reflexo: susto */}
      <Sequence from={s(10)} durationInFrames={s(7)} name="3 close no reflexo">
        <Shot from={s(10)} dur={s(7)} cam={{ from: [0.3, 1.6, -0.38], to: [0.28, 1.61, -0.48], lookFrom: [0.13, 1.56, MZ], lookTo: [0.13, 1.58, MZ], fov: 18, ease: "linear", sway: 0.2 }} focus={[0.13, 1.58, MZ]} />
      </Sequence>
      {/* 4) contraplano: o gato na cama */}
      <Sequence from={s(17)} durationInFrames={s(2)} name="4 gato na cama">
        <Shot from={s(17)} dur={s(2)} cam={{ from: [0.3, 1.3, -0.5], to: [0.34, 1.22, 0.05], lookFrom: [C[0], 0.85, C[2]], lookTo: [C[0], 0.9, C[2]], fov: 34, ease: "linear", sway: 0.2 }} focus={[C[0], 0.9, C[2]]} />
      </Sequence>
      {/* 5–6) ela de frente (camada de baixo) */}
      <Sequence from={s(19)} durationInFrames={s(11)} name="5 susto de frente">
        <Shot from={s(19)} dur={s(11)} cam={{ from: [0.02, 1.6, -1.12], to: [0.0, 1.6, -1.04], lookFrom: [0, 1.55, 0.1], lookTo: [0, 1.55, 0.1], fov: 34, ease: "linear", sway: 0.2 }} focus={[0, 1.62, 0.1]} heroine={[0, 0, 0.1]} />
      </Sequence>
      {/* rosto gigante do gato (camada de cima, modo "tela") */}
      <Sequence from={s(19)} durationInFrames={s(11)} name="6 rosto do gato">
        <AbsoluteFill style={{ opacity: catOpacity }}>
          <CatFace from={s(19)} dur={s(11)} />
        </AbsoluteFill>
      </Sequence>
      {audio ? <Audio src={staticFile("recriacao/ref.wav")} /> : null}
    </AbsoluteFill>
  );
};
