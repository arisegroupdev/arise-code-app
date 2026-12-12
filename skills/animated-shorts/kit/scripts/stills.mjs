// ARISE CODE — geração confiável de stills
// Uso: node scripts/stills.mjs --ep=ep2 [--frame=20] [--wide] [1 2 3]
//   Sem IDs: gera todas as tomadas. Episódio com scenes.json usa o motor por dados (sem código por episódio).
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildProps, isSceneEpisode } from "./build-props.mjs";
import { resolveRemotionCli, browserArgs } from "./remotion-cli.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const frameArg = args.find((a) => a.startsWith("--frame=")) || "--frame=20";
const episodeArg = args.find((a) => a.startsWith("--ep=")) || "--ep=ep1";
const frame = Number(frameArg.slice("--frame=".length));
const episode = episodeArg.slice("--ep=".length);
let ids = args.filter((a) => !a.startsWith("--"));
const wide = args.includes("--wide");

if (!/^[a-zA-Z0-9_-]{1,48}$/.test(episode)) throw new Error("Identificador de episódio inválido.");
if (!Number.isSafeInteger(frame) || frame < 0 || frame > 10000) throw new Error("Frame inválido.");
const sceneMode = isSceneEpisode(episode);

// v6.5: PLANO DE GERAÇÃO — sem plano.json válido (etapas 1–4) não gera stills nem render
if (sceneMode && episode !== "exemplo" && process.env.ARISE_PLANO !== "off") {
  const { checkEpisode } = (await import("node:module")).createRequire(import.meta.url)("./plano-check.cjs");
  const planoErrs = checkEpisode(path.join(root, "episodes", episode));
  if (planoErrs.length) { console.error(`[plano] BLOQUEADO — corrija o plano de geração antes de continuar (${planoErrs.length}):\n- ${planoErrs.join("\n- ")}`); process.exit(2); }
  console.log("[plano] OK — portões do plano de geração passaram");
}
if (!ids.length) {
  const shots = JSON.parse(await fs.readFile(path.join(root, "episodes", episode, "shots.json"), "utf8"));
  ids = shots.map((s) => String(s.id));
}
if (!ids.length || ids.some((id) => !/^\d+$/.test(id)) || new Set(ids).size !== ids.length) {
  throw new Error("Informe IDs numéricos de tomadas, sem duplicatas.");
}

const cli = resolveRemotionCli(root);
const outputDir = path.join(root, "out", "stills", episode);
const bundleDir = path.join(root, "out", "bundle");
await fs.mkdir(outputDir, { recursive: true });
await fs.mkdir(path.dirname(bundleDir), { recursive: true });

function runNode(cliArgs, label) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...cliArgs], {
      cwd: root, windowsHide: true, shell: false, stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk.toString(); process.stdout.write(chunk); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); process.stderr.write(chunk); });
    child.once("error", error => reject(new Error(`${label}: não foi possível iniciar Remotion: ${error.message}`)));
    child.once("close", code => {
      if (code !== 0) reject(new Error(`${label}: Remotion encerrou com código ${code}. ${stderr.slice(-2000)}`));
      else resolve({ stdout, stderr });
    });
  });
}

// Checagem de tipos: o Remotion não confere tipos ao empacotar, então um erro de código passaria em silêncio.
async function typecheck() {
  const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");
  try { await fs.access(tsc); } catch { console.warn("[stills] TypeScript não instalado no kit; checagem de tipos ignorada."); return; }
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [tsc, "--noEmit", "-p", root], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { out += c; });
    child.once("close", (code) => (code === 0 ? resolve() : reject(new Error(`Checagem de tipos falhou — corrija antes de gerar stills:\n${out.slice(-3000)}`))));
  });
  console.log("[stills] checagem de tipos OK");
}

async function validatePng(file) {
  const data = await fs.readFile(file);
  if (data.length < 33 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`PNG inválido ou incompleto: ${path.relative(root, file)}`);
  }
  if (data.subarray(12, 16).toString("ascii") !== "IHDR") {
    throw new Error(`PNG sem cabeçalho IHDR: ${path.relative(root, file)}`);
  }
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  if (!width || !height) throw new Error(`Dimensões inválidas no PNG: ${path.relative(root, file)}`);
  return { bytes: data.length, width, height };
}

console.log(`[stills] episódio=${episode}; modo=${sceneMode ? "scenes.json" : "código (legado)"}; tomadas=${ids.length}; frame=${frame}`);
await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(root, "scripts", "registry.mjs")], { cwd: root, windowsHide: true, stdio: "inherit" });
  child.once("close", (code) => (code === 0 ? resolve() : reject(new Error("Falha ao gerar o registro de episódios."))));
});
await typecheck();
let sceneData = null;
if (sceneMode) sceneData = buildProps(episode, { draftTimingAllowed: true }).data;
await runNode(["bundle", path.join(root, "src", "index.ts"), "--out-dir", bundleDir, "--log=error"], "Bundle");
const completed = [];
for (const id of ids) {
  const filename = `s${String(Number(id)).padStart(2, "0")}.png`;
  const output = path.join(outputDir, filename);
  await fs.rm(output, { force: true });
  console.log(`[stills] renderizando tomada ${id} (${completed.length + 1}/${ids.length})`);
  const composition = wide ? "ShotWide" : "Shot";
  const propsFile = path.join(root, "out", "props", `${episode}-shot${Number(id)}.json`);
  await fs.mkdir(path.dirname(propsFile), { recursive: true });
  await fs.writeFile(propsFile, JSON.stringify({ episode, id: Number(id), data: sceneData }), "utf8");
  await runNode(["still", bundleDir, composition, output, `--props=${propsFile}`, `--frame=${frame}`, "--log=error", "--timeout=300000", ...browserArgs()], `Tomada ${id}`);
  const stat = await fs.stat(output).catch(() => null);
  if (!stat?.isFile() || stat.size === 0) throw new Error(`Remotion terminou sem produzir o arquivo esperado: ${filename}`);
  const validation = await validatePng(output);
  completed.push({ id: Number(id), file: filename, ...validation });
  console.log(`[stills] OK ${filename} — ${validation.width}x${validation.height}, ${validation.bytes} bytes`);
}
const manifest = {
  schemaVersion: 1, episode, frame, generatedAt: new Date().toISOString(),
  count: completed.length, images: completed
};
await fs.writeFile(path.join(outputDir, "generation-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
// Folha de elenco: cada personagem em várias expressões, no mesmo estilo das cenas (3D por padrão, 2D se characterStyle="2d").
// v5: no estilo "human" a referência do elenco são as fichas canônicas da série (serie/canon), não esta folha.
if (sceneMode && sceneData && sceneData.scenes.characterStyle !== "human" && Object.keys(sceneData.scenes.cast || {}).length) {
  const castProps = path.join(root, "out", "props", `${episode}-cast.json`);
  await fs.writeFile(castProps, JSON.stringify({ data: sceneData }), "utf8");
  const castOut = path.join(outputDir, "cast.png");
  try {
    const castComp = sceneData.scenes.characterStyle === "2d" || sceneData.scenes.characterStyle === "bola" ? "CastSheet" : "CastSheet3D";
    await runNode(["still", bundleDir, castComp, castOut, `--props=${castProps}`, "--log=error", "--timeout=120000", ...browserArgs()], "Folha de elenco");
    console.log(`[stills] folha de elenco: ${path.relative(root, castOut)}`);
  } catch (error) { console.warn(`[stills] folha de elenco não gerada: ${error.message}`); }
}
console.log(`[stills] concluído: ${completed.length}/${ids.length} imagens verificadas em ${path.relative(root, outputDir)}`);
