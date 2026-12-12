'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { SkillEngine } = require('../electron/skill-engine.cjs')

const manifest = (id = 'custom-demo', version = '1.0.0') => ({
  contractVersion: 1, id, name: 'Custom Demo', version,
  description: 'A custom skill used to test the management lifecycle.',
  entrypoint: 'SKILL.md', capabilities: ['content-analysis'], permissions: [],
  compatibility: { minAppVersion: '0.9.55' }
})
const markdown = (name = 'Custom Demo', description = 'A custom skill used to test the management lifecycle.', version = '1.0.0') =>
  `---\nid: custom-demo\nname: "${name}"\nversion: "${version}"\nspecialty: general\ndescription: "${description}"\n---\n# ${name}\n\nInstructions.`

async function run() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-skill-management-'))
  try {
    const engine = new SkillEngine({ rootDirectory: root })
    const created = await engine.create({ manifest: manifest(), markdown: markdown() })
    assert.deepEqual(created, { created: true, id: 'custom-demo', status: 'active' })
    assert.equal((await engine.load('custom-demo')).name, 'Custom Demo')
    assert.equal((await engine.listManaged()).length, 1)
    await assert.rejects(() => engine.create({ manifest: manifest(), markdown: markdown() }), /Já existe/)
    await assert.rejects(() => engine.create({ manifest: manifest('../escape'), markdown: markdown() }), /Manifesto inválido/)
    const updated = await engine.update('custom-demo', { manifest: manifest('custom-demo', '1.1.0'), markdown: markdown('Custom Demo', 'A custom skill used to test the management lifecycle.', '1.1.0') })
    assert.equal(updated.version, '1.1.0')
    assert.equal((await engine.load('custom-demo')).version, '1.1.0')
    assert.equal((await engine.setEnabled('custom-demo', false)).status, 'disabled')
    assert.equal(await engine.load('custom-demo'), null)
    assert.equal((await engine.listManaged())[0].status, 'disabled')
    assert.equal((await engine.setEnabled('custom-demo', true)).status, 'active')
    assert.ok(await engine.load('custom-demo'))
    assert.equal((await engine.remove('custom-demo')).deleted, true)
    assert.equal((await engine.listManaged()).length, 0)
    console.log('Skill management: create, install storage, validation, update, enable/disable, discovery and delete: PASS')
  } finally { await fs.rm(root, { recursive: true, force: true }) }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
