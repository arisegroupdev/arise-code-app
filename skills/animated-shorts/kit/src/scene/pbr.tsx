// v8: superfícies REALISTAS (texturas CC0 da Poly Haven em public/tex) e objetos 3D reais (public/models/ph).
// Referência Ricks Clips: cenário realista (rocha, madeira, cascalho) + bonecos chapados com contorno.
// A textura é projetada pelo mundo (triplanar): funciona em qualquer forma sem UV (paredões, chão, vigas).
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { continueRender, delayRender, staticFile } from "remotion";
import { LibraryModel } from "../engine/Env";
import type { V3 } from "../engine/Stage";

export type TexId = "dry_ground_rocks" | "rocky_trail" | "red_sandstone_wall" | "rock_face" | "weathered_planks" | "raw_plank_wall" | "gravel_stones" | "dirt_floor" | "worn_plaster_wall";

const loader = new THREE.TextureLoader();
const pending = new Map<string, Promise<THREE.Texture | null>>();
const ready = new Map<string, THREE.Texture | null>();
const load = (key: string) => {
  let p = pending.get(key);
  if (!p) {
    // v8: tenta de novo se o carregamento falhar (em render paralelo às vezes a 1ª tentativa falha e a madeira saía lisa)
    p = (async () => {
      for (let k = 0; k < 5; k++) {
        try {
          const t = await loader.loadAsync(staticFile(key));
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
          t.colorSpace = key.endsWith("diff.jpg") ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          return t;
        } catch (e) { console.error("textura", key, "tentativa", k + 1, e); await new Promise((r) => setTimeout(r, 400 * (k + 1))); }
      }
      return null;
    })();
    pending.set(key, p);
  }
  return p;
};

