const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createWorkflowEngine } = require('../electron/workflow-engine.cjs')

async function completeTask(engine, workflowId, projectId, taskId, summary) {
  await engine.checkpoint(workflowId, projectId, { taskId, type: 'verification', detail: `Verificação de ${taskId}: ${summary}`, evidence: { status: 'verified', success: true } })
  return engine.updateTask(workflowId, projectId, taskId, { status: 'completed', summary })
}

async function main() {
  const dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-workflow-test-'))
  try {
    const engine = createWorkflowEngine({ dataDirectory })
    const tasks = [
      { id: 'task-1', title: 'Descoberta', description: 'Definir briefing', specialist: 'core', dependsOn: [], steps: [{ title: 'Ler briefing' }] },
      { id: 'task-2', title: 'Roteiro', description: 'Preparar roteiro', specialist: 'creative', dependsOn: ['task-1'], steps: [{ title: 'Escrever roteiro' }] },
      { id: 'task-3', title: 'Revisão', description: 'Revisar roteiro', specialist: 'terra', dependsOn: ['task-2'], steps: [] }
    ]
    const created = await engine.create({ projectId: 'project-a', goal: 'Criar um vídeo de teste', summary: 'Fluxo de validação', tasks })
    assert.equal(created.status, 'ready')
    assert.equal(created.counts.total, 3)
    assert.equal((await engine.nextReady(created.id, 'project-a')).id, 'task-1')
    await assert.rejects(() => engine.updateTask(created.id, 'project-a', 'task-2', { status: 'running' }), /dependências não concluídas/)
    await engine.start(created.id, 'project-a')
    await engine.updateTask(created.id, 'project-a', 'task-1', { status: 'running' })
    await engine.checkpoint(created.id, 'project-a', { taskId: 'task-1', type: 'evidence', detail: 'Briefing lido e confirmado.' })
    await completeTask(engine, created.id, 'project-a', 'task-1', 'Briefing documentado.')
    assert.equal((await engine.nextReady(created.id, 'project-a')).id, 'task-2')
    await engine.updateTask(created.id, 'project-a', 'task-2', { status: 'running' })
    await completeTask(engine, created.id, 'project-a', 'task-2', 'Roteiro salvo e relido.')
    await engine.updateTask(created.id, 'project-a', 'task-3', { status: 'running' })
    await completeTask(engine, created.id, 'project-a', 'task-3', 'Revisão concluída.')
    await engine.checkpoint(created.id, 'project-a', { taskId: 'task-3', type: 'verification', detail: 'Revisão validada por checklist.', evidence: { status: 'verified', checks: 4 } })
    const lesson = await engine.recordLearning({ projectId: 'project-a', workflowId: created.id, taskId: 'task-3', category: 'workflow', problem: 'Revisões sem checklist deixavam inconsistências.', cause: 'Não havia etapa explícita de validação.', solution: 'Aplicar checklist antes de concluir a tarefa.', verification: 'Checklist com quatro verificações concluído sem pendências.' })
    assert.equal(lesson.status, 'validated')
    assert.equal((await engine.listLearnings('project-a')).length, 1)
    assert.equal((await engine.listLearnings('project-b')).length, 0)
    const experience = await engine.recordExperience({ projectId: 'project-a', workflowId: created.id, taskId: 'task-3', category: 'workflow', problem: 'Uma mensagem atingiu o limite de chamadas.', cause: 'O fluxo exigiu mais ferramentas que o orçamento de uma mensagem.', action: 'Dividir a execução em segmentos e consultar o estado persistido entre eles.', outcome: 'O workflow prosseguiu sem repetir tarefas concluídas.', evidence: 'Teste automatizado de recuperação.' })
    assert.equal(experience.status, 'observed_unverified')
    assert.equal((await engine.listExperiences('project-a')).length, 1)
    assert.equal((await engine.listExperiences('project-b')).length, 0)
    assert.equal((await engine.listLearnings('project-a')).length, 1, 'observed experiences must not be promoted to validated learnings')
    const claimWorkflow = await engine.create({ projectId: 'project-a', goal: 'Teste de seleção determinística', summary: 'Claim de tarefa elegível', tasks: [
      { id: 'claim-1', title: 'Primeira', dependsOn: [] },
      { id: 'claim-2', title: 'Segunda', dependsOn: ['claim-1'] },
      { id: 'claim-3', title: 'Terceira', dependsOn: ['claim-2'] }
    ] })
    await engine.start(claimWorkflow.id, 'project-a')
    const firstClaim = await engine.claimNextTask(claimWorkflow.id, 'project-a')
    assert.equal(firstClaim.task.id, 'claim-1', 'orchestrator must claim the first eligible task')
    assert.equal(firstClaim.task.status, 'running')
    assert.ok(firstClaim.workflow.checkpoints.some(item => item.taskId === 'claim-1' && item.type === 'orchestrator_task_claimed'))
    const sameClaim = await engine.claimNextTask(claimWorkflow.id, 'project-a')
    assert.equal(sameClaim.task.id, 'claim-1', 'claim must not start a second task while one is running')
    await completeTask(engine, claimWorkflow.id, 'project-a', 'claim-1', 'Primeira verificada.')
    const secondClaim = await engine.claimNextTask(claimWorkflow.id, 'project-a')
    assert.equal(secondClaim.task.id, 'claim-2', 'next task is selected only after dependency completion')
    await engine.updateTask(claimWorkflow.id, 'project-a', 'claim-2', { status: 'failed', error: 'Teste de pausa.' })
    const noClaim = await engine.claimNextTask(claimWorkflow.id, 'project-a')
    assert.equal(noClaim.task, null, 'no dependent task may be claimed while the previous task is failed')
    console.log('Deterministic workflow scheduler: atomic task claim, dependency gating and single-running-task invariant: PASS')

    const final = await engine.get(created.id, 'project-a')
    assert.equal(final.status, 'completed')
    assert.equal(final.progress, 100)
    assert.equal(final.checkpoints.length, 5)
    await assert.rejects(() => engine.get(created.id, 'project-b'), /não encontrado neste projeto/)
    console.log('Multi-Step Workflow Engine: persistence, dependency ordering, checkpoints, completion and project isolation: PASS')

    const flatReadback = await engine.create({ projectId: 'project-a', goal: 'Compatibilidade com evidência real do agente', tasks: [{ id: 'flat-readback-1', title: 'Validar leitura de retorno', dependsOn: [] }, { id: 'flat-readback-2', title: 'Continuação não executada', dependsOn: ['flat-readback-1'] }] })
    await engine.start(flatReadback.id, 'project-a')
    await engine.updateTask(flatReadback.id, 'project-a', 'flat-readback-1', { status: 'running' })
    const actualFlatEvidence = {
      path: 'persistencia-01.txt',
      expectedContent: 'Primeira etapa executada.',
      writeVerification: 'verified',
      sha256: '19270144767965774cd9848be256f7a5eeb04fd82df50f95f8ea1bafca0eb2fc',
      bytes: 25
    }
    await engine.checkpoint(flatReadback.id, 'project-a', { taskId: 'flat-readback-1', type: 'verification', detail: 'Read-back SHA-256 confirmado.', evidence: actualFlatEvidence })
    await engine.updateTask(flatReadback.id, 'project-a', 'flat-readback-1', { status: 'completed', summary: 'Arquivo conferido por read-back.' })
    assert.equal((await engine.get(flatReadback.id, 'project-a')).integrity.allCompletionsVerified, true, 'stored flattened read-back evidence must verify completion')
    const invalidFlat = await engine.create({ projectId: 'project-a', goal: 'Rejeitar evidência achatada inválida', tasks: [{ id: 'invalid-flat-1', title: 'Não aceitar hash inválido', dependsOn: [] }, { id: 'invalid-flat-2', title: 'Continuação não executada', dependsOn: ['invalid-flat-1'] }] })
    await engine.start(invalidFlat.id, 'project-a')
    await engine.updateTask(invalidFlat.id, 'project-a', 'invalid-flat-1', { status: 'running' })
    await engine.checkpoint(invalidFlat.id, 'project-a', { taskId: 'invalid-flat-1', type: 'verification', detail: 'Evidência com hash inválido.', evidence: { ...actualFlatEvidence, sha256: 'hash-invalido' } })
    await assert.rejects(() => engine.updateTask(invalidFlat.id, 'project-a', 'invalid-flat-1', { status: 'completed', summary: 'Não deve concluir.' }), /checkpoint verification com evidência válida/)
    console.log('Workflow verification compatibility: flattened read-back SHA-256 evidence accepted; invalid hash rejected: PASS')
    const inventoryWorkflow = await engine.create({ projectId: 'p1', goal: 'Validar inventário do projeto', tasks: [{ id: 'inventory-task', title: 'Inventariar fontes', dependsOn: [] }, { id: 'inventory-followup', title: 'Continuação', dependsOn: ['inventory-task'] }] })
    await engine.start(inventoryWorkflow.id, 'p1')
    await engine.updateTask(inventoryWorkflow.id, 'p1', 'inventory-task', { status: 'running' })
    const actualInventoryEvidence = {
      previousVerification: '27aab6cc-0465-4681-b15d-607a7a2beb7a',
      listing: { root: { scanned: 22, truncated: false }, memory: { scanned: 2, truncated: false }, teste: { scanned: 0, truncated: false } },
      sourceSha256: {
        'BIBLIA.md': '25ae9a3c132531eb13ad7f5d98e57c951066da34d04f1d1f7d041e0f4de2752d',
        'REGRAS.md': '1067ecc7d89177aa27cae9071c8be8970062452f2e3c18238f21deffafe0f1c5',
        'roteiro.md': 'f262d7acdaaa4926180ebad30912df5187c182e5917e9b8bcb340643849ab3f8'
      },
      sourceProjectId: 'p1',
      notInspected: ['sessions.json', 'materiais externos'],
      productionExecutedInThisResumption: false
    }
    await engine.checkpoint(inventoryWorkflow.id, 'p1', { taskId: 'inventory-task', type: 'verification', detail: 'Inventário do projeto verificado.', evidence: actualInventoryEvidence })
    await engine.updateTask(inventoryWorkflow.id, 'p1', 'inventory-task', { status: 'completed', summary: 'Inventário concluído.' })
    assert.equal((await engine.get(inventoryWorkflow.id, 'p1')).tasks[0].status, 'completed')

    const wrongProjectInventory = await engine.create({ projectId: 'p1', goal: 'Rejeitar inventário de outro projeto', tasks: [{ id: 'inventory-wrong-project', title: 'Inventário de outro projeto', dependsOn: [] }, { id: 'inventory-wrong-followup', title: 'Continuação', dependsOn: ['inventory-wrong-project'] }] })
    await engine.start(wrongProjectInventory.id, 'p1')
    await engine.updateTask(wrongProjectInventory.id, 'p1', 'inventory-wrong-project', { status: 'running' })
    await engine.checkpoint(wrongProjectInventory.id, 'p1', { taskId: 'inventory-wrong-project', type: 'verification', detail: 'ProjectId divergente.', evidence: { ...actualInventoryEvidence, sourceProjectId: 'other-project' } })
    await assert.rejects(() => engine.updateTask(wrongProjectInventory.id, 'p1', 'inventory-wrong-project', { status: 'completed' }), /checkpoint verification com evidência válida/)

    const truncatedInventory = await engine.create({ projectId: 'p1', goal: 'Rejeitar inventário truncado', tasks: [{ id: 'inventory-truncated', title: 'Inventário truncado', dependsOn: [] }, { id: 'inventory-truncated-followup', title: 'Continuação', dependsOn: ['inventory-truncated'] }] })
    await engine.start(truncatedInventory.id, 'p1')
    await engine.updateTask(truncatedInventory.id, 'p1', 'inventory-truncated', { status: 'running' })
    await engine.checkpoint(truncatedInventory.id, 'p1', { taskId: 'inventory-truncated', type: 'verification', detail: 'Listagem truncada.', evidence: { ...actualInventoryEvidence, listing: { ...actualInventoryEvidence.listing, root: { scanned: 22, truncated: true } } } })
    await assert.rejects(() => engine.updateTask(truncatedInventory.id, 'p1', 'inventory-truncated', { status: 'completed' }), /checkpoint verification com evidência válida/)
    console.log('Workflow project inventory verification: same-project complete listing and source hashes accepted; cross-project and truncated evidence rejected: PASS')
    console.log('Validated production learning: verification gate, persistence and project isolation: PASS')

    const interrupted = await engine.create({ projectId: 'project-a', goal: 'Teste de recuperação após reinício', summary: 'Recuperação', tasks: [
      { id: 'recover-1', title: 'Etapa concluída', dependsOn: [] },
      { id: 'recover-2', title: 'Etapa interrompida', dependsOn: ['recover-1'] }
    ] })
    await engine.start(interrupted.id, 'project-a')
    await engine.updateTask(interrupted.id, 'project-a', 'recover-1', { status: 'running' })
    await completeTask(engine, interrupted.id, 'project-a', 'recover-1', 'Resultado concluído e persistido.')
    await engine.updateTask(interrupted.id, 'project-a', 'recover-2', { status: 'running' })
    const recoveredIds = await engine.recoverInterrupted()
    assert.ok(recoveredIds.includes(interrupted.id))
    const recovered = await engine.get(interrupted.id, 'project-a')
    assert.equal(recovered.status, 'paused')
    assert.equal(recovered.tasks[0].status, 'completed', 'completed tasks must remain completed after restart recovery')
    assert.equal(recovered.tasks[1].status, 'pending', 'interrupted running task must become resumable')
    assert.equal(recovered.tasks[1].resumeFromInterrupted, true)
    assert.ok(recovered.checkpoints.some(item => item.taskId === 'recover-2' && item.type === 'app_restart_recovery'))
    await engine.start(interrupted.id, 'project-a')
    assert.equal((await engine.nextReady(interrupted.id, 'project-a')).id, 'recover-2')
    await engine.updateTask(interrupted.id, 'project-a', 'recover-2', { status: 'running' })
    const segmented = await engine.prepareResume(interrupted.id, 'project-a', 'Continuação automática em novo segmento.')
    assert.equal(segmented.status, 'paused')
    assert.equal(segmented.tasks[1].status, 'pending')
    assert.ok(segmented.checkpoints.some(item => item.taskId === 'recover-2' && item.type === 'interruption'))
    const blocked = await engine.create({ projectId: 'project-a', goal: 'Teste de bloqueio', tasks: [{ id: 'blocked-1', title: 'Ação sensível', dependsOn: [] }, { id: 'blocked-2', title: 'Continuação', dependsOn: ['blocked-1'] }] })
    await engine.start(blocked.id, 'project-a')
    await engine.updateTask(blocked.id, 'project-a', 'blocked-1', { status: 'running' })
    await engine.updateTask(blocked.id, 'project-a', 'blocked-1', { status: 'blocked', error: 'Aprovação necessária.' })
    await assert.rejects(() => engine.start(blocked.id, 'project-a'), /bloqueio protegido ou não classificado/)
    await assert.rejects(() => engine.updateTask(blocked.id, 'project-a', 'blocked-1', { status: 'running' }), /bloqueio protegido não pode ser removido/)
    await assert.rejects(() => engine.updateTask(blocked.id, 'project-a', 'blocked-1', { status: 'completed' }), /bloqueio protegido não pode ser removido/)
    const operational = await engine.create({ projectId: 'project-a', goal: 'Teste de bloqueio operacional recuperável', tasks: [{ id: 'operational-1', title: 'Preparar arquivo de teste', description: 'Criar e verificar um arquivo local não sensível.', dependsOn: [] }, { id: 'operational-2', title: 'Continuar teste local', description: 'Continuar uma operação local sem publicação, pagamento ou exclusão.', dependsOn: ['operational-1'] }] })
    await engine.start(operational.id, 'project-a')
    await engine.updateTask(operational.id, 'project-a', 'operational-1', { status: 'running' })
    await completeTask(engine, operational.id, 'project-a', 'operational-1', 'Arquivo local verificado.')
    await engine.updateTask(operational.id, 'project-a', 'operational-2', { status: 'running' })
    await engine.updateTask(operational.id, 'project-a', 'operational-2', { status: 'blocked', blockType: 'operational', error: 'Ferramenta local temporariamente indisponível.' })
    const resumedOperational = await engine.start(operational.id, 'project-a')
    assert.equal(resumedOperational.tasks[0].status, 'completed')
    assert.equal(resumedOperational.tasks[1].status, 'pending')
    assert.equal(resumedOperational.tasks[1].resumeFromInterrupted, true)
    assert.ok(resumedOperational.checkpoints.some(item => item.type === 'operational_block_recovered'))
    const legacyBlocked = await engine.create({ projectId: 'project-a', goal: 'Teste de revisão de bloqueio legado', tasks: [{ id: 'legacy-1', title: 'Tarefa local de teste', description: 'Apenas leitura local.', dependsOn: [] }, { id: 'legacy-2', title: 'Continuar leitura local', description: 'Apenas leitura local, sem ações sensíveis.', dependsOn: ['legacy-1'] }] })
    await engine.start(legacyBlocked.id, 'project-a')
    await engine.updateTask(legacyBlocked.id, 'project-a', 'legacy-1', { status: 'running' })
    await completeTask(engine, legacyBlocked.id, 'project-a', 'legacy-1', 'Leitura local verificada.')
    await engine.updateTask(legacyBlocked.id, 'project-a', 'legacy-2', { status: 'running' })
    await engine.updateTask(legacyBlocked.id, 'project-a', 'legacy-2', { status: 'blocked', error: 'Interrompida após falha operacional.' })
    await assert.rejects(() => engine.resolveOperationalBlock(legacyBlocked.id, 'project-a', 'legacy-2', false), /confirmação explícita/)
    const resolvedLegacy = await engine.resolveOperationalBlock(legacyBlocked.id, 'project-a', 'legacy-2', true)
    assert.equal(resolvedLegacy.tasks[1].status, 'pending')
    assert.ok(resolvedLegacy.checkpoints.some(item => item.type === 'user_confirmed_operational_recovery'))
    const protectedLegacy = await engine.create({ projectId: 'project-a', goal: 'Teste de bloqueio protegido', tasks: [{ id: 'protected-1', title: 'Aprovar publicação externa', description: 'Publicar conteúdo externo.', dependsOn: [] }, { id: 'protected-2', title: 'Continuar', dependsOn: ['protected-1'] }] })
    await engine.start(protectedLegacy.id, 'project-a')
    await engine.updateTask(protectedLegacy.id, 'project-a', 'protected-1', { status: 'running' })
    await engine.updateTask(protectedLegacy.id, 'project-a', 'protected-1', { status: 'blocked', blockType: 'approval', error: 'Aprovação necessária.' })
    await assert.rejects(() => engine.resolveOperationalBlock(protectedLegacy.id, 'project-a', 'protected-1', true), /exige aprovação/)
    console.log('Automatic restart recovery, segmented continuation and approval-block preservation: PASS')
    const restartReason = await engine.create({ projectId: 'project-a', goal: 'Regressão: bloqueio por reinicialização não confirmada', tasks: [
      { id: 'restart-1', title: 'Preparar teste', dependsOn: [] },
      { id: 'restart-2', title: 'Simular interrupção', description: 'Iniciar a segunda etapa e deixá-la em andamento para uma reinicialização real, mantendo a terceira pendente.', dependsOn: ['restart-1'] },
      { id: 'restart-3', title: 'Verificar recuperação', dependsOn: ['restart-2'] }
    ] })
    await engine.start(restartReason.id, 'project-a')
    await engine.updateTask(restartReason.id, 'project-a', 'restart-1', { status: 'running' })
    await completeTask(engine, restartReason.id, 'project-a', 'restart-1', 'Preparação verificada.')
    await engine.updateTask(restartReason.id, 'project-a', 'restart-2', { status: 'running' })
    await engine.updateTask(restartReason.id, 'project-a', 'restart-2', { status: 'blocked', error: 'Reinicialização real não confirmada: o checkpoint disponível informa encerramento ou reinicialização sem distingui-los.' })
    const resolvedRestart = await engine.resolveOperationalBlock(restartReason.id, 'project-a', 'restart-2', true)
    assert.equal(resolvedRestart.tasks[0].status, 'completed')
    assert.equal(resolvedRestart.tasks[1].status, 'pending')
    assert.equal(resolvedRestart.tasks[1].blockType, null)
    assert.equal(resolvedRestart.tasks[1].resumeFromInterrupted, true)
    const startedRestart = await engine.start(restartReason.id, 'project-a')
    assert.equal(startedRestart.status, 'running')
    assert.equal(startedRestart.tasks[0].status, 'completed')
    assert.equal(startedRestart.tasks[1].status, 'pending')
    assert.equal(startedRestart.tasks[2].status, 'pending')
    console.log('Restart-reason legacy block resolution, persistence readback and workflow restart: PASS')

    const integrity = await engine.create({ projectId: 'project-a', goal: 'Regressão: conclusão exige verificação', tasks: [
      { id: 'integrity-1', title: 'Tarefa com verificação obrigatória', dependsOn: [] },
      { id: 'integrity-2', title: 'Tarefa dependente', dependsOn: ['integrity-1'] }
    ] })
    await engine.start(integrity.id, 'project-a')
    await engine.updateTask(integrity.id, 'project-a', 'integrity-1', { status: 'running' })
    await assert.rejects(() => engine.updateTask(integrity.id, 'project-a', 'integrity-1', { status: 'completed', summary: 'Sem evidência.' }), /sem checkpoint verification/)
    await engine.checkpoint(integrity.id, 'project-a', { taskId: 'integrity-1', type: 'verification', detail: 'Read-back SHA-256 confirmado.', evidence: { saved: true, verification: { status: 'verified', method: 'read_back_sha256', sha256: 'a'.repeat(64), bytes: 28 } } })
    await engine.updateTask(integrity.id, 'project-a', 'integrity-1', { status: 'completed', summary: 'Arquivo gravado e confirmado por read-back SHA-256.' })
    assert.equal((await engine.get(integrity.id, 'project-a')).tasks.find(task => task.id === 'integrity-1').status, 'completed')
    const nestedInvalid = await engine.create({ projectId: 'project-a', goal: 'Rejeitar evidência read-back incompleta', tasks: [{ id: 'nested-invalid-1', title: 'Gravar arquivo', dependsOn: [] }, { id: 'nested-invalid-2', title: 'Continuar', dependsOn: ['nested-invalid-1'] }] })
    await engine.start(nestedInvalid.id, 'project-a')
    await engine.updateTask(nestedInvalid.id, 'project-a', 'nested-invalid-1', { status: 'running' })
    await engine.checkpoint(nestedInvalid.id, 'project-a', { taskId: 'nested-invalid-1', type: 'verification', detail: 'Evidência incompleta.', evidence: { saved: true, verification: { status: 'verified', method: 'read_back_sha256', sha256: 'not-a-hash', bytes: 4 } } })
    await assert.rejects(() => engine.updateTask(nestedInvalid.id, 'project-a', 'nested-invalid-1', { status: 'completed' }), /sem checkpoint verification/)
    await engine.updateTask(integrity.id, 'project-a', 'integrity-2', { status: 'running' })
    await engine.checkpoint(integrity.id, 'project-a', { taskId: 'integrity-2', type: 'verification', detail: 'Resultado conferido.', evidence: { status: 'pass', exitCode: 0 } })
    await engine.updateTask(integrity.id, 'project-a', 'integrity-2', { status: 'completed', summary: 'Resultado verificado.' })
    const pausedAfterCompletion = await engine.pause(integrity.id, 'project-a', 'Erro tardio após a última tarefa.')
    assert.equal(pausedAfterCompletion.status, 'completed', 'pause must never downgrade a fully verified completed workflow')
    assert.equal(pausedAfterCompletion.progress, 100)
    const adaptive = await engine.create({ projectId: 'project-a', goal: 'Teste de replanejamento adaptativo', tasks: [
      { id: 'adaptive-parent', title: 'Investigar dependência descoberta', dependsOn: [] },
      { id: 'adaptive-final', title: 'Finalizar entrega', dependsOn: ['adaptive-parent'] }
    ] })
    await engine.start(adaptive.id, 'project-a')
    await engine.updateTask(adaptive.id, 'project-a', 'adaptive-parent', { status: 'running' })
    const adaptiveResult = await engine.appendTasks(adaptive.id, 'project-a', 'adaptive-parent', 'A investigação revelou uma etapa indispensável que não estava prevista no plano original.', [
      { title: 'Preparar recurso descoberto', description: 'Preparar e verificar o recurso necessário.', specialist: 'development', dependsOn: ['adaptive-parent'] },
      { title: 'Integrar recurso descoberto', description: 'Integrar o recurso preparado.', specialist: 'core', dependsOnIndexes: [0] }
    ])
    assert.equal(adaptiveResult.addedTasks.length, 2)
    assert.equal(adaptiveResult.workflow.tasks.length, 4)
    assert.ok(adaptiveResult.workflow.checkpoints.some(item => item.type === 'workflow_replanned' && item.taskId === 'adaptive-parent'))
    assert.deepEqual(adaptiveResult.addedTasks[0].dependsOn, ['adaptive-parent'])
    assert.deepEqual(adaptiveResult.addedTasks[1].dependsOn, [adaptiveResult.addedTasks[0].id])
    await assert.rejects(() => engine.appendTasks(adaptive.id, 'project-a', 'adaptive-parent', 'Tentativa inválida sem dependência.', [
      { title: 'Tarefa solta', dependsOn: [] }
    ]), /precisa depender da tarefa-pai/)
    await assert.rejects(() => engine.appendTasks(adaptive.id, 'project-a', 'adaptive-parent', 'Tarefa posterior desconectada.', [
      { title: 'Tarefa inicial', dependsOn: ['adaptive-parent'] },
      { title: 'Tarefa sem vínculo ao lote', dependsOn: ['adaptive-final'] }
    ]), /precisa depender da tarefa-pai ou de uma tarefa anterior/)
    await assert.rejects(() => engine.appendTasks(adaptive.id, 'project-a', 'adaptive-parent', 'Dependência interna futura.', [
      { title: 'Tarefa A', dependsOnIndexes: [1] },
      { title: 'Tarefa B', dependsOnIndexes: [0] }
    ]), /dependência interna inválida/)
    const adaptivePersisted = await engine.get(adaptive.id, 'project-a')
    assert.equal(adaptivePersisted.tasks.length, 4, 'invalid replans must not mutate the workflow')
    console.log('Adaptive workflow replanning: append-only tasks, parent dependency, ordered internal dependencies, checkpoint and invalid-plan rejection: PASS')

    console.log('Workflow integrity: verification required before completion and pause cannot downgrade completed workflow: PASS')

    const legacyFalseComplete = await engine.create({ projectId: 'project-a', goal: 'Regressão: estado legado 100% sem verificação', tasks: [
      { id: 'legacy-false-1', title: 'Legado etapa um', dependsOn: [] },
      { id: 'legacy-false-2', title: 'Legado etapa dois', dependsOn: ['legacy-false-1'] }
    ] })
    const persistedPath = path.join(dataDirectory, 'workflows.json')
    const persisted = JSON.parse(await fs.readFile(persistedPath, 'utf8'))
    const legacyEntry = persisted.find(item => item.id === legacyFalseComplete.id)
    legacyEntry.tasks.forEach(task => { task.status = 'completed'; task.completedAt = new Date().toISOString() })
    legacyEntry.status = 'paused'
    await fs.writeFile(persistedPath, JSON.stringify(persisted, null, 2), 'utf8')
    const reconciled = await engine.get(legacyFalseComplete.id, 'project-a')
    assert.equal(reconciled.status, 'paused', 'legacy all-completed workflow without verification must remain paused for integrity review')
    assert.equal(reconciled.progress, 0, 'unverified legacy completions must not count toward verified progress')
    assert.equal(reconciled.integrity.allCompletionsVerified, false)
    assert.equal(reconciled.integrity.missingVerificationTaskIds.length, 2)
    const persistedAgain = JSON.parse(await fs.readFile(persistedPath, 'utf8')).find(item => item.id === legacyFalseComplete.id)
    assert.equal(persistedAgain.status, 'paused', 'reconciliation must persist the safe status')
    const reopenedLegacy = await engine.start(legacyFalseComplete.id, 'project-a')
    assert.equal(reopenedLegacy.status, 'running')
    assert.equal(reopenedLegacy.tasks[0].status, 'pending', 'legacy unverified task is reopened for artifact inspection')
    assert.equal(reopenedLegacy.tasks[0].resumeFromInterrupted, true)
    assert.ok(reopenedLegacy.checkpoints.some(item => item.type === 'legacy_completion_reopened'))
    assert.equal((await engine.nextReady(legacyFalseComplete.id, 'project-a')).id, 'legacy-false-1')
    console.log('Workflow legacy reconciliation: unverified 100% is reopened safely for verification: PASS')
    console.log('Operational block recovery, explicit legacy resolution and protected-action guard: PASS')
    const standaloneExperience = await engine.recordAgentExperience({ projectId: 'project-a', category: 'audio', problem: 'Falha de sincronização fora de workflow', action: 'Ferramenta de alinhamento retornou erro.', outcome: 'Falha preservada como observação não verificada.', evidence: 'Teste automatizado.' })
    assert.equal(standaloneExperience.status, 'observed_unverified')
    assert.equal(standaloneExperience.workflowId, null)
    assert.ok((await engine.listExperiences('project-a', 50)).some(item => item.id === standaloneExperience.id))
    console.log('Standalone agent experience journal: project-scoped observations persist without requiring a formal workflow: PASS')
  } finally {
    await fs.rm(dataDirectory, { recursive: true, force: true })
  }
}

main().catch(error => { console.error(error); process.exit(1) })
