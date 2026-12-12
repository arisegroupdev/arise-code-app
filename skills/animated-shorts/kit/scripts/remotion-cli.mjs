// Localiza o executável do @remotion/cli pelo campo "bin" do package.json (o nome do arquivo muda entre versões).
import fs from "node:fs";
import path from "node:path";

export function resolveRemotionCli(root) {
  const dir = path.join(root, "node_modules", "@remotion", "cli");
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); }
  catch { throw new Error("Remotion CLI não encontrado em node_modules/@remotion/cli. Instale as dependências do kit (npm install dentro da pasta do kit)."); }
  const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.remotion;
  for (const candidate of [bin, "remotion-cli.js", "cli.js", "dist/cli.js"].filter(Boolean)) {
    const file = path.resolve(dir, candidate);
    if (file.startsWith(dir + path.sep) && fs.existsSync(file)) return file;
  }
  throw new Error(`O pacote @remotion/cli ${manifest.version || ""} está instalado, mas o executável não foi localizado.`);
}

export function browserArgs() {
  return process.env.REMOTION_BROWSER ? [`--browser-executable=${process.env.REMOTION_BROWSER}`] : [];
}
