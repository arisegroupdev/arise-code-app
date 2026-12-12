const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')
const { validateSkillManifest } = require('./skill-contract.cjs')

const MAX_SKILL_BYTES = 64 * 1024
const MAX_RESOURCE_BYTES = 2 * 1024 * 1024
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/

function parseFrontmatter(markdown) {
  const match = String(markdown).match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
  const values = {}
  if (!match) return { metadata: values, body: String(markdown) }
  for (const line of match[1].split(/\r?\n/)) {
    const item = line.match(/^([a-zA-Z][\w-]*):\s*(.*?)\s*$/)
    if (!item) continue
    values[item[1]] = item[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return { metadata: values, body: String(markdown).slice(match[0].length) }
}

function resolveInside(root, relative) {
  const normalized = String(relative || '').replace(/\\/g, '/')
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) || normalized.split('/').some(part => part === '..')) {
    throw new Error('Caminho de recurso da Skill inválido.')
  }
  const base = path.resolve(root)
  const target = path.resolve(base, normalized)
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Acesso fora da pasta da Skill bloqueado.')
  return target
}

class SkillEngine {
  constructor({ rootDirectory }) { this.rootDirectory = path.resolve(rootDirectory) }

  async readCatalog() {
    const catalogPath = path.join(this.rootDirectory, 'catalog.json')
    let parsed
    try { parsed = JSON.parse(await fs.readFile(catalogPath, 'utf8')) }
    catch (error) { if (error.code === 'ENOENT') return { version: 1, skills: [] }; throw new Error(`Catálogo de Skills inválido: ${error.message}`) }
    if (!Array.isArray(parsed.skills)) throw new Error('O catálogo precisa conter uma lista skills.')
    return parsed
  }

  async diagnose() {
    const catalog = await this.readCatalog()
    const entries = []
    const diagnostics = []
    const seen = new Set()
    for (const item of catalog.skills) {
      if (!item || !ID_PATTERN.test(String(item.id || ''))) {
        diagnostics.push({ id: item?.id || null, name: item?.name || null, status: 'invalid_catalog_entry', reason: 'ID ausente ou inválido.', path: item?.file || null })
        continue
      }
      if (seen.has(item.id)) {
        diagnostics.push({ id: item.id, name: item.name || item.id, status: 'duplicate_id', reason: 'ID duplicado no catálogo.', path: item.file || null })
        continue
      }
      seen.add(item.id)
      if (item.status === 'disabled') {
        diagnostics.push({ id: item.id, name: item.name || item.id, status: 'disabled', reason: 'Skill desativada no catálogo.', path: item.file || null })
        continue
      }
      if (typeof item.file !== 'string') {
        diagnostics.push({ id: item.id, name: item.name || item.id, status: 'missing_path', reason: 'O catálogo não informa o arquivo da Skill.', path: null })
        continue
      }
      try {
        const file = resolveInside(this.rootDirectory, item.file)
        const stat = await fs.stat(file)
        if (!stat.isFile()) throw new Error('O caminho não aponta para um arquivo regular.')
        if (stat.size > MAX_SKILL_BYTES) throw new Error(`Arquivo excede o limite de ${MAX_SKILL_BYTES} bytes.`)
        const source = await fs.readFile(file, 'utf8')
        const { metadata } = parseFrontmatter(source)
        const name = item.name || metadata.name
        const description = item.description || item.purpose || metadata.description || ''
        if (!name || !description) throw new Error('Nome ou descrição ausente no catálogo e no frontmatter.')
        entries.push({ id: item.id, name, metadataName: metadata.name || null, description, purpose: item.purpose || description, version: metadata.version || item.version || '1', specialty: metadata.specialty || item.specialty || 'general', triggers: Array.isArray(item.triggers) ? item.triggers.map(value => String(value).toLocaleLowerCase('pt-BR')) : [], file: item.file, status: item.status || 'active' })
        diagnostics.push({ id: item.id, name, status: 'ready', reason: null, path: item.file, size: stat.size })
      } catch (error) {
        diagnostics.push({ id: item.id, name: item.name || item.id, status: 'error', reason: String(error?.message || error).slice(0, 300), path: item.file })
      }
    }
    return { entries, diagnostics }
  }

  async discover() {
    const result = await this.diagnose()
    return result.entries
  }

