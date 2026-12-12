'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const Module = require('node:module')

async function main() {
  const root = path.resolve(__dirname, '..')
  const mainSource = await fs.readFile(path.join(root, 'electron/main.cjs'), 'utf8')
  const preload = await fs.readFile(path.join(root, 'electron/preload.cjs'), 'utf8')
  const app = await fs.readFile(path.join(root, 'src/App.tsx'), 'utf8')

  assert.match(mainSource, /const tools = mode === 'chat' \? \[\] :/,
    'CHAT must not receive CODE project/Skill function tools')
  assert.match(mainSource, /const instructions = mode === 'chat' \? \[/,
    'CHAT must receive its own conversational system instructions')
  assert.match(mainSource, /O CHAT não é o ambiente de desenvolvimento[\s\S]*Não peça seleção de Skill/,
    'CHAT instructions must explicitly prohibit Skill selection and CODE procedures')
  assert.match(mainSource, /if \(mode === 'chat'\) \{[\s\S]*type: 'web_search'[\s\S]*type: 'image_generation'/,
    'CHAT must retain native OpenAI web and image tools when enabled')
  assert.match(mainSource, /if \(Array\.isArray\(item\.attachments\)\) message\.attachments =/,
    'Session persistence must retain message attachments')
  assert.match(mainSource, /attachments:import-paths/,
    'Dropped attachments must have a registered IPC handler')
  assert.match(mainSource, /localLibrary\.importPaths\(\[target\], ''\)/,
    'Generated images must be copied into the Library root')
  assert.match(mainSource, /localLibrary\.importPaths\(sourcePaths, ''\)/,
    'Picked user attachments must be copied into the Library root')
  assert.match(app, /Novo chat/,
    'CHAT action must be named Novo chat')
  assert.match(app, /type ProjectSession = \{ id: string; projectId\?: string;/,
    'Chat history entries must retain their owning project for legacy navigation')
  assert.match(app, /const activeChatSession = workMode === 'chat' \? projectSessions\.find/,
    'Replies in an old chat must continue saving to its original session project')
  const chatNav = app.match(/const navItems:[\s\S]*?\n\]/)?.[0] || ''
  assert.doesNotMatch(chatNav, /label: 'Projetos'/,
    'Projects navigation must not be part of the normal CHAT navigation')
  assert.match(preload, /library: \{ list:/,
    'Existing Library API must remain exposed')

  // Exercise the real local-library importer with a temporary userData directory.
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-chat-library-'))
  const sourceDir = path.join(temp, 'source')
  const userData = path.join(temp, 'userData')
  await fs.mkdir(sourceDir, { recursive: true })
  await fs.mkdir(userData, { recursive: true })
  const source = path.join(sourceDir, 'generated-test.png')
  const bytes = Buffer.from('fake-png-content-for-copy-test')
  await fs.writeFile(source, bytes)
  const originalLoad = Module._load
  Module._load = function(request, parent, isMain) {
    if (request === 'electron') return { app: { getPath: name => name === 'userData' ? userData : temp }, dialog: {}, shell: { openPath: async () => '' } }
    return originalLoad.call(this, request, parent, isMain)
  }
  try {
    const libraryPath = path.join(root, 'electron/local-library.cjs')
    delete require.cache[libraryPath]
    const library = require(libraryPath)
    const imported = await library.importPaths([source], '')
    assert.equal(imported.length, 1, 'one generated file should be imported')
    const stored = path.join(userData, 'library', imported[0].path)
    assert.deepEqual(await fs.readFile(stored), bytes, 'Library copy must preserve exact bytes')
    const listed = await library.list(path.posix.dirname(imported[0].path) === '.' ? '' : path.posix.dirname(imported[0].path)) // v70s: arquivos vão para pastas por tipo
    assert.ok(listed.some(item => item.path === imported[0].path), 'saved file must appear in Library listing')
    console.log('CHAT/CODE separation, attachment persistence and Library auto-save: PASS')
  } finally {
    Module._load = originalLoad
    await fs.rm(temp, { recursive: true, force: true })
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
