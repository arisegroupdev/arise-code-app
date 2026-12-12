// v4.1: animais 3D animados — modelos CC0 (Quaternius e outros, ver public/animals/CREDITS.md) que já vêm no kit.
// Cada animal: carregado uma vez, normalizado (altura do catálogo, pés no chão, olhando para +Z),
// pintado em cores chapadas com contorno de tinta e animado pelo frame do Remotion (render determinístico).
import React, { useMemo, useState } from "react";
import { continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import catalog from "./catalog.json";
import type { SceneAnimal, AnimalAction } from "./types";
import type { V3 } from "../engine/Stage";

export type AnimalDef = {
  name: string; file: string; height: number; clips: Partial<Record<AnimalAction, string>>;
  sound: string; gait: string; kind?: "bird" | "fish"; yaw?: number; colors?: Record<string, string>; eyes?: boolean; credit?: string;
};
export const ANIMALS = (catalog as unknown as { animals: { types: Record<string, AnimalDef> } }).animals.types;
export const animalDef = (type: string): AnimalDef | undefined => ANIMALS[type];
export const animalHeight = (type: string, scale = 1) => (ANIMALS[type]?.height ?? 0.6) * scale;
// comprimento aproximado (corpo) — usado no enquadramento
export const animalLength = (type: string, scale = 1) => {
  const d = ANIMALS[type]; if (!d) return 0.8;
  const k = d.kind === "fish" ? 1.6 : d.kind === "bird" ? 1.1 : d.height < 0.5 ? 1.5 : 1.25;
  return d.height * k * scale;
};

// ação efetiva: se o modelo não tem o clipe pedido, usa o mais parecido
export const effectiveAction = (def: AnimalDef, want: AnimalAction | undefined): AnimalAction => {
  const has = (a: AnimalAction) => !!def.clips[a];
  const w: AnimalAction = want ?? (def.kind === "fish" ? "swim" : def.kind === "bird" && !has("idle") ? "fly" : "idle");
  if (has(w)) return w;
  const alt: Record<AnimalAction, AnimalAction[]> = {
    idle: ["eat", "walk", "swim", "fly"], walk: ["run", "swim", "fly", "idle"], run: ["walk", "jump", "swim", "fly"],
    jump: ["run", "walk", "idle"], eat: ["idle", "walk"], fly: ["walk", "idle"], swim: ["walk", "fly"], attack: ["jump", "run", "idle"], death: ["idle"],
  };
  return alt[w].find(has) ?? (Object.keys(def.clips)[0] as AnimalAction);
};
export const isMoving = (action: AnimalAction) => action === "walk" || action === "run" || action === "fly" || action === "swim";

// instantes do som (segundos desde o início da tomada) — os mesmos que scripts/sound.mjs usa
export const animalSoundTimes = (a: SceneAnimal): number[] =>
  a.sound === true ? [0.35] : typeof a.sound === "number" ? [a.sound] : Array.isArray(a.sound) ? a.sound.filter((x) => typeof x === "number") : [];
// pulsos visuais de cada som (o bicho "fala" junto com o efeito)
const SOUND_PULSES: Record<string, { at: number; len: number }[]> = {
  bark: [{ at: 0, len: 0.16 }, { at: 0.24, len: 0.16 }], yip: [{ at: 0, len: 0.12 }, { at: 0.18, len: 0.12 }],
  meow: [{ at: 0, len: 0.7 }], coo: [{ at: 0, len: 0.55 }, { at: 0.62, len: 0.35 }], squeak: [{ at: 0, len: 0.08 }, { at: 0.13, len: 0.08 }, { at: 0.26, len: 0.08 }],
  neigh: [{ at: 0, len: 1.0 }], moo: [{ at: 0, len: 1.25 }], oink: [{ at: 0, len: 0.16 }, { at: 0.24, len: 0.18 }], baa: [{ at: 0, len: 0.7 }],
  cluck: [{ at: 0, len: 0.06 }, { at: 0.14, len: 0.06 }, { at: 0.28, len: 0.06 }, { at: 0.42, len: 0.25 }], croak: [{ at: 0, len: 0.12 }, { at: 0.18, len: 0.25 }],
  blub: [{ at: 0, len: 0.3 }], tweet: [{ at: 0, len: 0.07 }, { at: 0.11, len: 0.07 }, { at: 0.22, len: 0.07 }, { at: 0.33, len: 0.1 }],
  caw: [{ at: 0, len: 0.3 }, { at: 0.42, len: 0.3 }], howl: [{ at: 0, len: 2.0 }], bleat: [{ at: 0, len: 0.4 }],
};
const callAmount = (def: AnimalDef, times: number[], t: number) => {
  let k = 0;
  for (const t0 of times) for (const p of SOUND_PULSES[def.sound] ?? []) {
    const x = (t - t0 - p.at) / p.len;
    if (x >= 0 && x <= 1) k = Math.max(k, Math.sin(Math.PI * Math.min(1, x * 1.6)) * (p.len > 0.5 ? 0.7 : 1));
  }
  return k;
};

// ---------- carregamento (uma vez por arquivo) ----------
type Prepared = { root: THREE.Object3D; clips: THREE.AnimationClip[] };
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Prepared>>();

const INK = "#161212";
// contorno de tinta: casco invertido, empurrado pela normal (espessura em metros convertida para a escala da malha)
const makeOutline = (thickness: number) => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.userData.t = { value: thickness };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = m.userData.t;
    sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <skinning_vertex>", `#include <skinning_vertex>
      #ifdef USE_SKINNING
        transformed += normalize(objectNormal) * uT;
      #else
        transformed += normalize(normal) * uT;
      #endif`);
  };
  m.customProgramCacheKey = () => "arise-animal-ink";
  return m;
};
// olho de desenho numa malha só (branco + pupila + aro de tinta pintados por vértice): 1 desenho por olho
const EYE_GEO = (() => {
  const g = new THREE.SphereGeometry(1, 36, 26);
  const n = g.attributes.normal, col = new Float32Array(n.count * 3);
  const pupil = new THREE.Vector3(0, 0.08, 1).normalize();
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i));
    const k = v.dot(pupil), rim = v.z;
    const c = k > 0.86 ? (k > 0.975 ? [1, 1, 1] : [0.06, 0.05, 0.05]) : rim < 0.32 ? [0.086, 0.07, 0.07] : [0.98, 0.975, 0.96];
    col.set(c, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
})();
const EYE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const isInk = (m: THREE.Material | THREE.Material[]) => !Array.isArray(m) && m.name === "ink";

