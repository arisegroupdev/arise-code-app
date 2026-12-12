const fs = require('node:fs/promises')
const path = require('node:path')
const initSqlJs = require('sql.js')
const { assessRecordIntegrity } = require('./decision-integrity.cjs')

const RECORD_TYPES = new Set(['decision', 'knowledge', 'entity', 'timeline', 'note'])
const STATUSES = new Set(['proposed', 'approved', 'rejected', 'superseded', 'active', 'archived'])
const CLASSIFICATIONS = new Set(['approved_decision', 'verified_fact', 'test_record', 'suggestion', 'inference', 'imported_reference', 'legacy_unclassified'])
const CONFIDENCE_LEVELS = new Set(['confirmed', 'reported', 'unverified', 'inferred', 'unknown'])

function safeProjectId(value) {
  const id = String(value || '')
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Identificador de projeto inválido.')
  return id
}

function cleanText(value, label, max = 20000, required = true) {
  const text = String(value ?? '').trim()
  if (required && !text) throw new Error(`${label} é obrigatório.`)
  if (text.length > max) throw new Error(`${label} excede o limite de ${max} caracteres.`)
  return text
}


class MemoryStore {
  constructor({ dataDirectory, projectDirectory }) {
    this.dataDirectory = dataDirectory
    this.projectDirectory = projectDirectory
    this.databasePath = path.join(dataDirectory, 'memory.sqlite')
    this.db = null
    this.writeQueue = Promise.resolve()
  }

