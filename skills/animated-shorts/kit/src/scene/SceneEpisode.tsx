// Episódio montado a partir de dados (scenes.json + timing.json). Nenhum código por episódio.
import { Backdrop, Efeitos2D, Lama3D } from "./fx2d";
import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate } from "remotion";
import { Stage } from "../engine/Stage";
import { Toon } from "../engine/Toon";
import { Toon3D, toon3dHeadHeight } from "../engine/Toon3D";
import { GrinCat } from "../engine/GrinCat";
import { Human3D, humanHeadHeight, type HumanExpr, type HumanPose, type HumanSpec } from "../engine/Human3D";
import { Clouds } from "./dressing";
import { Animal3D, animalHeight } from "./animals";
import { placeSet, type PlaceSpec } from "./places";
import { Captions } from "../engine/Captions";
import { Bola2D, bolaSpecOf, bolaPose, bolaScale, type BolaPose } from "../engine/Bola";
import type { ToonSpec } from "../engine/draw";
import { SETS, lookFor } from "./sets";
import { frameScene, coverageBeat, CHAR_H, headHeight } from "./framing";
import { PropView } from "./props";
import { Explosion, Smoke, Dust, Sparks, Confetti, SnowFx, Fume, Sweat, Sparkle, Vein, Tears } from "./fx";
import { SunDisc } from "./terrain";
import type { Scene, SceneActor, SceneData, CastSpec, Timing, CharacterStyle, VoiceMode } from "./types";
import * as THREE from "three";

export const TAIL = 0.7;
export const sceneTotalFrames = (data: SceneData, fps: number) => Math.max(1, Math.ceil((data.timing.total + TAIL) * fps));

export const sceneSpans = (data: SceneData, fps: number) => {
  const shots = data.timing.shots;
  const total = sceneTotalFrames(data, fps);
  return shots.map((s, i) => {
    const a = i === 0 ? 0 : Math.round(s.start * fps);
    const b = i + 1 < shots.length ? Math.round(shots[i + 1].start * fps) : total;
    return { id: s.id, from: a, dur: Math.max(1, b - a) };
  });
};

// Divide uma tomada em 1-3 enquadramentos ("beats"), cortando no início de uma palavra perto do meio.
export const sceneBeats = (scene: Scene, span: { id: number; from: number; dur: number }, timing: Timing, fps: number) => {
  const durS = span.dur / fps;
  let n = scene.camera.cuts ?? (durS >= 7 ? 2 : 1); // v7: referência = ~5 s por plano com a câmera sempre andando; só divide plano longo
  if (n === 3 && durS < 3.6) n = 2;
  if (n === 2 && durS < 1.6) n = 1;
  const shotStart = span.from / fps;
  const words = timing.shots.find((s) => s.id === span.id)?.words ?? [];
  const cuts: number[] = [];
  for (let k = 1; k < n; k++) {
    const target = shotStart + (durS * k) / n;
    const candidates = words.map((w) => w.start).filter((t) => t > shotStart + 0.8 && t < shotStart + durS - 0.8);
    const best = candidates.length ? candidates.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)) : target;
    cuts.push(Math.round(best * fps) - span.from);
  }
  const edges = [0, ...cuts.filter((c, i, arr) => c > 10 && (i === 0 || c - arr[i - 1] > 10)), span.dur];
  return edges.slice(0, -1).map((from, i) => ({ beat: i, from, dur: Math.max(1, edges[i + 1] - from) }));
};

