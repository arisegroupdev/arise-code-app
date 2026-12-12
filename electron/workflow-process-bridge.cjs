const ALLOWED_SCRIPTS = new Set(['dev', 'worker', 'test', 'build', 'start', 'preview', 'lint', 'typecheck'])
const TERMINAL = new Set(['completed', 'failed', 'canceled', 'interrupted'])

function createWorkflowProcessBridge({ workflowEngine, processManager }) {
  if (!workflowEngine || !processManager) throw new Error('WorkflowProcessBridge exige workflowEngine e processManager.')

  async function getTask(workflowId, projectId, taskId) {
    const workflow = await workflowEngine.get(workflowId, projectId)
    const task = workflow.tasks.find(item => item.id === String(taskId || ''))
    if (!task) throw new Error('Tarefa não encontrada no workflow informado.')
    if (task.status !== 'running') throw new Error('A tarefa precisa estar em execução antes de iniciar ou consultar um processo vinculado.')
    return { workflow, task }
  }

  async function start({ workflowId, projectId, taskId, script, summary }) {
    const { workflow, task } = await getTask(workflowId, projectId, taskId)
    const name = String(script || '')
    if (!ALLOWED_SCRIPTS.has(name)) throw new Error('Script não permitido pelo executor de processos.')
    if (!String(summary || '').trim()) throw new Error('Informe a finalidade do processo vinculado.')
    const existing = (workflow.checkpoints || []).find(item => item.taskId === task.id && item.type === 'process_started' && item.evidence?.script === name && item.evidence?.jobId)
    if (existing) {
      const current = await processManager.get(existing.evidence.jobId)
      if (current && ['starting', 'running', 'canceling'].includes(current.status)) return { ...current, linked: true, reused: true }
    }
    const job = await processManager.start({ projectId, script: name })
    await workflowEngine.checkpoint(workflowId, projectId, {
      taskId: task.id,
      type: 'process_started',
      detail: `Processo npm ${name} vinculado à tarefa ${task.title}. ${String(summary).slice(0, 800)}`,
      evidence: { jobId: job.id, script: name, status: job.status, projectId: String(projectId) }
    })
    return { ...job, linked: true, workflowId, taskId: task.id }
  }

  async function get({ workflowId, projectId, taskId, jobId }) {
    const { workflow, task } = await getTask(workflowId, projectId, taskId)
    const link = (workflow.checkpoints || []).find(item => item.taskId === task.id && item.type === 'process_started' && item.evidence?.jobId === String(jobId || ''))
    if (!link) throw new Error('O processo solicitado não está vinculado a esta tarefa e a este workflow.')
    const job = await processManager.get(jobId)
    if (!job) throw new Error('O executor não encontrou o processo vinculado; consulte o histórico de processos do projeto.')
    if (TERMINAL.has(job.status)) {
      const recorded = (workflow.checkpoints || []).some(item => item.taskId === task.id && item.type === 'process_terminal' && item.evidence?.jobId === job.id)
      if (!recorded) await workflowEngine.checkpoint(workflowId, projectId, {
        taskId: task.id,
        type: 'process_terminal',
        detail: `Processo npm ${job.script} terminou com status ${job.status}. A tarefa permanece sob verificação do agente.`,
        evidence: { jobId: job.id, script: job.script, status: job.status, exitCode: job.exitCode, signal: job.signal }
      })
    }
    return { ...job, linked: true, workflowId, taskId: task.id, taskCompleted: false, note: 'O término do processo é evidência de execução, não comprova sozinho a entrega da tarefa. Inspecione os artefatos e registre verificação antes de concluir.' }
  }

  async function cancel({ workflowId, projectId, taskId, jobId }) {
    const { workflow } = await getTask(workflowId, projectId, taskId)
    const linked = (workflow.checkpoints || []).some(item => item.taskId === String(taskId) && item.type === 'process_started' && item.evidence?.jobId === String(jobId || ''))
    if (!linked) throw new Error('O processo solicitado não está vinculado à tarefa informada.')
    return processManager.cancel(jobId)
  }

  return { start, get, cancel }
}

module.exports = { createWorkflowProcessBridge, ALLOWED_SCRIPTS }
