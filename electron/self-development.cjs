const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const MAX_PATCH_BYTES = 200000
const ALLOWED_EXTENSIONS = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yml', '.yaml', '.xml', '.sql', '.py', '.sh', '.ps1'])
const PROTECTED_PATH = /(^|\/)(\.env(?:\.|$)|\.git(?:\/|$)|node_modules(?:\/|$)|dist(?:\/|$)|release(?:\/|$)|build(?:\/|$)|coverage(?:\/|$)|\.arise-backups(?:\/|$))/i
const SECRET_NAME = /(secret|credential|token|\.pem$|\.key$|\.p12$|\.pfx$)/i
const CRITICAL_PATH = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|tsconfig(?:\.[^/]*)?\.json|vite\.config\.[^/]+|electron-builder\.[^/]+|webpack\.config\.[^/]+|rollup\.config\.[^/]+|(?:\.github\/)?workflows\/[^/]+|scripts\/(?:validate|[^/]*(?:test|preflight)[^/]*)\.(?:cjs|js|mjs))$/i

function normalizePath(value) {
  const relative = String(value || '').replace(/\\/g, '/')
  if (!relative || relative.startsWith('/') || /^[a-zA-Z]:/.test(relative) || relative.split('/').some(part => !part || part === '..')) throw new Error('Caminho relativo inválido para autodesenvolvimento.')
  if (PROTECTED_PATH.test(relative) || SECRET_NAME.test(path.posix.basename(relative))) throw new Error('Arquivo protegido: autodesenvolvimento não pode acessar este caminho.')
  if (!ALLOWED_EXTENSIONS.has(path.posix.extname(relative).toLowerCase())) throw new Error('Extensão não permitida para atualização textual.')
  return relative
}

