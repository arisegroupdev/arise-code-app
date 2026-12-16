// v72f: aba 2D — fundo DESENHADO do lugar (uma imagem chapada no mesmo traço dos bonecos) e efeitos desenhados
// (chuva, água subindo, respingo, brilho). Pesquisa: canais de animação 2D usam cenário desenhado em camadas
// + boneco por cima, tudo no mesmo estilo — não boneco chapado dentro de mundo 3D realista.
import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { AbsoluteFill, Img, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LAYER_FX } from "../engine/Stage";
import type { CamKeys } from "../engine/Stage";
import type { SceneFx } from "./types";

const cache = new Map<string, Promise<THREE.Texture | null>>();
const ready = new Map<string, THREE.Texture | null>();

// O motor passa tudo pela curva ACES (deixa a foto "de cinema"); no desenho isso desbota as cores.
// Aqui o fundo sai com a curva ACES desfeita, para chegar na tela com as cores da imagem original.
const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAG = `uniform sampler2D map; varying vec2 vUv;
vec3 invAces(vec3 y){ y = clamp(y, 0.0, 0.985); vec3 a = 2.51 - 2.43 * y; vec3 b = 0.03 - 0.59 * y; return (-b + sqrt(b * b + 4.0 * a * 0.14 * y)) / (2.0 * a); }
void main(){ gl_FragColor = vec4(invAces(texture2D(map, vUv).rgb), 1.0); }`;

/** Imagem do lugar presa na frente da câmera, atrás de tudo. zoom > 1 = recorte mais fechado; shift -1..1 = para o lado. */
export const Backdrop: React.FC<{ url: string; zoom?: number; shift?: number; sobe?: number; cam?: CamKeys; chao?: number }> = ({ url, zoom = 1, shift = 0, sobe = 0, cam: keys, chao = 0 }) => {
  const { camera, advance } = useThree();
  const mesh = React.useRef<THREE.Mesh>(null);
  const [tex, setTex] = React.useState<THREE.Texture | null | undefined>(() => (ready.has(url) ? ready.get(url) : undefined));
  const [handle] = React.useState(() => (ready.has(url) ? null : delayRender(`fundo ${url}`, { timeoutInMilliseconds: 60000 })));
  React.useEffect(() => {
    if (tex !== undefined) return;
    let p = cache.get(url);
    if (!p) { p = new THREE.TextureLoader().loadAsync(staticFile(url)).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }).catch((e) => { console.error("fundo", url, e); return null; }); cache.set(url, p); }
    p.then((t) => { ready.set(url, t); setTex(t); });
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (tex === undefined || handle === null) return;
    requestAnimationFrame(() => { advance(performance.now()); requestAnimationFrame(() => { advance(performance.now()); continueRender(handle); }); });
  }, [tex]); // eslint-disable-line react-hooks/exhaustive-deps
  const D = 16;
  useFrame(() => {
    const m = mesh.current; const cam = camera as THREE.PerspectiveCamera;
    if (!m || !tex) return;
    const h = 2 * D * Math.tan((cam.fov * Math.PI) / 360), fw = h * cam.aspect;
    const ia = (tex.image as { width: number; height: number } | undefined) ? (tex.image as { width: number }).width / (tex.image as { height: number }).height : 2 / 3;
    let ph = h * zoom, pw = ph * ia;
    if (pw < fw) { pw = fw * zoom; ph = pw / ia; }
    const maxShift = Math.max(0, (pw - fw) / 2);
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    m.position.copy(cam.position).addScaledVector(fwd, D).addScaledVector(right, shift * maxShift);
    m.quaternion.copy(cam.quaternion);
    m.scale.set(pw, ph, 1);
  }, 0);
  if (!tex) return null;
  if (keys) return <Diorama tex={tex} keys={keys} zoom={zoom} shift={shift} sobe={sobe} chao={chao} aspect={(camera as THREE.PerspectiveCamera).aspect || 9 / 16} />;
  return (
    <mesh ref={mesh} layers={LAYER_FX} renderOrder={-10}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial uniforms={{ map: { value: tex } }} vertexShader={VERT} fragmentShader={FRAG} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};