const flatMaterial = (src: THREE.Material, override?: string) => {
  const s = src as THREE.MeshStandardMaterial;
  const c = override ? new THREE.Color(override) : (s.color?.clone() ?? new THREE.Color("#888888"));
  // cores chapadas, levemente auto-iluminadas (como os personagens 3D)
  const vc = !!(src as THREE.MeshStandardMaterial).vertexColors;
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0, emissive: vc ? new THREE.Color(0, 0, 0) : c.clone(), emissiveIntensity: 0.1, vertexColors: vc, name: src.name });
};

// junta as partes de uma mesma malha com esqueleto (ex.: galinha com 30 cores) numa só, com cor por vértice:
// 1 desenho e 1 contorno em vez de 30
const BODY = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.78, metalness: 0, name: "animal_body" });
const MAIN_NAMES = /^(main|white|grey|gray|body|material\.003|material\.001|plumage|raven)/i;
function mergeParts(inner: THREE.Object3D, colors?: Record<string, string>) {
  const groups = new Map<THREE.Object3D, THREE.SkinnedMesh[]>();
  inner.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.parent) { const g = groups.get(m.parent) ?? []; g.push(m); groups.set(m.parent, g); } });
  for (const [parent, parts] of groups) {
    if (parts.some((p) => p.skeleton !== parts[0].skeleton)) continue;
    // cor principal (pelo): a parte com mais vértices entre os nomes típicos, senão a maior
    const byVerts = parts.slice().sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
    const mainPart = byVerts.find((p) => MAIN_NAMES.test(((Array.isArray(p.material) ? p.material[0] : p.material) as THREE.Material).name)) ?? byVerts[0];
    let nv = 0, ni = 0;
    for (const p of parts) { nv += p.geometry.attributes.position.count; ni += p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    const idx = new Uint32Array(ni);
    let v0 = 0, i0 = 0;
    const geoMain = new THREE.Color(1, 1, 1);
    for (const p of parts) {
      const g = p.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
      const pm = (Array.isArray(p.material) ? p.material[0] : p.material) as THREE.MeshStandardMaterial;
      const c = colors?.[pm.name] ? new THREE.Color(colors[pm.name]) : pm.color ?? new THREE.Color(1, 1, 1);
      if (p === mainPart) geoMain.copy(c);
      for (let k = 0; k < P.count; k++) {
        const v = v0 + k;
        pos[v * 3] = P.getX(k); pos[v * 3 + 1] = P.getY(k); pos[v * 3 + 2] = P.getZ(k);
        if (N) { nor[v * 3] = N.getX(k); nor[v * 3 + 1] = N.getY(k); nor[v * 3 + 2] = N.getZ(k); }
        col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
        si[v * 4] = I.getX(k); si[v * 4 + 1] = I.getY(k); si[v * 4 + 2] = I.getZ(k); si[v * 4 + 3] = I.getW(k);
        sw[v * 4] = W.getX(k); sw[v * 4 + 1] = W.getY(k); sw[v * 4 + 2] = W.getZ(k); sw[v * 4 + 3] = W.getW(k);
      }
      if (g.index) for (let k = 0; k < g.index.count; k++) idx[i0 + k] = v0 + g.index.getX(k);
      else for (let k = 0; k < P.count; k++) idx[i0 + k] = v0 + k;
      i0 += g.index ? g.index.count : P.count; v0 += P.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.userData.mainColor = geoMain.getHex();
    const merged = new THREE.SkinnedMesh(geo, BODY);
    merged.name = parts[0].name + "_merged";
    merged.position.copy(parts[0].position); merged.quaternion.copy(parts[0].quaternion); merged.scale.copy(parts[0].scale);
    merged.bind(parts[0].skeleton, parts[0].bindMatrix);
    for (const p of parts) parent.remove(p);
    parent.add(merged);
  }
}

// geometria do contorno: mesmas posições/ossos, mas normais suavizadas (low poly tem normais por face,
// e o casco "abria" nas quinas, deixando riscos pretos)
function inkGeometry(src: THREE.BufferGeometry) {
  const P = src.attributes.position, N = src.attributes.normal;
  if (!N) return src;
  const acc = new Map<string, THREE.Vector3>(), keys: string[] = new Array(P.count);
  const q = (v: number) => Math.round(v * 1e4);
  for (let i = 0; i < P.count; i++) {
    const k = `${q(P.getX(i))},${q(P.getY(i))},${q(P.getZ(i))}`; keys[i] = k;
    const a = acc.get(k) ?? new THREE.Vector3(); a.x += N.getX(i); a.y += N.getY(i); a.z += N.getZ(i); acc.set(k, a);
  }
  const nor = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const a = acc.get(keys[i])!.clone().normalize(); nor[i * 3] = a.x; nor[i * 3 + 1] = a.y; nor[i * 3 + 2] = a.z; }
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) if (name !== "normal" && name !== "color") g.setAttribute(name, src.attributes[name]);
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (src.index) g.setIndex(src.index);
  return g;
}

