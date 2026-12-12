// Efeitos do scenes.json: fumaça, explosão, poeira, faíscas, confete. Tudo determinístico (depende só do frame).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { useThree } from "@react-three/fiber";
import { LAYER_FX, V3 } from "../engine/Stage";
import { rng } from "../engine/tex";

const useT = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return f / fps; };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// Fumaça: bolhas facetadas e iluminadas que nascem num ponto, sobem, crescem e somem. drift = vento (x,z)
const SMOKE_TONES = { white: "#f2efe9", grey: "#8a8288", dark: "#3e3438", brown: "#6a4a36" } as const;
export type SmokeTone = keyof typeof SMOKE_TONES;
export const Smoke: React.FC<{ pos: V3; rate?: number; life?: number; size?: number; rise?: number; color?: string; drift?: [number, number]; start?: number; dark?: boolean; tone?: SmokeTone; grow?: number }> = ({ pos, rate = 6, life = 3.2, size = 0.7, rise = 2.2, color, drift = [0.6, -0.2], start = -4, dark, tone, grow = 2.2 }) => {
  const t = useT();
  const col = color ?? SMOKE_TONES[tone ?? (dark ? "dark" : "white")];
  const light = (tone ?? (dark ? "dark" : "white")) === "white";
  const puffs: JSX.Element[] = [];
  const first = Math.ceil((t - life) * rate), last = Math.floor(t * rate);
  for (let i = Math.max(first, Math.ceil(start * rate)); i <= last; i++) {
    const born = i / rate, age = (t - born) / life;
    if (age < 0 || age > 1) continue;
    const r = rng(i * 7 + 13);
    const s = size * (0.55 + Math.sqrt(age) * grow) * (0.8 + r() * 0.4);
    const p: V3 = [pos[0] + drift[0] * age * life + (r() - 0.5) * 0.5, pos[1] + rise * age * life * (0.8 + r() * 0.3), pos[2] + drift[1] * age * life + (r() - 0.5) * 0.5];
    const op = (1 - age * age) * 0.92 * clamp01(age * 8);
    puffs.push(
      <mesh key={i} position={p} rotation={[r() * 3, r() * 3, 0]} layers={LAYER_FX}>
        <icosahedronGeometry args={[s, 1]} />
        <meshStandardMaterial color={col} transparent opacity={op} depthWrite={false} roughness={1} flatShading emissive={light ? "#ffffff" : "#000000"} emissiveIntensity={light ? 0.22 : 0} />
      </mesh>,
    );
  }
  return <group>{puffs}</group>;
};

