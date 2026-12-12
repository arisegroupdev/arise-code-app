// Cenário "town" (v3.6): praça de cidade clara e alegre — calçamento de pedra, sobrados coloridos com janelas,
// venezianas e floreiras, telhados de telha, varais com roupas, barraca de feira, barris, caixotes, lampiões,
// chafariz e pombos. Inspirado na estética de cidade ensolarada dos shorts de referência (sem copiar nada).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Box, Cyl, Ground, Lamp, Roof, Window } from "../engine/kit";
import { painted, rng } from "../engine/tex";
import { townCobbles } from "./textures";
import type { V3 } from "../engine/Stage";
import { Barrels, CrateStack, Plant, Umbrella, CafeTable } from "./dressing";

const WALLS = ["#f2dfb4", "#f4cfa0", "#e9c4c4", "#f5e6c8", "#d9e4c6", "#f0d28c", "#e7d3b6", "#cfe0e8"];
const SHUTTERS = ["#2f7a5a", "#b03a2e", "#2f5a9a", "#3a8a8a", "#8a4a2a"];
const ROOFS = ["#c4553a", "#b04a32", "#d06a42", "#9a4030"];

// Sobrado com fachada voltada para a rua (fachada no lado +z local)
export const TownHouse: React.FC<{ pos: V3; rotY: number; w: number; h: number; seed: number; wall?: string }> = ({ pos, rotY, w, h, seed, wall: wallIn }) => {
  const r = rng(seed);
  const wallPick = WALLS[Math.floor(r() * WALLS.length)], wall = wallIn ?? wallPick, sh = SHUTTERS[Math.floor(r() * SHUTTERS.length)], roof = ROOFS[Math.floor(r() * ROOFS.length)];
  const d = 7, floors = Math.max(2, Math.round(h / 3.1)), cols = Math.max(2, Math.round(w / 2.4));
  const wallTex = useMemo(() => painted(wall, [1, 1], 260), [wall]);
  const items: JSX.Element[] = [];
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (w / cols) * (c + 0.5), y = 1.9 + f * 3.0;
    if (f === 0 && c === Math.floor(cols / 2)) { // porta
      items.push(<Box key={`d${c}`} size={[1.2, 2.3, 0.12]} pos={[x, 1.15, d / 2 + 0.02]} color="#6a3a22" />);
      items.push(<mesh key={`da${c}`} position={[x, 2.3, d / 2 + 0.03]}><circleGeometry args={[0.6, 20, 0, Math.PI]} /><meshStandardMaterial color="#6a3a22" /></mesh>);
      continue;
    }
    items.push(<Window key={`w${f}${c}`} w={1.0} h={1.5} pos={[x, y, d / 2 + 0.01]} lit={false} panes={[2, 2]} frame="#f7f2e6" />);
    items.push(<Box key={`sl${f}${c}`} size={[0.5, 1.6, 0.08]} pos={[x - 0.8, y, d / 2 + 0.06]} color={sh} />);
    items.push(<Box key={`sr${f}${c}`} size={[0.5, 1.6, 0.08]} pos={[x + 0.8, y, d / 2 + 0.06]} color={sh} />);
    if (r() < 0.45) { // floreira
      items.push(<Box key={`fb${f}${c}`} size={[1.1, 0.25, 0.3]} pos={[x, y - 0.95, d / 2 + 0.2]} color="#8a4a2a" />);
      for (let k = 0; k < 4; k++) items.push(<mesh key={`fl${f}${c}${k}`} position={[x - 0.4 + k * 0.27, y - 0.75, d / 2 + 0.22]} castShadow><sphereGeometry args={[0.13, 10, 8]} /><meshStandardMaterial color={["#e0435a", "#f2a0c0", "#f4d03f", "#ffffff"][(k + seed) % 4]} /></mesh>);
    }
  }
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <Box size={[w, h, d]} pos={[0, h / 2, 0]} map={wallTex} />
      <Box size={[w + 0.1, 0.5, d + 0.1]} pos={[0, 0.25, 0]} color="#b8a890" />
      <Box size={[w + 0.3, 0.3, d + 0.3]} pos={[0, h, 0]} color="#f7f2e6" />
      <Roof w={w} d={d} h={2.6} pos={[0, h + 0.15, 0]} color={roof} over={0.4} />
      {r() < 0.6 ? <Box size={[0.8, 1.6, 0.8]} pos={[w * 0.25, h + 1.6, -d * 0.15]} color="#a8574a" /> : null}
      {items}
    </group>
  );
};

