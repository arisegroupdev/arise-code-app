'use strict'
const STOP_WORDS = new Set(('a ao aos as o os um uma uns umas de da das do dos e em no na nos nas por para com sem sobre entre que se sua seu suas seus isso esta este esse essa como quando onde qual quais porque mas ou').split(' '))
const CATEGORY_TERMS = {
  rendering: ['render', 'remotion', 'mp4', 'ffmpeg', 'ffprobe', 'codec', 'export'],
  animation: ['animacao', 'animar', 'movimento', 'camera', 'viggle', 'motion'],
  audio: ['audio', 'voz', 'narracao', 'musica', 'som', 'mix', 'whisper', 'kokoro'],
  timing: ['timing', 'sincronizacao', 'duracao', 'timestamp', 'ritmo'],
  visual: ['imagem', 'still', 'visual', 'cena', 'frame', 'composicao'],
  character_consistency: ['personagem', 'consistencia', 'canonico', 'aparencia', 'character'],
  workflow: ['workflow', 'fluxo', 'etapa', 'checkpoint', 'retomar', 'continuar'],
  tooling: ['ferramenta', 'dependencia', 'instalar', 'script', 'node', 'python', 'erro']
}
function normalize(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }
function tokens(value) { return normalize(value).match(/[a-z0-9][a-z0-9_-]{1,}/g)?.filter(token => !STOP_WORDS.has(token)) || [] }
function inferCategories(query) {
  const source = new Set(tokens(query))
  return Object.entries(CATEGORY_TERMS).map(([category, terms]) => ({ category, score: terms.reduce((sum, term) => sum + (source.has(normalize(term)) ? 1 : 0), 0) })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.category)
}
function scoreRecord(record, query) {
  const queryTokens = [...new Set(tokens(query))]
  if (!queryTokens.length) return 0
  const titleTokens = new Set(tokens(record.title || record.problem || ''))
  const bodyTokens = new Set(tokens([record.content, record.problem, record.cause, record.action, record.solution, record.outcome, record.verification, record.evidence, ...(Array.isArray(record.tags) ? record.tags : [])].filter(Boolean).join(' ')))
  let score = 0
  for (const token of queryTokens) { if (titleTokens.has(token)) score += 4; else if (bodyTokens.has(token)) score += 1.5 }
  const categories = inferCategories(query)
  if (record.category && categories.includes(record.category)) score += 3
  if (record.officialDecision) score += 1.5
  if (score > 0 && (record.status === 'validated' || record.classification === 'verified_fact' || record.classification === 'approved_decision')) score += 0.5
  if (record.status === 'observed_unverified') score -= 0.25
  return score
}
function rankRelevant(records, query, { limit = 10, minScore = 1, keepZero = false } = {}) {
  return (Array.isArray(records) ? records : []).map((record, index) => ({ record, index, score: scoreRecord(record, query) })).filter(item => keepZero || item.score >= minScore).sort((a, b) => b.score - a.score || String(b.record.updatedAt || b.record.createdAt || '').localeCompare(String(a.record.updatedAt || a.record.createdAt || '')) || a.index - b.index).slice(0, Math.max(0, Math.min(100, Number(limit) || 10))).map(item => ({ ...item.record, relevanceScore: Number(item.score.toFixed(2)) }))
}
function buildRecoveryGuidance({ failedTool, error, priorAttempts = [] } = {}) {
  const previous = new Set(priorAttempts.map(item => `${item.tool}:${item.error}`).filter(Boolean))
  const signature = `${failedTool || 'unknown'}:${String(error || '').slice(0, 300)}`
  const repeated = previous.has(signature)
  return { repeatedFailure: repeated, instruction: repeated ? 'Esta falha já ocorreu nesta execução. Não repita a mesma chamada com os mesmos argumentos. Inspecione o estado, formule uma hipótese diferente e escolha uma alternativa segura; se não houver alternativa comprovável, pare e explique o bloqueio.' : 'Investigue a causa antes de tentar novamente. Consulte experiências relevantes, verifique pré-condições e evidências. Faça no máximo uma repetição idêntica somente para falha transitória claramente identificada; caso contrário, escolha uma alternativa segura. Verifique o resultado antes de registrar aprendizado.' }
}
module.exports = { normalize, tokens, inferCategories, scoreRecord, rankRelevant, buildRecoveryGuidance }
