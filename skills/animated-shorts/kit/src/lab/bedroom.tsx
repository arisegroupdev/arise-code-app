// Quarto gótico à noite: papel de parede floral, penteadeira com espelho tríplice dourado (reflexo real),
// frascos, cama de ferro com lençóis amarrotados, janela com cortinas e luar azul.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { make, shade } from "../engine/tex";

export const ROOM = { mirrorZ: -1.72, mirrorY: 1.5, heroine: [0, 0, -0.7] as [number, number, number], cat: [0.55, 0.56, 2.95] as [number, number, number] };

const wallpaper = () => make("lab-wallpaper", 1024, 1024, (g, r) => {
  g.fillStyle = "#2c3136"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "180,190,200"},${0.04 * r()})`; g.fillRect(r() * 1024, r() * 1024, 3, 3); }
  // damasco floral: rosas + folhas, repetido em losango
  const flower = (x: number, y: number, s: number) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = "rgba(170,160,150,0.3)";
    for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.ellipse(0, -22, 14, 26, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "rgba(190,175,180,0.35)"; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(120,140,130,0.4)"; g.lineWidth = 5;
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(sx * 40, 60, sx * 70, 40, sx * 90, 80); g.stroke();
      g.fillStyle = "rgba(110,135,125,0.35)"; g.beginPath(); g.ellipse(sx * 60, 55, 22, 9, sx * 0.6, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) flower(x * 256 + (y % 2) * 128 + 64, y * 230 + 80, 1 + r() * 0.15);
  // manchas de envelhecimento
  for (let i = 0; i < 40; i++) { const gr = g.createRadialGradient(r() * 1024, r() * 1024, 0, 0, 0, 0); void gr; g.fillStyle = `rgba(10,14,18,${0.08 * r()})`; g.beginPath(); g.arc(r() * 1024, r() * 1024, 40 + r() * 120, 0, Math.PI * 2); g.fill(); }
}, [3, 2]);

const planks = () => make("lab-planks", 512, 512, (g, r) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = shade("#2c1f19", 0.8 + r() * 0.4); g.fillRect(0, i * 64, 512, 64); g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 3; g.strokeRect(-2, i * 64, 516, 64);
    for (let k = 0; k < 18; k++) { g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 1; g.beginPath(); const y = i * 64 + r() * 64; g.moveTo(0, y); g.bezierCurveTo(170, y + 4, 340, y - 4, 512, y); g.stroke(); } }
}, [4, 6]);

const linen = () => make("lab-linen", 512, 512, (g, r) => {
  g.fillStyle = "#8c939c"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "30,40,60" : "230,235,245"},${0.08 * r()})`; g.fillRect(r() * 512, r() * 512, 2, 6); }
  // bordado de renda na barra
  g.strokeStyle = "rgba(240,245,250,0.25)"; g.lineWidth = 2; for (let x = 0; x < 512; x += 16) { g.beginPath(); g.arc(x, 500, 8, Math.PI, 0); g.stroke(); }
}, [2, 2]);

// espelho em arco: Reflector com a forma do arco
function useArchMirror(w: number, h: number, res: [number, number]) {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
    const geo = new THREE.ShapeGeometry(s, 32);
    const r = new Reflector(geo, { textureWidth: res[0], textureHeight: res[1], color: new THREE.Color("#8b97a6"), clipBias: 0.003 });
    const frame = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.getPoints(64).map((p) => new THREE.Vector3(p.x, p.y, 0)), true), 128, 0.028, 10, true);
    return { r, frame };
  }, [w, h, res[0], res[1]]);
}

const Gold = () => <meshStandardMaterial color="#b08a45" metalness={0.9} roughness={0.32} />;

