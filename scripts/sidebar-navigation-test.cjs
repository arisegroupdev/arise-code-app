const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8')
const checks = [
  ['CHAT sidebar renders its own projects and conversations only', app.includes("{sidebarOpen && (workMode === 'chat' ? <>") && app.includes('visibleModeProjects.slice(0, sidebarVisibleCount).map') && app.includes('projectSessions.slice(0, sidebarVisibleCount).map')],
  ['CODE project rows open and restore project messages', app.includes('function openCodeProject(id: string)') && app.includes('open={() => openCodeProject(p.id)}')],
  ['Unclassified projects are not rendered in the sidebar', !app.slice(app.indexOf('sidebar-scroll-area'), app.indexOf('sidebar-bottom')).includes('unassignedProjects') && /Projetos a classificar/i.test(app)],
  ['Project and conversation history is not truncated to eight sidebar items', !app.includes('projectSessions.slice(0, 8)') && !app.includes('modeProjects.slice(0, 8)')],
  ['Sidebar has independent vertical scrolling', app.includes('sidebar-scroll-area') && css.includes('.sidebar-scroll-area{flex:1;min-height:0;overflow-y:auto')],
  ['Application startup starts a fresh CHAT instead of reopening latest session', app.includes('// Inicialização: abrir um rascunho novo no CHAT') && app.includes("setActiveSessionId('')") && app.includes("setMessages([{ role: 'assistant', text: 'Oi! Eu sou a Miku")],
  ['Project rows retain compact three-dot action menu', app.includes('<details className="project-sidebar-menu">') && app.includes('<MoreHorizontal size={14}/>')]
]
let failed = 0
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed++ }
if (failed) process.exitCode = 1