// Varal atravessando a rua com roupas balançando
const Clothesline: React.FC<{ from: V3; to: V3; seed: number }> = ({ from, to, seed }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const t = f / fps;
  const r = rng(seed); const n = 7;
  const cols = ["#f4f0e6", "#4a7fc9", "#e0435a", "#f4d03f", "#7ac96a", "#f2a0c0"];
  const len = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const items = Array.from({ length: n }).map((_, i) => {
    const k = (i + 0.7) / (n + 0.4); const sag = Math.sin(k * Math.PI) * 0.7;
    const p: V3 = [from[0] + (to[0] - from[0]) * k, from[1] - sag, from[2] + (to[2] - from[2]) * k];
    const w = 0.5 + r() * 0.4, h = 0.6 + r() * 0.5;
    return <mesh key={i} position={[p[0], p[1] - h / 2, p[2]]} rotation={[Math.sin(t * 2 + i) * 0.15, Math.atan2(to[0] - from[0], to[2] - from[2]) + Math.PI / 2, 0]} castShadow>
      <planeGeometry args={[w, h]} /><meshStandardMaterial color={cols[Math.floor(r() * cols.length)]} side={THREE.DoubleSide} roughness={0.9} />
    </mesh>;
  });
  const mid: V3 = [(from[0] + to[0]) / 2, from[1] - 0.35, (from[2] + to[2]) / 2];
  return (
    <group>
      <mesh position={mid} rotation={[0, Math.atan2(to[0] - from[0], to[2] - from[2]), Math.PI / 2]}>
        <cylinderGeometry args={[0.015, 0.015, len, 6]} /><meshStandardMaterial color="#3a3a3a" />
      </mesh>
      {items}
    </group>
  );
};

export const Fountain: React.FC<{ pos: V3 }> = ({ pos }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const t = f / fps;
  return (
    <group position={pos}>
      <Cyl r={1.6} r2={1.7} h={0.6} pos={[0, 0.3, 0]} color="#c9bfae" />
      <mesh position={[0, 0.58, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.45, 32]} /><meshStandardMaterial color="#5aa0d8" roughness={0.15} emissive="#2a5a8a" emissiveIntensity={0.2} /></mesh>
      <Cyl r={0.2} h={1.6} pos={[0, 1.1, 0]} color="#c9bfae" />
      <Cyl r={0.6} r2={0.4} h={0.25} pos={[0, 1.9, 0]} color="#c9bfae" />
      {[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2, k = ((t * 1.6 + i * 0.17) % 1);
        return <mesh key={i} position={[Math.cos(a) * (0.3 + k * 0.9), 2.1 + Math.sin(k * Math.PI) * 0.5 - k * 1.2, Math.sin(a) * (0.3 + k * 0.9)]}><sphereGeometry args={[0.06, 6, 6]} /><meshStandardMaterial color="#cfe8ff" emissive="#9ac8ff" emissiveIntensity={0.5} /></mesh>; })}
    </group>
  );
};

export const MarketStall: React.FC<{ pos: V3; rotY?: number; a?: string; b?: string }> = ({ pos, rotY = 0, a = "#e0435a", b = "#f7f2e6" }) => {
  const tex = useMemo(() => { const c = document.createElement("canvas"); c.width = 256; c.height = 16; const g = c.getContext("2d")!; for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 32, 0, 32, 16); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, [a, b]);
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <Box size={[2.6, 1.0, 1.1]} pos={[0, 0.5, 0]} color="#8a5a32" />
      {[-1.2, 1.2].map((x) => <Box key={x} size={[0.1, 2.6, 0.1]} pos={[x, 1.3, -0.45]} color="#6a4a2a" />)}
      {[-1.2, 1.2].map((x) => <Box key={"f" + x} size={[0.1, 2.2, 0.1]} pos={[x, 1.1, 0.5]} color="#6a4a2a" />)}
      <mesh position={[0, 2.45, 0.05]} rotation={[0.35, 0, 0]} castShadow><boxGeometry args={[2.9, 0.06, 1.5]} /><meshStandardMaterial map={tex} roughness={0.8} /></mesh>
      {Array.from({ length: 10 }).map((_, i) => <mesh key={i} position={[-1.0 + (i % 5) * 0.5, 1.12, -0.2 + Math.floor(i / 5) * 0.4]} castShadow><sphereGeometry args={[0.14, 10, 8]} /><meshStandardMaterial color={["#e0435a", "#f4a03f", "#7ac96a", "#f4d03f"][i % 4]} /></mesh>)}
    </group>
  );
};