// Explosão no instante `at`: bola de fogo rápida + cogumelo de fumaça marrom que sobe e fica
export const Explosion: React.FC<{ pos: V3; at?: number; strength?: number }> = ({ pos, at = 0.3, strength = 1 }) => {
  const t = useT();
  const k = t - at;
  if (k < 0) return null;
  const S = strength;
  const parts: JSX.Element[] = [];
  const r = rng(99);
  // fogo
  for (let i = 0; i < 10; i++) {
    const delay = r() * 0.12, kk = k - delay;
    const dir: V3 = [(r() - 0.5) * 2, 0.3 + r() * 1.2, (r() - 0.5) * 2];
    const rad = (0.5 + r() * 0.7) * S;
    const life = 1.0 + Math.max(0, S - 1) * 0.9; // v6c: explosão grande = bola de fogo que dura mais
    if (kk < 0 || kk > life) continue;
    const grow = clamp01(kk / 0.22), fade = clamp01((kk - 0.25 * life) / (0.7 * life));
    const p: V3 = [pos[0] + dir[0] * grow * 1.3 * S, pos[1] + 0.5 * S + dir[1] * grow * 1.6 * S + kk * 1.5 * S, pos[2] + dir[2] * grow * 1.3 * S];
    const col = new THREE.Color(i % 2 ? "#fff0a0" : "#ffb030").lerp(new THREE.Color("#ff5a10"), clamp01(kk * 3)).multiplyScalar(2.6 * (1 - fade) + 0.2);
    parts.push(
      <mesh key={"f" + i} position={p} layers={LAYER_FX}>
        <icosahedronGeometry args={[rad * (0.4 + grow * 0.9) * (1 - fade * 0.6), 1]} />
        <meshBasicMaterial color={col} transparent opacity={1 - fade} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>,
    );
  }
  // cogumelo: coluna + chapéu, fumaça iluminada (volume)
  const smokeK = clamp01((k - 0.1) / 2.2);
  const top = pos[1] + (1.2 + smokeK * 6.5) * S;
  for (let i = 0; i < 26; i++) {
    const cap = i >= 10;
    const born = 0.08 + r() * 0.3;
    const kk = k - born;
    if (kk < 0) continue;
    const g = clamp01(kk / 1.6);
    let p: V3;
    if (!cap) {
      const h = (i / 10) * (top - pos[1]) * Math.min(1, g * 1.4);
      p = [pos[0] + (r() - 0.5) * 0.6 * S, pos[1] + 0.4 * S + h, pos[2] + (r() - 0.5) * 0.6 * S];
    } else {
      const a = r() * Math.PI * 2, rr = (0.6 + r() * 1.6) * S * (0.4 + g * 0.9);
      p = [pos[0] + Math.cos(a) * rr, top + (r() - 0.3) * 1.4 * S, pos[2] + Math.sin(a) * rr];
    }
    const rad = (cap ? 0.9 + r() * 0.8 : 0.5 + r() * 0.4) * S * (0.35 + g * 0.9);
    const col = new THREE.Color(cap ? "#6a4a3a" : "#4a3a36").lerp(new THREE.Color("#8a6a58"), r() * 0.5);
    // v6c: explosão grande fica com o "cogumelo" aceso por dentro (laranja/amarelo) bem mais tempo
    const heat = clamp01(1 - kk / (0.6 + Math.max(0, S - 1) * 1.1)) * (S > 1.5 ? 1.6 : 1);
    parts.push(
      <mesh key={"s" + i} position={p} rotation={[r() * 3, r() * 3, 0]} layers={LAYER_FX}>
        <icosahedronGeometry args={[rad, 1]} />
        <meshStandardMaterial color={col} emissive={heat > 0.5 ? "#ffa040" : "#ff7a2a"} emissiveIntensity={heat * 1.8} roughness={1} flatShading={S < 1.5} transparent opacity={0.96} depthWrite={false} />
      </mesh>,
    );
  }
  const flash = Math.max(0, 1 - k / 0.5);
  return (
    <group>
      {parts}
      <pointLight position={[pos[0], pos[1] + 2 * S, pos[2]]} intensity={500 * S * flash} distance={45 * S} decay={2} color="#ffb060" />
      {k < 1.2 ? <Particles center={[pos[0], pos[1] + 0.5, pos[2]]} area={[4 * S, 4 * S, 4 * S]} count={140} color="#ffc050" size={0.09} vel={[0, 3, 0]} wobble={0.4} seed={12} additive /> : null}
    </group>
  );
};

// Emoções: vapor saindo da cabeça (raiva) — dois jatos laterais em rajadas
export const Fume: React.FC<{ head: V3; right: V3 }> = ({ head, right }) => {
  const t = useT();
  const puffs: JSX.Element[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const cycle = 0.8, ph = ((t + i * (cycle / 5) + (side > 0 ? 0.2 : 0)) % cycle) / cycle;
      const out = 0.22 + ph * 0.22;
      const p: V3 = [head[0] + right[0] * side * out, head[1] + 0.12 + ph * 0.5, head[2] + right[2] * side * out];
      puffs.push(
        // v7c: nuvenzinha branca OPACA com contorno preto (como na referência); some encolhendo, não ficando transparente
        <group key={side + "_" + i} position={p} scale={(0.03 + ph * 0.055) * (ph < 0.75 ? 1 : (1 - ph) / 0.25)}>
          <mesh layers={LAYER_FX}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.55} roughness={1} /></mesh>
          <mesh layers={LAYER_FX} scale={1.22}><sphereGeometry args={[1, 16, 12]} /><meshBasicMaterial color="#1a1414" side={THREE.BackSide} /></mesh>
        </group>,
      );
    }
  }
  return <group>{puffs}</group>;
};

