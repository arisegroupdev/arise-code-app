// Biblioteca de cenários do scenes.json. Cada cenário tem marcas (onde os personagens ficam) com uma direção
// de câmera padrão (yaw) e um raio livre (maxDist) para a câmera nunca atravessar paredes.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Box, Cyl, Ground, Lamp, Roof, Window, Sign } from "../engine/kit";
import { bricks, planks, sky, water, painted, wallpaper } from "../engine/tex";
import type { Look, V3 } from "../engine/Stage";
import { Street, Pub } from "../ep1/sets";
import { strata, sand, ballast, stoneSlabs } from "./textures";
import { FacetWall, Pebbles, PoleLine, FacetMesa } from "./terrain";
import { Town } from "./town";
import { Umbrella, CafeTable, Luggage, CrateStack, Barrels, Saguaro, Semaphore, WaterTower, Fence, Bunting, Bookshelf, Frame, Plant, Rug, Chair, Cabinet, HangingLamp } from "./dressing";
import type { Mark, SetId, TimeId } from "./types";
import { TGround, TBox, Tri, Ph, useTriMat } from "./pbr"; // v8: superfícies e objetos reais (CC0)

// ---------- luz por horário ----------
export const lookFor = (time: TimeId, interior = false): Look => {
  if (interior || time === "interior") return {
    // v6: luz de interior com direção (janela/lustre), cantos mais escuros e cor menos saturada — como nas referências
    fog: "#2a1408", fogNear: 14, fogFar: 40, sun: { pos: [5, 9, 7], color: "#ffd2a0", intensity: 2.3, shadow: 12 },
    hemi: { sky: "#ffd0a0", ground: "#3a2030", intensity: 0.55 }, ambient: 0.08, exposure: 1.55, ink: 0.04, bloom: 0.75, aperture: 0.5, warm: "#ffa040", cool: "#3a2a6a", vignette: 0.75, saturation: 1.06,
  };
  switch (time) {
    case "golden": return {
      sky: sky("#2558c4", "#6a9ce6", "#ffd8a0", "#fff2dc"), skyPhoto: "sky/golden.jpg", fog: "#e0d4c4", fogNear: 70, fogFar: 380, ink: 0.04, bloom: 0.6,
      sun: { pos: [-20, 12, 14], color: "#ffc27a", intensity: 3.4, shadow: 30 }, hemi: { sky: "#b0c8ff", ground: "#a06a5a", intensity: 1.15 },
      ambient: 0.17, exposure: 1.24, aperture: 0.32, warm: "#ffa050", cool: "#5a3fc8", vignette: 0.4, saturation: 1.28,
    };
    case "sunset": return {
      sky: sky("#2c3f8f", "#c98aa8", "#ffbe78", "#ffe2c4"), skyPhoto: "sky/sunset.jpg", fog: "#e8c4a0", fogNear: 60, fogFar: 320, ink: 0.04, bloom: 0.75,
      sun: { pos: [-24, 6, -30], color: "#ff9a50", intensity: 3.0, shadow: 30 }, hemi: { sky: "#ff9aa0", ground: "#4a2a6a", intensity: 0.95 },
      ambient: 0.14, exposure: 1.22, aperture: 0.32, warm: "#ff8a40", cool: "#6a3fd0", vignette: 0.45, saturation: 1.3,
    };
    case "night": return {
      // v6: noite das referências — céu cinza-azulado com nuvens pesadas, lua, chão iluminado pelo fogo
      sky: sky("#0b1020", "#1d2538", "#3e475c", "#2c3548", true), skyPhoto: "sky/night.jpg", fog: "#2a3142", fogNear: 25, fogFar: 140, ink: 0.04, bloom: 0.95,
      sun: { pos: [-14, 22, 18], color: "#b8c6ff", intensity: 1.1, shadow: 26 }, hemi: { sky: "#6a7aa8", ground: "#3a2a28", intensity: 0.55 },
      ambient: 0.08, exposure: 1.45, aperture: 0.45, warm: "#ffae5a", cool: "#3a4a8a", vignette: 0.7, saturation: 1.02,
    };
    default: return {
      sky: sky("#1c4cc0", "#3a84e4", "#a6cbf2", "#e6f0fc"), skyPhoto: "sky/day.jpg", fog: "#cad6e6", /* v8: céu de foto */ /* v7c: azul profundo da referência */ fogNear: 80, fogFar: 420, ink: 0.04, bloom: 0.5,
      sun: { pos: [16, 18, 12], color: "#fff0d0", intensity: 3.3, shadow: 30 }, hemi: { sky: "#b8d6ff", ground: "#b08a6a", intensity: 1.25 },
      ambient: 0.2, exposure: 1.24, aperture: 0.3, warm: "#ffc080", cool: "#6a5ad0", vignette: 0.3, saturation: 1.22, // v3.6: dia mais claro e quente (modelo)
    };
  }
};

