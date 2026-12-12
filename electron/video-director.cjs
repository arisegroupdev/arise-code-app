'use strict'
// v6.6: DIRETOR (GPT-6.1 Terra) — chamado só em duas etapas curtas para economizar:
//   plano   — revisa a história/plano/cenas antes dos stills e devolve correções objetivas;
//   revisao — olha as folhas de quadros (imagens) e aponta tomada por tomada o que está errado.
// Todo o resto da produção continua com o modelo normal (Luna). Respostas curtas (limite de saída) para custar pouco.
const fs = require('node:fs/promises')
const path = require('node:path')

const DIRECTOR_MODEL = process.env.ARISE_DIRECTOR_MODEL || 'gpt-6.1-terra'
const clip = (t, n) => String(t || '').slice(0, n)

function createVideoDirector({ openAIFetch, readOpenAIKey, engineDirFor, lessons }) {
  async function readText(dir, rel, n) { try { return clip(await fs.readFile(path.join(dir, rel), 'utf8'), n) } catch { return '' } }

  async function consult({ projectId, etapa, episode, texto = '', imagens = [] }) {
    if (!['plano', 'revisao'].includes(etapa)) throw new Error('etapa precisa ser "plano" ou "revisao".')
    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(String(episode || ''))) throw new Error('Episódio inválido.')
    const key = await readOpenAIKey()
    if (!key) throw new Error('A chave da OpenAI não está configurada.')
    const engineDir = await engineDirFor(projectId)
    const ep = path.join('episodes', episode)
    const shots = await readText(engineDir, path.join(ep, 'shots.json'), 12000)
    const plano = await readText(engineDir, path.join(ep, 'plano.json'), 16000)
    const scenes = await readText(engineDir, path.join(ep, 'scenes.json'), 24000)
    let catalog = ''
    try {
      const c = JSON.parse(await fs.readFile(path.join(engineDir, 'src', 'scene', 'catalog.json'), 'utf8'))
      catalog = JSON.stringify({ bases: Object.keys(c.places?.bases || {}), pieces: Object.keys(c.places?.pieces || {}), props: Object.keys(c.props || {}), handProps: c.character?.prop, eyes: c.character?.eyes, mouth: c.character?.mouth, emotions: Object.keys(c.emotions || {}), shots: Object.keys(c.shots || {}), angles: Object.keys(c.angles || {}), moves: Object.keys(c.moves || {}) })
    } catch {}
    const rules = [
      'Você é o DIRETOR de shorts animados 3D cartum do ARISE CODE. Responda em português, curto e objetivo (no máximo ~350 palavras).',
      'Regras do canal: narração conta a história (nunca a câmera); gancho na 1ª fala; tomadas de 2–3 s (5–8 palavras); variedade (tamanho, ângulo, objeto em close a cada ~8 tomadas; nunca 3 tomadas iguais seguidas); expressão = sentido da frase (frase triste/medo nunca com sorriso); o cenário é o que o lugar É na história; todo objeto citado aparece; rosto inteiro no quadro; movimentos bruscos no máximo 2; final volta ao começo (loop).',
      `Use SOMENTE o vocabulário do catálogo: ${catalog}`,
      lessons ? `Lições de vídeos anteriores (não repetir): \n${clip(lessons, 4000)}` : ''
    ].filter(Boolean).join('\n')
    let input
    if (etapa === 'plano') {
      input = [{ role: 'user', content: [{ type: 'input_text', text: `ETAPA: revisar o PLANO antes dos stills.\nRoteiro/pedido do usuário:\n${clip(texto, 8000)}\n\nshots.json:\n${shots}\n\nplano.json:\n${plano}\n\nscenes.json:\n${scenes}\n\nResponda com: 1) os problemas mais graves (cenário errado, emoção errada, tomadas iguais/curtas, objeto faltando, falta de variedade), cada um com a tomada e a correção exata em termos de scenes.json; 2) no máximo 10 correções, das mais importantes para as menos. Se estiver bom, diga "PLANO OK".` }] }]
    } else {
      const parts = [{ type: 'input_text', text: `ETAPA: revisar os STILLS (folhas de quadros abaixo) antes de pedir aprovação ao usuário.\nshots.json (falas por tomada):\n${shots}\n\nscenes.json (resumo):\n${clip(scenes, 12000)}\n\nPara cada tomada com problema, diga: tomada N — o que está errado (emoção × frase, objeto citado ausente, lugar errado, rosto cortado/personagem pequeno, igual às vizinhas) — correção exata. No máximo 12 itens. Se tudo estiver bom, diga "STILLS OK".` }]
      const list = (Array.isArray(imagens) ? imagens : []).slice(0, 4)
      if (!list.length) throw new Error('Informe as imagens (folhas de contato ou stills) em "imagens".')
      for (const rel of list) {
        const projectRoot = path.resolve(engineDir, '..', '..')
        const abs = path.resolve(projectRoot, String(rel))
        if (!abs.startsWith(projectRoot + path.sep)) throw new Error('Imagem fora do projeto.')
        const buf = await fs.readFile(abs)
        if (buf.length > 4 * 1024 * 1024) throw new Error(`Imagem grande demais: ${rel}`)
        const mime = /\.jpe?g$/i.test(abs) ? 'image/jpeg' : 'image/png'
        parts.push({ type: 'input_image', image_url: `data:${mime};base64,${buf.toString('base64')}`, detail: 'high' })
      }
      input = [{ role: 'user', content: parts }]
    }
    const response = await openAIFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: DIRECTOR_MODEL, reasoning: { effort: 'low' }, store: false, max_output_tokens: 2500, instructions: rules, input }),
      signal: AbortSignal.timeout(180000)
    }, { label: 'Diretor (Terra)' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error?.message || `O diretor respondeu com status ${response.status}.`)
    const text = data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n')
    return { etapa, model: DIRECTOR_MODEL, review: clip(text, 12000), usage: data.usage || null, note: 'Parecer do diretor (Terra). Aplique as correções no scenes.json/plano.json antes de seguir; não mostre o parecer inteiro ao usuário, só um resumo do que mudou.' }
  }
  return { consult, model: DIRECTOR_MODEL }
}

module.exports = { createVideoDirector, DIRECTOR_MODEL }
