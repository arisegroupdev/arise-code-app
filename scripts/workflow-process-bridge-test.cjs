const assert = require('node:assert/strict')
const { createWorkflowProcessBridge } = require('../electron/workflow-process-bridge.cjs')

async function run() {
  const workflow = { id: 'wf-1', projectId: 'p-1', tasks: [{ id: 't-1', title: 'Build', status: 'running' }], checkpoints: [] }
  const jobs = new Map()
  let seq = 0
  const workflowEngine = {
    async get(id, projectId) { assert.equal(id, 'wf-1'); assert.equal(projectId, 'p-1'); return structuredClone(workflow) },
    async checkpoint(id, projectId, input) { const item = { id: `cp-${++seq}`, ...input, at: new Date().toISOString() }; workflow.checkpoints.push(item); return item }
  }
  const processManager = {
    async start(input) { const job = { id: 'job-1', projectId: input.projectId, script: input.script, status: 'running', stdout: '', stderr: '' }; jobs.set(job.id, job); return job },
    async get(id) { return jobs.get(id) || null },
    async cancel(id) { const job = jobs.get(id); if (job) job.status = 'canceled'; return { canceled: Boolean(job), job } }
  }
  const bridge = createWorkflowProcessBridge({ workflowEngine, processManager })
  const started = await bridge.start({ workflowId: 'wf-1', projectId: 'p-1', taskId: 't-1', script: 'build', summary: 'Compilar para validar.' })
  assert.equal(started.linked, true)
  assert.equal(workflow.checkpoints[0].type, 'process_started')
  const reused = await bridge.start({ workflowId: 'wf-1', projectId: 'p-1', taskId: 't-1', script: 'build', summary: 'Reutilizar job ativo.' })
  assert.equal(reused.reused, true)
  jobs.get('job-1').status = 'completed'; jobs.get('job-1').exitCode = 0
  const result = await bridge.get({ workflowId: 'wf-1', projectId: 'p-1', taskId: 't-1', jobId: 'job-1' })
  assert.equal(result.status, 'completed')
  assert.equal(result.taskCompleted, false)
  assert.equal(workflow.checkpoints.filter(item => item.type === 'process_terminal').length, 1)
  await bridge.get({ workflowId: 'wf-1', projectId: 'p-1', taskId: 't-1', jobId: 'job-1' })
  assert.equal(workflow.checkpoints.filter(item => item.type === 'process_terminal').length, 1)
  await assert.rejects(() => bridge.start({ workflowId: 'wf-1', projectId: 'p-1', taskId: 't-1', script: 'arbitrary', summary: 'x' }), /não permitido/)
  await assert.rejects(() => bridge.get({ workflowId: 'wf-1', projectId: 'p-1', taskId: 'other', jobId: 'job-1' }), /não encontrada/)
  console.log('Workflow Process Bridge: task-scoped process linkage, durable checkpoints, active-job reuse, terminal evidence and allowlist: PASS')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
