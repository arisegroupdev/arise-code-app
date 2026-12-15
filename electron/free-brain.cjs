// v73m: "cérebro" gratuito (teste). O app fala no formato da OpenAI (Responses); aqui o pedido é
// traduzido para o formato Chat Completions do Gemini ou do GLM, e a resposta volta no formato da OpenAI.
// Só troca o TEXTO (a Miku pensando e olhando fotos). Imagens, voz e transcrição continuam na OpenAI.

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
const ZAI = 'https://api.z.ai/api/paas/v4/chat/completions'

const FREE_BRAINS = {
  'gemini-3.5-flash-lite': { label: 'Gemini 3.5 Flash-Lite', url: GEMINI, key: 'GEMINI_API_KEY', google: true },
  'gemini-3.8-flash': { label: 'Gemini 3.8 Flash', url: GEMINI, key: 'GEMINI_API_KEY', google: true },
  'glm-4.7-flash': { label: 'GLM-4.7 Flash', url: ZAI, key: 'ZAI_API_KEY', vision: 'glm-4.6v-flash' }
}

// o Google não aceita algumas palavras das descrições de ferramentas
function cleanSchema(schema) {
  if (Array.isArray(schema)) return schema.map(cleanSchema)
  if (!schema || typeof schema !== 'object') return schema
  const out = {}
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'additionalProperties' || k === '$schema' || k === 'strict') continue
    if (k === 'properties') out[k] = Object.fromEntries(Object.entries(v || {}).map(([n, s]) => [n, cleanSchema(s)]))
    else if (k === 'type' && Array.isArray(v)) { out[k] = v.find(t => t !== 'null') || 'string'; if (v.includes('null')) out.nullable = true }
    else out[k] = cleanSchema(v)
  }
  return out
}

function convertContent(content) {
  if (typeof content === 'string') return content
  const parts = []
  for (const c of content || []) {
    if (c?.type === 'input_text' || c?.type === 'output_text' || c?.type === 'text') parts.push({ type: 'text', text: String(c.text || '') })
    else if (c?.type === 'input_image' && c.image_url) parts.push({ type: 'image_url', image_url: { url: c.image_url } })
    else if (c?.type === 'input_file') parts.push({ type: 'text', text: `[arquivo "${c.filename || 'anexo'}" não é lido pela IA gratuita]` })
  }
  if (parts.every(p => p.type === 'text')) return parts.map(p => p.text).join('\n')
  return parts
}

function convertMessages(body, brain) {
  const messages = []
  if (body.instructions) messages.push({ role: 'system', content: String(body.instructions) })
  const input = typeof body.input === 'string' ? [{ role: 'user', content: body.input }] : body.input || []
  let calls = null // mensagem "assistant" que está juntando as chamadas de ferramenta
  const pending = new Set() // chamadas ainda sem resposta
  const later = [] // mensagens que chegaram no meio das respostas (ex.: foto gerada pela ferramenta)
  const flush = () => { if (!pending.size) { messages.push(...later.splice(0)); calls = null } }
  for (const item of input) {
    if (item?.type === 'function_call') {
      if (!calls) {
        const last = messages[messages.length - 1]
        calls = last?.role === 'assistant' && !last.tool_calls ? last : messages[messages.push({ role: 'assistant', content: '' }) - 1]
        calls.tool_calls = []
      }
      const call = { id: item.call_id, type: 'function', function: { name: item.name, arguments: item.arguments || '{}' } }
      // Gemini exige devolver a "assinatura de raciocínio" junto da 1ª chamada de cada rodada
      if (item.extra_content) call.extra_content = item.extra_content
      else if (brain.google && !calls.tool_calls.length) call.extra_content = { google: { thought_signature: 'skip_thought_signature_validator' } }
      calls.tool_calls.push(call)
      pending.add(item.call_id)
    } else if (item?.type === 'function_call_output') {
      messages.push({ role: 'tool', tool_call_id: item.call_id, content: String(item.output ?? '') })
      pending.delete(item.call_id)
      flush()
    } else if (item?.role) {
      const role = item.role === 'developer' ? 'system' : item.role
      const message = { role, content: convertContent(item.content) }
      if (pending.size) later.push(message)
      else { calls = null; messages.push(message) }
    } // raciocínio e geração de imagem da OpenAI não existem do outro lado
  }
  for (const id of pending) messages.push({ role: 'tool', tool_call_id: id, content: '{"error":"sem resposta"}' })
  messages.push(...later)
  return messages
}