export const useTex = (name: TexId, kind: "diff" | "rough" = "diff") => {
  const key = `tex/${name}/${kind}.jpg`;
  const advance = useThree((s) => s.advance);
  const [tex, setTex] = useState<THREE.Texture | null | undefined>(() => (ready.has(key) ? ready.get(key) : undefined));
  const [handle] = useState(() => (ready.has(key) ? null : delayRender(`textura ${key}`, { timeoutInMilliseconds: 60000 })));
  useEffect(() => {
    if (tex !== undefined) return;
    load(key).then((t) => {
      ready.set(key, t); setTex(t);
      if (handle !== null) requestAnimationFrame(() => { advance(performance.now()); requestAnimationFrame(() => continueRender(handle)); });
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return tex ?? null;
};

type TriOpts = { scale?: number; tint?: string; rough?: number; vertexColors?: boolean; side?: THREE.Side; gain?: number; bump?: number };
const triMat = (map: THREE.Texture | null, o: TriOpts) => {
  const m = new THREE.MeshStandardMaterial({ color: o.tint ?? "#ffffff", roughness: o.rough ?? 0.95, metalness: 0, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide });
  (m as unknown as { envMapIntensity: number }).envMapIntensity = 0.6;
  if (!map) return m;
  const scale = o.scale ?? 0.3, gain = o.gain ?? 1.7;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tpMap = { value: map }; sh.uniforms.tpScale = { value: scale }; sh.uniforms.tpGain = { value: gain }; sh.uniforms.tpBump = { value: o.bump ?? 3 };
    sh.vertexShader = "varying vec3 vTpP; varying vec3 vTpN;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec4 tpP = vec4(transformed, 1.0); vec3 tpN = objectNormal;
      #ifdef USE_INSTANCING
        tpP = instanceMatrix * tpP; tpN = mat3(instanceMatrix) * tpN;
      #endif
      vTpP = (modelMatrix * tpP).xyz; vTpN = normalize(mat3(modelMatrix) * tpN);`);
    sh.fragmentShader = "uniform sampler2D tpMap; uniform float tpScale; uniform float tpGain; uniform float tpBump; varying vec3 vTpP; varying vec3 vTpN;\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      vec3 tpBw = pow(abs(normalize(vTpN)), vec3(6.0)); tpBw /= (tpBw.x + tpBw.y + tpBw.z + 1e-5);
      vec3 tpTx = texture2D(tpMap, vTpP.zy * tpScale).rgb * tpBw.x + texture2D(tpMap, vTpP.xz * tpScale).rgb * tpBw.y + texture2D(tpMap, vTpP.xy * tpScale).rgb * tpBw.z;
      float tpH = dot(tpTx, vec3(0.333));
      diffuseColor.rgb *= tpTx * tpGain;`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { // v8: relevo tirado da própria textura (pedras, veios da madeira) — luz e sombra de superfície real
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec2 dh = vec2(dFdx(tpH), dFdy(tpH)) * tpBump;
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
  };
  m.customProgramCacheKey = () => `tri${o.vertexColors ? "v" : ""}`;
  return m;
};

/** Material com textura realista projetada pelo mundo. Use como filho de <mesh>. */
export const useTriMat = (name: TexId, o: TriOpts = {}) => {
  const map = useTex(name);
  return useMemo(() => triMat(map, o), [map, o.scale, o.tint, o.rough, o.vertexColors, o.side, o.gain, o.bump]); // eslint-disable-line react-hooks/exhaustive-deps
};
export const Tri: React.FC<{ tex: TexId } & TriOpts> = ({ tex, ...o }) => <primitive object={useTriMat(tex, o)} attach="material" />;

/** Caixa com textura realista (vigas, tábuas, paredes). */
export const TBox: React.FC<{ tex: TexId; size: V3; pos?: V3; rot?: V3; shadow?: boolean } & TriOpts> = ({ tex, size, pos = [0, 0, 0], rot = [0, 0, 0], shadow = true, ...o }) => (
  <mesh position={pos} rotation={rot} castShadow={shadow} receiveShadow><boxGeometry args={size} /><Tri tex={tex} {...o} /></mesh>
);
/** Chão realista. */
export const TGround: React.FC<{ tex: TexId; size?: number; y?: number; pos?: V3 } & TriOpts> = ({ tex, size = 300, y = 0, pos = [0, 0, 0], ...o }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos[0], y, pos[2]]} receiveShadow><planeGeometry args={[size, size]} /><Tri tex={tex} {...o} /></mesh>
);

// objetos 3D reais (CC0)
export type PhId = "boulder_01" | "namaqualand_boulder_02" | "rock_09" | "wooden_barrels_01" | "wooden_crate_01" | "wooden_lantern_01" | "vintage_oil_lamp" | "wooden_bucket_01" | "wooden_ladder" | "dead_tree_trunk" | "quiver_tree_01" | "wooden_stool_01" | "vintage_grandfather_clock_01" | "wooden_bookshelf_worn" | "wooden_axe";
export const Ph: React.FC<{ id: PhId; pos?: V3; rot?: number; s?: number }> = ({ id, pos = [0, 0, 0], rot = 0, s = 1 }) => (
  <group position={pos} rotation={[0, rot, 0]}><LibraryModel file={`ph/${id}/${id}.gltf`} scale={s} /></group>
);

// v8.1: objeto escolhido pela Miku. Procura primeiro nos objetos do kit (models/ph) e depois nos baixados (models/extra).
const KIT_MODELS = new Set<string>(["boulder_01", "namaqualand_boulder_02", "rock_09", "wooden_barrels_01", "wooden_crate_01", "wooden_lantern_01", "vintage_oil_lamp", "wooden_bucket_01", "wooden_ladder", "dead_tree_trunk", "quiver_tree_01", "wooden_stool_01", "vintage_grandfather_clock_01", "wooden_bookshelf_worn", "wooden_axe"]);
// tamanho real (maior medida, em metros) dos objetos do acervo fixo
const LIB_SIZE: Record<string, number> = { lib_tank_1: 7, lib_tank_2: 7, lib_tank_3: 7 };
export const ModelProp: React.FC<{ id: string; turn?: number; size?: number }> = ({ id, turn = 0, size }) => {
  if (!/^[A-Za-z0-9_]{2,80}$/.test(id)) return null;
  // v8.2: lib_* = acervo fixo do kit (public/models/lib/<id>.glb)
  // v8.3: pp_* = Poly Pizza, sf_* = Sketchfab (extra/<id>/<id>.glb); "size" = maior medida real em metros
  const file = id.startsWith("lib_") ? `lib/${id}.glb` : KIT_MODELS.has(id) ? `ph/${id}/${id}.gltf` : /^(pp|sf)_/.test(id) ? `extra/${id}/${id}.glb` : `extra/${id}/${id}.gltf`;
  return <group rotation={[0, turn, 0]}><LibraryModel file={file} fit={size ?? LIB_SIZE[id]} /></group>;
};
