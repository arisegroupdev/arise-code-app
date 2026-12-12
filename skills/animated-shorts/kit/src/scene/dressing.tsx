// Objetos de cenografia (v3.4): enchem os cenários como no vídeo de referência — guarda-sóis listrados,
// mesas de café, malas, caixotes, barris, cactos saguaro, semáforos ferroviários, caixa d'água, cercas,
// estante de livros, quadros, vaso de planta, tapete. Formas simples e grossas para o traço de tinta.
import { Ph, TBox, Tri } from "./pbr"; // v8
import React, { useMemo } from "react";
import * as THREE from "three";
import { rugTex } from "../engine/tex";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Box, Cyl } from "../engine/kit";
import type { V3 } from "../engine/Stage";

const stripeTex = (a: string, b: string, n = 8) => {
  const c = document.createElement("canvas"); c.width = 256; c.height = 16;
  const g = c.getContext("2d")!;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect((i * 256) / n, 0, 256 / n + 1, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

export const Umbrella: React.FC<{ pos: V3; a?: string; b?: string; tilt?: number; r?: number }> = ({ pos, a = "#d9542b", b = "#1f3a5c", tilt = 0.08, r = 1.6 }) => {
  const tex = useMemo(() => stripeTex(a, b, 12), [a, b]);
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const sway = Math.sin((f / fps) * 1.3 + pos[0]) * 0.02;
  return (
    <group position={pos} rotation={[tilt + sway, 0, tilt * 0.5]}>
      <Cyl r={0.04} h={2.5} pos={[0, 1.25, 0]} color="#e8e0d0" />
      <mesh position={[0, 2.45, 0]} castShadow receiveShadow>
        <coneGeometry args={[r, 0.55, 12, 1, true]} />
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
      <Cyl r={0.06} h={0.18} pos={[0, 2.78, 0]} color="#e8c84a" />
    </group>
  );
};

export const CafeTable: React.FC<{ pos: V3; top?: string }> = ({ pos, top = "#2f9ac9" }) => (
  <group position={pos}>
    <Cyl r={0.42} h={0.06} pos={[0, 0.78, 0]} color={top} />
    <Cyl r={0.05} h={0.76} pos={[0, 0.38, 0]} color="#2a2a30" />
    <Cyl r={0.26} h={0.04} pos={[0, 0.02, 0]} color="#2a2a30" />
    <Cyl r={0.06} r2={0.05} h={0.14} pos={[0.12, 0.88, 0.05]} color="#f4f0e6" />
    {[[-0.7, 0], [0.7, 0]].map(([x, z], i) => (
      <group key={i} position={[x, 0, z]}>
        <Box size={[0.42, 0.06, 0.42]} pos={[0, 0.46, 0]} color="#c9a26a" />
        <Box size={[0.42, 0.5, 0.06]} pos={[0, 0.72, x > 0 ? 0.2 : -0.2]} color="#c9a26a" />
        {[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([a, b], k) => <Box key={k} size={[0.04, 0.46, 0.04]} pos={[a, 0.23, b]} color="#5a3a26" shadow={false} />)}
      </group>
    ))}
  </group>
);

export const Luggage: React.FC<{ pos: V3; rot?: number }> = ({ pos, rot = 0 }) => (
  <group position={pos} rotation={[0, rot, 0]}>
    <Box size={[0.9, 0.55, 0.5]} pos={[0, 0.28, 0]} color="#7a4a2a" />
    <Box size={[0.92, 0.06, 0.52]} pos={[0, 0.3, 0]} color="#3a2418" shadow={false} />
    <Box size={[0.7, 0.45, 0.42]} pos={[0.05, 0.78, 0]} rot={[0, 0.2, 0]} color="#2f5a3a" />
    <Box size={[0.5, 0.35, 0.36]} pos={[-0.05, 1.18, 0]} rot={[0, -0.15, 0]} color="#a8402e" />
    <Box size={[0.22, 0.06, 0.04]} pos={[-0.05, 1.39, 0]} color="#2a2a2a" shadow={false} />
  </group>
);

// v8: caixotes e barris são objetos 3D reais (CC0)
export const CrateStack: React.FC<{ pos: V3; rot?: number; color?: string }> = ({ pos, rot = 0 }) => (
  <group position={pos} rotation={[0, rot, 0]}>
    <Ph id="wooden_crate_01" pos={[0, 0, 0]} s={1.1} />
    <Ph id="wooden_crate_01" pos={[1.0, 0, 0.1]} rot={0.2} s={1.1} />
  </group>
);

export const Barrels: React.FC<{ pos: V3 }> = ({ pos }) => <Ph id="wooden_barrels_01" pos={pos} />;

export const Saguaro: React.FC<{ pos: V3; h?: number; rot?: number }> = ({ pos, h = 2.6, rot = 0 }) => (
  <group position={pos} rotation={[0, rot, 0]}>
    <Cyl r={0.28} r2={0.24} h={h} pos={[0, h / 2, 0]} color="#4f8a3a" />
    <mesh position={[0, h, 0]} castShadow><sphereGeometry args={[0.24, 16, 10]} /><meshStandardMaterial color="#4f8a3a" roughness={0.9} /></mesh>
    {[[-1, 0.45], [1, 0.62]].map(([s, k]) => (
      <group key={s}>
        <Cyl r={0.16} h={0.6} pos={[s * 0.4, h * k, 0]} rot={[0, 0, Math.PI / 2]} color="#4f8a3a" />
        <Cyl r={0.16} h={0.9} pos={[s * 0.66, h * k + 0.42, 0]} color="#4f8a3a" />
        <mesh position={[s * 0.66, h * k + 0.87, 0]} castShadow><sphereGeometry args={[0.16, 12, 8]} /><meshStandardMaterial color="#4f8a3a" roughness={0.9} /></mesh>
      </group>
    ))}
  </group>
);

export const Semaphore: React.FC<{ pos: V3; rot?: number }> = ({ pos, rot = 0 }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const arm = (Math.floor((f / fps + pos[2]) / 3) % 2 ? 0.7 : 0) ;
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Cyl r={0.08} h={4.2} pos={[0, 2.1, 0]} color="#2a2a30" />
      <Box size={[0.4, 0.7, 0.2]} pos={[0, 3.7, 0.08]} color="#1c1c22" />
      <mesh position={[0, 3.9, 0.2]}><sphereGeometry args={[0.09, 12, 8]} /><meshStandardMaterial color="#ff4a2a" emissive="#ff4a2a" emissiveIntensity={arm ? 0.2 : 2} /></mesh>
      <mesh position={[0, 3.55, 0.2]}><sphereGeometry args={[0.09, 12, 8]} /><meshStandardMaterial color="#4aff6a" emissive="#4aff6a" emissiveIntensity={arm ? 2 : 0.2} /></mesh>
      <group position={[0.15, 4.25, 0.1]} rotation={[0, 0, arm]}>
        <Box size={[1.2, 0.18, 0.06]} pos={[0.6, 0, 0]} color="#d93a2a" />
        <Box size={[0.18, 0.19, 0.07]} pos={[0.95, 0, 0]} color="#f4f0e6" shadow={false} />
      </group>
    </group>
  );
};

// v8: caixa d'água de tábuas reais com cintas de ferro
export const WaterTower: React.FC<{ pos: V3 }> = ({ pos }) => (
  <group position={pos}>
    {[[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].map(([x, z], i) => <TBox key={i} tex="weathered_planks" size={[0.3, 6, 0.3]} pos={[x, 3, z]} rot={[z * 0.03, 0, -x * 0.03]} scale={1} tint="#b89070" />)}
    {[2.2, 4.2].map((y) => <TBox key={y} tex="weathered_planks" size={[2.9, 0.16, 0.16]} pos={[0, y, 1.3]} rot={[0, 0, 0.5]} scale={1} tint="#b89070" />)}
    <mesh position={[0, 7.6, 0]} castShadow receiveShadow><cylinderGeometry args={[2.1, 2.1, 3.2, 40]} /><Tri tex="raw_plank_wall" scale={0.5} tint="#d8a888" /></mesh>
    <mesh position={[0, 9.85, 0]} castShadow><coneGeometry args={[2.3, 1.3, 40]} /><Tri tex="weathered_planks" scale={0.8} tint="#906858" /></mesh>
    {[6.4, 7.6, 8.8].map((y) => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[2.13, 2.13, 0.1, 40]} /><meshStandardMaterial color="#2a2a30" metalness={0.6} roughness={0.45} /></mesh>)}
  </group>
);

export const Fence: React.FC<{ from: V3; to: V3; color?: string }> = ({ from, to }) => {
  const dx = to[0] - from[0], dz = to[2] - from[2]; const len = Math.hypot(dx, dz); const n = Math.max(2, Math.round(len / 1.6));
  const yaw = Math.atan2(dx, dz);
  return (
    <group position={from} rotation={[0, yaw, 0]}>
      {Array.from({ length: n + 1 }).map((_, i) => <TBox key={i} tex="weathered_planks" size={[0.14, 1.1, 0.14]} pos={[0, 0.55, (i * len) / n]} rot={[0, 0, (i % 3 - 1) * 0.04]} scale={1.2} tint="#b89070" />)}
      {[0.4, 0.85].map((y) => <TBox key={y} tex="weathered_planks" size={[0.06, 0.14, len]} pos={[0, y, len / 2]} scale={0.8} tint="#b89070" />)}
    </group>
  );
};

export const Bunting: React.FC<{ from: V3; to: V3; colors?: string[] }> = ({ from, to, colors = ["#d9542b", "#e8c84a", "#2f9ac9", "#f4f0e6"] }) => {
  const n = 14; const items = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n; const sag = Math.sin(k * Math.PI) * 0.6;
    const p: V3 = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - sag, from[2] + (to[2] - from[2]) * k];
    items.push(<mesh key={i} position={[p[0], p[1] - 0.18, p[2]]} rotation={[0, Math.atan2(to[0] - from[0], to[2] - from[2]) + Math.PI / 2, Math.PI]}><coneGeometry args={[0.16, 0.36, 3]} /><meshStandardMaterial color={colors[i % colors.length]} side={THREE.DoubleSide} /></mesh>);
  }
  return <group>{items}</group>;
};

