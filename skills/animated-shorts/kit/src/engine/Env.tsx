// v6.4: luz de ambiente realista (HDRI CC0 da Poly Haven) — reflexos e luz rebatida em todos os materiais.
import React, { useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { continueRender, delayRender, staticFile } from "remotion";

const cache = new Map<string, Promise<THREE.Texture>>();
const pmrems = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.Texture>>();

export const EnvLight: React.FC<{ url: string; intensity?: number }> = ({ url, intensity = 0.35 }) => {
  const { gl, scene } = useThree();
  const advance = useThree((st) => st.advance);
  const per = pmrems.get(gl) ?? new Map<string, THREE.Texture>(); pmrems.set(gl, per);
  const [handle] = useState(() => (per.has(url) ? null : delayRender(`hdri ${url}`, { timeoutInMilliseconds: 60000 })));
  const apply = (t: THREE.Texture) => { scene.environment = t; (scene as unknown as { environmentIntensity: number }).environmentIntensity = intensity; };
  if (per.has(url)) apply(per.get(url)!);
  React.useEffect(() => {
    if (per.has(url)) return;
    let p = cache.get(url);
    if (!p) { p = new RGBELoader().loadAsync(staticFile(url)); cache.set(url, p); }
    const release = () => { if (handle !== null) requestAnimationFrame(() => { advance(performance.now()); requestAnimationFrame(() => continueRender(handle)); }); };
    p.then((hdr) => {
      const pm = new THREE.PMREMGenerator(gl);
      const env = pm.fromEquirectangular(hdr).texture; pm.dispose();
      per.set(url, env); apply(env); release();
    }).catch((e) => { console.error("hdri", e); release(); });
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => { scene.environment = null; }, [scene]);
  return null;
};

// ---------- modelo 3D da biblioteca (public/models/<arquivo>.glb) ----------
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
const gltf = new GLTFLoader();
const models = new Map<string, Promise<THREE.Object3D | null>>();
const readyModels = new Map<string, THREE.Object3D | null>();
export const LibraryModel: React.FC<{ file: string; scale?: number; color?: string; fit?: number }> = ({ file, scale = 1, fit }) => {
  const advance = useThree((st) => st.advance);
  const gl = useThree((st) => st.gl);
  const [obj, setObj] = useState<THREE.Object3D | null | undefined>(() => (readyModels.has(file) ? readyModels.get(file) : undefined));
  const [handle] = useState(() => (readyModels.has(file) ? null : delayRender(`modelo ${file}`, { timeoutInMilliseconds: 60000 })));
  React.useEffect(() => {
    if (obj !== undefined) return;
    let p = models.get(file);
    if (!p) {
      p = gltf.loadAsync(staticFile(`models/${file}`)).then((g) => {
        const root = g.scene;
        // v72d: arquivos da Poly Haven que são FILEIRA de variações (erva, bananas, peras: 3+ peças lado a lado) → usa só a 1ª peça
        if (file.endsWith(".gltf") && root.children.length >= 3) {
          const bs = root.children.map((ch) => new THREE.Box3().setFromObject(ch));
          const peca = Math.max(...bs.map((b) => { const v = b.getSize(new THREE.Vector3()); return Math.max(v.x, v.z); }));
          const todo = new THREE.Box3(); bs.forEach((b) => todo.union(b)); const t = todo.getSize(new THREE.Vector3());
          if (peca > 0 && Math.max(t.x, t.z) > 2.5 * peca) root.children.slice(1).forEach((ch) => root.remove(ch));
        }
        // apoia no chão (y=0) e centraliza em x/z
        const box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
        root.position.set(-c.x, -box.min.y, -c.z);
        root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const wrap = new THREE.Group(); wrap.add(root); const sz = box.getSize(new THREE.Vector3()); wrap.userData.maxDim = Math.max(sz.x, sz.y, sz.z) || 1; return wrap as THREE.Object3D;
      }).catch((e) => { console.error(`modelo ${file} não encontrado em public/models`, e); return null; });
      models.set(file, p);
    }
    p.then((o) => {
      // v72d: envia as texturas para a placa de vídeo ANTES de liberar o quadro (folhas recortadas — alphaMode MASK — saíam 100% transparentes na foto: erva, vaso de planta)
      try { o?.traverse((m) => { const mats = ([] as THREE.Material[]).concat(((m as THREE.Mesh).material as THREE.Material | THREE.Material[]) || []); for (const mt of mats) for (const v of Object.values(mt)) if (v && (v as THREE.Texture).isTexture) gl.initTexture(v as THREE.Texture); }); } catch {}
      readyModels.set(file, o); setObj(o); if (handle !== null && !o) continueRender(handle); });
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps
  // v72d: libera o quadro só DEPOIS que o objeto já está na cena (antes a foto saía sem o último objeto a carregar: cesta, câmera)
  React.useEffect(() => {
    if (!obj || handle === null) return;
    requestAnimationFrame(() => { advance(performance.now()); requestAnimationFrame(() => { advance(performance.now()); continueRender(handle); }); });
  }, [obj]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!obj) return null;
  // v8.2: "fit" = maior medida do objeto em metros (arquivos em centímetros vinham 100× maiores)
  const k = fit ? fit / ((obj.userData.maxDim as number) || 1) : 1;
  return <primitive object={obj.clone()} scale={scale * k} />;
};
