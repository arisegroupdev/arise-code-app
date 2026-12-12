const fs = require('node:fs');
const assert = require('node:assert/strict');
const app = fs.readFileSync('src/App.tsx', 'utf8');
assert.match(app, /async function openProject\(id: string\)[\s\S]*?target\?\.mode === 'code'[\s\S]*?setWorkMode\('chat'\)/, 'Project opening must route by its persisted mode');
assert.match(app, /function openCodeProject\(id: string\)[\s\S]*?setWorkMode\('code'\)[\s\S]*?setCodeMessages\(readStorage<Message\[]>\(`arise\.codeMessages\.\$\{id\}`, \[\]\)\)/, 'CODE project must restore its own persisted conversation');
assert.match(app, /async function openProjectSession\(session: ProjectSession\)[\s\S]*?sessions\.list\(sessionProjectId\)[\s\S]*?find\(item => item\.id === session\.id\)[\s\S]*?setMessages\(Array\.isArray\(latest\.messages\) \? latest\.messages : \[\]\)/, 'CHAT session must be reloaded by exact ID before opening');
assert.match(app, /project\.mode === 'code'\) openCodeProject\(project\.id\); else void openProject\(project\.id\)/, 'Global project search must open in the correct workspace');
console.log('Project/session navigation regression tests: PASS');