function prepare(type: string, def: AnimalDef, gltf: GLTF): Prepared {
  const inner = gltf.scene;
  // todas as partes viram UMA malha com cor por vértice e o MESMO material para todos os animais
  // (poucos programas de shader e poucos desenhos por bicho: bandos não pesam)
  mergeParts(inner, def.colors);
  const meshes: THREE.Mesh[] = [];
  inner.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    if (m.material !== BODY) { const mats = Array.isArray(m.material) ? m.material : [m.material]; const next = mats.map((mt) => flatMaterial(mt, def.colors?.[mt.name])); m.material = Array.isArray(m.material) ? next : next[0]; }
    m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
  }
  // normaliza: gira para +Z, altura do catálogo, pés em y=0, centrado em x/z (pose de descanso)
  const root = new THREE.Group(); root.name = `animal_${type}`;
  const holder = new THREE.Group(); holder.rotation.y = ((def.yaw ?? 0) * Math.PI) / 180; holder.add(inner);
  root.add(holder);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  const h = Math.max(1e-6, box.max.y - box.min.y);
  const s = def.height / h;
  holder.scale.setScalar(s);
  root.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(root, true);
  const c = b2.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -b2.min.y, -c.z);
  root.updateMatrixWorld(true);
  // contorno: um casco invertido para cada malha (compartilha geometria e esqueleto)
  const inkWorld = 0.006 + 0.012 * def.height; // metros
  for (const m of meshes) {
    const sk = m as THREE.SkinnedMesh;
    const ws = m.getWorldScale(new THREE.Vector3());
    const ink = makeOutline(inkWorld / Math.max(1e-6, (ws.x + ws.y + ws.z) / 3)); ink.name = "ink";
    let o: THREE.Mesh;
    const ig = inkGeometry(m.geometry); m.userData.inkGeo = ig;
    if (sk.isSkinnedMesh) { const so = new THREE.SkinnedMesh(ig, ink); so.bind(sk.skeleton, sk.bindMatrix); o = so; }
    else o = new THREE.Mesh(ig, ink);
    o.frustumCulled = false; o.name = m.name + "_ink";
    m.add(o);
  }
  // olhos de desenho animado (brancos grandes + pupila) presos ao osso "Head", quando existe
  if (def.eyes !== false) addCartoonEyes(root, meshes, def);
  return { root, clips: gltf.animations };
}