export const Bookshelf: React.FC<{ pos: V3; rot?: number }> = ({ pos, rot = 0 }) => {
  const books = useMemo(() => {
    const out: { x: number; y: number; h: number; w: number; c: string }[] = [];
    const cols = ["#8a2a2a", "#2f5a3a", "#1f3a5c", "#c9a227", "#5a3a5a", "#d9542b", "#e8e0d0"];
    let s = 7;
    for (let row = 0; row < 4; row++) { let x = -0.85; while (x < 0.8) { s = (s * 9301 + 49297) % 233280; const w = 0.08 + (s / 233280) * 0.08; const h = 0.34 + ((s * 7) % 100) / 100 * 0.16; out.push({ x: x + w / 2, y: 0.25 + row * 0.62 + h / 2, h, w, c: cols[s % cols.length] }); x += w + 0.01; } }
    return out;
  }, []);
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Box size={[1.9, 2.7, 0.08]} pos={[0, 1.35, -0.2]} color="#4a2f1e" />
      {[-0.95, 0.95].map((x) => <Box key={x} size={[0.08, 2.7, 0.45]} pos={[x, 1.35, 0]} color="#5a3a26" />)}
      {[0.22, 0.84, 1.46, 2.08, 2.68].map((y) => <Box key={y} size={[1.9, 0.06, 0.45]} pos={[0, y, 0]} color="#5a3a26" />)}
      {books.map((b, i) => <Box key={i} size={[b.w, b.h, 0.3]} pos={[b.x, b.y, 0.02]} color={b.c} shadow={false} />)}
    </group>
  );
};

