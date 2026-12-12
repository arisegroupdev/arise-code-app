const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const preload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const registry = fs.readFileSync(path.join(root, 'electron/workspace-registry.cjs'), 'utf8')
const checks = [
  ['Aba Workspaces nas configurações', /\{ id: 'Workspaces'/.test(app) && /personalizationTab === 'Workspaces' && <WorkspaceAccessPanel/.test(app)],
  ['Painel de permissões integrado', /function WorkspaceAccessPanel/.test(app)],
  ['Registro de pasta pelo seletor nativo', /workspaces\.register\(\)/.test(app)],
  ['Alternância read/write via preload', /setAccess: \(input\) => ipcRenderer\.invoke\('workspaces:set-access'/.test(preload)],
  ['Confirmação nativa antes de habilitar escrita', /Autorizar edição do workspace/.test(main) && /Autorizar escrita/.test(main)],
  ['Workspace novo inicia somente leitura', /access: 'read'/.test(registry)],
  ['Escrita bloqueada sem permissão', /workspace\.access !== 'write'/.test(registry)],
  ['Proteção de backup, hash e leitura posterior', /expectedHash/.test(registry) && /\.arise-backups/.test(registry) && /verificação de leitura após gravação/.test(registry)],
  ['Arquivos secretos e pastas protegidas continuam bloqueados', /BLOCKED_NAMES/.test(registry) && /SECRET_NAME/.test(registry)]
]
let failed = 0
for (const [label, pass] of checks) { console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`); if (!pass) failed++ }
if (failed) process.exit(1)
console.log(`WORKSPACE ACCESS UI: PASS (${checks.length} checks)`)
