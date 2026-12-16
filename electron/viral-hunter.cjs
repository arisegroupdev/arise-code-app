'use strict'

// v71f: FERRAMENTAS → Caçador de virais.
// Busca shorts pela API OFICIAL do YouTube (Data API v3) e aplica as regras do usuário:
//   1) o short tem mais de 300 mil visualizações;
//   2) o short MAIS ANTIGO do canal tem menos de 30 dias (canal começou a postar shorts há menos de um mês).
// Nada de vídeo é baixado. O conteúdo vem da transcrição pública (caminho não oficial, pode falhar)
// ou, se falhar, do título + descrição + comentários mais curtidos (API oficial).
const YT = 'https://www.googleapis.com/youtube/v3'
const DAY = 86400000
const MIN_VIEWS = 300000
const MAX_AGE_DAYS = 30
const SHORT_MAX_S = 180 // shorts podem ter até 3 minutos
const TEMAS = ['story', 'horror story', 'animation', 'funny', 'storytime', 'what would you do']

const isoSeconds = iso => { const m = String(iso || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0 }
const decode = s => String(s || '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))

function createViralHunter({ fetchImpl, getYouTubeKey, openAIFetch, readOpenAIKey, model = 'gpt-6-luna' }) {
  let quotaUsed = 0
  async function yt(endpoint, params, cost = 1) {
    const key = await getYouTubeKey()
    if (!key) throw new Error('Falta a chave da API do YouTube. Cole em Configurações → Chaves de API.')
    const url = `${YT}/${endpoint}?${new URLSearchParams({ ...params, key })}`
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(30000) })
    quotaUsed += cost
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const reason = data?.error?.errors?.[0]?.reason || ''
      if (reason === 'quotaExceeded') throw new Error('O limite grátis do YouTube de hoje acabou. Ele volta amanhã.')
      if (res.status === 400 || res.status === 403) throw new Error(`O YouTube recusou a chave ou o pedido (${data?.error?.message || res.status}).`)
      throw new Error(`O YouTube respondeu com erro ${res.status}.`)
    }
    return data
  }
  const chunks = (arr, n = 50) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out }
  async function videoInfo(ids) {
    const out = []
    for (const part of chunks([...new Set(ids)])) { const d = await yt('videos', { part: 'snippet,statistics,contentDetails', id: part.join(','), maxResults: 50 }); out.push(...(d.items || [])) }
    return out
  }

  /** Regra 2: o short mais antigo do canal tem menos de 30 dias? Olha a lista de envios do canal (mais novos primeiro). */
  async function channelIsNew(uploadsId, limit) {
    let pageToken = '', pages = 0, shorts = 0, oldestShort = null
    while (pages < 4) {
      const d = await yt('playlistItems', { part: 'contentDetails', playlistId: uploadsId, maxResults: 50, ...(pageToken ? { pageToken } : {}) })
      pages++
      const items = d.items || []
      const old = items.filter(it => Date.parse(it.contentDetails?.videoPublishedAt || 0) < limit)
      if (old.length) {
        // existe vídeo com mais de 30 dias: se algum deles for short, o canal não é novo
        const info = await videoInfo(old.map(it => it.contentDetails.videoId))
        if (info.some(v => isoSeconds(v.contentDetails?.duration) <= SHORT_MAX_S)) return { novo: false }
      }
      for (const it of items) { const t = it.contentDetails?.videoPublishedAt; if (t && Date.parse(t) >= limit && (!oldestShort || t < oldestShort)) oldestShort = t } // os de mais de 30 dias já foram conferidos: não são shorts
      shorts += items.length
      if (!d.nextPageToken) return { novo: true, primeiroVideo: oldestShort, videos: shorts }
      pageToken = d.nextPageToken
    }
    return { novo: false, incerto: true } // canal grande demais para conferir: fica de fora
  }

  /** Procura shorts virais de canais novos num país. */
  async function search({ pais = 'US', idioma = '', termo = '' } = {}) {
    quotaUsed = 0
    const regionCode = String(pais || 'US').toUpperCase().slice(0, 2)
    const now = Date.now(), limit = now - MAX_AGE_DAYS * DAY
    const found = new Map()
    // a busca genérica só traz canais grandes e antigos; por TEMA aparecem os canais novos (medido em 05/12).
    // Sem tema: varre vários temas (1 página cada, 100 de cota cada). Com tema: 2 páginas desse tema.
    const temas = termo ? [String(termo).slice(0, 80), String(termo).slice(0, 80)] : TEMAS
    let pageToken = ''
    for (let i = 0; i < temas.length; i++) {
      const d = await yt('search', { part: 'id', type: 'video', videoDuration: 'short', order: 'viewCount', publishedAfter: new Date(limit).toISOString(), regionCode, maxResults: 50, q: temas[i], ...(idioma ? { relevanceLanguage: idioma } : {}), ...(termo && pageToken ? { pageToken } : {}) }, 100)
      for (const it of d.items || []) if (it.id?.videoId) found.set(it.id.videoId, true)
      if (termo) { if (!d.nextPageToken) break; pageToken = d.nextPageToken }
    }
    const videos = (await videoInfo([...found.keys()])).filter(v => Number(v.statistics?.viewCount || 0) > MIN_VIEWS && isoSeconds(v.contentDetails?.duration) <= SHORT_MAX_S)
    const channelIds = [...new Set(videos.map(v => v.snippet.channelId))]
    const channels = new Map()
    for (const part of chunks(channelIds)) { const d = await yt('channels', { part: 'snippet,contentDetails,statistics', id: part.join(','), maxResults: 50 }); for (const c of d.items || []) channels.set(c.id, c) }
    const verdict = new Map()
    for (const id of channelIds) {
      const c = channels.get(id); const uploads = c?.contentDetails?.relatedPlaylists?.uploads
      verdict.set(id, uploads ? await channelIsNew(uploads, limit).catch(() => ({ novo: false })) : { novo: false })
    }
    // v71o: devolve TODOS os virais (> 300 mil); os de canal novo vêm primeiro e marcados
    const out = videos.map(v => {
      const c = channels.get(v.snippet.channelId), vd = verdict.get(v.snippet.channelId) || {}
      return { id: v.id, titulo: decode(v.snippet.title), canal: decode(v.snippet.channelTitle), canalId: v.snippet.channelId, inscritos: Number(c?.statistics?.subscriberCount || 0), visualizacoes: Number(v.statistics.viewCount || 0), curtidas: Number(v.statistics.likeCount || 0), comentarios: Number(v.statistics.commentCount || 0), publicado: v.snippet.publishedAt, segundos: isoSeconds(v.contentDetails.duration), miniatura: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url || '', idioma: v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || '', canalNovo: !!vd.novo, canalGrande: !!vd.incerto, primeiroVideoDoCanal: vd.primeiroVideo || '', url: `https://www.youtube.com/shorts/${v.id}` }
    }).sort((a, b) => (Number(b.canalNovo) - Number(a.canalNovo)) || (b.visualizacoes - a.visualizacoes))
    return { novos: out.filter(v => v.canalNovo).length, pais: regionCode, analisados: found.size, acima300k: videos.length, canais: channelIds.length, resultados: out, cotaUsada: quotaUsed }
  }

  /** Transcrição pública (caminho não oficial: pode falhar a qualquer momento). */
  async function transcript(videoId) {
    try {
      const page = await fetchImpl(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=pt`, { headers: { 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(20000) }).then(r => r.text())
      const m = page.match(/"captionTracks":(\[.*?\])/)
      if (!m) return ''
      const tracks = JSON.parse(m[1])
      const pick = tracks.find(t => !t.kind && /^en|^pt/.test(t.languageCode)) || tracks.find(t => /^en|^pt/.test(t.languageCode)) || tracks[0]
      if (!pick?.baseUrl || !/^https:\/\/www\.youtube\.com\/api\/timedtext/.test(pick.baseUrl)) return ''
      const xml = await fetchImpl(pick.baseUrl, { signal: AbortSignal.timeout(20000) }).then(r => r.text())
      const text = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map(x => decode(decode(x[1])).replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ')
      return text.slice(0, 6000)
    } catch { return '' }
  }

  /** Conteúdo do short: transcrição; se não vier, título + descrição + comentários mais curtidos. */
  async function content(videoId) {
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(String(videoId))) throw new Error('Vídeo inválido.')
    const [info] = await videoInfo([videoId])
    if (!info) throw new Error('Não encontrei esse vídeo no YouTube.')
    const fala = await transcript(videoId)
    let comentarios = []
    try { const d = await yt('commentThreads', { part: 'snippet', videoId, order: 'relevance', maxResults: 15, textFormat: 'plainText' }); comentarios = (d.items || []).map(c => String(c.snippet?.topLevelComment?.snippet?.textOriginal || '').slice(0, 200)).filter(Boolean) } catch {}
    return { fonte: fala ? 'transcrição' : 'só dados do vídeo', titulo: decode(info.snippet.title), descricao: String(info.snippet.description || '').slice(0, 1500), tags: (info.snippet.tags || []).slice(0, 15), transcricao: fala, comentarios, segundos: isoSeconds(info.contentDetails?.duration), visualizacoes: Number(info.statistics?.viewCount || 0) }
  }

  /** Miku (Luna) escreve uma história NOVA, parecida no raciocínio, mas diferente. */
  async function makeStory({ videoId, destino = 'code', anterior = '' }) {
    const c = await content(videoId)
    const key = await readOpenAIKey()
    if (!key) throw new Error('Falta a chave da OpenAI (Configurações → Chaves de API).')
    const alvo = destino === 'curtas' ? 'um CURTA em imagens (uma frase por linha, cada linha vira uma imagem; 12 a 22 linhas)' : destino === 'serie' ? 'o 1º episódio de uma SÉRIE animada (com gancho para o próximo episódio)' : 'um short animado vertical contado por UM NARRADOR só (tudo em 3ª pessoa, sem falas de personagens; 30 a 60 segundos)'
    const rules = [
      'Você é roteirista de shorts virais. Recebe os dados de um short que viralizou e escreve uma história NOVA em português do Brasil. TUDO o que você escrever (título, descrição, hashtags, roteiro) é em português do Brasil, mesmo que os dados do original venham em outro idioma.',
      'Pegue SÓ o raciocínio: o tipo de gancho dos primeiros 2 segundos, o ritmo, a virada e o tipo de final. NUNCA copie personagens, nomes, falas, frases ou a mesma situação. Outros personagens (originais), outro lugar, outro conflito.',
      `O roteiro é para ${alvo}.`,
      // v72t (pedido do usuário): roteiro em LOOP — a última frase se encaixa na primeira, para o vídeo recomeçar sem emenda
      ...(destino === 'serie' ? [] : ['ROTEIRO EM LOOP (obrigatório): a ÚLTIMA frase termina incompleta e se completa com a PRIMEIRA, para quem assiste não perceber onde o vídeo recomeça. Ex.: 1ª frase: "morangos não deveriam ser comidos à noite..."; última frase: "e é por isso que" → ao recomeçar, lê-se "e é por isso que morangos não deveriam ser comidos à noite". A 1ª frase precisa funcionar sozinha como gancho E como continuação da última; a última NÃO tem ponto final. Não escreva conclusão, moral ou "inscreva-se" depois dela.']),
      // v74: estrutura de história que prende (ideias do guia MIT cartoon-shorts-kit, reescritas)
      'ESTRUTURA: a 1ª frase (até 15 palavras) mostra alguém FAZENDO algo estranho com um objeto, com um detalhe absurdo, sem pergunta, sem data e sem "você sabia". Nas frases seguintes: pelo menos 6 em cada 10 mostram uma ação que dá para DESENHAR (pegar, correr, cair, abrir, quebrar), a primeira virada vem antes de 10 segundos, um objeto plantado no começo volta no final, alguém duvida ou ri e erra, há UMA pergunta curta que o público estaria fazendo e perto do fim a explicação concreta de como aquilo funciona. Frases curtas; nada de estatísticas nem moral.',
      'Responda neste formato, sem nada antes:',
      'TÍTULO: <título para o YouTube SEMPRE em português do Brasil (mesmo que o original esteja em espanhol, inglês ou outro idioma: NUNCA devolva o título em outro idioma nem copie o original), MODELADO só na forma do original: tamanho e tipo de gancho (pergunta, número, emoji...), mas com o sentido do NOSSO roteiro>',
      'DESCRIÇÃO: <descrição curta para o YouTube (2 a 3 linhas, em português do Brasil) MODELADA na descrição original: mesmo jeito de escrever, com o sentido do nosso roteiro; sem links e sem @>',
      'HASHTAGS: <5 a 8 hashtags em português, no estilo das tags originais, ex.: #curiosidades #shorts>',
      'POR QUE O ORIGINAL VIRALIZOU: <2 a 3 linhas>',
      'O QUE MUDEI: <1 a 2 linhas>',
      // v73s (ideia do usuário): a ficha da história viaja junto com o roteiro
      ...(destino === 'curtas' ? [] : [
        'PERSONAGENS: <uma linha por personagem, no formato "- Nome — papel na história — aparência (idade, cabelo, roupa, chapéu ou acessório, cores)">. O número de linhas = quantos personagens a história tem (ex.: 3 amigos = 3 linhas, cada um com aparência DIFERENTE dos outros). No máximo 4 personagens; só quem aparece no roteiro.',
        'LUGARES: <uma linha por lugar, no formato "- Nome — descrição com pelo menos 6 detalhes (objetos, cores, hora do dia)">; de 3 a 5 lugares diferentes, na ordem em que aparecem.'
      ]),
      'ROTEIRO:',
      (destino === 'serie' ? '<o roteiro, uma frase por linha; falas com o nome do personagem antes>' : '<o roteiro, uma frase por linha, TUDO narração do narrador (sem nome de personagem antes, sem diálogo)>')
    ].join('\n')
    const input = [`TÍTULO ORIGINAL: ${c.titulo}`, `DURAÇÃO: ${c.segundos} s · ${c.visualizacoes} visualizações`, c.transcricao ? `TRANSCRIÇÃO: ${c.transcricao}` : '(sem transcrição)', c.descricao ? `DESCRIÇÃO: ${c.descricao}` : '', c.tags.length ? `TAGS: ${c.tags.join(', ')}` : '', c.comentarios.length ? `COMENTÁRIOS MAIS CURTIDOS:\n- ${c.comentarios.join('\n- ')}` : '', anterior ? `ROTEIRO ANTERIOR (o usuário NÃO gostou e pediu outro; escreva um roteiro BEM DIFERENTE deste: outra ideia, outros personagens, outro título):\n${String(anterior).slice(0, 2500)}` : ''].filter(Boolean).join('\n\n') // v73d: Gerar novamente
    const res = await openAIFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, reasoning: { effort: 'low' }, store: false, max_output_tokens: 3000, instructions: rules, input }),
      signal: AbortSignal.timeout(180000)
    }, { label: 'Caçador de virais' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A OpenAI respondeu com erro ${res.status}.`)
    const text = String(data.output_text || (data.output || []).flatMap(i => i.content || []).filter(i => i.type === 'output_text').map(i => i.text).join('\n')).trim()
    if (!text) throw new Error('A Miku não devolveu o roteiro. Tente de novo.')
    const titulo = (text.match(/^T[ÍI]TULO:\s*(.+)$/mi)?.[1] || c.titulo).trim().slice(0, 80)
    const { parseStory } = require('./drive-delivery.cjs') // v72b
    const pub = parseStory(text)
    return { titulo, descricao: pub.descricao, hashtags: pub.hashtags, texto: text, fonte: c.fonte, original: { id: videoId, titulo: c.titulo, url: `https://www.youtube.com/shorts/${videoId}` } }
  }

  return { search, content, makeStory }
}

module.exports = { createViralHunter, isoSeconds }
