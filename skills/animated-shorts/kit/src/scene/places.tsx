// Cenários montados pelo agente (v3.7): uma BASE (rua, praça, campo, deserto, praia, sala, floresta, porto) +
// uma lista de PEÇAS (casas, lojas, árvores, balcões, prateleiras, placas...) com posição, giro, cor e texto.
// Tudo no mesmo estilo cartum dos cenários feitos à mão. Coordenadas em metros: x para a direita,
// z negativo = mais ao fundo; a câmera fica do lado +z olhando para -z. Rotação em graus (0 = de frente para a câmera).
import React, { useMemo } from "react";
import { LibraryModel } from "../engine/Env";
import { ModelProp } from "./pbr";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Box, Cyl, Ground, Lamp, Roof, Sign, Window } from "../engine/kit";
import { painted, planks, rng, shade, make, water, bricks } from "../engine/tex";
import { townCobbles, sand, checker } from "./textures";
import type { V3 } from "../engine/Stage";
import catalog from "./catalog.json";
import type { SetDef } from "./sets";
import type { TimeId } from "./types";
import { Umbrella, CafeTable, Luggage, CrateStack, Barrels, Saguaro, Fence, Bunting, Bookshelf, Frame, Plant, Rug, Chair, Cabinet, HangingLamp } from "./dressing";
import { TownHouse, MarketStall, Fountain } from "./town";

export type PieceSpec = { type: string; at: [number, number]; y?: number; rot?: number; scale?: number; color?: string; color2?: string; text?: string; length?: number; file?: string; model?: string; size?: number; pile?: number; moving?: boolean; open?: boolean };
export type PlaceSpec = { fundo?: string; base: string; ground?: string; walls?: string; pieces?: PieceSpec[]; marks?: Record<string, [number, number, number?]> };

// ---------- texturas das bases ----------
const grass = (base = "#7fb24a", rep: [number, number] = [30, 30]) =>
  make("grass" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { const x = r() * 512, y = r() * 512, k = 0.82 + r() * 0.36; g.strokeStyle = shade(base, k); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 6 - r() * 8); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = shade(base, 0.86); g.beginPath(); g.ellipse(r() * 512, r() * 512, 14 + r() * 20, 8 + r() * 10, 0, 0, Math.PI * 2); g.fill(); }
  }, rep);
const dirt = (base = "#c9a673", rep: [number, number] = [30, 30]) =>
  make("dirt" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { g.fillStyle = shade(base, 0.8 + r() * 0.35); g.beginPath(); g.arc(r() * 512, r() * 512, 1 + r() * 3, 0, Math.PI * 2); g.fill(); }
  }, rep);


// ---------- v6: texturas realistas das bases novas (mina, cela, acampamento) ----------
const rockWall = (base = "#a0724a", rep: [number, number] = [4, 2]) =>
  make("rock6" + base, 1024, 1024, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) { const x = r() * 1024, y = r() * 1024, rr = 30 + r() * 110; const grd = g.createRadialGradient(x - rr * 0.3, y - rr * 0.3, 4, x, y, rr); grd.addColorStop(0, shade(base, 1.18 + r() * 0.1)); grd.addColorStop(1, shade(base, 0.78)); g.fillStyle = grd; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(x, y, rr, rr * (0.5 + r() * 0.4), r() * 3, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(40,20,8,${0.25 + r() * 0.3})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * 1024, y = r() * 1024; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 80; y += r() * 50; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,230,200,0.08)"; g.fillRect(r() * 1024, r() * 1024, 2, 2); }
  }, rep);
const cinder = (base = "#c8c4b8", rep: [number, number] = [3, 2]) =>
  make("cinder6" + base, 1024, 1024, (g, r) => {
    g.fillStyle = shade(base, 0.7); g.fillRect(0, 0, 1024, 1024);
    const bw = 256, bh = 128;
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const ox = (y % 2) * bw / 2; g.fillStyle = shade(base, 0.92 + r() * 0.14); g.fillRect(x * bw + ox + 5, y * bh + 5, bw - 10, bh - 10); }
    for (let i = 0; i < 14000; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)"; g.fillRect(r() * 1024, r() * 1024, 2, 2); }
  }, rep);
const dryGround = (base = "#6a5a48", rep: [number, number] = [40, 40]) =>
  make("dry6" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) { g.fillStyle = shade(base, 0.75 + r() * 0.5); g.beginPath(); g.arc(r() * 512, r() * 512, 1 + r() * 4, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 700; i++) { const x = r() * 512, y = r() * 512; g.strokeStyle = shade(base, 1.05 + r() * 0.35); g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 5); g.stroke(); }
    g.globalAlpha = 1;
  }, rep);