function Vanity() {
  const main = useArchMirror(0.78, 1.3, [1400, 2300]);
  const side = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2a3644", metalness: 0.9, roughness: 0.18 }), []);
  const sideShape = useMemo(() => { const s = new THREE.Shape(); const w = 0.3, h = 1.05; s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0); return s; }, []);
  const sideFrame = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sideShape.getPoints(48).map((p) => new THREE.Vector3(p.x, p.y, 0)), true), 96, 0.02, 8, true), [sideShape]);
  const bottles = useMemo(() => [
    { x: -0.55, h: 0.2, r: 0.045, c: "#5a7a86" }, { x: -0.42, h: 0.14, r: 0.035, c: "#7a6a4a" }, { x: 0.38, h: 0.24, r: 0.05, c: "#6c8a92" },
    { x: 0.52, h: 0.17, r: 0.04, c: "#8a7350" }, { x: 0.63, h: 0.12, r: 0.03, c: "#4a6070" }, { x: -0.25, h: 0.09, r: 0.04, c: "#3c4a56" },
  ], []);
  return (
    <group position={[0, 0, ROOM.mirrorZ]}>
      {/* mesa */}
      <mesh position={[0, 0.74, 0.27]} castShadow receiveShadow><boxGeometry args={[1.6, 0.06, 0.55]} /><meshStandardMaterial color="#2a1a14" roughness={0.45} /></mesh>
      <mesh position={[0, 0.45, 0.3]}><boxGeometry args={[1.5, 0.55, 0.48]} /><meshStandardMaterial color="#21140f" roughness={0.6} /></mesh>
      {[-0.45, 0, 0.45].map((x) => <mesh key={x} position={[x, 0.6, 0.545]}><boxGeometry args={[0.36, 0.16, 0.01]} /><meshStandardMaterial color="#2e1d16" roughness={0.5} /></mesh>)}
      {[-0.45, 0, 0.45].map((x) => <mesh key={"k" + x} position={[x, 0.6, 0.556]}><sphereGeometry args={[0.012, 10, 8]} /><Gold /></mesh>)}
      {/* toalhinha de renda */}
      <mesh position={[0.05, 0.773, 0.3]} rotation={[-Math.PI / 2, 0, 0.05]}><circleGeometry args={[0.32, 40]} /><meshStandardMaterial color="#c9c3b8" roughness={0.9} transparent opacity={0.85} /></mesh>
      {/* espelho central com reflexo real */}
      <group position={[0, 0.82, 0.02]}>
        <primitive object={main.r} />
        <mesh geometry={main.frame}><Gold /></mesh>
        {/* ornamento do topo */}
        <group position={[0, 1.33, 0.02]}>
          <mesh rotation={[0, 0, 0]}><torusGeometry args={[0.07, 0.016, 8, 24, Math.PI]} /><Gold /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.1, -0.02, 0]} rotation={[0, 0, s * 0.6]}><torusGeometry args={[0.045, 0.012, 8, 20, Math.PI * 1.4]} /><Gold /></mesh>)}
          <mesh position={[0, 0.06, 0]}><sphereGeometry args={[0.025, 12, 10]} /><Gold /></mesh>
        </group>
      </group>
      {/* espelhos laterais em ângulo */}
      {[-1, 1].map((sg) => (
        <group key={sg} position={[sg * 0.58, 0.82, 0.08]} rotation={[0, -sg * 0.45, 0]}>
          <mesh material={side}><shapeGeometry args={[sideShape, 24]} /></mesh>
          <mesh geometry={sideFrame}><Gold /></mesh>
        </group>
      ))}
      {/* frascos de perfume */}
      {bottles.map((b, i) => (
        <group key={i} position={[b.x, 0.77, 0.28 + (i % 2) * 0.08]}>
          <mesh castShadow><latheGeometry args={[[[0.001, 0], [b.r, 0.005], [b.r * 1.05, b.h * 0.55], [b.r * 0.6, b.h * 0.85], [b.r * 0.3, b.h], [0.001, b.h]].map(([x, y]) => new THREE.Vector2(x, y)), 24]} />
            <meshStandardMaterial color={b.c} roughness={0.08} metalness={0.35} transparent opacity={0.85} /></mesh>
          <mesh position={[0, b.h + 0.025, 0]}><cylinderGeometry args={[b.r * 0.35, b.r * 0.45, 0.05, 12]} /><Gold /></mesh>
        </group>
      ))}
      {/* porta-joias */}
      <mesh position={[-0.12, 0.8, 0.42]}><cylinderGeometry args={[0.05, 0.05, 0.04, 20]} /><Gold /></mesh>
    </group>
  );
}

