const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { SkillEngine } = require('../electron/skill-engine.cjs')

;(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-skills-'))
  try {
    await fs.mkdir(path.join(root, 'good'), { recursive: true })
    await fs.mkdir(path.join(root, 'broken'), { recursive: true })
    await fs.writeFile(path.join(root, 'catalog.json'), JSON.stringify({ version: 1, skills: [
      { id: 'good-skill', name: 'Nome do catálogo', file: 'good/SKILL.md', description: 'Descrição válida', status: 'active' },
      { id: 'broken-skill', name: 'Skill quebrada', file: 'broken/MISSING.md', description: 'Não deve sumir silenciosamente', status: 'active' }
    ] }))
    await fs.writeFile(path.join(root, 'good/SKILL.md'), '---\nname: nome-interno\ndescription: descrição interna\n---\nConteúdo')
    const engine = new SkillEngine({ rootDirectory: root })
    const report = await engine.diagnose()
    assert.equal(report.entries.length, 1)
    assert.equal(report.entries[0].name, 'Nome do catálogo')
    assert.equal(report.entries[0].metadataName, 'nome-interno')
    assert.equal(report.diagnostics.find(item => item.id === 'good-skill').status, 'ready')
    const broken = report.diagnostics.find(item => item.id === 'broken-skill')
    assert.equal(broken.status, 'error')
    assert.match(broken.reason, /ENOENT|no such file/i)
    assert.deepEqual((await engine.discover()).map(item => item.id), ['good-skill'])
    console.log('Skill diagnostics, catalog display name and explicit failure reporting: PASS')
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
