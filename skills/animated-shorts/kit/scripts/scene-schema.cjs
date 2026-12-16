'use strict'
// Validador do scenes.json (ARISE CODE). Usado pelo kit (stills/render) e pelo aplicativo (write_video_file).
// Devolve TODOS os erros de uma vez, com o caminho exato, para o agente corrigir numa só passada.
const fs = require('node:fs')
const path = require('node:path')

const CATALOG_PATH = path.join(__dirname, '..', 'src', 'scene', 'catalog.json')
let cachedCatalog = null
function loadCatalog(catalogPath = CATALOG_PATH) {
  if (catalogPath === CATALOG_PATH && cachedCatalog) return cachedCatalog
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
  if (catalogPath === CATALOG_PATH) cachedCatalog = catalog
  return catalog
}

const HEX = /^#[0-9a-fA-F]{6}$/
const NAME = /^[a-z][a-z0-9_]{0,23}$/
const PLACES = ['center', 'behind', 'left', 'right', 'far', 'track']
const DEPTHS = ['front', 'back']
const FOCUS = ['actors', 'props', 'set', 'animals']
// v3.5: vozes Kokoro (inglês). a = americano, b = britânico; f = feminina, m = masculina.
const KOKORO_VOICES = ['af_heart', 'af_alloy', 'af_aoede', 'af_bella', 'af_jessica', 'af_kore', 'af_nicole', 'af_nova', 'af_river', 'af_sarah', 'af_sky', 'am_adam', 'am_echo', 'am_eric', 'am_fenrir', 'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa', 'bf_alice', 'bf_emma', 'bf_isabella', 'bf_lily', 'bm_daniel', 'bm_fable', 'bm_george', 'bm_lewis']
const VOICE_MODES = ['narration', 'dialogue', 'mixed']
const NARRATOR = 'narrator'

// v3.7: lugares montados pelo agente (base + peças). Retorna { id: { marks: [...] } } para validar "at" nas cenas.
const ADESIVO_RE = /^adesivo:[a-z0-9_-]{1,40}$/ // v72h: desenho novo criado com item_2d_create
const ITENS_2D = ['regador', 'regando', 'cesta', 'cesta_cheia', 'camera', 'celular', 'pa', 'muda', 'alface', 'cenoura', 'flor', 'livro', 'xicara', 'moeda', 'carta', 'guarda_chuva', 'mangueira', 'saco_dinheiro', 'chave', 'faca', 'martelo', 'placa', 'lampada', 'ventilador'] // v72f: = ITENS_2D em Bola.tsx
function validatePlaces(value, catalog, err, onlyKeys) {
  const out = {}
  if (value === undefined) return out
  const P = catalog.places
  if (!value || typeof value !== 'object' || Array.isArray(value)) { err('places', 'precisa ser um objeto { "<id>": { base, pieces } }.'); return out }
  for (const [id, spec] of Object.entries(value)) {
    const where = `places.${id}`
    if (!/^[a-z][a-z0-9_]{1,23}$/.test(id)) err(where, 'o id precisa ser minúsculo, sem espaços (ex.: "farmacia", "rua_1834").')
    if (catalog.sets[id]) err(where, `"${id}" é o nome de um cenário pronto; escolha outro id.`)
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { err(where, 'precisa ser um objeto.'); continue }
    onlyKeys(where, spec, ['base', 'ground', 'walls', 'pieces', 'marks', 'note', 'fundo'])
    if (spec.fundo !== undefined && (typeof spec.fundo !== 'string' || !/^fundos\/[A-Za-z0-9_-]{1,80}\.(png|jpg|webp)$/.test(spec.fundo))) err(`${where}.fundo`, 'fundo = "fundos/<arquivo>.png" (gerado por place_background).')
    if (!P.bases[spec.base]) err(`${where}.base`, `base "${spec.base}" não existe. Use: ${Object.keys(P.bases).join(', ')}.`)
    const room = spec.base === 'room'
    if (spec.ground !== undefined && !(HEX.test(spec.ground) || (room && /^checker(:#[0-9a-fA-F]{6}:#[0-9a-fA-F]{6})?$/.test(spec.ground)))) err(`${where}.ground`, `precisa ser uma cor "#rrggbb"${room ? ' ou "checker" (ou "checker:#cor1:#cor2")' : ''}.`)
    if (spec.walls !== undefined && (!['room', 'mine', 'cell', 'elevator_cell', 'tent_in'].includes(spec.base) || !HEX.test(spec.walls))) err(`${where}.walls`, 'só vale em bases internas (room, mine, cell, elevator_cell, tent_in), como cor "#rrggbb".')
    const marks = { ...(room ? P.marks.room : P.marks.default) }
    if (spec.marks !== undefined) {
      if (!spec.marks || typeof spec.marks !== 'object' || Array.isArray(spec.marks)) err(`${where}.marks`, 'precisa ser um objeto { "nome": [x, z, giro] }.')
      else for (const [m, v] of Object.entries(spec.marks)) {
        if (!Array.isArray(v) || v.length < 2 || v.length > 3 || v.some(n => typeof n !== 'number' || !Number.isFinite(n)) || Math.abs(v[0]) > 60 || Math.abs(v[1]) > 60) err(`${where}.marks.${m}`, 'precisa ser [x, z] ou [x, z, giro em radianos], com x e z entre -60 e 60.')
        else marks[m] = v
      }
    }
    const pieces = spec.pieces ?? []
    if (!Array.isArray(pieces)) { err(`${where}.pieces`, 'precisa ser uma lista.'); continue }
    if (pieces.length > 120) err(`${where}.pieces`, 'no máximo 120 peças por lugar.')
    const valid = []
    pieces.forEach((pc, k) => {
      const pw = `${where}.pieces[${k}]`
      if (!pc || typeof pc !== 'object' || Array.isArray(pc)) { err(pw, 'cada peça precisa ser um objeto.'); return }
      onlyKeys(pw, pc, ['type', 'at', 'y', 'rot', 'scale', 'color', 'color2', 'text', 'length', 'file', 'model', 'size', 'pile', 'moving', 'open'])
      if (pc.pile !== undefined && (pc.type !== 'model' || !pc.model || !Number.isInteger(pc.pile) || pc.pile < 2 || pc.pile > 60)) err(`${pw}.pile`, '"pile" (só em peça model com id) = quantas cópias no monte, de 2 a 60 (ex.: caixote cheio de maçãs = model food_apple_01, size 0.09, pile 20, y na altura do caixote).')
      for (const f of ['moving', 'open']) if (pc[f] !== undefined && typeof pc[f] !== 'boolean') err(`${pw}.${f}`, 'precisa ser true ou false.')
      if (pc.type === 'model' && pc.model !== undefined) { if (typeof pc.model !== 'string' || !/^[A-Za-z0-9_]{2,80}$/.test(pc.model)) err(`${pw}.model`, 'precisa do id do modelo (como devolvido por search_3d_models).'); if (pc.size !== undefined && (typeof pc.size !== 'number' || pc.size < 0.05 || pc.size > 200)) err(`${pw}.size`, 'maior medida real em metros, entre 0.05 e 200.') }
      else if (pc.type === 'model' && (typeof pc.file !== 'string' || !/^[a-z0-9_\-]+\.(glb|gltf)$/i.test(pc.file))) err(`${pw}.file`, 'o modelo precisa de "file" com o nome de um .glb da biblioteca public/models (letras, números, - e _; ex.: "barril.glb").')
      const def = P.pieces[pc.type]
      if (!def) { err(`${pw}.type`, `peça "${pc.type}" não existe. Use: ${Object.keys(P.pieces).join(', ')}.`); return }
      if (!Array.isArray(pc.at) || pc.at.length !== 2 || pc.at.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 80)) { err(`${pw}.at`, 'precisa ser [x, z] em metros (entre -80 e 80).'); return }
      const num = (f, lo, hi) => { if (pc[f] !== undefined && (typeof pc[f] !== 'number' || pc[f] < lo || pc[f] > hi)) err(`${pw}.${f}`, `precisa ser número entre ${lo} e ${hi}.`) }
      num('y', 0, 8); num('rot', -360, 360); num('scale', 0.3, 3); num('length', 1, 40)
      for (const f of ['color', 'color2']) if (pc[f] !== undefined && !HEX.test(pc[f])) err(`${pw}.${f}`, 'precisa ser cor "#rrggbb".')
      if (pc.text !== undefined && (typeof pc.text !== 'string' || pc.text.length > 40)) err(`${pw}.text`, 'texto de até 40 caracteres.')
      valid.push({ pc, def, pw })
    })
    out[id] = { marks: Object.keys(marks), markPos: marks, pieces: valid }
  }
  return out
}

// peças não podem ficar em cima das marcas USADAS pelas cenas, nem entre a câmera e elas
function checkPlaceBlocking(places, used, err) {
  for (const [id, place] of Object.entries(places)) {
    const names = [...(used.get(id) ?? [])]
    for (const { pc, def, pw } of place.pieces) {
      const r = (def.radius ?? 0) * (pc.scale ?? 1)
      if (r <= 0.15 || (pc.y ?? 0) >= 2.5) continue
      for (const m of names) {
        if (/^obj/i.test(m)) continue // v71z: marca "obj..." = close de objeto em cima de um móvel (sem personagem)
        const mk = place.markPos[m]; if (!mk) continue
        const dx = pc.at[0] - mk[0], dz = pc.at[1] - mk[1], dist = Math.hypot(dx, dz)
        if (dist < r + 0.9) { err(pw, `"${pc.type}" em [${pc.at}] fica em cima da marca "${m}" [${mk[0]}, ${mk[1]}], onde os personagens ficam; afaste pelo menos ${(r + 0.9 - dist).toFixed(1)} m.`); break }
        const yaw = mk[2] ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw)
        const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx)
        if (def.tall && along > 0.8 && along < 7 && side < 1.2 + r * 0.6) { err(pw, `"${pc.type}" em [${pc.at}] fica entre a câmera e a marca "${m}" e vai tampar o personagem; mova para o fundo (z menor) ou para o lado.`); break }
      }
    }
  }
}

// v71k: catálogo dos bonecos 2D (src/engine/bola-catalogo.json)
let BOLA_CACHE = null
function loadBolaCatalog() {
  if (BOLA_CACHE) return BOLA_CACHE
  try {
    const j = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'engine', 'bola-catalogo.json'), 'utf8'))
    BOLA_CACHE = { ids: j.personagens.map(x => x.id), hats: j.pecas.hat, hairs: j.pecas.hairStyle, bichos: j.pecas.bichos || [], bracos: j.pecas.bracos || [] }
  } catch { BOLA_CACHE = { ids: [], hats: [], hairs: [] } }
  return BOLA_CACHE
}
const BOLA_COLORS = ['shirt', 'stripes', 'buttons', 'collar', 'belt', 'hatColor', 'feather', 'hair', 'pants', 'tie', 'scarf']
const BOLA_FLAGS = ['coat', 'apron', 'moustache', 'beard', 'glasses', 'dress', 'lashes', 'freckles', 'blush']
function validateBolaTroca(t, cat, where) {
  const out = []
  if (!t || typeof t !== 'object' || Array.isArray(t)) return [`${where}: precisa ser um objeto com as peças a trocar.`]
  for (const k of Object.keys(t)) {
    const v = t[k]
    if (BOLA_COLORS.includes(k)) { if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) out.push(`${where}.${k}: cor precisa ser hexadecimal #rrggbb.`) }
    else if (BOLA_FLAGS.includes(k)) { if (typeof v !== 'boolean') out.push(`${where}.${k}: precisa ser true ou false.`) }
    else if (k === 'hat') { if (!cat.hats.includes(v)) out.push(`${where}.hat: "${v}" não existe. Use: ${cat.hats.join(', ')}.`) }
    else if (k === 'hairStyle') { if (!cat.hairs.includes(v)) out.push(`${where}.hairStyle: "${v}" não existe. Use: ${cat.hairs.join(', ')}.`) }
    else if (k === 'tilt') { if (typeof v !== 'number' || v < -0.2 || v > 0.2) out.push(`${where}.tilt: número entre -0.2 e 0.2.`) }
    else if (k === 'tipo') { if (!['pessoa', 'objeto', 'bicho'].includes(v)) out.push(`${where}.tipo: use "pessoa", "objeto" (objeto com rosto) ou "bicho".`); else if (v === 'objeto' && !t.objeto) out.push(`${where}.objeto: objeto com rosto precisa de "objeto" (item de segura ou adesivo:<id>).`); else if (v === 'bicho' && !t.bicho) out.push(`${where}.bicho: diga qual bicho (${(cat.bichos || []).join(', ')}).`) }
    else if (k === 'objeto') { if (typeof v !== 'string' || !(ITENS_2D.includes(v) || ADESIVO_RE.test(v))) out.push(`${where}.objeto: "${v}" não existe. Use um item (${ITENS_2D.join(', ')}) ou "adesivo:<id>" (crie com item_2d_create).`); else if (t.tipo !== 'objeto') out.push(`${where}.objeto: só vale com "tipo": "objeto".`) }
    else if (k === 'bicho') { if (!(cat.bichos || []).includes(v)) out.push(`${where}.bicho: "${v}" não existe. Use: ${(cat.bichos || []).join(', ')}.`); else if (t.tipo !== 'bicho') out.push(`${where}.bicho: só vale com "tipo": "bicho".`) }
    else if (k === 'pronto') { if (typeof v !== 'boolean') out.push(`${where}.pronto: precisa ser true ou false.`); else if (v && !(t.tipo === 'objeto' && ADESIVO_RE.test(t.objeto || ''))) out.push(`${where}.pronto: só vale com "tipo": "objeto" e "objeto": "adesivo:<id>" (adesivo que já tem cara e corpo).`) }
    else if (k === 'height') { if (typeof v !== 'number' || v < 0.6 || v > 1.25) out.push(`${where}.height: número entre 0.6 e 1.25.`) }
    else out.push(`${where}.${k}: peça desconhecida. Use: ${[...BOLA_COLORS, ...BOLA_FLAGS, 'hat', 'hairStyle', 'tilt', 'height'].join(', ')}.`)
  }
  return out
}

