// Gato listrado azul-acinzentado de olhos amarelos brilhantes e sorriso largo — design próprio do kit.
// Corpo sentado (cena da cama) e cabeça para close (dupla exposição). Procedural, animado por tempo.
import React, { useMemo } from "react";
import * as THREE from "three";
import { make } from "./tex";

const furTex = () => make("grincat-fur", 1024, 512, (g, r) => {
  g.fillStyle = "#56687e"; g.fillRect(0, 0, 1024, 512);
  // pelagem: muitos fios curtos
  for (let i = 0; i < 9000; i++) { const x = r() * 1024, y = r() * 512; g.strokeStyle = r() < 0.5 ? "rgba(20,28,40,0.35)" : "rgba(130,150,175,0.22)"; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 6 + r() * 8); g.stroke(); }
  // listras escuras com reflexo azul-petróleo
  for (let k = 0; k < 16; k++) {
    const x0 = k * 64 + r() * 20;
    g.strokeStyle = "rgba(14,20,32,0.8)"; g.lineWidth = 14 + r() * 12; g.beginPath(); g.moveTo(x0, 0);
    for (let y = 0; y <= 512; y += 32) g.lineTo(x0 + Math.sin(y * 0.02 + k) * 14, y);
    g.stroke();
    g.strokeStyle = "rgba(70,190,220,0.35)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0 + 9, 0);
    for (let y = 0; y <= 512; y += 32) g.lineTo(x0 + 9 + Math.sin(y * 0.02 + k) * 14, y);
    g.stroke();
  }
}, [1, 1]);

const eyeTex = () => make("grincat-eye", 256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, "#fff8c2"); gr.addColorStop(0.45, "#f0d060"); gr.addColorStop(0.85, "#a88a2a"); gr.addColorStop(1, "#2c2410");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 80; i++) { const a = (i / 80) * Math.PI * 2; g.strokeStyle = "rgba(120,90,20,0.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); g.stroke(); }
  g.fillStyle = "#0a0806"; g.beginPath(); g.ellipse(128, 128, 14, 104, 0, 0, Math.PI * 2); g.fill(); // pupila em fenda
  g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.ellipse(96, 84, 16, 10, -0.5, 0, Math.PI * 2); g.fill();
}, [1, 1]);

type CatProps = { pos?: [number, number, number]; yaw?: number; scale?: number; t?: number; grin?: number; lick?: number; squint?: number; headOnly?: boolean; glow?: number };

