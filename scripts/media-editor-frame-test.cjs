'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createMediaEditor } = require('../electron/media-editor.cjs')

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-frame-extract-'))
  const input = path.join(root, 'sample.mp4')
  const original = Buffer.from('original-video-placeholder')
  await fs.writeFile(input, original)
  await fs.writeFile(path.join(root, 'sample.wav'), Buffer.from('audio-placeholder'))
  const calls = []
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])
  const editor = createMediaEditor({
    safeProjectPath: (_id, relative) => { const base = root; const target = path.resolve(base, relative); if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Acesso fora da pasta do projeto bloqueado.'); return { base, target } },
    assertNoSymlinkPath: async () => {},
    runProcess: async (executable, args) => {
      calls.push({ executable, args })
      if (executable === 'ffprobe') return { stdout: JSON.stringify({ format: { duration: '12' }, streams: [{ codec_type: 'video', width: 1920, height: 1080 }] }), stderr: '' }
      await fs.writeFile(args[args.length - 1], png)
      return { stdout: '', stderr: '' }
    }
  })
  const result = await editor.extractFrame({ projectId: 'p1', relativePath: 'sample.mp4', timestampSeconds: 1, format: 'png' })
  assert.equal(result.success, true)
  assert.equal(result.timestampSeconds, 1)
  assert.equal(result.format, 'png')
  assert.equal(result.originalPreserved, true)
  assert.equal(result.verified, true)
  assert.match(result.output, /^media\/frames\/sample-frame-1s-/)
  assert.equal(calls.filter(call => call.executable === 'ffmpeg').length, 1)
  assert.ok(calls.find(call => call.executable === 'ffmpeg').args.includes('1.000'))
  assert.deepEqual(await fs.readFile(input), original)
  assert.deepEqual(await fs.readFile(path.join(root, result.output)), png)
  await assert.rejects(() => editor.extractFrame({ projectId: 'p1', relativePath: '../outside.mp4', timestampSeconds: 1 }), /Acesso fora/)
  await assert.rejects(() => editor.extractFrame({ projectId: 'p1', relativePath: 'sample.mp4', timestampSeconds: -1 }), /instante válido/)
  await assert.rejects(() => editor.extractFrame({ projectId: 'p1', relativePath: 'sample.mp4', timestampSeconds: 12 }), /precisa ser menor/)
  await assert.rejects(() => editor.extractFrame({ projectId: 'p1', relativePath: 'sample.mp4', timestampSeconds: 1, format: 'gif' }), /Formato de imagem inválido/)
  await assert.rejects(() => editor.extractFrame({ projectId: 'p1', relativePath: 'sample.wav', timestampSeconds: 1 }), /somente arquivos de vídeo/)
  const frameA = path.join(root, 'frame-1s.png'), frameB = path.join(root, 'frame-10s.png')
  await fs.writeFile(frameA, png); await fs.writeFile(frameB, png)
  const sheet = await editor.createContactSheet({ projectId: 'p1', paths: ['frame-1s.png', 'frame-10s.png'], columns: 2 })
  assert.equal(sheet.success, true); assert.equal(sheet.imageCount, 2); assert.equal(sheet.originalsPreserved, true); assert.equal(sheet.verified, true)
  assert.match(sheet.output, /^media\/contact-sheets\/folha-frames-/)
  assert.deepEqual(await fs.readFile(frameA), png); assert.deepEqual(await fs.readFile(frameB), png)
  await assert.rejects(() => editor.createContactSheet({ projectId: 'p1', paths: ['../outside.png'] }), /Acesso fora/)
  await assert.rejects(() => editor.createContactSheet({ projectId: 'p1', paths: ['sample.wav'] }), /Formato não suportado/)
  await fs.rm(root, { recursive: true, force: true })
  console.log('Media Editor: frame extraction and contact sheet composition, PNG validation, path safety and original preservation: PASS')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
