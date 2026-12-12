'use strict'
const assert = require('node:assert/strict')
const { rankRelevant, inferCategories, buildRecoveryGuidance } = require('../electron/agent-intelligence.cjs')
const records = [
  { id: 'audio-old', category: 'audio', problem: 'Falha de sincronização da narração', solution: 'Recalcular timestamps com Whisper', status: 'validated', verification: 'Áudio alinhado e reproduzido sem desvio' },
  { id: 'visual', category: 'visual', problem: 'Stills ausentes na renderização', action: 'Gerar imagens de conferência', status: 'observed_unverified' },
  { id: 'render', category: 'rendering', title: 'MP4 inválido', content: 'FFprobe identificou codec ausente', status: 'validated' }
]
assert.deepEqual(inferCategories('A narração ficou fora de sincronização'), ['audio', 'timing'])
const audio = rankRelevant(records, 'A narração ficou fora de sincronização', { limit: 2 })
assert.equal(audio[0].id, 'audio-old')
assert.equal(audio.length, 1)
const stills = rankRelevant(records, 'preciso gerar os stills das cenas', { limit: 2 })
assert.equal(stills[0].id, 'visual')
const repeated = buildRecoveryGuidance({ failedTool: 'render', error: 'codec missing', priorAttempts: [{ tool: 'render', error: 'codec missing' }] })
assert.equal(repeated.repeatedFailure, true)
assert.match(repeated.instruction, /Não repita a mesma chamada/)
const first = buildRecoveryGuidance({ failedTool: 'render', error: 'timeout' })
assert.equal(first.repeatedFailure, false)
assert.match(first.instruction, /alternativa segura/)
console.log('Agent Intelligence contextual retrieval and recovery tests: PASS')