  async initialize() {
    await fs.mkdir(this.dataDirectory, { recursive: true })
    const SQL = await initSqlJs({ locateFile: file => require.resolve(`sql.js/dist/${file}`) })
    let database
    try {
      const bytes = await fs.readFile(this.databasePath)
      database = new SQL.Database(new Uint8Array(bytes))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      database = new SQL.Database()
    }
    this.db = database
    this.db.run('PRAGMA foreign_keys = ON;')
    this.db.run(`
      CREATE TABLE IF NOT EXISTS memory_records (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('decision','knowledge','entity','timeline','note')),
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        source_type TEXT NOT NULL DEFAULT 'user',
        source_ref TEXT,
        tags_json TEXT NOT NULL DEFAULT '[]',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_memory_project_type ON memory_records(project_id, type, updated_at);
      CREATE INDEX IF NOT EXISTS idx_memory_project_status ON memory_records(project_id, status, updated_at);
      CREATE TABLE IF NOT EXISTS project_memory (
        project_id TEXT PRIMARY KEY,
        profile_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
    const columns = this.db.exec('PRAGMA table_info(memory_records)')[0]?.values?.map(row => row[1]) || []
    if (!columns.includes('classification')) this.db.run("ALTER TABLE memory_records ADD COLUMN classification TEXT NOT NULL DEFAULT 'legacy_unclassified'")
    if (!columns.includes('confidence')) this.db.run("ALTER TABLE memory_records ADD COLUMN confidence TEXT NOT NULL DEFAULT 'unknown'")
    // Normaliza registros de decisão que ainda aguardam aprovação, sem alterar conteúdo ou confiança.
    this.db.run("UPDATE memory_records SET classification = 'suggestion' WHERE type = 'decision' AND status = 'proposed' AND classification = 'approved_decision'")
    await this.persist()
    return { databasePath: this.databasePath, schemaVersion: 2 }
  }

  assertReady() {
    if (!this.db) throw new Error('A memória ainda não foi inicializada.')
  }

  async persist() {
    this.assertReady()
    const operation = async () => {
      const bytes = this.db.export()
      const temp = `${this.databasePath}.tmp`
      await fs.writeFile(temp, Buffer.from(bytes))
      await fs.rename(temp, this.databasePath)
    }
    this.writeQueue = this.writeQueue.then(operation, operation)
    return this.writeQueue
  }

  projectMemoryDirectory(projectId) {
    return path.join(this.projectDirectory(safeProjectId(projectId)), 'memory')
  }

  async writeSnapshot(projectId, type) {
    const directory = this.projectMemoryDirectory(projectId)
    await fs.mkdir(directory, { recursive: true })
    const records = this.list({ projectId, type, limit: 1000 })
    const file = `${type === 'decision' ? 'decisions' : type === 'knowledge' ? 'knowledge' : type === 'entity' ? 'entities' : type === 'note' ? 'notes' : 'timeline'}.json`
    const target = path.join(directory, file)
    const temp = `${target}.tmp`
    await fs.writeFile(temp, JSON.stringify(type === 'profile' ? records : records, null, 2), 'utf8')
    await fs.rename(temp, target)
  }

  normalizeRecord(input) {
    if (!input || typeof input !== 'object') throw new Error('Registro de memória inválido.')
    const type = String(input.type || '')
    if (!RECORD_TYPES.has(type)) throw new Error('Tipo de memória inválido.')
    const status = String(input.status || (type === 'decision' ? 'proposed' : 'active'))
    if (!STATUSES.has(status)) throw new Error('Status de memória inválido.')
    const sourceType = String(input.source?.type || input.sourceType || 'user')
    if (!['user', 'conversation', 'file', 'web', 'agent', 'system'].includes(sourceType)) throw new Error('Origem da informação inválida.')
    const tags = Array.isArray(input.tags) ? input.tags.map(tag => cleanText(tag, 'Tag', 60)).slice(0, 30) : []
    const metadata = input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata) ? input.metadata : {}
    const classification = String(input.classification || (type === 'decision' ? 'suggestion' : 'verified_fact'))
    const confidence = String(input.confidence || (sourceType === 'user' ? 'confirmed' : 'unknown'))
    if (!CLASSIFICATIONS.has(classification)) throw new Error('Classificação de proveniência inválida.')
    if (!CONFIDENCE_LEVELS.has(confidence)) throw new Error('Nível de confiança inválido.')
    // Uma decisão só recebe a classificação approved_decision depois da aprovação explícita.
    const normalizedClassification = type === 'decision' && status === 'proposed' && classification === 'approved_decision'
      ? 'suggestion'
      : classification
    if (normalizedClassification === 'approved_decision' && (type !== 'decision' || status !== 'approved')) {
      throw new Error('A classificação approved_decision exige uma decisão aprovada.')
    }
    return {
      id: String(input.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`),
      projectId: safeProjectId(input.projectId),
      type,
      title: cleanText(input.title, 'Título', 240),
      content: cleanText(input.content, 'Conteúdo', 50000),
      status,
      sourceType,
      sourceRef: cleanText(input.source?.reference || input.sourceRef || '', 'Referência da origem', 500, false) || null,
      classification: normalizedClassification, confidence,
      tags,
      metadata
    }
  }

  async create(input) {
    this.assertReady()
    const record = this.normalizeRecord(input)
    const now = new Date().toISOString()
    this.db.run(`INSERT INTO memory_records
      (id, project_id, type, title, content, status, source_type, source_ref, tags_json, metadata_json, classification, confidence, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [record.id, record.projectId, record.type, record.title, record.content, record.status, record.sourceType, record.sourceRef, JSON.stringify(record.tags), JSON.stringify(record.metadata), record.classification, record.confidence, now, now])
    await this.persist()
    await this.writeSnapshot(record.projectId, record.type)
    return this.get(record.id, record.projectId)
  }

  rowToRecord(row) {
    if (!row) return null
    const record = { id: row[0], projectId: row[1], type: row[2], title: row[3], content: row[4], status: row[5], source: { type: row[6], reference: row[7] }, tags: JSON.parse(row[8] || '[]'), metadata: JSON.parse(row[9] || '{}'), classification: row[10] || 'legacy_unclassified', confidence: row[11] || 'unknown', scope: 'project', createdAt: row[12], updatedAt: row[13] }
    return { ...record, ...assessRecordIntegrity(record) }
  }

  get(id, projectId) {
    this.assertReady()
    const statement = this.db.prepare('SELECT id, project_id, type, title, content, status, source_type, source_ref, tags_json, metadata_json, classification, confidence, created_at, updated_at FROM memory_records WHERE id = ? AND project_id = ?')
    statement.bind([String(id), safeProjectId(projectId)])
    const result = statement.step() ? this.rowToRecord(statement.get()) : null
    statement.free()
    return result
  }

  list({ projectId, type, status, limit = 100, offset = 0 } = {}) {
    this.assertReady()
    const clauses = ['project_id = ?']
    const params = [safeProjectId(projectId)]
    if (type) { if (!RECORD_TYPES.has(type)) throw new Error('Tipo de memória inválido.'); clauses.push('type = ?'); params.push(type) }
    if (status) { if (!STATUSES.has(status)) throw new Error('Status de memória inválido.'); clauses.push('status = ?'); params.push(status) }
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 100))
    const safeOffset = Math.max(0, Number(offset) || 0)
    const statement = this.db.prepare(`SELECT id, project_id, type, title, content, status, source_type, source_ref, tags_json, metadata_json, classification, confidence, created_at, updated_at FROM memory_records WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    statement.bind([...params, safeLimit, safeOffset])
    const rows = []
    while (statement.step()) rows.push(this.rowToRecord(statement.get()))
    statement.free()
    return rows
  }

  search({ projectId, query, type, limit = 50 } = {}) {
    this.assertReady()
    const term = `%${cleanText(query, 'Termo de busca', 300)}%`
    const clauses = ['project_id = ?', '(title LIKE ? OR content LIKE ? OR tags_json LIKE ?)']
    const params = [safeProjectId(projectId), term, term, term]
    if (type) { if (!RECORD_TYPES.has(type)) throw new Error('Tipo de memória inválido.'); clauses.push('type = ?'); params.push(type) }
    const statement = this.db.prepare(`SELECT id, project_id, type, title, content, status, source_type, source_ref, tags_json, metadata_json, classification, confidence, created_at, updated_at FROM memory_records WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT ?`)
    statement.bind([...params, Math.max(1, Math.min(200, Number(limit) || 50))])
    const rows = []
    while (statement.step()) rows.push(this.rowToRecord(statement.get()))
    statement.free()
    return rows
  }

  async updateStatus({ id, projectId, status }) {
    this.assertReady()
    if (!STATUSES.has(String(status))) throw new Error('Status de memória inválido.')
    const record = this.get(id, projectId)
    if (!record) throw new Error('Registro de memória não encontrado neste projeto.')
    if (record.type === 'decision' && status === 'approved') {
      const integrity = assessRecordIntegrity({ ...record, status: 'approved', classification: 'approved_decision' })
      if (integrity.integrityReasons.some(reason => reason.includes('confiança') || reason.includes('marcador'))) {
        throw new Error(`A decisão não pode ser confirmada: ${integrity.integrityReasons.join('; ')}.`)
      }
    }
    const nextClassification = record.type === 'decision' && status === 'approved'
      ? 'approved_decision'
      : record.type === 'decision' && record.status === 'proposed' && record.classification === 'approved_decision'
        ? 'suggestion'
        : record.classification
    this.db.run('UPDATE memory_records SET status = ?, classification = ?, updated_at = ? WHERE id = ? AND project_id = ?', [status, nextClassification, new Date().toISOString(), String(id), safeProjectId(projectId)])
    await this.persist()
    await this.writeSnapshot(record.projectId, record.type)
    return this.get(id, projectId)
  }

  async remove({ id, projectId }) {
    this.assertReady()
    const record = this.get(id, projectId)
    if (!record) return { deleted: false }
    this.db.run('DELETE FROM memory_records WHERE id = ? AND project_id = ?', [String(id), safeProjectId(projectId)])
    await this.persist()
    await this.writeSnapshot(record.projectId, record.type)
    return { deleted: true }
  }

  async saveProfile({ projectId, profile }) {
    this.assertReady()
    const id = safeProjectId(projectId)
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('Perfil de projeto inválido.')
    const now = new Date().toISOString()
    const current = this.db.exec('SELECT created_at FROM project_memory WHERE project_id = ?', [id])
    const createdAt = current.length && current[0].values.length ? current[0].values[0][0] : now
    this.db.run(`INSERT INTO project_memory(project_id, profile_json, created_at, updated_at) VALUES(?, ?, ?, ?)
      ON CONFLICT(project_id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`, [id, JSON.stringify(profile), createdAt, now])
    await this.persist()
    const directory = this.projectMemoryDirectory(id)
    await fs.mkdir(directory, { recursive: true })
    const target = path.join(directory, 'project.json')
    const temp = `${target}.tmp`
    await fs.writeFile(temp, JSON.stringify({ projectId: id, profile, updatedAt: now }, null, 2), 'utf8')
    await fs.rename(temp, target)
    return { projectId: id, profile, updatedAt: now }
  }

  getProfile(projectId) {
    this.assertReady()
    const id = safeProjectId(projectId)
    const result = this.db.exec('SELECT profile_json, created_at, updated_at FROM project_memory WHERE project_id = ?', [id])
    if (!result.length || !result[0].values.length) return { projectId: id, profile: {}, updatedAt: null }
    const [profile, createdAt, updatedAt] = result[0].values[0]
    return { projectId: id, profile: JSON.parse(profile || '{}'), createdAt, updatedAt }
  }

  async saveBible({ projectId, bible }) {
    const id = safeProjectId(projectId)
    if (!bible || typeof bible !== 'object' || Array.isArray(bible)) throw new Error('Dados da Bíblia inválidos.')
    const fields = ['premise', 'world', 'characters', 'timeline', 'currentState', 'rules', 'openQuestions']
    const normalized = {}
    for (const field of fields) normalized[field] = cleanText(bible[field] || '', `Campo ${field}`, 12000, false)
    const saved = await this.saveProfile({ projectId: id, profile: { ...normalized, documentType: 'project-bible', schemaVersion: 1 } })
    const folder = this.projectDirectory(id)
    await fs.mkdir(folder, { recursive: true })
    const target = path.join(folder, 'BIBLIA.md')
    let existing = ''
    try { existing = await fs.readFile(target, 'utf8') } catch (error) { if (error.code !== 'ENOENT') throw error }
    const start = '<!-- ARISE_BIBLE_MANAGED_START -->'
    const end = '<!-- ARISE_BIBLE_MANAGED_END -->'
    const section = [start, '## Bíblia viva — dados estruturados', '', '### Premissa', normalized.premise || 'A definir.', '', '### Mundo e universo', normalized.world || 'A definir.', '', '### Personagens e relações', normalized.characters || 'A definir.', '', '### Cronologia', normalized.timeline || 'A definir.', '', '### Estado atual', normalized.currentState || 'A definir.', '', '### Regras narrativas', normalized.rules || 'A definir.', '', '### Questões em aberto', normalized.openQuestions || 'Nenhuma registrada.', '', end].join('\n')
    let content
    const startIndex = existing.indexOf(start)
    const endIndex = existing.indexOf(end)
    if (startIndex >= 0 && endIndex > startIndex) content = `${existing.slice(0, startIndex).trimEnd()}\n\n${section}\n${existing.slice(endIndex + end.length).trimStart()}`
    else content = `${existing.trimEnd()}\n\n${section}\n`
    const temp = `${target}.tmp`
    await fs.writeFile(temp, content, 'utf8')
    await fs.rename(temp, target)
    return { ...saved, bible: normalized, markdownPath: 'BIBLIA.md' }
  }

  overview(projectId) {
    const id = safeProjectId(projectId)
    const counts = this.db.exec('SELECT type, status, COUNT(*) FROM memory_records WHERE project_id = ? GROUP BY type, status', [id])
    const summary = {}
    if (counts.length) for (const [type, status, count] of counts[0].values) {
      summary[type] ||= {}
      summary[type][status] = count
    }
    return { projectId: id, counts: summary, profile: this.getProfile(id), recent: this.list({ projectId: id, limit: 8 }) }
  }
}

module.exports = { MemoryStore }
