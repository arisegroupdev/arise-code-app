'use strict'
// v71l: FERRAMENTAS → Publicar nas redes (via Make).
// O app NÃO posta direto: copia o vídeo para a pasta do Google Drive (Drive para computador) e manda ao webhook
// do Make o NOME do arquivo + os textos de cada rede. O Make acha o vídeo no Drive e posta (YouTube, Instagram,
// Facebook, TikTok). Kwai não tem postagem automática: fica "pronto para postar à mão".
const fs = require('node:fs/promises')
const path = require('node:path')
const { execFile } = require('node:child_process')
const ffmpeg = (args, timeout = 120000) => new Promise((resolve, reject) => execFile('ffmpeg', ['-hide_banner', ...args], { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (e, _o, err) => (e && !/Duration/.test(String(err)) ? reject(new Error(String(err || e.message).slice(-300))) : resolve(String(err || '')))))

const REDES = ['youtube', 'instagram', 'facebook', 'tiktok', 'kwai']
const PASTA_DRIVE = ['ARISE CODE', 'Postagens']
const DEFAULT_CONFIG = {
  redes: { youtube: true, instagram: true, facebook: true, tiktok: true, kwai: false },
  // YouTube: paraCriancas = "feito para crianças" (obrigatório informar); conteudoSintetico = aviso de conteúdo alterado/sintético (IA)
  youtube: { privacidade: 'public', playlist: '', categoria: 'Entertainment', paraCriancas: false, conteudoSintetico: true, idioma: 'pt-BR', notificar: true },
  instagram: { mostrarNoFeed: true, colaboradores: '' },
  facebook: { tituloIgualYoutube: true },
  // TikTok: conteudoIA = rótulo "gerado por IA"; comercial = divulgação de conteúdo comercial (nao | minha_marca | parceria)
  tiktok: { privacidade: 'PUBLIC_TO_EVERYONE', comentarios: true, dueto: true, costura: true, conteudoIA: true, comercial: 'nao' },
  hashtags: '',
  idioma: 'português do Brasil',
  driveRaiz: '' // vazio = acha sozinho
}

function createSocialPublisher({ dataDir, projectsDir, listProjects, getWebhook, saveWebhook, removeWebhook, fetchImpl, openAIFetch, readOpenAIKey, model = 'gpt-6-luna' }) {
  const configFile = () => path.join(dataDir(), 'publicar-config.json')
  const historyFile = () => path.join(dataDir(), 'publicar-historico.json')

  async function readConfig() {
    const raw = JSON.parse(await fs.readFile(configFile(), 'utf8').catch(() => '{}'))
    return { ...DEFAULT_CONFIG, ...raw, redes: { ...DEFAULT_CONFIG.redes, ...(raw.redes || {}) }, youtube: { ...DEFAULT_CONFIG.youtube, ...(raw.youtube || {}) }, instagram: { ...DEFAULT_CONFIG.instagram, ...(raw.instagram || {}) }, facebook: { ...DEFAULT_CONFIG.facebook, ...(raw.facebook || {}) }, tiktok: { ...DEFAULT_CONFIG.tiktok, ...(raw.tiktok || {}) } }
  }
  async function saveConfig(input = {}) {
    const cur = await readConfig()
    const redes = {}; for (const r of REDES) redes[r] = Boolean((input.redes || cur.redes)[r])
    const next = {
      redes,
      ...cleanOptions(input, cur),
      hashtags: String(input.hashtags ?? cur.hashtags).slice(0, 300),
      idioma: String(input.idioma ?? cur.idioma).slice(0, 60) || DEFAULT_CONFIG.idioma,
      driveRaiz: String(input.driveRaiz ?? cur.driveRaiz).slice(0, 400)
    }
    await fs.mkdir(dataDir(), { recursive: true })
    await fs.writeFile(configFile(), JSON.stringify(next, null, 2))
    return next
  }

  // opções de cada rede (config padrão OU ajustes só desta postagem)
  function cleanOptions(input = {}, cur = DEFAULT_CONFIG) {
    const yt = { ...cur.youtube, ...(input.youtube || {}) }, ig = { ...cur.instagram, ...(input.instagram || {}) }, fb = { ...cur.facebook, ...(input.facebook || {}) }, tk = { ...cur.tiktok, ...(input.tiktok || {}) }
    const b = v => Boolean(v)
    return {
      youtube: { privacidade: ['public', 'unlisted', 'private'].includes(yt.privacidade) ? yt.privacidade : 'public', playlist: String(yt.playlist || '').slice(0, 200), categoria: String(yt.categoria || 'Entertainment').slice(0, 60), paraCriancas: b(yt.paraCriancas), conteudoSintetico: b(yt.conteudoSintetico), idioma: String(yt.idioma || 'pt-BR').slice(0, 10), notificar: b(yt.notificar) },
      instagram: { mostrarNoFeed: b(ig.mostrarNoFeed), colaboradores: String(ig.colaboradores || '').slice(0, 120) },
      facebook: { tituloIgualYoutube: b(fb.tituloIgualYoutube) },
      tiktok: { privacidade: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'].includes(tk.privacidade) ? tk.privacidade : 'PUBLIC_TO_EVERYONE', comentarios: b(tk.comentarios), dueto: b(tk.dueto), costura: b(tk.costura), conteudoIA: b(tk.conteudoIA), comercial: ['nao', 'minha_marca', 'parceria'].includes(tk.comercial) ? tk.comercial : 'nao' }
    }
  }

  // capas: 6 quadros do vídeo (sem IA, de graça); a tela escolhe A e B e escreve o texto por cima
  async function frames({ video } = {}) {
    if (!video) throw new Error('Escolha o vídeo primeiro.')
    const info = await ffmpeg(['-i', video], 30000).catch(e => String(e.message))
    const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(info); const dur = d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0
    if (!dur) throw new Error('Não consegui ler a duração do vídeo.')
    const dir = path.join(dataDir(), 'publicar', 'quadros', Date.now().toString(36)); await fs.mkdir(dir, { recursive: true })
    const out = []
    for (let i = 0; i < 6; i++) {
      const t = dur * (0.08 + i * 0.16), file = path.join(dir, `q${i + 1}.jpg`)
      await ffmpeg(['-loglevel', 'error', '-y', '-ss', t.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '3', file], 60000)
      const buf = await fs.readFile(file).catch(() => null)
      if (buf) out.push({ file, tempoMs: Math.round(t * 1000), dataUrl: 'data:image/jpeg;base64,' + buf.toString('base64') })
    }
    return out
  }
  async function saveCover({ dataUrl, letra = 'a' } = {}) {
    const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
    if (!m) throw new Error('Capa inválida.')
    const buf = Buffer.from(m[2], 'base64'); if (buf.length > 15 * 1024 * 1024) throw new Error('Capa grande demais.')
    const dir = path.join(dataDir(), 'publicar', 'capas'); await fs.mkdir(dir, { recursive: true })
    const file = path.join(dir, `capa-${Date.now().toString(36)}-${letra === 'b' ? 'b' : 'a'}.${m[1] === 'png' ? 'png' : 'jpg'}`)
    await fs.writeFile(file, buf); return file
  }

  // Google Drive para computador: aparece como uma letra (G:\Meu Drive) ou pasta do usuário
  async function findDrive(cfg) {
    const tries = []
    if (cfg?.driveRaiz) tries.push(cfg.driveRaiz)
    for (const l of 'GHIJKLMNOPQRSTUVWXYZDEF') for (const n of ['Meu Drive', 'My Drive']) tries.push(`${l}:\\${n}`)
    const home = process.env.USERPROFILE || process.env.HOME || ''
    for (const n of ['Google Drive\\Meu Drive', 'Google Drive\\My Drive', 'Google Drive', 'Meu Drive', 'My Drive']) tries.push(path.join(home, n))
    for (const p of tries) { try { if ((await fs.stat(p)).isDirectory()) return p } catch {} }
    return ''
  }
  async function status() {
    const cfg = await readConfig()
    const drive = await findDrive(cfg)
    return { config: cfg, webhook: Boolean(await getWebhook()), drive, pastaDrive: drive ? path.join(drive, ...PASTA_DRIVE) : '', redes: REDES }
  }

  // vídeos prontos dos projetos (CODE/2D/SÉRIE: episodes/<ep>/out/*-short.mp4; CURTAS: curtas/curta.mp4)
  async function listVideos() {
    const names = new Map(((await listProjects().catch(() => [])) || []).map(p => [p.id, p.name]))
    const out = []
    async function walk(dir, depth, projectId) {
      if (depth > 7 || out.length > 300) return
      let entries = []; try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
      for (const e of entries) {
        if (e.isDirectory()) { if (!['node_modules', '.git', 'public', 'stills', 'props', 'imagens', 'tex', 'models'].includes(e.name)) await walk(path.join(dir, e.name), depth + 1, projectId); continue }
        const low = e.name.toLowerCase()
        const ok = (low.endsWith('-short.mp4') && /[\\/]out$/.test(dir)) || (low === 'curta.mp4' && /[\\/]curtas$/.test(dir))
        if (!ok) continue
        const full = path.join(dir, e.name); const st = await fs.stat(full).catch(() => null); if (!st) continue
        out.push({ path: full, nome: e.name, projeto: names.get(projectId) || projectId, tamanhoMB: Math.round(st.size / 1e5) / 10, data: st.mtime.toISOString() })
      }
    }
    let projs = []; try { projs = await fs.readdir(projectsDir(), { withFileTypes: true }) } catch {}
    for (const p of projs) if (p.isDirectory()) await walk(path.join(projectsDir(), p.name), 0, p.name)
    return out.sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60)
  }

  // história do vídeo (para a Miku escrever os textos): story.md / roteiro perto do vídeo
  async function storyFor(videoPath) {
    let dir = path.dirname(videoPath)
    for (let i = 0; i < 3; i++) {
      for (const f of ['story.md', 'plano.json', 'shots.json']) { const t = await fs.readFile(path.join(dir, f), 'utf8').catch(() => ''); if (t) return t.slice(0, 6000) }
      dir = path.dirname(dir)
    }
    return ''
  }

  async function makeTexts({ video, projeto = '', ideia = '' } = {}) {
    if (!video) throw new Error('Escolha o vídeo primeiro.')
    const key = await readOpenAIKey(); if (!key) throw new Error('Configure a chave da OpenAI em Configurações > Chaves de API.')
    const cfg = await readConfig()
    const historia = await storyFor(video)
    const rules = [
      `Você é a Miku, social media do canal. Escreva os textos de postagem de UM short vertical em ${cfg.idioma}, cada rede com o seu jeito.`,
      'youtube: titulo (até 90 caracteres, curioso, sem caixa alta inteira, termina com #shorts), descricao (2 a 4 linhas + 3 a 5 hashtags), tags (8 a 12 palavras-chave, sem #).',
      'instagram: legenda (gancho na 1ª linha, 1 a 3 linhas, pergunta para comentar, 5 a 8 hashtags no fim).',
      'facebook: texto (2 a 3 linhas, tom de conversa, 2 a 3 hashtags).',
      'tiktok: legenda (até 150 caracteres, direta, 3 a 5 hashtags).',
      'kwai: legenda (até 150 caracteres, 3 a 5 hashtags).',
      'capa: texto (2 a 4 palavras de impacto para escrever na capa, em MAIÚSCULAS) e textoB (outra opção diferente, para o teste A/B).',
      cfg.hashtags ? `Inclua sempre estas hashtags do canal: ${cfg.hashtags}.` : '',
      'Nunca invente fatos que não estão na história. Sem emojis em excesso (no máximo 2 por texto).',
      'Responda SÓ com JSON válido, sem nada antes ou depois: {"youtube":{"titulo":"","descricao":"","tags":[]},"instagram":{"legenda":""},"facebook":{"texto":""},"tiktok":{"legenda":""},"kwai":{"legenda":""},"capa":{"texto":"","textoB":""}}'
    ].filter(Boolean).join('\n')
    const input = [`PROJETO: ${projeto}`, ideia ? `PEDIDO DO USUÁRIO: ${ideia}` : '', historia ? `HISTÓRIA / ROTEIRO DO VÍDEO:\n${historia}` : `(sem roteiro salvo; use o nome do projeto e do arquivo: ${path.basename(video)})`].filter(Boolean).join('\n\n')
    const res = await openAIFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, reasoning: { effort: 'low' }, store: false, max_output_tokens: 2000, instructions: rules, input }),
      signal: AbortSignal.timeout(120000)
    }, { label: 'Publicar nas redes' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A OpenAI respondeu com erro ${res.status}.`)
    const text = String(data.output_text || (data.output || []).flatMap(i => i.content || []).filter(i => i.type === 'output_text').map(i => i.text).join('\n')).trim()
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    let t; try { t = JSON.parse(json) } catch { throw new Error('A Miku não devolveu os textos no formato certo. Tente de novo.') }
    return {
      youtube: { titulo: String(t.youtube?.titulo || '').slice(0, 100), descricao: String(t.youtube?.descricao || '').slice(0, 4900), tags: (Array.isArray(t.youtube?.tags) ? t.youtube.tags : []).map(String).slice(0, 15) },
      instagram: { legenda: String(t.instagram?.legenda || '').slice(0, 2200) },
      facebook: { texto: String(t.facebook?.texto || '').slice(0, 5000) },
      tiktok: { legenda: String(t.tiktok?.legenda || '').slice(0, 2200) },
      kwai: { legenda: String(t.kwai?.legenda || '').slice(0, 1000) },
      capa: { texto: String(t.capa?.texto || '').slice(0, 40), textoB: String(t.capa?.textoB || '').slice(0, 40) }
    }
  }

  const checkUrl = u => { const s = String(u || '').trim(); if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(s)) throw new Error('O endereço do webhook precisa começar com https:// (copie do módulo "Webhooks" do Make).'); return s }
  async function setWebhook(url) { await saveWebhook(checkUrl(url)); return { saved: true } }
  async function clearWebhook() { await removeWebhook(); return { removed: true } }

  async function post(payload, timeoutMs) {
    const url = await getWebhook(); if (!url) throw new Error('Cole o endereço do webhook do Make primeiro.')
    let res
    try { res = await fetchImpl(checkUrl(url), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs) }) }
    catch (e) { throw new Error(`Não consegui falar com o Make (${e.message}).`) }
    const body = await res.text().catch(() => '')
    let json = null; try { json = JSON.parse(body) } catch {}
    if (!res.ok) throw new Error(res.status === 410 || res.status === 404 ? 'O Make não achou esse webhook (cenário desligado ou endereço errado).' : `O Make respondeu com erro ${res.status}: ${body.slice(0, 200)}`)
    return { status: res.status, texto: body.slice(0, 500), json }
  }
  async function test() {
    // manda um pacote COMPLETO de exemplo: o Make aprende todos os campos com ele (no cenário, filtre tipo = postagem)
    const r = await post({ tipo: 'teste', app: 'ARISE CODE', id: 'pub_teste', criadoEm: new Date().toISOString(), projeto: 'Teste', video: { arquivo: 'exemplo.mp4', pastaDrive: PASTA_DRIVE.join('/'), tamanhoMB: 1 }, redes: { youtube: { ativo: false, titulo: 'Título de teste #shorts', descricao: 'Descrição de teste', tags: ['teste'], privacidade: 'private', playlist: '', categoria: 'Entertainment' }, instagram: { ativo: false, legenda: 'Legenda de teste' }, facebook: { ativo: false, texto: 'Texto de teste' }, tiktok: { ativo: false, legenda: 'Legenda de teste', privacidade: 'SELF_ONLY' } } }, 30000)
    return { ok: true, message: `O Make recebeu o teste (resposta: ${r.texto.slice(0, 80) || r.status}).` }
  }

  const slug = s => String(s || 'video').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video'
  async function publish({ video, projeto = '', textos = {}, redes, opcoes = null, publicarEm = '', capas = {} } = {}) {
    if (!video || !/\.mp4$/i.test(video)) throw new Error('Escolha um vídeo .mp4.')
    const st = await fs.stat(video).catch(() => null); if (!st) throw new Error('O arquivo do vídeo não foi encontrado.')
    const cfg = await readConfig()
    const op = cleanOptions(opcoes || {}, cfg)
    const quando = publicarEm ? new Date(publicarEm) : null
    if (quando && (isNaN(quando.getTime()) || quando.getTime() < Date.now() + 10 * 60000)) throw new Error('O agendamento precisa ser pelo menos 10 minutos no futuro.')
    const ativas = REDES.filter(r => (redes ? redes[r] : cfg.redes[r]))
    const auto = ativas.filter(r => r !== 'kwai')
    if (!ativas.length) throw new Error('Ligue pelo menos uma rede.')
    let arquivo = '', pasta = ''
    if (auto.length) {
      if (!(await getWebhook())) throw new Error('Cole o endereço do webhook do Make primeiro.')
      const drive = await findDrive(cfg)
      if (!drive) throw new Error('Não achei o Google Drive no computador. Instale o "Google Drive para computador" e entre na sua conta (ou informe a pasta do Drive nas configurações).')
      pasta = path.join(drive, ...PASTA_DRIVE); await fs.mkdir(pasta, { recursive: true })
      arquivo = `${new Date().toISOString().slice(0, 10)}-${slug(projeto || path.basename(video, '.mp4'))}-${Date.now().toString(36)}.mp4`
      await fs.copyFile(video, path.join(pasta, arquivo))
    }
    // capas A e B vão para a mesma pasta do Drive (o Make acha pelo nome)
    const capaArq = {}
    for (const l of ['a', 'b']) {
      const src = capas?.[l]; if (!src || !pasta) continue
      if (!(await fs.stat(src).catch(() => null))) continue
      capaArq[l] = arquivo.replace(/\.mp4$/i, `-capa-${l}${path.extname(src).toLowerCase() || '.jpg'}`)
      await fs.copyFile(src, path.join(pasta, capaArq[l]))
    }
    const tempoMs = Number.isFinite(+capas?.tempoMs) ? Math.max(0, Math.round(+capas.tempoMs)) : 1000
    const payload = {
      tipo: 'postagem', app: 'ARISE CODE', id: `pub_${Date.now().toString(36)}`, criadoEm: new Date().toISOString(), projeto,
      video: { arquivo, pastaDrive: PASTA_DRIVE.join('/'), tamanhoMB: Math.round(st.size / 1e5) / 10 },
      capas: { a: capaArq.a || '', b: capaArq.b || '', tempoMs },
      publicarEm: quando ? quando.toISOString() : '',
      redes: {
        // YouTube agendado precisa sair como "private" com publishAt (regra do próprio YouTube)
        youtube: { ativo: auto.includes('youtube'), titulo: textos.youtube?.titulo || '', descricao: textos.youtube?.descricao || '', tags: textos.youtube?.tags || [], ...op.youtube, privacidade: quando ? 'private' : op.youtube.privacidade, publicarEm: quando ? quando.toISOString() : '', capa: capaArq.a || '', capaB: capaArq.b || '' },
        instagram: { ativo: auto.includes('instagram'), legenda: textos.instagram?.legenda || '', mostrarNoFeed: op.instagram.mostrarNoFeed, colaboradores: op.instagram.colaboradores.split(/[\s,;]+/).map(x => x.replace(/^@/, '')).filter(Boolean).slice(0, 3), capa: capaArq.a || '', capaTempoMs: tempoMs },
        facebook: { ativo: auto.includes('facebook'), titulo: op.facebook.tituloIgualYoutube ? (textos.youtube?.titulo || '').replace(/\s*#shorts\s*$/i, '') : '', texto: textos.facebook?.texto || '', capa: capaArq.a || '', publicarEm: quando ? Math.floor(quando.getTime() / 1000) : 0 },
        tiktok: { ativo: auto.includes('tiktok'), legenda: textos.tiktok?.legenda || '', ...op.tiktok, capaTempoMs: tempoMs }
      }
    }
    let resposta = null
    if (auto.length) resposta = await post(payload, 300000)
    // resultado por rede: o Make pode devolver { youtube: "https://...", instagram: "erro: ..." } no "Webhook response"
    const resultado = {}
    for (const r of auto) { const v = resposta?.json?.[r]; resultado[r] = v === undefined ? 'enviado ao Make' : String(v).slice(0, 300) }
    if (ativas.includes('kwai')) resultado.kwai = 'pronto para postar à mão'
    const item = { id: payload.id, data: payload.criadoEm, projeto, video, arquivo, resultado }
    const hist = JSON.parse(await fs.readFile(historyFile(), 'utf8').catch(() => '[]'))
    await fs.writeFile(historyFile(), JSON.stringify([item, ...hist].slice(0, 200), null, 2)).catch(() => {})
    return item
  }
  async function history() { return JSON.parse(await fs.readFile(historyFile(), 'utf8').catch(() => '[]')).slice(0, 30) }

  return { readConfig, saveConfig, status, listVideos, makeTexts, setWebhook, clearWebhook, test, publish, history, findDrive, frames, saveCover }
}

module.exports = { createSocialPublisher, REDES, PASTA_DRIVE }