// v72y: FUNDO COM PROFUNDIDADE (projeção 2,5D). O desenho é "projetado" a partir da câmera do 1º quadro da tomada
// sobre um CHÃO (na altura dos pés) e uma PAREDE atrás dos bonecos. No 1º quadro a imagem fica igual à original;
// quando a câmera anda, o chão perto corre mais que a parede longe (paralaxe) e os pés ficam presos no chão desenhado.
const PVERT = "uniform mat4 proj; varying vec4 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = proj * w; gl_Position = projectionMatrix * viewMatrix * w; }";
const PFRAG = `uniform sampler2D map; uniform vec3 fit; uniform float up; varying vec4 vP;
vec3 invAces(vec3 y){ y = clamp(y, 0.0, 0.985); vec3 a = 2.51 - 2.43 * y; vec3 b = 0.03 - 0.59 * y; return (-b + sqrt(b * b + 4.0 * a * 0.14 * y)) / (2.0 * a); }
void main(){ vec2 ndc = vP.xy / max(vP.w, 0.0001); vec2 uv = 0.5 + 0.5 * ndc * fit.xy + vec2(fit.z, up); uv = clamp(1.0 - abs(mod(uv, 2.0) - 1.0), 0.002, 0.998);
  gl_FragColor = vec4(invAces(texture2D(map, uv).rgb), 1.0); }`;
const MARGEM = 1.14; // o projetor enxerga 14% a mais que a câmera: a câmera anda sem mostrar a borda da imagem
const Diorama: React.FC<{ tex: THREE.Texture; keys: CamKeys; zoom: number; shift: number; sobe: number; chao: number; aspect: number }> = ({ tex, keys, zoom, shift, sobe, chao, aspect }) => {
  const u = React.useMemo(() => {
    const fov = keys.fov ?? 55;
    const img = tex.image as { width?: number; height?: number } | undefined;
    const ia = img?.width && img?.height ? img.width / img.height : 2 / 3;
    const M = ia > 1.2 ? 1.3 : MARGEM; // v73p: fundo horizontal = a câmera tem mais liberdade para andar
    const fovP = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * M) * 180) / Math.PI;
    const pc = new THREE.PerspectiveCamera(fovP, aspect, 0.1, 400);
    pc.position.set(...keys.from); pc.lookAt(new THREE.Vector3(...keys.lookFrom)); if (keys.roll) pc.rotateZ(keys.roll);
    pc.updateMatrixWorld(); pc.updateProjectionMatrix();
    const proj = new THREE.Matrix4().multiplyMatrices(pc.projectionMatrix, pc.matrixWorldInverse);
    // imagem cobrindo o quadro do projetor (h = 1, largura = aspect); zoom > 1 = recorte mais fechado
    const z = Math.max(1, (ia > 1.2 ? zoom * 0.8 : zoom) / M);
    let ph = z, pw = ph * ia; if (pw < aspect * z) { pw = aspect * z; ph = pw / ia; }
    const sx = aspect / pw, sy = 1 / ph;
    return { proj: { value: proj }, map: { value: tex }, fit: { value: new THREE.Vector3(sx, sy, shift * (1 - sx) / 2) }, up: { value: sobe * (1 - sy) / 2 } };
  }, [tex, keys, zoom, shift, sobe, aspect]);
  // chão e parede: a parede fica 5 m atrás do ponto que a câmera olha (atrás dos bonecos)
  const g = React.useMemo(() => {
    const P = new THREE.Vector3(...keys.from), L = new THREE.Vector3(...keys.lookFrom);
    const fwd = new THREE.Vector3(L.x - P.x, 0, L.z - P.z); const dA = Math.max(1, fwd.length()); fwd.normalize();
    const dW = Math.max(6, dA + 5), yaw = Math.atan2(fwd.x, fwd.z);
    const parede = P.clone().addScaledVector(fwd, dW); parede.y = chao + 150;
    const chaoC = P.clone().addScaledVector(fwd, (dW + 0.3) / 2); chaoC.y = Math.min(chao, P.y - 0.05);
    return { yaw, dW, parede, chaoC };
  }, [keys, chao]);
  const mat = <shaderMaterial uniforms={u} vertexShader={PVERT} fragmentShader={PFRAG} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />;
  return (
    <group>
      <mesh layers={LAYER_FX} renderOrder={-10} position={g.parede} rotation={[0, g.yaw + Math.PI, 0]}><planeGeometry args={[400, 300]} />{mat}</mesh>
      <mesh layers={LAYER_FX} renderOrder={-10} position={g.chaoC} rotation={[-Math.PI / 2, 0, g.yaw]}><planeGeometry args={[400, g.dW - 0.3]} />{mat}</mesh>
    </group>
  );
};

