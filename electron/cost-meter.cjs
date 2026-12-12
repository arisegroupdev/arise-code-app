// v72c: contador de gasto da OpenAI por projeto (estimado pelos tokens que a própria OpenAI devolve).
// Preços em US$ por 1 milhão de tokens (GPT-6 Luna, tabela pública de out/2026); imagens = custo MEDIDO nos testes (qualidade baixa).
// Fica em <projeto>/custos.json; chamadas fora de projeto (Ferramentas) vão para <dados>/custos-ferramentas.json.
const path = require('node:path')
const fs = require('node:fs/promises')
const { AsyncLocalStorage } = require('node:async_hooks')

const PRECOS = { 'gpt-6-luna': { in: 0.10, cached: 0.01, out: 0.50 } }
const IMAGEM = { gerar: 0.02, editar: 0.04 } // medido: cenário sem refs ~US$ 0,02; com refs ~US$ 0,04
const contexto = new AsyncLocalStorage()

function createCostMeter({ projectDir, dataDir }) {
  let fila = Promise.resolve()

  function custoDe(url, data) {
    const u = data?.usage || {}
    if (/\/images\//.test(url)) return { usd: /\/edits/.test(url) ? IMAGEM.editar : IMAGEM.gerar, tipo: 'imagem' }
    const p = PRECOS[String(data?.model || '').replace(/-\d{4}-\d{2}-\d{2}$/, '')] || PRECOS['gpt-6-luna']
    const entrada = Number(u.input_tokens || u.prompt_tokens || 0), cache = Number(u.input_tokens_details?.cached_tokens || 0), saida = Number(u.output_tokens || u.completion_tokens || 0)
    if (!entrada && !saida) return null
    return { usd: ((entrada - cache) * p.in + cache * p.cached + saida * p.out) / 1e6, tipo: 'texto', entrada, cache, saida }
  }

  async function arquivo(projectId) {
    return projectId ? path.join(await projectDir(projectId), 'custos.json') : path.join(dataDir(), 'custos-ferramentas.json')
  }

  /** Chamado pelo openAIFetch com a resposta (já clonada). Nunca quebra a chamada original. */
  function record(url, response, label) {
    if (!/api\.openai\.com/.test(url) || !response?.ok) return
    const projectId = contexto.getStore()?.projectId || ''
    const clone = response.clone()
    fila = fila.then(async () => {
      const data = await clone.json().catch(() => null)
      const c = data && custoDe(url, data)
      if (!c) return
      const f = await arquivo(projectId)
      let d = { total: 0, porTipo: {}, chamadas: 0, desde: Date.now() }
      try { d = JSON.parse(await fs.readFile(f, 'utf8')) } catch {}
      const chave = String(label || c.tipo).slice(0, 60)
      d.total = Math.round(((d.total || 0) + c.usd) * 1e6) / 1e6
      d.chamadas = (d.chamadas || 0) + 1
      d.porTipo = d.porTipo || {}
      d.porTipo[chave] = Math.round(((d.porTipo[chave] || 0) + c.usd) * 1e6) / 1e6
      if (c.tipo === 'texto') { // v72w: tokens para conferir o cache (cache alto = barato)
        const t = d.tokens || { entrada: 0, cache: 0, saida: 0 }
        t.entrada += c.entrada; t.cache += c.cache; t.saida += c.saida
        t.cachePct = t.entrada ? Math.round(t.cache / t.entrada * 100) : 0
        d.tokens = t
        d.ultimas = [...(d.ultimas || []), { e: c.entrada, c: c.cache, s: c.saida, usd: Math.round(c.usd * 1e6) / 1e6 }].slice(-40)
      }
      d.atualizado = Date.now()
      await fs.writeFile(f, JSON.stringify(d, null, 2))
    }).catch(() => {})
  }

  async function read(projectId) {
    try { return JSON.parse(await fs.readFile(await arquivo(projectId), 'utf8')) } catch { return { total: 0, porTipo: {}, chamadas: 0 } }
  }

  // v72o: orçamento POR CRIAÇÃO. Uma criação começa quando o projeto volta a ser usado depois de 6 h parado
  // (ou na 1ª vez); o gasto da criação = total - base. Assim projetos antigos não começam "estourados".
  async function startCreation(projectId, horas = 6) {
    if (!projectId) return null
    await fila.catch(() => {})
    const f = await arquivo(projectId)
    let d = { total: 0, porTipo: {}, chamadas: 0, desde: Date.now() }
    try { d = JSON.parse(await fs.readFile(f, 'utf8')) } catch {}
    const ultimo = Number(d.atualizado || d.baseEm || 0)
    if (d.base === undefined || Date.now() - ultimo > horas * 3600e3) {
      d.base = Number(d.total || 0); d.baseEm = Date.now()
      await fs.writeFile(f, JSON.stringify(d, null, 2))
    }
    return d
  }
  async function creationSpent(projectId) {
    if (!projectId) return 0
    await fila.catch(() => {})
    const d = await read(projectId)
    return Math.max(0, Number(d.total || 0) - Number(d.base || 0))
  }

  return { record, read, startCreation, creationSpent }
}

module.exports = { createCostMeter, costContext: contexto }
