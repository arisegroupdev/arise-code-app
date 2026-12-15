// v73m: confere a tradução OpenAI <-> IA gratuita (sem internet)
const assert = require('node:assert/strict')
const { freeBrainFetch, toChatRequest } = require('../electron/free-brain.cjs')

;(async () => {
  const body = {
    instructions: 'regras', max_output_tokens: 1200,
    tools: [{ type: 'function', name: 'ver', description: 'v', parameters: { type: 'object', additionalProperties: false, properties: { a: { type: ['string', 'null'] } } } }, { type: 'web_search' }],
    input: [
      { role: 'user', content: [{ type: 'input_text', text: 'oi' }] },
      { type: 'function_call', call_id: '1', name: 'ver', arguments: '{}' },
      { type: 'function_call', call_id: '2', name: 'ver', arguments: '{}' },
      { type: 'function_call_output', call_id: '1', output: 'um' },
      { role: 'user', content: [{ type: 'input_image', image_url: 'data:image/png;base64,AA' }] },
      { type: 'function_call_output', call_id: '2', output: 'dois' }
    ]
  }
  const req = toChatRequest(body, 'gemini-3.5-flash-lite')
  assert.deepEqual(req.messages.map(m => m.role), ['system', 'user', 'assistant', 'tool', 'tool', 'user'])
  assert.equal(req.messages[2].tool_calls.length, 2)
  assert.ok(req.messages[2].tool_calls[0].extra_content.google.thought_signature)
  assert.equal(req.tools.length, 1)
  assert.equal(req.tools[0].function.parameters.additionalProperties, undefined)
  assert.equal(req.tools[0].function.parameters.properties.a.type, 'string')
  assert.equal(req.max_tokens, 8000)
  assert.equal(toChatRequest(body, 'glm-4.7-flash').model, 'glm-4.6v-flash')

  // limite por minuto: espera e tenta de novo; a resposta volta no formato da OpenAI
  const replies = [
    new Response('{"error":{"message":"rate"}}', { status: 429 }),
    new Response(JSON.stringify({ choices: [{ message: { content: 'pronto', tool_calls: [{ id: 'x', function: { name: 'ver', arguments: '{"a":1}' }, extra_content: { google: { thought_signature: 's' } } }] } }] }))
  ]
  const waits = []
  const res = await freeBrainFetch({ init: { body: JSON.stringify(body) }, model: 'gemini-3.8-flash', key: 'k', fetchImpl: async () => replies.shift(), sleep: async ms => waits.push(ms) })
  const data = await res.json()
  assert.equal(res.ok, true)
  assert.equal(waits.length, 1)
  assert.equal(data.output_text, 'pronto')
  assert.equal(data.output[1].call_id, 'x')
  assert.equal(toChatRequest({ input: data.output }, 'gemini-3.8-flash').messages[0].tool_calls[0].extra_content.google.thought_signature, 's')

  const semChave = await freeBrainFetch({ init: { body: '{}' }, model: 'glm-4.7-flash', key: '' })
  assert.equal(semChave.status, 401)
  console.log('OK: IA gratuita (tradução)')
})().catch(error => { console.error(error); process.exit(1) })