function Bed() {
  const duvet = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.9, 2.2, 90, 100); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i);
      let y = 0.02 * Math.sin(x * 9 + z * 3) + 0.035 * Math.sin(z * 6 + x * 2) * Math.cos(x * 4) + 0.015 * Math.sin(x * 23 + z * 17);
      const over = Math.max(0, Math.abs(x) - 0.78); // cai pelas laterais
      y -= over * 2.6; const xs = Math.sign(x) * Math.min(Math.abs(x), 0.8 + over * 0.15);
      P.setXYZ(i, xs, y, z);
    }
    g.computeVertexNormals(); return g;
  }, []);
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.7, roughness: 0.45 }), []);
  return (
    <group position={[0.55, 0, 3.2]}>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow><boxGeometry args={[1.62, 0.3, 2.1]} /><meshStandardMaterial color="#5c626a" roughness={0.9} /></mesh>
      <mesh geometry={duvet} position={[0, 0.52, -0.05]} castShadow receiveShadow><meshStandardMaterial map={linen()} roughness={0.95} side={THREE.DoubleSide} /></mesh>
      {[-0.4, 0.4].map((x) => <mesh key={x} position={[x, 0.6, 0.85]} scale={[0.36, 0.1, 0.22]} castShadow><sphereGeometry args={[1, 24, 16]} /><meshStandardMaterial color="#a9b3c2" roughness={0.95} /></mesh>)}
      {/* cabeceira de ferro com volutas */}
      <group position={[0, 0, 1.08]}>
        {[-0.82, 0.82].map((x) => <mesh key={x} material={iron} position={[x, 0.75, 0]}><cylinderGeometry args={[0.03, 0.03, 1.5, 12]} /></mesh>)}
        {[-0.82, 0.82].map((x) => <mesh key={"b" + x} material={iron} position={[x, 1.52, 0]}><sphereGeometry args={[0.05, 12, 10]} /></mesh>)}
        <mesh material={iron} position={[0, 1.3, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 1.64, 8]} /></mesh>
        <mesh material={iron} position={[0, 0.75, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 1.64, 8]} /></mesh>
        <mesh material={iron} position={[0, 1.3, 0]}><torusGeometry args={[0.55, 0.018, 8, 48, Math.PI]} /></mesh>
        {[-0.5, -0.25, 0, 0.25, 0.5].map((x, i) => (
          <group key={i} position={[x, 1.02, 0]}>
            <mesh material={iron}><cylinderGeometry args={[0.01, 0.01, 0.54, 6]} /></mesh>
            <mesh material={iron} position={[0.06, 0.12, 0]}><torusGeometry args={[0.06, 0.009, 6, 20, Math.PI * 1.6]} /></mesh>
            <mesh material={iron} position={[-0.06, -0.12, 0]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.06, 0.009, 6, 20, Math.PI * 1.6]} /></mesh>
          </group>
        ))}
      </group>
      {/* pés da cama */}
      {[-0.78, 0.78].map((x) => <mesh key={x} material={iron} position={[x, 0.25, -1.02]}><cylinderGeometry args={[0.025, 0.025, 0.5, 10]} /></mesh>)}
    </group>
  );
}

function Curtains() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.9, 2.6, 60, 6); const P = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, Math.sin(x * 26) * 0.045 + Math.sin(x * 9 + y) * 0.02); }
    g.computeVertexNormals(); return g;
  }, []);
  return (
    <group position={[-1.3, 0, 4.45]} rotation={[0, Math.PI, 0]}>
      {/* janela iluminada pela lua */}
      <mesh position={[0, 1.6, 0.03]}><planeGeometry args={[1.1, 1.8]} /><meshBasicMaterial color="#3d5c84" /></mesh>
      {[-0.5, 0.5].map((x) => <mesh key={x} geometry={geo} position={[x, 1.45, -0.06]}>
        <meshStandardMaterial color="#4c627c" emissive="#2a4566" emissiveIntensity={0.5} roughness={1} transparent opacity={0.9} side={THREE.DoubleSide} /></mesh>)}
      <mesh position={[0, 2.78, -0.08]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 2.1, 8]} /><meshStandardMaterial color="#222" metalness={0.6} /></mesh>
    </group>
  );
}

export const Bedroom: React.FC = () => {
  const wall = useMemo(() => new THREE.MeshStandardMaterial({ map: wallpaper(), roughness: 0.92 }), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.3]} receiveShadow><planeGeometry args={[5.4, 6.6]} /><meshStandardMaterial map={planks()} roughness={0.55} /></mesh>
      <mesh position={[0, 1.6, -1.8]} material={wall} receiveShadow><planeGeometry args={[5.4, 3.2]} /></mesh>
      <mesh position={[0, 1.6, 4.5]} rotation={[0, Math.PI, 0]} material={wall}><planeGeometry args={[5.4, 3.2]} /></mesh>
      <mesh position={[-2.7, 1.6, 1.35]} rotation={[0, Math.PI / 2, 0]} material={wall}><planeGeometry args={[6.3, 3.2]} /></mesh>
      <mesh position={[2.7, 1.6, 1.35]} rotation={[0, -Math.PI / 2, 0]} material={wall}><planeGeometry args={[6.3, 3.2]} /></mesh>
      <mesh position={[0, 3.2, 1.35]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[5.4, 6.3]} /><meshStandardMaterial color="#1a1f26" /></mesh>
      {/* rodapé e moldura de teto */}
      <mesh position={[0, 0.06, -1.78]}><boxGeometry args={[5.4, 0.12, 0.03]} /><meshStandardMaterial color="#1b1512" /></mesh>
      <Vanity />
      <Bed />
      <Curtains />
      {/* luar entrando pela janela e luz fria da penteadeira */}
      <pointLight position={[-1.3, 1.7, 4.0]} color="#7aa6e6" intensity={3.2} distance={6} decay={1.6} />
      <pointLight position={[0.45, 2.0, -1.15]} color="#e9dccb" intensity={1.6} distance={3.0} decay={1.6} />
      <pointLight position={[-0.9, 1.0, -1.3]} color="#f0b27a" intensity={0.35} distance={1.8} decay={2} />
    </group>
  );
};