// ---------- v6: peças das referências (acampamento, mina, prisão, banco) ----------
const Flame: React.FC<{ s?: number; light?: number }> = ({ s = 1, light = 6 }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const t = f / fps;
  const k = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06;
  return (
    <group scale={s}>
      <mesh position={[0, 0.22 * k, 0]} scale={[1, k, 1]}><coneGeometry args={[0.16, 0.5, 10]} /><meshStandardMaterial color="#ffb040" emissive="#ff8a20" emissiveIntensity={3} transparent opacity={0.9} depthWrite={false} /></mesh>
      <mesh position={[0, 0.16, 0]} scale={[1, k * 0.9, 1]}><coneGeometry args={[0.09, 0.32, 8]} /><meshStandardMaterial color="#fff2b0" emissive="#ffe080" emissiveIntensity={4} /></mesh>
      {light ? <pointLight position={[0, 0.5, 0]} intensity={light * k} distance={9 * s} decay={2} color="#ff9a40" castShadow={false} /> : null}
    </group>
  );
};
const Tent: React.FC<{ color?: string; color2?: string }> = ({ color = "#d8c8a8", color2 = "#7a3a2a" }) => (
  <group>
    <Roof w={3.4} d={3.2} h={2.6} pos={[0, 0, 0]} map={painted(color, [1, 1], 400)} over={0.1} />
    <Box size={[3.5, 0.25, 3.3]} pos={[0, 0.12, 0]} color={color2} shadow={false} />
    <Cyl r={0.05} h={3.2} pos={[0, 1.6, 1.62]} color="#5a3a22" />
    <mesh position={[0, 1.1, 1.66]}><planeGeometry args={[1.1, 2.2]} /><meshStandardMaterial color="#2a1a12" /></mesh>
  </group>
);
const Campfire: React.FC = () => (
  <group>
    {Array.from({ length: 9 }).map((_, i) => { const a = (i / 9) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 0.55, 0.09, Math.sin(a) * 0.55]} scale={[0.16, 0.11, 0.13]} castShadow><dodecahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#6a6460" roughness={0.95} flatShading /></mesh>; })}
    {[0, 1.1, 2.2].map((a, i) => <Cyl key={i} r={0.07} h={0.8} pos={[0, 0.12, 0]} rot={[Math.PI / 2 - 0.25, a, 0]} color="#4a2e1a" />)}
    <group position={[0, 0.1, 0]}><Flame s={1.2} light={9} /></group>
  </group>
);
const Torch: React.FC = () => (<group><Cyl r={0.05} r2={0.07} h={2.2} pos={[0, 1.1, 0]} color="#5a3a22" /><group position={[0, 2.2, 0]}><Flame s={0.7} light={4} /></group></group>);
const Lantern: React.FC<{ color?: string }> = ({ color = "#9a2a22" }) => (
  <group>
    <Cyl r={0.12} h={0.04} pos={[0, 0.34, 0]} color={color} />
    <mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.1, 0.1, 0.26, 12]} /><meshStandardMaterial color="#ffe0a0" emissive="#ffb050" emissiveIntensity={2.4} transparent opacity={0.85} /></mesh>
    <Cyl r={0.12} h={0.05} pos={[0, 0.03, 0]} color={color} />
    <pointLight position={[0, 0.2, 0]} intensity={5} distance={7} decay={2} color="#ffb060" />
  </group>
);
const Bars: React.FC<{ length?: number; color?: string }> = ({ length = 4, color = "#3fb0a0" }) => (
  <group>
    <Box size={[length, 0.12, 0.12]} pos={[0, 2.9, 0]} color={color} />
    <Box size={[length, 0.12, 0.12]} pos={[0, 0.06, 0]} color={color} />
    <Box size={[length, 0.08, 0.08]} pos={[0, 1.4, 0]} color={color} />
    {Array.from({ length: Math.round(length / 0.22) }).map((_, i) => <Cyl key={i} r={0.025} h={2.9} pos={[-length / 2 + 0.11 + i * 0.22, 1.45, 0]} color={color} seg={8} />)}
  </group>
);
const Bunk: React.FC<{ color?: string }> = ({ color = "#9aa4b0" }) => (
  <group>
    {[[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]].map(([x, z], i) => <Box key={i} size={[0.06, 2.0, 0.06]} pos={[x, 1.0, z]} color={color} />)}
    {[0.45, 1.5].map((y) => <group key={y}><Box size={[2.0, 0.08, 0.9]} pos={[0, y, 0]} color={color} /><Box size={[1.9, 0.14, 0.82]} pos={[0, y + 0.1, 0]} color="#e8e4da" /><Box size={[0.9, 0.06, 0.8]} pos={[0.45, y + 0.2, 0]} color="#2a4a7a" /></group>)}
  </group>
);
const Beam: React.FC<{ color?: string }> = ({ color = "#7a5232" }) => (
  <group>
    <Box size={[0.35, 3.4, 0.35]} pos={[-1.8, 1.7, 0]} map={planks(color, [1, 1], true)} />
    <Box size={[0.35, 3.4, 0.35]} pos={[1.8, 1.7, 0]} map={planks(color, [1, 1], true)} />
    <Box size={[4.2, 0.4, 0.4]} pos={[0, 3.5, 0]} map={planks(color, [1, 1])} />
  </group>
);
const Rails: React.FC<{ length?: number }> = ({ length = 20 }) => (
  <group>
    {Array.from({ length: Math.round(length / 0.7) }).map((_, i) => <Box key={i} size={[1.4, 0.08, 0.22]} pos={[0, 0.04, -length / 2 + i * 0.7]} map={planks("#6a4a2e", [1, 1])} shadow={false} />)}
    {[-0.45, 0.45].map((x) => <Box key={x} size={[0.07, 0.1, length]} pos={[x, 0.12, 0]} color="#8a8a90" rough={0.35} />)}
  </group>
);
const MineCart: React.FC<{ color?: string }> = ({ color = "#c0402a" }) => (
  <group>
    <Box size={[1.2, 0.8, 1.6]} pos={[0, 0.75, 0]} map={planks(color, [1, 1], true)} />
    <Box size={[1.1, 0.1, 1.5]} pos={[0, 1.12, 0]} color="#4a3a2a" />
    {[[-0.62, -0.5], [0.62, -0.5], [-0.62, 0.5], [0.62, 0.5]].map(([x, z], i) => <Cyl key={i} r={0.2} h={0.1} pos={[x, 0.25, z]} rot={[0, 0, Math.PI / 2]} color="#2a2a2e" />)}
  </group>
);
const VaultDoor: React.FC = () => (
  <group position={[0, 2.2, 0]}>
    <Cyl r={2.1} h={0.5} rot={[Math.PI / 2, 0, 0]} color="#8a8a90" rough={0.35} />
    <Cyl r={1.6} h={0.3} pos={[0, 0, 0.3]} rot={[Math.PI / 2, 0, 0]} color="#c9a63a" rough={0.3} />
    {Array.from({ length: 6 }).map((_, i) => { const a = (i / 6) * Math.PI * 2; return <Box key={i} size={[0.12, 1.3, 0.12]} pos={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.55]} rot={[0, 0, a + Math.PI / 2]} color="#7a6a3a" />; })}
    <Cyl r={0.3} h={0.3} pos={[0, 0, 0.55]} rot={[Math.PI / 2, 0, 0]} color="#d8c070" />
  </group>
);

// ---------- peças novas ----------
const deg = (d = 0) => (d * Math.PI) / 180;
const leaf = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });

const Tree: React.FC<{ color?: string }> = ({ color = "#5fa344" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const sway = Math.sin((f / fps) * 1.1) * 0.03;
  const m = useMemo(() => leaf(color), [color]);
  return (
    <group rotation={[0, 0, sway]}>
      <Cyl r={0.28} r2={0.36} h={2.6} pos={[0, 1.3, 0]} color="#7a5232" />
      {[[0, 3.6, 0, 1.7], [-1, 3.1, 0.3, 1.2], [1.05, 3.2, -0.2, 1.25], [0.2, 4.6, -0.2, 1.2], [-0.3, 3.4, -0.9, 1.1]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} material={m} castShadow><sphereGeometry args={[r, 18, 14]} /></mesh>
      ))}
    </group>
  );
};
const Pine: React.FC<{ color?: string }> = ({ color = "#3f7f4a" }) => {
  const m = useMemo(() => leaf(color), [color]);
  return (
    <group>
      <Cyl r={0.22} h={1.4} pos={[0, 0.7, 0]} color="#6a4428" />
      {[[1.8, 2.2, 1.6], [1.45, 2.0, 2.9], [1.05, 1.8, 4.0]].map(([r, h, y], i) => <mesh key={i} position={[0, y, 0]} material={m} castShadow><coneGeometry args={[r, h, 12]} /></mesh>)}
    </group>
  );
};
const Bush: React.FC<{ color?: string }> = ({ color = "#5a9a44" }) => {
  const m = useMemo(() => leaf(color), [color]);
  return <group>{[[0, 0.5, 0, 0.7], [0.6, 0.4, 0.1, 0.5], [-0.55, 0.42, 0, 0.55]].map(([x, y, z, r], i) => <mesh key={i} position={[x, y, z]} material={m} castShadow><sphereGeometry args={[r, 14, 10]} /></mesh>)}</group>;
};
const Rock: React.FC<{ color?: string }> = ({ color = "#9a9086" }) => (
  <mesh position={[0, 0.35, 0]} scale={[1, 0.65, 0.85]} castShadow><dodecahedronGeometry args={[0.6, 0]} /><meshStandardMaterial color={color} roughness={0.95} flatShading /></mesh>
);
const Flowers: React.FC<{ color?: string }> = ({ color }) => {
  const r = rng(7); const cols = color ? [color] : ["#e0435a", "#f4d03f", "#ffffff", "#f2a0c0", "#9a6ad8"];
  return <group>{Array.from({ length: 22 }).map((_, i) => { const x = (r() - 0.5) * 2, z = (r() - 0.5) * 1.4; return (
    <group key={i} position={[x, 0, z]}><Cyl r={0.015} h={0.35} pos={[0, 0.17, 0]} color="#3f7f3a" /><mesh position={[0, 0.37, 0]}><sphereGeometry args={[0.08, 8, 6]} /><meshStandardMaterial color={cols[i % cols.length]} /></mesh></group>); })}</group>;
};
const Haystack: React.FC = () => (
  <group><mesh position={[0, 0.8, 0]} castShadow><sphereGeometry args={[1.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 1.7]} /><meshStandardMaterial color="#e0b850" roughness={1} /></mesh>
    <Cyl r={1.2} h={0.5} pos={[0, 0.25, 0]} color="#d4a840" /></group>
);
const Sacks: React.FC<{ color?: string }> = ({ color = "#c9b48a" }) => (
  <group>{[[0, 0.35, 0], [0.62, 0.35, 0.1], [0.3, 0.9, 0.05]].map(([x, y, z], i) => <mesh key={i} position={[x, y, z]} scale={[0.36, 0.38, 0.3]} castShadow><sphereGeometry args={[1, 14, 10]} /><meshStandardMaterial color={shade(color, 1 - i * 0.06)} roughness={1} /></mesh>)}</group>
);
const Coins: React.FC = () => {
  const r = rng(3);
  return <group>{Array.from({ length: 26 }).map((_, i) => { const a = r() * Math.PI * 2, d = r() * 0.4, y = 0.02 + (0.45 - d) * 0.5 * r(); return (
    <mesh key={i} position={[Math.cos(a) * d, y, Math.sin(a) * d]} rotation={[r() * 0.6, 0, r() * 0.6]}><cylinderGeometry args={[0.07, 0.07, 0.02, 14]} /><meshStandardMaterial color="#e9c35a" metalness={0.7} roughness={0.3} emissive="#7a5a10" emissiveIntensity={0.25} /></mesh>); })}</group>;
};
const Cart: React.FC<{ color?: string }> = ({ color = "#9a6a3a" }) => (
  <group>
    <Box size={[2.2, 0.5, 1.3]} pos={[0, 0.9, 0]} color={color} />
    {[-0.66, 0.66].map((z) => <Box key={z} size={[2.2, 0.35, 0.08]} pos={[0, 1.3, z]} color={shade(color, 0.85)} />)}
    {[-0.8, 0.8].map((x) => [-0.72, 0.72].map((z) => (
      <group key={`${x}${z}`} position={[x, 0.55, z]} rotation={[Math.PI / 2, 0, 0]}><mesh castShadow><torusGeometry args={[0.45, 0.06, 8, 20]} /><meshStandardMaterial color="#4a3020" /></mesh><Cyl r={0.06} h={0.12} pos={[0, 0, 0]} color="#4a3020" /></group>
    )))}
    <Box size={[1.4, 0.06, 0.06]} pos={[1.8, 0.7, 0.3]} color="#6a4428" /><Box size={[1.4, 0.06, 0.06]} pos={[1.8, 0.7, -0.3]} color="#6a4428" />
    <Sacks />
  </group>
);
const Boat: React.FC<{ color?: string }> = ({ color = "#c2562e" }) => (
  <group>
    <mesh position={[0, 0.35, 0]} scale={[1, 0.5, 0.42]} castShadow><sphereGeometry args={[1.6, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
    <Box size={[0.1, 0.08, 1.3]} pos={[0, 0.4, 0]} color="#f4f0e6" />
    <Cyl r={0.05} h={2.6} pos={[0.2, 1.6, 0]} color="#6a4428" />
    <mesh position={[0.85, 1.9, 0]}><planeGeometry args={[1.2, 1.8]} /><meshStandardMaterial color="#f4f0e6" side={THREE.DoubleSide} /></mesh>
  </group>
);
const Counter: React.FC<{ color?: string; color2?: string }> = ({ color = "#8a5a32", color2 = "#c9a26a" }) => (
  <group>
    <Box size={[3, 1.05, 0.8]} pos={[0, 0.53, 0]} color={color} />
    <Box size={[3.15, 0.08, 0.95]} pos={[0, 1.08, 0]} color={color2} />
    {[-1, 0, 1].map((x) => <Box key={x} size={[0.8, 0.6, 0.02]} pos={[x, 0.55, 0.41]} color={shade(color, 0.85)} shadow={false} />)}
  </group>
);
const JAR_COLORS = ["#c94a3a", "#3a8a5a", "#3a6ac9", "#e0b030", "#8a4ac9", "#e07a30"];
const Shelf: React.FC<{ color?: string }> = ({ color = "#6a4428" }) => {
  const r = rng(11);
  return (
    <group>
      <Box size={[2.4, 2.8, 0.08]} pos={[0, 1.4, -0.25]} color={shade(color, 0.8)} />
      {[-1.2, 1.2].map((x) => <Box key={x} size={[0.08, 2.8, 0.5]} pos={[x, 1.4, 0]} color={color} />)}
      {[0.1, 0.8, 1.5, 2.2, 2.8].map((y) => <Box key={y} size={[2.4, 0.06, 0.5]} pos={[0, y, 0]} color={color} />)}
      {[0.8, 1.5, 2.2].flatMap((y, row) => Array.from({ length: 7 }).map((_, i) => { const h = 0.25 + r() * 0.2, c = JAR_COLORS[(i + row * 2) % JAR_COLORS.length]; return (
        <group key={`${row}${i}`} position={[-1.0 + i * 0.33, y + 0.03 + h / 2, 0.02]}>
          <mesh castShadow><cylinderGeometry args={[0.1, 0.1, h, 12]} /><meshStandardMaterial color={c} roughness={0.2} metalness={0.1} transparent opacity={0.9} /></mesh>
          <mesh position={[0, h / 2 + 0.03, 0]}><cylinderGeometry args={[0.06, 0.06, 0.06, 10]} /><meshStandardMaterial color="#e8e0d0" /></mesh>
        </group>); }))}
    </group>
  );
};
const Bottles: React.FC = () => (
  <group>{[0, 1, 2, 3].map((i) => <group key={i} position={[-0.3 + i * 0.2, 0, (i % 2) * 0.1]}>
    <mesh position={[0, 0.16, 0]} castShadow><cylinderGeometry args={[0.07, 0.07, 0.32, 12]} /><meshStandardMaterial color={JAR_COLORS[i]} roughness={0.15} transparent opacity={0.85} /></mesh>
    <mesh position={[0, 0.37, 0]}><cylinderGeometry args={[0.03, 0.05, 0.1, 10]} /><meshStandardMaterial color={JAR_COLORS[i]} /></mesh></group>)}</group>
);
const Table: React.FC<{ color?: string }> = ({ color = "#9a6a3a" }) => (
  <group><Box size={[2, 0.08, 1.1]} pos={[0, 0.82, 0]} color={color} />
    {[[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]].map(([x, z], i) => <Box key={i} size={[0.08, 0.8, 0.08]} pos={[x, 0.4, z]} color={shade(color, 0.8)} />)}</group>
);
const Stove: React.FC = () => (
  <group><Box size={[1.2, 0.9, 0.8]} pos={[0, 0.45, 0]} color="#2a2a30" /><Box size={[0.5, 0.35, 0.02]} pos={[0, 0.45, 0.41]} color="#e06a2a" shadow={false} />
    <Cyl r={0.12} h={2.2} pos={[0.35, 2.0, -0.2]} color="#2a2a30" /><Cyl r={0.22} r2={0.2} h={0.3} pos={[-0.25, 1.05, 0]} color="#8a8a90" /></group>
);
const Bed: React.FC<{ color?: string }> = ({ color = "#4a7fc9" }) => (
  <group><Box size={[1.3, 0.45, 2.1]} pos={[0, 0.3, 0]} color="#8a5a32" /><Box size={[1.25, 0.2, 2.0]} pos={[0, 0.6, 0]} color={color} />
    <Box size={[0.9, 0.18, 0.4]} pos={[0, 0.78, -0.75]} color="#f4f0e6" /><Box size={[1.3, 1.0, 0.1]} pos={[0, 0.7, -1.05]} color="#6a4428" /></group>
);
const Bench: React.FC<{ color?: string }> = ({ color = "#8a5a32" }) => (
  <group><Box size={[2, 0.08, 0.5]} pos={[0, 0.48, 0]} color={color} /><Box size={[2, 0.4, 0.06]} pos={[0, 0.8, -0.23]} color={color} />
    {[-0.85, 0.85].map((x) => <Box key={x} size={[0.08, 0.48, 0.45]} pos={[x, 0.24, 0]} color="#2a2a30" />)}</group>
);
const Well: React.FC = () => (
  <group><Cyl r={0.9} h={0.9} pos={[0, 0.45, 0]} map={bricks("#a89880", [3, 1], "#6a5a48")} />
    {[-0.8, 0.8].map((x) => <Box key={x} size={[0.12, 2, 0.12]} pos={[x, 1.4, 0]} color="#6a4428" />)}
    <Roof w={2} d={1.4} h={0.6} pos={[0, 2.4, 0]} color="#a8574a" over={0.1} /><Cyl r={0.06} h={1.6} pos={[0, 1.8, 0]} rot={[0, 0, Math.PI / 2]} color="#6a4428" /></group>
);
const Church: React.FC<{ color?: string; color2?: string }> = ({ color = "#f2e6cc", color2 = "#8a3a2e" }) => (
  <group>
    <Box size={[7, 7, 10]} pos={[0, 3.5, 0]} map={painted(color, [1, 1], 260)} />
    <Roof w={7} d={10} h={3} pos={[0, 7, 0]} color={color2} over={0.3} />
    <Box size={[3, 12, 3]} pos={[0, 6, 5.5]} map={painted(color, [1, 1], 200)} />
    <mesh position={[0, 13.6, 5.5]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[2.3, 3.2, 4]} /><meshStandardMaterial color={color2} /></mesh>
    <Box size={[0.2, 1.4, 0.2]} pos={[0, 15.9, 5.5]} color="#e9c35a" /><Box size={[0.8, 0.2, 0.2]} pos={[0, 16.1, 5.5]} color="#e9c35a" />
    <mesh position={[0, 9.5, 7.02]}><circleGeometry args={[0.8, 24]} /><meshStandardMaterial color="#f7f2e6" /></mesh>
    <Box size={[1.6, 2.8, 0.1]} pos={[0, 1.4, 7.02]} color="#6a3a22" />
  </group>
);
const Barn: React.FC<{ color?: string }> = ({ color = "#b8432c" }) => (
  <group>
    <Box size={[8, 5, 9]} pos={[0, 2.5, 0]} map={planks(color, [3, 1], true)} />
    <Roof w={8} d={9} h={3.2} pos={[0, 5, 0]} color="#5a4a42" over={0.4} />
    <Box size={[3, 3.6, 0.1]} pos={[0, 1.8, 4.52]} color="#f4f0e6" />
    <Box size={[2.8, 3.4, 0.12]} pos={[0, 1.8, 4.55]} color={shade(color, 0.85)} />
    {[1, -1].map((s) => <Box key={s} size={[0.18, 4.3, 0.06]} pos={[0, 1.8, 4.62]} rot={[0, 0, s * 0.68]} color="#f4f0e6" shadow={false} />)}
  </group>
);
const Windmill: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  return (
    <group>
      <Cyl r={1.4} r2={2.2} h={8} pos={[0, 4, 0]} color="#f2e6cc" />
      <mesh position={[0, 8.9, 0]} castShadow><coneGeometry args={[1.7, 1.8, 16]} /><meshStandardMaterial color="#8a3a2e" /></mesh>
      <group position={[0, 7.6, 1.6]} rotation={[0, 0, (f / fps) * 0.8]}>
        {[0, 1, 2, 3].map((i) => <group key={i} rotation={[0, 0, (i * Math.PI) / 2]}><Box size={[0.25, 4.2, 0.08]} pos={[0, 2.2, 0]} color="#6a4428" /><Box size={[0.9, 3.2, 0.04]} pos={[0.5, 2.5, 0]} color="#f4f0e6" /></group>)}
      </group>
    </group>
  );
};
const Wall: React.FC<{ length?: number; color?: string }> = ({ length = 6, color = "#b8a890" }) => (
  <group><Box size={[length, 1.4, 0.5]} pos={[0, 0.7, 0]} map={bricks(color, [length / 1.5, 1], shade(color, 0.6))} /><Box size={[length + 0.1, 0.12, 0.6]} pos={[0, 1.46, 0]} color={shade(color, 0.85)} /></group>
);
const Chalkboard: React.FC<{ text?: string }> = ({ text = "" }) => (
  <group><Sign lines={[text || " "]} pos={[0, 1.6, 0]} w={2.2} h={1.3} bg="#2f4a3a" fg="#f4f0e6" />
    {[-0.9, 0.9].map((x) => <Box key={x} size={[0.08, 1.5, 0.08]} pos={[x, 0.75, -0.1]} rot={[0.12, 0, 0]} color="#6a4428" />)}</group>
);
const Signpost: React.FC<{ text?: string; color?: string }> = ({ text = "", color = "#163b2c" }) => (
  <group><Cyl r={0.08} h={2.8} pos={[0, 1.4, 0]} color="#6a4428" /><Sign lines={[text || " "]} pos={[0, 2.4, 0.06]} w={1.9} h={0.7} bg={color} /></group>
);
const Scale: React.FC = () => (
  <group><Cyl r={0.18} h={0.06} pos={[0, 0.03, 0]} color="#8a6a2a" /><Cyl r={0.025} h={0.6} pos={[0, 0.33, 0]} color="#c9a227" />
    <Box size={[0.8, 0.03, 0.03]} pos={[0, 0.62, 0]} color="#c9a227" />
    {[-0.38, 0.38].map((x) => <group key={x}><Cyl r={0.005} h={0.25} pos={[x, 0.5, 0]} color="#3a3a3a" /><Cyl r={0.13} r2={0.08} h={0.04} pos={[x, 0.37, 0]} color="#c9a227" /></group>)}</group>
);
const WallWindow: React.FC<{ open?: boolean }> = ({ open }) => (
  <group><Window w={1.6} h={1.8} pos={[0, 2.1, 0]} lit={false} panes={[2, 3]} frame="#f7f2e6" /><Box size={[1.9, 0.12, 0.25]} pos={[0, 1.15, 0.1]} color="#f7f2e6" />
    {open && <WindowView />}</group>
);
// v72a: toldo de parede de verdade — pano listrado inclinado + franja recortada na frente
const WallAwning: React.FC<{ length: number; a: string; b: string }> = ({ length, a, b }) => {
  const n = Math.max(4, Math.round(length / 0.45));
  const tex = useMemo(() => { const c = document.createElement("canvas"); c.width = n * 32; c.height = 32; const g = c.getContext("2d")!; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 32, 0, 32, 32); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, [n, a, b]);
  const d = 1.1, ang = 0.75, zf = Math.sin(ang) * d + 0.05, yf = -Math.cos(ang) * d;
  return <group>
    <mesh position={[0, yf / 2, zf / 2]} rotation={[ang - Math.PI / 2, 0, 0]} castShadow receiveShadow><planeGeometry args={[length, d]} /><meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} /></mesh>
    {Array.from({ length: n }).map((_, i) => <mesh key={i} position={[-length / 2 + (i + 0.5) * (length / n), yf - 0.08, zf + 0.012]} castShadow><circleGeometry args={[length / n / 2, 16, Math.PI, Math.PI]} /><meshStandardMaterial color={i % 2 ? b : a} side={THREE.DoubleSide} roughness={0.8} /></mesh>)}
    <mesh position={[0, yf - 0.03, zf]} castShadow><boxGeometry args={[length, 0.1, 0.02]} /><meshStandardMaterial map={tex} roughness={0.8} /></mesh>
  </group>;
};
// v72a: janela com vista de dia (céu claro, árvores e casas) e luz quente entrando — "open": true na peça window
const WindowView: React.FC = () => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 320; c.height = 360; const g = c.getContext("2d")!;
    const sky = g.createLinearGradient(0, 0, 0, 360); sky.addColorStop(0, "#8ec9ee"); sky.addColorStop(0.55, "#d9eef7"); sky.addColorStop(1, "#ffe9b8"); g.fillStyle = sky; g.fillRect(0, 0, 320, 360);
    const sun = g.createRadialGradient(250, 70, 5, 250, 70, 120); sun.addColorStop(0, "rgba(255,244,210,1)"); sun.addColorStop(1, "rgba(255,244,210,0)"); g.fillStyle = sun; g.fillRect(0, 0, 320, 360);
    [["#e8c9a0", 10, 150, 90, 210], ["#f0b48a", 95, 180, 80, 180], ["#e9d8b4", 170, 140, 100, 220], ["#d9a07a", 260, 170, 70, 190]].forEach(([col, x, y, w, h]) => { g.fillStyle = col as string; g.fillRect(x as number, y as number, w as number, h as number); g.fillStyle = "rgba(90,120,160,0.55)"; for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) g.fillRect((x as number) + 12 + j * ((w as number) / 2), (y as number) + 18 + k * 40, 16, 22); });
    [[40, 260, 70, "#5f9b4a"], [130, 280, 60, "#4e8a3f"], [215, 255, 75, "#6aa552"], [300, 285, 55, "#4e8a3f"]].forEach(([x, y, r, col]) => { g.fillStyle = col as string; g.beginPath(); g.arc(x as number, y as number, r as number, 0, Math.PI * 2); g.fill(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return <group>
    <mesh position={[0, 2.1, 0.02]}><planeGeometry args={[1.6, 1.8]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
    <pointLight position={[0, 2.3, 1.6]} color="#ffd9a0" intensity={7} distance={10} decay={1.4} />
  </group>;
};
const Door: React.FC<{ color?: string }> = ({ color = "#6a3a22" }) => (
  <group><Box size={[1.3, 2.4, 0.1]} pos={[0, 1.2, 0]} color={color} /><Box size={[1.5, 0.12, 0.14]} pos={[0, 2.45, 0]} color="#f7f2e6" />
    <mesh position={[0.45, 1.2, 0.07]}><sphereGeometry args={[0.06, 10, 8]} /><meshStandardMaterial color="#e9c35a" metalness={0.6} /></mesh></group>
);
const Shop: React.FC<{ color?: string; color2?: string; text?: string; seed: number }> = ({ color, color2 = "#c94a3a", text = "", seed }) => (
  <group>
    <TownHouse pos={[0, 0, -3.5]} rotY={0} w={7} h={6.5} seed={seed} wall={color} />
    <Sign lines={[text || " "]} pos={[0, 3.6, 0.1]} w={4.2} h={0.9} bg="#163b2c" />
    <AwningStripe pos={[0, 2.9, 0.6]} a={color2} />
  </group>
);
const AwningStripe: React.FC<{ pos: V3; a: string; b?: string }> = ({ pos, a, b = "#f7f2e6" }) => {
  const tex = useMemo(() => { const c = document.createElement("canvas"); c.width = 256; c.height = 16; const g = c.getContext("2d")!; for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 25.6, 0, 26, 16); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, [a, b]);
  return <mesh position={pos} rotation={[0.45, 0, 0]} castShadow><boxGeometry args={[5, 0.05, 1.4]} /><meshStandardMaterial map={tex} /></mesh>;
};


// ---------- v6.6: elevador de contrapeso / prisão industrial (correntes, sino, contrapeso, escada, plataforma, grade) ----------
const steelPlate = (base = "#5a5e62", rep: [number, number] = [2, 2]) =>
  make("steel66" + base, 1024, 1024, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.06)"; g.fillRect(r() * 1024, r() * 1024, 2, 2); }
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const px = x * 512, py = y * 512;
      g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 6; g.strokeRect(px + 3, py + 3, 506, 506);
      g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 2; g.strokeRect(px + 9, py + 9, 494, 494);
      for (let k = 0; k < 8; k++) for (const [rx, ry] of [[px + 24 + k * 66, py + 24], [px + 24 + k * 66, py + 488], [px + 24, py + 24 + k * 66], [px + 488, py + 24 + k * 66]]) {
        g.fillStyle = "rgba(20,20,22,0.8)"; g.beginPath(); g.arc(rx + 2, ry + 2, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = shade(base, 1.35); g.beginPath(); g.arc(rx, ry, 6, 0, Math.PI * 2); g.fill();
      }
    }
    for (let i = 0; i < 26; i++) { const x = r() * 1024, y = r() * 600; const grd = g.createLinearGradient(x, y, x, y + 200 + r() * 200); grd.addColorStop(0, "rgba(140,70,30,0.55)"); grd.addColorStop(1, "rgba(140,70,30,0)"); g.fillStyle = grd; g.fillRect(x, y, 6 + r() * 14, 400); }
  }, rep);
const treadPlate = (base = "#4a4c50", rep: [number, number] = [6, 6]) =>
  make("tread66" + base, 512, 512, (g, r) => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) for (let x = 0; x < 512; x += 32) { g.save(); g.translate(x + 16, y + 16); g.rotate(((x + y) / 32) % 2 ? 0.8 : -0.8); g.fillStyle = shade(base, 1.3); g.fillRect(-10, -2.5, 20, 5); g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(-10, 2.5, 20, 2); g.restore(); }
    for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(160,90,40,0.10)"; g.fillRect(r() * 512, r() * 512, 2, 2); }
  }, rep);