function toChatRequest(body, model) {
  const brain = FREE_BRAINS[model]
  const messages = convertMessages(body, brain)
  const hasImage = messages.some(m => Array.isArray(m.content) && m.content.some(p => p.type === 'image_url'))
  const request = { model: hasImage && brain.vision ? brain.vision : model, messages }
  const tools = (body.tools || []).filter(t => t?.type === 'function').map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: brain.google ? cleanSchema(t.parameters) : t.parameters } }))
  if (tools.length) { request.tools = tools.slice(0, 128); request.tool_choice = 'auto' }
  if (brain.google) request.reasoning_effort = 'low'
  if (body.max_output_tokens) request.max_tokens = Math.max(8000, body.max_output_tokens) // o raciocínio também conta
  if (body.text?.format?.type === 'json_object') request.response_format = { type: 'json_object' }
  return request
}

function fromChatResponse(data, model) {
  const message = data?.choices?.[0]?.message || {}
  const text = Array.isArray(message.content) ? message.content.map(p => p.text || '').join('') : String(message.content || '')
  const output = []
  if (text) output.push({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] })
  for (const [i, call] of (message.tool_calls || []).entries()) {
    output.push({ type: 'function_call', call_id: call.id || `call_${Date.now()}_${i}`, name: call.function?.name, arguments: call.function?.arguments || '{}', ...(call.extra_content ? { extra_content: call.extra_content } : {}) })
  }
  return { model, output, output_text: text, usage: { input_tokens: data?.usage?.prompt_tokens || 0, output_tokens: data?.usage?.completion_tokens || 0 } }
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Faz o pedido à IA gratuita e devolve uma resposta igual à da OpenAI. Espera quando bate o limite por minuto. */
async function freeBrainFetch({ init, model, key, fetchImpl, sleep = ms => new Promise(r => setTimeout(r, ms)), attempts = 6 }) {
  let brain = FREE_BRAINS[model]
  const fail = (message, status) => json({ error: { message } }, status)
  if (!key) return fail(`Falta a chave do ${brain.label}. Cole em Configurações > Chaves de API (ou volte para a Luna em Modelos da IA).`, 401)
  const original = JSON.parse(init.body)
  let body = JSON.stringify(toChatRequest(original, model))
  for (let attempt = 1; ; attempt++) {
    const response = await fetchImpl(brain.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body, signal: init.signal })
    const raw = await response.text()
    let data = {}
    try { data = JSON.parse(raw) } catch {}
    if (Array.isArray(data)) data = data[0] || {}
    if (response.ok) return json(fromChatResponse(data, model))
    const detail = String(data?.error?.message || raw || '').slice(0, 600)
    const daily = /per ?day|PerDay|daily/i.test(raw)
    if ([429, 500, 502, 503].includes(response.status) && !daily && attempt < attempts && !init.signal?.aborted) {
      // v73u: Google sobrecarregado (503) por 3 tentativas seguidas → tenta o outro Gemini (os dois raramente caem juntos)
      if (response.status === 503 && attempt === 3 && brain.google) {
        const outro = Object.keys(FREE_BRAINS).find(m => FREE_BRAINS[m].google && m !== model)
        if (outro) { model = outro; brain = FREE_BRAINS[outro]; body = JSON.stringify(toChatRequest(original, outro)) }
      }
      const asked = Number(response.headers?.get?.('retry-after')) || Number(raw.match(/"retryDelay"\s*:\s*"(\d+)/)?.[1]) || 0
      await sleep(Math.min(65, asked ? asked + 1 : 10 * attempt) * 1000)
      continue
    }
    if (response.status === 429) return fail(`O limite grátis do ${brain.label} acabou${daily ? ' por hoje' : ' agora'}. Espere ou volte para a Luna em Configurações > Modelos da IA. (${detail})`, 429)
    return fail(`${brain.label} respondeu com erro ${response.status}: ${detail}`, response.status)
  }
}

module.exports = { FREE_BRAINS, freeBrainFetch, toChatRequest, fromChatResponse }
