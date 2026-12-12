'use strict'

// v8.1 (v70w): biblioteca de objetos 3D grátis (Poly Haven, licença CC0) para a aba CODE.
// A Miku procura (search) e baixa (fetch) um objeto quando ele não existe no catálogo.
// Os arquivos ficam numa pasta compartilhada (baixa uma vez só) e são copiados para o
// projeto em public/models/extra/<id>/ — pasta que a atualização do motor não toca.
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

const API = 'https://api.polyhaven.com'
const ID = /^[A-Za-z0-9_]{2,80}$/
const ALLOWED_HOSTS = new Set(['dl.polyhaven.org', 'api.polyhaven.com', 'cdn.polyhaven.com', 'static.poly.pizza', 'sketchfab-prod-media.s3.amazonaws.com'])
// v8.3 (v70y): Poly Pizza (milhares de objetos low-poly CC0/CC-BY) com a chave grátis do usuário; ids viram pp_<ID>
const PP_API = 'https://api.poly.pizza/v1.1'
const PP_ID = /^pp_[A-Za-z0-9_]{4,40}$/
// Sketchfab: busca aberta; download com o token do usuário; só CC0 e CC Attribution, sem animação; ids sf_<uid>
const SF_API = 'https://api.sketchfab.com/v3'
const SF_ID = /^sf_[a-f0-9]{32}$/
const SF_LICENSES = new Set(['CC0 Public Domain', 'CC Attribution'])
const EXT_ID = id => PP_ID.test(id) || SF_ID.test(id)
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'um', 'uma', 'the', 'of', 'and', 'with', 'para', 'em', 'no', 'na'])
const MAX_MODEL_BYTES = 40 * 1024 * 1024
// objetos que já vêm no kit (public/models/ph)
const KIT_MODELS = new Set(['boulder_01', 'namaqualand_boulder_02', 'rock_09', 'wooden_barrels_01', 'wooden_crate_01', 'wooden_lantern_01', 'vintage_oil_lamp', 'wooden_bucket_01', 'wooden_ladder', 'dead_tree_trunk', 'quiver_tree_01', 'wooden_stool_01', 'vintage_grandfather_clock_01', 'wooden_bookshelf_worn', 'wooden_axe'])

