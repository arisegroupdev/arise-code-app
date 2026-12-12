'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createWorkflowEngine } = require('../electron/workflow-engine.cjs')

async function run() {
  const dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-agent-learning-'))
  try {
    const engine = createWorkflowEngine({ dataDirectory })
    const evidence = { type: 'project_command', commandId: 'npm-test', scope: 'app', status: 'verified', exitCode: 0 }
    const lesson = await engine.recordAgentLearning({
      projectId: 'project-a', category: 'tooling',
      problem: 'Teste falhou por referência inexistente',
      cause: 'package.json apontava para teste ausente',
      solution: 'Remover somente a referência obsoleta e executar novamente a suíte',
      verification: 'npm test terminou com exitCode 0', evidence
    })
    assert.equal(lesson.status, 'validated')
    assert.equal(lesson.workflowId, null)
    assert.equal((await engine.listLearnings('project-a')).length, 1)
    assert.equal((await engine.listLearnings('project-b')).length, 0)
    await assert.rejects(() => engine.recordAgentLearning({
      projectId: 'project-a', category: 'tooling', problem: 'Tentativa não validada', cause: 'Hipótese',
      solution: 'Patch ainda não testado', verification: 'Sem teste', evidence: { type: 'project_command', commandId: 'npm-test', scope: 'app', status: 'failed', exitCode: 1 }
    }), /evidência verificada/i)
    console.log('AGENT LEARNING PERSISTENCE TEST: PASS')
  } finally {
    await fs.rm(dataDirectory, { recursive: true, force: true })
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
