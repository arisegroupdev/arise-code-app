// Gera src/registry.generated.ts com os episódios "em código" (legado, ex.: ep1) que podem ser renderizados.
// Só entra o episódio que tem src/<ep>/Episode.tsx E episodes/<ep>/timing.json — assim um episódio incompleto
// nunca quebra o bundle dos outros. Episódios novos usam scenes.json e não precisam de registro.
// Uso: node scripts/registry.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };

const entries = [];
for (const name of fs.readdirSync(src).sort()) {
  if (!/^ep[a-zA-Z0-9_-]{1,45}$/.test(name)) continue;
  const dir = path.join(src, name);
  if (!fs.statSync(dir).isDirectory()) continue;
  if (!exists(path.join(dir, "Episode.tsx")) || !exists(path.join(root, "episodes", name, "timing.json"))) continue;
  const episodeSource = fs.readFileSync(path.join(dir, "Episode.tsx"), "utf8");
  if (!/export const Episode\b/.test(episodeSource) || !/export const ShotStill\b/.test(episodeSource) || !/export const totalFrames\b/.test(episodeSource)) continue;
  const longOk = exists(path.join(dir, "Long.tsx")) && exists(path.join(root, "episodes", `${name}long`, "timing.json"));
  entries.push({ name, longOk });
}

const ident = (n) => n.replace(/[^a-zA-Z0-9_]/g, "_");
const lines = [
  "// ARQUIVO GERADO por scripts/registry.mjs — não edite à mão.",
  "import type React from \"react\";",
  ...entries.flatMap(({ name, longOk }) => [
    `import * as ${ident(name)} from "./${name}/Episode";`,
    ...(longOk ? [`import * as ${ident(name)}_long from "./${name}/Long";`] : []),
  ]),
  "",
  "export type LegacyEpisode = {",
  "  Episode: React.FC<{ captions?: boolean; music?: boolean }>;",
  "  ShotStill: React.FC<{ id: number }>;",
  "  totalFrames: (fps: number) => number;",
  "  Long?: React.FC;",
  "  longFrames?: (fps: number) => number;",
  "};",
  "",
  "export const LEGACY: Record<string, LegacyEpisode> = {",
  ...entries.map(({ name, longOk }) => `  ${JSON.stringify(name)}: { Episode: ${ident(name)}.Episode, ShotStill: ${ident(name)}.ShotStill, totalFrames: ${ident(name)}.totalFrames${longOk ? `, Long: ${ident(name)}_long.LongEpisode, longFrames: ${ident(name)}_long.longFrames` : ""} },`),
  "};",
  "",
];
const target = path.join(src, "registry.generated.ts");
const next = lines.join("\n");
const current = exists(target) ? fs.readFileSync(target, "utf8") : "";
if (current !== next) fs.writeFileSync(target, next, "utf8");
console.log(`[registry] episódios em código: ${entries.map((e) => e.name + (e.longOk ? " (+long)" : "")).join(", ") || "(nenhum)"}`);