const Pigeons: React.FC<{ center: V3 }> = ({ center }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const t = f / fps;
  return (
    <group position={center}>
      {Array.from({ length: 6 }).map((_, i) => { const a = i * 1.7; const hop = Math.max(0, Math.sin(t * 5 + i * 2)) * 0.06;
        return <group key={i} position={[Math.cos(a) * (1 + i * 0.3), hop, Math.sin(a) * (1 + i * 0.25)]} rotation={[0, a + Math.sin(t + i) * 0.5, 0]}>
          <mesh castShadow scale={[0.12, 0.1, 0.18]}><sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color="#8a8fa0" /></mesh>
          <mesh position={[0, 0.1, 0.12]} castShadow scale={0.06}><sphereGeometry args={[1, 8, 6]} /><meshStandardMaterial color="#6a7088" /></mesh>
        </group>; })}
    </group>
  );
};

export const Town: React.FC<{ time: string }> = ({ time }) => {
  const houses = useMemo(() => {
    const out: { pos: V3; rotY: number; w: number; h: number; seed: number }[] = [];
    let seed = 3;
    for (const side of [-1, 1]) {
      let z = 14;
      while (z > -90) { const r = rng(seed++); const w = 5 + Math.floor(r() * 3) * 1.2, h = 6.5 + Math.floor(r() * 3) * 3.0;
        out.push({ pos: [side * (6.2 + 3.5), 0, z - w / 2], rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2, w, h, seed: seed * 7 }); z -= w + 0.05; }
    }
    // fundo da rua (fecha a perspectiva)
    out.push({ pos: [-3.5, 0, -96], rotY: 0, w: 7, h: 12.5, seed: 91 }, { pos: [3.6, 0, -95.5], rotY: 0, w: 7.2, h: 9.5, seed: 93 });
    return out;
  }, []);
  return (
    <group>
      <Ground map={townCobbles("#e6cfa6", [130, 130])} size={240} />
      {/* calçadas */}
      {[-1, 1].map((s) => <Box key={s} size={[1.6, 0.16, 120]} pos={[s * 5.4, 0.08, -38]} color="#cfc4b0" />)}
      {houses.map((h, i) => <TownHouse key={i} {...h} />)}
      <Clothesline from={[-6.1, 7.4, -8]} to={[6.1, 7.6, -10]} seed={4} />
      <Clothesline from={[-6.1, 8.2, -26]} to={[6.1, 8.0, -24]} seed={8} />
      <Clothesline from={[-6.1, 7.8, -44]} to={[6.1, 7.6, -46]} seed={12} />
      <Fountain pos={[-1.6, 0, -14]} />
      <MarketStall pos={[3.6, 0, -5]} rotY={-Math.PI / 2} />
      <MarketStall pos={[-3.8, 0, -22]} rotY={Math.PI / 2} a="#2f7ac9" />
      <Umbrella pos={[4, 0, -30]} a="#f4d03f" b="#2f7ac9" />
      <CafeTable pos={[4, 0, -30]} />
      <Barrels pos={[-4.4, 0, -3]} />
      <CrateStack pos={[4.2, 0, 3.5]} rot={0.3} />
      <Plant pos={[-4.6, 0, 6]} s={1.1} />
      <Plant pos={[4.6, 0, -16]} s={1.2} />
      {[-34, -12, 8].map((z) => <Lamp key={z} pos={[-4.7, 0, z]} on={time === "night"} />)}
      {[-40, -20, 0].map((z) => <Lamp key={z} pos={[4.7, 0, z]} on={time === "night"} />)}
      <Pigeons center={[0.5, 0, -8]} />
    </group>
  );
};
