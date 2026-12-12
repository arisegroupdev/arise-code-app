#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const root = process.cwd();
const mainPath = path.join(root, 'electron', 'main.cjs');
const validatePath = path.join(root, 'scripts', 'validate.cjs');

function fail(message) {
  console.error(`PATCH ABORTED: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(mainPath)) fail('electron/main.cjs não encontrado. Execute na raiz do ARISE CODE.');
if (!fs.existsSync(validatePath)) fail('scripts/validate.cjs não encontrado.');

const main = fs.readFileSync(mainPath, 'utf8');
let validate = fs.readFileSync(validatePath, 'utf8');

const requiredMainTokens = [
  'const MAX_TOOL_ROUNDS = 20',
  'const MAX_TOOL_CALLS = 60',
  'const MAX_TURN_MS = 12 * 60 * 1000'
];
for (const token of requiredMainTokens) {
  if (!main.includes(token)) fail(`O main.cjs não contém a configuração esperada: ${token}. Nenhum arquivo foi alterado.`);
}

const replacements = [
  ["main044.includes('const MAX_TOOL_ROUNDS = 10')", "main044.includes('const MAX_TOOL_ROUNDS = 20')"],
  ["agentCore.includes('const MAX_TOOL_ROUNDS = 10')", "agentCore.includes('const MAX_TOOL_ROUNDS = 20')"],
  ["agentCore.includes('const MAX_TOOL_CALLS = 30')", "agentCore.includes('const MAX_TOOL_CALLS = 60')"],
  ["agentCore.includes('const MAX_TURN_MS = 8 * 60 * 1000')", "agentCore.includes('const MAX_TURN_MS = 12 * 60 * 1000')"]
];

for (const [before] of replacements) {
  const count = validate.split(before).length - 1;
  if (count !== 1) fail(`Esperava encontrar exatamente uma ocorrência de "${before}", encontrei ${count}. Nenhum arquivo foi alterado.`);
}

let updated = validate;
for (const [before, after] of replacements) updated = updated.replace(before, after);
if (updated === validate) fail('Nenhuma alteração necessária.');

const backupDir = path.join(root, 'patch-backups-ep4-runtime-recovery');
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, `validate.cjs.before-budget-validator-${stamp}.bak`);
fs.copyFileSync(validatePath, backupPath);

const tempPath = `${validatePath}.patch-tmp.cjs`;
fs.writeFileSync(tempPath, updated, 'utf8');
const syntax = spawnSync(process.execPath, ['--check', tempPath], { encoding: 'utf8' });
if (syntax.status !== 0) {
  fs.rmSync(tempPath, { force: true });
  fail(`A validação sintática do arquivo atualizado falhou: ${syntax.stderr || syntax.stdout}`);
}
fs.renameSync(tempPath, validatePath);

console.log(JSON.stringify({
  updated: true,
  file: 'scripts/validate.cjs',
  backup: path.relative(root, backupPath),
  sha256: crypto.createHash('sha256').update(fs.readFileSync(validatePath)).digest('hex'),
  checksUpdated: replacements.length,
  expectedRuntimeBudget: { maxToolRounds: 20, maxToolCalls: 60, maxTurnMs: 720000 },
  dataDirectoryTouched: false
}, null, 2));
