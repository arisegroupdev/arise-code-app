'use strict'

const fs = require('node:fs')
const path = require('node:path')

const target = path.resolve(process.cwd(), 'scripts/validate.cjs')
if (!fs.existsSync(target)) {
  console.error('ERRO: scripts/validate.cjs não foi encontrado. Execute este script na raiz do ARISE CODE.')
  process.exit(1)
}

const original = fs.readFileSync(target, 'utf8')
const oldLine = "if (!main.includes(\"name: 'list_skill_resources'\") || !main.includes(\"name: 'read_skill_resource'\") || !main.includes('skillResourceManifest') || !main.includes('skillEngine.readResource(activeSkill.id, relativePath)')) throw new Error('Active Skill resource tools are not integrated into the agent')"
const newLine = "if (!main.includes(\"name: 'list_skill_resources'\") || !main.includes(\"name: 'read_skill_resource'\") || !main.includes('const skillResourceManifest = activeSkillResources') || !main.includes('engineForSkill(activeSkill.id)') || !main.includes('.readResource(activeSkill.id, relativePath)') || !main.includes('.listResources(activeSkill.id)')) throw new Error('Active Skill resource tools are not integrated into the agent')"

if (original.includes(newLine)) {
  console.log('OK: a segunda correção do validador já está aplicada. Nenhum arquivo foi alterado.')
  process.exit(0)
}

const occurrences = original.split(oldLine).length - 1
if (occurrences !== 1) {
  console.error(`ERRO: esperado encontrar exatamente 1 condição antiga; encontradas: ${occurrences}. Nenhum arquivo foi alterado.`)
  process.exit(1)
}

const backup = `${target}.before-skill-resource-fix-2.bak`
if (fs.existsSync(backup)) {
  console.error(`ERRO: o backup já existe (${path.basename(backup)}). Nenhum arquivo foi alterado para evitar sobrescrevê-lo.`)
  process.exit(1)
}

fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL)
fs.writeFileSync(target, original.replace(oldLine, newLine), 'utf8')
console.log('OK: segunda condição de validação corrigida em scripts/validate.cjs.')
console.log(`Backup preservado em: ${path.relative(process.cwd(), backup)}`)
console.log('Nenhum arquivo de implementação foi modificado.')