// Gota de suor escorrendo ao lado da cabeça
export const Sweat: React.FC<{ head: V3; right: V3 }> = ({ head, right }) => {
  const t = useT();
  const ph = (t % 1.4) / 1.4;
  // v8: a gota fica FORA do rosto — ao lado da cabeça na direção da tela (antes caía na frente da cara em alguns ângulos)
  const cam = useThree((st) => st.camera);
  const cr = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  void right;
  const p: V3 = [head[0] + cr.x * 0.5, head[1] + 0.3 - ph * 0.16, head[2] + cr.z * 0.5];
  return (
    <group position={p} scale={[1, 1.35, 1]}>
      <mesh layers={LAYER_FX}><sphereGeometry args={[0.045, 12, 10]} /><meshBasicMaterial color="#9adcff" transparent opacity={1 - ph * 0.7} /></mesh>
    </group>
  );
};

// v6: veia de raiva (marca vermelha em cruz que pulsa ao lado da testa — o "💢" das referências)
let VEIN: THREE.Texture | null = null;
const veinTex = () => {
  if (VEIN) return VEIN;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  g.strokeStyle = "#d81e28"; g.lineWidth = 14; g.lineCap = "round";
  for (const [a, b] of [[[20, 46], [50, 52]], [[46, 20], [52, 50]], [[108, 46], [78, 52]], [[82, 20], [76, 50]], [[20, 82], [50, 76]], [[46, 108], [52, 78]], [[108, 82], [78, 76]], [[82, 108], [76, 78]]] as number[][][]) {
    g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(64 + (a[0] - 64) * 0.2, 64 + (a[1] - 64) * 0.2, b[0], b[1]); g.stroke();
  }
  VEIN = new THREE.CanvasTexture(c); VEIN.colorSpace = THREE.SRGBColorSpace; return VEIN;
};
export const Vein: React.FC<{ head: V3; right: V3 }> = ({ head, right }) => {
  const t = useT();
  const k = 1 + Math.max(0, Math.sin(t * 9)) * 0.25;
  const p: V3 = [head[0] + right[0] * 0.3, head[1] + 0.32, head[2] + right[2] * 0.3 + 0.05];
  return <sprite position={p} scale={[0.22 * k, 0.22 * k, 1]} layers={LAYER_FX}><spriteMaterial map={veinTex()} transparent depthWrite={false} /></sprite>;
};
// v6: lágrimas escorrendo dos dois olhos
export const Tears: React.FC<{ head: V3; right: V3 }> = ({ head, right }) => {
  const t = useT();
  return (
    <group>
      {[-1, 1].flatMap((sd) => [0, 0.33, 0.66].map((o) => {
        const ph = ((t * 1.6 + o) % 1);
        const p: V3 = [head[0] + right[0] * sd * 0.12, head[1] - 0.02 - ph * 0.22, head[2] + right[2] * sd * 0.12 + 0.33];
        return <mesh key={sd + "_" + o} position={p} layers={LAYER_FX} scale={[0.6, 1.4, 0.6]}><sphereGeometry args={[0.014, 8, 6]} /><meshStandardMaterial color="#8fd8ff" emissive="#4ab0ff" emissiveIntensity={0.5} transparent opacity={1 - ph} /></mesh>;
      }))}
    </group>
  );
};

// Brilhos (alegria/ideia) em volta da cabeça
export const Sparkle: React.FC<{ head: V3 }> = ({ head }) => (
  <Particles center={[head[0], head[1] + 0.55, head[2] - 0.2]} area={[1.3, 0.35, 0.3]} count={8} color="#fff2a0" size={0.07} vel={[0, 0.4, 0]} wobble={0.08} seed={61} additive />
);