function validateScenes(value, { shotIds = null, shots = null, catalog = loadCatalog() } = {}) {
  const errors = []
  const err = (where, message) => { if (errors.length < 60) errors.push(`${where}: ${message}`) }
  const oneOf = (where, v, list, label) => { if (!list.includes(v)) err(where, `${label} "${v}" não existe. Use um de: ${list.join(', ')}.`) }
  const keysOf = obj => Object.keys(obj || {})
  const onlyKeys = (where, obj, allowed) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(where, `campo "${k}" não é suportado. Campos válidos: ${allowed.join(', ')}.`) }

  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['scenes.json: a raiz precisa ser um objeto { schemaVersion, cast, scenes }.'] }
  onlyKeys('scenes.json', value, ['schemaVersion', 'title', 'characterStyle', 'voiceMode', 'narrator', 'protagonist', 'places', 'cast', 'scenes', 'notes'])
  const places = validatePlaces(value.places, catalog, err, onlyKeys)
  const usedMarks = new Map()
  const voiceMode = value.voiceMode ?? 'narration'
  // v71z: aba 2D (bonecos "bola") = SÓ NARRADOR, pedido do usuário — nada de fala de personagem
  if (value.characterStyle === 'bola' && voiceMode !== 'narration') err('scenes.json.voiceMode', 'na aba 2D o vídeo é só com NARRADOR: use "voiceMode": "narration", tire "speaker" do shots.json e reescreva as falas dos personagens como narração em 3ª pessoa (uma voz clonada só, a do narrador).')
  if (!VOICE_MODES.includes(voiceMode)) err('scenes.json.voiceMode', `precisa ser "narration" (só narrador), "dialogue" (só os personagens falam) ou "mixed" (personagens + narrador).`)
  if (value.narrator !== undefined) {
    if (!value.narrator || typeof value.narrator !== 'object' || Array.isArray(value.narrator)) err('scenes.json.narrator', 'precisa ser um objeto { "voice": "am_michael" }.')
    else {
      onlyKeys('scenes.json.narrator', value.narrator, ['voice', 'speed'])
      if (value.narrator.voice !== undefined && !KOKORO_VOICES.includes(value.narrator.voice)) err('scenes.json.narrator.voice', `voz "${value.narrator.voice}" não existe. Use uma de: ${KOKORO_VOICES.join(', ')}.`)
      if (value.narrator.speed !== undefined && (typeof value.narrator.speed !== 'number' || value.narrator.speed < 0.8 || value.narrator.speed > 1.4)) err('scenes.json.narrator.speed', 'precisa ser número entre 0.8 e 1.4.')
    }
  }
  if (value.characterStyle !== undefined && !['3d', '2d', 'human', 'bola'].includes(value.characterStyle)) err('scenes.json.characterStyle', 'precisa ser "3d" (bonecos 3D), "2d" (cartões antigos), "human" (personagens das fichas canônicas) ou "bola" (bonecos 2D do catálogo, aba 2D).')
  const bolaStyle = value.characterStyle === 'bola'
  const humanStyle = value.characterStyle === 'human'
  if (value.schemaVersion !== 1) err('scenes.json', 'schemaVersion precisa ser 1.')
  // v73e: aba 2D com um desenho só ficava sempre igual
  if (bolaStyle && Array.isArray(value.scenes) && value.scenes.length >= 5) {
    const lugares = new Set(value.scenes.map(s => s && s.set).filter(Boolean)).size
    const minimo = value.scenes.length >= 8 ? 3 : 2
    if (lugares < minimo) err('scenes.json.scenes', `o vídeo tem ${value.scenes.length} tomadas em ${lugares} cenário(s): use pelo menos ${minimo} lugares diferentes (crie os desenhos com place_background: outro cômodo, outro canto, lado de fora...) e alterne conforme a história.`)
  }
  const ch = value.characterStyle === 'bola' ? { ...catalog.character, arm: [...catalog.character.arm, ...((loadBolaCatalog() || {}).bracos || [])] } : catalog.character // v73f: gestos só da aba 2D
  const limits = catalog.limits

  // ---- elenco
  const cast = value.cast
  if (!cast || typeof cast !== 'object' || Array.isArray(cast)) err('cast', 'precisa ser um objeto { "nome": { ...aparência } }.')
  const castNames = cast && typeof cast === 'object' ? Object.keys(cast) : []
  if (castNames.length > limits.castSize) err('cast', `no máximo ${limits.castSize} personagens.`)
  for (const name of castNames) {
    const where = `cast.${name}`
    const spec = cast[name]
    if (!NAME.test(name)) err(where, 'nome inválido: use minúsculas, números e _ (ex.: "rick", "old_man").')
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { err(where, 'precisa ser um objeto.'); continue }
    if (bolaStyle) {
      // v71k: aba 2D — cada personagem vem do catálogo { "bola": "<id>", "troca"?: { peças }, voice?, speed? }
      // v72z: ou um personagem NOVO montado peça por peça { "bola": "novo", "nome", "spec": { peças } }
      onlyKeys(where, spec, ['bola', 'troca', 'voice', 'speed', 'nome', 'spec'])
      const cat = loadBolaCatalog()
      if (spec.bola === 'novo') {
        if (!spec.spec || typeof spec.spec !== 'object' || !Object.keys(spec.spec).length) err(`${where}.spec`, 'personagem novo precisa de "spec" com as peças (shirt, hat, hairStyle, hair, pants, height...). Use character_2d_create para montar e guardar.')
        else for (const m of validateBolaTroca(spec.spec, cat, `${where}.spec`)) errors.push(m)
      } else if (spec.spec !== undefined || spec.nome !== undefined) err(where, '"spec" e "nome" só valem com "bola": "novo".')
      if (spec.bola !== 'novo' && (typeof spec.bola !== 'string' || !cat.ids.includes(spec.bola))) err(`${where}.bola`, `personagem "${spec.bola}" não está no catálogo 2D. Use um destes: ${cat.ids.join(', ')} — ou, se nenhum servir, crie um novo com character_2d_create e use { "bola": "novo", "nome", "spec" }.`)
      if (spec.troca !== undefined) for (const m of validateBolaTroca(spec.troca, cat, `${where}.troca`)) errors.push(m)
      if (spec.voice !== undefined && !KOKORO_VOICES.includes(spec.voice)) err(`${where}.voice`, `voz "${spec.voice}" não existe. Use uma de: ${KOKORO_VOICES.join(', ')}.`)
      if (spec.speed !== undefined && (typeof spec.speed !== 'number' || spec.speed < 0.8 || spec.speed > 1.4)) err(`${where}.speed`, 'precisa ser número entre 0.8 e 1.4.')
      continue
    }
    if (humanStyle) {
      // v5: estilo human — cada nome do elenco carrega a ficha canônica aprovada { canon, voice?, speed? }
      onlyKeys(where, spec, ['canon', 'voice', 'speed'])
      if (spec.canon === undefined) err(where, 'no estilo "human" cada personagem precisa de "canon" (a ficha canônica da série).')
      else for (const m of validateHumanSpec(spec.canon, catalog, `${where}.canon`)) errors.push(m)
      if (spec.voice !== undefined && !KOKORO_VOICES.includes(spec.voice)) err(`${where}.voice`, `voz "${spec.voice}" não existe. Use uma de: ${KOKORO_VOICES.join(', ')}.`)
      if (spec.speed !== undefined && (typeof spec.speed !== 'number' || spec.speed < 0.8 || spec.speed > 1.4)) err(`${where}.speed`, 'precisa ser número entre 0.8 e 1.4.')
      continue
    }
    onlyKeys(where, spec, ['hat', 'height', 'wide', 'hairStyle', 'collar', 'pattern', 'shoulders', 'voice', 'speed', ...ch.colorFields, ...ch.flagFields])
    if (spec.shoulders !== undefined && Array.isArray(ch.shoulders) && !ch.shoulders.includes(spec.shoulders)) err(`${where}.shoulders`, `"${spec.shoulders}" não existe. Use: ${ch.shoulders.join(', ')}.`)
    if (spec.voice !== undefined && !KOKORO_VOICES.includes(spec.voice)) err(`${where}.voice`, `voz "${spec.voice}" não existe. Use uma de: ${KOKORO_VOICES.join(', ')}.`)
    if (spec.speed !== undefined && (typeof spec.speed !== 'number' || spec.speed < 0.8 || spec.speed > 1.4)) err(`${where}.speed`, 'precisa ser número entre 0.8 e 1.4.')
    if (spec.hairStyle !== undefined) oneOf(`${where}.hairStyle`, spec.hairStyle, ch.hairStyle, 'cabelo')
    if (spec.collar !== undefined) oneOf(`${where}.collar`, spec.collar, ch.collar, 'gola')
    if (spec.pattern !== undefined) oneOf(`${where}.pattern`, spec.pattern, ch.pattern, 'padrão do tecido')
    if (spec.hat === undefined) err(where, 'hat é obrigatório.')
    else oneOf(`${where}.hat`, spec.hat, ch.hat, 'chapéu')
    if (spec.coat === undefined) err(where, 'coat (cor do casaco) é obrigatório.')
    for (const f of ch.colorFields) if (spec[f] !== undefined && (typeof spec[f] !== 'string' || !HEX.test(spec[f]))) err(`${where}.${f}`, 'cor precisa ser hexadecimal #rrggbb.')
    for (const f of ch.flagFields) if (spec[f] !== undefined && typeof spec[f] !== 'boolean') err(`${where}.${f}`, 'precisa ser true ou false.')
    if (spec.height !== undefined && (typeof spec.height !== 'number' || spec.height < 0.55 || spec.height > 1.15)) err(`${where}.height`, 'precisa ser número entre 0.55 (criança) e 1.15.')
    if (spec.wide !== undefined && (typeof spec.wide !== 'number' || spec.wide < 0.7 || spec.wide > 1.5)) err(`${where}.wide`, 'precisa ser número entre 0.7 e 1.5.')
  }

  // ---- cenas
  const scenes = value.scenes
  if (!Array.isArray(scenes) || !scenes.length) { err('scenes', 'precisa ser uma lista com uma cena por tomada.'); return { ok: false, errors } }
  const seen = new Set()
  scenes.forEach((scene, i) => {
    const where = `scenes[${i}]`
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) { err(where, 'cada cena precisa ser um objeto.'); return }
    onlyKeys(where, scene, ['shot', 'set', 'time', 'at', 'camera', 'actors', 'props', 'fx', 'animals', 'focus', 'reveal', 'revealSound', 'revealGap', 'note', 'continue'])
    if (scene.continue !== undefined && typeof scene.continue !== 'boolean') err(`${where}.continue`, 'precisa ser true ou false (true = continua o plano da tomada anterior, sem corte).')
    if (scene.continue && i > 0 && scenes[i - 1] && scenes[i - 1].set !== scene.set) err(`${where}.continue`, 'só continua o plano anterior se for o mesmo cenário (set).')
    if (scene.reveal !== undefined && typeof scene.reveal !== 'boolean') err(`${where}.reveal`, 'precisa ser true ou false (revelação/susto: silêncio antes + impacto grave no corte).')
    if (scene.revealSound !== undefined && !['hit', 'braam'].includes(scene.revealSound)) err(`${where}.revealSound`, 'precisa ser "hit" (pancada) ou "braam" (trombone grave de cinema).')
    if (scene.revealGap !== undefined && (typeof scene.revealGap !== 'number' || scene.revealGap < 0.2 || scene.revealGap > 1.5)) err(`${where}.revealGap`, 'precisa ser número entre 0.2 e 1.5 (segundos de silêncio antes da revelação).')
    if (!Number.isSafeInteger(scene.shot) || scene.shot < 1) err(where, 'shot precisa ser o id inteiro da tomada em shots.json.')
    else if (seen.has(scene.shot)) err(where, `shot ${scene.shot} repetido; cada tomada tem exatamente uma cena.`)
    else seen.add(scene.shot)
    const set = catalog.sets[scene.set] ?? places[scene.set]
    if (!set) err(`${where}.set`, `cenário "${scene.set}" não existe. Use um cenário pronto (${keysOf(catalog.sets).join(', ')}) ou um lugar declarado em "places"${Object.keys(places).length ? ` (${Object.keys(places).join(', ')})` : ''}.`)
    if (scene.time !== undefined) oneOf(`${where}.time`, scene.time, keysOf(catalog.times), 'horário')
    if (scene.at !== undefined && set) oneOf(`${where}.at`, scene.at, set.marks, `marca do cenário ${scene.set}`)
    if (places[scene.set]) { if (!usedMarks.has(scene.set)) usedMarks.set(scene.set, new Set()); usedMarks.get(scene.set).add(scene.at ?? 'main') }
    if (scene.focus !== undefined) oneOf(`${where}.focus`, scene.focus, FOCUS, 'foco')

    const cam = scene.camera
    if (!cam || typeof cam !== 'object' || Array.isArray(cam)) err(`${where}.camera`, 'é obrigatório: { "shot": ..., "move": ..., "angle": ... }.')
    else {
      onlyKeys(`${where}.camera`, cam, ['shot', 'move', 'angle', 'speed', 'frame', 'cuts'])
      oneOf(`${where}.camera.shot`, cam.shot, keysOf(catalog.shots), 'enquadramento')
      oneOf(`${where}.camera.move`, cam.move, keysOf(catalog.moves), 'movimento')
      if (cam.angle !== undefined) oneOf(`${where}.camera.angle`, cam.angle, keysOf(catalog.angles), 'ângulo')
      if (cam.speed !== undefined && (typeof cam.speed !== 'number' || cam.speed < 0.3 || cam.speed > 2.5)) err(`${where}.camera.speed`, 'precisa ser número entre 0.3 e 2.5.')
      if (cam.frame !== undefined) oneOf(`${where}.camera.frame`, cam.frame, keysOf(catalog.frames), 'composição')
      if (cam.cuts !== undefined && (!Number.isInteger(cam.cuts) || cam.cuts < 1 || cam.cuts > 3)) err(`${where}.camera.cuts`, 'precisa ser 1, 2 ou 3.')
    }

    const actors = scene.actors === undefined ? [] : scene.actors
    if (!Array.isArray(actors)) err(`${where}.actors`, 'precisa ser uma lista (ordem = esquerda para a direita na tela).')
    else {
      if (actors.length > limits.actorsPerScene) err(`${where}.actors`, `no máximo ${limits.actorsPerScene} personagens por cena.`)
      const hasAnimals = Array.isArray(scene.animals) && scene.animals.length > 0
      const needsActors = cam && ['close', 'medium', 'full'].includes(cam.shot) && (scene.focus || (hasAnimals && !actors.length ? 'animals' : 'actors')) === 'actors'
      if (bolaStyle && !actors.length) err(`${where}.actors`, 'na aba 2D TODA cena tem pelo menos um personagem na tela (pedido do usuário). O objeto aparece na mão dele: "segura": "regador" (ou cesta, camera, celular, pa, muda...).')
      if (bolaStyle && scene.focus === 'props') err(`${where}.focus`, 'na aba 2D não existe close só de objeto: use o personagem em close/medium com "segura" (o objeto na mão).')
      if (bolaStyle && (scene.props || []).some(p => p && p.type === 'model') && value.places && value.places[scene.set] && value.places[scene.set].fundo) err(`${where}.props`, 'este lugar tem fundo desenhado: não use objeto 3D (estilo diferente). Ponha o objeto na mão ("segura") ou descreva-o no fundo.')
      if (needsActors && !actors.length) err(`${where}.actors`, `enquadramento "${cam.shot}" precisa de pelo menos um personagem (ou use focus "props"/"set", ou um animal com focus "animals").`)
      if (scene.focus === 'animals' && !hasAnimals) err(`${where}.focus`, 'focus "animals" precisa de pelo menos um animal em "animals".')
      if (cam && cam.shot === 'close' && scene.focus !== 'props' && actors.filter(a => a && a.depth !== 'back').length > 2) err(`${where}.camera.shot`, '"close" comporta no máximo 2 personagens na frente; use "medium" ou "full".')
      actors.forEach((actor, j) => {
        const aw = `${where}.actors[${j}]`
        if (!actor || typeof actor !== 'object' || Array.isArray(actor)) { err(aw, 'precisa ser um objeto.'); return }
        onlyKeys(aw, actor, ['who', 'action', 'eyes', 'mouth', 'armL', 'armR', 'prop', 'propHand', 'look', 'depth', 'sit', 'shiver', 'flip', 'emotion', 'lean', 'turn', 'then', ...(humanStyle ? ['expr', 'gesture'] : []), ...(bolaStyle ? ['segura', 'mao'] : [])])
        if (actor.segura !== undefined && !ADESIVO_RE.test(String(actor.segura))) oneOf(`${aw}.segura`, actor.segura, ITENS_2D, 'objeto na mão (aba 2D; objeto que não está na lista: crie com item_2d_create e use "adesivo:<id>")')
        if (actor.mao !== undefined) oneOf(`${aw}.mao`, actor.mao, ['esquerda', 'direita'], 'mão')
        if (actor.then !== undefined) {
          if (!Array.isArray(actor.then) || actor.then.length > 4) err(`${aw}.then`, 'precisa ser uma lista de até 4 trocas: [{ "at": 1.2, "eyes": "wide", "mouth": "open" }].')
          else actor.then.forEach((c, q) => {
            const cw = `${aw}.then[${q}]`
            if (!c || typeof c !== 'object') { err(cw, 'precisa ser um objeto.'); return }
            onlyKeys(cw, c, ['at', 'eyes', 'mouth', 'armL', 'armR', 'emotion', 'look', 'turn', ...(humanStyle ? ['expr', 'gesture'] : []), ...(bolaStyle ? ['segura'] : [])])
            if (typeof c.at !== 'number' || c.at < 0 || c.at > 30) err(`${cw}.at`, 'precisa ser segundos (0 a 30) desde o início da tomada.')
            if (c.eyes !== undefined) oneOf(`${cw}.eyes`, c.eyes, ch.eyes, 'olhos')
            if (c.mouth !== undefined) oneOf(`${cw}.mouth`, c.mouth, ch.mouth, 'boca')
            if (c.armL !== undefined) oneOf(`${cw}.armL`, c.armL, ch.arm, 'braço')
            if (c.armR !== undefined) oneOf(`${cw}.armR`, c.armR, ch.arm, 'braço')
            if (c.emotion !== undefined) oneOf(`${cw}.emotion`, c.emotion, keysOf(catalog.emotions), 'emoção')
            if (c.expr !== undefined) oneOf(`${cw}.expr`, c.expr, (catalog.human && catalog.human.expressions) || [], 'expressão')
            if (c.gesture !== undefined) oneOf(`${cw}.gesture`, c.gesture, (catalog.human && catalog.human.poses) || [], 'gesto')
            if (c.look !== undefined && (typeof c.look !== 'number' || c.look < -1 || c.look > 1)) err(`${cw}.look`, 'precisa ser número entre -1 e 1.')
            if (c.turn !== undefined && (typeof c.turn !== 'number' || c.turn < -1 || c.turn > 1)) err(`${cw}.turn`, 'precisa ser número entre -1 e 1.')
          })
        }
        if (humanStyle && cast && cast[actor.who] && cast[actor.who].canon && cast[actor.who].canon.kind === 'animal') err(`${aw}.who`, `"${actor.who}" é um animal; coloque-o em "animals": [{ "who": "${actor.who}", "action": "idle" }] em vez de "actors".`)
        if (actor.expr !== undefined) oneOf(`${aw}.expr`, actor.expr, (catalog.human && catalog.human.expressions) || [], 'expressão')
        if (actor.gesture !== undefined) oneOf(`${aw}.gesture`, actor.gesture, (catalog.human && catalog.human.poses) || [], 'gesto')
        if (actor.emotion !== undefined) oneOf(`${aw}.emotion`, actor.emotion, keysOf(catalog.emotions), 'emoção')
        if (actor.turn !== undefined && (typeof actor.turn !== 'number' || actor.turn < -1 || actor.turn > 1)) err(`${aw}.turn`, 'precisa ser número entre -1 e 1 (gira o corpo em 3/4).')
        if (actor.lean !== undefined && (typeof actor.lean !== 'number' || actor.lean < -1 || actor.lean > 1)) err(`${aw}.lean`, 'precisa ser número entre -1 (inclina para a esquerda) e 1.')
        if (!castNames.includes(actor.who)) err(`${aw}.who`, `personagem "${actor.who}" não está no cast. Disponíveis: ${castNames.join(', ') || '(nenhum)'}.`)
        if (actor.action !== undefined) oneOf(`${aw}.action`, actor.action, keysOf(catalog.actions), 'ação')
        if (actor.eyes !== undefined) oneOf(`${aw}.eyes`, actor.eyes, ch.eyes, 'olhos')
        if (actor.mouth !== undefined) oneOf(`${aw}.mouth`, actor.mouth, ch.mouth, 'boca')
        if (actor.armL !== undefined) oneOf(`${aw}.armL`, actor.armL, ch.arm, 'braço')
        if (actor.armR !== undefined) oneOf(`${aw}.armR`, actor.armR, ch.arm, 'braço')
        if (actor.prop !== undefined) oneOf(`${aw}.prop`, actor.prop, ch.prop, 'objeto de mão')
        if (actor.propHand !== undefined) oneOf(`${aw}.propHand`, actor.propHand, ['L', 'R'], 'mão')
        if (actor.depth !== undefined) oneOf(`${aw}.depth`, actor.depth, DEPTHS, 'profundidade')
        if (actor.look !== undefined && (typeof actor.look !== 'number' || actor.look < -1 || actor.look > 1)) err(`${aw}.look`, 'precisa ser número entre -1 (olha para a esquerda) e 1.')
        for (const f of ['sit', 'shiver', 'flip']) if (actor[f] !== undefined && typeof actor[f] !== 'boolean') err(`${aw}.${f}`, 'precisa ser true ou false.')
      })
    }

    const props = scene.props === undefined ? [] : scene.props
    if (!Array.isArray(props)) err(`${where}.props`, 'precisa ser uma lista.')
    else {
      if (props.length > limits.propsPerScene) err(`${where}.props`, `no máximo ${limits.propsPerScene} objetos por cena.`)
      props.forEach((prop, j) => {
        const pw = `${where}.props[${j}]`
        if (!prop || typeof prop !== 'object' || Array.isArray(prop)) { err(pw, 'precisa ser um objeto.'); return }
        onlyKeys(pw, prop, ['type', 'place', 'moving', 'text', 'color', 'scale', 'model', 'turn', 'size', 'y'])
        if (prop.y !== undefined && (typeof prop.y !== 'number' || prop.y < 0 || prop.y > 5)) err(`${pw}.y`, '"y" = altura em metros (0 a 5), para pôr o objeto em cima de um móvel (balcão ≈ 1.12).')
        oneOf(`${pw}.type`, prop.type, keysOf(catalog.props), 'objeto')
        if (prop.place !== undefined) oneOf(`${pw}.place`, prop.place, PLACES, 'posição')
        if (prop.moving !== undefined && typeof prop.moving !== 'boolean') err(`${pw}.moving`, 'precisa ser true ou false.')
        if (prop.type === 'sign' && (typeof prop.text !== 'string' || !prop.text.trim() || prop.text.length > 60)) err(`${pw}.text`, 'placa precisa de text (até 60 caracteres, linhas separadas por |).')
        if (prop.color !== undefined && (typeof prop.color !== 'string' || !HEX.test(prop.color))) err(`${pw}.color`, 'cor precisa ser #rrggbb.')
        if (prop.scale !== undefined && (typeof prop.scale !== 'number' || prop.scale < 0.3 || prop.scale > 3)) err(`${pw}.scale`, 'precisa ser número entre 0.3 e 3.')
        // v8.1: objeto 3D real (Poly Haven) — o arquivo é conferido pelo app ao gravar
        if (prop.type === 'model' && (typeof prop.model !== 'string' || !/^[A-Za-z0-9_]{2,80}$/.test(prop.model))) err(`${pw}.model`, 'objeto "model" precisa do id do modelo (letras, números e _), como devolvido por search_3d_models.')
        if (prop.type !== 'model' && prop.model !== undefined) err(`${pw}.model`, 'o campo "model" só vale com type "model".')
        if (prop.size !== undefined && (prop.type !== 'model' || typeof prop.size !== 'number' || prop.size < 0.05 || prop.size > 200)) err(`${pw}.size`, '"size" (só com type "model") = maior medida real do objeto em metros, entre 0.05 e 200.')
        if (prop.type === 'model' && /^(pp|sf)_/.test(String(prop.model)) && prop.size === undefined) err(`${pw}.size`, 'objeto do Poly Pizza/Sketchfab (pp_/sf_) precisa de "size": a maior medida real em metros (tanque 7, carro 4.5, cadeira 1).')
        if (prop.turn !== undefined && (typeof prop.turn !== 'number' || Math.abs(prop.turn) > 6.3)) err(`${pw}.turn`, 'giro em radianos entre -6.3 e 6.3.')
      })
    }

    // v4.1: animais 3D do catálogo
    const animals = scene.animals === undefined ? [] : scene.animals
    const AN = catalog.animals || { types: {}, actions: {}, paths: {}, places: {} }
    if (!Array.isArray(animals)) err(`${where}.animals`, 'precisa ser uma lista: [{ "type": "dog", "action": "run" }].')
    else {
      if (animals.length > (limits.animalsPerScene || 3)) err(`${where}.animals`, `no máximo ${limits.animalsPerScene || 3} entradas de animais por cena (use "count" para bandos).`)
      const castList = Array.isArray(actors) ? actors.filter(a => a && typeof a === 'object').map(a => a.who) : []
      animals.forEach((an, j) => {
        const aw = `${where}.animals[${j}]`
        if (!an || typeof an !== 'object' || Array.isArray(an)) { err(aw, 'precisa ser um objeto.'); return }
        onlyKeys(aw, an, ['type', 'who', 'action', 'path', 'place', 'with', 'count', 'sound', 'look', 'scale', 'color'])
        // v5: "who" aponta para um animal do elenco (ficha canônica) — tipo/cor/tamanho vêm da ficha
        let aType = an.type
        if (an.who !== undefined) {
          const c = cast && cast[an.who] && cast[an.who].canon
          if (!c || c.kind !== 'animal') { if (an.type === undefined) { err(`${aw}.who`, `"${an.who}" não é um animal do elenco (cast com canon.kind "animal"); informe "type".`); return } }
          else { if (an.type !== undefined && an.type !== c.type) err(`${aw}.type`, `"${an.who}" é ${c.type}; remova "type" ou use "${c.type}".`); aType = c.type }
          if (aType === 'grincat') return
        }
        const def = AN.types[aType]
        if (!def) { err(`${aw}.type`, `animal "${aType}" não existe. Disponíveis: ${keysOf(AN.types).join(', ')}.`); return }
        const can = Object.keys(def.clips || {})
        if (an.action !== undefined) {
          if (!keysOf(AN.actions).includes(an.action)) err(`${aw}.action`, `ação "${an.action}" não existe. Use: ${keysOf(AN.actions).join(', ')}.`)
          // ações parecidas são trocadas sozinhas (eat→idle, run↔walk...); só voar/nadar impossível vira erro
          else if (!can.includes(an.action) && ['fly', 'swim'].includes(an.action)) err(`${aw}.action`, `${def.name} (${an.type}) não sabe "${an.action}". Ações deste animal: ${can.join(', ')}.`)
        }
        if (an.path !== undefined) oneOf(`${aw}.path`, an.path, keysOf(AN.paths), 'trajeto do animal')
        if (an.place !== undefined) oneOf(`${aw}.place`, an.place, keysOf(AN.places), 'posição do animal')
        if (an.place === 'with' && an.with === undefined && !castList.length) err(`${aw}.place`, '"with" precisa de um personagem na cena.')
        if (an.with !== undefined && !castList.includes(an.with)) err(`${aw}.with`, `"${an.with}" não está nos actors desta cena (${castList.join(', ') || 'nenhum'}).`)
        if (an.look !== undefined && !castList.includes(an.look)) err(`${aw}.look`, `"${an.look}" não está nos actors desta cena.`)
        if (an.count !== undefined && (!Number.isInteger(an.count) || an.count < 1 || an.count > 8)) err(`${aw}.count`, 'precisa ser inteiro de 1 a 8.')
        if (an.scale !== undefined && (typeof an.scale !== 'number' || an.scale < 0.5 || an.scale > 2)) err(`${aw}.scale`, 'precisa ser número entre 0.5 e 2.')
        if (an.color !== undefined && (typeof an.color !== 'string' || !HEX.test(an.color))) err(`${aw}.color`, 'cor precisa ser #rrggbb.')
        if (an.sound !== undefined) {
          const okT = (x) => typeof x === 'number' && x >= 0 && x <= 30
          if (!(an.sound === true || an.sound === false || okT(an.sound) || (Array.isArray(an.sound) && an.sound.length >= 1 && an.sound.length <= 4 && an.sound.every(okT)))) err(`${aw}.sound`, 'precisa ser true, segundos desde o início da tomada (0 a 30) ou lista de até 4 instantes.')
          else if (an.sound !== false && def.sound === 'none') err(`${aw}.sound`, `${def.name} (${an.type}) não tem som; remova "sound".`)
        }
        if (def.kind === 'fish' && an.place === 'sky') err(`${aw}.place`, 'peixe não vai ao céu.')
        else if (an.place === 'sky' && def.kind !== 'bird') err(`${aw}.place`, '"sky" é só para aves (pigeon, bird, crow).')
      })
    }

    const fx = scene.fx === undefined ? [] : scene.fx
    if (!Array.isArray(fx)) err(`${where}.fx`, 'precisa ser uma lista.')
    else {
      if (fx.length > limits.fxPerScene) err(`${where}.fx`, `no máximo ${limits.fxPerScene} efeitos por cena.`)
      fx.forEach((effect, j) => {
        const fw = `${where}.fx[${j}]`
        if (!effect || typeof effect !== 'object' || Array.isArray(effect)) { err(fw, 'precisa ser um objeto.'); return }
        onlyKeys(fw, effect, ['type', 'at', 'place', 'strength', ...(effect.type === 'adesivo' ? ['id', 'move'] : [])])
        if (effect.move !== undefined && !['cai', 'voa', 'pula', 'treme'].includes(effect.move)) err(`${fw}.move`, 'use "cai", "voa", "pula" ou "treme".')
        if (effect.type === 'adesivo' && !/^[a-z0-9_-]{1,40}$/.test(String(effect.id || ''))) err(`${fw}.id`, 'adesivo precisa de "id" (o nome devolvido por item_2d_create, ex.: "ralo").')
        oneOf(`${fw}.type`, effect.type, keysOf(catalog.fx), 'efeito')
        if (effect.at !== undefined && (typeof effect.at !== 'number' || effect.at < 0 || effect.at > 30)) err(`${fw}.at`, 'precisa ser segundos (0 a 30) contados do início da tomada.')
        if (effect.place !== undefined) oneOf(`${fw}.place`, effect.place, PLACES, 'posição')
        if (effect.strength !== undefined && (typeof effect.strength !== 'number' || effect.strength < 0.2 || effect.strength > 3)) err(`${fw}.strength`, 'precisa ser número entre 0.2 e 3.')
      })
    }
  })

  if (shotIds) {
    const ids = [...shotIds]
    const missing = ids.filter(id => !seen.has(id))
    const extra = [...seen].filter(id => !shotIds.has(id))
    if (missing.length) err('scenes', `faltam cenas para as tomadas: ${missing.join(', ')}.`)
    if (extra.length) err('scenes', `existem cenas para tomadas que não estão em shots.json: ${extra.join(', ')}.`)
  }

  checkPlaceBlocking(places, usedMarks, err)

  // v3.9: o protagonista aparece na tela na maior parte das cenas
  if (value.protagonist !== undefined) {
    const castNames2 = cast && typeof cast === 'object' ? Object.keys(cast) : []
    if (!castNames2.includes(value.protagonist)) err('scenes.json.protagonist', `"${value.protagonist}" não está no cast.`)
    else if (Array.isArray(scenes) && scenes.length >= 3) {
      const withHim = scenes.filter(sc => (sc?.actors || []).some(a => a?.who === value.protagonist)).length
      if (withHim / scenes.length < 0.5) err('scenes.json.protagonist', `o protagonista "${value.protagonist}" aparece em só ${withHim} de ${scenes.length} cenas; ele precisa estar na tela em pelo menos metade delas (coloque-o nas cenas, mesmo reagindo ao fundo).`)
    }
  }

  // ---- vozes (v3.5): quem fala cada tomada (shots.json "speaker") precisa combinar com o modo de voz
  if (voiceMode !== 'narration' && cast && typeof cast === 'object') {
    const speaking = castNames.filter(n => cast[n] && typeof cast[n] === 'object')
    const used = new Map()
    for (const n of speaking) { const v = cast[n].voice; if (v) { if (used.has(v)) err(`cast.${n}.voice`, `a voz "${v}" já é de "${used.get(v)}"; cada personagem precisa de uma voz diferente.`); used.set(v, n) } }
    const narratorVoice = value.narrator?.voice ?? 'am_michael'
    if (voiceMode === 'mixed' && used.has(narratorVoice)) err(`cast.${used.get(narratorVoice)}.voice`, `"${narratorVoice}" é a voz do narrador; escolha outra para o personagem.`)
  }
  if (Array.isArray(shots)) {
    const byShot = new Map(Array.isArray(scenes) ? scenes.filter(sc => sc && typeof sc === 'object').map(sc => [sc.shot, sc]) : [])
    for (const shot of shots) {
      if (!shot || typeof shot !== 'object') continue
      const sp = shot.speaker
      const where = `shots.json tomada ${shot.id}`
      if (voiceMode === 'narration') { if (sp !== undefined && sp !== NARRATOR) err(where, `speaker "${sp}" só vale com voiceMode "dialogue" ou "mixed"; no modo "narration" todas as falas são do narrador (remova speaker).`); continue }
      if (sp === undefined || sp === NARRATOR) { if (voiceMode === 'dialogue') err(where, `no modo "dialogue" toda tomada precisa de "speaker" com o nome de um personagem do cast (${castNames.join(', ')}). Para usar narrador, troque para voiceMode "mixed".`); continue }
      if (!castNames.includes(sp)) { err(where, `speaker "${sp}" não está no cast. Use: ${[...castNames, ...(voiceMode === 'mixed' ? [NARRATOR] : [])].join(', ')}.`); continue }
      const scene = byShot.get(shot.id)
      if (scene && !(scene.actors || []).some(a => a && a.who === sp)) err(`${where}`, `"${sp}" fala esta tomada mas não está nos actors da cena ${shot.id}; coloque-o na cena (a boca dele sincroniza com a voz).`)
    }
  }
  // v6c: direção — planos abertos demais deixam os personagens minúsculos (máx. 2, ou 25% das tomadas)
  if (Array.isArray(value.scenes) && value.scenes.length >= 4) {
    const wides = value.scenes.filter(sc => sc && sc.camera && ['wide', 'establishing'].includes(sc.camera.shot) && Array.isArray(sc.actors) && sc.actors.length).map(sc => sc.shot)
    const maxW = Math.max(2, Math.floor(value.scenes.length * 0.25))
    if (wides.length > maxW) err('scenes.json.scenes', `há ${wides.length} tomadas wide/establishing (${wides.join(', ')}); o máximo é ${maxW}. Troque as outras por medium, full ou close — o personagem precisa ocupar pelo menos 1/3 da altura do quadro.`)
  }
  // v7: DIREÇÃO no nível da referência (medida: ~5 s por plano, câmera sempre andando, expressões e corpo que atuam,
  // emoção visível, cenas de objeto que MOSTRAM a ideia, final com impacto). Vale para episódios com 6+ tomadas.
  if (Array.isArray(value.scenes) && value.scenes.length >= 6) {
    const S = value.scenes.filter(sc => sc && typeof sc === 'object')
    const withActors = S.filter(sc => Array.isArray(sc.actors) && sc.actors.length)
    const lead = (sc) => (sc.actors || []).find(a => a && a.depth !== 'back') || (sc.actors || [])[0] || {}
    // 1) expressão: nunca a mesma 3 vezes seguidas; nenhuma em mais de 40% das cenas
    let run = 0, last = null
    for (const sc of withActors) { const k = `${lead(sc).eyes || '-'}|${lead(sc).mouth || '-'}`; run = k === last ? run + 1 : 1; last = k; if (run === 3) err(`scenes (tomada ${sc.shot})`, `a mesma expressão (${k.replace('|', ' + ')}) em 3 cenas seguidas; varie olhos e boca conforme a frase (a referência troca de expressão o tempo todo).`) }
    if (withActors.length >= 6) {
      const cnt = {}; for (const sc of withActors) { const e = lead(sc).eyes || '-'; cnt[e] = (cnt[e] || 0) + 1 }
      for (const [e, n] of Object.entries(cnt)) if (e !== '-' && n / withActors.length > 0.4) err('scenes.json.scenes', `os olhos "${e}" aparecem em ${n} de ${withActors.length} cenas; no máximo 40%. Use a emoção de cada frase (angry, wide, happy, sad, half, closed...).`)
    }
    // 2) corpo que atua: gesto, objeto, sentar, inclinar ou andar em pelo menos 60% das cenas com personagem
    const acting = (a) => a && (a.armL || a.armR || a.prop || a.segura || (a.then || []).some((c) => c && (c.segura || c.armL || c.armR)) || a.sit || a.lean || (a.action && !['talk', 'stand'].includes(a.action)))
    const actingN = withActors.filter(sc => (sc.actors || []).some(acting)).length
    if (withActors.length >= 4 && actingN / withActors.length < 0.6) err('scenes.json.scenes', `só ${actingN} de ${withActors.length} cenas têm o corpo atuando; em pelo menos 60% use armL/armR (point, up, wave...), prop na mão, sit, lean ou walk — ninguém fica só parado falando.`)
    // 3) troca de expressão dentro da cena (then) em pelo menos 1/4 das cenas com personagem
    const swaps = withActors.filter(sc => (sc.actors || []).some(a => Array.isArray(a?.then) && a.then.length)).length
    if (withActors.length >= 6 && swaps < Math.ceil(withActors.length / 4)) err('scenes.json.scenes', `só ${swaps} cenas trocam de expressão no meio ("then"); use em pelo menos ${Math.ceil(withActors.length / 4)} (ex.: calmo → susto na palavra da virada).`)
    // 4) emoção visível (fumaça de raiva, suor, veia, lágrimas, brilho) pelo menos 1 vez a cada 8 cenas
    const emo = S.filter(sc => (sc.actors || []).some(a => a?.emotion && a.emotion !== 'none')).length
    if (emo < Math.floor(S.length / 8) || emo === 0) err('scenes.json.scenes', `use "emotion" (fume, sweat, vein, tears, sparkle) em pelo menos ${Math.max(1, Math.floor(S.length / 8))} cena(s) — a referência mostra a emoção no rosto.`)
    // 5) cenas de objeto que MOSTRAM a ideia (sem personagem, câmera no objeto): pelo menos 1 a cada 8
    const inserts = S.filter(sc => bolaStyle ? (sc.actors || []).some(a => a && (a.segura || (a.then || []).some(c => c && c.segura))) || (sc.fx || []).length : (!(sc.actors || []).length || sc.focus === 'props') && ((sc.props || []).length || (sc.fx || []).length || (sc.animals || []).length)).length
    // v7b: na referência ~40% dos quadros são objeto/lugar sem personagem → pelo menos 1 a cada 5 cenas
    if (inserts < Math.max(1, Math.floor(S.length / 5))) err('scenes.json.scenes', bolaStyle ? `faltam cenas que MOSTRAM a ideia da frase: use em pelo menos ${Math.max(1, Math.floor(S.length / 5))} cenas um objeto na mão do personagem ("segura", ou "adesivo:<id>" criado com item_2d_create) ou um efeito desenhado (fx: chuva, agua, lama, vento, brotos, brilho, respingo, adesivo). O personagem continua na tela (aba 2D nunca tem cena sem personagem).` : `faltam cenas de objeto (sem personagem ou "focus": "props") que mostram a ideia da frase — use pelo menos ${Math.max(1, Math.floor(S.length / 5))} (ex.: o trilho, a moeda, o mapa, a explosão), com câmera baixa perto do chão (angle "ground" ou "low").`)
    // v7c: a referência é quase toda ao ar livre (céu, cânion, trilhos) — lugar fechado no máximo em 1/3 das cenas
    const indoor = S.filter(sc => ['office', 'pub'].includes(sc.set)).length // v8: mina e cabana são cenários ricos; o limite vale para escritório/bar
    if (S.length >= 6 && indoor > Math.ceil(S.length / 3)) err('scenes.json.scenes', `${indoor} de ${S.length} cenas são no escritório/bar (office/pub); no máximo ${Math.ceil(S.length / 3)}. Leve a conversa para lugares com mais vida: trilhos, cânion, estação, ponte, cidade, mina (mine_tunnel/mine_entrance) ou cabana (cabin).`)
    // v7b: close de rosto no máximo em metade das cenas (a referência mostra o personagem de corpo inteiro no cenário)
    const closes = withActors.filter(sc => sc.camera?.shot === 'close' && sc.focus !== 'props').length
    if (S.length >= 6 && closes / S.length > 0.5) err('scenes.json.scenes', `${closes} de ${S.length} cenas são close de rosto; no máximo metade. Use "medium"/"full" com o cenário aparecendo, e câmera baixa (angle "low"/"ground").`)
    // 6) plano longo: média de ~3,2 s por plano (tomadas com "continue": true juntam com a anterior)
    if (Array.isArray(shots) && shots.length) {
      const words = shots.reduce((n, s) => n + String(s?.say || s?.text || '').split(/\s+/).filter(Boolean).length, 0)
      const quadro = (sc) => JSON.stringify([sc?.actors || [], sc?.fx || [], sc?.props || []]) // v72g: aba 2D só emenda cena que mostra a mesma coisa
      const setups = S.filter((sc, i) => (i === 0 || !sc.continue || (bolaStyle && quadro(sc) !== quadro(S[i - 1]))) && sc.focus !== 'props').length // v72d: close de objeto é rápido de propósito (não conta e nunca usa continue)
      const avg = words / (bolaStyle ? 2.6 : 3.4) / Math.max(1, setups) // voz Kokoro ~3,4 palavras/s; v72k: aba 2D (voz clonada) 2,6 = a mesma conta do plano-check
      if (avg < (bolaStyle ? 1.8 : 3.0)) err('scenes.json.scenes', `os planos estão curtos demais (~${avg.toFixed(1)} s cada; a referência usa ~5 s). Junte frases do mesmo lugar no mesmo plano com "continue": true na tomada seguinte (a câmera continua andando, sem corte; nunca em close de objeto).`)
    }
    // 7) final com impacto: revelação ou explosão/tremida/flash nas 3 últimas tomadas
    const tail = S.slice(-3)
    if (!tail.some(sc => sc.reveal || (sc.fx || []).some(f => ['explosion', 'shake', 'flash'].includes(f?.type)))) err('scenes.json.scenes', 'o final precisa de impacto: "reveal": true ou fx explosion/shake/flash em uma das 3 últimas tomadas (a referência fecha com um estouro).')
  }
  return { ok: errors.length === 0, errors }
}

