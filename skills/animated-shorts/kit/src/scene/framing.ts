// Enquadramento automático (v3.1, calibrado pelo vídeo de referência):
//  - lente grande angular perto do assunto (perspectiva forte, trilhos convergindo, primeiro plano grande)
//  - câmera baixa por padrão, horizonte levemente inclinado, personagem nos terços
//  - movimentos ~3x mais rápidos que a v3.0
// Garante que o assunto SEMPRE caiba no quadro, em 9:16 ou 16:9.
import type { CamKeys, V3 } from "../engine/Stage";
import { toonHeadFromGround } from "../engine/draw";
import type { SetDef } from "./sets";
import type { AngleId, MoveId, Place, Scene, ShotSize } from "./types";
import { animalHeight, animalLength, animalDef, effectiveAction, isMoving } from "./animals";

export const CHAR_H = 1.75; // altura do cartão do personagem (Toon h)
// centro da cabeça acima dos pés (mesma geometria de engine/draw.ts: H=940px*altura, chão em 1000 de 1024px)
export const headHeight = (height = 1) => (toonHeadFromGround(height) / 1024) * CHAR_H;
export const HEAD_Y = headHeight(1);
const SPACING = 1.2; // distância lateral entre personagens lado a lado
const BODY_W = 0.95; // largura aproximada de um personagem

// V = altura de quadro coberta na distância do assunto; aim = altura do ponto de mira; el = elevação base
const SIZE: Record<ShotSize, { V: number; aim: number; el: number; lens: number }> = {
  close: { V: 1.3, aim: 1.3, el: -0.06, lens: 66 }, // v7c: lente mais larga e mais baixa (referência) // v6.6b: um pouco mais aberto — a cabeça inteira cabe no quadro
  medium: { V: 1.9, aim: 1.05, el: -0.1, lens: 76 },
  full: { V: 2.6, aim: 0.95, el: -0.12, lens: 82 },
  wide: { V: 6.0, aim: 1.4, el: 0.02, lens: 84 },
  establishing: { V: 18, aim: 3.0, el: 0.2, lens: 66 },
};
// v5: estilo "human" (proporções reais, cabeça ~1,6 m): quadros de cinema e lentes mais fechadas (sem distorcer o rosto)
const HUMAN_SIZE: Record<ShotSize, { V: number; aim: number; el: number; lens: number }> = {
  close: { V: 0.66, aim: 1.56, el: 0.0, lens: 28 },
  medium: { V: 1.3, aim: 1.3, el: -0.02, lens: 34 },
  full: { V: 2.25, aim: 0.98, el: -0.04, lens: 42 },
  wide: { V: 5.2, aim: 1.9, el: 0.1, lens: 58 },
  establishing: { V: 18, aim: 3.0, el: 0.2, lens: 66 },
};
const ANGLE_AZ: Record<AngleId, number> = { front: 0, left: 0.6, right: -0.6, low: 0.2, high: -0.15, ground: 0.12, dutch_left: 0.35, dutch_right: -0.35 };
const ANGLE_EL: Record<AngleId, number> = { front: -0.04, left: -0.04, right: -0.04, low: -0.22, high: 0.5, ground: -0.32, dutch_left: -0.08, dutch_right: -0.08 };
const ANGLE_ROLL: Record<AngleId, number> = { front: 0, left: 0, right: 0, low: 0, high: 0, ground: 0, dutch_left: 0.17, dutch_right: -0.17 };

// Variedade automática quando o agente não escolhe ângulo (estilo da referência: muito plano baixo)
const AUTO_ANGLES: Record<ShotSize, AngleId[]> = {
  close: ["low", "dutch_left", "front", "dutch_right"],
  medium: ["low", "right", "dutch_left", "left", "ground"],
  full: ["ground", "low", "left", "dutch_right", "right"],
  wide: ["ground", "high", "low", "left"],
  establishing: ["high", "front", "ground"],
};
export const autoAngle = (shot: ShotSize, seed: number): AngleId => AUTO_ANGLES[shot][seed % AUTO_ANGLES[shot].length];

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const round = (a: V3): V3 => [+a[0].toFixed(3), +a[1].toFixed(3), +a[2].toFixed(3)];

