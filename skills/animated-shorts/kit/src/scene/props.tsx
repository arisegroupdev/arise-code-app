// Objetos do scenes.json. Posição e rotação vêm do enquadramento automático (framing.ts).
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Box, Cyl, Lamp, Sign } from "../engine/kit";
import type { V3 } from "../engine/Stage";
import { strata } from "./textures";
import { Smoke } from "./fx";
import { TBox, Ph, ModelProp } from "./pbr";
import type { SceneProp } from "./types";

const useT = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return f / fps; };

// Locomotiva a vapor virada para +z (frente para a câmera no trilho).
// v8: metal de verdade (reflexo), faixas de latão, rodas raiadas, biela, limpa-trilhos de ripas, cabine de madeira e vapor cinza.
const Iron: React.FC<{ c?: string; m?: number; r?: number }> = ({ c = "#24262c", m = 0.6, r = 0.4 }) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;
const Brass = () => <meshStandardMaterial color="#b8913a" metalness={0.85} roughness={0.32} />;
const Wheel: React.FC<{ r: number; spin: number }> = ({ r, spin }) => (
  <group rotation={[spin, 0, 0]}>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[r, r, 0.16, 32]} /><Iron c="#1a1b1f" m={0.5} r={0.5} /></mesh>
    <mesh rotation={[0, Math.PI / 2, 0]} position={[0.09, 0, 0]}><torusGeometry args={[r * 0.92, r * 0.07, 8, 32]} /><Iron c="#9a2a22" m={0.2} r={0.55} /></mesh>
    {Array.from({ length: 10 }).map((_, k) => <mesh key={k} position={[0.09, 0, 0]} rotation={[(k / 10) * Math.PI, 0, 0]}><boxGeometry args={[0.05, r * 1.75, 0.06]} /><Iron c="#9a2a22" m={0.2} r={0.55} /></mesh>)}
    <mesh rotation={[0, 0, Math.PI / 2]} position={[0.1, 0, 0]}><cylinderGeometry args={[r * 0.2, r * 0.2, 0.08, 16]} /><Brass /></mesh>
  </group>
);
export const Locomotive: React.FC<{ pos: V3; yaw?: number; moving?: boolean; color?: string }> = ({ pos, yaw = 0, moving, color = "#24262c" }) => {
  const t = useT();
  const z = moving ? -14 + t * 7 : 0;
  const spin = moving ? t * 6 : 0;
  const rod = (y: number, zz: number) => [y + Math.sin(-spin) * 0.3, zz + Math.cos(-spin) * 0.3] as const;
  return (
    <group position={[pos[0], pos[1], pos[2]]} rotation={[0, yaw, 0]}>
      <group position={[0, 0, z]}>
        {/* caldeira */}
        <mesh position={[0, 2.1, 0.6]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.95, 0.95, 5.2, 40]} /><Iron c={color} /></mesh>
        {[-1.4, -0.3, 0.8, 1.9].map((zz) => <mesh key={zz} position={[0, 2.1, zz]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.99, 0.99, 0.1, 40]} /><Brass /></mesh>)}
        {/* frente da caixa de fumaça com porta e rebites */}
        <mesh position={[0, 2.1, 3.22]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[1.0, 1.0, 0.2, 40]} /><Iron c="#17181c" m={0.5} r={0.5} /></mesh>
        <mesh position={[0, 2.1, 3.34]}><torusGeometry args={[0.72, 0.05, 8, 40]} /><Iron c="#3a3c44" m={0.7} r={0.3} /></mesh>
        {Array.from({ length: 16 }).map((_, k) => <mesh key={k} position={[Math.cos(k / 16 * Math.PI * 2) * 0.88, 2.1 + Math.sin(k / 16 * Math.PI * 2) * 0.88, 3.33]}><sphereGeometry args={[0.035, 8, 6]} /><Iron c="#4a4c54" m={0.8} r={0.3} /></mesh>)}
        {/* chaminé alargada, domos de latão */}
        <mesh position={[0, 3.45, 2.3]} castShadow><cylinderGeometry args={[0.46, 0.26, 1.1, 24]} /><Iron c="#141418" /></mesh>
        <mesh position={[0, 4.02, 2.3]}><torusGeometry args={[0.45, 0.07, 8, 24]} /><Iron c="#141418" /></mesh>
        <mesh position={[0, 3.15, 0.9]}><cylinderGeometry args={[0.34, 0.38, 0.5, 24]} /><Brass /></mesh>
        <mesh position={[0, 3.4, 0.9]}><sphereGeometry args={[0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><Brass /></mesh>
        <mesh position={[0, 3.1, -0.4]}><cylinderGeometry args={[0.28, 0.32, 0.4, 24]} /><Iron c={color} /></mesh>
        <mesh position={[0, 3.3, -0.4]}><sphereGeometry args={[0.28, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><Iron c={color} /></mesh>
        {/* farol */}
        <Box size={[0.62, 0.6, 0.6]} pos={[0, 3.35, 3.0]} color="#2a2a30" />
        <mesh position={[0, 3.35, 3.31]}><cylinderGeometry args={[0.22, 0.22, 0.04, 20]} /><meshStandardMaterial color="#fff2b0" emissive="#ffd060" emissiveIntensity={2.2} /></mesh>
        <pointLight position={[0, 3.35, 3.8]} intensity={20} distance={14} decay={2} color="#ffd080" />
        {/* canos ao lado da caldeira */}
        {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 0.98, 2.5, 0.6]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.05, 0.05, 4.6, 10]} /><Brass /></mesh>)}
        {/* cabine de madeira */}
        <TBox tex="weathered_planks" size={[2.3, 2.6, 2.2]} pos={[0, 2.5, -2.6]} scale={1.2} tint="#c8604a" />
        <Box size={[2.6, 0.18, 2.7]} pos={[0, 3.88, -2.6]} color="#1a1a20" />
        {[-1, 1].map((sd) => <Box key={sd} size={[0.05, 0.75, 0.9]} pos={[sd * 1.16, 2.95, -2.3]} color="#ffd37a" emissive="#ffb04a" emissiveIntensity={0.5} shadow={false} />)}
        {/* chassi, limpa-trilhos de ripas */}
        <Box size={[2.1, 0.45, 6.4]} pos={[0, 0.95, 0]} color="#1e1f24" />
        <Box size={[2.3, 0.22, 0.3]} pos={[0, 1.15, 3.35]} color="#8a2222" />
        {Array.from({ length: 7 }).map((_, k) => <Box key={k} size={[0.12, 0.95, 0.08]} pos={[-0.9 + k * 0.3, 0.62, 3.6]} rot={[-0.55, 0, 0]} color="#7a2a22" />)}
        {/* rodas grandes + biela */}
        {[-1.6, 0, 1.6].map((zz) => [-1.12, 1.12].map((xx) => (
          <group key={`${zz}${xx}`} position={[xx, 0.75, zz]} scale={[xx > 0 ? 1 : -1, 1, 1]}><Wheel r={0.64} spin={spin} /></group>
        )))}
        {[-1.24, 1.24].map((xx) => { const [y, zz] = rod(0.75, 0); return <Box key={xx} size={[0.07, 0.12, 3.4]} pos={[xx, y, zz]} color="#8a8c94" rough={0.3} />; })}
        <Smoke pos={[0, 4.4, 2.3]} rate={9} life={3.4} size={0.55} rise={1.9} grow={2.6} color="#b8b4ae" drift={[0.35, moving ? -4.5 : -0.5]} />
      </group>
    </group>
  );
};

