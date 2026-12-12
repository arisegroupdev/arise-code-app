const path = require('node:path')
const fs = require('node:fs/promises')
const { app, dialog, shell } = require('electron')
const crypto = require('node:crypto')

const root = () => path.join(app.getPath('userData'), 'library')
const metaFile = () => path.join(root(), '.library-index.json')
const trashRoot = () => path.join(root(), '.trash')
const id = () => crypto.randomUUID()
function safeRelative(value = '') {
  const rel = String(value || '').replace(/\\/g, '/')
  if (rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(part => part === '..' || part === '.trash' || part === '.library-index.json')) throw new Error('Caminho inválido.')
  return rel
}
function target(value = '') { return path.resolve(root(), safeRelative(value)) }
async function assertNoSymlink(value = '') { const rel = safeRelative(value); let current = root(); for (const part of rel.split('/').filter(Boolean)) { current = path.join(current, part); try { const st = await fs.lstat(current); if (st.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos na Biblioteca.') } catch (e) { if (e.code === 'ENOENT') break; throw e } } }
async function readIndex() {
  await fs.mkdir(root(), { recursive: true })
  try { const value = JSON.parse(await fs.readFile(metaFile(), 'utf8')); return Array.isArray(value) ? value : [] }
  catch (e) { if (e.code === 'ENOENT') return []; throw e }
}
async function writeIndex(items) { const tmp = `${metaFile()}.tmp`; await fs.writeFile(tmp, JSON.stringify(items, null, 2)); await fs.rename(tmp, metaFile()) }
async function list(folder = '', view = 'active') {
  const rel = safeRelative(folder); await assertNoSymlink(rel); const base = target(rel); await fs.mkdir(base, { recursive: true })
  const index = await readIndex(); const entries = await fs.readdir(base, { withFileTypes: true }); const out = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const itemPath = [rel, entry.name].filter(Boolean).join('/'); const entryPath = path.join(base, entry.name); const lst = await fs.lstat(entryPath); if (lst.isSymbolicLink()) continue; const stat = lst; const record = index.find(x => x.path === itemPath) || {}
    if (view === 'trash' || record.deletedAt) continue
    out.push({ id: record.id || itemPath, name: entry.name, path: itemPath, type: entry.isDirectory() ? 'folder' : 'file', size: stat.size, modified: stat.mtime.toISOString(), favorite: !!record.favorite, extension: path.extname(entry.name).toLowerCase() })
  }
  return out.sort((a,b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1)
}
async function createFolder(parent, name) { await assertNoSymlink(parent); const clean = String(name || '').trim().replace(/[\\/:*?"<>|]/g, '-'); if (!clean) throw new Error('Nome da pasta obrigatório.'); const dest = path.join(target(parent), clean); await fs.mkdir(dest); const idx = await readIndex(); idx.push({ id: id(), path: [safeRelative(parent), clean].filter(Boolean).join('/'), favorite: false }); await writeIndex(idx); return { created: true } }
async function createNote(parent, name, content = '') { await assertNoSymlink(parent); let clean = String(name || 'Nova nota').trim().replace(/[\\/:*?"<>|]/g, '-'); if (!path.extname(clean)) clean += '.md'; const dest = path.join(target(parent), clean); await fs.writeFile(dest, String(content), { flag: 'wx' }); const idx = await readIndex(); idx.push({ id: id(), path: [safeRelative(parent), clean].filter(Boolean).join('/'), favorite: false }); await writeIndex(idx); return { created: true } }
async function importFiles(parent) { const chosen = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] }); if (chosen.canceled) return { canceled: true, imported: 0 }; await assertNoSymlink(parent); const base = target(parent); let imported = 0; for (const src of chosen.filePaths) { const dest = path.join(base, path.basename(src)); await fs.copyFile(src, dest, require('node:fs').constants.COPYFILE_EXCL); const idx = await readIndex(); idx.push({ id: id(), path: [safeRelative(parent), path.basename(src)].filter(Boolean).join('/'), favorite: false }); await writeIndex(idx); imported++ } return { canceled: false, imported } }

async function createVideoProject(name) {
  const clean = String(name || '').trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ')
  if (!clean) throw new Error('Nome do projeto obrigatório.')
  const base = 'Vídeos'
  await fs.mkdir(target(base), { recursive: true })
  await createFolder(base, clean)
  return { created: true, name: clean, path: `${base}/${clean}` }
}
async function importVideos(projectPath) {
  const rel = safeRelative(projectPath)
  if (!rel.startsWith('Vídeos/')) throw new Error('Selecione um projeto na aba Vídeos.')
  const chosen = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Vídeos', extensions: ['mp4','mov','mkv','webm','avi','m4v','mpeg','mpg'] }] })
  if (chosen.canceled) return { canceled: true, imported: 0 }
  await assertNoSymlink(rel)
  const base = target(rel); await fs.mkdir(base, { recursive: true })
  let imported = 0
  for (const src of chosen.filePaths) {
    if (!['.mp4','.mov','.mkv','.webm','.avi','.m4v','.mpeg','.mpg'].includes(path.extname(src).toLowerCase())) continue
    const dest = path.join(base, path.basename(src))
    await fs.copyFile(src, dest, require('node:fs').constants.COPYFILE_EXCL)
    const idx = await readIndex(); idx.push({ id: id(), path: `${rel}/${path.basename(src)}`, favorite: false }); await writeIndex(idx); imported++
  }
  return { canceled: false, imported }
}


// v70s: ORGANIZAÇÃO — cada arquivo vai sozinho para a pasta do tipo dele; o mesmo conteúdo nunca é salvo duas vezes
const VIDEO_EXT = new Set(['.mp4','.mov','.webm','.mkv','.avi','.m4v'])
const AUDIO_EXT = new Set(['.mp3','.wav','.m4a','.aac','.ogg','.flac'])
const DOC_EXT = new Set(['.pdf','.txt','.md','.doc','.docx','.rtf','.odt','.ppt','.pptx','.xls','.xlsx','.csv','.tsv','.json'])
const IMG_EXT = new Set(['.png','.jpg','.jpeg','.webp','.gif','.bmp'])
function autoFolder(name) {
  const n = String(name || '').toLowerCase(), ext = path.extname(n)
  if (/^miku-generated/.test(n)) return 'Imagens da Miku'
  if (/captura|screenshot/.test(n)) return 'Capturas de tela'
  if (VIDEO_EXT.has(ext)) return 'Vídeos de referência'
  if (AUDIO_EXT.has(ext) || DOC_EXT.has(ext)) return 'Roteiros e áudios'
  if (IMG_EXT.has(ext)) return 'Imagens'
  return 'Outros'
}
// tira o código do começo do nome ("mx8zqgd0-c376918cf6-milla.odt" -> "milla.odt")
const niceName = (name) => String(name || '').replace(/^[a-z0-9]{8}-[a-f0-9]{10}-/i, '') || String(name || '')
async function fileHash(file) { const h = crypto.createHash('sha1'); for await (const chunk of require('node:fs').createReadStream(file)) h.update(chunk); return h.digest('hex') }
async function findByHash(index, hash) {
  for (const r of index) { if (r.hash !== hash || r.deletedAt) continue; if (await fs.stat(target(r.path)).then(s => s.isFile()).catch(() => false)) return r }
  return null
}

async function importPaths(sourcePaths, folder = '') {
  const relFolder0 = safeRelative(folder)
  const index = await readIndex()
  const imported = []
  for (const sourceValue of (Array.isArray(sourcePaths) ? sourcePaths : []).slice(0, 20)) {
    const source = path.resolve(String(sourceValue || ''))
    const stat = await fs.lstat(source)
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Somente arquivos regulares podem ser salvos na Biblioteca.')
    if (stat.size <= 0 || stat.size > 200 * 1024 * 1024) throw new Error('Arquivo vazio ou maior que 200 MB não pode ser salvo na Biblioteca.')
    const ext = path.extname(source).toLowerCase()
    const allowed = new Set(['.png','.jpg','.jpeg','.webp','.gif','.bmp','.mp3','.wav','.m4a','.aac','.ogg','.flac','.mp4','.mov','.webm','.mkv','.avi','.pdf','.txt','.md','.json','.csv','.tsv','.doc','.docx','.rtf','.odt','.ppt','.pptx','.xls','.xlsx'])
    if (!allowed.has(ext)) continue
    // v70s: já existe na Biblioteca (mesmo conteúdo)? não copia de novo
    const hash = await fileHash(source)
    const same = await findByHash(index, hash)
    if (same) { imported.push({ id: same.id, name: path.basename(same.path), path: same.path, size: stat.size, existing: true }); continue }
    const relFolder = relFolder0 || autoFolder(path.basename(source))
    await assertNoSymlink(relFolder)
    const base = target(relFolder)
    await fs.mkdir(base, { recursive: true })
    const clean = niceName(path.basename(source)).replace(/[\\/:*?"<>|]/g, '-').slice(0, 140) || 'arquivo'
    let filename = clean
    let dest = path.join(base, filename)
    if (await fs.stat(dest).then(() => true).catch(() => false)) {
      const parsed = path.parse(clean)
      filename = `${parsed.name}-${crypto.randomBytes(3).toString('hex')}${parsed.ext}`
      dest = path.join(base, filename)
    }
    await fs.copyFile(source, dest, require('node:fs').constants.COPYFILE_EXCL)
    const itemPath = [relFolder, filename].filter(Boolean).join('/')
    const record = { id: id(), path: itemPath, favorite: false, source: 'chat', hash }
    index.push(record)
    imported.push({ id: record.id, name: filename, path: itemPath, size: stat.size })
  }
  if (imported.length) await writeIndex(index)
  return imported
}

// v70s: cada curta pronto vai para "Curtas/<projeto>/" (vídeo com legenda, sem áudio e sem legenda, imagens, skin e cenários).
// Rodar de novo substitui só as cópias da Biblioteca; o original continua no projeto.
async function exportCurta(projectName, files) {
  const folder = `Curtas/${String(projectName || 'Curta').trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'Curta'}`
  const index = await readIndex(); let n = 0
  for (const f of files || []) {
    if (!f?.src || !(await fs.stat(f.src).then(s => s.isFile()).catch(() => false))) continue
    const rel = [folder, ...String(f.name).split('/')].map(p => p.replace(/[\\:*?"<>|]/g, '-')).join('/')
    safeRelative(rel); await assertNoSymlink(path.dirname(rel))
    const dest = target(rel); await fs.mkdir(path.dirname(dest), { recursive: true })
    await fs.copyFile(f.src, dest)
    const hash = await fileHash(dest), r = index.find(x => x.path === rel && !x.deletedAt)
    if (r) r.hash = hash; else index.push({ id: id(), path: rel, favorite: false, source: 'curtas', hash })
    n++
  }
  await writeIndex(index)
  return { folder, files: n }
}

// v70s: arruma o que já estava solto na raiz: move para as pastas por tipo; cópias repetidas vão para "Repetidos (aguardando aprovação)" — nada é apagado
async function organize() {
  const index = await readIndex(); const moved = [], dups = []; const seen = new Map()
  for (const r of index) if (r.hash && !r.deletedAt) seen.set(r.hash, r.path)
  for (const ent of await fs.readdir(root(), { withFileTypes: true })) {
    if (ent.name.startsWith('.') || !ent.isFile()) continue
    const src = path.join(root(), ent.name); const st = await fs.lstat(src); if (st.isSymbolicLink()) continue
    const hash = await fileHash(src); const dup = seen.get(hash)
    const folder = dup ? 'Repetidos (aguardando aprovação)' : autoFolder(ent.name)
    await fs.mkdir(target(folder), { recursive: true })
    let name = niceName(ent.name).replace(/[\\/:*?"<>|]/g, '-'), dest = path.join(target(folder), name)
    if (await fs.stat(dest).then(() => true).catch(() => false)) { const p = path.parse(name); name = `${p.name}-${crypto.randomBytes(3).toString('hex')}${p.ext}`; dest = path.join(target(folder), name) }
    await fs.rename(src, dest)
    const rel = `${folder}/${name}`, rec = index.find(x => x.path === ent.name && !x.deletedAt)
    if (rec) { rec.path = rel; rec.hash = hash } else index.push({ id: id(), path: rel, favorite: false, hash })
    if (dup) dups.push({ arquivo: rel, igualA: dup }); else { seen.set(hash, rel); moved.push(rel) }
  }
  await writeIndex(index)
  return { movidos: moved.length, repetidos: dups }
}

async function favorite(rel) { const p = safeRelative(rel); const idx = await readIndex(); let r = idx.find(x => x.path === p); if (!r) { r = { id: id(), path: p, favorite: false }; idx.push(r) } r.favorite = !r.favorite; await writeIndex(idx); return r.favorite }
async function trash(rel) { const p = safeRelative(rel); await assertNoSymlink(p); const src = target(p); const stat = await fs.lstat(src); if (stat.isSymbolicLink()) throw new Error('Links simbólicos não são aceitos.'); const trashId = id(); await fs.mkdir(trashRoot(), { recursive: true }); const dest = path.join(trashRoot(), trashId); await fs.rename(src, dest); const idx = await readIndex(); idx.push({ id: trashId, path: p, deletedAt: new Date().toISOString(), trashPath: trashId, favorite: false }); await writeIndex(idx); return { deleted: true } }
async function trashList() { const idx = await readIndex(); const rows = []; for (const r of idx.filter(x => x.deletedAt)) { try { const s = await fs.stat(path.join(trashRoot(), r.trashPath)); rows.push({ id: r.id, name: path.basename(r.path), path: r.path, type: s.isDirectory() ? 'folder' : 'file', size: s.size, deletedAt: r.deletedAt }) } catch {} } return rows }
async function restore(itemId) { const idx = await readIndex(); const r = idx.find(x => x.id === itemId && x.deletedAt); if (!r) throw new Error('Item da lixeira não encontrado.'); const dest = target(r.path); await fs.mkdir(path.dirname(dest), { recursive: true }); await fs.rename(path.join(trashRoot(), r.trashPath), dest); delete r.deletedAt; delete r.trashPath; await writeIndex(idx); return { restored: true } }
async function removeForever(itemId) { const idx = await readIndex(); const r = idx.find(x => x.id === itemId && x.deletedAt); if (!r) throw new Error('Item da lixeira não encontrado.'); await fs.rm(path.join(trashRoot(), r.trashPath), { recursive: true, force: true }); await writeIndex(idx.filter(x => x !== r)); return { deleted: true } }
async function storage() { await fs.mkdir(root(), { recursive: true }); const stat = await fs.statfs(root()); const total = Number(stat.blocks) * Number(stat.bsize); const free = Number(stat.bavail) * Number(stat.bsize); const idx = await readIndex(); let used = 0; async function measure(dir) { for (const ent of await fs.readdir(dir, { withFileTypes: true })) { if (ent.name.startsWith('.')) continue; const p = path.join(dir, ent.name); const st = await fs.lstat(p); if (st.isSymbolicLink()) continue; if (st.isDirectory()) await measure(p); else used += st.size } } await measure(root()); return { root: root(), used, free, total, available: free, percentUsed: total ? Math.round((total-free)/total*100) : 0 } }
async function open(rel) { await assertNoSymlink(rel); const result = await shell.openPath(target(rel)); if (result) throw new Error(result); return { opened: true } }
module.exports = { list, createFolder, createNote, importFiles, importPaths, exportCurta, organize, autoFolder, niceName, createVideoProject, importVideos, favorite, trash, trashList, restore, removeForever, storage, open }