// ---------- peças reutilizáveis ----------
// Trilho ao longo do eixo z, centrado em x
export const Track: React.FC<{ x?: number; y?: number; len?: number; bed?: boolean; gauge?: number }> = ({ x = 0, y = 0, len = 320, bed = true, gauge = 1 }) => {
  const mat = useTriMat("weathered_planks", { scale: 0.9, tint: "#b08a6a" });
  const sleepers = useMemo(() => {
    const geo = new THREE.BoxGeometry(2.4 * gauge, 0.16, 0.32);
    const n = Math.floor(len / 0.85);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { m.makeTranslation(0, 0, -len / 2 + i * 0.85); mesh.setMatrixAt(i, m); }
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }, [len, mat, gauge]);
  return (
    <group position={[x, y, 0]}>
      {bed ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
          <planeGeometry args={[3.6 * gauge, len]} />
          <Tri tex="gravel_stones" scale={0.7} tint="#d8c8b8" />
        </mesh>
      ) : null}
      <primitive object={sleepers} position={[0, 0.1, 0]} />
      {[-0.72 * gauge, 0.72 * gauge].map((rx) => (
        <group key={rx}>
          <Box size={[0.12, 0.16, len]} pos={[rx, 0.26, 0]} color="#3e3936" rough={0.7} /> {/* v8: aço escuro (antes barra clara lilás) */}
          <Box size={[0.07, 0.04, len]} pos={[rx, 0.355, 0]} color="#9a948c" rough={0.45} shadow={false} /> {/* v8: topo do trilho sem faixa branca */}
        </group>
      ))}
    </group>
  );
};

// ---------- cenários ----------
const RailroadCanyon: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="dry_ground_rocks" size={400} scale={0.35} tint="#d8b49c" />
    <Track />
    <Pebbles x={0} len={150} count={6000} loose={1400} looseWidth={16} seed={4} />
    <FacetWall side={1} base={8.5} seed={3} height={44} />
    <FacetWall side={-1} base={10.5} seed={7} height={38} />
    <PoleLine x={-5.2} />
    {/* v3.4 cenografia */}
    <Saguaro pos={[6.2, 0, -8]} h={2.8} rot={0.4} />
    <Saguaro pos={[-7.5, 0, -16]} h={3.4} rot={1.2} />
    <Saguaro pos={[6.8, 0, -30]} h={3.0} />
    <CrateStack pos={[4.8, 0, -11]} rot={0.3} />
    <Semaphore pos={[-1.8, 0, -9]} />
    <Barrels pos={[-3.2, 0, -4]} />
    <WaterTower pos={[-7.2, 0, -40]} />
    <Ph id="boulder_01" pos={[4.2, 0, -2.5]} rot={0.6} s={0.7} />
    <Ph id="namaqualand_boulder_02" pos={[-4.6, 0, -7]} rot={1.1} s={0.8} />
    <Ph id="rock_09" pos={[3.1, 0, 2.2]} rot={2} s={1.2} />
    <Ph id="wooden_barrels_01" pos={[5.4, 0, -5.5]} rot={-0.4} />
    <Ph id="dead_tree_trunk" pos={[-5.8, 0, -13]} rot={0.8} s={0.9} />
  </group>
);

