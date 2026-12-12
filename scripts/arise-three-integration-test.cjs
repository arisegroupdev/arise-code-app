const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { SkillEngine } = require('../electron/skill-engine.cjs')

async function main() {
  const skillsRoot = path.join(__dirname, '..', 'skills')
  const engine = new SkillEngine({ rootDirectory: skillsRoot })
  const skill = await engine.load('img2threejs')
  assert.ok(skill, 'img2threejs skill must load')
  assert.ok(Buffer.byteLength(skill.content, 'utf8') < 24000, 'skill router must fit the SkillEngine prompt limit')
  assert.match(skill.content, /ARISE THREE workflow/)
  const resources = await engine.listResources('img2threejs')
  assert.ok(resources.some(item => item.path === 'forge/next.py'), 'workflow state gate must be bundled')
  assert.ok(resources.some(item => item.path === 'grimoire/intake/image_analysis.md'), 'image analysis contract must be bundled')
  assert.ok(resources.some(item => item.path === 'docs/UPSTREAM-SKILL.md'), 'original upstream skill must be preserved')

  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.tsx'), 'utf8')
  assert.match(app, /THREE<\/button>/)
  assert.match(app, /toolMode: 'arise-three'/)
  assert.match(app, /arise\.threeMessages\./)

  const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8')
  assert.match(main, /payload\?\.toolMode === 'arise-three'/)
  assert.match(main, /name: 'run_arise_three_preview'/)
  assert.match(main, /visualDelivery: 'sent_to_model'/)

  const preview = fs.readFileSync(path.join(__dirname, '..', 'electron', 'arise-three-preview.cjs'), 'utf8')
  assert.match(preview, /type="importmap"/)
  assert.match(preview, /__ARISE_THREE_READY__/)
  assert.match(preview, /http:\/\/\*\/\*.*https:\/\/\*\/\*/s)
  assert.match(preview, /webSecurity: true/)
  assert.match(preview, /arise-three-preview:\/\/project/)
  console.log('ARISE THREE img2threejs integration: PASS')
}

main().catch(error => { console.error(error); process.exit(1) })
