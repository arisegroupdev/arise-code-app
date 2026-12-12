'use strict'

const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo',
  '.pdf': 'application/pdf', '.txt': 'text/plain', '.md': 'text/markdown', '.json': 'application/json', '.csv': 'text/csv', '.tsv': 'text/tab-separated-values', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.rtf': 'application/rtf', '.odt': 'application/vnd.oasis.opendocument.text', '.ppt': 'application/vnd.ms-powerpoint', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}
const MEDIA_EXTENSIONS = new Set(Object.keys(MIME))
const MAX_FILE_BYTES = 200 * 1024 * 1024
const MAX_TOTAL_BYTES = 500 * 1024 * 1024
const MAX_FILES = 20

function classify(ext) {
  if (ext.startsWith('.')) {
    if (ext.startsWith('.png') || ['.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)) return 'image'
    if (['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'].includes(ext)) return 'audio'
    if (['.mp4', '.mov', '.webm', '.mkv', '.avi'].includes(ext)) return 'video'
    return 'document'
  }
  return 'document'
}

function safeName(value) {
  return path.basename(String(value || 'arquivo')).normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 90) || 'arquivo'
}

function createMediaAttachmentService({ projectRoot, safeProjectPath, assertNoSymlinkPath }) {
  async function importFiles(projectId, sourcePaths) {
    const sources = Array.isArray(sourcePaths) ? sourcePaths.slice(0, MAX_FILES) : []
    if (!sources.length) return []
    const root = projectRoot(projectId)
    const destination = path.join(root, 'attachments', 'inbox')
    await fs.mkdir(destination, { recursive: true })
    let total = 0
    const imported = []
    for (const sourceValue of sources) {
      const source = path.resolve(String(sourceValue || ''))
      const stat = await fs.stat(source)
      if (!stat.isFile()) throw new Error('Um dos anexos selecionados não é um arquivo regular.')
      const ext = path.extname(source).toLowerCase()
      if (!MEDIA_EXTENSIONS.has(ext)) throw new Error(`Formato de anexo não suportado: ${ext || '(sem extensão)'}.`)
      if (stat.size <= 0 || stat.size > MAX_FILE_BYTES) throw new Error(`O arquivo ${path.basename(source)} está vazio ou ultrapassa 200 MB.`)
      total += stat.size
      if (total > MAX_TOTAL_BYTES) throw new Error('O conjunto de anexos ultrapassa 500 MB.')
      const id = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}`
      const name = safeName(path.basename(source))
      const filename = `${id}-${name}`
      const target = path.join(destination, filename)
      await fs.copyFile(source, target, require('node:fs').constants.COPYFILE_EXCL)
      const relativePath = path.relative(root, target).split(path.sep).join('/')
      imported.push({ id, name, path: relativePath, mimeType: MIME[ext], mediaType: classify(ext), size: stat.size, importedAt: new Date().toISOString() })
    }
    return imported
  }

  async function list(projectId) {
    const root = projectRoot(projectId)
    const roots = ['attachments/inbox', 'video-production/animated-shorts/out', 'video-production/animated-shorts/public', 'video-production/animated-shorts/episodes']
    const entries = []
    async function walk(relative, depth) {
      if (depth > 7 || entries.length >= 500) return
      const absolute = path.join(root, relative)
      let children
      try { children = await fs.readdir(absolute, { withFileTypes: true }) } catch (error) { if (error.code === 'ENOENT') return; throw error }
      for (const child of children) {
        if (entries.length >= 500) break
        const rel = `${relative}/${child.name}`.replace(/\\/g, '/')
        const full = path.join(root, rel)
        const stat = await fs.lstat(full)
        if (stat.isSymbolicLink()) continue
        if (child.isDirectory()) await walk(rel, depth + 1)
        else if (child.isFile() && MEDIA_EXTENSIONS.has(path.extname(child.name).toLowerCase())) entries.push({ path: rel, name: child.name, size: stat.size, mimeType: MIME[path.extname(child.name).toLowerCase()], mediaType: classify(path.extname(child.name).toLowerCase()), modifiedAt: stat.mtime.toISOString() })
      }
    }
    for (const relative of roots) await walk(relative, 0)
    return { projectId, count: entries.length, entries }
  }

  async function inspect(projectId, relativePath) {
    const { base, target } = safeProjectPath(projectId, relativePath)
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target)
    if (!stat.isFile()) throw new Error('O caminho não aponta para um arquivo.')
    const ext = path.extname(target).toLowerCase()
    if (!MEDIA_EXTENSIONS.has(ext)) throw new Error('Formato não reconhecido como mídia ou documento suportado.')
    const result = { path: path.relative(base, target).split(path.sep).join('/'), name: path.basename(target), size: stat.size, mimeType: MIME[ext], mediaType: classify(ext), modifiedAt: stat.mtime.toISOString() }
    if (['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.mp4', '.mov', '.webm', '.mkv', '.avi'].includes(ext)) {
      const metadata = await new Promise(resolve => {
        let stdout = ''
        const child = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_type,codec_name,width,height,sample_rate,channels,r_frame_rate', '-of', 'json', target], { windowsHide: true, shell: false })
        const timer = setTimeout(() => { child.kill(); resolve(null) }, 15000)
        child.stdout.on('data', chunk => { if (stdout.length < 100000) stdout += chunk.toString() })
        child.on('error', () => { clearTimeout(timer); resolve(null) })
        child.on('close', code => { clearTimeout(timer); if (code !== 0) return resolve(null); try { resolve(JSON.parse(stdout)) } catch { resolve(null) } })
      })
      result.probe = metadata
      result.probeAvailable = Boolean(metadata)
    }
    return result
  }

  return { importFiles, list, inspect }
}

module.exports = { createMediaAttachmentService, MIME, classify }