  async load(skillId) {
    if (!ID_PATTERN.test(String(skillId || ''))) return null
    const entry = (await this.discover()).find(item => item.id === skillId)
    if (!entry) return null
    const file = resolveInside(this.rootDirectory, entry.file)
    const source = await fs.readFile(file, 'utf8')
    const { metadata, body } = parseFrontmatter(source)
    return { ...entry, metadata, content: source.slice(0, 24000), instructions: body.slice(0, 24000) }
  }

  async listResources(skillId) {
    const skill = await this.load(skillId)
    if (!skill) return null
    const skillDirectory = path.dirname(resolveInside(this.rootDirectory, skill.file))
    const results = []
    const walk = async (directory, depth) => {
      if (depth > 4 || results.length >= 300) return
      const items = await fs.readdir(directory, { withFileTypes: true })
      for (const item of items) {
        if (results.length >= 300) break
        if (item.name.startsWith('.')) continue
        const full = path.join(directory, item.name)
        if (item.isSymbolicLink()) continue
        if (item.isDirectory()) await walk(full, depth + 1)
        else if (item.isFile()) {
          const stat = await fs.stat(full)
          results.push({ path: path.relative(skillDirectory, full).split(path.sep).join('/'), size: stat.size, type: path.extname(item.name).slice(1).toLowerCase() || 'file' })
        }
      }
    }
    await walk(skillDirectory, 0)
    return results
  }