// textura de ponto redondo e suave (partículas não ficam quadradas)
let DOT: THREE.Texture | null = null;
const dotTex = () => {
  if (DOT) return DOT;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.55, "rgba(255,255,255,0.9)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  DOT = new THREE.CanvasTexture(c); return DOT;
};

// Partículas genéricas numa caixa em volta de `center`
export const Particles: React.FC<{ center: V3; area?: V3; count?: number; color?: string; colors?: string[]; size?: number; vel?: V3; wobble?: number; seed?: number; opacity?: number; additive?: boolean; square?: boolean }> = ({ center, area = [16, 8, 16], count = 400, color = "#ffffff", colors, size = 0.08, vel = [0, -0.6, 0], wobble = 0.3, seed = 5, opacity = 0.85, additive, square }) => {
  const t = useT();
  const { geo, base } = useMemo(() => {
    const r = rng(seed);
    const base = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { base[i * 4] = r(); base[i * 4 + 1] = r(); base[i * 4 + 2] = r(); base[i * 4 + 3] = 0.6 + r() * 0.8; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    if (colors) {
      const c = new Float32Array(count * 3); const tmp = new THREE.Color();
      for (let i = 0; i < count; i++) { tmp.set(colors[i % colors.length]); c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
      geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }
    return { geo, base };
  }, [count, seed, colors]);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const wrap = (x: number) => ((x % 1) + 1) % 1;
  for (let i = 0; i < count; i++) {
    const s = base[i * 4 + 3];
    pos.setXYZ(i,
      center[0] + (wrap(base[i * 4] + (vel[0] * t * s) / area[0]) - 0.5) * area[0] + Math.sin(t * 1.3 + i) * wobble,
      center[1] + wrap(base[i * 4 + 1] + (vel[1] * t * s) / area[1]) * area[1],
      center[2] + (wrap(base[i * 4 + 2] + (vel[2] * t * s) / area[2]) - 0.5) * area[2] + Math.cos(t * 1.1 + i) * wobble);
  }
  pos.needsUpdate = true;
  return (
    <points geometry={geo} layers={LAYER_FX}>
      <pointsMaterial size={square ? size : size * 1.6} map={square ? null : dotTex()} alphaTest={square ? 0 : 0.02} sizeAttenuation transparent depthWrite={false} color={colors ? "#ffffff" : color} vertexColors={Boolean(colors)} opacity={opacity}
        blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} toneMapped={false} />
    </points>
  );
};

export const Sparks: React.FC<{ pos: V3; strength?: number }> = ({ pos, strength = 1 }) => (
  <Particles center={[pos[0], pos[1], pos[2]]} area={[2.5 * strength, 3 * strength, 2.5 * strength]} count={160} color="#ffb040" size={0.07} vel={[0, 2.4, 0]} wobble={0.15} seed={21} additive />
);

const CONFETTI = ["#ff4a5a", "#ffd23a", "#3ad1ff", "#7aff6a", "#ff7ad9", "#ffffff"];
export const Confetti: React.FC<{ center: V3 }> = ({ center }) => (
  <Particles center={[center[0], center[1], center[2]]} area={[10, 7, 10]} count={500} colors={CONFETTI} size={0.12} vel={[0, -1.1, 0]} wobble={0.4} seed={33} opacity={1} square />
);

export const Dust: React.FC<{ center: V3; strength?: number }> = ({ center, strength = 1 }) => (
  <Particles center={[center[0], center[1], center[2]]} area={[18, 5, 18]} count={Math.round(500 * strength)} color="#e8c8a0" size={0.06} vel={[0.8, 0.15, 0]} wobble={0.5} seed={44} opacity={0.6} />
);

export const SnowFx: React.FC<{ center: V3 }> = ({ center }) => (
  <Particles center={[center[0], center[1], center[2]]} area={[30, 14, 30]} count={1400} color="#ffffff" size={0.09} vel={[0.2, -1.2, 0]} wobble={0.3} seed={77} opacity={0.9} />
);
