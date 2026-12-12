const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const target = path.resolve('electron/video-production.cjs');
if (!fs.existsSync(target)) throw new Error('Arquivo electron/video-production.cjs não encontrado. Execute na raiz do ARISE CODE.');
let source = fs.readFileSync(target, 'utf8');
const broken = '...shotInfo.ids.map(String)';
const fixed = '...[...shotInfo.ids].sort((a, b) => a - b).map(String)';

if (source.includes(fixed)) {
  console.log(JSON.stringify({ updated: false, alreadyFixed: true, file: 'electron/video-production.cjs', dataDirectoryTouched: false }, null, 2));
  process.exit(0);
}
const occurrences = source.split(broken).length - 1;
if (occurrences !== 1) throw new Error(`Âncora esperada uma única vez; encontradas: ${occurrences}. Nenhum arquivo foi alterado.`);
const validator = source.match(/function validateShots\(value, label = 'shots\.json'\)\s*\{[\s\S]*?return \{\s*ids\s*,\s*count:\s*value\.length\s*\}\s*\}/);
if (!validator || !/const ids = new Set\(\)/.test(validator[0])) throw new Error('A validação atual não confirma ids como Set. Patch cancelado por segurança.');
const updated = source.replace(broken, fixed);
const backupDir = path.resolve('patch-backups-stills-ids');
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = path.join(backupDir, `video-production.cjs.before-stills-ids-${stamp}.bak`);
fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
const temp = `${target}.patch-tmp.cjs`;
try {
  fs.writeFileSync(temp, updated, { encoding: 'utf8', flag: 'wx' });
  const check = spawnSync(process.execPath, ['--check', temp], { encoding: 'utf8' });
  if (check.status !== 0) throw new Error(`node --check falhou: ${check.stderr || check.stdout}`);
  fs.renameSync(temp, target);
} catch (error) {
  try { fs.rmSync(temp, { force: true }); } catch {}
  throw error;
}
const readBack = fs.readFileSync(target, 'utf8');
if (!readBack.includes(fixed) || readBack.includes(broken)) throw new Error('Verificação de leitura de retorno falhou. Backup preservado.');
console.log(JSON.stringify({ updated: true, file: 'electron/video-production.cjs', change: 'Set de IDs convertido em array ordenado antes de montar os argumentos do script stills.mjs', backup: path.relative(process.cwd(), backup), syntax: 'PASS', dataDirectoryTouched: false }, null, 2));