  async readResource(skillId, relativePath) {
    const skill = await this.load(skillId)
    if (!skill) throw new Error('Skill não encontrada ou inativa.')
    const skillDirectory = path.dirname(resolveInside(this.rootDirectory, skill.file))
    const target = resolveInside(skillDirectory, relativePath)
    const relative = path.relative(skillDirectory, target)
    let current = skillDirectory
    for (const segment of relative.split(path.sep)) {
      current = path.join(current, segment)
      const part = await fs.lstat(current)
      if (part.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos nos recursos de Skills.')
    }
    const stat = await fs.lstat(target)
    if (!stat.isFile()) throw new Error('O recurso solicitado não é um arquivo regular.')
    if (stat.size > MAX_RESOURCE_BYTES) throw new Error('Recurso maior que 2 MB; não será carregado integralmente.')
    const content = await fs.readFile(target)
    if (content.includes(0)) throw new Error('Recurso binário; leitura textual não permitida.')
    return { path: relativePath, content: content.toString('utf8') }
  }

  async resolveScript(skillId, relativePath) {
    const skill = await this.load(skillId)
    if (!skill) throw new Error('Skill não encontrada ou inativa.')
    const skillDirectory = path.dirname(resolveInside(this.rootDirectory, skill.file))
    const normalized = String(relativePath || '').replace(/\\/g, '/')
    if (!normalized.startsWith('scripts/') || normalized.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Scripts de Skills só podem ser executados dentro da pasta scripts/.')
    }
    const extension = path.extname(normalized).toLowerCase()
    if (!['.js', '.cjs', '.mjs'].includes(extension)) throw new Error('Nesta versão, somente scripts JavaScript (.js, .cjs, .mjs) são permitidos.')
    const target = resolveInside(skillDirectory, normalized)
    let current = skillDirectory
    for (const segment of path.relative(skillDirectory, target).split(path.sep)) {
      current = path.join(current, segment)
      const stat = await fs.lstat(current)
      if (stat.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos nos scripts de Skills.')
    }
    const stat = await fs.stat(target)
    if (!stat.isFile()) throw new Error('O script solicitado não é um arquivo regular.')
    if (stat.size > 256 * 1024) throw new Error('O script ultrapassa o limite de 256 KB.')
    return { skillId: skill.id, skillName: skill.name, scriptPath: normalized, absolutePath: target, workingDirectory: skillDirectory, size: stat.size }
  }

  async listManaged() {
    const catalog = await this.readCatalog()
    return catalog.skills.map(item => ({ ...item, status: item.status || 'active' }))
  }

  async create(input = {}) {
    const manifest = input.manifest
    const validation = validateSkillManifest(manifest)
    if (!validation.valid) throw new Error(`Manifesto inválido: ${validation.errors.join(' ')}`)
    if (manifest.entrypoint !== 'SKILL.md') throw new Error('Nesta versão, o ponto de entrada deve ser SKILL.md na raiz da Skill.')
    const markdown = String(input.markdown || '')
    if (!markdown.trim() || Buffer.byteLength(markdown, 'utf8') > MAX_SKILL_BYTES) throw new Error('O conteúdo SKILL.md está vazio ou excede 64 KB.')
    const { metadata } = parseFrontmatter(markdown)
    if (!metadata.name || !metadata.description) throw new Error('SKILL.md precisa conter name e description no frontmatter.')
    if (metadata.name.replace(/^['"]|['"]$/g, '') !== manifest.name) throw new Error('O nome do frontmatter precisa corresponder ao manifesto.')
    if (metadata.version && metadata.version.replace(/^['"]|['"]$/g, '') !== manifest.version) throw new Error('A versão do frontmatter precisa corresponder ao manifesto.')
    const catalog = await this.readCatalog()
    if (catalog.skills.some(item => item?.id === manifest.id)) throw new Error('Já existe uma Skill com esse ID neste catálogo.')
    const targetDir = resolveInside(this.rootDirectory, manifest.id)
    try { await fs.lstat(targetDir); throw new Error('A pasta de destino já existe; criação bloqueada para evitar sobrescrita.') }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    await fs.mkdir(this.rootDirectory, { recursive: true })
    const staging = path.join(this.rootDirectory, `.install-${manifest.id}-${crypto.randomBytes(5).toString('hex')}`)
    await fs.mkdir(staging, { recursive: false })
    try {
      await fs.writeFile(path.join(staging, 'SKILL.md'), markdown, { encoding: 'utf8', flag: 'wx' })
      await fs.writeFile(path.join(staging, 'manifest.json'), JSON.stringify(manifest, null, 2), { encoding: 'utf8', flag: 'wx' })
      await fs.rename(staging, targetDir)
      const next = { ...catalog, version: Math.max(1, Number(catalog.version) || 1), skills: [...catalog.skills, { id: manifest.id, name: manifest.name, description: manifest.description, purpose: manifest.description, version: manifest.version, file: `${manifest.id}/SKILL.md`, status: 'active', capabilities: manifest.capabilities, permissions: manifest.permissions, contractVersion: 1 }] }
      await this.writeCatalog(next)
      return { created: true, id: manifest.id, status: 'active' }
    } catch (error) {
      await fs.rm(staging, { recursive: true, force: true }).catch(() => {})
      await fs.rm(targetDir, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  async update(skillId, input = {}) {
    if (!ID_PATTERN.test(String(skillId || ''))) throw new Error('ID da Skill inválido.')
    const catalog = await this.readCatalog()
    const index = catalog.skills.findIndex(item => item?.id === skillId)
    if (index < 0) throw new Error('Somente Skills instaladas no diretório gerenciável podem ser atualizadas.')
    const manifest = input.manifest
    const validation = validateSkillManifest(manifest)
    if (!validation.valid) throw new Error(`Manifesto inválido: ${validation.errors.join(' ')}`)
    if (manifest.id !== skillId || manifest.entrypoint !== 'SKILL.md') throw new Error('O ID não pode ser alterado e o ponto de entrada deve continuar sendo SKILL.md.')
    const markdown = String(input.markdown || '')
    if (!markdown.trim() || Buffer.byteLength(markdown, 'utf8') > MAX_SKILL_BYTES) throw new Error('O conteúdo SKILL.md está vazio ou excede 64 KB.')
    const { metadata } = parseFrontmatter(markdown)
    if (!metadata.name || !metadata.description || metadata.name.replace(/^['"]|['"]$/g, '') !== manifest.name) throw new Error('Frontmatter ausente ou incompatível com o manifesto.')
    if (metadata.version && metadata.version.replace(/^['"]|['"]$/g, '') !== manifest.version) throw new Error('A versão do frontmatter precisa corresponder ao manifesto.')
    const directory = resolveInside(this.rootDirectory, skillId)
    const stat = await fs.lstat(directory)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Diretório da Skill não é seguro.')
    const target = path.join(directory, 'SKILL.md')
    const temp = `${target}.${crypto.randomBytes(5).toString('hex')}.tmp`
    await fs.writeFile(temp, markdown, { encoding: 'utf8', flag: 'wx' })
    try {
      await fs.rename(temp, target)
      await fs.writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
      catalog.skills[index] = { ...catalog.skills[index], name: manifest.name, description: manifest.description, purpose: manifest.description, version: manifest.version, file: `${skillId}/SKILL.md`, capabilities: manifest.capabilities, permissions: manifest.permissions, contractVersion: 1 }
      await this.writeCatalog(catalog)
      return { updated: true, id: skillId, version: manifest.version }
    } catch (error) { await fs.rm(temp, { force: true }).catch(() => {}); throw error }
  }

  async setEnabled(skillId, enabled) {
    if (!ID_PATTERN.test(String(skillId || ''))) throw new Error('ID da Skill inválido.')
    const catalog = await this.readCatalog()
    const item = catalog.skills.find(entry => entry?.id === skillId)
    if (!item) throw new Error('Somente Skills instaladas no diretório gerenciável podem ser ativadas ou desativadas.')
    item.status = enabled === true ? 'active' : 'disabled'
    await this.writeCatalog(catalog)
    return { id: skillId, status: item.status }
  }

  async writeCatalog(catalog) {
    await fs.mkdir(this.rootDirectory, { recursive: true })
    const catalogPath = path.join(this.rootDirectory, 'catalog.json')
    const temp = `${catalogPath}.${crypto.randomBytes(5).toString('hex')}.tmp`
    await fs.writeFile(temp, JSON.stringify(catalog, null, 2), { encoding: 'utf8', flag: 'wx' })
    await fs.rename(temp, catalogPath)
  }

  async remove(skillId, { protectedIds = [], referencedIds = [] } = {}) {
    if (!ID_PATTERN.test(String(skillId || ''))) throw new Error('ID da Skill inválido.')
    if (protectedIds.includes(skillId)) throw new Error('Esta Skill é protegida pelo sistema e não pode ser excluída.')
    if (referencedIds.includes(skillId)) throw new Error('Esta Skill está vinculada a um ou mais projetos. Remova os vínculos antes de excluí-la.')
    const catalog = await this.readCatalog()
    const entry = catalog.skills.find(item => item?.id === skillId)
    if (!entry) return { deleted: false }
    if (typeof entry.file !== 'string') throw new Error('A Skill não possui um caminho válido no catálogo.')
    const file = resolveInside(this.rootDirectory, entry.file)
    const skillDirectory = path.dirname(file)
    const relativeDirectory = path.relative(this.rootDirectory, skillDirectory)
    if (!relativeDirectory || relativeDirectory.startsWith('..') || path.isAbsolute(relativeDirectory)) throw new Error('A pasta da Skill não pode ser removida por segurança.')
    const shared = catalog.skills.some(item => item?.id !== skillId && typeof item.file === 'string' && path.dirname(resolveInside(this.rootDirectory, item.file)) === skillDirectory)
    if (shared) throw new Error('A pasta desta Skill contém arquivos compartilhados com outra Skill; exclusão automática bloqueada.')
    let currentDirectory = this.rootDirectory
    for (const segment of relativeDirectory.split(path.sep)) {
      currentDirectory = path.join(currentDirectory, segment)
      const part = await fs.lstat(currentDirectory)
      if (part.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos na pasta da Skill.')
    }
    const stat = await fs.lstat(skillDirectory)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('A pasta da Skill não é um diretório seguro.')
    const next = { ...catalog, skills: catalog.skills.filter(item => item?.id !== skillId) }
    const catalogPath = path.join(this.rootDirectory, 'catalog.json')
    const tempPath = `${catalogPath}.tmp`
    const tombstone = `${skillDirectory}.deleting-${Date.now()}`
    await fs.rename(skillDirectory, tombstone)
    try {
      await fs.writeFile(tempPath, JSON.stringify(next, null, 2), 'utf8')
      await fs.rename(tempPath, catalogPath)
    } catch (error) {
      try { await fs.rename(tombstone, skillDirectory) } catch {}
      try { await fs.rm(tempPath, { force: true }) } catch {}
      throw error
    }
    await fs.rm(tombstone, { recursive: true, force: false })
    return { deleted: true, id: skillId }
  }

  async rank(text) {
    const query = String(text || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const entries = await this.discover()
    return entries.map(entry => {
      const searchable = `${entry.name} ${entry.description} ${entry.purpose} ${entry.specialty} ${entry.id}`.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      const terms = searchable.split(/[^\p{L}\p{N}-]+/u).filter(term => term.length > 3)
      let score = terms.reduce((total, term) => total + (query.includes(term) ? Math.min(term.length, 8) : 0), 0)
      for (const trigger of entry.triggers) {
        const normalizedTrigger = trigger.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        if (normalizedTrigger && query.includes(normalizedTrigger)) score += 40 + Math.min(normalizedTrigger.length, 20)
      }
      return { ...entry, score }
    }).sort((a, b) => b.score - a.score)
  }

  async match(text) {
    const ranked = await this.rank(text)
    return ranked[0]?.score > 0 ? ranked[0].id : (ranked.find(entry => entry.id === 'general')?.id || ranked[0]?.id || null)
  }
}

module.exports = { SkillEngine, parseFrontmatter }