const Flag: React.FC<{ pos: V3; color?: string }> = ({ pos, color = "#2a4ad0" }) => {
  const t = useT();
  return (
    <group position={pos}>
      <Cyl r={0.05} h={3} pos={[0, 1.5, 0]} color="#3a2a1e" />
      <mesh position={[0.55, 2.6, 0]} rotation={[0, Math.sin(t * 3) * 0.25, Math.sin(t * 2.2) * 0.05]}>
        <boxGeometry args={[1.1, 0.7, 0.03]} />
        <meshStandardMaterial color={color} roughness={0.9} />
      </mesh>
    </group>
  );
};

// v6c: objetos de história (referência): bomba de ferro com pavio aceso, espada no suporte, carretel de pavio queimando
const Spark: React.FC<{ pos: V3; s?: number }> = ({ pos, s = 1 }) => {
  const t = useT(); const k = 1 + Math.sin(t * 31) * 0.3 + Math.sin(t * 17) * 0.2;
  return (
    <group position={pos}>
      <mesh scale={0.06 * s * k}><icosahedronGeometry args={[1, 0]} /><meshBasicMaterial color="#fff6c0" toneMapped={false} /></mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.05 + t * 9; return <mesh key={i} position={[Math.cos(a) * 0.09 * s * k, Math.abs(Math.sin(a * 1.3)) * 0.1 * s, Math.sin(a) * 0.09 * s]} scale={0.018 * s}><sphereGeometry args={[1, 6, 4]} /><meshBasicMaterial color="#ffb040" toneMapped={false} /></mesh>; })}
      <pointLight intensity={2.5 * k} distance={4} decay={2} color="#ffb060" />
    </group>
  );
};
const BombProp: React.FC<{ lit?: boolean; color?: string }> = ({ lit, color = "#17171c" }) => (
  <group scale={0.5}>
    <mesh position={[0, 0.42, 0]} castShadow><sphereGeometry args={[0.42, 32, 20]} /><meshStandardMaterial color={color} metalness={0.45} roughness={0.32} /></mesh>
    <Cyl r={0.1} h={0.14} pos={[0, 0.88, 0]} color="#3a3a42" rough={0.4} />
    <mesh position={[0.06, 1.02, 0]} rotation={[0, 0, -0.5]}><cylinderGeometry args={[0.018, 0.018, 0.22, 6]} /><meshStandardMaterial color="#c9a070" /></mesh>
    {lit ? <Spark pos={[0.13, 1.12, 0]} /> : null}
  </group>
);
const SwordProp: React.FC = () => (
  <group>
    <Box size={[0.9, 0.12, 0.3]} pos={[0, 0.06, 0]} color="#3a2418" />
    {[-0.3, 0.3].map((x) => <Box key={x} size={[0.08, 0.5, 0.2]} pos={[x, 0.35, 0]} color="#3a2418" />)}
    <group position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 2 - 0.04]}>
      <Cyl r={0.025} h={0.28} pos={[0, -0.5, 0]} color="#1c1416" />
      <Cyl r={0.07} h={0.02} pos={[0, -0.35, 0]} color="#c9a227" rough={0.3} />
      <mesh position={[0, 0.05, 0]} scale={[1, 1, 0.22]}><boxGeometry args={[0.065, 0.78, 0.065]} /><meshStandardMaterial color="#e8ecf2" metalness={0.9} roughness={0.12} /></mesh>
    </group>
  </group>
);
const SpoolProp: React.FC<{ lit?: boolean; color?: string }> = ({ lit, color = "#c98a3a" }) => {
  const t = useT();
  const burn = lit ? Math.min(0.9, t * 0.06) : 0;
  return (
    <group>
      <Cyl r={0.22} h={0.08} pos={[0, 0.04, 0]} color={color} rough={0.5} />
      <Cyl r={0.12} h={1.3} pos={[0, 0.7, 0]} color={color} rough={0.5} />
      {Array.from({ length: 18 }).map((_, i) => <mesh key={i} position={[0, 0.16 + i * 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.15, 0.028, 8, 24]} /><meshStandardMaterial color={i >= 18 * (1 - burn) ? "#2a1a10" : "#b8732a"} roughness={0.7} /></mesh>)}
      <Cyl r={0.22} h={0.08} pos={[0, 1.37, 0]} color={color} rough={0.5} />
      {lit ? <Spark pos={[0.15, 0.16 + 17 * 0.065 * (1 - burn), 0.05]} s={0.9} /> : null}
    </group>
  );
};

