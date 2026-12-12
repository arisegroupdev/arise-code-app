const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')
const { constants } = require('node:fs')

const SAFE_EXTENSIONS = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yml', '.yaml', '.xml', '.csv', '.sql', '.py', '.sh', '.ps1'])
const BLOCKED_NAMES = /(^|\/)(\.env(?:\.|$)|\.git(?:\/|$)|node_modules(?:\/|$)|dist(?:\/|$)|release(?:\/|$)|build(?:\/|$)|coverage(?:\/|$))/i
const SECRET_NAME = /(secret|credential|token|\.pem$|\.key$|\.p12$|\.pfx$)/i

function normalizeRelative(value) {
  const relative = String(value || '').replace(/\\/g, '/')
  if (relative.startsWith('/') || /^[a-zA-Z]:/.test(relative) || relative.split('/').some(part => part === '..')) throw new Error('Caminho relativo inválido.')
  return relative.replace(/^\.\//, '')
}

async function assertNoSymlink(root, target) {
  const relative = path.relative(root, target)
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Acesso fora do workspace bloqueado.')
  let current = root
  const rootStat = await fs.lstat(root)
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error('A raiz do workspace não é um diretório seguro.')
  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part)
    try { const stat = await fs.lstat(current); if (stat.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos em workspaces registrados.') } catch (error) { if (error.code === 'ENOENT') break; throw error }
  }
}

class WorkspaceRegistry {
  constructor({ storageDirectory }) {
    this.storageFile = path.join(storageDirectory, 'registered-workspaces.json')
  }
  async readAll() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.storageFile, 'utf8'))
      if (!Array.isArray(parsed)) throw new Error('Registro de workspaces inválido.')
      return parsed.filter(item => item && /^[a-f0-9-]{36}$/i.test(item.id) && typeof item.root === 'string' && typeof item.name === 'string')
    } catch (error) { if (error.code === 'ENOENT') return []; throw error }
  }
  async saveAll(items) {
    await fs.mkdir(path.dirname(this.storageFile), { recursive: true })
    const temp = `${this.storageFile}.${process.pid}.tmp`
    await fs.writeFile(temp, JSON.stringify(items, null, 2), { encoding: 'utf8', flag: 'w' })
    await fs.rename(temp, this.storageFile)
  }
  async list() {
    const items = await this.readAll()
    return items.map(({ id, name, root, access, addedAt }) => ({ id, name, root, access, addedAt }))
  }
  async register(rootValue) {
    const root = path.resolve(String(rootValue || ''))
    const stat = await fs.lstat(root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Selecione uma pasta real, não um atalho simbólico.')
    const canonical = await fs.realpath(root)
    const existing = await this.readAll()
    const duplicate = existing.find(item => path.resolve(item.root).toLowerCase() === canonical.toLowerCase())
    if (duplicate) return { registered: false, duplicate: true, workspace: duplicate }
    const workspace = { id: crypto.randomUUID(), name: path.basename(canonical) || canonical, root: canonical, access: 'read', addedAt: new Date().toISOString() }
    existing.push(workspace)
    await this.saveAll(existing)
    return { registered: true, workspace }
  }
  async unregister(id) {
    const items = await this.readAll()
    const next = items.filter(item => item.id !== String(id))
    if (next.length === items.length) return { removed: false }
    await this.saveAll(next)
    return { removed: true }
  }
  async setAccess(id, access) {
    if (!['read', 'write'].includes(access)) throw new Error('Nível de acesso inválido.')
    const items = await this.readAll()
    const item = items.find(entry => entry.id === String(id))
    if (!item) throw new Error('Workspace não encontrado.')
    item.access = access
    await this.saveAll(items)
    return { updated: true, workspace: item }
  }
  async resolve(id, relativePath = '') {
    const workspace = (await this.readAll()).find(item => item.id === String(id))
    if (!workspace) throw new Error('Workspace não registrado.')
    const relative = normalizeRelative(relativePath)
    if (BLOCKED_NAMES.test(relative) || SECRET_NAME.test(path.posix.basename(relative))) throw new Error('Arquivos de sistema, dependências e segredos não podem ser acessados por esta interface.')
    const target = path.resolve(workspace.root, relative || '.')
    if (target !== workspace.root && !target.startsWith(workspace.root + path.sep)) throw new Error('Acesso fora do workspace bloqueado.')
    await assertNoSymlink(workspace.root, target)
    return { workspace, relative, target }
  }
  async listFiles(id, relativePath = '') {
    const { workspace, target } = await this.resolve(id, relativePath)
    const stat = await fs.stat(target)
    if (!stat.isDirectory()) throw new Error('O caminho informado não é uma pasta.')
    const entries = await fs.readdir(target, { withFileTypes: true })
    return entries.slice(0, 300).filter(entry => !entry.name.startsWith('.') && !['node_modules', 'dist', 'release', 'build', 'coverage'].includes(entry.name.toLowerCase())).map(entry => ({ name: entry.name, type: entry.isDirectory() ? 'folder' : entry.isFile() ? 'file' : 'other' })).filter(entry => entry.type !== 'other').map(entry => ({ ...entry, path: [String(relativePath || '').replace(/\\/g, '/').replace(/\/$/, ''), entry.name].filter(Boolean).join('/') }))
  }
  async readFile(id, relativePath) {
    const { workspace, relative, target } = await this.resolve(id, relativePath)
    if (!SAFE_EXTENSIONS.has(path.extname(target).toLowerCase())) throw new Error('Formato não permitido para leitura textual.')
    const stat = await fs.stat(target)
    if (!stat.isFile() || stat.size > 200000) throw new Error('Arquivo inexistente, inválido ou acima de 200 KB.')
    const content = await fs.readFile(target, 'utf8')
    return { workspaceId: workspace.id, path: relative, content, sha256: crypto.createHash('sha256').update(content, 'utf8').digest('hex') }
  }
  async writeFile(id, relativePath, content, expectedHash) {
    const { workspace, relative, target } = await this.resolve(id, relativePath)
    if (workspace.access !== 'write') throw new Error('Workspace em modo somente leitura. Autorize a escrita explicitamente primeiro.')
    if (!relative || !SAFE_EXTENSIONS.has(path.extname(target).toLowerCase()) || Buffer.byteLength(String(content), 'utf8') > 200000) throw new Error('Arquivo inválido ou acima de 200 KB.')
    if (BLOCKED_NAMES.test(relative) || SECRET_NAME.test(path.basename(target))) throw new Error('Este arquivo está protegido.')
    const existing = await fs.stat(target).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
    if (existing && !expectedHash) throw new Error('Arquivo existente: releia e informe o hash atual antes de atualizar.')
    if (existing) {
      const current = await fs.readFile(target)
      const actual = crypto.createHash('sha256').update(current).digest('hex')
      if (actual !== expectedHash) throw new Error('O arquivo mudou desde a leitura. Releia antes de tentar novamente.')
      const backupDir = path.join(workspace.root, '.arise-backups')
      await fs.mkdir(backupDir, { recursive: true })
      const backup = path.join(backupDir, `${Date.now()}-${path.basename(target)}.bak`)
      await fs.copyFile(target, backup, constants.COPYFILE_EXCL)
    }
    await fs.mkdir(path.dirname(target), { recursive: true })
    const temp = `${target}.arise-${process.pid}-${Date.now()}.tmp`
    try {
      await fs.writeFile(temp, String(content), { encoding: 'utf8', flag: 'wx' })
      if (!existing) await fs.link(temp, target)
      else await fs.rename(temp, target)
      const saved = await fs.readFile(target, 'utf8')
      const hash = crypto.createHash('sha256').update(saved, 'utf8').digest('hex')
      if (saved !== String(content)) throw new Error('A verificação de leitura após gravação falhou.')
      return { saved: true, path: relative, sha256: hash, verified: true }
    } finally { await fs.rm(temp, { force: true }).catch(() => {}) }
  }
}

module.exports = { WorkspaceRegistry, normalizeRelative, SAFE_EXTENSIONS }