// v72i: LAMA de verdade na altura do joelho — plano marrom em volta dos bonecos; esconde as pernas embaixo dele
let LAMA_TEX: THREE.CanvasTexture | null = null;
const lamaTex = () => {
  if (LAMA_TEX) return LAMA_TEX;
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!;
  g.fillStyle = "#8a5426"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(rnd(i) * 256, rnd(i + 9) * 256, 8 + rnd(i + 3) * 18, 4 + rnd(i + 5) * 8, rnd(i + 7) * 3, 0, Math.PI * 2); g.fillStyle = i % 2 ? "#64391a" : "#a86c35"; g.fill(); }
  LAMA_TEX = new THREE.CanvasTexture(c); LAMA_TEX.wrapS = LAMA_TEX.wrapT = THREE.RepeatWrapping; LAMA_TEX.repeat.set(5, 5); LAMA_TEX.colorSpace = THREE.SRGBColorSpace; return LAMA_TEX;
};
export const Lama3D: React.FC<{ at?: number; strength?: number; center: [number, number, number] }> = ({ at = 0, strength = 1, center }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const k = Math.min(1, Math.max(0, (frame / fps - at) / 1.0));
  const nivel = Math.min(0.4, 0.1 + 0.06 * strength) // boneco 2D: perna curta, joelho ~0,17 m * (k * k * (3 - 2 * k));
  const ref = React.useRef<THREE.Mesh>(null);
  // câmera baixa: a lama fica sempre um pouco abaixo da câmera (senão a câmera veria a lama por baixo e ela sumia)
  useFrame(({ camera }) => { if (ref.current) ref.current.position.y = center[1] + Math.max(0.02, Math.min(nivel, camera.position.y - center[1] - 0.25)); }, -0.5);
  if (nivel <= 0.01) return null;
  return (
    <mesh ref={ref} layers={LAYER_FX} position={[center[0], center[1] + nivel, center[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[9, 48]} />
      <meshBasicMaterial map={lamaTex()} toneMapped={false} fog={false} />
    </mesh>
  );
};

export const FX_2D = ["chuva", "agua", "respingo", "brilho", "lama", "vento", "brotos", "adesivo"];
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Efeitos desenhados por cima da imagem (traço grosso, como os bonecos). at = segundos desde o início da tomada. */
export const Efeitos2D: React.FC<{ fx: SceneFx[] }> = ({ fx }) => {
  const frame = useCurrentFrame(); const { fps, width: W, height: H } = useVideoConfig();
  const t = frame / fps;
  const list = fx.filter((f) => FX_2D.includes(f.type));
  if (!list.length) return null;
  // v72h: ADESIVO na cena = desenho novo (public/adesivos/<id>.png) no chão: place left/center/right, strength = tamanho
  const adesivos = list.filter((f) => f.type === "adesivo" && f.id && /^[a-z0-9_-]{1,40}$/.test(f.id) && t >= (f.at ?? 0));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {adesivos.map((f, k) => {
        const w = W * 0.45 * (f.strength ?? 1), cx = W * (f.place === "left" ? 0.2 : f.place === "right" ? 0.8 : 0.5), dt = t - (f.at ?? 0), pop = Math.min(1, dt / 0.25);
        // v74: o mundo reage — "move": cai (despenca e assenta), voa (atravessa girando), pula, treme
        let dx = 0, dy = 0, gira = 0;
        if (f.move === "cai") { const q = Math.min(1, dt / 0.4); dy = -(1 - q * q) * H * 0.75; gira = dt < 0.4 ? (1 - q) * -35 : Math.sin((dt - 0.4) * 26) * 7 * Math.max(0, 1 - (dt - 0.4) / 0.45); }
        else if (f.move === "voa") { const q = dt / 1.3, lado = f.place === "left" ? -1 : 1 /* sai pelo lado em que está, sem cruzar o rosto */; dx = lado * q * q * W * 0.9; dy = -H * 0.68 * Math.sin(Math.min(1, q * 1.7) * Math.PI / 2); /* sobe primeiro, passa por cima da cabeça */ gira = lado * dt * 260; }
        else if (f.move === "pula") { dy = -Math.abs(Math.sin(dt * 6)) * H * 0.07 * Math.max(0.25, 1 - dt / 3); gira = Math.sin(dt * 6) * 8; }
        else if (f.move === "treme") { dx = Math.sin(dt * 55) * 14; gira = Math.sin(dt * 47) * 5; }
        return <Img key={"a" + k} src={staticFile(`adesivos/${f.id}.png`)} style={{ position: "absolute", width: w, left: cx - w / 2, bottom: H * 0.14, transform: `translate(${dx}px, ${dy}px) rotate(${gira}deg) scale(${f.move ? 1 : 0.6 + 0.4 * pop})`, transformOrigin: "50% 100%" }} />;
      })}
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {list.map((f, k) => {
          const at = f.at ?? 0, s = f.strength ?? 1, dt = t - at;
          if (dt < 0) return null;
          switch (f.type) {
            case "chuva": { // v72g: chuva forte e visível (traço escuro + claro e céu mais escuro)
              const gotas = Array.from({ length: Math.round(150 * s) }, (_, i) => {
                const x = (rnd(i) * W * 1.2 + dt * 300) % (W * 1.2) - W * 0.1, y = ((rnd(i + 99) * H + dt * (1700 + rnd(i + 7) * 500)) % (H + 160)) - 80;
                return [x, y] as const;
              });
              return (
                <g key={k}>
                  <rect x={0} y={0} width={W} height={H} fill="#1c3550" opacity={Math.min(0.28, 0.16 * s)} />
                  <g stroke="#123a63" strokeWidth={9} strokeLinecap="round" opacity={0.75}>{gotas.map(([x, y], i) => <line key={i} x1={x} y1={y} x2={x - 22} y2={y + 85} />)}</g>
                  <g stroke="#d6efff" strokeWidth={4.5} strokeLinecap="round">{gotas.map(([x, y], i) => <line key={i} x1={x} y1={y} x2={x - 22} y2={y + 85} />)}</g>
                </g>);
            }
            case "agua": {
              const lvl = Math.min(1, dt / 1.2) * Math.min(0.55, 0.22 * s) * H; const top = H - lvl;
              const pts = Array.from({ length: 25 }, (_, i) => { const x = (i / 24) * W; return `${x},${top + Math.sin(i * 0.9 + t * 4) * 14}`; });
              return (
                <g key={k}>
                  <polygon points={`0,${H} ${pts.join(" ")} ${W},${H}`} fill="#3d9be9" opacity={0.72} />
                  <polyline points={pts.join(" ")} fill="none" stroke="#14406e" strokeWidth={9} strokeLinejoin="round" />
                  <polyline points={pts.map((p) => { const [x, y] = p.split(",").map(Number); return `${x},${y + 16}`; }).join(" ")} fill="none" stroke="#bfe6ff" strokeWidth={5} opacity={0.8} />
                  {Array.from({ length: 10 }, (_, i) => <circle key={i} cx={rnd(i + 3) * W} cy={H - ((dt * 160 + rnd(i) * lvl) % Math.max(1, lvl))} r={8 + rnd(i + 5) * 10} fill="none" stroke="#e6f6ff" strokeWidth={4} />)}
                </g>);
            }
            case "respingo": {
              if (dt > 1.2) return null;
              const cx = W / 2, cy = H * 0.72;
              return (
                <g key={k} stroke="#14406e" strokeWidth={5} fill="#6fc3ff">
                  {Array.from({ length: 14 }, (_, i) => { const a = Math.PI * (1.05 + rnd(i) * 0.9), v = (420 + rnd(i + 4) * 360) * s; const x = cx + Math.cos(a) * v * dt, y = cy + Math.sin(a) * v * dt + 900 * dt * dt; return <ellipse key={i} cx={x} cy={y} rx={12} ry={18} opacity={1 - dt / 1.2} />; })}
                </g>);
            }
            case "brilho": return (
              <g key={k} fill="#fff6b0" stroke="#151515" strokeWidth={5} strokeLinejoin="round">
                {Array.from({ length: 7 }, (_, i) => {
                  const ph = (dt * 1.6 + rnd(i)) % 1, r = 20 + 26 * Math.sin(ph * Math.PI) * s; const x = W * (0.2 + rnd(i + 11) * 0.6), y = H * (0.25 + rnd(i + 21) * 0.4);
                  const p = [0, 1, 2, 3, 4, 5, 6, 7].map((j) => { const a = (j * Math.PI) / 4, rr = j % 2 ? r * 0.35 : r; return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`; }).join(" ");
                  return <polygon key={i} points={p} opacity={Math.sin(ph * Math.PI)} />;
                })}
              </g>);
            case "lama": return null; // v72i: a lama é 3D (Lama3D: plano na altura do joelho em volta dos bonecos), para ficar sempre nas pernas
            case "vento": { // v72g: riscos de vento e folhas voando de lado
              return (
                <g key={k}>
                  {Array.from({ length: Math.round(9 * s) }, (_, i) => {
                    const y = H * (0.15 + rnd(i + 61) * 0.7), x = ((dt * (1300 + rnd(i) * 500) + rnd(i + 3) * W * 2) % (W * 2)) - W * 0.6, L = 220 + rnd(i + 9) * 200;
                    const d = `M ${x} ${y} q ${L * 0.5} ${-30} ${L} 0 q ${L * 0.25} 18 ${L * 0.35} -12`;
                    return <g key={i}><path d={d} fill="none" stroke="#3a4a5a" strokeWidth={10} strokeLinecap="round" opacity={0.55} /><path d={d} fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" /></g>;
                  })}
                  {Array.from({ length: Math.round(8 * s) }, (_, i) => {
                    const x = ((dt * (900 + rnd(i + 70) * 400) + rnd(i + 71) * W * 2) % (W * 1.6)) - W * 0.3, y = H * (0.2 + rnd(i + 72) * 0.6) + Math.sin(dt * 5 + i) * 40;
                    return <ellipse key={"f" + i} cx={x} cy={y} rx={22} ry={11} fill={i % 2 ? "#5fb83a" : "#c9a23a"} stroke="#1d2a12" strokeWidth={4} transform={`rotate(${(dt * 400 + i * 50) % 360} ${x} ${y})`} />;
                  })}
                </g>);
            }
            case "brotos": { // v72g: brotos nascendo em fila no chão, na frente do boneco
              const n = 7, base = H * 0.93;
              return (
                <g key={k} stroke="#14280c" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
                  {Array.from({ length: n }, (_, i) => {
                    const g = Math.max(0, Math.min(1, (dt - i * 0.12) / 0.7)), x = W * (0.07 + (i / (n - 1)) * 0.86), h = 120 * g;
                    if (g <= 0) return null;
                    return (
                      <g key={i}>
                        <ellipse cx={x} cy={base + 8} rx={58} ry={20} fill="#6b3f1d" />
                        <path d={`M ${x} ${base} Q ${x - 8} ${base - h * 0.5} ${x} ${base - h}`} fill="none" stroke="#14280c" strokeWidth={14} />
                        <path d={`M ${x} ${base} Q ${x - 8} ${base - h * 0.5} ${x} ${base - h}`} fill="none" stroke="#5cc13a" strokeWidth={7} />
                        <ellipse cx={x - 30 * g} cy={base - h - 6} rx={32 * g} ry={15 * g} fill="#79d64a" transform={`rotate(-25 ${x - 30 * g} ${base - h - 6})`} />
                        <ellipse cx={x + 30 * g} cy={base - h - 6} rx={32 * g} ry={15 * g} fill="#79d64a" transform={`rotate(25 ${x + 30 * g} ${base - h - 6})`} />
                      </g>);
                  })}
                </g>);
            }
            default: return null;
          }
        })}
      </svg>
    </AbsoluteFill>
  );
};