function addCartoonEyes(root: THREE.Object3D, meshes: THREE.Mesh[], def: AnimalDef) {
  let head: THREE.Object3D | undefined;
  root.traverse((o) => { if (!head && /^head$/i.test(o.name)) head = o; });
  if (!head) return;
  root.updateMatrixWorld(true);
  const H = head.getWorldPosition(new THREE.Vector3());
  const rc = new THREE.Raycaster();
  const hitAlong = (origin: THREE.Vector3, dir: THREE.Vector3) => { rc.set(origin, dir.clone().normalize()); rc.far = 20; const hits = rc.intersectObjects(meshes, false); return hits[0]; };
  // meia largura da cabeça: raio vindo da lateral até o centro do osso da cabeça
  const side = hitAlong(new THREE.Vector3(H.x + 5, H.y, H.z), new THREE.Vector3(-1, 0, 0));
  const hx = side ? Math.max(0.01, side.point.x - H.x) : def.height * 0.12;
  const r = Math.min(hx * 0.42, def.height * 0.07);
  for (const s of [-1, 1]) {
    const a = s * 0.62; // ~35° para o lado: olhos na frente/lateral da cabeça, como no desenho
    const dir = new THREE.Vector3(-Math.sin(a), -0.08, -Math.cos(a));
    const origin = new THREE.Vector3(H.x, H.y + hx * 0.35, H.z).addScaledVector(dir, -5);
    const hit = hitAlong(origin, dir);
    if (!hit) continue;
    const out = dir.clone().multiplyScalar(-1).normalize();
    const eye = new THREE.Mesh(EYE_GEO, EYE_MAT);
    eye.name = "cartoon_eye";
    eye.position.copy(hit.point).addScaledVector(out, r * 0.35);
    eye.scale.set(r, r * 1.18, r * 0.75);
    // olha para fora e um pouco para o centro (estrabismo leve de desenho)
    eye.lookAt(eye.position.clone().add(out).add(new THREE.Vector3(-s * 0.25, 0, 0)));
    root.add(eye); head.attach(eye);
  }
}

const loadAnimal = (type: string): Promise<Prepared> => {
  const def = ANIMALS[type];
  if (!def) return Promise.reject(new Error(`animal "${type}" não existe no catálogo`));
  let p = cache.get(type);
  if (!p) {
    p = loader.loadAsync(staticFile(`animals/${def.file}`)).then((g) => prepare(type, def, g));
    cache.set(type, p);
  }
  return p;
};
const ready = new Map<string, Prepared>();

const useAnimal = (type: string) => {
  const [prep, setPrep] = useState<Prepared | null>(() => ready.get(type) ?? null);
  const [handle] = useState(() => (ready.has(type) ? null : delayRender(`animal ${type}`, { timeoutInMilliseconds: 60000 })));
  const done = React.useRef(false);
  const advance = useThree((st) => st.advance);
  // o canvas do Remotion só desenha quando o frame muda: depois de carregar, desenha de novo antes de liberar o print
  const release = () => { if (handle !== null && !done.current) { done.current = true; requestAnimationFrame(() => { advance(performance.now()); requestAnimationFrame(() => continueRender(handle)); }); } };
  React.useEffect(() => {
    if (prep) return;
    let alive = true;
    loadAnimal(type).then((p) => { ready.set(type, p); if (alive) setPrep(p); else release(); })
      .catch((e) => { console.error(e); release(); });
    return () => { alive = false; };
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (prep) release(); }, [prep]); // eslint-disable-line react-hooks/exhaustive-deps
  return prep;
};

