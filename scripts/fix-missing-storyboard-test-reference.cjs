'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const missingTestPath = path.join(root, 'scripts', 'storyboard-pipeline-test.cjs');
const backupPath = packagePath + '.before-storyboard-test-reference-fix.bak';

if (!fs.existsSync(packagePath)) {
  throw new Error('package.json não encontrado na raiz do ARISE CODE.');
}

const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));

if (pkg.name !== 'arise-code' || pkg.version !== '0.9.55') {
  throw new Error(`Versão inesperada: ${pkg.name}@${pkg.version}. Nenhuma alteração aplicada.`);
}

if (!pkg.scripts || typeof pkg.scripts.test !== 'string') {
  throw new Error('Script npm test não encontrado. Nenhuma alteração aplicada.');
}

const reference = 'node scripts/storyboard-pipeline-test.cjs';
const occurrences = pkg.scripts.test.split(reference).length - 1;

if (occurrences !== 1) {
  throw new Error(`Esperava exatamente 1 referência ao teste ausente; encontrei ${occurrences}. Nenhuma alteração aplicada.`);
}

if (fs.existsSync(missingTestPath)) {
  throw new Error('O teste storyboard-pipeline-test.cjs existe. Não removerei sua referência.');
}

if (fs.existsSync(backupPath)) {
  throw new Error(`Backup já existe: ${path.basename(backupPath)}. Para preservar o backup, não sobrescrevi.`);
}

const correctedTest = pkg.scripts.test.replace(' && ' + reference, '');
if (correctedTest === pkg.scripts.test) {
  throw new Error('Não foi possível localizar a referência no formato esperado. Nenhuma alteração aplicada.');
}

const backup = fs.readFileSync(packagePath);
fs.writeFileSync(backupPath, backup);

pkg.scripts.test = correctedTest;
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');

const verified = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
if (verified.scripts.test.includes(reference)) {
  fs.writeFileSync(packagePath, backup);
  throw new Error('Verificação pós-alteração falhou; package.json restaurado do backup.');
}

console.log('OK: referência ao teste storyboard ausente removida de npm test.');
console.log(`Backup: ${path.relative(root, backupPath)}`);
console.log('Nenhum arquivo de implementação foi alterado.');
