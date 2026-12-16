// Tipos do scenes.json (espelham src/scene/catalog.json e scripts/scene-schema.cjs).
import type { Arm, Eyes, Hat, Mouth, Prop } from "../engine/draw";
import type { V3 } from "../engine/Stage";

export type SetId = "railroad_canyon" | "railroad_desert" | "bridge" | "station" | "street" | "pub" | "office" | "town" | "plain" | "mine_tunnel" | "mine_entrance" | "cabin";
export type TimeId = "day" | "golden" | "sunset" | "night" | "interior";
export type ShotSize = "close" | "medium" | "full" | "wide" | "establishing";
export type MoveId = "static" | "push_in" | "pull_out" | "orbit_left" | "orbit_right" | "truck_left" | "truck_right" | "crane_up" | "crane_down" | "flyover" | "rail_run" | "whip_in" | "swoop" | "fly_along";
export type AngleId = "front" | "left" | "right" | "low" | "high" | "ground" | "dutch_left" | "dutch_right";
export type Place = "center" | "behind" | "left" | "right" | "far" | "track";
export type FxId = "explosion" | "smoke" | "dust" | "sparks" | "snow" | "confetti" | "shake" | "flash" | "chuva" | "agua" | "respingo" | "brilho" | "lama" | "vento" | "brotos" | "adesivo"; // v72g: lama/vento/brotos // v72f: chuva/agua/respingo/brilho = efeitos DESENHADOS (aba 2D)
export type PropId = "locomotive" | "crate" | "barrel" | "flag" | "sign" | "lamp" | "bench" | "rock" | "cactus" | "dynamite" | "bomb" | "sword" | "spool" | "tray" | "bell" | "chain" | "model";
export type ActionId = "stand" | "talk" | "walk_left" | "walk_right" | "sit" | "crouch";
export type EmotionId = "none" | "fume" | "sweat" | "sparkle" | "vein" | "tears";

export type CastSpec = {
  bola?: string; troca?: Partial<import("../engine/Bola").BolaSpec>; // estilo "bola": id do catálogo + trocas
  canon?: import("../engine/Human3D").HumanSpec | { kind: "animal"; type: string; color?: string; scale?: number }; // v5: estilo human
  hat: Hat; hatColor?: string; band?: string; coat: string; vest?: string; scarf?: string; buttons?: string; hair?: string;
  moustache?: boolean; whiskers?: boolean; beard?: boolean; stubble?: boolean; glasses?: boolean; height?: number; wide?: number;
  hairStyle?: "side" | "fringe" | "curly" | "bald"; collar?: "vest" | "shirt" | "tie" | "bowtie" | "plain"; pattern?: "plain" | "dots" | "pinstripe"; chain?: boolean;
};

export type SceneActor = {
  who: string; action?: ActionId; eyes?: Eyes; mouth?: Mouth; armL?: Arm; armR?: Arm; prop?: Prop; propHand?: "L" | "R";
  look?: number; depth?: "front" | "back"; sit?: boolean; shiver?: boolean; flip?: boolean;
  emotion?: EmotionId; lean?: number;
  turn?: number; // v3.3: -1..1 gira o corpo (3/4); sem valor, vira sozinho para o parceiro de cena
  expr?: import("../engine/Human3D").HumanExpr; gesture?: import("../engine/Human3D").HumanPose; // v5 (estilo human)
  segura?: string; mao?: "esquerda" | "direita"; // v72f: aba 2D — objeto desenhado na mão (regador, cesta, camera...)
  then?: ActorChange[]; // v6: troca de expressão/gesto no meio da tomada (segundos desde o início da tomada)
};
export type ActorChange = { at: number; segura?: string; eyes?: Eyes; mouth?: Mouth; armL?: Arm; armR?: Arm; emotion?: EmotionId; look?: number; turn?: number; expr?: import("../engine/Human3D").HumanExpr; gesture?: import("../engine/Human3D").HumanPose };
export type SceneProp = { type: PropId; place?: Place; moving?: boolean; text?: string; color?: string; scale?: number; model?: string; turn?: number; size?: number; y?: number };
// v4.1: animais 3D (modelos CC0 do catálogo "animals")
export type AnimalAction = "idle" | "walk" | "run" | "jump" | "eat" | "fly" | "swim" | "attack" | "death";
export type AnimalPath = "in_place" | "across_right" | "across_left" | "toward" | "away";
export type AnimalPlace = "with" | "front" | "left" | "right" | "center" | "behind" | "far" | "sky";
export type SceneAnimal = { type: string; who?: string; action?: AnimalAction; path?: AnimalPath; place?: AnimalPlace; with?: string; count?: number; sound?: boolean | number | number[]; look?: string; scale?: number; color?: string };
export type SceneFx = { type: FxId; at?: number; place?: Place; strength?: number; id?: string; move?: "cai" | "voa" | "pula" | "treme" }; // v74: move = adesivo que se mexe // v72h: id = adesivo (public/adesivos/<id>.png)

export type Scene = {
  shot: number; set: SetId | string; time?: TimeId; at?: string;
  reveal?: boolean; revealSound?: "hit" | "braam"; revealGap?: number; // v3.9: silêncio antes + impacto grave // set: cenário pronto OU id de um lugar em "places"
  camera: { shot: ShotSize; move: MoveId; angle?: AngleId; speed?: number; frame?: "center" | "left" | "right"; cuts?: number };
  continue?: boolean; // v7: esta tomada continua o MESMO plano da anterior (sem corte; a câmera segue se movendo) — planos de 4-6 s como na referência
  actors?: SceneActor[]; props?: SceneProp[]; fx?: SceneFx[]; animals?: SceneAnimal[]; focus?: "actors" | "props" | "set" | "animals"; note?: string;
};

export type CharacterStyle = "3d" | "2d" | "human" | "bola"; // bola = v71k, bonecos 2D do catálogo (aba 2D); // human = v5, personagens da ficha canônica (Human3D)
export type VoiceMode = "narration" | "dialogue" | "mixed";
export type ScenesFile = { schemaVersion: 1; title?: string; characterStyle?: CharacterStyle; protagonist?: string; places?: Record<string, import("./places").PlaceSpec>; voiceMode?: VoiceMode; narrator?: { voice?: string; speed?: number }; cast: Record<string, CastSpec>; scenes: Scene[] };

export type TimingWord = { w: string; start: number; end: number };
export type Timing = { total: number; voiceMode?: VoiceMode; shots: { id: number; start: number; end: number; speaker?: string; voice?: string; words: TimingWord[] }[] };

// O que o render recebe (montado por scripts/build-props.mjs)
export type SceneData = { episode: string; scenes: ScenesFile; timing: Timing; audio: string | null; mouth?: { rate: number; v: number[] } | null };

export type Mark = { pos: V3; yaw: number };