const RailroadDesert: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="dry_ground_rocks" size={800} scale={0.35} tint="#dcb090" /> {/* v8: chão com textura real */}
    <Track len={500} />
    <Pebbles x={0} len={150} count={5000} loose={500} looseWidth={12} seed={8} palette={["#9a8a80", "#b8a08a", "#c98a5a", "#d9b08a", "#8a6a5a"]} />
    <PoleLine x={-4.8} from={-240} to={120} every={24} />
    <FacetMesa pos={[-70, 0, -160]} r={24} h={30} seed={2} />
    <FacetMesa pos={[55, 0, -200]} r={18} h={40} seed={5} />
    <FacetMesa pos={[130, 0, -110]} r={30} h={24} seed={9} />
    <FacetMesa pos={[-140, 0, -60]} r={22} h={34} seed={11} />
    {[[6, -20], [-7, 14], [9, 40], [-10, -60]].map(([x, z], i) => (
      <Cyl key={i} r={0.25} h={1.8} pos={[x, 0.9, z]} color="#4a8a4a" />
    ))}
    {/* v3.4 cenografia */}
    <Saguaro pos={[6, 0, -7]} h={2.9} rot={0.5} />
    <Saguaro pos={[-8, 0, -12]} h={3.4} rot={1.4} />
    <Saguaro pos={[12, 0, -25]} h={3.8} />
    <Semaphore pos={[-1.8, 0, -12]} />
    <WaterTower pos={[-9, 0, -28]} />
    <CrateStack pos={[4.5, 0, -14]} rot={-0.3} />
    <Barrels pos={[6.5, 0, -18]} />
    <Fence from={[5, 0, -3]} to={[8, 0, -22]} />
    <Ph id="quiver_tree_01" pos={[-6.5, 0, -5]} rot={0.4} />
    <Ph id="boulder_01" pos={[4.4, 0, 1.5]} rot={2.2} s={0.6} />
    <Ph id="namaqualand_boulder_02" pos={[-4.2, 0, 3]} rot={0.3} s={0.7} />
    <Ph id="rock_09" pos={[3.4, 0, -3.5]} rot={1} s={1.4} />
    <Ph id="wooden_crate_01" pos={[3.6, 0, -9]} rot={0.3} />
  </group>
);

const Bridge: React.FC<{ time: TimeId }> = () => {
  const towers: JSX.Element[] = [];
  for (let z = -60; z <= 60; z += 10) {
    towers.push(
      <group key={z}>
        {[-1.9, 1.9].map((x) => <TBox key={x} tex="weathered_planks" size={[0.34, 44, 0.34]} pos={[x, -22.4, z]} scale={1} tint="#9a7a62" />)}
        {Array.from({ length: 5 }).map((_, k) => <TBox key={k} tex="weathered_planks" size={[4.1, 0.24, 0.24]} pos={[0, -2 - k * 8, z]} scale={1} tint="#9a7a62" />)}
        <TBox tex="weathered_planks" size={[0.2, 9, 0.2]} pos={[0, -6, z]} rot={[0, 0, 0.42]} scale={1} tint="#9a7a62" />
      </group>,
    );
  }
  return (
    <group>
      <TBox tex="weathered_planks" size={[4.4, 0.4, 140]} pos={[0, -0.2, 0]} scale={0.6} tint="#c09070" />
      <Track bed={false} len={140} />
      {[-2.15, 2.15].map((x) => (
        <group key={x}>
          <TBox tex="weathered_planks" size={[0.12, 0.14, 140]} pos={[x, 1.1, 0]} scale={0.8} tint="#a88468" />
          {Array.from({ length: 70 }).map((_, i) => <TBox key={i} tex="weathered_planks" size={[0.1, 1.1, 0.1]} pos={[x, 0.55, -70 + i * 2]} scale={1} tint="#a88468" shadow={false} />)}
        </group>
      ))}
      {towers}
      <FacetWall side={1} base={20} seed={13} height={6} yBottom={-46} len={300} depth={9} />
      <FacetWall side={-1} base={20} seed={17} height={4} yBottom={-46} len={300} depth={9} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -44, 0]}>
        <planeGeometry args={[80, 400]} />
        <meshStandardMaterial map={water("#2b5da8", [4, 20])} roughness={0.3} />
      </mesh>
    </group>
  );
};