function createModelLibrary({ libIndexFile, cacheDirectory, getPolyPizzaKey = async () => '', getSketchfabKey = async () => '', fetchImpl = globalThis.fetch, ffmpeg = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg' }) {
  let listCache = null

  async function getJson(url) {
    const res = await fetchImpl(url, { headers: { 'User-Agent': 'arise-code-model-library' }, signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`A biblioteca de objetos respondeu ${res.status}.`)
    return res.json()
  }

  async function catalog() {
    if (listCache && Date.now() - listCache.at < 6 * 3600 * 1000) return listCache.data
    const file = path.join(cacheDirectory, 'polyhaven-modelos.json')
    try {
      const saved = JSON.parse(await fs.readFile(file, 'utf8'))
      if (Date.now() - saved.at < 7 * 24 * 3600 * 1000) { listCache = saved; return saved.data }
    } catch {}
    let data
    try { data = await getJson(`${API}/assets?t=models`) } catch (error) {
      try { const saved = JSON.parse(await fs.readFile(file, 'utf8')); listCache = saved; return saved.data } catch {}
      throw new Error(`Não consegui abrir a biblioteca de objetos (sem internet?): ${error.message}`)
    }
    listCache = { at: Date.now(), data }
    await fs.mkdir(cacheDirectory, { recursive: true })
    await fs.writeFile(file, JSON.stringify(listCache), 'utf8').catch(() => {})
    return data
  }

  async function isDownloaded(id) {
    return fs.stat(path.join(cacheDirectory, id, `${id}.gltf`)).then(s => s.isFile()).catch(() => false)
  }

  async function ppJson(part) {
    const key = await Promise.resolve(getPolyPizzaKey()).catch(() => '')
    if (!key) return null
    const res = await fetchImpl(`${PP_API}${part}`, { headers: { 'x-auth-token': key, 'User-Agent': 'arise-code-model-library' }, signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`O Poly Pizza respondeu ${res.status}.`)
    return res.json()
  }
  // só objetos parados (os "animados" têm esqueleto e saem gigantes) e de licença livre (CC0 ou CC-BY)
  function ppItem(r) {
    const lic = String(r?.Licence || '')
    if (!r || r.Animated || !/^(CC0|CC-BY \d)/i.test(lic) || !/^[A-Za-z0-9_]{4,40}$/.test(String(r.ID))) return null
    return { id: `pp_${r.ID}`, name: r.Title, tags: (r.Tags || []).slice(0, 8), fonte: 'Poly Pizza', licenca: lic, ...(/^CC-BY/i.test(lic) ? { credit: r.Attribution } : {}) }
  }
  function sfItem(r) {
    const lic = r?.license?.label || ''
    const glb = r?.archives?.glb?.size || 0
    if (!r || !/^[a-f0-9]{32}$/.test(String(r.uid)) || !SF_LICENSES.has(lic) || r.animationCount > 0 || (r.faceCount || 0) > 150000 || glb > MAX_MODEL_BYTES) return null
    const autor = r.user?.username || ''
    return { id: `sf_${r.uid}`, name: r.name, tags: (r.tags || []).map(t => t.name).slice(0, 8), fonte: 'Sketchfab', licenca: lic === 'CC0 Public Domain' ? 'CC0' : 'CC-BY 4.0', autor,
      ...(lic === 'CC Attribution' ? { credit: `"${r.name}" by ${autor} (https://sketchfab.com/3d-models/${r.uid}), licensed under CC-BY 4.0` } : {}) }
  }
  async function sfSearch(words) {
    const key = await Promise.resolve(getSketchfabKey()).catch(() => '')
    if (!key) return []
    const res = await fetchImpl(`${SF_API}/search?type=models&downloadable=true&count=24&q=${encodeURIComponent(words.join(' '))}`, { headers: { 'User-Agent': 'arise-code-model-library' }, signal: AbortSignal.timeout(30000) })
    if (!res.ok) return []
    return ((await res.json()).results || []).map(sfItem).filter(Boolean)
  }
  const exists = f => fs.stat(f).then(s => s.isFile()).catch(() => false)

  // v8.2: acervo fixo do kit (public/models/lib/index.json) — sem internet, entra primeiro na busca
  async function localItems() {
    if (!libIndexFile) return []
    try { return JSON.parse(await fs.readFile(libIndexFile, 'utf8')).items || [] } catch { return [] }
  }

  /** Procura objetos por palavras em inglês (nome, tags, categorias). */
  async function search(query, limit = 8) {
    const words = String(query || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w))
    if (!words.length) throw new Error('Diga o que procurar, em inglês (ex.: "radio", "wooden chair", "ship wheel").')
    const local = []
    for (const it of await localItems()) {
      const hay = [it.id, it.name, ...(it.tags || [])].join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      const score = words.reduce((n, w) => n + (hay.includes(w.replace(/s$/, '')) ? 1 : 0), 0)
      if (score) local.push({ id: it.id, name: it.name, tags: (it.tags || []).slice(0, 8), noKit: true, baixado: true, ...(it.credit ? { credit: it.credit } : {}), score })
    }
    local.sort((a, b) => b.score - a.score)
    let data, failure = null
    try { data = await catalog() } catch (error) { data = {}; failure = error }
    const pp = []
    try {
      const found = await ppJson(`/search/${encodeURIComponent(words.join(' '))}?Limit=12`)
      for (const r of found?.results || []) { const it = ppItem(r); if (it) pp.push({ ...it, baixado: await exists(path.join(cacheDirectory, it.id, `${it.id}.glb`)) }) }
    } catch {}
    const sf = []
    try { for (const it of await sfSearch(words)) sf.push({ ...it, baixado: await exists(path.join(cacheDirectory, it.id, `${it.id}.glb`)) }) } catch {}
    if (failure && !local.length && !pp.length && !sf.length) throw failure
    const scored = []
    for (const [id, a] of Object.entries(data)) {
      const name = String(a.name || '').toLowerCase()
      const tags = (a.tags || []).map(t => String(t).toLowerCase())
      const cats = (a.categories || []).map(t => String(t).toLowerCase())
      let score = 0
      for (const w of words) {
        const stem = w.replace(/s$/, '')
        if (id.split('_').includes(w) || id.split('_').includes(stem)) score += 5
        else if (id.includes(stem)) score += 3
        if (name.includes(stem)) score += 3
        if (tags.some(t => t === w || t === stem)) score += 2
        else if (tags.some(t => t.includes(stem))) score += 1
        if (cats.some(c => c.includes(stem))) score += 1
      }
      if (score > 0) scored.push({ id, score, name: a.name, tags: (a.tags || []).slice(0, 8), categories: (a.categories || []).filter(c => !c.startsWith('collection')).slice(0, 4) })
    }
    scored.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id))
    const results = []
    for (const r of scored.slice(0, Math.max(1, Math.min(20, limit)))) {
      results.push({ id: r.id, name: r.name, tags: r.tags, categories: r.categories, noKit: KIT_MODELS.has(r.id), baixado: KIT_MODELS.has(r.id) || await isDownloaded(r.id) })
    }
    results.unshift(...local.map(({ score, ...r }) => r))
    results.push(...pp.slice(0, 6), ...sf.slice(0, 5))
    return {
      query: String(query), count: results.length, results,
      note: results.length
        ? 'Escolha o id que combina com a cena e chame fetch_3d_model (objetos com noKit=true já estão no kit). Depois use no scenes.json: { "type": "model", "model": "<id>" } (ids pp_ e sf_ também pedem "size"). Objeto com "credit": mostre o crédito ao usuário na entrega.'
        : 'Nada encontrado. Tente outra palavra em inglês (sinônimo). Se continuar sem nada, NÃO troque por um objeto sem relação: pergunte ao usuário o que prefere.'
    }
  }

  function safeUrl(u) {
    const url = new URL(u)
    if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) throw new Error(`Endereço de download não permitido: ${url.hostname}`)
    return url.toString()
  }
  function safeInclude(rel) {
    const norm = String(rel).replace(/\\/g, '/')
    if (!norm || norm.startsWith('/') || norm.split('/').some(p => p === '..' || p === '') || !/^[a-zA-Z0-9_./-]+$/.test(norm)) throw new Error(`Arquivo do modelo com caminho inválido: ${rel}`)
    return norm
  }
  async function download(url, dest) {
    const res = await fetchImpl(safeUrl(url), { signal: AbortSignal.timeout(120000) })
    if (!res.ok) throw new Error(`Download falhou (${res.status}).`)
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > MAX_MODEL_BYTES) throw new Error('O objeto é pesado demais. Escolha outro.')
    await fs.mkdir(path.dirname(dest), { recursive: true })
    await fs.writeFile(dest, buf)
    return buf.length
  }
  // reduz as texturas para 512 px (o objeto aparece pequeno no vídeo vertical); se o ffmpeg falhar, mantém a original
  function shrink(file) {
    return new Promise(resolve => {
      const tmp = file.replace(/(\.[a-z]+)$/i, '.small$1')
      const child = spawn(ffmpeg, ['-loglevel', 'error', '-y', '-i', file, '-vf', "scale='min(512,iw)':-1", '-q:v', '4', tmp], { windowsHide: true, shell: false })
      child.on('error', () => resolve(false))
      child.on('close', async code => {
        if (code === 0) { try { await fs.rename(tmp, file); return resolve(true) } catch {} }
        await fs.rm(tmp, { force: true }).catch(() => {})
        resolve(false)
      })
    })
  }
  // altura aproximada (metros) pelos limites das malhas do glTF
  async function measure(gltfFile) {
    try {
      const g = JSON.parse(await fs.readFile(gltfFile, 'utf8'))
      let h = 0, w = 0
      for (const mesh of g.meshes || []) for (const prim of mesh.primitives || []) {
        const acc = g.accessors?.[prim.attributes?.POSITION]
        if (acc?.min && acc?.max) { h = Math.max(h, acc.max[1] - acc.min[1]); w = Math.max(w, acc.max[0] - acc.min[0], acc.max[2] - acc.min[2]) }
      }
      return { alturaMetros: Math.round(h * 100) / 100, larguraMetros: Math.round(w * 100) / 100 }
    } catch { return {} }
  }

  async function ensureCached(id) {
    const folder = path.join(cacheDirectory, id)
    const main = path.join(folder, `${id}.gltf`)
    if (await isDownloaded(id)) return { folder, main, fromCache: true }
    const files = await getJson(`${API}/files/${id}`)
    const res = files?.gltf?.['1k']?.gltf || files?.gltf?.['2k']?.gltf
    if (!res?.url) throw new Error(`O objeto "${id}" não tem versão para o motor (glTF).`)
    const includes = Object.entries(res.include || {})
    const total = (res.size || 0) + includes.reduce((n, [, e]) => n + (e.size || 0), 0)
    if (total > MAX_MODEL_BYTES) throw new Error(`O objeto "${id}" é pesado demais (${Math.round(total / 1e6)} MB). Escolha outro.`)
    const tmpFolder = `${folder}.baixando`
    await fs.rm(tmpFolder, { recursive: true, force: true })
    try {
      await download(res.url, path.join(tmpFolder, `${id}.gltf`))
      for (const [rel, e] of includes) {
        const safe = safeInclude(rel)
        const dest = path.join(tmpFolder, ...safe.split('/'))
        await download(e.url, dest)
        if (/\.(jpe?g|png)$/i.test(safe)) await shrink(dest)
      }
      await fs.writeFile(path.join(tmpFolder, 'CREDITS.md'), `${id}: Poly Haven (polyhaven.com), licença CC0 (domínio público).\n`, 'utf8')
      await fs.rm(folder, { recursive: true, force: true })
      await fs.rename(tmpFolder, folder)
    } catch (error) {
      await fs.rm(tmpFolder, { recursive: true, force: true }).catch(() => {})
      throw error
    }
    return { folder, main, fromCache: false }
  }

  /** Baixa (ou reaproveita) o objeto e coloca no projeto: <engineDir>/public/models/extra/<id>/. */
  async function fetchModel(engineDir, idRaw) {
    let id = String(idRaw || '').trim()
    if (!ID.test(id)) throw new Error('Id inválido. Use o id devolvido por search_3d_models (ex.: "vintage_radio").')
    if (KIT_MODELS.has(id) || id.startsWith('lib_')) return { id, ready: true, noKit: true, note: `"${id}" já vem no kit. Use { "type": "model", "model": "${id}" }.` }
    if (PP_ID.test(id)) return fetchPolyPizza(engineDir, id)
    if (SF_ID.test(id)) return fetchSketchfab(engineDir, id)
    const data = await catalog()
    if (!data[id]) id = Object.keys(data).find(k => k.toLowerCase() === id.toLowerCase()) || id
    if (!data[id]) throw new Error(`"${id}" não existe na biblioteca. Procure antes com search_3d_models.`)
    const cached = await ensureCached(id)
    const target = path.join(engineDir, 'public', 'models', 'extra', id)
    await fs.rm(target, { recursive: true, force: true })
    await fs.cp(cached.folder, target, { recursive: true })
    const size = await measure(cached.main)
    return { id, ready: true, name: data[id].name, ...size, baixadoAgora: !cached.fromCache, uso: { type: 'model', model: id }, note: `Pronto. No scenes.json use { "type": "model", "model": "${id}" }. O tamanho já é o real (metros); um boneco tem ~1,7 m. Use "scale" só para ajustar e "turn" para girar.` }
  }

  async function fetchPolyPizza(engineDir, id) {
    return fetchGlb(engineDir, id, async () => {
      const r = await ppJson(`/model/${id.slice(3)}`)
      if (!r) throw new Error('Falta a chave do Poly Pizza no app (POLYPIZZA_API_KEY no .env; importe o .env de novo).')
      const it = ppItem(r)
      if (!it) throw new Error(`"${id}" não serve (objeto animado ou licença que não é livre). Escolha outro da busca.`)
      return { url: r.Download, meta: { name: it.name, licenca: it.licenca, autor: r.Creator?.Username || '', origem: `https://poly.pizza/m/${r.ID}`, ...(it.credit ? { credit: it.credit } : {}) } }
    })
  }
  async function fetchSketchfab(engineDir, id) {
    return fetchGlb(engineDir, id, async () => {
      const key = await Promise.resolve(getSketchfabKey()).catch(() => '')
      if (!key) throw new Error('Falta o token do Sketchfab no app (SKETCHFAB_API_TOKEN no .env; importe o .env de novo).')
      const uid = id.slice(3)
      const info = await getJson(`${SF_API}/models/${uid}`)
      const it = sfItem({ ...info, archives: info.archives || {} })
      if (!it) throw new Error(`"${id}" não serve (animado, pesado demais ou licença que não é livre). Escolha outro da busca.`)
      const res = await fetchImpl(`${SF_API}/models/${uid}/download`, { headers: { Authorization: `Token ${key}` }, signal: AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`O Sketchfab recusou o download (${res.status}).`)
      const links = await res.json()
      if (!links?.glb?.url) throw new Error(`"${id}" não tem versão .glb. Escolha outro.`)
      return { url: links.glb.url, meta: { name: it.name, licenca: it.licenca, autor: it.autor, origem: `https://sketchfab.com/3d-models/${uid}`, ...(it.credit ? { credit: it.credit } : {}) } }
    })
  }
  async function fetchGlb(engineDir, id, resolve) {
    const folder = path.join(cacheDirectory, id)
    const main = path.join(folder, `${id}.glb`)
    const fromCache = await exists(main)
    if (!fromCache) {
      const { url, meta: m } = await resolve()
      const tmpFolder = `${folder}.baixando`
      await fs.rm(tmpFolder, { recursive: true, force: true })
      try {
        await download(url, path.join(tmpFolder, `${id}.glb`))
        await fs.writeFile(path.join(tmpFolder, 'meta.json'), JSON.stringify(m, null, 2), 'utf8')
        await fs.writeFile(path.join(tmpFolder, 'CREDITS.md'), `${id}: ${m.credit || m.name + ' — ' + m.autor + ', ' + m.origem} (${m.licenca}).\n`, 'utf8')
        await fs.rm(folder, { recursive: true, force: true })
        await fs.rename(tmpFolder, folder)
      } catch (error) { await fs.rm(tmpFolder, { recursive: true, force: true }).catch(() => {}); throw error }
    }
    let meta = {}
    try { meta = JSON.parse(await fs.readFile(path.join(folder, 'meta.json'), 'utf8')) } catch {}
    const target = path.join(engineDir, 'public', 'models', 'extra', id)
    await fs.rm(target, { recursive: true, force: true })
    await fs.cp(folder, target, { recursive: true })
    return { id, ready: true, name: meta.name, licenca: meta.licenca, ...(meta.credit ? { credit: meta.credit } : {}), baixadoAgora: !fromCache, uso: { type: 'model', model: id, size: '<metros>' },
      note: `Pronto. No scenes.json use { "type": "model", "model": "${id}", "size": <maior medida REAL do objeto em metros: tanque 7, carro 4.5, cavalo 2.4, cadeira 1> } — "size" é obrigatório (o arquivo baixado não traz o tamanho real). "turn" gira.${meta.credit ? ' Licença CC-BY: na entrega mostre ao usuário o crédito: ' + meta.credit : ''}` }
  }

  /** ids de objetos usados no scenes.json que ainda não estão no projeto (para a gravação recusar com explicação). */
  async function missingInProject(engineDir, scenes) {
    const ids = new Set()
    for (const sc of scenes?.scenes || []) for (const p of sc.props || []) if (p && p.type === 'model' && typeof p.model === 'string') ids.add(p.model)
    const missing = []
    for (const id of ids) {
      if (KIT_MODELS.has(id) || id.startsWith('lib_')) continue
      const ok = await exists(path.join(engineDir, 'public', 'models', 'extra', id, `${id}.${EXT_ID(id) ? 'glb' : 'gltf'}`))
      if (!ok) missing.push(id)
    }
    return missing
  }

  return { search, fetchModel, missingInProject }
}

module.exports = { createModelLibrary, KIT_MODELS }