export const Frame: React.FC<{ pos: V3; w?: number; h?: number; rotY?: number; art?: string }> = ({ pos, w = 1, h = 1.3, rotY = 0, art = "#c9a26a" }) => (
  <group position={pos} rotation={[0, rotY, 0]}>
    <Box size={[w, h, 0.06]} pos={[0, 0, 0]} color="#c9a227" />
    <Box size={[w * 0.8, h * 0.8, 0.02]} pos={[0, 0, 0.035]} color={art} shadow={false} />
    <mesh position={[0, h * 0.05, 0.05]}><circleGeometry args={[w * 0.22, 20]} /><meshStandardMaterial color="#f4f0e6" /></mesh>
  </group>
);

export const Plant: React.FC<{ pos: V3; s?: number }> = ({ pos, s = 1 }) => (
  <group position={pos} scale={s}>
    <Cyl r={0.32} r2={0.24} h={0.6} pos={[0, 0.3, 0]} color="#b8623a" />
    {Array.from({ length: 7 }).map((_, i) => {
      const a = (i / 7) * Math.PI * 2; return (
        <mesh key={i} position={[Math.sin(a) * 0.2, 1.0, Math.cos(a) * 0.2]} rotation={[Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]} castShadow>
          <coneGeometry args={[0.16, 1.0, 6]} /><meshStandardMaterial color={i % 2 ? "#3f7a3a" : "#4f8f44"} roughness={0.9} />
        </mesh>
      );
    })}
  </group>
);