const Station: React.FC<{ time: TimeId }> = ({ time }) => (
  <group>
    <TGround tex="dry_ground_rocks" size={600} scale={0.35} tint="#dcbca4" />
    <Track />
    <Pebbles x={0} len={110} count={4000} loose={400} looseWidth={10} seed={21} />
    <PoleLine x={-4.5} from={-120} to={120} every={22} />
    <FacetWall side={-1} base={46} seed={23} height={26} len={400} depth={10} />
    <FacetMesa pos={[-90, 0, -120]} r={26} h={34} seed={4} />
    <FacetMesa pos={[-70, 0, 110]} r={20} h={26} seed={6} />
    <TBox tex="weathered_planks" size={[7, 0.9, 90]} pos={[5.5, 0.45, 0]} scale={0.55} tint="#d0a080" />
    <Box size={[0.35, 0.92, 90]} pos={[2.15, 0.46, 0]} map={stoneSlabs("#b8ab98", [1, 40])} />
    <Box size={[0.3, 0.02, 90]} pos={[2.3, 0.91, 0]} color="#e8c84a" shadow={false} />
    {Array.from({ length: 8 }).map((_, i) => <Cyl key={i} r={0.12} h={4.4} pos={[8.6, 3.1, -35 + i * 10]} color="#2a5a4a" />)}
    <Box size={[2.6, 0.2, 92]} pos={[9.6, 5.35, 0]} rot={[0, 0, -0.18]} color="#c9a64a" />
    <group position={[14.5, 0, 0]}>
      <Box size={[8, 14, 60]} pos={[0, 7, 0]} map={bricks("#a3533b", [8, 3])} />
      {[-20, -10, 0, 10, 20].map((z) => <Window key={z} w={2.2} h={3.6} pos={[-4.02, 3.6, z]} rotY={-Math.PI / 2} lit={time === "night"} panes={[2, 3]} />)}
      <Box size={[0.2, 2.6, 2.6]} pos={[-4.15, 11, 0]} color="#efe6d2" />
      <mesh position={[-4.3, 11, 0]} rotation={[0, -Math.PI / 2, 0]}><circleGeometry args={[1.0, 32]} /><meshStandardMaterial color="#fbf7ea" /></mesh>
      <Box size={[0.05, 0.75, 0.08]} pos={[-4.35, 11.3, 0]} color="#161212" shadow={false} />
      <Box size={[0.05, 0.08, 0.55]} pos={[-4.35, 11, 0.25]} color="#161212" shadow={false} />
      <Sign lines={["CENTRAL STATION"]} pos={[-4.12, 8.4, 0]} w={10} h={1.3} rotY={-Math.PI / 2} />
    </group>
    {[-12, 12].map((z) => (
      <group key={z} position={[8, 0.9, z]}>
        <Box size={[0.6, 0.12, 2.4]} pos={[0, 0.5, 0]} color="#6a4a32" />
        <Box size={[0.12, 0.6, 2.4]} pos={[0.3, 0.85, 0]} color="#6a4a32" />
        <Box size={[0.5, 0.5, 0.12]} pos={[0, 0.25, -1.1]} color="#2a2a2a" />
        <Box size={[0.5, 0.5, 0.12]} pos={[0, 0.25, 1.1]} color="#2a2a2a" />
      </group>
    ))}
    {[-24, 0, 24].map((z) => <Lamp key={z} pos={[3.2, 0.9, z]} on={time === "night"} />)}
    {/* v3.4 cenografia: café na plataforma, bagagem, bandeirinhas, sinal e caixa d'água */}
    <Umbrella pos={[9.8, 0.9, -11]} a="#d9542b" b="#1f3a5c" />
    <CafeTable pos={[9.8, 0.9, -11]} />
    <Umbrella pos={[9.8, 0.9, -21]} a="#e8c84a" b="#2f9ac9" tilt={-0.06} />
    <CafeTable pos={[9.8, 0.9, -21]} top="#d9542b" />
    <Luggage pos={[7.2, 0.9, -3.4]} rot={0.4} />
    <CrateStack pos={[6.8, 0.9, -14]} rot={0.2} />
    <Barrels pos={[9.8, 0.9, -29]} />
    <Bunting from={[8.6, 4.9, -35]} to={[8.6, 4.9, -5]} />
    <Bunting from={[8.6, 4.9, 5]} to={[8.6, 4.9, 35]} colors={["#2f9ac9", "#f4f0e6", "#d9542b"]} />
    <Semaphore pos={[-2.2, 0, -14]} />
    <WaterTower pos={[-12, 0, -30]} />
    <Saguaro pos={[-9, 0, -8]} h={3.2} />
    {/* do outro lado do trilho (fundo dos planos virados para o trilho) */}
    <CrateStack pos={[-3.8, 0, -6]} rot={0.5} color="#b07a3a" />
    <Barrels pos={[-3.4, 0, 3.5]} />
    <Saguaro pos={[-6.5, 0, 1.5]} h={2.6} rot={0.8} />
    <Fence from={[-7, 0, -24]} to={[-7, 0, 24]} />
    <Luggage pos={[-3.2, 0, -1.2]} rot={-0.6} />
    <Ph id="wooden_barrels_01" pos={[7.6, 0.9, 3.5]} rot={0.5} />
    <Ph id="wooden_lantern_01" pos={[6.2, 0.9, 1.2]} rot={0.2} s={1.2} />
    <Ph id="wooden_bucket_01" pos={[6.9, 0.9, -1.5]} />
    <Ph id="boulder_01" pos={[-4.4, 0, -10]} rot={1} s={0.6} />
  </group>
);

