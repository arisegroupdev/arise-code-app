'use strict'
const assert = require('node:assert/strict')
const { setProjectSkill } = require('../electron/project-skill-selection.cjs')
const projects = [
  { id: 'p1', name: 'Projeto A', selectedSkillId: '' },
  { id: 'p2', name: 'Projeto B', selectedSkillId: 'general' }
]
const next = setProjectSkill(projects, 'p1', 'animated-shorts', ['general', 'animated-shorts'])
assert.equal(next[0].selectedSkillId, 'animated-shorts')
assert.equal(next[1].selectedSkillId, 'general')
assert.equal(projects[0].selectedSkillId, '')
assert.throws(() => setProjectSkill(projects, 'p1', 'missing-skill', ['general']), /não encontrada/)
assert.throws(() => setProjectSkill(projects, 'missing-project', 'general', ['general']), /Projeto atual não encontrado/)
console.log('Project Skill selection tests: PASS')
console.log('Explicit selection, per-project isolation, immutability and invalid-selection guards: PASS')
