const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const MODULES = [
  { id: 'core', name: 'Núcleo universal', category: 'orchestration', status: 'active', description: 'Planeja, coordena tarefas e seleciona capacidades.' },
  { id: 'development', name: 'Desenvolvimento', category: 'specialist', status: 'active', description: 'Leitura, análise, edição protegida e validação de projetos.' },
  { id: 'creative', name: 'Criação', category: 'specialist', status: 'planned', description: 'Roteiros, imagens, áudio e produção criativa.' },
  { id: 'remotion', name: 'Remotion Video Engine', category: 'engine', status: 'planned', description: 'Composição React, prévias e renderização de vídeos.' }
]

function createOrchestrator({ dataDirectory }) {
  const tasksFile = path.join(dataDirectory, 'tasks.json')
  async function readTasks() {
    try {
      const value = JSON.parse(await fs.readFile(tasksFile, 'utf8'))
      return Array.isArray(value) ? value : []
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }
  async function writeTasks(tasks) {
    await fs.mkdir(dataDirectory, { recursive: true })
    const temporary = `${tasksFile}.${process.pid}.tmp`
    await fs.writeFile(temporary, JSON.stringify(tasks, null, 2), 'utf8')
    await fs.rename(temporary, tasksFile)
  }
  function cleanTask(input, existing = {}) {
    if (!input || typeof input !== 'object') throw new Error('Dados da tarefa inválidos.')
    const title = String(input.title ?? existing.title ?? '').trim().slice(0, 180)
    if (!title) throw new Error('O título da tarefa é obrigatório.')
    const allowed = ['planned', 'awaiting_approval', 'running', 'completed', 'failed', 'cancelled']
    const status = String(input.status ?? existing.status ?? 'planned')
    if (!allowed.includes(status)) throw new Error('Estado de tarefa inválido.')
    return {
      id: existing.id || crypto.randomUUID(),
      projectId: String(input.projectId ?? existing.projectId ?? '').slice(0, 80),
      title,
      description: String(input.description ?? existing.description ?? '').slice(0, 4000),
      specialist: String(input.specialist ?? existing.specialist ?? 'core').slice(0, 80),
      status,
      steps: Array.isArray(input.steps ?? existing.steps) ? (input.steps ?? existing.steps).slice(0, 40).map(step => ({ title: String(step.title || '').slice(0, 180), status: ['pending', 'completed', 'blocked'].includes(step.status) ? step.status : 'pending' })) : [],
      dependsOn: Array.isArray(input.dependsOn ?? existing.dependsOn) ? (input.dependsOn ?? existing.dependsOn).slice(0, 20).map(value => String(value).slice(0, 80)) : [],
      createdAt: existing.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  }
  return {
    modules: () => MODULES.map(module => ({ ...module })),
    listTasks: async projectId => {
      const tasks = await readTasks()
      return projectId ? tasks.filter(task => task.projectId === String(projectId)) : tasks
    },
    createTask: async input => {
      const tasks = await readTasks()
      const task = cleanTask(input)
      tasks.unshift(task)
      await writeTasks(tasks)
      return task
    },
    createTasksBatch: async inputs => {
      if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 20) throw new Error('O plano deve conter entre 1 e 20 tarefas.')
      const tasks = await readTasks()
      const projectId = String(inputs[0]?.projectId || '')
      if (!projectId || inputs.some(input => String(input?.projectId || '') !== projectId)) throw new Error('Todas as tarefas do plano devem pertencer ao mesmo projeto.')
      const ids = inputs.map(() => crypto.randomUUID())
      const created = inputs.map((input, index) => {
        const dependencies = Array.isArray(input.dependsOn) ? input.dependsOn : []
        if (dependencies.some(dep => !Number.isInteger(dep) || dep < 0 || dep >= index)) throw new Error('O plano contém uma dependência inválida ou fora de ordem.')
        const task = cleanTask({ ...input, dependsOn: dependencies.map(dep => ids[dep]), status: 'planned' })
        task.id = ids[index]
        return task
      })
      tasks.unshift(...created)
      await writeTasks(tasks)
      return created
    },
    updateTask: async (id, patch) => {
      const tasks = await readTasks()
      const index = tasks.findIndex(task => task.id === String(id))
      if (index < 0) throw new Error('Tarefa não encontrada.')
      if (patch?.id && patch.id !== id) throw new Error('O identificador da tarefa não pode ser alterado.')
      tasks[index] = cleanTask(patch, tasks[index])
      await writeTasks(tasks)
      return tasks[index]
    },
    deleteTask: async (id, projectId) => {
      const tasks = await readTasks()
      const index = tasks.findIndex(task => task.id === String(id) && task.projectId === String(projectId))
      if (index < 0) throw new Error('Tarefa não encontrada neste projeto.')
      const [deleted] = tasks.splice(index, 1)
      await writeTasks(tasks)
      return { success: true, id: deleted.id }
    }
  }
}

module.exports = { createOrchestrator, MODULES }