const Office: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="weathered_planks" size={30} scale={0.45} tint="#c89a78" />
    <TBox tex="raw_plank_wall" size={[16, 6, 0.3]} pos={[0, 3, -5]} scale={0.32} tint="#e0b890" />
    <TBox tex="raw_plank_wall" size={[0.3, 6, 14]} pos={[-8, 3, 2]} scale={0.32} tint="#e0b890" />
    <TBox tex="raw_plank_wall" size={[0.3, 6, 14]} pos={[8, 3, 2]} scale={0.32} tint="#e0b890" />
    <Window w={2.4} h={2.6} pos={[3.8, 3.2, -4.84]} lit={false} panes={[2, 2]} />
    <group position={[-1.6, 0, -2.6]}>
      <Box size={[3, 0.15, 1.4]} pos={[0, 1.05, 0]} color="#5a3a26" />
      {[[-1.35, -0.6], [1.35, -0.6], [-1.35, 0.6], [1.35, 0.6]].map(([x, z], i) => <Box key={i} size={[0.12, 1.0, 0.12]} pos={[x, 0.5, z]} color="#3a2618" />)}
      <Box size={[0.5, 0.35, 0.4]} pos={[0.8, 1.3, 0]} color="#e9e4d8" />
    </group>
    <Box size={[2.6, 4.2, 0.6]} pos={[-5.6, 2.1, -4.5]} map={painted("#6a4a32", [1, 1], 300)} />
    {/* v3.4 cenografia */}
    <Bookshelf pos={[-3.2, 0, -4.55]} />
    <Bookshelf pos={[-7.6, 0, -1]} rot={Math.PI / 2} />
    <Frame pos={[0.9, 3.3, -4.83]} art="#3d6a8a" />
    <Frame pos={[-1.6, 3.0, -4.83]} w={1.4} h={1.0} art="#a8743f" />
    <Frame pos={[7.83, 3.1, -1]} rotY={-Math.PI / 2} art="#8a2a2a" />
    <Plant pos={[6.4, 0, -4.1]} s={1.2} />
    <Plant pos={[-7.2, 0, 3.5]} />
    <Cabinet pos={[7.4, 0, -2.6]} rot={-Math.PI / 2} />
    <Chair pos={[-1.6, 0, -3.5]} rot={0} />
    <Rug pos={[0.4, 0, -0.4]} />
    <HangingLamp pos={[0.4, 4.6, -1.2]} />
    <Ph id="vintage_grandfather_clock_01" pos={[5.2, 0, -4.4]} />
    <Ph id="vintage_oil_lamp" pos={[-2.4, 1.13, -2.6]} s={1.3} />
    <Ph id="wooden_stool_01" pos={[2.6, 0, -2.8]} rot={0.5} />
    <pointLight position={[0, 5, 1]} intensity={30} distance={14} decay={2} color="#ffd9a0" />
  </group>
);

