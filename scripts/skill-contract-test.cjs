'use strict'
const assert = require('node:assert/strict')
const { validateSkillManifest, ALLOWED_PERMISSIONS } = require('../electron/skill-contract.cjs')

const validManifest = {
  contractVersion: 1,
  id: 'sample-skill',
  name: 'Sample Skill',
  version: '1.0.0',
  description: 'A valid sample skill for contract testing.',
  entrypoint: 'SKILL.md',
  capabilities: ['content-analysis', 'story-planning'],
  permissions: [],
  compatibility: { minAppVersion: '0.9.55' }
}

assert.deepEqual(validateSkillManifest(validManifest), { valid: true, errors: [] })
assert.equal(validateSkillManifest(null).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, id: '../escape' }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, version: 'v1' }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, entrypoint: '../outside/SKILL.md' }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, entrypoint: 'C:\\temp\\SKILL.md' }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, entrypoint: 'scripts/run.js' }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, capabilities: ['valid', 'valid'] }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, permissions: ['scripts.execute', 'scripts.execute'] }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, permissions: ['system.root'] }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, compatibility: { minAppVersion: 'latest' } }).valid, false)
assert.equal(validateSkillManifest({ ...validManifest, permissions: ['project.read', 'media.analyze'] }).valid, true)
assert.ok(ALLOWED_PERMISSIONS.includes('scripts.execute'))
assert.ok(!ALLOWED_PERMISSIONS.includes('system.root'))

console.log('Skill Contract V1: valid manifest, identity, SemVer, safe paths, capabilities, permissions and compatibility: PASS')