// v6.6: sino e corrente para close de objeto
const BellProp: React.FC<{ moving?: boolean; color?: string }> = ({ moving, color = "#c9a03a" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const sw = moving ? Math.sin((f / fps) * 9) * 0.4 : 0;
  return (
    <group position={[0, 1.4, 0]} rotation={[0, 0, sw]}>
      <Box size={[0.08, 0.3, 0.08]} pos={[0, 0.15, 0]} color="#3a3c40" />
      <mesh position={[0, -0.3, 0]} castShadow><cylinderGeometry args={[0.18, 0.46, 0.62, 28, 1, true]} /><meshStandardMaterial color={color} metalness={0.85} roughness={0.25} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.0, 0]}><sphereGeometry args={[0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={color} metalness={0.85} roughness={0.25} /></mesh>
      <mesh position={[Math.sin(sw * 1.4) * 0.15, -0.62, 0]}><sphereGeometry args={[0.08, 12, 8]} /><meshStandardMaterial color="#3a3c40" /></mesh>
    </group>
  );
};
const ChainProp: React.FC<{ moving?: boolean; color?: string }> = ({ moving, color = "#6a6c70" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const off = moving ? ((f / fps) * 0.5) % 0.4 : 0;
  return <group>{Array.from({ length: 14 }).map((_, i) => { const y = i * 0.2 - off; return y < 0 ? null : <mesh key={i} position={[0, y + 0.1, 0]} rotation={[0, i % 2 ? Math.PI / 2 : 0, 0]} castShadow><torusGeometry args={[0.09, 0.028, 8, 18]} /><meshStandardMaterial color={color} metalness={0.8} roughness={0.35} /></mesh>; })}</group>;
};

export const PropView: React.FC<{ prop: SceneProp; pos: V3; yaw: number }> = ({ prop, pos, yaw }) => {
  const s = prop.scale ?? 1;
  const inner = (() => {
    switch (prop.type) {
      case "locomotive": return <Locomotive pos={[0, 0, 0]} moving={prop.moving} color={prop.color} />;
      case "crate": return <Box size={[1, 1, 1]} pos={[0, 0.5, 0]} color={prop.color ?? "#9a6a3a"} />;
      case "bomb": return <BombProp lit={prop.moving} color={prop.color} />;
      case "sword": return <SwordProp />;
      case "tray": return (
        <group rotation={[0, 0, prop.moving ? 0 : 0]}>
          {prop.moving
            ? <group><Box size={[0.7, 0.04, 0.5]} pos={[-0.3, 0.2, 0]} rot={[0, 0, 0.9]} color={prop.color ?? "#6a6a66"} /><Box size={[0.7, 0.04, 0.5]} pos={[0.3, 0.2, 0]} rot={[0, 0, -0.9]} color={prop.color ?? "#6a6a66"} /></group>
            : <group><Box size={[1.1, 0.04, 0.75]} pos={[0, 0.03, 0]} color={prop.color ?? "#6a6a66"} />{[-1, 1].map((sd) => <Box key={sd} size={[1.1, 0.1, 0.04]} pos={[0, 0.07, sd * 0.37]} color={prop.color ?? "#6a6a66"} />)}{[-1, 1].map((sd) => <Box key={"x" + sd} size={[0.04, 0.1, 0.75]} pos={[sd * 0.55, 0.07, 0]} color={prop.color ?? "#6a6a66"} />)}
              {[[-0.3, 0.1], [0.2, -0.15], [0.35, 0.2]].map(([x, z], i) => <mesh key={i} position={[x, 0.052, z]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.09 + i * 0.03, 12]} /><meshStandardMaterial color="#8a4a22" roughness={1} /></mesh>)}</group>}
        </group>
      );
      case "bell": return <BellProp moving={prop.moving} color={prop.color} />;
      case "chain": return <ChainProp moving={prop.moving} color={prop.color} />;
      case "spool": return <SpoolProp lit={prop.moving} color={prop.color} />;
      case "dynamite": return (
        <group>
          <Box size={[1, 0.7, 0.7]} pos={[0, 0.35, 0]} color="#9a6a3a" />
          {[-0.3, -0.1, 0.1, 0.3].map((x) => <Cyl key={x} r={0.08} h={0.6} pos={[x, 0.95, 0]} color="#d22a2a" />)}
          <Sign lines={["TNT"]} pos={[0, 0.35, 0.36]} w={0.8} h={0.4} bg="#e8d8a0" fg="#a01a1a" />
        </group>
      );
      case "barrel": return <Cyl r={0.42} r2={0.38} h={1.0} pos={[0, 0.5, 0]} color={prop.color ?? "#7a4a2a"} />;
      case "flag": return <Flag pos={[0, 0, 0]} color={prop.color} />;
      case "sign": return (
        <group>
          <Cyl r={0.06} h={1.6} pos={[0, 0.8, 0]} color="#3a2a1e" />
          <Sign lines={(prop.text || "").split("|").slice(0, 3)} pos={[0, 1.8, 0]} w={2.2} h={1.1} bg={prop.color} />
        </group>
      );
      case "lamp": return <Lamp pos={[0, 0, 0]} />;
      case "bench": return (
        <group>
          <Box size={[2.2, 0.12, 0.6]} pos={[0, 0.5, 0]} color="#6a4a32" />
          <Box size={[2.2, 0.6, 0.1]} pos={[0, 0.85, -0.28]} color="#6a4a32" />
          {[-0.9, 0.9].map((x) => <Box key={x} size={[0.12, 0.5, 0.5]} pos={[x, 0.25, 0]} color="#2a2a2a" />)}
        </group>
      );
      case "rock": return <Ph id="boulder_01" rot={0.6} s={0.55} />; // v8: pedra real (antes caixa listrada)
      case "cactus": return (
        <group>
          <Cyl r={0.22} h={2.2} pos={[0, 1.1, 0]} color={prop.color ?? "#4a8a4a"} />
          <Cyl r={0.15} h={0.8} pos={[0.4, 1.4, 0]} color={prop.color ?? "#4a8a4a"} />
          <Box size={[0.4, 0.14, 0.14]} pos={[0.2, 1.05, 0]} color={prop.color ?? "#4a8a4a"} />
        </group>
      );
      // v8.1: objeto 3D real baixado pela Miku (Poly Haven, CC0) ou já incluso no kit
      case "model": return prop.model ? <ModelProp id={prop.model} turn={prop.turn} size={prop.size} /> : null;
      default: return null;
    }
  })();
  return <group position={pos} rotation={[0, yaw, 0]} scale={s}>{inner}</group>;
};