const IRON = "#3a3c40";
// corrente vertical: elos alternados; moving = os elos correm (a cabine está descendo)
const ChainLine: React.FC<{ h: number; moving?: boolean; color?: string; x?: number }> = ({ h, moving, color = "#6a6c70", x = 0 }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const L = 0.16, n = Math.ceil(h / L) + 1, off = moving ? ((f / fps) * 0.35) % (L * 2) : 0;
  return <group position={[x, 0, 0]}>{Array.from({ length: n }).map((_, i) => {
    const y = i * L - off; if (y < 0 || y > h) return null;
    return <mesh key={i} position={[0, y, 0]} rotation={[0, i % 2 ? Math.PI / 2 : 0, 0]} castShadow><torusGeometry args={[0.07, 0.022, 8, 16]} /><meshStandardMaterial color={color} metalness={0.8} roughness={0.35} /></mesh>;
  })}</group>;
};
const Chains: React.FC<{ length?: number; moving?: boolean; color?: string }> = ({ length = 4, moving, color }) => (
  <group><ChainLine h={length} moving={moving} color={color} x={-0.3} /><ChainLine h={length} moving={moving} color={color} x={0.3} />
    <Box size={[0.9, 0.18, 0.3]} pos={[0, 0.05, 0]} color={IRON} /></group>
);
const Bell: React.FC<{ moving?: boolean; color?: string }> = ({ moving, color = "#c9a03a" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const sw = moving ? Math.sin((f / fps) * 9) * 0.45 : 0;
  return (
    <group>
      <Box size={[0.12, 0.9, 0.12]} pos={[0, 2.6, -0.05]} color={IRON} />
      <Box size={[0.12, 0.12, 0.6]} pos={[0, 3.0, 0.22]} color={IRON} />
      <group position={[0, 2.95, 0.5]} rotation={[0, 0, sw]}>
        <mesh position={[0, -0.28, 0]} castShadow><cylinderGeometry args={[0.12, 0.3, 0.42, 24, 1, true]} /><meshStandardMaterial color={color} metalness={0.85} roughness={0.25} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -0.06, 0]}><sphereGeometry args={[0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={color} metalness={0.85} roughness={0.25} /></mesh>
        <mesh position={[0, -0.5, 0]}><torusGeometry args={[0.3, 0.03, 8, 24]} /><meshStandardMaterial color={shade(color, 0.8)} metalness={0.85} roughness={0.25} /></mesh>
        <mesh position={[Math.sin(sw * 1.4) * 0.12, -0.46, 0]}><sphereGeometry args={[0.06, 10, 8]} /><meshStandardMaterial color={IRON} /></mesh>
      </group>
    </group>
  );
};
const Counterweight: React.FC<{ moving?: boolean; color?: string; length?: number }> = ({ moving, color = "#2e3034", length = 5 }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const y = 1 + (moving ? ((f / fps) * 0.35) % 2.5 : 0);
  return (
    <group>
      <group position={[0, y, 0]}>
        <Box size={[1.1, 1.6, 0.8]} pos={[0, 0.8, 0]} map={steelPlate(color, [1, 1])} />
        {[0.3, 0.8, 1.3].map((yy) => <Box key={yy} size={[1.16, 0.08, 0.86]} pos={[0, yy, 0]} color={shade(color, 0.7)} />)}
        <group position={[0, 1.6, 0]}><ChainLine h={length} moving={false} x={0} /></group>
      </group>
      {[-0.75, 0.75].map((x) => <Box key={x} size={[0.12, length + 3, 0.12]} pos={[x, (length + 3) / 2, 0]} color={IRON} />)}
    </group>
  );
};
const Ladder: React.FC<{ length?: number; color?: string }> = ({ length = 5, color = IRON }) => (
  <group>{[-0.3, 0.3].map((x) => <Box key={x} size={[0.07, length, 0.07]} pos={[x, length / 2, 0]} color={color} />)}
    {Array.from({ length: Math.floor(length / 0.35) }).map((_, i) => <Cyl key={i} r={0.025} h={0.6} pos={[0, 0.3 + i * 0.35, 0]} rot={[0, 0, Math.PI / 2]} color={shade(color, 1.3)} />)}</group>
);
const Platform: React.FC<{ length?: number; color?: string }> = ({ length = 4, color = "#4a4c50" }) => (
  <group>
    <Box size={[length, 0.12, 2.4]} pos={[0, 0, 0]} map={treadPlate(color, [length / 2, 1.2])} />
    <Box size={[length, 0.06, 0.06]} pos={[0, 1.1, -1.15]} color="#c9a03a" />
    {Array.from({ length: Math.floor(length) + 1 }).map((_, i) => <Box key={i} size={[0.06, 1.1, 0.06]} pos={[-length / 2 + i * (length / Math.floor(length)), 0.55, -1.15]} color={IRON} />)}
    {[-length / 2 + 0.3, length / 2 - 0.3].map((x) => <Box key={x} size={[0.14, 3, 0.14]} pos={[x, -1.5, 1]} color={IRON} />)}
  </group>
);
// grade deslizante: open = puxada para o lado (passagem aberta)
const Grate: React.FC<{ length?: number; open?: boolean; color?: string }> = ({ length = 2.2, open, color = IRON }) => (
  <group>
    <Box size={[length + 0.3, 0.14, 0.14]} pos={[0, 2.6, 0]} color={shade(color, 0.8)} />
    <group position={[open ? length * 0.85 : 0, 0, 0.08]}>
      {Array.from({ length: Math.round(length / 0.22) + 1 }).map((_, i) => <Cyl key={i} r={0.03} h={2.5} pos={[-length / 2 + i * 0.22, 1.25, 0]} color={color} />)}
      {[0.15, 1.25, 2.4].map((y) => <Box key={y} size={[length, 0.07, 0.05]} pos={[0, y, 0]} color={color} />)}
      {Array.from({ length: Math.round(length / 0.44) }).map((_, i) => <Box key={i} size={[0.04, 1.1, 0.03]} pos={[-length / 2 + 0.22 + i * 0.44, 0.7, 0.03]} rot={[0, 0, 0.5]} color={color} />)}
    </group>
  </group>
);
const ElevatorShaft: React.FC = () => (
  <group>{[-1, 1].map((sd) => <group key={sd}><Box size={[0.25, 14, 0.25]} pos={[sd * 3.3, 7, -4.6]} color={IRON} /><Box size={[0.25, 14, 0.25]} pos={[sd * 3.3, 7, 3]} color={IRON} /></group>)}</group>
);

// ---------- registro das peças ----------
type PieceRender = (p: PieceSpec, i: number) => React.ReactNode;
export const PIECES: Record<string, { render: PieceRender; radius: number; tall: boolean }> = {
  house: { render: (p, i) => <TownHouse pos={[0, 0, -3.5]} rotY={0} w={p.length ?? 7} h={6.5 + ((i * 3) % 3) * 3} seed={i * 13 + 5} wall={p.color} />, radius: 4.5, tall: true },
  shop: { render: (p, i) => <Shop color={p.color} color2={p.color2} text={p.text} seed={i * 17 + 3} />, radius: 4.5, tall: true },
  church: { render: (p) => <Church color={p.color} color2={p.color2} />, radius: 6, tall: true },
  barn: { render: (p) => <Barn color={p.color} />, radius: 5, tall: true },
  windmill: { render: () => <Windmill />, radius: 3, tall: true },
  wall: { render: (p) => <Wall length={p.length} color={p.color} />, radius: 0.6, tall: false },
  fence: { render: (p) => <Fence from={[-(p.length ?? 6) / 2, 0, 0]} to={[(p.length ?? 6) / 2, 0, 0]} color={p.color} />, radius: 0.5, tall: false },
  tree: { render: (p) => <Tree color={p.color} />, radius: 1.8, tall: true },
  pine: { render: (p) => <Pine color={p.color} />, radius: 1.8, tall: true },
  bush: { render: (p) => <Bush color={p.color} />, radius: 1, tall: false },
  rock: { render: (p) => <Rock color={p.color} />, radius: 0.7, tall: false },
  flowers: { render: (p) => <Flowers color={p.color} />, radius: 0.2, tall: false },
  haystack: { render: () => <Haystack />, radius: 1.3, tall: false },
  cactus: { render: () => <Saguaro pos={[0, 0, 0]} h={2.8} />, radius: 0.9, tall: true },
  lamp: { render: () => <Lamp pos={[0, 0, 0]} on={false} />, radius: 0.4, tall: true },
  well: { render: () => <Well />, radius: 1.1, tall: true },
  fountain: { render: () => <Fountain pos={[0, 0, 0]} />, radius: 1.8, tall: false },
  bench: { render: (p) => <Bench color={p.color} />, radius: 1.1, tall: false },
  signpost: { render: (p) => <Signpost text={p.text} color={p.color} />, radius: 0.5, tall: true },
  stall: { render: (p) => <MarketStall pos={[0, 0, 0]} a={p.color} b={p.color2} />, radius: 1.6, tall: true },
  cafe: { render: (p) => <group><Umbrella pos={[0, 0, 0]} a={p.color} b={p.color2} /><CafeTable pos={[0, 0, 0]} /></group>, radius: 1.6, tall: true },
  cart: { render: (p) => <Cart color={p.color} />, radius: 1.6, tall: false },
  boat: { render: (p) => <Boat color={p.color} />, radius: 1.8, tall: true },
  barrels: { render: () => <Barrels pos={[0, 0, 0]} />, radius: 1, tall: false },
  crates: { render: (p) => <CrateStack pos={[0, 0, 0]} color={p.color} />, radius: 1.2, tall: false },
  sacks: { render: (p) => <Sacks color={p.color} />, radius: 0.8, tall: false },
  luggage: { render: () => <Luggage pos={[0, 0, 0]} />, radius: 0.7, tall: false },
  coins: { render: () => <Coins />, radius: 0.1, tall: false },
  counter: { render: (p) => <Counter color={p.color} color2={p.color2} />, radius: 1.6, tall: false },
  shelf: { render: (p) => <Shelf color={p.color} />, radius: 1.3, tall: true },
  bookshelf: { render: () => <Bookshelf pos={[0, 0, 0]} />, radius: 1.1, tall: true },
  table: { render: (p) => <Table color={p.color} />, radius: 1.1, tall: false },
  chair: { render: (p) => <Chair pos={[0, 0, 0]} color={p.color} />, radius: 0.4, tall: false },
  stove: { render: () => <Stove />, radius: 0.8, tall: false },
  bed: { render: (p) => <Bed color={p.color} />, radius: 1.2, tall: false },
  chalkboard: { render: (p) => <Chalkboard text={p.text} />, radius: 1.1, tall: true },
  picture: { render: (p) => <Frame pos={[0, 2.6, 0]} art={p.color} />, radius: 0.1, tall: false },
  window: { render: (p) => <WallWindow open={p.open} />, radius: 0.1, tall: false },
  awning: { render: (p) => <WallAwning length={p.length ?? 5} a={p.color ?? "#3f7f4a"} b={p.color2 ?? "#f4ecd8"} />, radius: 0.1, tall: false }, // v72a: toldo listrado na parede ("y" = altura, "length" = largura)
  door: { render: (p) => <Door color={p.color} />, radius: 0.1, tall: false },
  plant: { render: () => <Plant pos={[0, 0, 0]} />, radius: 0.4, tall: false },
  rug: { render: (p) => <Rug pos={[0, 0, 0]} a={p.color} b={p.color2} />, radius: 0, tall: false },
  cabinet: { render: () => <Cabinet pos={[0, 0, 0]} />, radius: 0.5, tall: false },
  hanging_lamp: { render: () => <HangingLamp pos={[0, 0, 0]} />, radius: 0, tall: false },
  bottles: { render: () => <Bottles />, radius: 0.1, tall: false },
  scale: { render: () => <Scale />, radius: 0.1, tall: false },
  model: { render: (p) => p.model ? (p.pile && p.pile > 1 ? <Pile id={p.model} size={p.size ?? 0.1} n={p.pile} /> : <ModelProp id={p.model} size={p.size} />) : <LibraryModel file={p.file ?? ""} scale={p.scale} />, radius: 0.8, tall: true }, // v71z: "model" = id baixado (search_3d_models), com y para pôr em cima do balcão
  tent: { render: (p) => <Tent color={p.color} color2={p.color2} />, radius: 2.2, tall: true },
  campfire: { render: () => <Campfire />, radius: 0.8, tall: false },
  torch: { render: () => <Torch />, radius: 0.2, tall: true },
  lantern: { render: (p) => <Lantern color={p.color} />, radius: 0, tall: false },
  bars: { render: (p) => <Bars length={p.length} color={p.color} />, radius: 0.1, tall: true },
  bunk: { render: (p) => <Bunk color={p.color} />, radius: 1.1, tall: true },
  beam: { render: (p) => <Beam color={p.color} />, radius: 0.3, tall: true },
  rails: { render: (p) => <Rails length={p.length} />, radius: 0, tall: false },
  mine_cart: { render: (p) => <MineCart color={p.color} />, radius: 1.0, tall: false },
  vault_door: { render: () => <VaultDoor />, radius: 2.2, tall: true },
  chains: { render: (p) => <Chains length={p.length} moving={p.moving} color={p.color} />, radius: 0.5, tall: true },
  bell: { render: (p) => <Bell moving={p.moving} color={p.color} />, radius: 0.4, tall: true },
  counterweight: { render: (p) => <Counterweight moving={p.moving} color={p.color} length={p.length} />, radius: 0.9, tall: true },
  ladder: { render: (p) => <Ladder length={p.length} color={p.color} />, radius: 0.4, tall: true },
  platform: { render: (p) => <Platform length={p.length} color={p.color} />, radius: 2, tall: false },
  grate: { render: (p) => <Grate length={p.length} open={p.open} color={p.color} />, radius: 0.2, tall: true },
  bunting: { render: (p) => <Bunting from={[-(p.length ?? 8) / 2, 0, 0]} to={[(p.length ?? 8) / 2, 0, 0]} />, radius: 0, tall: false },
};

// ---------- bases ----------
// v72a: "pile" = monte de n cópias do objeto (caixote CHEIO de frutas): grade com 2 camadas e giro variado
const Pile: React.FC<{ id: string; size: number; n: number }> = ({ id, size, n }) => {
  const k = Math.min(60, Math.max(2, Math.round(n))), base = Math.ceil(k * 0.65), cols = Math.max(1, Math.round(Math.sqrt(base * 1.6))), rows = Math.ceil(base / cols), g = size * 0.92;
  const items = Array.from({ length: k }, (_, i) => {
    const top = i >= base, j = top ? i - base : i, c = j % cols, r = Math.floor(j / cols), h = Math.sin(i * 12.9898) * 43758.5453, rnd = h - Math.floor(h);
    const x = (c - (cols - 1) / 2) * g + (top ? g / 2 : 0) + (rnd - 0.5) * g * 0.2, z = (r - (rows - 1) / 2) * g + (top ? g / 2 : 0) + (rnd - 0.5) * g * 0.2;
    return { x, z, y: top ? size * 0.55 : 0, t: rnd * 6.28 };
  }).filter(it => Math.abs(it.x) <= (cols / 2) * g + 0.001 && Math.abs(it.z) <= (rows / 2) * g + 0.001);
  return <group>{items.map((it, i) => <group key={i} position={[it.x, it.y, it.z]}><ModelProp id={id} size={size} turn={it.t} /></group>)}</group>;
};

const ROOM_W = 14, ROOM_D = 11;
const BASES: Record<string, { interior?: boolean; render: (s: PlaceSpec, time: TimeId) => React.ReactNode; maxDist: number; maxY: number }> = {
  street: { maxDist: 12, maxY: 9, render: (s) => <Ground map={townCobbles(s.ground ?? "#e6cfa6", [130, 130])} size={240} /> },
  square: { maxDist: 14, maxY: 10, render: (s) => <Ground map={townCobbles(s.ground ?? "#dcc8a8", [130, 130])} size={240} /> },
  field: { maxDist: 16, maxY: 12, render: (s) => <Ground map={grass(s.ground ?? "#7fb24a")} size={300} /> },
  farm: { maxDist: 16, maxY: 12, render: (s) => <group><Ground map={grass(s.ground ?? "#86b84e")} size={300} /><Ground map={dirt("#c9a673", [3, 3])} size={5} y={0.012} pos={[0, 0, -2]} /></group> },
  desert: { maxDist: 16, maxY: 12, render: (s) => <Ground map={sand(s.ground ?? "#e0b070", [30, 30])} size={300} /> },
  beach: { maxDist: 16, maxY: 12, render: (s) => <group><Ground map={sand(s.ground ?? "#f0d8a0", [30, 30])} size={300} /><mesh position={[0, 0.05, -70]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[300, 110]} /><meshStandardMaterial map={water("#3a8ac9", [20, 10])} roughness={0.2} /></mesh></group> },
  harbor: { maxDist: 14, maxY: 10, render: () => <group><mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[300, 300]} /><meshStandardMaterial map={water("#2f7aa8", [30, 30])} roughness={0.2} /></mesh><Box size={[14, 0.6, 18]} pos={[0, -0.3, 2]} map={planks("#8a6440", [6, 8])} />{[-6.8, 6.8].flatMap((x) => [-6, 0, 6].map((z) => <Cyl key={`${x}${z}`} r={0.25} h={2.4} pos={[x, -0.4, z]} color="#5a3a22" />))}</group> },
  forest: { maxDist: 14, maxY: 10, render: (s) => <group><Ground map={grass(s.ground ?? "#6aa040")} size={300} /><ForestRing /></group> },
  // v6: túnel de mina (rocha, vigas, trilho, lampiões), cela (bloco de concreto) e acampamento à noite
  mine: { interior: true, maxDist: 7, maxY: 3.3, render: (s) => <group>
    <Ground map={dryGround(s.ground ?? "#7a5a3c", [20, 20])} size={60} />
    <Box size={[16, 5, 0.6]} pos={[0, 2.5, -6]} map={rockWall(s.walls ?? "#a0724a", [3, 1])} />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.6, 5, 20]} pos={[sd * 3.6, 2.5, 2]} rot={[0, 0, sd * 0.08]} map={rockWall(s.walls ?? "#a0724a", [4, 1])} />)}
    <Box size={[8, 0.6, 20]} pos={[0, 4.1, 2]} map={rockWall(shade(s.walls ?? "#a0724a", 0.8), [2, 4])} shadow={false} />
    {[-3, 1, 5].map((z) => <group key={z} position={[0, 0, z - 2]}><Box size={[0.3, 3.8, 0.3]} pos={[-3, 1.9, 0]} map={planks("#7a5232", [1, 1], true)} /><Box size={[0.3, 3.8, 0.3]} pos={[3, 1.9, 0]} map={planks("#7a5232", [1, 1], true)} /><Box size={[6.4, 0.32, 0.34]} pos={[0, 3.75, 0]} map={planks("#6a4228", [1, 1])} /></group>)}
    <group position={[-1.8, 3.2, -1]}><Lantern /></group>
  </group> },
  cell: { interior: true, maxDist: 7, maxY: 3.6, render: (s) => <group>
    <Ground map={painted(s.ground ?? "#7a2a2e", [1, 1], 500)} size={60} />
    <Box size={[ROOM_W, 6, 0.3]} pos={[0, 3, -ROOM_D / 2]} map={cinder(s.walls ?? "#c8c4b8", [4, 3])} />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.3, 6, ROOM_D + 8]} pos={[sd * ROOM_W / 2, 3, -ROOM_D / 2 + (ROOM_D + 8) / 2]} map={cinder(s.walls ?? "#c8c4b8", [6, 3])} />)}
    <Box size={[ROOM_W, 1.3, 0.32]} pos={[0, 0.65, -ROOM_D / 2 + 0.02]} color="#2a3a5a" />
    <Box size={[ROOM_W + 1, 0.3, ROOM_D + 8]} pos={[0, 6.1, -ROOM_D / 2 + (ROOM_D + 8) / 2]} color="#d8d4cc" shadow={false} />
    <Box size={[0.35, 2.2, 0.05]} pos={[2.5, 3.8, -ROOM_D / 2 + 0.17]} color="#9ac8ff" emissive="#9ac8ff" emissiveIntensity={1.4} />
  </group> },
  // v6.6: cabine-elevador de prisão: caixa de aço rebitada e fechada, piso de chapa, teto com vão das correntes, lâmpada pendurada
  elevator_cell: { interior: true, maxDist: 6, maxY: 3.4, render: (s) => <group>
    <Ground map={treadPlate(s.ground ?? "#4a4c50", [10, 10])} size={60} />
    <Box size={[7, 4.6, 0.25]} pos={[0, 2.3, -3.6]} map={steelPlate(s.walls ?? "#5a5e62", [2, 1])} />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.25, 4.6, 12]} pos={[sd * 3.4, 2.3, 2]} map={steelPlate(s.walls ?? "#5a5e62", [3, 1])} />)}
    {[-1, 1].map((sd) => <Box key={sd} size={[2.6, 0.25, 12]} pos={[sd * 2.1, 4.6, 2]} map={steelPlate(shade(s.walls ?? "#5a5e62", 0.7), [1, 3])} shadow={false} />)}
    {[0.4, 2.3, 4.2].map((y) => <Box key={y} size={[7, 0.12, 0.3]} pos={[0, y, -3.45]} color={shade(s.walls ?? "#5a5e62", 0.6)} />)}
    <group position={[0, 4.6, -1]}><ChainLine h={6} x={-0.35} moving={false} /><ChainLine h={6} x={0.35} moving={false} /></group>
    <HangingLamp pos={[0, 3.4, -0.6]} /><pointLight position={[0, 3.1, -0.6]} intensity={6} distance={9} decay={2} color="#ffd9a0" />
    <ElevatorShaft />
  </group> },
  // v6c: interior de barraca de lona (paredes inclinadas, mastros, tapete persa, lampiões, baú)
  tent_in: { interior: true, maxDist: 7, maxY: 4.4, render: (s) => <group>
    <Ground map={dryGround(s.ground ?? "#6a5a48", [20, 20])} size={60} />
    <Rug pos={[0, 0, -1]} w={7} d={5.5} a={s.walls ? "#8a2a2a" : "#8a2a2a"} b="#c9a227" />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.2, 6.4, ROOM_D + 8]} pos={[sd * 5.2, 2.6, -ROOM_D / 2 + (ROOM_D + 8) / 2]} rot={[0, 0, sd * 0.32]} map={painted(s.walls ?? "#d8c8a8", [1, 1], 300)} />)}
    <Box size={[11, 6, 0.2]} pos={[0, 3, -ROOM_D / 2]} map={painted(s.walls ?? "#d8c8a8", [1, 1], 300)} />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.1, 0.1, ROOM_D + 8]} pos={[sd * 2.4, 5.4, -ROOM_D / 2 + (ROOM_D + 8) / 2]} color="#c9a227" />)}
    <Box size={[11, 0.15, ROOM_D + 8]} pos={[0, 5.95, -ROOM_D / 2 + (ROOM_D + 8) / 2]} map={painted(shade(s.walls ?? "#d8c8a8", 0.85), [1, 1], 300)} shadow={false} />
    {[-2.4, 2.4].map((x) => <Cyl key={x} r={0.09} h={5.6} pos={[x, 2.8, -ROOM_D / 2 + 0.3]} color="#6a4228" />)}
    <Box size={[3.2, 1.6, 0.05]} pos={[0, 2.6, -ROOM_D / 2 + 0.12]} color="#6a8ab8" emissive="#6a8ab8" emissiveIntensity={0.5} />
    <Box size={[3.4, 1.8, 0.04]} pos={[0, 2.6, -ROOM_D / 2 + 0.1]} color="#6a4228" />
    <group position={[-3.4, 2.7, -ROOM_D / 2 + 0.6]}><Lantern /></group>
    <group position={[3.4, 2.7, -ROOM_D / 2 + 0.6]}><Lantern /></group>
    <Box size={[1.4, 0.8, 0.8]} pos={[3.6, 0.4, -ROOM_D / 2 + 1]} map={planks("#5a3420", [1, 1])} />
  </group> },
  camp: { maxDist: 14, maxY: 10, render: (s) => <group><Ground map={dryGround(s.ground ?? "#6a5a48")} size={300} /><CampRing /></group> },
  room: { interior: true, maxDist: 7.5, maxY: 4.2, render: (s) => <group>
    <Ground map={s.ground && s.ground.startsWith("checker") ? checker(s.ground.split(":")[1] || "#efe8dc", s.ground.split(":")[2] || "#3a5a9a", [40, 40]) /* v72a: "checker:#cor1:#cor2" */ : planks(s.ground ?? "#a8743f", [8, 8])} size={60} />
    <Box size={[ROOM_W, 6, 0.3]} pos={[0, 3, -ROOM_D / 2]} map={painted(s.walls ?? "#f0dcb8", [1, 1], 300)} />
    {[-1, 1].map((sd) => <Box key={sd} size={[0.3, 6, ROOM_D + 8]} pos={[sd * ROOM_W / 2, 3, -ROOM_D / 2 + (ROOM_D + 8) / 2]} map={painted(s.walls ?? "#f0dcb8", [1, 1], 300)} />)}
    <Box size={[ROOM_W, 0.5, 0.35]} pos={[0, 0.25, -ROOM_D / 2 + 0.2]} color={shade(s.walls ?? "#f0dcb8", 0.7)} />
    <Box size={[ROOM_W + 1, 0.3, ROOM_D + 8]} pos={[0, 6.1, -ROOM_D / 2 + (ROOM_D + 8) / 2]} color={shade(s.walls ?? "#f0dcb8", 0.92)} shadow={false} />
    {[-4, 0, 4].map((x) => <Box key={x} size={[0.22, 0.2, ROOM_D + 8]} pos={[x, 5.92, -ROOM_D / 2 + (ROOM_D + 8) / 2]} color={shade(s.walls ?? "#f0dcb8", 0.72)} shadow={false} />)}{/* v72c: viga fina e da cor da parede (antes marrom grossa chamava atenção) */}
  </group> },
};
const CampRing: React.FC = () => {
  const r = rng(33);
  const tents = useMemo(() => Array.from({ length: 14 }).map(() => { const a = r() * Math.PI * 2, d = 16 + r() * 26; return { x: Math.sin(a) * d, z: Math.cos(a) * d - 8, rot: r() * 3, s: 0.9 + r() * 0.5 }; }).filter((t) => !(t.z > 0 && Math.abs(t.x) < 12)), []);
  return <group>{tents.map((t, i) => <group key={i} position={[t.x, 0, t.z]} rotation={[0, t.rot, 0]} scale={t.s}><Tent /></group>)}</group>;
};
const ForestRing: React.FC = () => {
  const r = rng(21);
  const trees = useMemo(() => Array.from({ length: 46 }).map(() => { const a = r() * Math.PI * 2, d = 13 + r() * 30; return { x: Math.sin(a) * d, z: Math.cos(a) * d - 4, pine: r() < 0.5, s: 0.9 + r() * 0.6 }; }).filter((t) => !(t.z > 2 && Math.abs(t.x) < 10)), []);
  return <group>{trees.map((t, i) => <group key={i} position={[t.x, 0, t.z]} scale={t.s}>{t.pine ? <Pine /> : <Tree />}</group>)}</group>;
};
export const PLACE_BASES = Object.keys(BASES);

