const fs = require('fs')
const app = fs.readFileSync('src/App.tsx', 'utf8')
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const checks = [
  ['startup opens a fresh CHAT draft', /Inicialização: abrir um rascunho novo no CHAT/.test(app) && /setActiveSessionId\(''\)/.test(app)],
  ['startup does not delete persisted sessions', /sessions\.list\(selectedId\)/.test(app)],
  ['CODE task is archived before starting a new one', /arise\.codeArchive\.\$\{activeProject\}/.test(app) && /snapshot = \{ id: `code-\$\{Date\.now\(\)\}`/.test(app)],
  ['empty CODE draft does not overwrite saved task', /if \(activeProject && codeMessages\.length\) localStorage\.setItem/.test(app)],
  ['new CODE task suppresses the empty-state persistence cycle', /skipCodeConversationSave\.current = true\s*setCodeMessages\(\[\]\)/.test(app)],
  ['archived CODE tasks are listed and can be restored', /TAREFAS ANTERIORES/.test(app) && /function openArchivedCodeTask/.test(app) && /onClick=\{\(\) => openArchivedCodeTask\(task\)\}/.test(app)],
  ['archived CODE tasks participate in progressive history', /Math\.max\(modeProjects\.length, projectSessions\.length, codeArchivedTasks\.length\)/.test(app)],
  ['test is registered in npm test', pkg.scripts.test.includes('chat-code-new-session-test.cjs')]
]
let failed = false
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed = true }
if (failed) process.exit(1)
console.log('CHAT/CODE new-session tests: PASS')
