'use strict'
// Modo SÉRIE (v4.0): a "bíblia da série" — memória estruturada que a Miku consulta e atualiza para que nada se perca:
// elenco fixo (visual + voz + personalidade + estado), lugares fixos, regras do mundo, correções do usuário,
// linha do tempo, pontas soltas (com episódio planejado para pagar), planos futuros e temporadas/episódios.
// Fica em <projeto>/serie/serie.json (fonte) + serie/SERIE.md (versão legível, regenerada a cada mudança)
// + serie/historico/<data>.json (cópia de cada versão anterior, para nunca perder nada).
const fs = require('node:fs/promises')
const path = require('node:path')

const EP_RE = /^s(\d{1,2})e(\d{1,3})$/
const NAME_RE = /^[a-z][a-z0-9_]{0,23}$/
const STATUSES = ['planejado', 'roteiro', 'stills', 'voz', 'renderizado', 'publicado']
const CHAR_STATUS = ['ativo', 'ausente', 'morto', 'aposentado']
const nowIso = () => new Date().toISOString()
const clip = (v, n = 2000) => String(v ?? '').slice(0, n)

const slug = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30)
// grupos dos canônicos (o usuário pode renomear, criar e apagar)
const DEFAULT_GROUPS = [
  { id: 'protagonistas', name: 'Protagonistas' }, { id: 'coadjuvantes', name: 'Coadjuvantes' }, { id: 'antagonistas', name: 'Antagonistas' },
  { id: 'figurantes', name: 'Figurantes' }, { id: 'animais', name: 'Animais' }
]
function withGroups(series) {
  if (!series) return series
  if (!Array.isArray(series.groups)) series.groups = DEFAULT_GROUPS.map(g => ({ ...g }))
  const ids = new Set(series.groups.map(g => g.id))
  for (const c of Object.values(series.cast || {})) if (c.group && !ids.has(c.group)) delete c.group
  return series
}

function emptySeries(fields = {}) {
  return {
    schemaVersion: 1, title: clip(fields.title, 120) || 'Série sem título', logline: clip(fields.logline, 600), genre: clip(fields.genre, 120), tone: clip(fields.tone, 300),
    format: 'shorts', language: clip(fields.language, 40) || 'en', voiceMode: fields.voiceMode || 'narration', narrator: fields.narrator || { voice: 'am_michael' },
    groups: DEFAULT_GROUPS.map(g => ({ ...g })), cast: {}, places: {}, rules: [], corrections: [], timeline: [], threads: [], future: [], state: { world: '' },
    seasons: [{ n: 1, title: 'Temporada 1', arc: '', episodes: [] }], createdAt: nowIso(), updatedAt: nowIso()
  }
}

