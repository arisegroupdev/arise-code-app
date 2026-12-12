'use strict'

const assert = require('node:assert/strict')
const path = require('node:path')
const { SkillEngine } = require('../electron/skill-engine.cjs')

async function main() {
  const skillsRoot = path.join(__dirname, '..', 'skills')
  const engine = new SkillEngine({ rootDirectory: skillsRoot })

  const diagnosis = await engine.diagnose()
  const ariseStatus = diagnosis.diagnostics.find(item => item.id === 'arise')
  assert.ok(ariseStatus, 'A Skill arise precisa estar registrada no catálogo.')
  assert.equal(ariseStatus.status, 'ready', ariseStatus.reason || 'A Skill arise não está pronta.')

  const animatedStatus = diagnosis.diagnostics.find(item => item.id === 'animated-shorts')
  assert.ok(animatedStatus, 'A entrada animated-shorts deve continuar no catálogo.')

  const skill = await engine.load('arise')
  assert.ok(skill, 'O SkillEngine precisa carregar arise.')
  assert.match(skill.content, /ARISE — Audiovisual Intelligence/)

  const resources = await engine.listResources('arise')
  const expected = [
    'references/audiovisual-bible.md',
    'references/expressions-and-acting.md',
    'references/camera-direction.md',
    'references/scene-direction.md',
    'references/quality-control.md',
    'episodes/av-test-01/story.md',
    'episodes/av-test-01/storyboard.json',
    'episodes/av-test-01/sound-plan.json',
    'episodes/av-test-01/continuity.md'
  ]
  const resourcePaths = new Set(resources.map(item => item.path))
  for (const resourcePath of expected) {
    assert.ok(resourcePaths.has(resourcePath), `Recurso ausente: ${resourcePath}`)
  }

  for (const resourcePath of [
    'episodes/av-test-01/storyboard.json',
    'episodes/av-test-01/sound-plan.json'
  ]) {
    const resource = await engine.readResource('arise', resourcePath)
    assert.doesNotThrow(() => JSON.parse(resource.content), `${resourcePath} deve conter JSON válido.`)
  }

  console.log('Skill ARISE registration test: PASS')
  console.log('ARISE catalog entry: ready')
  console.log('SKILL.md and AV Test 01 resources: loaded')
  console.log('Animated Shorts catalog entry: preserved')
}

main().catch(error => {
  console.error('Skill ARISE registration test: FAIL')
  console.error(error.message || error)
  process.exitCode = 1
})