function assertScenes(value, options) {
  const result = validateScenes(value, options)
  if (!result.ok) {
    const error = new Error(`scenes.json inválido (${result.errors.length} problema(s)):\n- ${result.errors.join('\n- ')}`)
    error.validationErrors = result.errors
    throw error
  }
  return true
}

// v5: ficha canônica do estilo humano (Human3D). Devolve a lista de erros (vazia = ok).
function validateHumanSpec(spec, catalog, where = 'canon') {
  const errors = []
  const F = (catalog && catalog.human && catalog.human.fields) || {}
  const e = (path, msg) => errors.push(`${where}${path ? '.' + path : ''}: ${msg}`)
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { e('', 'precisa ser um objeto com a ficha do personagem.'); return errors }
  if (spec.kind === 'animal') {
    // ficha de animal: { kind: "animal", type, color?, scale? }
    for (const k of Object.keys(spec)) if (!['kind', 'type', 'color', 'scale'].includes(k)) e(k, 'campo desconhecido na ficha de animal. Use: kind, type, color, scale.')
    const types = [...Object.keys((catalog && catalog.animals && catalog.animals.types) || {}), 'grincat']
    if (!types.includes(spec.type)) e('type', `animal "${spec.type}" não existe. Use: ${types.join(', ')}.`)
    if (spec.color !== undefined && (typeof spec.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(spec.color))) e('color', 'cor precisa ser #rrggbb.')
    if (spec.scale !== undefined && (typeof spec.scale !== 'number' || spec.scale < 0.5 || spec.scale > 2)) e('scale', 'precisa ser número entre 0.5 e 2.')
    return errors
  }
  if (spec.kind === 'toon' || (spec.kind === undefined && spec.coat !== undefined)) {
    // v6: ficha no estilo das referências (mesmos campos do cast 3d do scenes.json)
    const ch = (catalog && catalog.character) || {}
    const allowedT = ['kind', 'hat', 'height', 'wide', 'hairStyle', 'collar', 'pattern', 'shoulders', 'voice', 'speed', ...(ch.colorFields || []), ...(ch.flagFields || [])]
    for (const k of Object.keys(spec)) if (!allowedT.includes(k)) e(k, `campo desconhecido na ficha. Use: ${allowedT.join(', ')}.`)
    const oneT = (k, list) => { if (spec[k] !== undefined && Array.isArray(list) && !list.includes(spec[k])) e(k, `"${spec[k]}" não existe. Use: ${list.join(', ')}.`) }
    if (spec.hat === undefined) e('hat', 'é obrigatório (use "none" para sem chapéu).'); else oneT('hat', ch.hat)
    if (spec.coat === undefined) e('coat', 'é obrigatório (cor da roupa #rrggbb).')
    oneT('hairStyle', ch.hairStyle); oneT('collar', ch.collar); oneT('pattern', ch.pattern)
    for (const k of ch.colorFields || []) if (spec[k] !== undefined && (typeof spec[k] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(spec[k]))) e(k, 'cor precisa ser #rrggbb.')
    for (const k of ch.flagFields || []) if (spec[k] !== undefined && typeof spec[k] !== 'boolean') e(k, 'precisa ser true ou false.')
    if (spec.height !== undefined && (typeof spec.height !== 'number' || spec.height < 0.55 || spec.height > 1.15)) e('height', 'precisa ser número entre 0.55 (criança) e 1.15.')
    if (spec.wide !== undefined && (typeof spec.wide !== 'number' || spec.wide < 0.7 || spec.wide > 1.5)) e('wide', 'precisa ser número entre 0.7 e 1.5.')
    if (spec.voice !== undefined && !KOKORO_VOICES.includes(spec.voice)) e('voice', `voz "${spec.voice}" não existe.`)
    return errors
  }
  if (spec.kind !== undefined && spec.kind !== 'human') e('kind', 'use "toon" (padrão, estilo das referências), "human" ou "animal".')
  const allowed = ['kind', 'age', 'body', 'skin', 'iris', 'lips', 'hair', 'hairHi', 'hairStyle', 'bangs', 'facialHair', 'top', 'bottom', 'shoes', 'accessories', 'height', 'build', 'voice']
  for (const k of Object.keys(spec)) if (!allowed.includes(k)) e(k, `campo desconhecido. Use: ${allowed.join(', ')}.`)
  const hex = (k, v) => { if (v !== undefined && (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v))) e(k, 'cor precisa ser #rrggbb.') }
  const one = (k, v, list) => { if (v !== undefined && Array.isArray(list) && !list.includes(v)) e(k, `"${v}" não existe. Use: ${list.join(', ')}.`) }
  one('body', spec.body, F.body); one('age', spec.age, F.age); for (const k of ['skin', 'iris', 'lips', 'hair', 'hairHi', 'shoes']) hex(k, spec[k])
  one('hairStyle', spec.hairStyle, F.hairStyle); one('facialHair', spec.facialHair, F.facialHair)
  if (spec.bangs !== undefined && typeof spec.bangs !== 'boolean') e('bangs', 'precisa ser true ou false.')
  if (spec.top !== undefined) {
    if (!spec.top || typeof spec.top !== 'object') e('top', 'precisa ser um objeto.')
    else { const T = F.top || {}; for (const k of Object.keys(spec.top)) if (!['type', 'color', 'pattern', 'patternColor', 'sleeves', 'accent'].includes(k)) e(`top.${k}`, 'campo desconhecido.')
      one('top.type', spec.top.type, T.type); one('top.pattern', spec.top.pattern, T.pattern); one('top.sleeves', spec.top.sleeves, T.sleeves); hex('top.color', spec.top.color); hex('top.patternColor', spec.top.patternColor); hex('top.accent', spec.top.accent) }
  }
  if (spec.bottom !== undefined) {
    if (!spec.bottom || typeof spec.bottom !== 'object') e('bottom', 'precisa ser um objeto.')
    else { for (const k of Object.keys(spec.bottom)) if (!['type', 'color'].includes(k)) e(`bottom.${k}`, 'campo desconhecido.'); one('bottom.type', spec.bottom.type, (F.bottom || {}).type); hex('bottom.color', spec.bottom.color) }
  }
  if (spec.accessories !== undefined) {
    const A = spec.accessories
    if (!A || typeof A !== 'object') e('accessories', 'precisa ser um objeto.')
    else { for (const k of Object.keys(A)) if (!['pendant', 'glasses', 'earrings'].includes(k)) e(`accessories.${k}`, 'campo desconhecido.'); hex('accessories.pendant', A.pendant); hex('accessories.glasses', A.glasses); if (A.earrings !== undefined && typeof A.earrings !== 'boolean') e('accessories.earrings', 'precisa ser true ou false.') }
  }
  const range = (k, lo, hi) => { const v = spec[k]; if (v !== undefined && (typeof v !== 'number' || v < lo || v > hi)) e(k, `precisa ser número entre ${lo} e ${hi}.`) }
  range('height', 0.6, 1.2); range('build', 0.8, 1.25)
  if (spec.voice !== undefined && !KOKORO_VOICES.includes(spec.voice)) e('voice', `voz "${spec.voice}" não existe.`)
  return errors
}

module.exports = { validateBolaTroca, loadBolaCatalog, ITENS_2D, ADESIVO_RE, validateScenes, assertScenes, loadCatalog, CATALOG_PATH, KOKORO_VOICES, VOICE_MODES, NARRATOR, validateHumanSpec }
