const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const MAX_WORKFLOWS = 100
const MAX_TASKS = 20
const TASK_STATES = new Set(['pending', 'running', 'completed', 'failed', 'blocked', 'cancelled'])
const BLOCK_TYPES = new Set(['approval', 'security', 'operational', 'interruption', 'unknown'])

function createWorkflowEngine({ dataDirectory }) {
  const file = path.join(dataDirectory, 'workflows.json')
  const learningFile = path.join(dataDirectory, 'production-learnings.json')
  const experienceFile = path.join(dataDirectory, 'production-experiences.json')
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
      const workflows = await read()
      const result = await fn(workflows)
      await fs.mkdir(dataDirectory, { recursive: true })
      const temp = `${file}.${process.pid}.tmp`
      await fs.writeFile(temp, JSON.stringify(workflows.slice(0, MAX_WORKFLOWS), null, 2), 'utf8')
      await fs.rename(temp, file)
      return result
    })
    queue = operation.catch(() => {})
    return operation
  }

  async function readLearnings() {
    try {
      const parsed = JSON.parse(await fs.readFile(learningFile, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }

  async function readExperiences() {
    try {
      const parsed = JSON.parse(await fs.readFile(experienceFile, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }

  async function mutateExperiences(fn) {
    const operation = queue.then(async () => {
      const experiences = await readExperiences()
      const result = await fn(experiences)
      await fs.mkdir(dataDirectory, { recursive: true })
      const temp = `${experienceFile}.${process.pid}.tmp`
      await fs.writeFile(temp, JSON.stringify(experiences.slice(0, 1000), null, 2), 'utf8')
      await fs.rename(temp, experienceFile)
      return result
    })
    queue = operation.catch(() => {})
    return operation
  }

  async function mutateLearnings(fn) {
    const operation = queue.then(async () => {
      const learnings = await readLearnings()
      const result = await fn(learnings)
      await fs.mkdir(dataDirectory, { recursive: true })
      const temp = `${learningFile}.${process.pid}.tmp`
      await fs.writeFile(temp, JSON.stringify(learnings.slice(0, 500), null, 2), 'utf8')
      await fs.rename(temp, learningFile)
      return result
    })
    queue = operation.catch(() => {})
    return operation
  }

  function find(workflows, id, projectId) {
    const workflow = workflows.find(item => item.id === String(id) && item.projectId === String(projectId))
    if (!workflow) throw new Error('Fluxo de trabalho não encontrado neste projeto.')
    return workflow
  }

  function isVerifiedEvidence(evidence, workflow) {
    if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return false
    // Direct, explicit verification signals retained for existing workflows/tests.
    if (evidence.status === 'verified' || evidence.status === 'pass' || evidence.success === true || evidence.exitCode === 0) return true
    // Canonical write_project_file result: { saved, verification: { status, method, sha256, bytes } }.
    const readBack = evidence.verification
    const canonicalReadBack = Boolean(
      evidence.saved === true && readBack && typeof readBack === 'object' &&
      readBack.status === 'verified' && readBack.method === 'read_back_sha256' &&
      typeof readBack.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(readBack.sha256) &&
      Number.isInteger(readBack.bytes) && readBack.bytes >= 0
    )
    // Compatibility with checkpoints already persisted by the conversational agent.
    // This legacy shape records the same read-back proof as flat fields.
    const flattenedReadBack = Boolean(
      evidence.writeVerification === 'verified' &&
      typeof evidence.path === 'string' && evidence.path.trim().length > 0 &&
      typeof evidence.expectedContent === 'string' &&
      typeof evidence.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(evidence.sha256) &&
      Number.isInteger(evidence.bytes) && evidence.bytes >= Buffer.byteLength(evidence.expectedContent, 'utf8')
    )
    // Project inventory verification: structured evidence produced by a bounded
    // project scan. It is accepted only for the same project and with complete,
    // non-truncated scan metadata plus valid source digests.
    const inventory = evidence.listing
    const inventoryGroups = inventory && typeof inventory === 'object'
      ? Object.values(inventory)
      : []
    const validInventory = Boolean(
      workflow && typeof evidence.sourceProjectId === 'string' &&
      evidence.sourceProjectId === workflow.projectId &&
      inventory && typeof inventory === 'object' && !Array.isArray(inventory) &&
      inventory.root && Number.isInteger(inventory.root.scanned) && inventory.root.scanned > 0 &&
      inventoryGroups.length > 0 && inventoryGroups.every(group =>
        group && typeof group === 'object' &&
        Number.isInteger(group.scanned) && group.scanned >= 0 &&
        group.truncated === false
      ) &&
      evidence.sourceSha256 && typeof evidence.sourceSha256 === 'object' &&
      !Array.isArray(evidence.sourceSha256) &&
      Object.keys(evidence.sourceSha256).length > 0 &&
      Object.values(evidence.sourceSha256).every(hash => typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash)) &&
      Array.isArray(evidence.notInspected) &&
      typeof evidence.productionExecutedInThisResumption === 'boolean'
    )
    return canonicalReadBack || flattenedReadBack || validInventory
  }

  function hasVerifiedCompletion(workflow, taskId) {
    return (workflow.checkpoints || []).some(item => item.taskId === taskId && item.type === 'verification' && isVerifiedEvidence(item.evidence, workflow))
  }

  function summarize(workflow) {
    const counts = { total: workflow.tasks.length, pending: 0, running: 0, completed: 0, verifiedCompleted: 0, failed: 0, blocked: 0, cancelled: 0 }
    for (const task of workflow.tasks) {
      counts[task.status] = (counts[task.status] || 0) + 1
      if (task.status === 'completed' && hasVerifiedCompletion(workflow, task.id)) counts.verifiedCompleted += 1
    }
    const missingVerificationTaskIds = workflow.tasks.filter(task => task.status === 'completed' && !hasVerifiedCompletion(workflow, task.id)).map(task => task.id)
    const integrity = { allCompletionsVerified: missingVerificationTaskIds.length === 0, missingVerificationTaskIds }
    return { ...workflow, progress: counts.total ? Math.round(counts.verifiedCompleted / counts.total * 100) : 0, counts, integrity }
  }

  function refreshStatus(workflow) {
    const previousStatus = workflow.status
    const tasks = workflow.tasks
    const allCompleted = tasks.length > 0 && tasks.every(task => task.status === 'completed')
    const missingVerification = allCompleted ? tasks.filter(task => !hasVerifiedCompletion(workflow, task.id)) : []
    if (allCompleted && missingVerification.length === 0) {
      workflow.status = 'completed'
      workflow.completedAt = workflow.completedAt || new Date().toISOString()
      workflow.pauseReason = ''
    } else if (allCompleted && missingVerification.length > 0) {
      workflow.status = 'paused'
      workflow.pauseReason = `Integridade pendente: ${missingVerification.length} tarefa(s) concluída(s) sem checkpoint de verificação válido.`
      workflow.integrityIssue = { type: 'completion_without_verification', taskIds: missingVerification.map(task => task.id) }
    } else if (tasks.some(task => task.status === 'failed')) workflow.status = 'failed'
    else if (tasks.some(task => task.status === 'running')) workflow.status = 'running'
    else if (tasks.some(task => task.status === 'blocked')) workflow.status = 'paused'
    else if (workflow.status !== 'cancelled' && workflow.status !== 'paused') workflow.status = 'ready'
    if (workflow.status !== previousStatus) workflow.updatedAt = new Date().toISOString()
    return workflow.status
  }

  return {
    async create({ projectId, goal, summary = '', tasks }) {
      const project = String(projectId || '')
      const objective = String(goal || '').trim().slice(0, 8000)
      if (!project || !objective) throw new Error('O fluxo precisa de um projeto e um objetivo.')
      if (!Array.isArray(tasks) || tasks.length < 2 || tasks.length > MAX_TASKS) throw new Error(`O fluxo deve conter de 2 a ${MAX_TASKS} tarefas.`)
      const ids = new Set(tasks.map(task => String(task.id || '')))
      if (ids.size !== tasks.length || ids.has('')) throw new Error('As tarefas do fluxo precisam ter identificadores únicos.')
      const normalized = tasks.map((task, index) => {
        const dependsOn = Array.isArray(task.dependsOn) ? task.dependsOn.map(String) : []
        if (dependsOn.some(id => !ids.has(id) || id === String(task.id))) throw new Error(`Dependência inválida na tarefa ${index + 1}.`)
        return {
          id: String(task.id), title: String(task.title || '').trim().slice(0, 180),
          description: String(task.description || '').slice(0, 4000), specialist: String(task.specialist || 'core').slice(0, 80),
          dependsOn, steps: (Array.isArray(task.steps) ? task.steps : []).slice(0, 12).map(step => ({ title: String(step.title || step).slice(0, 180), status: 'pending' })),
          status: 'pending', attempts: 0, result: '', error: '', blockType: null, blockReason: '', lastBlockReason: '', startedAt: null, completedAt: null
        }
      })
      for (const task of normalized) {
        if (task.dependsOn.some(dep => normalized.findIndex(item => item.id === dep) >= normalized.findIndex(item => item.id === task.id))) throw new Error('O fluxo contém dependência circular ou fora da ordem topológica.')
      }
      const workflow = { id: crypto.randomUUID(), projectId: project, goal: objective, summary: String(summary).slice(0, 2000), status: 'ready', tasks: normalized, checkpoints: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), completedAt: null }
      await mutate(workflows => { workflows.unshift(workflow) })
      return summarize(workflow)
    },
    async list(projectId) {
      return mutate(workflows => {
        const selected = workflows.filter(item => item.projectId === String(projectId)).slice(0, 20)
        for (const workflow of selected) refreshStatus(workflow)
        return selected.map(summarize)
      })
    },
    async get(id, projectId) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        refreshStatus(workflow)
        return summarize(workflow)
      })
    },
    async start(id, projectId) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        refreshStatus(workflow)
        if (workflow.status === 'cancelled') throw new Error('Este fluxo foi cancelado e não pode ser reiniciado.')
        if (workflow.status === 'completed') throw new Error('Este fluxo já foi concluído e verificado.')
        const legacyUnverified = workflow.tasks.filter(task => task.status === 'completed' && !hasVerifiedCompletion(workflow, task.id))
        if (workflow.status === 'completed' && legacyUnverified.length === 0) throw new Error('Este fluxo já foi concluído e verificado.')
        if (legacyUnverified.length) {
          const now = new Date().toISOString()
          for (const task of legacyUnverified) {
            task.previousUnverifiedResult = task.result || ''
            task.status = 'pending'
            task.resumeFromInterrupted = true
            task.completedAt = null
            workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'legacy_completion_reopened', detail: 'Conclusão legada sem checkpoint de verificação válido reaberta para inspeção segura dos artefatos antes de ser aceita.', evidence: { previousStatus: 'completed', previousResultPreserved: Boolean(task.previousUnverifiedResult), reason: 'missing_verification_checkpoint' }, at: now })
          }
          workflow.checkpoints = workflow.checkpoints.slice(-200)
        }
        const protectedBlocks = workflow.tasks.filter(task => task.status === 'blocked' && ['approval', 'security', 'unknown', null, undefined].includes(task.blockType))
        if (protectedBlocks.length) {
          const details = protectedBlocks.map(task => `${task.title} [taskId=${task.id}; blockType=${task.blockType || 'null'}; status=${task.status}]: ${task.blockReason || task.error || 'motivo não classificado'}`).join('; ')
          throw new Error(`Retomada recusada por bloqueio protegido ou não classificado. Nenhum estado foi alterado. Revise cada tarefa individualmente antes de retomar: ${details}`)
        }
        for (const task of workflow.tasks) {
          if (task.status === 'blocked' && ['operational', 'interruption'].includes(task.blockType)) {
            task.lastBlockReason = task.blockReason || task.error || 'Interrupção operacional recuperável.'
            task.status = 'pending'; task.resumeFromInterrupted = true; task.lastInterruptionAt = new Date().toISOString(); task.error = ''; task.blockReason = ''; task.blockType = null
            workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'operational_block_recovered', detail: 'Bloqueio operacional classificado foi convertido em retomada pendente, preservando os artefatos existentes.', evidence: { previousBlockType: 'operational', preserveExistingArtifacts: true }, at: new Date().toISOString() })
          }
          if (task.status === 'failed') { task.status = 'pending'; task.error = ''; task.startedAt = null; task.completedAt = null; task.resumeFromInterrupted = true }
        }
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.status = 'running'
        workflow.pauseReason = ''
        workflow.resumeCount = Number(workflow.resumeCount || 0) + (workflow.startedAt ? 1 : 0)
        workflow.startedAt = workflow.startedAt || new Date().toISOString()
        workflow.updatedAt = new Date().toISOString()
        return summarize(workflow)
      })
    },
    async prepareResume(id, projectId, reason = 'Limite da etapa de execução atingido; o fluxo será continuado em uma nova etapa.') {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        if (['completed', 'cancelled'].includes(workflow.status)) return summarize(workflow)
        const now = new Date().toISOString()
        const interrupted = workflow.tasks.filter(task => task.status === 'running')
        for (const task of interrupted) {
          task.status = 'pending'
          task.resumeFromInterrupted = true
          task.lastInterruptionAt = now
          task.error = ''
          workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'interruption', detail: String(reason).slice(0, 2000), evidence: { status: 'resume_required', attempts: task.attempts, preserveExistingArtifacts: true }, at: now })
        }
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.status = 'paused'
        workflow.pauseReason = String(reason).slice(0, 1200)
        workflow.updatedAt = now
        return summarize(workflow)
      })
    },
    async recoverInterrupted() {
      return mutate(workflows => {
        const recovered = []
        const now = new Date().toISOString()
        for (const workflow of workflows) {
          if (workflow.status !== 'running' && !workflow.tasks.some(task => task.status === 'running')) continue
          const interrupted = workflow.tasks.filter(task => task.status === 'running')
          for (const task of interrupted) {
            task.status = 'pending'
            task.resumeFromInterrupted = true
            task.lastInterruptionAt = now
            task.error = ''
            workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'app_restart_recovery', detail: 'O aplicativo foi encerrado ou reiniciado durante esta tarefa. Retome verificando os artefatos existentes antes de repetir qualquer gravação.', evidence: { status: 'resume_required', attempts: task.attempts, preserveExistingArtifacts: true }, at: now })
          }
          workflow.checkpoints = workflow.checkpoints.slice(-200)
          workflow.status = 'paused'
          workflow.pauseReason = 'Execução interrompida pelo encerramento ou reinício do aplicativo. Retomada segura disponível.'
          workflow.updatedAt = now
          recovered.push(workflow.id)
        }
        return recovered
      })
    },
    async claimNextTask(id, projectId) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        if (['completed', 'cancelled'].includes(workflow.status)) throw new Error(`Este fluxo está encerrado no estado ${workflow.status}.`)
        const protectedBlocks = workflow.tasks.filter(task => task.status === 'blocked' && ['approval', 'security', 'unknown', null, undefined].includes(task.blockType))
        if (protectedBlocks.length) throw new Error(`Não é possível selecionar uma tarefa enquanto houver bloqueios protegidos: ${protectedBlocks.map(task => task.title).join('; ')}`)
        const alreadyRunning = workflow.tasks.find(task => task.status === 'running')
        if (alreadyRunning) return { task: alreadyRunning, workflow: summarize(workflow), claimed: false, reason: 'existing_running_task' }
        const eligible = workflow.tasks.find(task => task.status === 'pending' && task.dependsOn.every(dep => workflow.tasks.find(item => item.id === dep)?.status === 'completed'))
        if (!eligible) {
          refreshStatus(workflow)
          return { task: null, workflow: summarize(workflow), claimed: false, reason: workflow.tasks.every(task => task.status === 'completed') ? 'completed' : 'no_eligible_task' }
        }
        const now = new Date().toISOString()
        eligible.status = 'running'
        eligible.attempts = Number(eligible.attempts || 0) + 1
        eligible.startedAt = eligible.startedAt || now
        workflow.status = 'running'
        workflow.pauseReason = ''
        workflow.updatedAt = now
        workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: eligible.id, type: 'orchestrator_task_claimed', detail: 'O orquestrador selecionou deterministicamente a próxima tarefa elegível após verificar suas dependências.', evidence: { status: 'running', attempts: eligible.attempts, dependencyIds: [...eligible.dependsOn], dependencyStates: eligible.dependsOn.map(dep => ({ id: dep, status: workflow.tasks.find(item => item.id === dep)?.status })) }, at: now })
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        return { task: eligible, workflow: summarize(workflow), claimed: true, reason: 'claimed' }
      })
    },
    async appendTasks(id, projectId, parentTaskId, reason, inputs = []) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        if (['completed', 'cancelled'].includes(workflow.status)) throw new Error('Não é possível replanejar um workflow encerrado.')
        const parent = workflow.tasks.find(item => item.id === String(parentTaskId))
        if (!parent || parent.status !== 'running') throw new Error('O replanejamento exige uma tarefa-pai atualmente em execução.')
        if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 5) throw new Error('O replanejamento deve adicionar de 1 a 5 tarefas por chamada.')
        if (workflow.tasks.length + inputs.length > MAX_TASKS) throw new Error(`O limite de ${MAX_TASKS} tarefas por workflow seria excedido.`)

        const existingIds = new Set(workflow.tasks.map(task => task.id))
        const ids = inputs.map(() => crypto.randomUUID())
        const normalized = inputs.map((input, index) => {
          const title = String(input?.title || '').trim().slice(0, 180)
          if (!title) throw new Error(`A tarefa adaptativa ${index + 1} precisa de título.`)
          const explicitDeps = Array.isArray(input.dependsOn) ? input.dependsOn.map(String) : []
          if (explicitDeps.some(dep => !existingIds.has(dep))) throw new Error(`A tarefa adaptativa ${index + 1} referencia uma dependência que não pertence ao workflow.`)
          const indexDeps = Array.isArray(input.dependsOnIndexes) ? input.dependsOnIndexes : []
          if (indexDeps.some(dep => !Number.isInteger(dep) || dep < 0 || dep >= index)) throw new Error(`A tarefa adaptativa ${index + 1} contém dependência interna inválida ou fora de ordem.`)
          const dependsOn = [...new Set([...explicitDeps, ...indexDeps.map(dep => ids[dep])])]
          if (index === 0 && !dependsOn.includes(parent.id)) throw new Error('A primeira tarefa adaptativa precisa depender da tarefa-pai em execução.')
          if (index > 0 && !dependsOn.includes(parent.id) && !indexDeps.length) throw new Error('Cada tarefa adaptativa posterior precisa depender da tarefa-pai ou de uma tarefa anterior deste lote.')
          return {
            id: ids[index],
            title,
            description: String(input.description || '').slice(0, 4000),
            specialist: String(input.specialist || 'core').slice(0, 80),
            dependsOn,
            steps: (Array.isArray(input.steps) ? input.steps : []).slice(0, 12).map(step => ({ title: String(step.title || step).slice(0, 180), status: 'pending' })),
            status: 'pending', attempts: 0, result: '', error: '', blockType: null, blockReason: '',
            lastBlockReason: '', startedAt: null, completedAt: null, adaptive: true, parentTaskId: parent.id
          }
        })
        const now = new Date().toISOString()
        workflow.tasks.push(...normalized)
        workflow.checkpoints.push({
          id: crypto.randomUUID(), taskId: parent.id, type: 'workflow_replanned',
          detail: String(reason || 'O agente adaptou o plano após descobrir trabalho necessário.').slice(0, 2000),
          evidence: { parentTaskId: parent.id, addedTaskIds: ids, addedTaskCount: normalized.length, adaptive: true, dependencyMap: normalized.map(task => ({ taskId: task.id, dependsOn: task.dependsOn })) },
          at: now
        })
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.updatedAt = now
        refreshStatus(workflow)
        return { workflow: summarize(workflow), addedTasks: normalized }
      })
    },
    async updateTask(id, projectId, taskId, patch = {}) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        const task = workflow.tasks.find(item => item.id === String(taskId))
        if (!task) throw new Error('Tarefa não encontrada neste fluxo.')
        const status = String(patch.status || task.status)
        if (!TASK_STATES.has(status)) throw new Error('Estado de tarefa inválido.')
        if (task.status === 'blocked' && ['approval', 'security', 'unknown', null, undefined].includes(task.blockType) && status !== 'blocked') {
          throw new Error('Este bloqueio protegido não pode ser removido por atualização comum. Resolva a aprovação/autorização pelo fluxo próprio ou revise um bloqueio legado operacional.')
        }
        if (status === 'running' && task.status === 'blocked') throw new Error('Uma tarefa bloqueada precisa ter o bloqueio resolvido antes de voltar à execução.')
        if (status === 'running') {
          if (task.status === 'completed') throw new Error('Uma tarefa concluída não pode voltar a executar automaticamente.')
          const incomplete = task.dependsOn.filter(dep => workflow.tasks.find(item => item.id === dep)?.status !== 'completed')
          if (incomplete.length) throw new Error('Esta tarefa ainda possui dependências não concluídas.')
          task.attempts += 1
          task.startedAt = task.startedAt || new Date().toISOString()
        }
        if (status === 'completed' && task.status !== 'running') throw new Error('Somente uma tarefa em execução pode ser concluída.')
        if (status === 'completed' && !hasVerifiedCompletion(workflow, task.id)) throw new Error('A tarefa não pode ser concluída sem checkpoint verification com evidência válida. Registre a verificação antes de atualizar o estado.')
        task.status = status
        if (patch.summary !== undefined) task.result = String(patch.summary).slice(0, 2000)
        if (patch.error !== undefined) task.error = String(patch.error).slice(0, 1200)
        if (status === 'blocked') {
          const requestedBlockType = String(patch.blockType || task.blockType || 'unknown')
          task.blockType = BLOCK_TYPES.has(requestedBlockType) ? requestedBlockType : 'unknown'
          task.blockReason = String(patch.blockReason || patch.error || task.blockReason || '').slice(0, 1200)
        } else if (status !== 'running') { task.blockType = null; task.blockReason = '' }
        if (status === 'completed') task.completedAt = new Date().toISOString()
        if (status === 'pending') { task.error = ''; task.result = ''; task.startedAt = null; task.completedAt = null }
        refreshStatus(workflow)
        if (workflow.status === 'completed') workflow.completedAt = new Date().toISOString()
        return summarize(workflow)
      })
    },
    async resolveOperationalBlock(id, projectId, taskId, userConfirmed = false) {
      if (userConfirmed !== true) throw new Error('A retomada exige confirmação explícita do usuário após revisar o motivo do bloqueio.')
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        const task = workflow.tasks.find(item => item.id === String(taskId))
        if (!task) throw new Error('Tarefa não encontrada neste fluxo.')
        if (task.status !== 'blocked') throw new Error('Somente uma tarefa bloqueada pode ser reclassificada.')
        if (['approval', 'security'].includes(task.blockType)) throw new Error('Este bloqueio exige aprovação ou autorização de segurança e não pode ser reclassificado como operacional.')
        const riskText = `${task.title} ${task.description} ${task.blockReason || ''} ${task.error || ''}`
        const protectedPattern = /aprova[cç][aã]o|approval|seguran[cç]a|security|credencial|senha|secret|pagamento|payment|compra|purchase|publica[cç][aã]o|publish|deploy|exclus[aã]o|delete|apagar|irrevers[ií]vel|external action/i
        if (protectedPattern.test(riskText)) throw new Error('O conteúdo da tarefa indica possível ação protegida. Não é permitido reclassificar este bloqueio como operacional.')
        const now = new Date().toISOString()
        const previousBlockType = task.blockType || 'unknown'
        const previousReason = task.blockReason || task.error || 'Motivo legado não classificado.'
        task.lastBlockReason = previousReason
        task.status = 'pending'
        task.blockType = null
        task.blockReason = ''
        task.error = ''
        task.resumeFromInterrupted = true
        task.lastInterruptionAt = now
        workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'user_confirmed_operational_recovery', detail: 'O usuário revisou o bloqueio legado e confirmou que esta tarefa não exige aprovação nem autorização de segurança. Retomada operacional liberada.', evidence: { userConfirmed: true, previousBlockType, previousReason, preserveExistingArtifacts: true }, at: now })
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.status = 'paused'
        workflow.pauseReason = 'Bloqueio operacional legado resolvido com confirmação explícita. Retomada disponível.'
        workflow.updatedAt = now
        return summarize(workflow)
      })
    },
    async checkpoint(id, projectId, input = {}) {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        const task = workflow.tasks.find(item => item.id === String(input.taskId || ''))
        if (!task) throw new Error('Checkpoint precisa apontar para uma tarefa deste fluxo.')
        const checkpoint = { id: crypto.randomUUID(), taskId: task.id, type: String(input.type || 'note').slice(0, 40), detail: String(input.detail || '').slice(0, 2000), evidence: input.evidence && typeof input.evidence === 'object' ? input.evidence : null, at: new Date().toISOString() }
        workflow.checkpoints.push(checkpoint)
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.updatedAt = checkpoint.at
        return checkpoint
      })
    },
    async recordLearning({ projectId, workflowId, taskId, category = 'other', problem, cause, solution, verification }) {
      const workflows = await read()
      const workflow = find(workflows, workflowId, projectId)
      const task = workflow.tasks.find(item => item.id === String(taskId))
      if (!task || task.status !== 'completed') throw new Error('O aprendizado só pode ser registrado depois que a tarefa correspondente estiver concluída.')
      const verifiedCheckpoint = workflow.checkpoints.some(item => item.taskId === task.id && item.type === 'verification' && item.evidence && (item.evidence.status === 'verified' || item.evidence.status === 'pass' || item.evidence.success === true || item.evidence.exitCode === 0))
      if (!verifiedCheckpoint) throw new Error('O aprendizado não foi salvo: registre primeiro um checkpoint de verificação com evidência concreta (status verified/pass, success=true ou exitCode=0).')
      const allowedCategories = new Set(['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'])
      const lesson = {
        id: crypto.randomUUID(), projectId: String(projectId), workflowId: workflow.id, taskId: task.id,
        category: allowedCategories.has(String(category)) ? String(category) : 'other',
        problem: String(problem || '').trim().slice(0, 1200), cause: String(cause || '').trim().slice(0, 1200),
        solution: String(solution || '').trim().slice(0, 1800), verification: String(verification || '').trim().slice(0, 1200),
        status: 'validated', createdAt: new Date().toISOString()
      }
      if (!lesson.problem || !lesson.solution || !lesson.verification) throw new Error('O aprendizado precisa registrar problema, solução e verificação.')
      await mutateLearnings(learnings => {
        const duplicate = learnings.find(item => item.projectId === lesson.projectId && item.category === lesson.category && item.problem.toLowerCase() === lesson.problem.toLowerCase() && item.solution === lesson.solution)
        if (duplicate) { duplicate.verification = lesson.verification; duplicate.workflowId = lesson.workflowId; duplicate.taskId = lesson.taskId; duplicate.updatedAt = new Date().toISOString(); return duplicate }
        learnings.unshift(lesson)
        return lesson
      })
      return lesson
    },
    async recordAgentLearning({ projectId, category = 'other', problem, cause = '', solution, verification, evidence }) {
      const proof = evidence && typeof evidence === 'object' ? evidence : null
      const evidenceVerified = proof && (proof.status === 'verified' || proof.status === 'pass' || proof.success === true || proof.exitCode === 0)
      const hasSource = proof && (proof.type === 'project_command' && ['npm-test', 'npm-build'].includes(String(proof.commandId || '')) && String(proof.scope || '') || (proof.path && proof.sha256))
      if (!evidenceVerified || !hasSource) throw new Error('Aprendizado não salvo: é necessária evidência verificada de teste ou leitura de arquivo nesta execução.')
      const allowedCategories = new Set(['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'])
      const lesson = {
        id: crypto.randomUUID(), projectId: String(projectId), workflowId: null, taskId: null,
        category: allowedCategories.has(String(category)) ? String(category) : 'other',
        problem: String(problem || '').trim().slice(0, 1200), cause: String(cause || '').trim().slice(0, 1200),
        solution: String(solution || '').trim().slice(0, 1800), verification: String(verification || '').trim().slice(0, 1200),
        evidence: proof, status: 'validated', source: 'agent_execution', createdAt: new Date().toISOString()
      }
      if (!lesson.problem || !lesson.solution || !lesson.verification) throw new Error('Aprendizado precisa registrar problema, solução e verificação.')
      await mutateLearnings(learnings => {
        const duplicate = learnings.find(item => item.projectId === lesson.projectId && item.source === 'agent_execution' && item.problem.toLowerCase() === lesson.problem.toLowerCase() && item.solution === lesson.solution)
        if (duplicate) { duplicate.cause = lesson.cause; duplicate.verification = lesson.verification; duplicate.evidence = lesson.evidence; duplicate.updatedAt = new Date().toISOString(); return duplicate }
        learnings.unshift(lesson)
        return lesson
      })
      return lesson
    },
    async recordExperience({ projectId, workflowId, taskId, category = 'other', problem, cause = '', action, outcome = '', evidence = '' }) {
      const workflows = await read()
      const workflow = find(workflows, workflowId, projectId)
      const task = workflow.tasks.find(item => item.id === String(taskId))
      if (!task) throw new Error('A experiência precisa apontar para uma tarefa deste fluxo.')
      const allowedCategories = new Set(['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'])
      const experience = { id: crypto.randomUUID(), projectId: String(projectId), workflowId: workflow.id, taskId: task.id, category: allowedCategories.has(String(category)) ? String(category) : 'other', problem: String(problem || '').trim().slice(0, 1200), cause: String(cause || '').trim().slice(0, 1200), action: String(action || '').trim().slice(0, 1800), outcome: String(outcome || '').trim().slice(0, 1200), evidence: String(evidence || '').trim().slice(0, 1200), status: 'observed_unverified', createdAt: new Date().toISOString() }
      if (!experience.problem || !experience.action || !experience.outcome) throw new Error('A experiência precisa registrar problema, ação e resultado observado.')
      await mutateExperiences(items => {
        const duplicate = items.find(item => item.projectId === experience.projectId && item.workflowId === experience.workflowId && item.taskId === experience.taskId && item.problem.toLowerCase() === experience.problem.toLowerCase() && item.action === experience.action)
        if (duplicate) { duplicate.outcome = experience.outcome; duplicate.evidence = experience.evidence; duplicate.updatedAt = new Date().toISOString(); return duplicate }
        items.unshift(experience)
        return experience
      })
      return experience
    },
    async recordAgentExperience({ projectId, category = 'other', problem, cause = '', action, outcome = '', evidence = '' }) {
      const allowedCategories = new Set(['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'])
      const experience = { id: crypto.randomUUID(), projectId: String(projectId), workflowId: null, taskId: null, category: allowedCategories.has(String(category)) ? String(category) : 'other', problem: String(problem || '').trim().slice(0, 1200), cause: String(cause || '').trim().slice(0, 1200), action: String(action || '').trim().slice(0, 1800), outcome: String(outcome || '').trim().slice(0, 1200), evidence: String(evidence || '').trim().slice(0, 1200), status: 'observed_unverified', source: 'agent_execution', createdAt: new Date().toISOString() }
      if (!experience.problem || !experience.action || !experience.outcome) throw new Error('A experiência precisa registrar problema, ação e resultado observado.')
      await mutateExperiences(items => {
        const duplicate = items.find(item => item.projectId === experience.projectId && item.source === 'agent_execution' && item.problem.toLowerCase() === experience.problem.toLowerCase() && item.action === experience.action)
        if (duplicate) { duplicate.outcome = experience.outcome; duplicate.evidence = experience.evidence; duplicate.updatedAt = new Date().toISOString(); return duplicate }
        items.unshift(experience)
        return experience
      })
      return experience
    },
    async listExperiences(projectId, limit = 20) {
      const experiences = await readExperiences()
      return experiences.filter(item => item.projectId === String(projectId)).slice(0, Math.max(1, Math.min(50, Number(limit) || 20)))
    },
    async listLearnings(projectId, limit = 20) {
      const learnings = await readLearnings()
      return learnings.filter(item => item.projectId === String(projectId) && item.status === 'validated').slice(0, Math.max(1, Math.min(50, Number(limit) || 20)))
    },
    async nextReady(id, projectId) {
      const workflow = await this.get(id, projectId)
      return workflow.tasks.find(task => task.status === 'pending' && task.dependsOn.every(dep => workflow.tasks.find(item => item.id === dep)?.status === 'completed')) || null
    },
    async pause(id, projectId, reason = '') {
      return mutate(workflows => {
        const workflow = find(workflows, id, projectId)
        const now = new Date().toISOString()
        const runningTasks = workflow.tasks.filter(task => task.status === 'running')
        for (const task of runningTasks) {
          task.status = 'pending'
          task.resumeFromInterrupted = true
          task.lastInterruptionAt = now
          task.error = String(reason).slice(0, 1200)
          workflow.checkpoints.push({ id: crypto.randomUUID(), taskId: task.id, type: 'execution_paused', detail: String(reason || 'Execução pausada com segurança.').slice(0, 2000), evidence: { status: 'resume_required', attempts: task.attempts, preserveExistingArtifacts: true }, at: now })
        }
        workflow.checkpoints = workflow.checkpoints.slice(-200)
        workflow.pauseReason = String(reason).slice(0, 1200)
        workflow.updatedAt = now
        refreshStatus(workflow)
        if (workflow.status === 'completed') workflow.pauseReason = ''
        return summarize(workflow)
      })
    }
  }
}

module.exports = { createWorkflowEngine, MAX_WORKFLOWS, MAX_TASKS, TASK_STATES, BLOCK_TYPES }