// v7 (medido na referência): chicote de 7 quadros com borrão de movimento forte, ou dissolve de 6 quadros.
// Corte seco é o mais raro; nos primeiros 8 s só dissolve.
const WHIP = 7;
export const DISSOLVE = 6;
export type TransIn = "whip" | "dissolve" | "none";
const Whip: React.FC<{ dur: number; inT: TransIn; outT: boolean; dirSign: number; sharp?: boolean; children: React.ReactNode }> = ({ dur, inT, outT, dirSign, sharp, children }) => {
  const f = useCurrentFrame();
  let k = 0;
  const whipIn = inT === "whip" && f < WHIP;
  if (whipIn) k = 1 - f / WHIP;
  if (outT && f >= dur - WHIP) k = Math.max(k, (f - (dur - WHIP - 1)) / WHIP);
  k = Math.min(1, Math.max(0, k));
  const e = k * k * (3 - 2 * k); // suave
  const op = inT === "dissolve" && f < DISSOLVE ? f / DISSOLVE : 1;
  const style: React.CSSProperties = {};
  if (e > 0.001) { if (!sharp) style.filter = `blur(${(e * 16).toFixed(2)}px)`; /* v71z: aba 2D sem borrão */ style.transform = `translateX(${(dirSign * (whipIn ? 1 : -1) * e * 7).toFixed(2)}%) scale(${(1 + e * 0.17).toFixed(3)})`; } // v7b: zoom cobre o deslocamento de 7% + o blur (sem faixa preta na borda)
  if (op < 1) style.opacity = op;
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};
// v7: tomadas com "continue": true viram um plano só com a anterior (sem corte)
export const mergedSpans = (data: SceneData, fps: number) => {
  const byShot = new Map(data.scenes.scenes.map((s) => [s.shot, s]));
  const out: { id: number; from: number; dur: number; ids: number[] }[] = [];
  for (const s of sceneSpans(data, fps)) {
    const prev = out[out.length - 1];
    // v71z: "continue" só emenda se for a MESMA pessoa falando (antes o plano de quem falou antes continuava e a boca errada mexia)
    const spk = (id: number) => data.timing.shots.find((t) => t.id === id)?.speaker ?? "narrator";
    // v72d: close de OBJETO (focus props) nunca emenda no plano anterior (antes o regador/a lâmpada sumiam: ficava a câmera da tomada de antes)
    const foco = (id: number) => byShot.get(id)?.focus ?? "actors";
    // v72g: aba 2D — só emenda se a cena seguinte mostra a MESMA coisa (antes a lâmpada/mangueira/lama das frases seguintes nunca apareciam: ficava só a 1ª cena)
    const quadro = (id: number) => { const c = byShot.get(id); return JSON.stringify([c?.actors ?? [], c?.fx ?? [], c?.props ?? []]); };
    const mesmo = data.scenes.characterStyle !== "bola" || (prev && quadro(s.id) === quadro(prev.ids[prev.ids.length - 1]));
    if (prev && mesmo && byShot.get(s.id)?.continue && spk(s.id) === spk(prev.ids[0]) && foco(s.id) === foco(prev.ids[0]) && foco(s.id) !== "props") { prev.dur += s.dur; prev.ids.push(s.id); }
    else out.push({ ...s, ids: [s.id] });
  }
  return out;
};