function createSeries({ projectRoot, skillsDirectory, onActivity = () => {} }) {
  const schemaPath = () => path.join(skillsDirectory, 'animated-shorts', 'kit', 'scripts', 'scene-schema.cjs')
  const dir = async (projectId) => path.join(await projectRoot(projectId), 'serie')
  const file = async (projectId) => path.join(await dir(projectId), 'serie.json')

  async function load(projectId) {
    try { return withGroups(JSON.parse(await fs.readFile(await file(projectId), 'utf8'))) } catch { return null }
  }
  async function save(projectId, series, reason = 'atualização') {
    const d = await dir(projectId)
    await fs.mkdir(path.join(d, 'historico'), { recursive: true })
    const target = path.join(d, 'serie.json')
    const previous = await fs.readFile(target, 'utf8').catch(() => null)
    if (previous) await fs.writeFile(path.join(d, 'historico', `${nowIso().replace(/[:.]/g, '-')}.json`), previous, 'utf8')
    series.updatedAt = nowIso()
    const tmp = `${target}.${process.pid}.tmp`
    await fs.writeFile(tmp, JSON.stringify(series, null, 2), 'utf8')
    await fs.rename(tmp, target)
    await fs.writeFile(path.join(d, 'SERIE.md'), toMarkdown(series), 'utf8')
    onActivity({ stage: 'verifying', detail: `Bíblia da série salva (${reason}).` })
    return series
  }
  async function require_(projectId) {
    const s = await load(projectId)
    if (!s) throw new Error('Este projeto ainda não tem série. Use create_series primeiro.')
    return s
  }

  // valida visual/voz do elenco e lugares com o MESMO validador do motor de vídeo
  function validateCanon(series) {
    let validateScenes
    try { ({ validateScenes } = require(schemaPath())) } catch { return [] }
    const probe = { schemaVersion: 1, cast: Object.fromEntries(Object.entries(series.cast).map(([n, c]) => [n, c.look || { hat: 'none', coat: '#5a5a6a' }])),
      places: Object.fromEntries(Object.entries(series.places).map(([id, p]) => [id, p.spec])),
      scenes: [{ shot: 1, set: 'plain', camera: { shot: 'wide', move: 'static' }, focus: 'set' }] }
    return validateScenes(probe, { shotIds: new Set([1]) }).errors
  }

  function validateHumanCanon(spec, name) {
    try {
      const { validateHumanSpec } = require(schemaPath())
      const catalog = JSON.parse(require('fs').readFileSync(path.join(skillsDirectory, 'animated-shorts', 'kit', 'src', 'scene', 'catalog.json'), 'utf8'))
      return validateHumanSpec ? validateHumanSpec(spec, catalog, `canon.${name}`) : []
    } catch (error) { return [`não foi possível validar a ficha: ${error.message}`] }
  }

  // Biblioteca de modelos prontos (pessoas e animais) que vem no kit, com a folha já renderizada
  const presetsDir = () => path.join(skillsDirectory, 'animated-shorts', 'kit', 'public', 'canon-presets')
  function presetList() {
    try { return JSON.parse(require('fs').readFileSync(path.join(skillsDirectory, 'animated-shorts', 'kit', 'src', 'scene', 'canon-presets.json'), 'utf8')) } catch { return [] }
  }
  async function presets({ withImages = false } = {}) {
    const list = presetList()
    const out = []
    for (const p of list) {
      const item = { id: p.id, displayName: p.displayName, role: p.role, group: p.group, kind: p.canon?.kind === 'animal' ? 'animal' : 'human', type: p.canon?.type || null }
      if (withImages) { const buf = await fs.readFile(path.join(presetsDir(), `${p.id}.jpg`)).catch(() => null); item.image = buf ? `data:image/jpeg;base64,${buf.toString('base64')}` : null }
      out.push(item)
    }
    return out
  }
  function applyPreset(series, preset, { name, displayName, group } = {}) {
    const p = presetList().find(x => x.id === preset)
    if (!p) throw new Error(`Modelo "${preset}" não existe na biblioteca. Modelos: ${presetList().map(x => x.id).join(', ')}.`)
    let id = String(name || p.id).toLowerCase()
    if (!NAME_RE.test(id)) throw new Error(`Nome de personagem inválido "${id}".`)
    if (series.cast[id] && !name) { let k = 2; while (series.cast[`${id}${k}`]) k++; id = `${id}${k}` }
    if (series.cast[id]) throw new Error(`Já existe um personagem "${id}" na série.`)
    const gWanted = group || p.group
    let g = series.groups.find(x => x.id === gWanted || x.name.toLowerCase() === String(gWanted).toLowerCase())
    if (!g && gWanted) { g = { id: slug(gWanted) || 'grupo', name: String(gWanted) }; series.groups.push(g) }
    const coat = p.canon?.top?.color || p.canon?.color || '#5a5a6a'
    series.cast[id] = { firstEpisode: '', status: 'ativo', history: [], displayName: displayName || p.displayName, role: p.role, group: g?.id,
      canon: p.canon, canonVersion: 1, canonApproved: false, canonSheet: null, fromPreset: p.id,
      ...(p.canon?.kind === 'animal' ? {} : p.canon?.kind === 'toon' ? { look: { ...Object.fromEntries(Object.entries(p.canon).filter(([k]) => k !== 'kind')), ...(p.voice ? { voice: p.voice } : {}) } } : { look: { hat: 'none', coat, ...(p.voice ? { voice: p.voice } : {}) } }) }
    return { id, preset: p }
  }
  async function addPreset(projectId, preset, opts = {}) {
    const series = await require_(projectId)
    const { id, preset: p } = applyPreset(series, preset, opts)
    // a folha do modelo vira a folha v1 do personagem (pronta para aprovar)
    const relative = `serie/canon/${id}-v1.jpg`
    const target = path.join(await projectRoot(projectId), ...relative.split('/'))
    await fs.mkdir(path.dirname(target), { recursive: true })
    const ok = await fs.copyFile(path.join(presetsDir(), `${p.id}.jpg`), target).then(() => true).catch(() => false)
    if (ok) series.cast[id].canonSheet = relative
    await save(projectId, series, `personagem ${id} (modelo ${p.id})`)
    return { saved: true, name: id, displayName: series.cast[id].displayName, group: series.cast[id].group, sheet: ok ? relative : null, show: ok ? `![Ficha de ${series.cast[id].displayName}](${relative})` : null }
  }

  // Ficha canônica: pedido de folha (o app renderiza) e aprovação do usuário
  async function canonSheetRequest(projectId, name) {
    const series = await require_(projectId)
    const c = series.cast[name]
    if (!c) throw new Error(`Personagem "${name}" não existe na série. Crie com series_update upsert_character.`)
    if (!c.canon) throw new Error(`"${name}" ainda não tem ficha canônica. Defina com series_update upsert_character { name, canon: {...} }.`)
    const relative = `serie/canon/${name}-v${c.canonVersion || 1}.png`
    return { name, displayName: c.displayName || name, spec: c.canon, version: c.canonVersion || 1, relative, absolute: path.join(await projectRoot(projectId), ...relative.split('/')) }
  }
  async function setCanonSheet(projectId, name, relative) {
    const series = await require_(projectId)
    if (!series.cast[name]) return
    series.cast[name].canonSheet = relative
    await save(projectId, series, `folha canônica de ${name}`)
  }
  async function approveCanon(projectId, { name, approved = true, notes = '' }) {
    const series = await require_(projectId)
    const c = series.cast[name]
    if (!c?.canon) throw new Error(`"${name}" não tem ficha canônica.`)
    if (approved && !c.canonSheet) throw new Error(`Gere a folha de "${name}" (series_canon_sheet) e mostre ao usuário antes de aprovar.`)
    c.canonApproved = Boolean(approved)
    if (approved) c.canonApprovedAt = nowIso(); else delete c.canonApprovedAt
    if (notes) c.canonNotes = [...(c.canonNotes || []), { at: nowIso(), text: clip(notes, 600) }].slice(-20)
    await save(projectId, series, approved ? `ficha de ${name} aprovada` : `ficha de ${name} reprovada`)
    return { saved: true, name, approved: c.canonApproved, note: approved ? `${c.displayName || name} está travado(a): todos os episódios usam esta ficha.` : 'Ajuste a ficha com series_update (canon) conforme o pedido e gere a folha de novo.' }
  }
  function canonStatus(series) {
    return Object.entries(series.cast).map(([n, c]) => ({ name: n, displayName: c.displayName || n, hasCanon: Boolean(c.canon), approved: Boolean(c.canonApproved), sheet: c.canonSheet || null, version: c.canonVersion || 0 }))
  }

  function findEpisode(series, code) {
    const m = EP_RE.exec(code || ''); if (!m) return null
    const season = series.seasons.find(s => s.n === Number(m[1]))
    return season ? season.episodes.find(e => e.n === Number(m[2])) || null : null
  }
  function ensureEpisode(series, code) {
    const m = EP_RE.exec(code || ''); if (!m) throw new Error(`Código de episódio inválido "${code}". Use s<temporada>e<número>, ex.: s1e01.`)
    const sn = Number(m[1]), en = Number(m[2])
    let season = series.seasons.find(s => s.n === sn)
    if (!season) { season = { n: sn, title: `Temporada ${sn}`, arc: '', episodes: [] }; series.seasons.push(season); series.seasons.sort((a, b) => a.n - b.n) }
    let ep = season.episodes.find(e => e.n === en)
    if (!ep) { ep = { code: `s${sn}e${String(en).padStart(2, '0')}`, n: en, title: '', logline: '', status: 'planejado', summary: '', events: [], cast: [], places: [], createdAt: nowIso() }; season.episodes.push(ep); season.episodes.sort((a, b) => a.n - b.n) }
    return ep
  }
  const order = (code) => { const m = EP_RE.exec(code || ''); return m ? Number(m[1]) * 1000 + Number(m[2]) : 0 }
  const allEpisodes = (series) => series.seasons.flatMap(s => s.episodes).sort((a, b) => order(a.code) - order(b.code))

  async function create(projectId, fields) {
    if (await load(projectId)) throw new Error('Este projeto já tem uma série. Use update_series para alterar.')
    return save(projectId, emptySeries(fields), 'série criada')
  }

  // operações aceitas em update_series (cada uma valida o que recebe)
  async function update(projectId, operations = []) {
    const series = await require_(projectId)
    if (!Array.isArray(operations) || !operations.length) throw new Error('Envie uma lista "operations" com pelo menos uma operação.')
    const applied = []
    const pendingSheets = []
    for (const op of operations.slice(0, 60)) {
      const kind = op?.op
      if (kind === 'set_info') {
        for (const f of ['title', 'logline', 'genre', 'tone', 'language']) if (op[f] !== undefined) series[f] = clip(op[f], f === 'logline' ? 600 : 300)
        if (op.voiceMode !== undefined) { if (!['narration', 'dialogue', 'mixed'].includes(op.voiceMode)) throw new Error('voiceMode precisa ser narration, dialogue ou mixed.'); series.voiceMode = op.voiceMode }
        if (op.narratorVoice !== undefined) series.narrator = { ...(series.narrator || {}), voice: clip(op.narratorVoice, 30) }
        if (op.worldState !== undefined) series.state.world = clip(op.worldState, 3000)
        applied.push('info')
      } else if (kind === 'upsert_character') {
        const name = String(op.name || '')
        if (!NAME_RE.test(name)) throw new Error(`Nome de personagem inválido "${name}": minúsculo, sem espaços (ex.: "miles").`)
        const prev = series.cast[name] || { firstEpisode: op.firstEpisode || '', status: 'ativo', history: [] }
        const next = { ...prev }
        for (const f of ['displayName', 'role', 'personality', 'speech', 'backstory', 'goal', 'secret']) if (op[f] !== undefined) next[f] = clip(op[f], 1500)
        if (op.relations !== undefined) next.relations = op.relations && typeof op.relations === 'object' ? Object.fromEntries(Object.entries(op.relations).slice(0, 20).map(([k, v]) => [k, clip(v, 300)])) : {}
        if (op.look !== undefined) next.look = op.look
        if (op.group !== undefined) {
          if (op.group === '' || op.group === null) delete next.group
          else { const g = series.groups.find(x => x.id === op.group || x.name.toLowerCase() === String(op.group).toLowerCase()); if (!g) throw new Error(`Grupo "${op.group}" não existe. Grupos: ${series.groups.map(x => x.id).join(', ')} (crie com upsert_group).`); next.group = g.id }
        }
        if (op.canon !== undefined) {
          // ficha canônica (estilo humano): validada; qualquer mudança exige nova aprovação do usuário
          const errs = validateHumanCanon(op.canon, name)
          if (errs.length) throw new Error(`Ficha canônica de ${name} inválida (nada foi salvo): ${errs.slice(0, 8).join(' | ')}`)
          if (JSON.stringify(prev.canon || null) !== JSON.stringify(op.canon)) { next.canon = op.canon; next.canonApproved = false; next.canonSheet = null; next.canonVersion = (prev.canonVersion || 0) + 1; delete next.canonApprovedAt }
        }
        if (op.status !== undefined) { if (!CHAR_STATUS.includes(op.status)) throw new Error(`status precisa ser: ${CHAR_STATUS.join(', ')}.`); next.status = op.status }
        if (op.currentState !== undefined) { if (prev.currentState && prev.currentState !== op.currentState) next.history = [...(prev.history || []), { at: op.episode || '', was: prev.currentState }].slice(-30); next.currentState = clip(op.currentState, 800) }
        series.cast[name] = next
        applied.push(`personagem ${name}`)
      } else if (kind === 'use_preset') {
        const { id } = applyPreset(series, String(op.preset || ''), { name: op.name, displayName: op.displayName, group: op.group })
        pendingSheets.push(id)
        applied.push(`personagem ${id} (modelo ${op.preset})`)
      } else if (kind === 'upsert_group') {
        const id = String(op.id || '').trim() || slug(op.name)
        if (!NAME_RE.test(id)) throw new Error(`Id de grupo inválido "${id}": minúsculo, sem espaços.`)
        const g = series.groups.find(x => x.id === id)
        if (g) { if (op.name !== undefined) g.name = clip(op.name, 60) || g.name; if (op.description !== undefined) g.description = clip(op.description, 300) }
        else series.groups.push({ id, name: clip(op.name, 60) || id, ...(op.description ? { description: clip(op.description, 300) } : {}) })
        applied.push(`grupo ${id}`)
      } else if (kind === 'remove_group') {
        const id = String(op.id || '')
        if (!series.groups.some(x => x.id === id)) throw new Error(`Grupo "${id}" não existe.`)
        series.groups = series.groups.filter(x => x.id !== id)
        for (const c of Object.values(series.cast)) if (c.group === id) delete c.group
        applied.push(`grupo ${id} removido`)
      } else if (kind === 'move_group') {
        const i = series.groups.findIndex(x => x.id === op.id); if (i < 0) throw new Error(`Grupo "${op.id}" não existe.`)
        const j = Math.max(0, Math.min(series.groups.length - 1, i + (op.delta > 0 ? 1 : -1)))
        const [g] = series.groups.splice(i, 1); series.groups.splice(j, 0, g)
        applied.push(`grupo ${op.id} movido`)
      } else if (kind === 'upsert_place') {
        const id = String(op.id || '')
        if (!NAME_RE.test(id)) throw new Error(`Id de lugar inválido "${id}".`)
        const prev = series.places[id] || { firstEpisode: op.firstEpisode || '' }
        series.places[id] = { ...prev, ...(op.description !== undefined ? { description: clip(op.description, 1500) } : {}), ...(op.spec !== undefined ? { spec: op.spec } : {}) }
        applied.push(`lugar ${id}`)
      } else if (kind === 'add_rule') {
        const text = clip(op.text, 600); if (!text) throw new Error('add_rule precisa de text.')
        if (!series.rules.some(r => r.text === text)) series.rules.push({ text, since: op.episode || '', at: nowIso() })
        applied.push('regra')
      } else if (kind === 'add_thread') {
        const id = String(op.id || `t${series.threads.length + 1}`)
        if (series.threads.some(t => t.id === id)) throw new Error(`Ponta solta "${id}" já existe.`)
        series.threads.push({ id, text: clip(op.text, 600), openedIn: op.episode || '', payoffIn: op.payoffIn || '', status: 'aberta' })
        applied.push(`ponta ${id}`)
      } else if (kind === 'close_thread') {
        const t = series.threads.find(x => x.id === op.id); if (!t) throw new Error(`Ponta solta "${op.id}" não existe.`)
        t.status = 'paga'; t.closedIn = op.episode || ''; if (op.how) t.how = clip(op.how, 600)
        applied.push(`ponta ${op.id} paga`)
      } else if (kind === 'add_future') {
        series.future.push({ text: clip(op.text, 800), targetEpisode: op.targetEpisode || '', at: nowIso() })
        applied.push('plano futuro')
      } else if (kind === 'remove_future') {
        series.future = series.future.filter((f, i) => i !== op.index); applied.push('plano removido')
      } else if (kind === 'upsert_season') {
        const n = Number(op.n); if (!Number.isSafeInteger(n) || n < 1) throw new Error('upsert_season precisa de n (número da temporada).')
        let s = series.seasons.find(x => x.n === n); if (!s) { s = { n, title: `Temporada ${n}`, arc: '', episodes: [] }; series.seasons.push(s); series.seasons.sort((a, b) => a.n - b.n) }
        if (op.title !== undefined) s.title = clip(op.title, 120); if (op.arc !== undefined) s.arc = clip(op.arc, 2000)
        applied.push(`temporada ${n}`)
      } else if (kind === 'upsert_episode') {
        const ep = ensureEpisode(series, op.code)
        for (const f of ['title', 'logline', 'notes']) if (op[f] !== undefined) ep[f] = clip(op[f], 800)
        if (op.status !== undefined) { if (!STATUSES.includes(op.status)) throw new Error(`status precisa ser: ${STATUSES.join(', ')}.`); ep.status = op.status }
        applied.push(`episódio ${ep.code}`)
      } else throw new Error(`Operação desconhecida "${kind}". Use: set_info, upsert_character, use_preset, upsert_group, remove_group, move_group, upsert_place, add_rule, add_thread, close_thread, add_future, remove_future, upsert_season, upsert_episode.`)
    }
    const errors = validateCanon(series)
    if (errors.length) throw new Error(`Visual de personagem ou lugar inválido (nada foi salvo): ${errors.slice(0, 6).join(' | ')}`)
    for (const id of pendingSheets) {
      const p = series.cast[id]; const relative = `serie/canon/${id}-v1.jpg`
      const target = path.join(await projectRoot(projectId), ...relative.split('/'))
      await fs.mkdir(path.dirname(target), { recursive: true })
      if (await fs.copyFile(path.join(presetsDir(), `${p.fromPreset}.jpg`), target).then(() => true).catch(() => false)) p.canonSheet = relative
    }
    await save(projectId, series, applied.join(', '))
    const sheets = pendingSheets.filter(id => series.cast[id].canonSheet).map(id => `![Ficha de ${series.cast[id].displayName}](${series.cast[id].canonSheet})`)
    return { saved: true, applied, ...(sheets.length ? { show: sheets, next: 'Mostre as folhas ao usuário e peça aprovação (series_approve_character).' } : {}) }
  }

  async function logCorrection(projectId, { text, episode = '', makeRule = true }) {
    const series = await require_(projectId)
    const t = clip(text, 800); if (!t) throw new Error('Informe o texto da correção.')
    series.corrections.push({ text: t, episode, at: nowIso() })
    if (makeRule && !series.rules.some(r => r.text === t)) series.rules.push({ text: t, since: episode, at: nowIso(), fromCorrection: true })
    await save(projectId, series, 'correção do usuário')
    return { saved: true, note: 'Correção registrada como regra permanente da série.' }
  }

  // Pacote de contexto para escrever um episódio (tudo o que a Miku precisa lembrar)
  async function episodePack(projectId, code) {
    const series = await require_(projectId)
    const target = order(code)
    const eps = allEpisodes(series)
    const before = eps.filter(e => order(e.code) < target)
    const last = before[before.length - 1]
    return {
      series: { title: series.title, logline: series.logline, genre: series.genre, tone: series.tone, language: series.language, voiceMode: series.voiceMode, narrator: series.narrator },
      season: series.seasons.find(s => s.n === Number(EP_RE.exec(code)?.[1])) ? { title: series.seasons.find(s => s.n === Number(EP_RE.exec(code)[1])).title, arc: series.seasons.find(s => s.n === Number(EP_RE.exec(code)[1])).arc } : null,
      episode: findEpisode(series, code),
      rules: series.rules.map(r => r.text),
      corrections: series.corrections.slice(-30).map(c => c.text),
      cast: series.cast, places: Object.fromEntries(Object.entries(series.places).map(([id, p]) => [id, { description: p.description, firstEpisode: p.firstEpisode, hasSpec: Boolean(p.spec) }])),
      worldState: series.state.world,
      previously: before.map(e => ({ code: e.code, title: e.title, summary: e.summary || e.logline })),
      lastEpisode: last ? { code: last.code, title: last.title, summary: last.summary, events: last.events, endState: last.endState } : null,
      openThreads: series.threads.filter(t => t.status === 'aberta').map(t => ({ ...t, dueNow: Boolean(t.payoffIn) && order(t.payoffIn) <= target })),
      futureForThis: series.future.filter(f => !f.targetEpisode || order(f.targetEpisode) >= target),
      unavailable: Object.entries(series.cast).filter(([, c]) => c.status && c.status !== 'ativo').map(([n, c]) => `${n}: ${c.status}`),
      canon: canonStatus(series),
      canonPending: canonStatus(series).filter(c => !c.approved).map(c => `${c.name}: ${c.hasCanon ? (c.sheet ? 'folha aguardando aprovação do usuário' : 'falta gerar a folha') : 'sem ficha canônica'}`),
      instructions: 'Escreva o episódio respeitando TODAS as regras e correções, o estado atual de cada personagem e do mundo e o que já aconteceu. Pague as pontas com dueNow=true. Personagens indisponíveis não aparecem (exceto lembrança/flashback explícito). Reuse lugares do cânone. Se o pedido do usuário contradizer o cânone, ajuste o roteiro para encaixar e informe o ajuste.'
    }
  }

  // Aplica o cânone ao scenes.json do episódio: visual/voz do elenco e lugares fixos (correção automática)
  async function syncEpisode(projectId, code) {
    const series = await require_(projectId)
    const root = await projectRoot(projectId)
    const scenesPath = path.join(root, 'video-production', 'animated-shorts', 'episodes', code, 'scenes.json')
    const raw = await fs.readFile(scenesPath, 'utf8').catch(() => null)
    if (!raw) throw new Error(`O episódio ${code} ainda não tem scenes.json (crie o episódio com create_video_episode e grave as cenas antes).`)
    const scenes = JSON.parse(raw)
    const fixes = [], warnings = []
    scenes.cast = scenes.cast || {}
    // v5: se TODOS os personagens/animais do episódio têm ficha canônica APROVADA, o episódio usa o estilo novo
    // ("human": os mesmos corpos/rostos/roupas das fichas). Animal do elenco que veio em "actors" vai para "animals".
    const isAnimal = n => series.cast[n]?.canon?.kind === 'animal'
    const usedNames = () => [...new Set((scenes.scenes || []).flatMap(sc => [...(sc.actors || []).map(a => a.who), ...(sc.animals || []).map(an => an.who).filter(Boolean)]))]
    const approved = n => !!(series.cast[n]?.canon && series.cast[n]?.canonApproved)
    const humanReady = usedNames().length > 0 && usedNames().every(approved)
    if (humanReady) {
      for (const sc of scenes.scenes || []) {
        const moved = (sc.actors || []).filter(a => isAnimal(a.who))
        if (!moved.length) continue
        sc.actors = (sc.actors || []).filter(a => !isAnimal(a.who))
        const firstHuman = sc.actors[0]?.who
        sc.animals = [...(sc.animals || []), ...moved.map(a => ({ who: a.who, action: a.action === 'walk_left' || a.action === 'walk_right' ? 'walk' : 'idle', ...(firstHuman ? { place: 'with', with: firstHuman } : { place: 'center' }) }))].slice(0, 3)
        if (!sc.actors.length) { delete sc.actors; if (!sc.focus) sc.focus = 'animals' }
        fixes.push(`${moved.map(a => a.who).join(', ')} movido(s) de actors para animals na cena ${sc.shot}`)
      }
      const names = usedNames()
      const isToon = n => { const c = series.cast[n]?.canon; return !!c && (c.kind === 'toon' || (c.coat !== undefined && c.kind !== 'animal')) }
      const toonMode = names.filter(n => !isAnimal(n)).every(isToon)
      const cast = {}
      if (toonMode) {
        // v6: fichas no estilo das referências → elenco 3d normal (mesmo formato), animais com tipo/cor da ficha
        for (const sc of scenes.scenes || []) for (const an of sc.animals || []) {
          const c = an.who && series.cast[an.who]?.canon
          if (c?.kind === 'animal') { const ty = c.type === 'grincat' ? 'cat' : c.type; if (an.type !== ty) { an.type = ty; fixes.push(`animal ${an.who} com tipo da ficha (${ty})`) } if (c.color && !an.color) an.color = c.color; if (c.scale && !an.scale) an.scale = c.scale }
        }
        for (const n of names.filter(x => !isAnimal(x))) {
          const c = series.cast[n]
          const { kind, ...look } = c.canon // eslint-disable-line no-unused-vars
          const voice = look.voice ?? scenes.cast[n]?.voice ?? c.look?.voice ?? c.voice
          cast[n] = { ...look, ...(voice ? { voice } : {}) }
        }
        if (JSON.stringify(cast) !== JSON.stringify(scenes.cast)) { scenes.cast = cast; fixes.push('elenco montado a partir das fichas canônicas aprovadas') }
        if (scenes.characterStyle !== '3d') { scenes.characterStyle = '3d'; fixes.push('characterStyle "3d" (fichas no estilo padrão)') }
      } else {
        // tipo do animal vem da ficha: "who" basta
        for (const sc of scenes.scenes || []) for (const an of sc.animals || []) if (an.who && an.type !== undefined) { delete an.type; fixes.push(`animal ${an.who} usa o tipo da ficha`) }
        for (const n of names) {
          const c = series.cast[n]
          const voice = scenes.cast[n]?.voice ?? c.look?.voice ?? c.voice
          cast[n] = { canon: c.canon, ...(voice && !isAnimal(n) ? { voice } : {}) }
        }
        if (JSON.stringify(cast) !== JSON.stringify(scenes.cast)) { scenes.cast = cast; fixes.push('elenco montado a partir das fichas canônicas aprovadas') }
        if (scenes.characterStyle !== 'human') { scenes.characterStyle = 'human'; fixes.push('characterStyle "human" (personagens das fichas canônicas)') }
      }
    } else {
      if (scenes.characterStyle === 'human') { scenes.characterStyle = '3d'; fixes.push('characterStyle voltou para "3d": há personagem sem ficha aprovada') }
      for (const [name, spec] of Object.entries(scenes.cast)) if (spec && spec.canon) { if (series.cast[name]?.look) scenes.cast[name] = { ...series.cast[name].look }; else delete scenes.cast[name]; fixes.push(`elenco de ${name} no formato antigo`) }
      for (const [name, spec] of Object.entries(scenes.cast)) {
        const canon = series.cast[name]
        if (canon?.look) { const merged = { ...canon.look }; if (JSON.stringify(merged) !== JSON.stringify(spec)) { scenes.cast[name] = merged; fixes.push(`visual/voz de ${name} restaurado do cânone`) } }
      }
      for (const sc of scenes.scenes || []) for (const a of sc.actors || []) if (!scenes.cast[a.who] && series.cast[a.who]?.look) { scenes.cast[a.who] = { ...series.cast[a.who].look }; fixes.push(`${a.who} adicionado ao cast com o visual do cânone`) }
      for (const sc of scenes.scenes || []) for (const an of sc.animals || []) {
        const c = an.who && series.cast[an.who]?.canon
        if (c?.kind === 'animal' && an.type === undefined) { an.type = c.type === 'grincat' ? 'cat' : c.type; if (c.color && !an.color) an.color = c.color; if (c.scale && !an.scale) an.scale = c.scale; fixes.push(`animal ${an.who} com tipo da ficha (${an.type})`) }
      }
      const missing = usedNames().filter(n => series.cast[n] && !approved(n))
      if (missing.length) warnings.push(`episódio ainda no estilo antigo: falta aprovar a ficha de ${missing.join(', ')} (com todas aprovadas, o episódio usa os personagens das fichas)`)
    }
    for (const name of Object.keys(scenes.cast)) { const c = series.cast[name]; if (c?.status && c.status !== 'ativo') warnings.push(`${name} está "${c.status}" na série${c.currentState ? ` (${c.currentState})` : ''}: só pode aparecer como lembrança/flashback; ajuste o roteiro`) }
    scenes.places = scenes.places || {}
    for (const sc of scenes.scenes || []) {
      const canon = series.places[sc.set]
      if (canon?.spec && JSON.stringify(scenes.places[sc.set]) !== JSON.stringify(canon.spec)) { scenes.places[sc.set] = canon.spec; fixes.push(`lugar ${sc.set} restaurado do cânone`) }
    }
    if (!Object.keys(scenes.places).length) delete scenes.places
    if (series.voiceMode && !scenes.voiceMode) { scenes.voiceMode = series.voiceMode; fixes.push(`voiceMode ${series.voiceMode} da série`) }
    if (series.narrator && !scenes.narrator) scenes.narrator = series.narrator
    const uniqueFixes = [...new Set(fixes)]
    if (uniqueFixes.length) await fs.writeFile(scenesPath, JSON.stringify(scenes, null, 2), 'utf8')
    const ep = ensureEpisode(series, code)
    ep.cast = [...new Set((scenes.scenes || []).flatMap(sc => [...(sc.actors || []).map(a => a.who), ...(sc.animals || []).map(an => an.who).filter(Boolean)]))]
    ep.places = [...new Set((scenes.scenes || []).map(sc => sc.set))]
    if (ep.status === 'planejado') ep.status = 'roteiro'
    for (const n of ep.cast) { const c = series.cast[n]; if (c && !c.canonApproved) warnings.push(`${n} ainda não tem ficha canônica APROVADA pelo usuário: crie/mostre a folha (series_canon_sheet) e peça aprovação antes de produzir`) }
    await save(projectId, series, `cânone aplicado em ${code}`)
    return { synced: true, fixes: uniqueFixes, warnings, note: uniqueFixes.length ? 'scenes.json corrigido para bater com a série.' : 'scenes.json já estava de acordo com a série.' }
  }

  // Registra o que aconteceu no episódio (depois de produzir) — a memória do passado
  async function recordEpisode(projectId, data = {}) {
    const series = await require_(projectId)
    const ep = ensureEpisode(series, data.code)
    if (data.title !== undefined) ep.title = clip(data.title, 200)
    ep.summary = clip(data.summary, 2500) || ep.summary
    if (Array.isArray(data.events)) { ep.events = data.events.slice(0, 40).map(e => clip(e, 400)); for (const e of ep.events) series.timeline.push({ episode: ep.code, event: e }) }
    if (data.endState !== undefined) ep.endState = clip(data.endState, 1500)
    if (data.characterStates && typeof data.characterStates === 'object') for (const [n, st] of Object.entries(data.characterStates)) {
      const c = series.cast[n]; if (!c) continue
      if (c.currentState && c.currentState !== st) c.history = [...(c.history || []), { at: ep.code, was: c.currentState }].slice(-30)
      c.currentState = clip(st, 800)
    }
    if (data.worldState !== undefined) series.state.world = clip(data.worldState, 3000)
    for (const t of Array.isArray(data.threadsOpened) ? data.threadsOpened : []) series.threads.push({ id: t.id || `t${series.threads.length + 1}`, text: clip(t.text, 600), openedIn: ep.code, payoffIn: t.payoffIn || '', status: 'aberta' })
    for (const id of Array.isArray(data.threadsClosed) ? data.threadsClosed : []) { const t = series.threads.find(x => x.id === id); if (t) { t.status = 'paga'; t.closedIn = ep.code } }
    if (data.status) { if (!STATUSES.includes(data.status)) throw new Error(`status precisa ser: ${STATUSES.join(', ')}.`); ep.status = data.status }
    if (data.videoPath) ep.videoPath = clip(data.videoPath, 400)
    ep.recordedAt = nowIso()
    // dedup timeline
    const seen = new Set(); series.timeline = series.timeline.filter(t => { const k = t.episode + '|' + t.event; if (seen.has(k)) return false; seen.add(k); return true })
    await save(projectId, series, `episódio ${ep.code} registrado`)
    return { recorded: true, code: ep.code }
  }

  async function overview(projectId) {
    const series = await load(projectId)
    if (!series) return null
    return { ...series, episodesFlat: allEpisodes(series) }
  }

  return { load, overview, create, update, logCorrection, episodePack, syncEpisode, recordEpisode, toMarkdown, canonSheetRequest, setCanonSheet, approveCanon, canonStatus, presets, addPreset }
}