export type Placed = { pos: V3; yaw: number };
export type Framing = {
  cam: CamKeys; focus: number; az: number; right: V3; angle: AngleId;
  actors: Placed[]; props: Placed[]; fx: Placed[];
  animals: { pos: V3; yaw: number; path?: { from: V3; to: V3; start: number; end: number } }[][]; // v4.1: [entrada][cópia]
  aim: V3; walkFrom: (i: number) => V3;
};

export function frameScene(scene: Scene, set: SetDef, aspect: number, seed = scene.shot, charScale = 1, gap: { tight?: number; rearX?: number; zoom?: number; escala?: number } = {}): Framing {
  // v5: charScale > 1 para personagens mais altos (estilo human ≈ 1.45× a altura da cabeça do boneco 3D)
  const mark = set.marks[scene.at || "main"] || set.marks.main;
  const A = mark.pos;
  const cam = scene.camera;
  const auto0 = autoAngle(cam.shot, seed);
  // v5: rosto humano em close/médio não fica bom de baixo (pescoço e queixo enormes) — o automático escolhe frente/3/4
  const angle: AngleId = cam.angle || (charScale > 1 && (cam.shot === "close" || cam.shot === "medium") && !["front", "left", "right"].includes(auto0) ? (seed % 2 ? "left" : "right") : auto0);
  // v6.6: movimento mais calmo (o usuário achou o zoom rápido e exagerado em tomadas de ~1 s); era 2.2
  const sp = (cam.speed ?? 1) * 1.25; // v7b: planos agora têm 3–5 s (referência mede o dobro de movimento); era 0.9
  const az = mark.yaw + (ANGLE_AZ[angle] ?? 0);
  const dir: V3 = [Math.sin(az), 0, Math.cos(az)]; // do assunto para a câmera
  const right: V3 = [Math.cos(az), 0, -Math.sin(az)]; // direita da tela
  const back: V3 = mul(dir, -1);

  // --- personagens: ordem da lista = esquerda -> direita na tela
  const actors = scene.actors || [];
  const front = actors.map((a, i) => ({ a, i })).filter((x) => x.a.depth !== "back");
  const rear = actors.map((a, i) => ({ a, i })).filter((x) => x.a.depth === "back");
  const placedActors: Placed[] = new Array(actors.length);
  // v3.9: no vertical (9:16), duplas/trios em planos de personagem ficam juntos e escalonados em profundidade
  // (um um pouco atrás do outro, como no modelo) para o personagem ocupar 70–90% da altura do quadro
  const tight = aspect < 1 && front.length >= 2 && ["close", "medium", "full"].includes(cam.shot);
  const sp_ = tight ? SPACING * (gap.tight ?? 0.55) : SPACING;
  front.forEach(({ i }, k) => { const depth = tight && k % 2 === 1 ? 0.9 : 0; placedActors[i] = { pos: round(add(add(A, mul(right, (k - (front.length - 1) / 2) * sp_)), mul(back, depth))), yaw: az }; });
  rear.forEach(({ i }, k) => { placedActors[i] = { pos: round(add(add(A, mul(back, 2.8)), mul(right, (k - (rear.length - 1) / 2) * SPACING + (gap.rearX ?? 0.6)))), yaw: az }; });

  // --- assunto
  const animalsIn = (scene.animals || []).filter((x) => animalDef(x.type));
  const focusMode = scene.focus || (actors.length ? "actors" : animalsIn.length ? "animals" : "set");
  const n = Math.max(1, front.length || rear.length);
  // v4.1: cena só com animal — o primeiro animal é o assunto (tamanho de quadro proporcional à altura dele)
  const lead = focusMode === "animals" ? animalsIn[0] : undefined;
  const leadH = lead ? animalHeight(lead.type, lead.scale) : 1;
  const hs = lead ? Math.min(1.3, Math.max(0.16, leadH / 1.35)) : 1;
  // animais parados ao lado dos personagens entram na largura do assunto (não ficam fora do quadro)
  const sideAnimals = focusMode === "actors" && cam.shot !== "close"
    ? animalsIn.filter((an) => [undefined, "with", "left", "right", "front"].includes(an.place) && !(an.path && an.path !== "in_place")) : [];
  const extraW = Math.min(2.4, sideAnimals.reduce((t, an) => t + animalLength(an.type, an.scale) * 0.7 + 0.2, 0));
  const bodyW = charScale > 1 ? 0.55 : BODY_W; // v5: pessoa real tem ombros ~0,45 m
  const L = focusMode === "actors" && actors.length ? (n - 1) * sp_ + bodyW + extraW : focusMode === "props" ? (cam.shot === "close" ? (typeof (scene.props || [])[0]?.size === "number" ? Math.min(0.9, (scene.props || [])[0].size! * 1.1) : 0.9) : cam.shot === "medium" ? 1.8 : 3.2)
    : lead ? animalLength(lead.type, lead.scale) * (lead.count && lead.count > 1 ? 1.8 : 1) : 2;
  const size0 = charScale > 1 && focusMode === "actors" ? HUMAN_SIZE[cam.shot] : SIZE[cam.shot];
  const size = lead ? { ...size0, V: size0.V * (cam.shot === "establishing" ? 1 : hs), aim: size0.aim * (cam.shot === "establishing" ? 1 : hs) } : size0;
  let V = size.V;
  // v6c: close de OBJETO (a bomba, o pavio) — o objeto enche o quadro, como nas referências
  if (focusMode === "props" && (cam.shot === "close" || cam.shot === "medium")) V = cam.shot === "close" ? 1.5 : 2.4;
  else if (focusMode !== "actors" && focusMode !== "animals" && (cam.shot === "close" || cam.shot === "medium")) V = Math.max(V, 2.6);
  // v72d: objeto com "size" (regador, câmera de foto) enche o quadro no close
  const pSize = focusMode === "props" && cam.shot === "close" ? (scene.props || [])[0]?.size : undefined;
  if (typeof pSize === "number") V = Math.min(1.5, Math.max(0.45, pSize * 2.6));
  // v3.3: em interiores o plano aberto não deixa o personagem minúsculo (mínimo ~1/3 da altura do quadro)
  if (set.interior && focusMode === "actors") V = Math.min(V, cam.shot === "establishing" ? 5.5 : cam.shot === "wide" ? 3.6 : V);
  if (gap.zoom && focusMode === "actors" && cam.shot !== "establishing" && front.length <= 1) V *= gap.zoom; // v71z: bonecos 2D maiores na tela
  else if (gap.zoom && focusMode === "actors" && cam.shot !== "establishing" && front.length === 2) V *= 0.8; // v74: dupla 2D também maior (a largura continua protegida)
  const subjectCenter = front.length || !rear.length ? A : add(A, mul(back, 2.8));
  // v73e: aba 2D com 1 personagem — close (cintura para cima), médio (corpo) e aberto (pequeno no lugar) BEM diferentes,
  // e o personagem muda de lado de uma tomada para a outra (antes todo plano mostrava o corpo inteiro no meio)
  const solo = !!gap.zoom && focusMode === "actors" && front.length === 1 && !rear.length && ["close", "medium", "full"].includes(cam.shot);
  const h2d = gap.escala ?? 1;
  type G2 = { armL?: string; armR?: string; segura?: string; then?: G2[] };
  const a0 = front[0]?.a as G2 | undefined; // v73f: conta também os gestos que vêm depois ("then")
  const aberto = !!a0 && [a0, ...(a0.then ?? [])].some((g) => !!g.segura || [g.armL, g.armR].some((x) => x === "up" || x === "wave" || x === "point" || x === "cheer" || x === "head" || x === "shrug"));
  const soloW = solo ? h2d * (cam.shot === "close" ? (aberto ? 1.06 : 0.86) : cam.shot === "medium" ? (aberto ? 1.2 : 1.05) : 1.35) : 0; // v73p: boneco maior (era 1.3/1.15/1.75)
  if (solo) V = 0.3;

  // v6.6: no close de objeto, a câmera mira a altura do objeto (bandeja no chão, sino no alto)
  const PROP_AIM: Record<string, number> = { tray: 0.12, chain: 1.3, bell: 1.15, bomb: 0.35, sword: 0.7, spool: 0.7 };
  const p0 = (scene.props || [])[0];
  const propAim = p0 && PROP_AIM[p0.type] !== undefined ? PROP_AIM[p0.type] : p0?.type === "model" ? (typeof p0.size === "number" ? Math.max(0.08, p0.size * 0.5) : 0.3) /* v72d: objeto 3D no chão = câmera mira nele */ : (cam.shot === "close" ? 0.7 : 0.9);
  // v71z: objeto em cima de um móvel ("y" = altura em metros) — a câmera sobe junto
  const aim: V3 = [subjectCenter[0], A[1] + (focusMode === "props" && (cam.shot === "close" || cam.shot === "medium") ? propAim * (p0?.y ? 0.35 : 1) + (p0?.y ?? 0) : solo ? h2d * (cam.shot === "close" ? (aberto ? 1.24 : 1.12) : cam.shot === "medium" ? 0.95 : 1.05) : size.aim), subjectCenter[2]];

  // --- composição nos terços (1 personagem, planos de personagem)
  const thirdsAllowed = (focusMode === "actors" && front.length === 1 || focusMode === "animals") && !(focusMode === "actors" && !front.length) && ["close", "medium", "full"].includes(cam.shot);
  const frameMode = cam.frame ?? (thirdsAllowed ? (seed % 2 === 0 ? "left" : "right") : "center");
  const third = (frameMode === "center" || !thirdsAllowed && !cam.frame ? 0 : frameMode === "left" ? -0.3 : 0.3) * (cam.shot === "close" ? (gap.zoom ? 0 : 0.5) : gap.zoom ? 0.6 : 1); // v72f: aba 2D (gap.zoom) = boneco no centro do close (o objeto na mão cortava na borda) // v6.6b: no close o rosto fica mais perto do centro (não corta na borda) // posição do assunto em NDC

  const lado = [0, -1, 0, 1][seed % 4];
  const third2d = solo && !cam.frame ? lado * (cam.shot === "close" ? (aberto ? 0 : 0.14) : cam.shot === "medium" ? (aberto ? 0.14 : 0.32) : 0.4) : null;

  // --- lente e distância
  let vf = size.lens * (aspect < 1 ? 1 : 0.72) * (Math.PI / 180);
  const hfOf = (v: number) => 2 * Math.atan(Math.tan(v / 2) * aspect);
  const Wreq = focusMode === "animals" ? L * (cam.shot === "close" ? 0.9 : 1.25) + 0.1 * hs
    : focusMode !== "actors" ? L * 1.3 + 0.4
    : cam.shot === "close" ? ((n - 1) * sp_ + (charScale > 1 ? 0.3 : 0.95)) * 1.04
    : cam.shot === "medium" && gap.zoom && front.length === 2 && !rear.length ? L + 0.05 // v74: dupla 2D maior na tela
    : cam.shot === "medium" ? (gap.tight ? L * 1.12 + 0.35 : L * (tight ? 0.86 : 1.08) + 0.12) // dupla: bordas podem cortar um pouco; v72c: bonecos 2D nunca cortados na borda
    : L * 1.22 + 0.3;
  const widthFit = (v: number) => solo ? (soloW / 2) / Math.tan(hfOf(v) / 2) : (Wreq / 2) / (Math.tan(hfOf(v) / 2) * (1 - Math.abs(third)));
  let d = Math.max((V / 2) / Math.tan(vf / 2), widthFit(vf));
  if (set.maxDist && d > set.maxDist) {
    d = set.maxDist;
    const vNeed = 2 * Math.atan((V / 2) / d);
    const hNeed = 2 * Math.atan((Wreq / 2) / (d * (1 - Math.abs(third))));
    const vFromH = 2 * Math.atan(Math.tan(hNeed / 2) / aspect);
    vf = Math.min(Math.max(vNeed, vFromH), 92 * (Math.PI / 180));
  }
  const fovDeg = +(vf * 180 / Math.PI).toFixed(2);
  // deslocamento lateral do ponto de mira para colocar o assunto no terço
  const lookShift = -(third2d ?? third) * d * Math.tan(hfOf(vf) / 2);
  const look0 = add(aim, mul(right, lookShift));

  const groundY = A[1];
  const minY = Math.max(lead ? Math.min(set.minY ?? 0.28, 0.12) : set.minY ?? 0.28, groundY + (lead ? Math.max(0.08, 0.22 * hs) : 0.22));
  // v72d: objeto pequeno no chão com câmera baixa ficava escondido atrás das ondulações do terreno → no close de objeto a câmera olha um pouco de cima
  const el0 = Math.max(size.el + (ANGLE_EL[angle] ?? 0), focusMode === "props" && (cam.shot === "close" || cam.shot === "medium") && typeof (scene.props || [])[0]?.size === "number" ? 0.18 : -Infinity);
  const at = (dist: number, el: number, azimuth = az, lateral = 0): V3 => {
    const p: V3 = [aim[0] + dist * Math.cos(el) * Math.sin(azimuth) + right[0] * (lateral + lookShift), aim[1] + dist * Math.sin(el), aim[2] + dist * Math.cos(el) * Math.cos(azimuth) + right[2] * (lateral + lookShift)];
    p[1] = Math.min(Math.max(p[1], minY), set.maxY ?? Infinity);
    return round(p);
  };
  const capFar = (k: number) => (set.maxDist ? Math.min(d * k, set.maxDist) : d * k);
  // v6.6: nunca chega mais perto que o enquadramento planejado (antes ia a 70% e cortava a cabeça em interiores pequenos)
  const pair = (k: number) => { const far = capFar(k); return far > d * 1.05 ? [far, d] : [d * 1.06, d * 0.97]; };

  let from: V3, to: V3, lookFrom: V3 = round(look0), lookTo: V3 = round(look0);
  let ease: CamKeys["ease"] = "out";
  const move: MoveId = cam.move;
  switch (move) {
    case "push_in": { const [f, t] = pair(1 + 0.4 * sp); from = at(f, el0); to = at(t, el0); break; }
    case "pull_out": { const [f, t] = pair(1 + 0.4 * sp); from = at(t, el0); to = at(f, el0); break; }
    case "orbit_left": from = at(d, el0, az + 0.42 * sp); to = at(d, el0, az - 0.2 * sp); ease = "inout"; break;
    case "orbit_right": from = at(d, el0, az - 0.42 * sp); to = at(d, el0, az + 0.2 * sp); ease = "inout"; break;
    case "truck_left": case "truck_right": {
      const o = d * (cam.shot === "close" ? 0.14 : gap.zoom ? 0.18 /* v74: aba 2D não corta a cabeça na borda */ : 0.42) * sp * (move === "truck_left" ? 1 : -1); // v72f: no close o deslize lateral cortava o boneco na borda
      from = at(d, el0, az, o); to = at(d, el0, az, -o * 0.4);
      lookFrom = round(add(look0, mul(right, o * 0.6))); lookTo = round(add(look0, mul(right, -o * 0.25)));
      ease = "inout"; break;
    }
    case "crane_up": from = at(d * 0.95, Math.max(-0.35, el0 - 0.3), az); to = at(d * 1.05, el0 + 0.4 * sp, az); lookTo = round(add(look0, [0, 0.3, 0])); ease = "inout"; break;
    case "crane_down": from = at(d * 1.1, el0 + 0.55 * sp, az); to = at(d * 0.95, Math.max(-0.3, el0 - 0.1), az); lookFrom = round(add(look0, [0, 0.4, 0])); break;
    case "flyover": { const f = capFar(2.2 * sp); from = at(f, 0.42, az + 0.25); to = at(Math.max(d * 0.85, f * 0.45), 0.16, az - 0.08); lookFrom = round(add(look0, mul(back, d * 0.7))); lookTo = round(add(look0, mul(back, d * 0.2))); break; }
    case "rail_run": { const f = capFar(3.2 * sp); from = at(f, 0.02, az); to = at(d, 0.03, az); from[1] = to[1] = Math.max(minY, groundY + 0.55); ease = "linear"; break; }
    case "whip_in": { const f = capFar(1.6 * sp); from = at(Math.max(f, d), el0 + 0.06, az + 0.08); to = at(d, el0, az); break; }
    case "swoop": {
      // desce do alto, por trás do ombro, até rente ao chão
      const f = capFar(2.4 * sp);
      from = at(f, 0.85, az + 0.5); to = at(d, -0.12, az - 0.05); to[1] = Math.max(minY, groundY + 0.45);
      ease = "inout"; break;
    }
    case "fly_along": {
      // passa rápido ao lado do assunto, como um voo pelo trilho
      const f = capFar(4.0 * sp);
      from = at(f, 0.1, az, 1.2); to = at(d * 0.75, 0.04, az, 0.8);
      lookFrom = round(add(look0, mul(back, d * 0.5))); lookTo = round(look0);
      ease = "linear"; break;
    }
    default: from = at(capFar(1.04), el0, az + 0.05); to = at(d * 0.98, el0, az - 0.04); ease = "inout"; // "static" respira de leve (v6.6: bem mais sutil)
  }
  const baseRoll = ANGLE_ROLL[angle] ?? 0;
  // leve inclinação automática em movimentos de impacto
  const autoRoll = cam.angle ? 0 : (move === "whip_in" || move === "swoop" || move === "fly_along" ? (seed % 2 ? 0.07 : -0.07) : 0);
  if (set.maxY !== undefined) { from[1] = Math.min(from[1], set.maxY); to[1] = Math.min(to[1], set.maxY); }
  const camKeys: CamKeys = { from, to, lookFrom, lookTo, fov: fovDeg, fovTo: fovDeg, ease, sway: move === "static" ? 1.4 : 0.8, roll: baseRoll + autoRoll * 1.4, rollTo: baseRoll + autoRoll * 0.4 };

  // --- objetos e efeitos
  const trackPos = (): V3 | null => (set.trackX === null || set.trackX === undefined ? null : [set.trackX, 0, A[2] - 9]);
  const halfL = ((front.length || 1) - 1) * SPACING / 2;
  const placeAt = (place: Place | undefined, fallback: Place): Placed => {
    const p = place || fallback;
    switch (p) {
      case "center": return { pos: round(add(A, mul(back, 1.3))), yaw: az };
      case "behind": return { pos: round(add(A, mul(back, 5.5))), yaw: az };
      case "left": return { pos: round(add(add(A, mul(right, -(halfL + 1.6))), mul(back, 0.9))), yaw: az };
      case "right": return { pos: round(add(add(A, mul(right, halfL + 1.6)), mul(back, 0.9))), yaw: az };
      case "far": return { pos: round(add(A, mul(back, 18))), yaw: az };
      case "track": { const t = trackPos(); return t ? { pos: t, yaw: 0 } : { pos: round(add(A, mul(back, 5.5))), yaw: az }; }
    }
  };
  // v6.6: num close de objeto o objeto fica no centro do quadro (antes ia para trás e sumia do plano)
  const props = (scene.props || []).map((p) => (focusMode === "props" && (!p.place || p.place === "center") && p.type !== "locomotive") /* v72d: "center" no close de objeto = no meio do quadro (antes ia 1,3 m para trás e ficava minúsculo) */ ? { pos: round(A), yaw: az } : focusMode === "props" && (p.place === "left" || p.place === "right") && (cam.shot === "close" || cam.shot === "medium") /* v72d: vizinhos do objeto ficam ao lado dele, dentro do quadro */ ? { pos: round(add(add(A, mul(right, (p.place === "left" ? -1 : 1) * Math.max(0.3, V * 0.36))), mul(back, 0.2))), yaw: az } : placeAt(p.place, p.type === "locomotive" ? "track" : "behind"))
    .map((q, k) => { const y = scene.props![k].y; return y ? { ...q, pos: [q.pos[0], q.pos[1] + y, q.pos[2]] as V3 } : q; });
  const fx = (scene.fx || []).map((f) => placeAt(f.place, f.type === "explosion" || f.type === "smoke" ? "behind" : "center"));

  const focus = Math.hypot(to[0] - aim[0], to[1] - aim[1], to[2] - aim[2]);
  const walkFrom = (i: number): V3 => {
    const a = actors[i]; const p = placedActors[i]?.pos || A;
    const side = a?.action === "walk_left" ? 1 : -1;
    return round(add(p, mul(right, side * (d * Math.tan(hfOf(vf) / 2) + 1.5))));
  };
  // --- v4.1: animais
  const halfW = d * Math.tan(hfOf(vf) / 2);
  const animals = (scene.animals || []).map((an, ai) => {
    const def = animalDef(an.type);
    if (!def) return [];
    const h = animalHeight(an.type, an.scale), len = animalLength(an.type, an.scale);
    const action = effectiveAction(def, an.action);
    const withIdx = an.with ? actors.findIndex((x) => x.who === an.with) : -1;
    const place = an.place ?? (lead === an && ai === 0 ? "center" : actors.length ? "with" : "center");
    let base: V3;
    if (focusMode === "animals" && ai === 0 && !an.place) base = A;
    else switch (place) {
      case "with": { const k = withIdx >= 0 ? withIdx : 0; const ap = placedActors[k]?.pos ?? A; const s = (placedActors.length > 1 && k === 0) ? -1 : 1; base = add(add(ap, mul(right, s * (0.42 + len * 0.42))), mul(dir, -0.1)); break; }
      case "front": base = add(add(A, mul(dir, Math.min(0.7, d * 0.2))), mul(right, (ai % 2 ? -1 : 1) * (0.35 + len * 0.3))); break;
      case "left": case "right": { const sgn = place === "left" ? -1 : 1; base = add(add(A, mul(right, sgn * (halfL + 0.55 + len * 0.5))), mul(back, 0.5)); break; }
      case "sky": base = add(add(A, mul(back, 3 + ai)), [0, 2.4 + (ai % 2) * 0.8, 0]); break;
      default: base = placeAt(place as Place, "center").pos;
    }
    if (def.kind === "fish" && base[1] < 0.2) base = [base[0], base[1] + 0.35 * h / 0.3, base[2]];
    if (def.kind === "bird" && action === "fly" && place !== "sky" && base[1] < 1) base = [base[0], base[1] + 1.2 + h, base[2]];
    const count = Math.min(8, Math.max(1, Math.round(an.count ?? 1)));
    const pathKind = an.path ?? (isMoving(action) ? (((seed + ai) % 2) ? "across_left" : "across_right") : "in_place");
    const out: { pos: V3; yaw: number; path?: { from: V3; to: V3; start: number; end: number } }[] = [];
    for (let c = 0; c < count; c++) {
      // bando: espalha em volta da base (determinístico)
      const ang = c * 2.399 + ai, rr = c === 0 ? 0 : len * (0.7 + 0.35 * Math.sqrt(c));
      const jitter: V3 = [Math.cos(ang) * rr, def.kind === "bird" && action === "fly" ? (c % 3) * 0.25 : 0, Math.sin(ang) * rr * 0.8];
      const pos = round(add(base, jitter));
      const faceCam = az + (((seed + c + ai) % 3) - 1) * 0.65;
      let path: { from: V3; to: V3; start: number; end: number } | undefined;
      const delay = 0.12 + c * 0.11;
      const travel = action === "run" ? 1.5 : action === "fly" ? 2.2 : action === "swim" ? 3.2 : 3.4;
      if (pathKind === "across_right" || pathKind === "across_left") {
        const s = pathKind === "across_right" ? 1 : -1;
        const span = halfW + len + 0.8;
        path = { from: round(add(pos, mul(right, -s * span))), to: round(add(pos, mul(right, s * span))), start: delay, end: delay + travel };
      } else if (pathKind === "toward") {
        path = { from: round(add(pos, mul(back, 4 + 3 * h))), to: round(add(pos, mul(dir, Math.min(1.2, d * 0.3)))), start: delay, end: delay + travel * 0.9 };
      } else if (pathKind === "away") {
        path = { from: round(add(pos, mul(dir, 0.4))), to: round(add(pos, mul(back, 5 + 3 * h))), start: delay, end: delay + travel };
      }
      out.push({ pos, yaw: faceCam, path });
    }
    return out;
  });
  return { cam: camKeys, focus: +focus.toFixed(2), az, right, angle, actors: placedActors, props, fx, aim, walkFrom, animals };
}

