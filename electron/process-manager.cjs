const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const { npmCliInvocation, hiddenSpawnOptions } = require('./hidden-process.cjs')

const SCRIPT_ALLOWLIST = new Set(['dev', 'worker', 'test', 'build', 'start', 'preview', 'lint', 'typecheck'])
const MAX_LOG_CHARS = 80000

function createProcessManager({ dataDirectory, resolveProjectRoot, onActivity = () => {} }) {
  const jobs = new Map()
  let initialized = false
  const stateFile = path.join(dataDirectory, 'processes.json')
  const clean = job => ({ ...job, stdout: job.stdout.slice(-MAX_LOG_CHARS), stderr: job.stderr.slice(-MAX_LOG_CHARS) })
  async function persist() {
    await fs.mkdir(dataDirectory, { recursive: true })
    const snapshot = [...jobs.values()].map(clean)
    const temp = `${stateFile}.${crypto.randomBytes(4).toString('hex')}.tmp`
    await fs.writeFile(temp, JSON.stringify({ version: 1, jobs: snapshot }, null, 2), { flag: 'wx' })
    await fs.rename(temp, stateFile)
  }
  async function initialize() {
    if (initialized) return
    initialized = true
    await fs.mkdir(dataDirectory, { recursive: true })
    try {
      const saved = JSON.parse(await fs.readFile(stateFile, 'utf8'))
      for (const item of Array.isArray(saved.jobs) ? saved.jobs.slice(-100) : []) {
        if (!item || typeof item.id !== 'string') continue
        const recovered = { ...item, pid: null, status: ['running', 'starting'].includes(item.status) ? 'interrupted' : item.status, endedAt: item.endedAt || (['running', 'starting'].includes(item.status) ? new Date().toISOString() : null), stdout: String(item.stdout || '').slice(-MAX_LOG_CHARS), stderr: String(item.stderr || '').slice(-MAX_LOG_CHARS), recovered: true }
        jobs.set(recovered.id, recovered)
      }
      await persist()
    } catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  async function listScripts(projectId) {
    await initialize()
    const root = await resolveProjectRoot(projectId)
    const raw = await fs.readFile(path.join(root, 'package.json'), 'utf8')
    const pkg = JSON.parse(raw)
    return Object.keys(pkg.scripts || {}).filter(name => SCRIPT_ALLOWLIST.has(name)).sort().map(name => ({ name, command: `npm run ${name}`, longRunning: ['dev', 'worker', 'start', 'preview'].includes(name) }))
  }
  async function start({ projectId, script }) {
    await initialize()
    const name = String(script || '')
    if (!SCRIPT_ALLOWLIST.has(name)) throw new Error('Script não permitido pelo executor.')
    const cwd = await resolveProjectRoot(projectId)
    const pkg = JSON.parse(await fs.readFile(path.join(cwd, 'package.json'), 'utf8'))
    if (typeof pkg.scripts?.[name] !== 'string' || !pkg.scripts[name].trim()) throw new Error(`O package.json não declara o script ${name}.`)
    const active = [...jobs.values()].find(job => job.projectId === String(projectId) && job.script === name && ['starting', 'running'].includes(job.status))
    if (active) return { ...clean(active), alreadyRunning: true }
    const id = `proc-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`
    const job = { id, projectId: String(projectId), script: name, command: `npm run ${name}`, cwd, status: 'starting', pid: null, startedAt: new Date().toISOString(), endedAt: null, exitCode: null, signal: null, stdout: '', stderr: '', recovered: false }
    jobs.set(id, job)
    await persist()
    const env = {}
    for (const key of ['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','npm_config_cache']) if (process.env[key]) env[key] = process.env[key]
    const windows = process.platform === 'win32'
    const invocation = windows ? npmCliInvocation(['run', name], { ...process.env, ...env }) : { command: 'npm', args: ['run', name], env }
    const child = spawn(invocation.command, invocation.args, hiddenSpawnOptions({ cwd, env: invocation.env, ...(windows ? {} : { detached: true }) }))
    job.pid = child.pid || null
    job.status = 'running'
    job.process = child
    onActivity({ type: 'started', jobId: id, script: name, projectId: String(projectId) })
    child.stdout.on('data', chunk => { job.stdout = (job.stdout + chunk.toString()).slice(-MAX_LOG_CHARS) })
    child.stderr.on('data', chunk => { job.stderr = (job.stderr + chunk.toString()).slice(-MAX_LOG_CHARS) })
    child.on('error', error => { job.status = 'failed'; job.stderr = (job.stderr + `\n${error.message}`).slice(-MAX_LOG_CHARS); job.endedAt = new Date().toISOString(); job.process = null; persist().catch(() => {}) })
    child.on('close', (code, signal) => { if (job.status === 'canceling') job.status = 'canceled'; else if (job.status === 'running') job.status = code === 0 ? 'completed' : 'failed'; job.exitCode = code; job.signal = signal || null; job.endedAt = new Date().toISOString(); job.process = null; persist().catch(() => {}); onActivity({ type: job.status, jobId: id, script: name, exitCode: code }) })
    await persist()
    return clean(job)
  }
  async function get(idValue) {
    await initialize()
    const job = jobs.get(String(idValue || ''))
    if (!job) return null
    return clean(job)
  }
  async function list(projectId) {
    await initialize()
    return [...jobs.values()].filter(job => !projectId || job.projectId === String(projectId)).sort((a,b) => b.startedAt.localeCompare(a.startedAt)).slice(0,100).map(clean)
  }
  async function cancel(idValue) {
    await initialize()
    const job = jobs.get(String(idValue || ''))
    if (!job || !['starting','running'].includes(job.status) || !job.process) return { canceled: false, job: job ? clean(job) : null }
    job.status = 'canceling'
    const child = job.process
    if (process.platform === 'win32' && child.pid) {
      const killer = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], hiddenSpawnOptions({ stdio: 'ignore' }))
      killer.on('error', () => { try { child.kill() } catch {} })
    } else {
      try { process.kill(-child.pid, 'SIGTERM') } catch { try { child.kill('SIGTERM') } catch {} }
    }
    await persist()
    return { canceled: true, job: clean(job) }
  }
  return { initialize, listScripts, start, get, list, cancel }
}
module.exports = { createProcessManager, SCRIPT_ALLOWLIST }
