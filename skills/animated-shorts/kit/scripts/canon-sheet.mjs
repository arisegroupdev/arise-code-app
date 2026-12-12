// ARISE CODE — ficha canônica de personagem (estilo humano) para aprovação na SÉRIE
// Uso: node scripts/canon-sheet.mjs --props=<arquivo.json com {name, displayName?, spec}> --out=<arquivo.png>
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolveRemotionCli, browserArgs } from "./remotion-cli.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const propsFile = arg("props"), out = arg("out");
if (!propsFile || !out) throw new Error("Uso: node scripts/canon-sheet.mjs --props=<json> --out=<png>");
const props = JSON.parse(await fs.readFile(propsFile, "utf8"));
const { validateHumanSpec } = createRequire(import.meta.url)("./scene-schema.cjs");
const catalog = JSON.parse(await fs.readFile(path.join(root, "src", "scene", "catalog.json"), "utf8"));
const errors = validateHumanSpec(props.spec, catalog, "spec");
if (errors.length) throw new Error(`Ficha inválida:\n- ${errors.join("\n- ")}`);
const cli = resolveRemotionCli(root);
const run = (args, label) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [cli, ...args], { cwd: root, windowsHide: true, stdio: ["ignore", "inherit", "pipe"] });
  let err = ""; child.stderr.on("data", (c) => { err += c; process.stderr.write(c); });
  child.once("close", (code) => (code === 0 ? resolve() : reject(new Error(`${label}: Remotion encerrou com código ${code}. ${err.slice(-1500)}`))));
});
const bundleDir = path.join(root, "out", "bundle");
console.log(`[ficha] ${props.name}: empacotando o motor`);
await run(["bundle", path.join(root, "src", "index.ts"), "--out-dir", bundleDir, "--log=error"], "Bundle");
await fs.mkdir(path.dirname(path.resolve(out)), { recursive: true });
console.log(`[ficha] ${props.name}: renderizando giro + expressões`);
await run(["still", bundleDir, "CanonSheet", path.resolve(out), `--props=${path.resolve(propsFile)}`, "--scale=0.75", "--log=error", "--timeout=180000", ...browserArgs()], "Ficha");
const data = await fs.readFile(path.resolve(out));
if (data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("A ficha não gerou um PNG válido.");
console.log(`[ficha] OK ${out} (${data.length} bytes)`);
