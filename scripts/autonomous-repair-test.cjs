'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  MAX_AUTONOMOUS_REPAIR_CONTINUATIONS,
  shouldContinueAutonomousRepair,
  buildAutonomousRepairContinuation
} = require('../electron/autonomous-repair.cjs')

const failed = [{ tool: 'run_project_command', error: 'npm test falhou: AssertionError' }]
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Corrija o erro', outputText: 'O teste falhou e não consegui concluir.', failedToolAttempts: failed, continuationCount: 0 }), true)
assert.equal(shouldContinueAutonomousRepair({ mode: 'chat', request: 'Corrija o erro', outputText: 'O teste falhou.', failedToolAttempts: failed }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', workflowPlanning: true, request: 'Corrija', outputText: 'Falhou.', failedToolAttempts: failed }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Apenas diagnosticar, sem corrigir', outputText: 'Falhou.', failedToolAttempts: failed }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Corrija', outputText: 'A correção foi aplicada e npm test passou.', failedToolAttempts: failed }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Corrija', outputText: 'Falhou; precisa de aprovação para alterar configuração crítica.', failedToolAttempts: failed }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Corrija', outputText: 'Falhou.', failedToolAttempts: failed, continuationCount: MAX_AUTONOMOUS_REPAIR_CONTINUATIONS }), false)
assert.equal(shouldContinueAutonomousRepair({ mode: 'code', request: 'Corrija', outputText: '', failedToolAttempts: failed, continuationCount: 0 }), true)
const continuation = buildAutonomousRepairContinuation({ attempt: 1, maxAttempts: 2, failures: failed })
assert.match(continuation, /alternativa materialmente diferente/)
assert.match(continuation, /Não contorne permissões/)
assert.match(continuation, /npm test falhou/)

const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8')
const core = fs.readFileSync(path.join(__dirname, '..', 'electron', 'miku-core.cjs'), 'utf8')
assert.match(main, /buildMikuCoreInstructions/)
assert.match(main, /shouldContinueAutonomousRepair/)
assert.match(main, /repairContinuationCount/)
assert.match(main, /record_agent_learning/)
assert.match(main, /executionEvidence\.find/)
assert.match(core, /REPARO AUTÔNOMO OBRIGATÓRIO/)
assert.match(core, /record_agent_learning/)
console.log('AUTONOMOUS REPAIR CORE TEST: PASS')