const Flash: React.FC<{ at: number; strength: number }> = ({ at, strength }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = frame / fps - at;
  const o = interpolate(k, [0, 0.05, 0.45], [0, 0.9 * Math.min(1, strength), 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return o > 0 ? <AbsoluteFill style={{ backgroundColor: "#fffbe8", opacity: o }} /> : null;
};

// v3.5: fala da tomada — modo de voz, quem fala e as janelas das palavras (segundos relativos ao início do enquadramento)
export type Speech = { mode: VoiceMode; speaker?: string; words: { w?: string; start: number; end: number }[]; env?: { rate: number; v: number[]; t0: number } };

// abertura da boca por sílabas: cada palavra é dividida em sílabas; a boca abre no começo de cada uma e fecha no fim
const syllables = (w = "") => Math.max(1, (w.toLowerCase().match(/[aeiouyáéíóúâêôãõà]+/g) || []).length);
export const mouthAt = (words: Speech["words"], t: number) => {
  const cur = words.find((x) => t >= x.start && t < x.end);
  if (!cur) return 0;
  const n = syllables(cur.w), d = Math.max(0.05, Math.min(cur.end - cur.start, 0.22 * n + 0.08));
  const k = (t - cur.start) / d;
  if (k >= 1) return 0; // pausa no fim da palavra (respiração, vírgula)
  const ph = (k * n) % 1;
  return ph < 0.55 ? Math.sin((ph / 0.55) * Math.PI) : 0.1;
};

// cor da legenda de cada personagem: o casaco, clareado e saturado para ler sobre o contorno escuro
export const captionColor = (coat?: string) => {
  if (!coat) return undefined;
  const c = new THREE.Color(coat); const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl);
  c.setHSL(hsl.h, Math.max(0.78, hsl.s), Math.min(0.72, Math.max(0.64, hsl.l + 0.25)));
  return "#" + c.getHexString();
};

export const SceneShotView: React.FC<{ scene: Scene; cast: Record<string, CastSpec>; dur: number; seed?: number; offset?: number; style?: CharacterStyle; speech?: Speech; places?: Record<string, PlaceSpec> }> = ({ scene: scene0, cast, dur, seed, offset = 0, style = "3d", speech, places }) => {
  const { width, height, fps } = useVideoConfig();
  // v71z: na aba 2D o close de uma tomada com fala mostra QUEM FALA (antes podia sobrar só quem escuta no quadro)
  const sp0 = speech && speech.mode !== "narration" && speech.speaker && speech.speaker !== "narrator" ? speech.speaker : undefined;
  const scene: Scene = React.useMemo(() => {
    const s = resolveAnimalCanon(scene0, cast);
    // v72f: personagem SEMPRE na tela (pedido do usuário) — o objeto aparece na mão dele ("segura"), não sozinho
    return style === "bola" && sp0 && s.camera.shot === "close" && (s.actors || []).length > 1 && (s.actors || []).some((a) => a.who === sp0)
      ? { ...s, actors: s.actors!.filter((a) => a.who === sp0) } : s;
  }, [scene0, cast, style, sp0]);
  const tNow = useCurrentFrame() / fps;
  // v71z: com o volume real da voz (voice.wav) a boca abre só quando sai som; sem ele, usa as palavras (estimativa)
  const envNow = speech?.env ? speech.env.v[Math.round((speech.env.t0 + tNow) * speech.env.rate)] ?? 0 : undefined;
  const voiced = envNow !== undefined ? envNow >= 0.12 : !!speech && speech.words.some((w) => tNow >= w.start && tNow < w.end - 0.03);
  const mouthOpen = envNow !== undefined ? (envNow >= 0.12 ? Math.min(1, 0.2 + envNow) : 0) : speech ? mouthAt(speech.words, tNow) : undefined;
  const mode: VoiceMode = speech?.mode ?? "narration";
  const speaker = mode !== "narration" && speech?.speaker && speech.speaker !== "narrator" ? speech.speaker : undefined;
  const speakerIdx = speaker ? (scene.actors || []).findIndex((x) => x.who === speaker) : -1;
  const set = places?.[scene.set] ? placeSet(places[scene.set]) : SETS[scene.set as keyof typeof SETS] ?? SETS.plain;
  const time = scene.time ?? (set.interior ? "interior" : "day");
  const fundo = style === "bola" ? places?.[scene.set]?.fundo : undefined; // v72f: imagem desenhada do lugar
  const look0 = fundo ? { ...lookFor(time, set.interior), skyPhoto: undefined, sky: undefined, fog: undefined } : lookFor(time, set.interior);
  // v71z: aba 2D — mais sombra no cenário (menos luz de preenchimento, sol mais forte) e foco nítido (pouco desfoque)
  const look = style === "bola" ? { ...look0, aperture: (look0.aperture ?? 0.35) * 0.25, envIntensity: 0.22, ambient: (look0.ambient ?? 0.15) * 0.5,
    hemi: look0.hemi ? { ...look0.hemi, intensity: look0.hemi.intensity * 0.6 } : undefined, sun: look0.sun ? { ...look0.sun, intensity: look0.sun.intensity * 1.3 } : undefined } : look0;
  // v72i: lama até o joelho só aparece com a câmera acima dela — câmera baixa vira frontal nessas cenas
  const sceneL = style === "bola" && (scene.fx || []).some((f) => f.type === "lama") && ["low", "ground"].includes(String(scene.camera.angle)) ? { ...scene, camera: { ...scene.camera, angle: "front" as const } } : scene;
  // v72y: aba 2D — câmera sempre em movimento: "parada" vira aproximação lenta
  const sceneF = style === "bola" && (!sceneL.camera.move || sceneL.camera.move === "static") ? { ...sceneL, camera: { ...sceneL.camera, move: "push_in" as const, speed: Math.min(sceneL.camera.speed ?? 0.6, 0.6) } } : sceneL;
  const sceneM = style === "bola" ? { ...sceneF, camera: { ...sceneF.camera, speed: Math.min(sceneF.camera.speed ?? 1, 0.5) } } : sceneF; // v73e: giro/deslize curto (senão o boneco sai do quadro)
  const F = frameScene(sceneM, set, width / height, seed ?? scene.shot, style === "human" ? 1.45 : 1, style === "bola" ? { tight: 0.8, rearX: 1.7, zoom: 0.78, escala: (scene.actors || []).length === 1 && cast[scene.actors![0].who] ? bolaScale(bolaSpecOf(cast[scene.actors![0].who])) : 1 } : {}); // v71y: bonecos 2D de cabeça grande não ficam um atrás do outro
  // efeitos com horário: relativos ao início deste enquadramento (beat)
  // v73f: batida da voz (subida do volume nos últimos 0,2 s) — o boneco marca as palavras fortes com mão e cabeça
  let beat = 0;
  if (style === "bola" && speech?.env) {
    const e = speech.env, v = (x: number) => e.v[Math.round((e.t0 + x) * e.rate)] ?? 0;
    for (let d = 0; d <= 0.18; d += 0.02) beat = Math.max(beat, (v(tNow - d) - v(tNow - d - 0.12)) * (1 - d / 0.2));
    beat = Math.min(1, Math.max(0, beat * 1.8));
  }
  const fx = (scene.fx || []).map((f) => (f.at === undefined ? f : { ...f, at: f.at - offset }));
  const shake = fx.filter((f) => f.type === "shake" || f.type === "explosion").map((f) => ({ at: f.at ?? 0.3, amount: f.strength ?? 1 }));
  const outdoor = !set.interior && time !== "interior";
  const cam = style === "bola" ? { ...F.cam, shake, ease: "vivo" as const, sway: Math.max(F.cam.sway ?? 1, 1.5) } : { ...F.cam, shake };
  const walkEnd = Math.min(2.2, (dur / fps) * 0.6);
  const is3d = style !== "2d";
  const human = style === "human";
  const bola = style === "bola";
  const headOf = (h = 1, who?: string) => bola ? 1.2 * h * ((cast[who ?? ""] as { troca?: { height?: number } } | undefined)?.troca?.height ?? 1) : (human && who && (cast[who] as { canon?: HumanSpec } | undefined)?.canon ? humanHeadHeight((cast[who] as { canon: HumanSpec }).canon) : is3d ? toon3dHeadHeight(h) : headHeight(h));
  // foco dinâmico na cabeça do primeiro personagem da frente (ou no ponto de mira)
  const lead = (scene.actors || []).findIndex((a) => a.depth !== "back");
  const leadSpec = lead >= 0 ? cast[scene.actors![lead].who] : undefined;
  const focusPoint: [number, number, number] | undefined = (scene.focus ?? "actors") === "actors" && lead >= 0 && leadSpec
    ? [F.actors[lead].pos[0], F.actors[lead].pos[1] + headOf(leadSpec.height ?? 1, scene.actors![lead].who) * ((scene.actors![lead].action === "sit" || scene.actors![lead].sit) ? 0.5 : (scene.actors![lead].action === "crouch" ? 0.6 : 0.85)), F.actors[lead].pos[2]]
    : scene.focus === "animals" || (!(scene.actors || []).length && F.animals[0]?.[0]) ? (F.animals[0]?.[0] ? [F.animals[0][0].pos[0], F.animals[0][0].pos[1] + animalHeight(scene.animals![0].type, scene.animals![0].scale) * 0.6, F.animals[0][0].pos[2]] : undefined) : undefined;
  // v74: "soco" de câmera quando a cara muda para uma emoção forte (ou clarão/explosão) e no 1º instante do vídeo (gancho)
  const forte = (c: { eyes?: string; mouth?: string; emotion?: string }) => ["wide", "angry", "happy"].includes(c.eyes ?? "") || ["o", "grin", "teeth"].includes(c.mouth ?? "") || !!c.emotion;
  const socos = style !== "bola" ? [] : [...(scene.actors || []).flatMap((a) => (a.then ?? []).filter(forte).map((c) => c.at - offset)), ...fx.filter((f) => f.type === "flash" || f.type === "explosion").map((f) => f.at ?? 0.3)];
  const soco = socos.reduce((m, at) => { const d = tNow - at; return d < 0 || d > 0.55 ? m : Math.max(m, d < 0.1 ? d / 0.1 : 1 - (d - 0.1) / 0.45); }, 0);
  const gancho = style === "bola" && scene.shot === 1 && offset === 0 && tNow < 0.55 ? 1 - tNow / 0.55 : 0;
  const zoomForte = 1 + 0.08 * soco + 0.12 * gancho * gancho;
  return (
    <AbsoluteFill style={zoomForte > 1.001 ? { transform: `scale(${zoomForte.toFixed(4)})`, transformOrigin: "50% 46%" } : undefined}>
      <Stage look={{ ...look, env: look.env ?? (time === "night" ? "hdri/night.hdr" : set.interior ? "hdri/interior.hdr" : time === "sunset" || time === "golden" ? "hdri/sunset.hdr" : "hdri/day.hdr"), envIntensity: look.envIntensity ?? (time === "night" ? 0.25 : 0.4), exposure: (look.exposure ?? 1) * 1.1, aperture: (look.aperture ?? 0.35) * (scene.camera.shot === "close" ? 1.25 : scene.camera.shot === "establishing" ? 0.3 : 1) }} cam={cam} dur={dur} focus={F.focus} focusPoint={focusPoint}>
        {fundo ? <Backdrop url={fundo} zoom={scene.camera.shot === "close" ? 2.1 : scene.camera.shot === "medium" ? 1.5 : 1.14} shift={scene.camera.angle === "left" ? -0.85 : scene.camera.angle === "right" ? 0.85 : [0, 0.6, -0.6][(seed ?? scene.shot) % 3]} sobe={scene.camera.shot === "medium" ? -0.5 : scene.camera.shot === "close" ? 0.25 : 0} cam={cam} chao={F.actors.length ? Math.min(...F.actors.map((p) => p.pos[1])) : 0} /> : <set.Component time={time} />}
        {fundo ? null : outdoor && time !== "night" && !look.skyPhoto ? <Clouds seed={scene.shot % 3 + 1} tint={time === "sunset" ? "#ffe0d0" : time === "golden" ? "#fff2e0" : "#ffffff"} /> : null}
        {!fundo && outdoor && look.sun && time !== "night" ? <SunDisc dir={look.sun.pos} color={time === "sunset" || time === "golden" ? "#ffd9a0" : "#fff6e0"} size={time === "sunset" ? 20 : 14} /> : null}
        {/* v6: lua cheia sempre no fundo do quadro nas cenas de noite (marca das referências) */}
        {!fundo && outdoor && time === "night" ? <SunDisc dir={[F.cam.lookFrom[0] - F.cam.from[0] + F.right[0] * 0.35 * ((scene.shot % 2) ? 1 : -1), 0.16 * Math.hypot(F.cam.lookFrom[0] - F.cam.from[0], F.cam.lookFrom[2] - F.cam.from[2]), F.cam.lookFrom[2] - F.cam.from[2] + F.right[2] * 0.35 * ((scene.shot % 2) ? 1 : -1)]} color="#fffbea" size={9} /> : null}
        {bola && F.actors.length ? fx.filter((f) => f.type === "lama").map((f, k) => { const c = F.actors.reduce((m, p) => [m[0] + p.pos[0] / F.actors.length, Math.min(m[1], p.pos[1]), m[2] + p.pos[2] / F.actors.length] as [number, number, number], [0, Infinity, 0] as [number, number, number]); return <Lama3D key={"lama" + k} at={f.at} strength={f.strength} center={c} />; }) : null}
        {(scene.actors || []).map((a0, i) => {
          // v6: "then" — a expressão muda no meio da tomada (como nas referências, a cada frase)
          const tShot = tNow + offset;
          const a = a0.then?.length ? a0.then.filter((c) => c.at <= tShot).reduce((acc, c) => ({ ...acc, ...c }), a0) : a0;
          const spec = cast[a.who] as ToonSpec | undefined;
          if (!spec) return null;
          // v73f: troca de gesto contínua — de onde o braço veio e há quanto tempo mudou
          const feitas = (a0.then ?? []).filter((c) => c.at <= tShot);
          const antes = feitas.length ? feitas.slice(0, -1).reduce((acc, c) => ({ ...acc, ...c }), a0) : { ...a0, armL: "down" as const, armR: "down" as const };
          const troca = Math.min(1, Math.max(0, (tShot - (feitas.length ? feitas[feitas.length - 1].at : 0)) / 0.38));
          const gesto = (): Partial<BolaPose> => { const q = bolaPose(antes, 0); return { antesL: q.armL ?? "down", antesR: q.armR ?? "down", troca, beat }; };
          const p = F.actors[i];
          // v74: ninguém parado — quem mudou antecipa; os outros reagem em cadeia (0,12 s depois) e olham para quem mudou
          const mudou = feitas.length ? tShot - feitas[feitas.length - 1].at : undefined;
          let reage: number | undefined, olha: number | undefined;
          if (bola) (scene.actors || []).forEach((o, j) => {
            if (j === i || (mudou !== undefined && mudou < 0.6)) return;
            for (const c of o.then ?? []) { const d = tShot - c.at - 0.12 - 0.08 * i; if (d >= 0 && d < 1.2 && (reage === undefined || d < reage)) { reage = d; const q = F.actors[j].pos; olha = (q[0] - p.pos[0]) * F.right[0] + (q[2] - p.pos[2]) * F.right[2] >= 0 ? 1 : -1; } }
          });
          // v74: pose segurada há mais de 1,6 s ganha um balanço de tempos em tempos
          if (bola && reage === undefined && (mudou ?? tShot) > 1.6) reage = (tShot + i * 0.7) % 1.9;
          const walking = offset === 0 && (a.action === "walk_left" || a.action === "walk_right");
          const head: [number, number, number] = [p.pos[0], p.pos[1] + headOf(spec.height ?? 1, a.who), p.pos[2]];
          // boca: no modo narração mexe quem tem action "talk" enquanto há voz; nos modos com personagens só quem fala
          // a tomada mexe a boca, sincronizado com as palavras; os outros ficam ouvindo
          // v71z: na aba 2D com narrador ninguém mexe a boca (a voz é do narrador, não do personagem)
          const talkNow = !speech ? a.action === "talk" && !bola : mode === "narration" ? a.action === "talk" && voiced && !bola : a.who === speaker && voiced;
          const pose = { eyes: a.eyes ?? (a.emotion === "fume" || a.emotion === "vein" ? "angry" as const : a.emotion === "tears" ? "sad" as const : undefined), mouth: a.mouth ?? (mode !== "narration" && a.who === speaker && !voiced ? "flat" as const : undefined), armL: a.armL, armR: a.armR, prop: a.prop, propHand: a.propHand, look: a.look, talk: talkNow, mouthOpen: talkNow ? mouthOpen : undefined, sit: a.sit, shiver: a.shiver, faceTint: a.emotion === "fume" ? "#5530a8" : undefined };
          // parceiros de cena: quem não tem "turn" vira o corpo para o vizinho mais próximo (conversa em 3/4)
          const others = (scene.actors || []).map((b, j) => ({ b, j })).filter(({ b, j }) => j !== i && (b.depth ?? "front") === (a.depth ?? "front") && cast[b.who]);
          const near = others.length ? others.reduce((m, o) => (Math.hypot(F.actors[o.j].pos[0] - p.pos[0], F.actors[o.j].pos[2] - p.pos[2]) < Math.hypot(F.actors[m.j].pos[0] - p.pos[0], F.actors[m.j].pos[2] - p.pos[2]) ? o : m)) : null;
          // quem escuta olha para quem está falando
          const facePoint = a.turn !== undefined ? null : speakerIdx >= 0 && speakerIdx !== i ? F.actors[speakerIdx].pos : near ? F.actors[near.j].pos : null;
          const autoTurn = a.turn ?? (near ? 0 : (((seed ?? scene.shot) + i) % 3 - 1) * 0.35);
          const action3d = a.action === "sit" || a.sit ? "sit" : a.action === "crouch" ? "crouch" : talkNow ? "talk" : "stand";
          return (
            <React.Fragment key={i}>
              {bola ? (
                <Bola2D spec={bolaSpecOf(spec)} pose={{ ...bolaPose(a, talkNow ? (mouthOpen ?? 0.6) : 0), ...gesto(), mudou, reage, ...(a.look === undefined && olha !== undefined ? { look: olha } : {}) }} pos={p.pos} flip={a.flip} seed={i * 3 + 1} light={0.2}
                  path={walking ? { from: F.walkFrom(i), to: p.pos, start: 0, end: walkEnd } : undefined} />
              ) : human && (spec as unknown as { canon?: HumanSpec }).canon ? (
                <HumanActor spec={(spec as unknown as { canon: HumanSpec }).canon} a={a} pos={p.pos} yaw={p.yaw} turn={autoTurn} facePoint={facePoint} talk={talkNow ? (mouthOpen ?? 0.6) : 0}
                  t={offset} seed={i} path={walking ? { from: F.walkFrom(i), to: p.pos, start: 0, end: walkEnd } : undefined} />
              ) : is3d ? (
                <Toon3D spec={spec} pos={p.pos} seed={i * 3 + 1} lean={a.lean ?? 0} turn={autoTurn} facePoint={facePoint} action={action3d}
                  path={walking ? { from: F.walkFrom(i), to: p.pos, start: 0, end: walkEnd } : undefined} pose={pose} />
              ) : <Toon spec={spec} pos={p.pos} h={CHAR_H} seed={i * 3 + 1} flip={a.flip} lean={a.lean ?? 0}
                path={walking ? { from: F.walkFrom(i), to: p.pos, start: 0, end: walkEnd } : undefined}
                pose={{ eyes: a.eyes ?? (a.emotion === "fume" || a.emotion === "vein" ? "angry" : a.emotion === "tears" ? "sad" : undefined), mouth: a.mouth, armL: a.armL, armR: a.armR, prop: a.prop, propHand: a.propHand, look: a.look, talk: talkNow, sit: a.sit, shiver: a.shiver, faceTint: a.emotion === "fume" ? "#5530a8" : undefined }} />}
              {a.emotion === "fume" && !walking ? <Fume head={head} right={F.right} /> : null}
              {a.emotion === "sweat" && !walking && !bola ? <Sweat head={head} right={F.right} /> : null}
              {a.emotion === "sparkle" && !walking ? <Sparkle head={head} /> : null}
              {a.emotion === "vein" && !walking && !bola ? <Vein head={head} right={F.right} /> : null}
              {a.emotion === "tears" && !walking ? <Tears head={head} right={F.right} /> : null}
            </React.Fragment>
          );
        })}
        {(scene.animals || []).flatMap((an, ai) => (F.animals[ai] || []).map((pl, c) => {
          const li = an.look ? (scene.actors || []).findIndex((x) => x.who === an.look) : -1;
          if (an.type === "grincat") return <GrinCatActor key={`an${ai}_${c}`} pos={pl.pos} yaw={pl.yaw} scale={an.scale ?? 1} offset={offset} seed={ai} />;
          return <Animal3D key={`an${ai}_${c}`} a={an} pos={pl.pos} yaw={pl.yaw} path={pl.path} seed={ai * 5 + c * 3 + 1} offset={offset} lookAt={li >= 0 ? F.actors[li].pos : null} />;
        }))}
        {(scene.props || []).map((p, i) => <PropView key={i} prop={p} pos={F.props[i].pos} yaw={F.props[i].yaw} />)}
        {fx.map((f, i) => {
          const at = F.fx[i].pos;
          switch (f.type) {
            case "explosion": return <Explosion key={i} pos={at} at={f.at ?? 0.3} strength={f.strength ?? 1} />;
            case "smoke": return <Smoke key={i} pos={at} size={0.6 * (f.strength ?? 1)} />;
            case "dust": return <Dust key={i} center={[F.aim[0], 0, F.aim[2]]} strength={f.strength ?? 1} />;
            case "sparks": return <Sparks key={i} pos={at} strength={f.strength ?? 1} />;
            case "confetti": return <Confetti key={i} center={[F.aim[0], 0, F.aim[2]]} />;
            case "snow": return <SnowFx key={i} center={[F.aim[0], 0, F.aim[2]]} />;
            default: return null;
          }
        })}
      </Stage>
      <Efeitos2D fx={fx} />
      {fx.filter((f) => f.type === "flash" || f.type === "explosion").map((f, i) => <Flash key={i} at={f.at ?? 0.3} strength={f.type === "flash" ? (f.strength ?? 1) : 0.55 * (f.strength ?? 1)} />)}
    </AbsoluteFill>
  );
};

export const SceneEpisode: React.FC<{ data: SceneData; captions?: boolean; music?: boolean }> = ({ data, captions = true }) => {
  const { fps } = useVideoConfig();
  const byShot = new Map(data.scenes.scenes.map((s) => [s.shot, s]));
  const mode: VoiceMode = data.scenes.voiceMode ?? data.timing.voiceMode ?? "narration";
  const colorOf = (who?: string) => (mode !== "narration" && who && who !== "narrator" ? captionColor(data.scenes.cast[who]?.coat) : undefined);
  const words = data.timing.shots.flatMap((s) => s.words.map((w) => ({ ...w, color: colorOf(s.speaker) })));
  const speechFor = (ids: number[], beatStart: number): Speech => {
    const ts = data.timing.shots.filter((x) => ids.includes(x.id));
    return { mode, speaker: ts[0]?.speaker, words: ts.flatMap((t) => t.words ?? []).map((w) => ({ w: w.w, start: w.start - beatStart, end: w.end - beatStart })), env: data.mouth ? { ...data.mouth, t0: beatStart } : undefined };
  };
  const spans = mergedSpans(data, fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {spans.flatMap((s, si) => {
        const scene = byShot.get(s.id);
        if (!scene) return [];
        const beats = sceneBeats(scene, s, data.timing, fps);
        return beats.map((b) => {
          const start = s.from + b.from, prevScene = si > 0 ? byShot.get(spans[si - 1].id) : undefined;
          // entrada: troca de lugar ou começo do vídeo (< 8 s) = dissolve; mesmo lugar = chicote
          const inT: TransIn = si === 0 && b.beat === 0 ? "none" : b.beat > 0 ? "whip" : data.scenes.characterStyle !== "bola" /* v74: aba 2D sem fusão (dois bonecos sobrepostos) */ && (start < 8 * fps || prevScene?.set !== scene.set) ? "dissolve" : "whip";
          const nextScene = spans[si + 1] ? byShot.get(spans[si + 1].id) : undefined;
          const nextStart = spans[si + 1]?.from ?? 0;
          const nextDissolve = b.beat === beats.length - 1 && !!nextScene && data.scenes.characterStyle !== "bola" && (nextStart < 8 * fps || nextScene.set !== scene.set);
          const outWhip = b.beat < beats.length - 1 || (!!nextScene && !nextDissolve);
          // no dissolve a tomada anterior continua por baixo enquanto a nova aparece
          const extra = nextDissolve ? DISSOLVE : 0;
          return (
          <Sequence key={s.id + "_" + b.beat} from={start} durationInFrames={b.dur + extra} name={`cena ${s.ids.join("+")}${beats.length > 1 ? "." + (b.beat + 1) : ""}`}>
            <Whip dur={b.dur} inT={inT} outT={outWhip} dirSign={(s.id + b.beat) % 2 ? 1 : -1} sharp={data.scenes.characterStyle === "bola"}>
              <SceneShotView scene={coverageBeat(scene, b.beat)} cast={data.scenes.cast} style={data.scenes.characterStyle ?? "3d"} dur={b.dur} seed={s.id * 7 + b.beat * 3} offset={b.from / fps} speech={speechFor(s.ids, (s.from + b.from) / fps)} places={data.scenes.places} />
            </Whip>
          </Sequence>
          );
        });
      })}
      {captions ? (data.scenes.characterStyle === "bola" ? <Captions words={words} y={0.9} size={58} /> : <Captions words={words} />) : null}
      {data.audio ? <Audio src={staticFile(data.audio)} /> : null}
    </AbsoluteFill>
  );
};

export const SceneShotStill: React.FC<{ data: SceneData; id: number }> = ({ data, id }) => {
  const { fps } = useVideoConfig();
  const span = sceneSpans(data, fps).find((x) => x.id === id);
  const scene = data.scenes.scenes.find((s) => s.shot === id);
  if (!span || !scene) return <AbsoluteFill style={{ backgroundColor: "#400", color: "#fff", fontSize: 60, padding: 80 }}>Cena {id} não encontrada.</AbsoluteFill>;
  const beat0 = sceneBeats(scene, span, data.timing, fps)[0];
  const ts = data.timing.shots.find((x) => x.id === id);
  const speech: Speech = { mode: data.scenes.voiceMode ?? "narration", speaker: ts?.speaker, words: (ts?.words ?? []).map((w) => ({ w: w.w, start: w.start - span.from / fps, end: w.end - span.from / fps })) };
  return <SceneShotView scene={scene} cast={data.scenes.cast} style={data.scenes.characterStyle ?? "3d"} dur={beat0.dur} seed={id * 7} speech={speech} places={data.scenes.places} />;
};

// v5: personagem da ficha canônica dentro do motor de cenas — mapeia olhos/boca/emoção/braços para expressões e gestos
const EYE_EXPR: Record<string, HumanExpr> = { wide: "surprise", angry: "angry", sad: "sad", happy: "smile", closed: "calm", half: "calm", smug: "smile" };
const ARM_GESTURE: Record<string, HumanPose> = { wave: "wave", point: "point", hips: "hip", cross: "cross", up: "hair", shrug: "think", hold: "think", drink: "think", warm: "cross" };
export const exprFor = (a: SceneActor): HumanExpr => {
  if (a.expr) return a.expr;
  if (a.emotion === "fume") return "angry";
  if (a.emotion === "sweat") return "worried";
  if (a.emotion === "sparkle") return "smile";
  const e = a.eyes ? EYE_EXPR[a.eyes] : undefined;
  if ((a.mouth === "open" || a.mouth === "o") && (a.eyes === "wide" || !a.eyes)) return a.mouth === "open" ? "shock" : "surprise";
  if (e) return e;
  if (a.mouth === "frown" || a.mouth === "wavy") return "worried";
  if (a.mouth === "smile" || a.mouth === "grin" || a.mouth === "teeth") return "smile";
  return "neutral";
};
export const gestureFor = (a: SceneActor): HumanPose => a.gesture ?? ARM_GESTURE[a.armR ?? ""] ?? ARM_GESTURE[a.armL ?? ""] ?? "down";

const HumanActor: React.FC<{ spec: HumanSpec; a: SceneActor; pos: [number, number, number]; yaw: number; turn: number; facePoint: [number, number, number] | null; talk: number; t: number; seed: number;
  path?: { from: [number, number, number]; to: [number, number, number]; start: number; end: number } }> = ({ spec, a, pos, yaw, turn, facePoint, talk, t, seed, path }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  let p: [number, number, number] = pos; let y = yaw + turn * 0.8; let walk = 0;
  if (path) {
    const k = Math.min(1, Math.max(0, (now - path.start) / Math.max(0.1, path.end - path.start)));
    const e = k * k * (3 - 2 * k);
    p = [path.from[0] + (path.to[0] - path.from[0]) * e, 0, path.from[2] + (path.to[2] - path.from[2]) * e];
    if (k < 1) { walk = 1.8; y = Math.atan2(path.to[0] - path.from[0], path.to[2] - path.from[2]); }
  }
  // vira para o parceiro em 3/4 (no máximo ~55° fora da câmera, para o rosto continuar visível)
  if (!walk && facePoint) { const want = Math.atan2(facePoint[0] - p[0], facePoint[2] - p[2]); const dlt = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)); y = yaw + Math.max(-0.95, Math.min(0.95, dlt * 0.6)); }
  const posture = a.action === "sit" || a.sit ? "sit" : a.action === "crouch" ? "crouch" : "stand";
  const look: [number, number] | undefined = a.look !== undefined ? [a.look, 0] : undefined;
  return <Human3D spec={spec} pos={p} yaw={y} t={now + t + seed * 1.7} expr={exprFor(a)} pose={gestureFor(a)} talk={talk} walk={walk} posture={posture} lean={a.lean ?? 0} shiver={a.shiver} look={look} />;
};

// v5: animais do elenco ("who") herdam tipo/cor/tamanho da ficha canônica; o gato sorridente tem modelo próprio
type AnimalCanonSpec = { kind: "animal"; type: string; color?: string; scale?: number };
export const resolveAnimalCanon = (scene: Scene, cast: Record<string, CastSpec>): Scene => {
  if (!scene.animals?.some((an) => an.who)) return scene;
  return { ...scene, animals: scene.animals.map((an) => {
    const c = an.who ? (cast[an.who] as unknown as { canon?: AnimalCanonSpec } | undefined)?.canon : undefined;
    if (!c || c.kind !== "animal") return an;
    return { ...an, type: c.type, color: an.color ?? c.color, scale: an.scale ?? c.scale };
  }) };
};
const GrinCatActor: React.FC<{ pos: [number, number, number]; yaw: number; scale: number; offset: number; seed: number }> = ({ pos, yaw, scale, offset, seed }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps + offset;
  return <GrinCat pos={pos} yaw={yaw} scale={scale * 0.9} t={t + seed} grin={0.35 + 0.25 * Math.sin(t * 0.7) ** 2} glow={0} />;
};
