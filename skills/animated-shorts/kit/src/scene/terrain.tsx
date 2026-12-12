// Terreno estilizado "low-poly pintado" (como na referência): rocha facetada com camadas, brita em 3D,
// postes com fios, mesas em degraus e o disco do sol. Tudo procedural e determinístico.
import React, { useMemo } from "react";
import * as THREE from "three";
import { LAYER_FX, V3 } from "../engine/Stage";
import { rng } from "../engine/tex";
import { Tri, useTriMat } from "./pbr"; // v8: rocha com textura real (CC0)

// ---------- ruído simples (value noise + fbm) ----------
const hash2 = (x: number, y: number, seed: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t: number) => t * t * (3 - 2 * t);
export const noise2 = (x: number, y: number, seed = 0) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  const u = smooth(xf), v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const fbm = (x: number, y: number, seed = 0, oct = 4) => {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f, seed + i * 17); f *= 2.03; a *= 0.5; }
  return s;
};

export const CANYON = ["#b8452e", "#d0643a", "#9a3a32", "#e0864a", "#c25a3a", "#a8483e", "#d9743f", "#8e3530"];

// Cor de camada de rocha pela altura (faixas irregulares) + variação por ruído
const strataColor = (y: number, x: number, palette: string[], seed: number, out: THREE.Color) => {
  const band = Math.floor((y + fbm(x * 0.03, y * 0.02, seed) * 6) / 2.6);
  const idx = ((band % palette.length) + palette.length) % palette.length;
  out.set(palette[idx]);
  const k = 0.88 + fbm(x * 0.2, y * 0.25, seed + 5) * 0.28;
  out.multiplyScalar(k);
  return out;
};

// Paredão facetado ao longo do eixo z. side=+1 fica em +x olhando para -x.
export const FacetWall: React.FC<{ side: 1 | -1; base: number; height?: number; len?: number; seed?: number; yBottom?: number; palette?: string[]; depth?: number }> = ({ side, base, height = 42, len = 320, seed = 1, yBottom = -2, palette = CANYON, depth = 7 }) => {
  const geo = useMemo(() => {
    const segX = Math.round(len / 2.2), segY = 34;
    const g = new THREE.PlaneGeometry(len, height - yBottom, segX, segY);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y0 = pos.getY(i) + (height - yBottom) / 2 + yBottom; // y real
      // ledges: degraus a cada ~7 m de altura + ruído de rocha
      const step = Math.floor(y0 / 7) * 0.9 + smooth((y0 / 7) % 1) * 0.9;
      let d = fbm(x * 0.045, y0 * 0.06, seed) * depth + step * 0.8 + noise2(x * 0.4, y0 * 0.4, seed + 9) * 0.5;
      // topo recortado
      let y = y0;
      if (y0 > height - 0.5) y = height - fbm(x * 0.02, 0, seed + 3) * 16;
      // base com "saia" de detritos se afastando do pé
      if (y0 < 3) d -= (3 - y0) * 0.9;
      pos.setXYZ(i, x, y, d);
    }
    g.computeVertexNormals();
    const ng = g.toNonIndexed();
    const p2 = ng.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(p2.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p2.count; i += 3) {
      // v8: cor por vértice (camadas suaves) + normais suaves: rocha real em vez de facetas low-poly
      for (let k = 0; k < 3; k++) { strataColor(p2.getY(i + k), p2.getX(i + k), palette, seed, c); colors[(i + k) * 3] = c.r; colors[(i + k) * 3 + 1] = c.g; colors[(i + k) * 3 + 2] = c.b; }
    }
    ng.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return ng;
  }, [len, height, seed, yBottom, depth, palette]);
  return (
    <mesh geometry={geo} position={[side * base, 0, 0]} rotation={[0, side === 1 ? -Math.PI / 2 : Math.PI / 2, 0]} castShadow receiveShadow>
      <Tri tex="rock_face" vertexColors side={THREE.DoubleSide} scale={0.3} gain={2.6} />
    </mesh>
  );
};

// Brita/pedras em 3D (InstancedMesh). Faixa densa no leito do trilho + pedras soltas em volta.
export const Pebbles: React.FC<{ x?: number; y?: number; width?: number; len?: number; count?: number; loose?: number; looseWidth?: number; seed?: number; palette?: string[] }> = ({ x = 0, y = 0, width = 3.4, len = 120, count = 5000, loose = 900, looseWidth = 14, seed = 3, palette = ["#8f7f78", "#a5938a", "#6e6260", "#b46a4e", "#c7a58c", "#7b5b52", "#9c4b3a"] }) => {
  const rockMat = useTriMat("rock_face", { scale: 2.2, gain: 2.2, bump: 1.5 });
  const mesh = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1, 1); // v8: pedra arredondada com textura real (antes cristal facetado claro)
    const total = count + loose;
    const m = new THREE.InstancedMesh(geo, rockMat, total);
    const r = rng(seed);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < total; i++) {
      const dense = i < count;
      const px = dense ? (r() - 0.5) * width : (r() < 0.5 ? -1 : 1) * (width / 2 + r() * looseWidth / 2);
      const s = dense ? 0.045 + r() * 0.07 : 0.05 + Math.pow(r(), 3) * 0.3; // pedras soltas pequenas: a câmera rente ao chão não pode ser tapada
      o.position.set(x + px, y + s * 0.35 + (dense ? 0.05 : 0), (r() - 0.5) * len);
      o.rotation.set(r() * 3, r() * 3, r() * 3);
      o.scale.set(s * (0.8 + r() * 0.5), s * (0.5 + r() * 0.3), s * (0.8 + r() * 0.5));
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      c.set(palette[Math.floor(r() * palette.length)]).multiplyScalar(0.55 + r() * 0.25);
      m.setColorAt(i, c);
    }
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }, [x, y, width, len, count, loose, looseWidth, seed, palette, rockMat]);
  return <primitive object={mesh} />;
};