// ---------- um animal na cena ----------
export type AnimalPathKeys = { from: V3; to: V3; start: number; end: number };
export const Animal3D: React.FC<{
  a: SceneAnimal; pos: V3; yaw: number; path?: AnimalPathKeys; seed?: number; offset?: number; lookAt?: V3 | null;
}> = ({ a, pos, yaw, path, seed = 0, offset = 0, lookAt }) => {
  const def = ANIMALS[a.type];
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const prep = useAnimal(a.type);
  const action = def ? effectiveAction(def, a.action) : "idle";
  const inst = useMemo(() => {
    if (!prep || !def) return null;
    const obj = SkeletonUtils.clone(prep.root);
    // um esqueleto por personagem: o clone cria um por malha (a galinha tem 30 partes + contornos);
    // compartilhar evita centenas de texturas de ossos (a GPU perdia o contexto com bandos)
    const shared = new Map<string, THREE.Skeleton>();
    obj.traverse((o) => {
      const sk = o as THREE.SkinnedMesh; if (!sk.isSkinnedMesh) return;
      const key = sk.skeleton.bones.map((b) => b.id).join(",");
      const have = shared.get(key);
      if (have) sk.skeleton = have; else shared.set(key, sk.skeleton);
    });
    if (a.color) {
      // pinta o pelo principal: troca a cor principal da malha (cópia da geometria só deste bicho)
      const tint = new THREE.Color(a.color);
      obj.traverse((o) => {
        const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || m.material !== BODY) return;
        const main = m.geometry.userData.mainColor; if (main === undefined) return;
        const geo = m.geometry.clone(); const col = geo.attributes.color as THREE.BufferAttribute; const mc = new THREE.Color(main);
        for (let i = 0; i < col.count; i++) if (Math.abs(col.getX(i) - mc.r) + Math.abs(col.getY(i) - mc.g) + Math.abs(col.getZ(i) - mc.b) < 0.003) col.setXYZ(i, tint.r, tint.g, tint.b);
        m.geometry = geo;
      });
    }
    const mixer = new THREE.AnimationMixer(obj);
    const clipName = def.clips[action];
    const clip = prep.clips.find((c) => c.name === clipName) ?? prep.clips[0];
    const act = clip ? mixer.clipAction(clip) : null;
    if (act) {
      if (action === "death" || action === "jump" && def.kind !== "fish") { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
      act.play();
    }
    return { obj, mixer, dur: clip?.duration ?? 1 };
  }, [prep, def, action, a.color]);
  if (!def || !inst) return null;

  const t = frame / fps; // tempo dentro do enquadramento
  const tShot = t + offset; // tempo desde o início da tomada (sons)
  const phase = ((seed * 0.6180339) % 1) * inst.dur;
  const once = action === "death" || action === "jump";
  const rate = action === "run" && !def.clips.run ? 1.7 : 1;
  inst.mixer.setTime(once ? Math.max(0, tShot - 0.2) * rate : tShot * rate + phase);

  // posição: trajeto (andar/correr/voar) ou parado
  let p = new THREE.Vector3(...pos);
  let dirYaw = yaw;
  if (path) {
    const k = Math.min(1, Math.max(0, (tShot - path.start) / Math.max(0.01, path.end - path.start)));
    p = new THREE.Vector3(...path.from).lerp(new THREE.Vector3(...path.to), k);
    dirYaw = Math.atan2(path.to[0] - path.from[0], path.to[2] - path.from[2]);
  } else if (lookAt) {
    dirYaw = Math.atan2(lookAt[0] - pos[0], lookAt[2] - pos[2]);
  }
  // reação ao próprio som: estica e levanta a cabeça
  const call = callAmount(def, animalSoundTimes(a), tShot);
  const sc = a.scale ?? 1;
  let bob = 0;
  if (def.kind === "fish") bob = Math.sin(tShot * 2.4 + seed) * 0.04 * sc;
  if (def.kind === "bird" && action === "fly") bob = Math.sin(tShot * 7 + seed) * 0.06 * sc;
  return (
    <group position={[p.x, p.y + bob, p.z]} rotation={[-call * 0.12, dirYaw, 0]} scale={[sc * (1 - call * 0.04), sc * (1 + call * 0.09), sc * (1 - call * 0.04)]}>
      <primitive object={inst.obj} />
    </group>
  );
};
