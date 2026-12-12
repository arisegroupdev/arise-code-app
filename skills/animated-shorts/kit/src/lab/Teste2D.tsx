// v9 (aba 2D) — teste: boneco 2D por código dentro do cenário 3D do kit. Nada de imagem gerada por IA.
//  BolaSheet: folha com as expressões (conferência do desenho).
//  Teste2D: ~10 s, 3 planos em cenários 3D que já existem, com troca de expressão, boca e câmera andando.
import React, { useEffect, useRef } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../engine/Stage";
import { Bola2D, drawBola, type BolaSpec, type BolaFace, type BolaArm } from "../engine/Bola";
import { SETS, lookFor } from "../scene/sets";

// personagens NOSSOS (estilo de bonequinho, não cópia de canal nenhum)
export const TITO: BolaSpec = { shirt: "#f4f4f4", stripes: "#2b63c9", hat: "beanie", hatColor: "#d33b2f", feather: "#ffffff", pants: "#2a3550" };
export const LEDA: BolaSpec = { shirt: "#2f7d4f", coat: true, buttons: "#e0b23a", hat: "tricorne", hatColor: "#1c1c22", feather: "#e8742a", hair: "#c4472a", hairStyle: "long" };

const FACES: BolaFace[] = ["normal", "deboche", "raiva", "susto", "risada", "triste"];
const ARMS: Array<[BolaArm, BolaArm]> = [["down", "down"], ["hips", "point"], ["up", "up"], ["shrug", "shrug"], ["down", "wave"], ["down", "down"]];

const Card: React.FC<{ spec: BolaSpec; face: BolaFace; arms: [BolaArm, BolaArm]; talk?: number }> = ({ spec, face, arms, talk = 0 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  useEffect(() => { const g = ref.current?.getContext("2d"); if (g) drawBola(g, spec, { face, armL: arms[0], armR: arms[1], talk, t: frame / 30 + 1 }); });
  return <canvas ref={ref} width={768} height={1024} style={{ width: 230, height: 307 }} />;
};

export const BolaSheet: React.FC = () => (
  <AbsoluteFill style={{ background: "#9fb7c9", display: "grid", gridTemplateColumns: "repeat(6, 300px)", alignContent: "center", justifyContent: "center", gap: "0 10px" }}>
    {FACES.map((f, i) => <div key={"t" + f} style={{ textAlign: "center", font: "600 26px sans-serif" }}><Card spec={TITO} face={f} arms={ARMS[i]} />{f}</div>)}
    {FACES.map((f, i) => <div key={"l" + f} style={{ textAlign: "center", font: "600 26px sans-serif" }}><Card spec={LEDA} face={f} arms={ARMS[(i + 2) % 6]} talk={i === 0 ? 0.8 : 0} />{f}</div>)}
  </AbsoluteFill>
);

// --- vídeo de teste ---
const S = (s: number) => Math.round(s * 30);
type Beat = { at: number; face: BolaFace; armL?: BolaArm; armR?: BolaArm; talk?: boolean };
const faceAt = (beats: Beat[], t: number) => beats.filter((b) => b.at <= t).pop() ?? beats[0];

const Plano: React.FC<{ set: keyof typeof SETS; time: "day" | "golden" | "interior"; dur: number; cam: React.ComponentProps<typeof Stage>["cam"]; actors: Array<{ spec: BolaSpec; pos: [number, number, number]; beats: Beat[]; flip?: boolean }> }> = ({ set, time, dur, cam, actors }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig(); const t = frame / fps;
  const def = SETS[set]; const look = lookFor(time, def.interior);
  return (
    <AbsoluteFill>
      <Stage look={{ ...look, env: look.env ?? (def.interior ? "hdri/interior.hdr" : time === "golden" ? "hdri/sunset.hdr" : "hdri/day.hdr") }} cam={cam} dur={dur}>
        <def.Component time={time} />
        {actors.map((a, i) => { const b = faceAt(a.beats, t); const talk = b.talk ? Math.abs(Math.sin(t * 11 + i)) * 0.9 : 0;
          return <Bola2D key={i} spec={a.spec} pos={a.pos} flip={a.flip} seed={i * 2 + 1} pose={{ face: b.face, armL: b.armL, armR: b.armR, talk }} />; })}
      </Stage>
    </AbsoluteFill>
  );
};

export const TESTE2D_FRAMES = S(10);
export const Teste2D: React.FC = () => {
  const m = SETS.mine_entrance.marks.main.pos, c = SETS.cabin.marks.main.pos;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence from={0} durationInFrames={S(4)} name="1 dupla na entrada da mina">
        <Plano set="mine_entrance" time="golden" dur={S(4)}
          cam={{ from: [m[0] - 0.3, 1.45, m[2] + 5.8], to: [m[0] + 0.3, 1.35, m[2] + 4.9], lookFrom: [m[0], 1.1, m[2]], fov: 42, ease: "inout", sway: 0.2 }}
          actors={[
            { spec: TITO, pos: [m[0] - 0.55, m[1], m[2]], beats: [{ at: 0, face: "normal", talk: true, armR: "point" }, { at: 1.8, face: "susto", armL: "up", armR: "up" }] },
            { spec: LEDA, pos: [m[0] + 0.6, m[1], m[2] - 0.2], beats: [{ at: 0, face: "deboche", armL: "hips", armR: "hips" }, { at: 2.4, face: "raiva", armR: "point", talk: true }] },
          ]} />
      </Sequence>
      <Sequence from={S(4)} durationInFrames={S(3)} name="2 close da capitã">
        <Plano set="mine_entrance" time="golden" dur={S(3)}
          cam={{ from: [m[0] + 0.9, 1.5, m[2] + 3.4], to: [m[0] + 0.8, 1.52, m[2] + 2.9], lookFrom: [m[0] + 0.6, 1.3, m[2] - 0.2], fov: 34, ease: "out", sway: 0.15 }}
          actors={[{ spec: LEDA, pos: [m[0] + 0.6, m[1], m[2] - 0.2], beats: [{ at: 0, face: "raiva", armR: "point", talk: true }, { at: 1.6, face: "risada", armL: "hips", armR: "hips", talk: true }] }]} />
      </Sequence>
      <Sequence from={S(7)} durationInFrames={S(3)} name="3 Tito na cabana">
        <Plano set="cabin" time="interior" dur={S(3)}
          cam={{ from: [c[0] + 0.3, 1.45, c[2] + 3.4], to: [c[0] + 0.1, 1.4, c[2] + 2.8], lookFrom: [c[0], 1.1, c[2]], fov: 40, ease: "inout", sway: 0.2 }}
          actors={[{ spec: TITO, pos: [c[0], c[1], c[2]], beats: [{ at: 0, face: "triste", armL: "down", armR: "down" }, { at: 1.3, face: "deboche", armR: "wave", talk: true }] }]} />
      </Sequence>
    </AbsoluteFill>
  );
};

// v9c: folha do catálogo inteiro (conferência)
import { BOLA_CATALOGO } from "../engine/Bola";
export const CatalogoSheet: React.FC = () => (
  <AbsoluteFill style={{ background: "#9fb7c9", display: "grid", gridTemplateColumns: "repeat(8, 230px)", alignContent: "center", justifyContent: "center", gap: "4px 6px" }}>
    {BOLA_CATALOGO.map((p, i) => <div key={p.id} style={{ textAlign: "center", font: "600 20px sans-serif" }}><Card spec={p.spec} face={(["normal", "deboche", "risada", "normal"] as BolaFace[])[i % 4]} arms={["down", "down"]} />{p.nome}</div>)}
  </AbsoluteFill>
);
