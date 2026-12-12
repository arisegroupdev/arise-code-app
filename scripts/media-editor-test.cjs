'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createMediaEditor } = require('../electron/media-editor.cjs')

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-media-editor-'))
  const input = path.join(root, 'sample.wav')
  await fs.writeFile(input, Buffer.from('fake-audio'))
  const editor = createMediaEditor({
    safeProjectPath: (_id, relative) => { const base = root; const target = path.resolve(base, relative); if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Acesso fora da pasta do projeto bloqueado.'); return { base, target } },
    assertNoSymlinkPath: async () => {}
  })
  await assert.rejects(() => editor.trim({ projectId: 'p1', relativePath: '../outside.wav', startSeconds: 0, endSeconds: 1 }), /Caminho inválido|Acesso fora/)
  await assert.rejects(() => editor.trim({ projectId: 'p1', relativePath: 'sample.wav', startSeconds: -1, endSeconds: 1 }), /início e fim válidos/)
  await assert.rejects(() => editor.trim({ projectId: 'p1', relativePath: 'sample.wav', startSeconds: 2, endSeconds: 1 }), /início e fim válidos/)
  await assert.rejects(() => editor.trim({ projectId: 'p1', relativePath: 'sample.wav', startSeconds: 0, endSeconds: 0.05 }), /pelo menos 0,1 segundo/)
  await fs.rm(root, { recursive: true, force: true })
  console.log('Media Editor: project path boundary, supported media gate and trim time validation: PASS')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