// ---------- cobertura automática: segundo enquadramento dentro da mesma tomada ----------
const NEXT_SIZE: Record<ShotSize, ShotSize> = { close: "medium", medium: "close", full: "medium", wide: "full", establishing: "wide" };
// v6.6: sem whip_in/swoop automáticos (eram os zooms bruscos); só movimentos suaves no segundo enquadramento
const BEAT_MOVES: MoveId[] = ["push_in", "orbit_right", "truck_left", "static", "orbit_left", "crane_down", "truck_right", "static"];
export function coverageBeat(scene: Scene, beat: number): Scene {
  if (beat === 0) return scene;
  const actorsFront = (scene.actors || []).filter((a) => a.depth !== "back").length;
  let shot = NEXT_SIZE[scene.camera.shot];
  if (shot === "close" && actorsFront > 2) shot = "medium";
  if ((shot === "close" || shot === "medium" || shot === "full") && !(scene.actors || []).length) shot = scene.camera.shot === "establishing" ? "wide" : "wide";
  const used = scene.camera.move;
  let move = BEAT_MOVES[(scene.shot * 3 + beat) % BEAT_MOVES.length];
  if (move === used) move = BEAT_MOVES[(scene.shot * 3 + beat + 1) % BEAT_MOVES.length];
  const angle = scene.camera.angle ? (scene.camera.angle === "left" ? "right" : scene.camera.angle === "right" ? "left" : undefined) : undefined;
  const frame = scene.camera.frame === "left" ? "right" : scene.camera.frame === "right" ? "left" : undefined;
  return { ...scene, camera: { ...scene.camera, shot, move, angle, frame } };
}
