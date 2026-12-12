const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { renderAriseThreePreview } = require('../electron/arise-three-preview.cjs')

async function main() {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-three-preview-test-'))
  const projectId = 'test-project'
  const projectRoot = path.join(temp, 'project')
  const appPath = path.join(temp, 'app')
  const htmlPath = path.join(projectRoot, 'model.html')
  const threePath = path.join(appPath, 'ARISE-THREE-FRAME-RECONSTRUCTION-V2', 'node_modules', 'three', 'build', 'three.module.js')
  await fs.mkdir(path.dirname(threePath), { recursive: true })
  await fs.mkdir(projectRoot, { recursive: true })
  await fs.writeFile(threePath, 'export const test = true;')
  await fs.writeFile(htmlPath, '<!doctype html><html><head></head><body><script type="module">import * as THREE from "three"; window.__ARISE_THREE_READY__ = true;</script></body></html>')

  const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), Buffer.alloc(256, 1)])
  let protocolHandler = null
  let blockedFilter = null
  let blockCallback = null
  const fakeSession = {
    webRequest: { onBeforeRequest(filter, callback) { blockedFilter = filter; blockCallback = callback } },
    protocol: {
      async handle(_scheme, handler) { protocolHandler = handler },
      unhandle() {}
    },
    async clearStorageData() {}
  }
  const fakeSessions = { fromPartition() { return fakeSession } }
  class FakeWindow {
    constructor() {
      this.destroyed = false
      this.webContents = {
        setWindowOpenHandler() {},
        on() {},
        async executeJavaScript() { return { ready: true, error: null, stage: 'test', width: 640, height: 640 } },
        async capturePage() { return { toPNG: () => png } }
      }
    }
    async loadURL(url) {
      const response = await protocolHandler({ url, method: 'GET' })
      assert.equal(response.status, 200)
      const html = await response.text()
      assert.match(html, /importmap/)
      assert.match(html, /Content-Security-Policy/)
      const threeResponse = await protocolHandler({ url: `arise-three-preview://project/${projectId}/__three__/three.module.js`, method: 'GET' })
      assert.equal(threeResponse.status, 200)
      assert.equal(await threeResponse.text(), 'export const test = true;')
    }
    isDestroyed() { return this.destroyed }
    destroy() { this.destroyed = true }
  }

  const safeProjectPath = (id, rel) => {
    if (id !== projectId || rel.startsWith('/') || rel.split(/[\\/]/).includes('..')) throw new Error('invalid path')
    const target = path.resolve(projectRoot, rel || '.')
    if (!target.startsWith(projectRoot + path.sep) && target !== projectRoot) throw new Error('outside')
    return { base: projectRoot, target }
  }
  const result = await renderAriseThreePreview({
    BrowserWindow: FakeWindow, electronSession: fakeSessions, appPath, projectId,
    input: { htmlPath: 'model.html', outputPath: 'threejs/renders/test.png', width: 640, height: 640 },
    safeProjectPath, assertNoSymlinkPath: async () => {}
  })
  assert.equal(result.success, true)
  assert.equal(result.visualDelivery, 'ready_for_model_review')
  assert.ok((await fs.stat(path.join(projectRoot, result.outputPath))).size > 100)
  assert.ok(blockedFilter.urls.includes('https://*/*'))
  assert.ok(blockedFilter.urls.includes('wss://*/*'))
  let blockedResult = null
  blockCallback({}, result => { blockedResult = result })
  assert.equal(blockedResult.cancel, true)
  console.log('ARISE THREE preview bridge: PASS (mocked Electron; local protocol and PNG path verified)')
  await fs.rm(temp, { recursive: true, force: true })
}

main().catch(error => { console.error(error); process.exit(1) })