const Plain: React.FC<{ time: TimeId }> = () => <TGround tex="dry_ground_rocks" size={400} scale={0.35} tint="#dcc4a8" />;

const StreetSet: React.FC<{ time: TimeId }> = ({ time }) => <Street day={time === "day" || time === "golden"} snowFall={time === "night"} />;
const PubSet: React.FC<{ time: TimeId }> = () => <Pub />;

// ---------- v8: cenários novos (mina, entrada da mina, cabana) — superfícies e objetos reais ----------
const Lantern: React.FC<{ pos: V3; k?: number }> = ({ pos, k = 1 }) => (
  <group position={pos}>
    <Ph id="wooden_lantern_01" s={0.9} />
    <pointLight position={[0, 0.35, 0.25]} intensity={9 * k} distance={7} decay={2} color="#ffb060" />
  </group>
);
const MineFrame: React.FC<{ z: number; w?: number; h?: number }> = ({ z, w = 4.2, h = 3.1 }) => (
  <group position={[0, 0, z]}>
    {[-w / 2, w / 2].map((x) => <TBox key={x} tex="weathered_planks" size={[0.32, h, 0.32]} pos={[x, h / 2, 0]} scale={1.2} tint="#c89870" />)}
    <TBox tex="weathered_planks" size={[w + 0.6, 0.34, 0.36]} pos={[0, h + 0.1, 0]} scale={1.2} tint="#c89870" />
  </group>
);
const MineTunnel: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="dirt_floor" size={80} scale={0.45} tint="#e8c098" />
    <Track len={80} gauge={0.55} x={-0.6} />
    {/* paredes e teto de rocha (cilindro visto por dentro) */}
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.6, -10]} scale={[1, 1, 0.92]} receiveShadow>
      <cylinderGeometry args={[3.4, 3.4, 80, 28, 1, true]} />
      <Tri tex="rock_face" side={THREE.BackSide} scale={0.28} tint="#e0b088" gain={1.9} />
    </mesh>
    {[4, -2, -8, -14, -20, -26].map((z) => <MineFrame key={z} z={z} />)}
    <Lantern pos={[-2.0, 2.3, -2.2]} />
    <Lantern pos={[2.0, 2.3, -8.2]} k={0.8} />
    <Lantern pos={[-2.0, 2.3, -14.2]} k={0.7} />
    <Ph id="wooden_barrels_01" pos={[1.6, 0, -4.5]} rot={0.4} s={0.9} />
    <Ph id="wooden_crate_01" pos={[-1.8, 0, -6]} rot={0.2} />
    <Ph id="wooden_bucket_01" pos={[1.3, 0, -1.2]} />
    <Ph id="wooden_axe" pos={[1.7, 0, 1.6]} rot={1.2} />
    <Ph id="wooden_ladder" pos={[2.2, 0, -11]} rot={-0.3} s={0.9} />
    <Ph id="rock_09" pos={[-1.9, 0, 2.2]} rot={1.3} s={0.8} />
    <Ph id="boulder_01" pos={[1.9, 0, -17]} s={0.5} />
    <pointLight position={[0, 2.4, 3]} intensity={6} distance={10} decay={2} color="#ffc890" />
  </group>
);
const MineEntrance: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="dry_ground_rocks" size={300} scale={0.35} tint="#f0c098" />
    <Track len={60} gauge={0.55} x={-0.4} />
    {/* paredão de rocha atrás, virado para a câmera */}
    <group rotation={[0, Math.PI / 2, 0]}><FacetWall side={1} base={7.5} seed={31} height={22} len={90} depth={5} palette={["#b88a64", "#a87a58", "#c89a70", "#9a7050", "#b08060"]} /></group>
    {/* boca da mina */}
    <group position={[-0.4, 0, -6.9]}>
      <mesh position={[0, 1.6, -1.2]}><boxGeometry args={[3.6, 3.2, 2.2]} /><meshBasicMaterial color="#0a0706" /></mesh>
      <MineFrame z={0} w={3.6} h={3.0} />
      <Sign lines={["GOLD MINE"]} pos={[0, 3.9, 0.25]} w={4.4} h={0.9} />
    </group>
    <Ph id="wooden_barrels_01" pos={[2.6, 0, -4.8]} rot={-0.5} />
    <Ph id="wooden_crate_01" pos={[-3, 0, -5]} rot={0.4} />
    <Ph id="wooden_crate_01" pos={[-3.1, 0.75, -5.1]} rot={0.1} s={0.8} />
    <Lantern pos={[1.7, 2.2, -6.6]} k={0.5} />
    <Ph id="boulder_01" pos={[4.6, 0, -3]} rot={0.6} s={0.8} />
    <Ph id="namaqualand_boulder_02" pos={[-5, 0, -2]} rot={2} s={0.9} />
    <Ph id="rock_09" pos={[3, 0, 1.5]} rot={1.6} s={1.2} />
    <Ph id="dead_tree_trunk" pos={[-6, 0, -4.5]} rot={-0.6} s={0.8} />
    <Ph id="wooden_bucket_01" pos={[1.6, 0, -3.6]} />
  </group>
);
const Cabin: React.FC<{ time: TimeId }> = () => (
  <group>
    <TGround tex="weathered_planks" size={30} scale={0.45} tint="#c89a78" />
    <TBox tex="raw_plank_wall" size={[14, 5, 0.3]} pos={[0, 2.5, -4.5]} scale={0.32} tint="#e8c098" />
    <TBox tex="raw_plank_wall" size={[0.3, 5, 12]} pos={[-6, 2.5, 1.5]} scale={0.32} tint="#e8c098" />
    <TBox tex="raw_plank_wall" size={[0.3, 5, 12]} pos={[6, 2.5, 1.5]} scale={0.32} tint="#e8c098" />
    {[-4, 0, 4].map((x) => <TBox key={x} tex="weathered_planks" size={[0.3, 0.3, 12]} pos={[x, 4.6, 1.5]} scale={1} tint="#b08060" />)}
    <Window w={1.8} h={1.6} pos={[3.2, 2.6, -4.34]} lit={false} panes={[2, 2]} />
    {/* mesa rústica */}
    <group position={[-2.2, 0, -2.4]}>
      <TBox tex="weathered_planks" size={[2.4, 0.12, 1.2]} pos={[0, 0.95, 0]} scale={0.8} tint="#c89a78" />
      {[[-1.05, -0.5], [1.05, -0.5], [-1.05, 0.5], [1.05, 0.5]].map(([x, z], i) => <TBox key={i} tex="weathered_planks" size={[0.12, 0.92, 0.12]} pos={[x, 0.46, z]} scale={1} tint="#a07858" />)}
    </group>
    <Ph id="vintage_oil_lamp" pos={[-1.6, 1.01, -2.5]} s={1.3} />
    <pointLight position={[-1.6, 1.6, -2.2]} intensity={7} distance={8} decay={2} color="#ffb060" />
    <Ph id="wooden_stool_01" pos={[-2.8, 0, -1.4]} rot={0.3} />
    <Ph id="wooden_barrels_01" pos={[4.6, 0, -3.2]} rot={0.2} s={0.9} />
    <Ph id="vintage_grandfather_clock_01" pos={[1.2, 0, -4.1]} />
    <Ph id="wooden_bookshelf_worn" pos={[-5.4, 0, -1]} rot={Math.PI / 2} />
    <Ph id="wooden_bucket_01" pos={[3.4, 0, -2.6]} />
    <Ph id="wooden_axe" pos={[5.2, 0, -1]} rot={0.6} />
    <pointLight position={[0, 4, 2]} intensity={10} distance={14} decay={2} color="#ffd9a0" />
  </group>
);

