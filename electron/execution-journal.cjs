const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

function createExecutionJournal({ dataDirectory, maxRuns = 100 }) {
  const file = path.join(dataDirectory, 'agent-executions.json')
  let queue = Promise.resolve()
  async function read() {
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }
  async function mutate(fn) {
    const operation = queue.then(async () => {
      const runs = await read()
      const result = await fn(runs)
      await fs.mkdir(dataDirectory, { recursive: true })
      const temporary = `${file}.${process.pid}.tmp`
      await fs.writeFile(temporary, JSON.stringify(runs.slice(0, maxRuns), null, 2), 'utf8')
      await fs.rename(temporary, file)
      return result
    })
    queue = operation.catch(() => {})
    return operation
  }
  return {
    async start({ projectId, request, resumedFrom = null }) {
      const run = { id: crypto.randomUUID(), projectId: String(projectId), request: String(request || '').slice(0, 4000), status: 'running', resumedFrom, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), checkpoints: [], evidence: [] }
      await mutate(runs => { runs.unshift(run) })
      return run
    },
    async checkpoint(runId, checkpoint) {
      return mutate(runs => {
        const run = runs.find(item => item.id === runId)
        if (!run) return false
        run.checkpoints.push({ ...checkpoint, at: new Date().toISOString() })
        if (checkpoint.evidence) run.evidence.push(checkpoint.evidence)
        run.checkpoints = run.checkpoints.slice(-80)
        run.evidence = run.evidence.slice(-80)
        run.updatedAt = new Date().toISOString()
        return true
      })
    },
    async complete(runId, summary = '') {
      return mutate(runs => {
        const run = runs.find(item => item.id === runId)
        if (!run) return false
        run.status = 'completed'
        run.summary = String(summary).slice(0, 2000)
        run.updatedAt = new Date().toISOString()
        return true
      })
    },
    async interrupt(runId, reason = '') {
      return mutate(runs => {
        const run = runs.find(item => item.id === runId)
        if (!run) return false
        run.status = 'interrupted'
        run.interruption = String(reason).slice(0, 1000)
        run.updatedAt = new Date().toISOString()
        return true
      })
    },
    async recoverable(projectId) {
      return mutate(runs => {
        const run = runs.find(item => item.projectId === String(projectId) && ['running', 'interrupted'].includes(item.status) && !item.resumedAt)
        if (!run) return null
        run.status = 'interrupted'
        run.interruption = run.interruption || 'A execução anterior foi interrompida antes de registrar a conclusão.'
        run.updatedAt = new Date().toISOString()
        return JSON.parse(JSON.stringify(run))
      })
    },
    async markResumed(runId) {
      return mutate(runs => {
        const run = runs.find(item => item.id === runId)
        if (!run) return false
        run.resumedAt = new Date().toISOString()
        run.updatedAt = run.resumedAt
        return true
      })
    },
    async list(projectId) {
      const runs = await read()
      return runs.filter(run => run.projectId === String(projectId)).slice(0, 20).map(run => ({ id: run.id, status: run.status, request: run.request, createdAt: run.createdAt, updatedAt: run.updatedAt, checkpointCount: run.checkpoints.length, evidenceCount: run.evidence.length }))
    }
  }
}

module.exports = { createExecutionJournal }
