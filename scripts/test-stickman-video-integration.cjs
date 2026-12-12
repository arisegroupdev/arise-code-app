'use strict'
const fs = require('node:fs')
const path = require('node:path')
const root = process.cwd()
const checks = [
  ['engine adapter', 'electron/stickman-video-tool.cjs'],
  ['MOTION screen', 'src/AriseMotionScreen.tsx'],
  ['MOTION styles', 'src/motion.css']
]
let failed = false
for (const [label, relative] of checks) {
  const file = path.join(root, relative)
  const ok = fs.existsSync(file)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${relative}`)
  failed ||= !ok
}
const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const preload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const types = fs.readFileSync(path.join(root, 'src/vite-env.d.ts'), 'utf8')
const ui = fs.readFileSync(path.join(root, 'src/AriseMotionScreen.tsx'), 'utf8')
const assertions = [
  ['main imports and creates tool', main.includes("require('./stickman-video-tool.cjs')") && main.includes('new StickmanVideoTool(')],
  ['IPC status/install/demo handlers', main.includes("'stickman-video:status'") && main.includes("'stickman-video:install'") && main.includes("'stickman-video:demo'")],
  ['preload API exposed', preload.includes('stickmanVideo: {') && preload.includes("invoke('stickman-video:demo'")],
  ['MOTION receives active project', app.includes('<AriseMotionScreen projectId={activeProject}')],
  ['TypeScript bridge declared', types.includes('stickmanVideo: {')],
  ['install and demo actions in UI', ui.includes('api.install()') && ui.includes('api.demo(projectId)')]
]
for (const [label, ok] of assertions) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  failed ||= !ok
}
if (failed) process.exitCode = 1
else console.log('Stickman Video Director integration checks passed.')
