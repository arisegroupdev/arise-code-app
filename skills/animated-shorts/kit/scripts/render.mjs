// Renderiza um episódio completo (por dados ou legado) e valida o MP4 com FFprobe.
// Uso: node scripts/render.mjs --ep=ep2 [--comp=Short|Long|Short16x9] [--out=caminho.mp4]
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildProps, isSceneEpisode } from "./build-props.mjs";
import { resolveRemotionCli, browserArgs } from "./remotion-cli.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const episode = arg("ep", "ep1");
const composition = arg("comp", "Short");
if (!/^[a-zA-Z0-9_-]{1,48}$/.test(episode)) throw new Error("Identificador de episódio inválido.");
if (!["Short", "Long", "Short16x9"].includes(composition)) throw new Error("Composição inválida: use Short, Long ou Short16x9.");
const output = path.resolve(root, arg("out", path.join("episodes", episode, "out", `${episode}-${composition.toLowerCase()}.mp4`)));

const run = (args, label, inherit = true) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, args, { cwd: root, windowsHide: true, shell: false, stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"] });
  let out = "";
  if (!inherit) { child.stdout.on("data", (c) => { out += c; }); child.stderr.on("data", (c) => { out += c; }); }
  child.once("error", (e) => reject(new Error(`${label}: ${e.message}`)));
  child.once("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${label} falhou (código ${code}). ${out.slice(-3000)}`))));
});

await run([path.join(root, "scripts", "registry.mjs")], "Registro de episódios");
const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");
if (await fs.access(tsc).then(() => true).catch(() => false)) { await run([tsc, "--noEmit", "-p", root], "Checagem de tipos", false); console.log("[render] checagem de tipos OK"); }

const sceneMode = isSceneEpisode(episode);

// v6.5: PLANO DE GERAÇÃO — sem plano.json válido (etapas 1–4) não gera stills nem render
if (sceneMode && episode !== "exemplo" && process.env.ARISE_PLANO !== "off") {
  const { checkEpisode } = (await import("node:module")).createRequire(import.meta.url)("./plano-check.cjs");
  const planoErrs = checkEpisode(path.join(root, "episodes", episode));
  if (planoErrs.length) { console.error(`[plano] BLOQUEADO — corrija o plano de geração antes de continuar (${planoErrs.length}):\n- ${planoErrs.join("\n- ")}`); process.exit(2); }
  console.log("[plano] OK — portões do plano de geração passaram");
}
let propsFile;
if (sceneMode) {
  const built = buildProps(episode, { draftTimingAllowed: false });
  if (!built.data.audio) throw new Error(`O episódio ${episode} não tem voice.wav nem mix.wav em public/${episode}/. Gere a voz antes de renderizar.`);
  propsFile = path.join(root, "out", "props", `${episode}-${composition}.json`);
  await fs.writeFile(propsFile, JSON.stringify({ episode, data: built.data, captions: composition !== "Short16x9", music: true }), "utf8");
} else {
  propsFile = path.join(root, "out", "props", `${episode}-${composition}.json`);
  await fs.mkdir(path.dirname(propsFile), { recursive: true });
  await fs.writeFile(propsFile, JSON.stringify({ episode, data: null, captions: composition !== "Short16x9", music: true }), "utf8");
}
await fs.mkdir(path.dirname(output), { recursive: true });
console.log(`[render] episódio=${episode} modo=${sceneMode ? "scenes.json" : "código (legado)"} composição=${composition}`);
// v72g: o vídeo antigo aberto num player trava a troca no FIM do render (12 min perdidos e fica o vídeo velho) — confere antes
{ const fsp = await import("node:fs/promises"); try { const h = await fsp.open(output, "r+"); await h.close(); } catch (e) { if (e && ["EPERM", "EBUSY", "EACCES"].includes(e.code)) { console.error(`[render] O vídeo ${path.basename(output)} está ABERTO em outro programa (player). Feche o vídeo e mande renderizar de novo.`); process.exit(1); } } }
await run([resolveRemotionCli(root), "render", path.join(root, "src", "index.ts"), composition, output, `--props=${propsFile}`, "--codec=h264", "--crf=18", "--timeout=300000", ...browserArgs()], "Render");
// v6.6b: volume final −14 LUFS em DUAS passadas e modo LINEAR (só ganho fixo). O modo dinâmico de uma passada
// levantava o chiado de fundo entre as falas.
if (process.env.ARISE_LOUDNORM !== "off") {
  const ff = (args) => new Promise((resolve) => { const ch = spawn("ffmpeg", args, { windowsHide: true }); let err = ""; ch.stderr.on("data", (c) => { err += c; }); ch.once("error", () => resolve({ ok: false, err })); ch.once("close", (c) => resolve({ ok: c === 0, err })); });
  const tmp = output.replace(/\.mp4$/i, ".norm.mp4");
  const m1 = await ff(["-hide_banner", "-nostats", "-i", output, "-vn", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"]);
  const js = m1.ok ? m1.err.slice(m1.err.lastIndexOf("{"), m1.err.lastIndexOf("}") + 1) : "";
  let meas = null; try { meas = JSON.parse(js); } catch {}
  const af = meas ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${meas.input_i}:measured_TP=${meas.input_tp}:measured_LRA=${meas.input_lra}:measured_thresh=${meas.input_thresh}:offset=${meas.target_offset}:linear=true` : "loudnorm=I=-14:TP=-1.5:LRA=11";
  const m2 = await ff(["-hide_banner", "-loglevel", "error", "-y", "-i", output, "-c:v", "copy", "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", tmp]);
  if (m2.ok) { await fs.rename(tmp, output); console.log(`[render] volume normalizado para −14 LUFS (${meas ? "linear, 2 passadas" : "1 passada"})`); }
  else { await fs.rm(tmp, { force: true }).catch(() => {}); console.log("[render] aviso: não foi possível normalizar o volume (ffmpeg indisponível)"); }
}
// v72y: vídeo final SEM marcas nos metadados (o Remotion grava "Made with Remotion" e o ffmpeg o "encoder").
// Só copia o vídeo e o áudio (sem perder qualidade) apagando os campos de texto do arquivo.
{
  const limpo = output.replace(/\.mp4$/i, ".limpo.mp4");
  const ok = await new Promise((resolve) => { const ch = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", output, "-map", "0", "-c", "copy", "-bsf:v", "filter_units=remove_types=6", "-map_metadata", "-1", "-map_chapters", "-1", "-metadata", "comment=", "-metadata", "encoder=", "-metadata:s", "handler_name=", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", limpo], { windowsHide: true }); ch.once("error", () => resolve(false)); ch.once("close", (c) => resolve(c === 0)); });
  if (ok) { await fs.rename(limpo, output); console.log("[render] metadados limpos (sem marca do Remotion, do encoder nem a assinatura x264)"); }
  else { await fs.rm(limpo, { force: true }).catch(() => {}); console.log("[render] aviso: não foi possível limpar os metadados"); }
}
await run([path.join(root, "scripts", "validate-video.mjs"), output], "Validação do vídeo");
// v6.2: medidas (alvo × este vídeo) + lista de planos — não bloqueia o render
if (sceneMode && composition === "Short") { try { const out = await run([path.join(root, "scripts", "medidas.mjs"), `--ep=${episode}`, `--video=${output}`], "Medidas", false); process.stdout.write(out); } catch (e) { console.log(`[medidas] não foi possível medir: ${String(e.message).slice(0, 200)}`); } }
console.log(`[render] OK ${path.relative(root, output)}`);
