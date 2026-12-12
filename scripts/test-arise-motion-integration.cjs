const fs = require('fs')
const path = require('path')
const root = process.cwd()
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const checks = [
  ['MOTION page route', /page === 'motion' \? <AriseMotionScreen/.test(app)],
  ['MOTION topbar button', /MOTION<\/button>/.test(app)],
  ['MOTION component import', /import AriseMotionScreen from '\.\/AriseMotionScreen'/.test(app)],
  ['Mika asset', fs.existsSync(path.join(root, 'public/mika-canonical.png'))],
  ['MOTION component', fs.existsSync(path.join(root, 'src/AriseMotionScreen.tsx'))],
  ['MOTION CSS', fs.existsSync(path.join(root, 'src/motion.css'))]
]
let failed = false
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`)
  if (!ok) failed = true
}
if (failed) process.exit(1)
console.log('ARISE MOTION integration static test: PASS')
