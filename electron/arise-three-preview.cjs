const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')
const { pathToFileURL } = require('node:url')
const { session } = require('electron')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

function safeRelative(value, label) {
  const rel = String(value || '').replace(/\\/g, '/').trim()
  if (!rel || rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(`${label}: caminho relativo inválido.`)
  }
  return rel
}

async function findThreeModule({ projectRoot, appPath }) {
  const candidates = [
    path.join(projectRoot, 'node_modules', 'three', 'build', 'three.module.js'),
    path.join(appPath, 'node_modules', 'three', 'build', 'three.module.js'),
    path.join(appPath, 'ARISE-THREE-FRAME-RECONSTRUCTION-V2', 'node_modules', 'three', 'build', 'three.module.js'),
    path.join(appPath, 'resources', 'app', 'ARISE-THREE-FRAME-RECONSTRUCTION-V2', 'node_modules', 'three', 'build', 'three.module.js'),
  ]
  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate)
      if (stat.isFile()) return candidate
    } catch {}
  }
  return null
}

function injectImportMap(html, threeUrl, addonsUrl) {
  const importMap = `<script type="importmap">{"imports":{"three":${JSON.stringify(threeUrl)},"three/addons/":${JSON.stringify(addonsUrl)}}}</script>`
  if (/<script\s+type=["']importmap["']/i.test(html)) {
    return html.replace(/<script\s+type=["']importmap["'][^>]*>[\s\S]*?<\/script>/i, importMap)
  }
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, match => `${match}\n${importMap}`)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, match => `${match}\n<head>${importMap}</head>`)
  return `<!doctype html><html><head>${importMap}</head><body>${html}</body></html>`
}

function injectPreviewCsp(html) {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'self'">`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, match => `${match}\n${csp}`)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, match => `${match}\n<head>${csp}</head>`)
  return `<!doctype html><html><head>${csp}</head><body>${html}</body></html>`
}

async function renderAriseThreePreview({
  BrowserWindow, electronSession = session, appPath, projectId, input, safeProjectPath, assertNoSymlinkPath
}) {
  const htmlPath = safeRelative(input?.htmlPath, 'HTML')
  const outputPath = safeRelative(input?.outputPath || 'threejs/renders/preview-001.png', 'PNG')
  if (path.extname(htmlPath).toLowerCase() !== '.html') throw new Error('htmlPath precisa apontar para um arquivo .html.')
  if (path.extname(outputPath).toLowerCase() !== '.png') throw new Error('outputPath precisa terminar em .png.')
  const width = Math.max(320, Math.min(1920, Math.round(Number(input?.width) || 1080)))
  const height = Math.max(320, Math.min(1920, Math.round(Number(input?.height) || 1080)))
  const { base, target: htmlTarget } = safeProjectPath(projectId, htmlPath)
  await assertNoSymlinkPath(base, htmlTarget)
  const htmlStat = await fs.stat(htmlTarget)
  if (!htmlStat.isFile() || htmlStat.size > 200000) throw new Error('HTML ausente, inválido ou acima de 200 KB.')
  const htmlSource = await fs.readFile(htmlTarget, 'utf8')
  if (!htmlSource.includes('__ARISE_THREE_READY__')) throw new Error('O HTML precisa sinalizar window.__ARISE_THREE_READY__ = true após a primeira renderização.')
  const threeModule = await findThreeModule({ projectRoot: base, appPath })
  if (!threeModule) {
    return { success: false, code: 'three_dependency_missing', error: 'Three.js local não encontrado. Instale a dependência Three.js na missão ARISE THREE ou no projeto; não foi usada CDN.' }
  }
  const { target: outputTarget } = safeProjectPath(projectId, outputPath)
  await assertNoSymlinkPath(base, outputTarget)
  await fs.mkdir(path.dirname(outputTarget), { recursive: true })
  await assertNoSymlinkPath(base, outputTarget)

  const token = crypto.randomBytes(8).toString('hex')
  const previewSession = electronSession.fromPartition(`arise-three-preview-${token}`)
  const threeRoot = path.dirname(path.dirname(threeModule))
  const threeUrl = `arise-three-preview://project/${encodeURIComponent(projectId)}/__three__/three.module.js`
  const addonsUrl = `arise-three-preview://project/${encodeURIComponent(projectId)}/__three__/addons/`
  const previewHtml = injectPreviewCsp(injectImportMap(htmlSource, threeUrl, addonsUrl))
  previewSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_details, callback) => callback({ cancel: true })
  )
  await previewSession.protocol.handle('arise-three-preview', async request => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'project' || request.method !== 'GET') return new Response('Not found', { status: 404 })
      const segments = decodeURIComponent(url.pathname).split('/').filter(Boolean)
      if (!segments.length || segments[0] !== String(projectId)) return new Response('Not found', { status: 404 })
      segments.shift()
      let target
      if (segments[0] === '__three__') {
        segments.shift()
        if (segments.length === 1 && segments[0] === 'three.module.js') target = threeModule
        else if (segments[0] === 'addons') {
          segments.shift()
          const rel = safeRelative(segments.join('/'), 'Addon Three.js')
          target = path.resolve(threeRoot, 'examples', 'jsm', rel)
          const addonRoot = path.resolve(threeRoot, 'examples', 'jsm')
          if (target !== addonRoot && !target.startsWith(addonRoot + path.sep)) return new Response('Forbidden', { status: 403 })
        } else return new Response('Not found', { status: 404 })
      } else {
        const rel = safeRelative(segments.join('/'), 'Projeto')
        const resolved = safeProjectPath(projectId, rel)
        await assertNoSymlinkPath(resolved.base, resolved.target)
        target = resolved.target
      }
      const stat = await fs.stat(target)
      if (!stat.isFile() || stat.size > 50000000) return new Response('Not found', { status: 404 })
      const extension = path.extname(target).toLowerCase()
      const mime = MIME[extension]
      if (!mime) return new Response('Unsupported media type', { status: 415 })
      const bytes = target === htmlTarget ? Buffer.from(previewHtml, 'utf8') : await fs.readFile(target)
      const headers = new Headers({
        'Content-Type': mime,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Access-Control-Allow-Origin': 'arise-three-preview://project',
      })
      return new Response(bytes, { status: 200, headers })
    } catch (error) {
      return new Response(String(error?.message || 'Preview request failed').slice(0, 500), { status: 404 })
    }
  })

  const window = new BrowserWindow({
    width, height, useContentSize: true, show: false, backgroundColor: '#101014',
    webPreferences: {
      session: previewSession, contextIsolation: true, nodeIntegration: false,
      sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
    }
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('arise-three-preview://project/')) event.preventDefault()
  })
  let saved = false
  try {
    const htmlUrl = `arise-three-preview://project/${encodeURIComponent(projectId)}/${htmlPath.split('/').map(encodeURIComponent).join('/')}`
    await window.loadURL(htmlUrl)
    const deadline = Date.now() + 30000
    let state = null
    while (Date.now() < deadline) {
      if (window.isDestroyed()) throw new Error('A janela de preview foi encerrada inesperadamente.')
      state = await window.webContents.executeJavaScript(`({
        ready: window.__ARISE_THREE_READY__ === true,
        error: window.__ARISE_THREE_ERROR__ || window.__ARISE_THREE_RENDER_ERROR__ || null,
        stage: window.__ARISE_THREE_STAGE__ || null,
        width: window.innerWidth, height: window.innerHeight
      })`).catch(error => ({ error: error.message }))
      if (state?.error) throw new Error(`Erro no modelo: ${String(state.error).slice(0, 2500)}`)
      if (state?.ready) break
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    if (!state?.ready) throw new Error(`Preview não sinalizou pronto em 30 segundos. Etapa: ${state?.stage || 'desconhecida'}.`)
    await new Promise(resolve => setTimeout(resolve, 250))
    const image = await window.webContents.capturePage({ x: 0, y: 0, width, height })
    const png = image.toPNG()
    if (png.length < 100 || !png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      throw new Error('O renderizador não retornou um PNG válido.')
    }
    await fs.writeFile(outputTarget, png)
    saved = true
    return {
      success: true, htmlPath, outputPath, width, height, bytes: png.length,
      sha256: crypto.createHash('sha256').update(png).digest('hex'),
      threeModule: path.relative(base, threeModule).replace(/\\/g, '/'),
      visualDelivery: 'ready_for_model_review'
    }
  } finally {
    if (!window.isDestroyed()) window.destroy()
    try { previewSession.protocol.unhandle('arise-three-preview') } catch {}
    await previewSession.clearStorageData().catch(() => {})
    if (!saved) await fs.rm(outputTarget, { force: true }).catch(() => {})
  }
}

module.exports = { renderAriseThreePreview, injectImportMap, injectPreviewCsp, safeRelative }