function toMarkdown(s) {
  const L = []
  L.push(`# ${s.title}`, '', s.logline ? `> ${s.logline}` : '', '')
  if (s.genre || s.tone) L.push(`**Gênero:** ${s.genre || '-'} · **Tom:** ${s.tone || '-'} · **Formato:** shorts · **Voz:** ${s.voiceMode}`, '')
  L.push('## Elenco')
  const groupsMd = [...(s.groups || []), { id: '', name: 'Sem grupo' }]
  for (const g of groupsMd) {
    const members = Object.entries(s.cast).filter(([, c]) => (c.group || '') === g.id)
    if (!members.length) continue
    L.push(`### ${g.name}`)
    for (const [n, c] of members) L.push(`- **${c.displayName || n}** (\`${n}\`, ${c.status || 'ativo'}) — ${c.role || ''}. ${c.personality || ''}${c.speech ? ` Fala: ${c.speech}.` : ''}${c.currentState ? ` **Agora:** ${c.currentState}` : ''}${c.look?.voice ? ` Voz: ${c.look.voice}.` : ''}${c.canon ? ` Ficha canônica v${c.canonVersion || 1}: ${c.canonApproved ? 'APROVADA' : 'aguardando aprovação'}.` : ''}`)
  }
  L.push('', '## Lugares')
  for (const [id, p] of Object.entries(s.places)) L.push(`- **${id}** — ${p.description || ''}${p.spec ? ` (base ${p.spec.base}, ${(p.spec.pieces || []).length} peças)` : ''}`)
  L.push('', '## Regras do mundo e correções')
  for (const r of s.rules) L.push(`- ${r.text}${r.fromCorrection ? ' _(correção)_' : ''}`)
  L.push('', '## Estado atual do mundo', s.state.world || '-', '', '## Temporadas e episódios')
  for (const se of s.seasons) {
    L.push(`### ${se.title}`, se.arc ? `Arco: ${se.arc}` : '')
    for (const e of se.episodes) L.push(`- **${e.code}** ${e.title || ''} — _${e.status}_${e.summary ? `: ${e.summary}` : e.logline ? `: ${e.logline}` : ''}`)
  }
  L.push('', '## Pontas soltas')
  for (const t of s.threads) L.push(`- [${t.status === 'paga' ? 'x' : ' '}] **${t.id}** ${t.text} (aberta em ${t.openedIn || '-'}${t.payoffIn ? `, pagar em ${t.payoffIn}` : ''}${t.closedIn ? `, paga em ${t.closedIn}` : ''})`)
  L.push('', '## Planos futuros')
  for (const f of s.future) L.push(`- ${f.targetEpisode ? `**${f.targetEpisode}:** ` : ''}${f.text}`)
  L.push('', '## Linha do tempo')
  for (const t of s.timeline) L.push(`- ${t.episode}: ${t.event}`)
  return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n') + '\n'
}

module.exports = { createSeries, toMarkdown, EP_RE }