function sha256(value) { return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex') }

function createSelfDevelopmentManager({ dataDirectory, workspaceRegistry }) {
  const stateFile = path.join(dataDirectory, 'proposals.json')
  let queue = Promise.resolve()
  async function readAll() {
    try {
      const value = JSON.parse(await fs.readFile(stateFile, 'utf8'))
      return Array.isArray(value.proposals) ? value.proposals : []
    } catch (error) { if (error.code === 'ENOENT') return []; throw new Error(`Registro de propostas inválido: ${error.message}`) }
  }
  async function saveAll(proposals) {
    await fs.mkdir(dataDirectory, { recursive: true })
    const temp = `${stateFile}.${crypto.randomBytes(5).toString('hex')}.tmp`
    await fs.writeFile(temp, JSON.stringify({ version: 1, proposals: proposals.slice(-30) }, null, 2), { flag: 'wx' })
    await fs.rename(temp, stateFile)
  }
  async function prepare({ workspaceId, filePath, content, summary }) {
    const relative = normalizePath(filePath)
    const nextContent = String(content ?? '')
    if (Buffer.byteLength(nextContent, 'utf8') > MAX_PATCH_BYTES) throw new Error('A proposta excede 200 KB.')
    const current = await workspaceRegistry.readFile(String(workspaceId || ''), relative)
    if (current.content === nextContent) return { unchanged: true, path: relative, sha256: current.sha256 }
    const approvalRequired = CRITICAL_PATH.test(relative)
    const proposal = {
      id: `self-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`,
      workspaceId: String(workspaceId), path: relative,
      summary: String(summary || 'Atualização do código').trim().slice(0, 500),
      beforeContent: current.content, afterContent: nextContent,
      beforeHash: current.sha256, afterHash: sha256(nextContent),
      status: approvalRequired ? 'awaiting_approval' : 'ready_to_apply', approvalRequired, approvalGranted: false,
      createdAt: new Date().toISOString(), approvedAt: null, appliedAt: null, appliedHash: null,
      rollbackAt: null
    }
    const proposals = await readAll()
    proposals.push(proposal)
    await saveAll(proposals)
    return { id: proposal.id, workspaceId: proposal.workspaceId, path: relative, summary: proposal.summary, status: proposal.status, approvalRequired: proposal.approvalRequired, beforeHash: proposal.beforeHash, afterHash: proposal.afterHash, bytes: Buffer.byteLength(nextContent, 'utf8'), note: proposal.approvalRequired ? 'Proposta preparada; nenhum arquivo foi alterado. Este caminho é crítico e exige aprovação explícita antes de aplicar.' : 'Proposta preparada; nenhum arquivo foi alterado. É uma alteração comum e reversível, pronta para aplicação dentro do escopo solicitado quando o workspace estiver autorizado para escrita.' }
  }
  async function mutate(id, operation) {
    const run = queue.then(async () => {
      const proposals = await readAll()
      const index = proposals.findIndex(item => item.id === String(id || ''))
      if (index < 0) throw new Error('Proposta de autodesenvolvimento não encontrada.')
      const proposal = proposals[index]
      const result = await operation(proposal)
      proposals[index] = proposal
      await saveAll(proposals)
      return result
    })
    queue = run.catch(() => {})
    return run
  }
  async function approve(id) {
    return mutate(id, async proposal => {
      if (proposal.status !== 'awaiting_approval' || proposal.approvalRequired !== true) throw new Error('Esta proposta não está aguardando aprovação explícita.')
      proposal.approvalGranted = true
      proposal.approvedAt = new Date().toISOString()
      proposal.status = 'approved'
      return { approved: true, id: proposal.id, path: proposal.path, status: proposal.status, approvalRequired: true }
    })
  }
  async function apply(id) {
    return mutate(id, async proposal => {
      if (proposal.status === 'awaiting_approval') throw new Error('Esta proposta altera um arquivo crítico e precisa de aprovação explícita antes de aplicar.')
      if (proposal.status !== 'ready_to_apply' && proposal.status !== 'approved') throw new Error(`A proposta não pode ser aplicada no estado ${proposal.status}.`)
      if (proposal.approvalRequired && proposal.approvalGranted !== true) throw new Error('A proposta crítica ainda não foi aprovada explicitamente.')
      const result = await workspaceRegistry.writeFile(proposal.workspaceId, proposal.path, proposal.afterContent, proposal.beforeHash)
      proposal.status = 'applied'
      proposal.appliedAt = new Date().toISOString()
      proposal.appliedHash = result.sha256
      return { applied: true, id: proposal.id, path: proposal.path, sha256: result.sha256, verified: result.verified, backupCreated: true, status: proposal.status }
    })
  }
  async function rollback(id) {
    return mutate(id, async proposal => {
      if (proposal.status !== 'applied') throw new Error('Somente uma proposta aplicada pode ser revertida.')
      const current = await workspaceRegistry.readFile(proposal.workspaceId, proposal.path)
      if (current.sha256 !== proposal.appliedHash) throw new Error('O arquivo mudou após a proposta. Reversão bloqueada para não sobrescrever alterações posteriores.')
      const result = await workspaceRegistry.writeFile(proposal.workspaceId, proposal.path, proposal.beforeContent, proposal.appliedHash)
      proposal.status = 'rolled_back'
      proposal.rollbackAt = new Date().toISOString()
      return { rolledBack: true, id: proposal.id, path: proposal.path, sha256: result.sha256, verified: result.verified, status: proposal.status }
    })
  }
  async function get(id) {
    const proposal = (await readAll()).find(item => item.id === String(id || ''))
    if (!proposal) return null
    return { id: proposal.id, workspaceId: proposal.workspaceId, path: proposal.path, summary: proposal.summary, status: proposal.status, approvalRequired: proposal.approvalRequired, approvalGranted: proposal.approvalGranted === true, approvedAt: proposal.approvedAt || null, beforeHash: proposal.beforeHash, afterHash: proposal.afterHash, appliedHash: proposal.appliedHash, createdAt: proposal.createdAt, appliedAt: proposal.appliedAt, rollbackAt: proposal.rollbackAt }
  }
  async function list(workspaceId) {
    return (await readAll()).filter(item => !workspaceId || item.workspaceId === String(workspaceId)).slice(-30).reverse().map(item => ({ id: item.id, workspaceId: item.workspaceId, path: item.path, summary: item.summary, status: item.status, approvalRequired: item.approvalRequired, createdAt: item.createdAt, appliedAt: item.appliedAt, rollbackAt: item.rollbackAt }))
  }
  return { prepare, approve, apply, rollback, get, list }
}

module.exports = { createSelfDevelopmentManager, normalizePath, MAX_PATCH_BYTES }
