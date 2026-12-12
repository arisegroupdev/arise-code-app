const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createMediaAttachmentService } = require('../electron/media-attachments.cjs')

async function main() {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-media-test-'))
  const root = path.join(temp, 'projects', 'p1')
  await fs.mkdir(root, { recursive: true })
  const source = path.join(temp, 'sample.png')
  await fs.writeFile(source, Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]))
  const service = createMediaAttachmentService({
    projectRoot: id => path.join(temp, 'projects', id),
    safeProjectPath: (id, relative) => {
      if (id !== 'p1' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) throw new Error('invalid path')
      const base = path.join(temp, 'projects', id)
      const target = path.resolve(base, relative)
      if (target !== base && !target.startsWith(base + path.sep)) throw new Error('outside project')
      return { base, target }
    },
    assertNoSymlinkPath: async () => {}
  })
  try {
    const imported = await service.importFiles('p1', [source])
    assert.equal(imported.length, 1)
    assert.equal(imported[0].mediaType, 'image')
    assert.equal(imported[0].mimeType, 'image/png')
    assert.ok(imported[0].path.startsWith('attachments/inbox/'))
    const listed = await service.list('p1')
    assert.equal(listed.count, 1)
    assert.equal(listed.entries[0].path, imported[0].path)
    const inspected = await service.inspect('p1', imported[0].path)
    assert.equal(inspected.size, 12)
    assert.equal(inspected.mediaType, 'image')
    await assert.rejects(() => service.importFiles('p1', [path.join(temp, 'not-found.mp4')]))
    await assert.rejects(() => service.inspect('p1', '../escape.png'))
    console.log('Media attachments: import, project isolation, listing and inspection PASS')
  } finally { await fs.rm(temp, { recursive: true, force: true }) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