export type SetDef = {
  Component: React.FC<{ time: TimeId }>;
  marks: Record<string, Mark>;
  interior?: boolean;
  maxDist?: number; // distância máxima da câmera ao assunto (interiores / cenários fechados)
  minY?: number; // altura mínima da câmera
  maxY?: number; // altura máxima da câmera (cenários com teto/cobertura)
  trackX?: number | null; // posição x do trilho (para props/fx "track")
};

export const SETS: Record<SetId, SetDef> = {
  railroad_canyon: { Component: RailroadCanyon, trackX: 0, maxDist: 8.5,
    marks: { main: { pos: [2.5, 0, 0], yaw: 0.3 }, track: { pos: [0, 0.36, 4], yaw: 0 }, far: { pos: [1.5, 0, -24], yaw: 0.2 }, rocks: { pos: [3.6, 0, -4.5], yaw: -0.25 } } },
  railroad_desert: { Component: RailroadDesert, trackX: 0,
    marks: { main: { pos: [1.9, 0, 0], yaw: 0.35 }, track: { pos: [0, 0.36, 4], yaw: 0 }, far: { pos: [2, 0, -40], yaw: 0.25 }, pole: { pos: [-3.4, 0, -4], yaw: -0.4 } } },
  bridge: { Component: Bridge, trackX: 0, minY: 0.5,
    marks: { main: { pos: [0.9, 0, 0], yaw: 0.12 }, edge: { pos: [1.4, 0, 6], yaw: 0.9 }, far: { pos: [0.8, 0, -30], yaw: 0.3 } } },
  station: { Component: Station, trackX: 0, maxY: 4.6,
    marks: { main: { pos: [4.0, 0.9, 0], yaw: 0.35 }, platform: { pos: [5.2, 0.9, -8], yaw: 0.45 }, track: { pos: [0, 0.36, 6], yaw: 0.1 }, door: { pos: [9.5, 0.9, 4], yaw: -1.2 } } },
  street: { Component: StreetSet, trackX: null, maxDist: 12,
    marks: { main: { pos: [-3.6, 0, 6.2], yaw: 0 }, corner: { pos: [3.8, 0, 1.0], yaw: 0.6 }, far: { pos: [-9, 0, 5.5], yaw: 0.2 } } },
  pub: { Component: PubSet, trackX: null, interior: true, maxDist: 5.6, maxY: 3.2,
    marks: { main: { pos: [-3.6, 0, 1.6], yaw: 0.85 }, bar: { pos: [-2.6, 0, 1.0], yaw: 0.6 }, table: { pos: [-4.3, 0, 1.9], yaw: 0.9 } } },
  office: { Component: Office, trackX: null, interior: true, maxDist: 8.5, maxY: 4.2,
    marks: { main: { pos: [0.6, 0, -0.6], yaw: 0 }, desk: { pos: [-1.0, 0, -1.4], yaw: 0.3 }, window: { pos: [3.4, 0, -3.4], yaw: -0.4 } } },
  town: { Component: Town as React.FC<{ time: TimeId }>, trackX: null, maxDist: 10, maxY: 9,
    marks: { main: { pos: [0.8, 0, 3], yaw: 0.2 }, corner: { pos: [2.6, 0, -3], yaw: -0.45 }, fountain: { pos: [0.6, 0, -11.5], yaw: 0.3 }, market: { pos: [2.2, 0, -5.5], yaw: -0.9 }, far: { pos: [0, 0, -30], yaw: 0.1 } } },
  plain: { Component: Plain, trackX: null, marks: { main: { pos: [0, 0, 0], yaw: 0 } } },
  mine_tunnel: { Component: MineTunnel, trackX: -0.6, interior: true, maxDist: 5, maxY: 2.6,
    marks: { main: { pos: [0.9, 0, 0], yaw: 0.25 }, far: { pos: [0.6, 0, -11], yaw: 0.15 }, wall: { pos: [-1.3, 0, -3], yaw: 0.5 } } },
  mine_entrance: { Component: MineEntrance, trackX: -0.4, maxDist: 9, maxY: 6,
    marks: { main: { pos: [1.5, 0, 0], yaw: 0.3 }, door: { pos: [0.9, 0, -4.6], yaw: 0.15 }, side: { pos: [-2.4, 0, -1.5], yaw: -0.4 } } },
  cabin: { Component: Cabin, trackX: null, interior: true, maxDist: 6, maxY: 3.8,
    marks: { main: { pos: [0.6, 0, -0.4], yaw: 0.1 }, table: { pos: [-1.4, 0, -1.4], yaw: 0.4 }, door: { pos: [3.2, 0, 1.2], yaw: -0.5 } } },
};

// Faz o mundo inteiro andar levemente (vento/folhas) — usado por alguns fx
export const useShotTime = () => { const f = useCurrentFrame(); const { fps } = useVideoConfig(); return f / fps; };
export { Roof };