export const Rug: React.FC<{ pos: V3; w?: number; d?: number; a?: string; b?: string }> = ({ pos, w = 3.2, d = 2.2, a = "#8a2a2a", b = "#c9a227" }) => (
  <group position={pos}>
    <Box size={[w, 0.02, d]} pos={[0, 0.011, 0]} map={rugTex(a, b)} shadow={false} rough={0.95} />
  </group>
);

export const Chair: React.FC<{ pos: V3; rot?: number; color?: string }> = ({ pos, rot = 0, color = "#6a3a26" }) => (
  <group position={pos} rotation={[0, rot, 0]}>
    <Box size={[0.6, 0.1, 0.6]} pos={[0, 0.5, 0]} color={color} />
    <Box size={[0.6, 0.8, 0.1]} pos={[0, 0.95, -0.27]} color={color} />
    {[[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([x, z], i) => <Box key={i} size={[0.06, 0.5, 0.06]} pos={[x, 0.25, z]} color="#3a2418" shadow={false} />)}
  </group>
);

export const Cabinet: React.FC<{ pos: V3; rot?: number }> = ({ pos, rot = 0 }) => (
  <group position={pos} rotation={[0, rot, 0]}>
    <Box size={[0.8, 1.5, 0.6]} pos={[0, 0.75, 0]} color="#6a6a5a" />
    {[0.35, 0.8, 1.25].map((y) => <Box key={y} size={[0.7, 0.36, 0.02]} pos={[0, y, 0.31]} color="#7a7a6a" shadow={false} />)}
    {[0.4, 0.85, 1.3].map((y) => <Box key={y} size={[0.2, 0.04, 0.04]} pos={[0, y, 0.33]} color="#d9c27a" shadow={false} />)}
    <Box size={[0.3, 0.08, 0.22]} pos={[0.1, 1.55, 0]} color="#efe9da" />
  </group>
);

export const HangingLamp: React.FC<{ pos: V3 }> = ({ pos }) => (
  <group position={pos}>
    <Cyl r={0.015} h={1.2} pos={[0, 0.6, 0]} color="#1c1c22" />
    <mesh position={[0, 0, 0]} castShadow><coneGeometry args={[0.35, 0.3, 16, 1, true]} /><meshStandardMaterial color="#2f5a3a" side={THREE.DoubleSide} /></mesh>
    <mesh position={[0, -0.12, 0]}><sphereGeometry args={[0.09, 12, 8]} /><meshStandardMaterial color="#fff4d0" emissive="#ffd9a0" emissiveIntensity={2} /></mesh>
  </group>
);

// Nuvens 3D fofas (v3.6): grupos de esferas brancas com contorno de tinta, derivando devagar no céu
export const Clouds: React.FC<{ seed?: number; tint?: string }> = ({ seed = 1, tint = "#ffffff" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const t = f / fps;
  const clouds = useMemo(() => {
    let s = seed * 9301 + 7; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 14 }).map((_, i) => {
      const a = (i / 14) * Math.PI * 2 + r() * 0.4, d = 90 + r() * 80;
      const puffs = Array.from({ length: 5 + Math.floor(r() * 3) }).map((__, k) => ({ x: (k - 3) * (3 + r() * 2), y: r() * 3 + (k % 2) * 1.5, z: (r() - 0.5) * 4, r: 3.5 + r() * 3 }));
      return { pos: [Math.sin(a) * d, 32 + r() * 26, Math.cos(a) * d] as V3, yaw: a + Math.PI / 2, s: 0.8 + r() * 0.7, puffs };
    });
  }, [seed]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: tint, roughness: 1, emissive: tint, emissiveIntensity: 0.35 }), [tint]);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 20, 14), []);
  return (
    <group position={[t * 0.4, 0, 0]}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} rotation={[0, c.yaw, 0]} scale={[c.s, c.s * 0.75, c.s]}>
          {c.puffs.map((p, k) => <mesh key={k} geometry={geo} material={mat} position={[p.x, p.y, p.z]} scale={p.r} />)}
          <mesh geometry={geo} material={mat} position={[0, -1.2, 0]} scale={[11, 2.2, 4]} />
        </group>
      ))}
    </group>
  );
};
