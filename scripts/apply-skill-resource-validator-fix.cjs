'use strict'

const fs = require('node:fs')
const path = require('node:path')

const target = path.resolve(process.cwd(), 'scripts/validate.cjs')
if (!fs.existsSync(target)) {
  console.error('ERRO: scripts/validate.cjs não foi encontrado. Execute este script na raiz do ARISE CODE.')
  process.exit(1)
}

const original = fs.readFileSync(target, 'utf8')
const oldLine = "if (!main.includes(\"require('./skill-engine.cjs')\") || !main.includes('skillEngine.discover()') || !main.includes('skillEngine.readResource')) throw new Error('Dynamic Skill Engine integration missing')"
const newLine = "if (!main.includes(\"require('./skill-engine.cjs')\") || !main.includes('skillEngine.discover()') || (!main.includes('skillEngine.readResource') && !main.includes(')).readResource(activeSkill.id, relativePath)'))) throw new Error('Dynamic Skill Engine integration missing')"

if (original.includes(newLine)) {
  console.log('OK: a correção do validador já está aplicada. Nenhum arquivo foi alterado.')
  process.exit(0)
}

const occurrences = original.split(oldLine).length - 1
if (occurrences !== 1) {
  console.error(`ERRO: esperado encontrar exatamente 1 condição antiga; encontradas: ${occurrences}. Nenhum arquivo foi alterado.`)
  process.exit(1)
}

const backup = `${target}.before-skill-resource-fix.bak`
if (fs.existsSync(backup)) {
  console.error(`ERRO: o backup já existe (${path.basename(backup)}). Nenhum arquivo foi alterado para evitar sobrescrevê-lo.`)
  process.exit(1)
}

fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL)
fs.writeFileSync(target, original.replace(oldLine, newLine), 'utf8')
console.log('OK: scripts/validate.cjs corrigido.')
console.log(`Backup preservado em: ${path.relative(process.cwd(), backup)}`)
console.log('A implementação do main.cjs e do Skill Engine não foi modificada.')