export const GrinCat: React.FC<CatProps> = ({ pos = [0, 0, 0], yaw = 0, scale = 1, t = 0, grin = 0.3, lick = 0, squint = 0, headOnly = false, glow = 1 }) => {
  const M = useMemo(() => {
    const fur = new THREE.MeshStandardMaterial({ map: furTex(), roughness: 0.92, color: "#ffffff" });
    const furLight = new THREE.MeshStandardMaterial({ color: "#7c8ea4", roughness: 0.95 });
    const inner = new THREE.MeshStandardMaterial({ color: "#6b4a5a", roughness: 0.9 });
    const nose = new THREE.MeshStandardMaterial({ color: "#5a3036", roughness: 0.5 });
    const mouth = new THREE.MeshBasicMaterial({ color: "#12060a", side: THREE.DoubleSide });
    const teeth = new THREE.MeshStandardMaterial({ color: "#efe8d6", roughness: 0.35 });
    const tongue = new THREE.MeshStandardMaterial({ color: "#d4606e", roughness: 0.4 });
    const whisker = new THREE.MeshBasicMaterial({ color: "#d8dde6" });
    return { fur, furLight, inner, nose, mouth, teeth, tongue, whisker };
  }, []);
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ map: eyeTex(), emissive: "#ffe27a", emissiveMap: eyeTex(), emissiveIntensity: 1.2 * glow, roughness: 0.15 }), [glow]);
  // boca em crescente (abre com "grin"), com dentes pontudos ao longo
  const mouthGeo = useMemo(() => {
    const w = 0.12 + grin * 0.04, h = 0.006 + grin * 0.045, up = 0.02 + grin * 0.025;
    const sh = new THREE.Shape();
    sh.moveTo(-w, up); sh.quadraticCurveTo(0, -h * 1.4 - 0.01, w, up); sh.quadraticCurveTo(0, -0.01 + h * 0.1, -w, up);
    return new THREE.ShapeGeometry(sh, 24);
  }, [grin]);
  const teethPts = useMemo(() => {
    const w = 0.12 + grin * 0.04, up = 0.02 + grin * 0.025, out: { x: number; y: number; s: number; top: boolean }[] = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const u = -1 + (2 * (i + 0.5)) / n, x = u * w * 0.9;
      const yTop = up + (-0.01 - up) * (1 - u * u) * 0.95 + 0.004; // curva de cima
      const yBot = up + (-(0.006 + grin * 0.045) * 1.4 - 0.01 - up) * (1 - u * u) * 0.72;
      const big = i === 2 || i === n - 3;
      out.push({ x, y: yTop, s: big ? 1.6 : 1, top: true });
      if (grin > 0.45) out.push({ x, y: yBot + 0.004, s: big ? 1.3 : 0.9, top: false });
    }
    return out;
  }, [grin]);
  const tailGeo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.05, -0.22], [0.12, 0.03, -0.25], [0.24, 0.04, -0.1], [0.27, 0.05, 0.08], [0.2, 0.08, 0.17]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 40, 0.028, 10, false), []);
  const breathe = 1 + Math.sin(t * 1.8) * 0.012;
  const tailA = Math.sin(t * 1.4) * 0.25;
  const eyeOpen = 1 - squint * 0.55;

  const Head = (
    <group>
      {/* crânio + bochechas fofas */}
      <mesh material={M.fur} scale={[0.17, 0.14, 0.15]} castShadow><sphereGeometry args={[1, 48, 32]} /></mesh>
      {[-1, 1].map((sg) => (
        <group key={sg}>
          <mesh material={M.fur} position={[sg * 0.12, -0.045, 0.04]} scale={[0.1, 0.075, 0.09]} rotation={[0, 0, sg * 0.4]}><sphereGeometry args={[1, 24, 16]} /></mesh>
          {/* tufos laterais */}
          {[0, 1].map((j) => <mesh key={j} material={M.fur} position={[sg * (0.19 + j * 0.015), -0.07 - j * 0.03, 0.0]} rotation={[0, 0, sg * (1.5 + j * 0.25)]} scale={[0.03, 0.05, 0.03]}><coneGeometry args={[1, 1, 8]} /></mesh>)}
          {/* orelhas */}
          <group position={[sg * 0.105, 0.11, -0.02]} rotation={[-0.15, 0, sg * -0.35]}>
            <mesh material={M.fur} scale={[0.065, 0.11, 0.035]} position={[0, 0.05, 0]}><coneGeometry args={[1, 1, 4]} /></mesh>
            <mesh material={M.inner} scale={[0.04, 0.075, 0.02]} position={[0, 0.04, 0.02]}><coneGeometry args={[1, 1, 4]} /></mesh>
          </group>
          {/* olhos grandes amarelos */}
          <group position={[sg * 0.062, 0.022, 0.128]} rotation={[0, sg * 0.2, sg * -0.16]}>
            <mesh material={eyeMat} rotation={[0, -Math.PI / 2, 0]} scale={[0.022, 0.036 * eyeOpen, 0.048]}><sphereGeometry args={[1, 32, 20]} /></mesh>
            {/* pálpebra escura de cima (expressão) */}
            <mesh material={M.mouth} position={[0, 0.034 * eyeOpen + 0.004, 0.004]} rotation={[0, 0, sg * (0.22 + squint * 0.25)]} scale={[0.05, 0.006 + squint * 0.014, 0.016]}><sphereGeometry args={[1, 16, 8]} /></mesh>
          </group>
        </group>
      ))}
      {/* focinho */}
      <mesh material={M.furLight} position={[0, -0.045, 0.125]} scale={[0.07, 0.045, 0.045]}><sphereGeometry args={[1, 24, 16]} /></mesh>
      <mesh material={M.nose} position={[0, -0.022, 0.168]} rotation={[0.3, 0, Math.PI]} scale={[0.02, 0.014, 0.012]}><coneGeometry args={[1, 1, 3]} /></mesh>
      {/* sorriso */}
      <group position={[0, -0.06, 0.168]} rotation={[-0.2, 0, 0]}>
        <mesh material={M.mouth} geometry={mouthGeo} position={[0, 0, 0.004]} />
        {teethPts.map((p, i) => (
          <mesh key={i} material={M.teeth} position={[p.x, p.y, 0.008]} rotation={[0, 0, p.top ? Math.PI : 0]} scale={[0.006 * p.s, 0.013 * p.s, 0.005]}><coneGeometry args={[1, 1, 6]} /></mesh>
        ))}
        {lick > 0 ? (
          <mesh material={M.tongue} position={[-0.03 + lick * 0.06, -0.012 - Math.sin(lick * Math.PI) * 0.012, 0.012]} rotation={[0.3, 0, -0.4 + lick * 0.8]} scale={[0.026, 0.012 + 0.01 * Math.sin(lick * Math.PI), 0.012]}><sphereGeometry args={[1, 20, 14]} /></mesh>
        ) : null}
      </group>
      {/* bigodes */}
      {[-1, 1].map((sg) => [0, 1, 2, 3].map((j) => (
        <mesh key={`${sg}${j}`} material={M.whisker} position={[sg * 0.16, -0.05 + j * 0.012, 0.13]} rotation={[0, sg * -0.25, Math.PI / 2 + sg * (0.12 - j * 0.09)]}>
          <cylinderGeometry args={[0.0012, 0.0006, 0.26, 4]} />
        </mesh>
      )))}
    </group>
  );
  if (headOnly) return <group position={pos} rotation={[0, yaw, 0]} scale={scale}>{Head}</group>;
  return (
    <group position={pos} rotation={[0, yaw, 0]} scale={scale}>
      {/* corpo sentado */}
      <mesh material={M.fur} position={[0, 0.2, -0.05]} scale={[0.17 * breathe, 0.2 * breathe, 0.2]} castShadow><sphereGeometry args={[1, 32, 24]} /></mesh>
      <mesh material={M.furLight} position={[0, 0.27, 0.08]} scale={[0.11, 0.13, 0.08]}><sphereGeometry args={[1, 24, 16]} /></mesh>
      {[-1, 1].map((sg) => (
        <group key={sg}>
          <mesh material={M.fur} position={[sg * 0.13, 0.1, -0.05]} scale={[0.09, 0.11, 0.16]}><sphereGeometry args={[1, 20, 14]} /></mesh>
          <mesh material={M.fur} position={[sg * 0.065, 0.11, 0.1]} rotation={[0.08, 0, 0]}><cylinderGeometry args={[0.032, 0.03, 0.22, 12]} /></mesh>
          <mesh material={M.furLight} position={[sg * 0.065, 0.01, 0.12]} scale={[0.04, 0.025, 0.055]}><sphereGeometry args={[1, 14, 10]} /></mesh>
          <mesh material={M.fur} position={[sg * 0.15, 0.02, 0.05]} scale={[0.045, 0.025, 0.07]}><sphereGeometry args={[1, 14, 10]} /></mesh>
        </group>
      ))}
      {/* rabo enrolado */}
      <mesh material={M.fur} geometry={tailGeo} rotation={[0, tailA, 0]} />
      <group position={[0, 0.48, 0.03]} rotation={[0.05, Math.sin(t * 0.7) * 0.08, Math.sin(t * 0.5) * 0.06]}>{Head}</group>
    </group>
  );
};
