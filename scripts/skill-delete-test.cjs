const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { SkillEngine } = require('../electron/skill-engine.cjs')

async function run() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-skill-delete-'))
  try {
    const skillDir = path.join(root, 'custom-skill')
    await fs.mkdir(skillDir, { recursive: true })
    await fs.writeFile(path.join(skillDir, 'SKILL.md'), '---\nname: Custom\ndescription: Test\n---\nContent', 'utf8')
    await fs.writeFile(path.join(root, 'catalog.json'), JSON.stringify({ version: 1, skills: [{ id: 'custom-skill', name: 'Custom', file: 'custom-skill/SKILL.md' }, { id: 'development', name: 'Development', file: 'development/SKILL.md' }] }, null, 2))
    const engine = new SkillEngine({ rootDirectory: root })
    await assert.rejects(() => engine.remove('development', { protectedIds: ['development'] }), /protegida/)
    await assert.rejects(() => engine.remove('custom-skill', { referencedIds: ['custom-skill'] }), /vinculada/)
    const result = await engine.remove('custom-skill')
    assert.equal(result.deleted, true)
    await assert.rejects(() => fs.access(skillDir), { code: 'ENOENT' })
    const catalog = JSON.parse(await fs.readFile(path.join(root, 'catalog.json'), 'utf8'))
    assert.deepEqual(catalog.skills.map(item => item.id), ['development'])
    console.log('Skill deletion: protected IDs, project references, catalog update and skill-folder removal: PASS')
  } finally { await fs.rm(root, { recursive: true, force: true }) }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