// Linha de postes de telégrafo com fios caídos entre eles (eixo z)
export const PoleLine: React.FC<{ x: number; from?: number; to?: number; every?: number; height?: number }> = ({ x, from = -150, to = 150, every = 22, height = 6.5 }) => {
  const { poles, wires } = useMemo(() => {
    const poles: number[] = [];
    for (let z = from; z <= to; z += every) poles.push(z);
    const wireGeos: THREE.TubeGeometry[] = [];
    for (let i = 0; i + 1 < poles.length; i++) for (const dx of [-0.6, 0, 0.6]) {
      const a = new THREE.Vector3(x + dx, height - 0.1, poles[i]), b = new THREE.Vector3(x + dx, height - 0.1, poles[i + 1]);
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 0.9;
      wireGeos.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.018, 4, false));
    }
    return { poles, wires: wireGeos };
  }, [x, from, to, every, height]);
  return (
    <group>
      {poles.map((z) => (
        <group key={z} position={[x, 0, z]}>
          <mesh position={[0, height / 2, 0]} castShadow><cylinderGeometry args={[0.09, 0.13, height, 7]} /><meshStandardMaterial color="#4a3326" roughness={1} flatShading /></mesh>
          <mesh position={[0, height - 0.1, 0]} castShadow><boxGeometry args={[1.6, 0.1, 0.1]} /><meshStandardMaterial color="#4a3326" roughness={1} /></mesh>
          {[-0.6, 0, 0.6].map((dx) => <mesh key={dx} position={[dx, height + 0.02, 0]}><cylinderGeometry args={[0.04, 0.04, 0.12, 6]} /><meshStandardMaterial color="#5fd0d8" roughness={0.3} /></mesh>)}
        </group>
      ))}
      {wires.map((g, i) => <mesh key={i} geometry={g}><meshStandardMaterial color="#1e1a1a" roughness={0.8} /></mesh>)}
    </group>
  );
};

// Mesa em degraus facetada com camadas de rocha
export const FacetMesa: React.FC<{ pos: V3; r: number; h: number; seed?: number }> = ({ pos, r, h, seed = 1 }) => {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const tiers = [[1.25, 0.35], [1.0, 0.75], [0.82, 1.0]];
    let y0 = 0;
    tiers.forEach(([kr, kh], i) => {
      const th = h * (kh - (i ? tiers[i - 1][1] : 0));
      const g = new THREE.CylinderGeometry(r * kr * 0.94, r * kr, th, 9, 3).toNonIndexed();
      g.translate(0, y0 + th / 2, 0); y0 += th;
      parts.push(g);
    });
    // junta
    const count = parts.reduce((n, g) => n + g.getAttribute("position").count, 0);
    const posArr = new Float32Array(count * 3);
    let o = 0;
    for (const g of parts) { const a = g.getAttribute("position").array as Float32Array; posArr.set(a, o); o += a.length; }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    const p = merged.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const ang = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + (noise2(ang * 3, p.getY(i) * 0.2, seed) - 0.5) * 0.18; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    const colors = new Float32Array(p.count * 3); const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      strataColor((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, p.getX(i), ["#c9673a", "#e08a50", "#a84a3a", "#d6764a", "#b85a40"], seed, c);
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
    }
    merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    merged.computeVertexNormals();
    return merged;
  }, [r, h, seed]);
  return <mesh geometry={geo} position={pos} castShadow receiveShadow><Tri tex="rock_face" vertexColors scale={0.15} gain={2.6} /></mesh>;
};

// Disco do sol com halo (fica no céu, na direção da luz)
export const SunDisc: React.FC<{ dir: V3; color?: string; size?: number }> = ({ dir, color = "#fff4d6", size = 16 }) => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.16, "rgba(255,255,245,1)"); grd.addColorStop(0.22, "rgba(255,240,200,0.55)"); grd.addColorStop(0.5, "rgba(255,220,170,0.16)"); grd.addColorStop(1, "rgba(255,220,170,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const v = new THREE.Vector3(...dir).normalize().multiplyScalar(260);
  return (
    <sprite layers={LAYER_FX} position={[v.x, Math.max(v.y, 8), v.z]} scale={[size * 3, size * 3, 1]}>
      <spriteMaterial map={tex} color={new THREE.Color(color).multiplyScalar(2.6)} transparent depthWrite={false} fog={false} toneMapped={false} />
    </sprite>
  );
};