// marcas padrão vêm do catálogo (mesma fonte do validador)
const DEFAULT_MARKS = catalog.places.marks.default as unknown as Record<string, [number, number, number]>;
const ROOM_MARKS = catalog.places.marks.room as unknown as Record<string, [number, number, number]>;

export const placeMarks = (s: PlaceSpec) => ({ ...(BASES[s.base]?.interior ? ROOM_MARKS : DEFAULT_MARKS), ...(s.marks ?? {}) });

const Place: React.FC<{ spec: PlaceSpec; time: TimeId }> = ({ spec, time }) => {
  const base = BASES[spec.base] ?? BASES.field;
  return (
    <group>
      {base.render(spec, time)}
      {(spec.pieces ?? []).map((p, i) => {
        const def = PIECES[p.type]; if (!def) return null;
        return <group key={i} position={[p.at[0], p.y ?? 0, p.at[1]]} rotation={[0, deg(p.rot), 0]} scale={p.scale ?? 1}>{def.render(p, i)}</group>;
      })}
    </group>
  );
};

const cache = new WeakMap<PlaceSpec, SetDef>();
export const placeSet = (spec: PlaceSpec): SetDef => {
  const hit = cache.get(spec); if (hit) return hit;
  const base = BASES[spec.base] ?? BASES.field;
  const marks = Object.fromEntries(Object.entries(placeMarks(spec)).map(([k, m]) => [k, { pos: [m[0], 0, m[1]] as V3, yaw: m[2] ?? 0 }]));
  const def: SetDef = { Component: ({ time }) => <Place spec={spec} time={time} />, marks, interior: base.interior, maxDist: base.maxDist, maxY: base.maxY, trackX: null };
  cache.set(spec, def); return def;
};
