// v72a: cenários bonitos (aba 2D / CODE).
// 1) place_reference: 1 imagem de IA por lugar, só como MODELO (não entra no vídeo) → episodes/<ep>/cenarios/<lugar>-ref.png
// 2) place_review: a Luna olha o still do lugar (e a referência) e diz o que está feio/errado
// 3) biblioteca de cenários prontos: <dados>/biblioteca-cenarios/<id>/ (cenario.json, referencia.png, foto.png) — reaproveita sem gerar nada
const path = require('node:path')
const fs = require('node:fs/promises')
const { spawn } = require('node:child_process')
const FFMPEG = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'

const IMAGE_MODEL = process.env.ARISE_IMAGE_MODEL || 'gpt-image-2.6-flare'
const SAFE = /^[A-Za-z0-9_-]{1,40}$/
const ok = (v, oque) => { if (!SAFE.test(String(v || ''))) throw new Error(`${oque} inválido (use letras, números, - ou _).`); return String(v) }
const existe = f => fs.access(f).then(() => true, () => false)

function createPlaceDesigner({ dataDir, openAIFetch, readOpenAIKey, fetchModel, model = 'gpt-6-luna' }) {
  const libRoot = () => path.join(dataDir(), 'biblioteca-cenarios')
  const chave = async () => { const k = await readOpenAIKey(); if (!k) throw new Error('A chave da OpenAI não está configurada.'); return k }
  const pasta = (engineDir, ep) => path.join(engineDir, 'episodes', ok(ep, 'Episódio'), 'cenarios')
  const lerCenas = async (engineDir, ep) => JSON.parse(await fs.readFile(path.join(engineDir, 'episodes', ok(ep, 'Episódio'), 'scenes.json'), 'utf8'))
  const modelosDe = spec => [...new Set((spec?.pieces || []).filter(p => p && p.type === 'model' && p.model).map(p => String(p.model)))]

  async function reference({ engineDir, episode, place, descricao }) {
    ok(place, 'Lugar')
    const d = String(descricao || '').trim().slice(0, 1200)
    if (d.length < 40) throw new Error('Descreva o lugar com detalhes: o que tem dentro, cores, materiais e luz.')
    const prompt = `Concept art of an EMPTY place for a vertical cartoon short (no people, no characters, no animals, no text, no logos): ${d}. Beautiful, rich and detailed set dressing, full of real objects that belong to this place, appealing colors, warm cinematic lighting, eye-level wide shot with open floor space in the center for characters, stylized 3D animated movie look.`
    const res = await openAIFetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await chave()}` },
      body: JSON.stringify({ model: IMAGE_MODEL, prompt, size: '1024x1536', quality: 'low', n: 1 }), signal: AbortSignal.timeout(240000)
    }, { label: 'Imagem de referência do cenário' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A geração de imagem respondeu ${res.status}.`)
    const b64 = data?.data?.[0]?.b64_json
    if (!b64) throw new Error('A OpenAI não devolveu a imagem.')
    const dir = pasta(engineDir, episode); await fs.mkdir(dir, { recursive: true })
    const arq = path.join(dir, `${place}-ref.png`)
    await fs.writeFile(arq, Buffer.from(b64, 'base64'))
    return { arquivo: path.relative(path.resolve(engineDir, '..', '..'), arq).replace(/\\/g, '/'), note: 'Imagem de MODELO (não entra no vídeo). Mostre ao usuário. Agora liste os objetos que aparecem nela, busque cada um com search_3d_models (em inglês), baixe com fetch_3d_model e monte o lugar em scenes.places copiando cores, objetos e luz. Depois gere o still de 1 tomada desse lugar e chame place_review.' }
  }

  // v72f: aba 2D — FUNDO DESENHADO do lugar (entra no vídeo, atrás dos bonecos). Traço chapado como os bonecos.
  async function background({ engineDir, episode, place, descricao }) {
    ok(place, 'Lugar'); ok(episode, 'Episódio')
    const d = String(descricao || '').trim().slice(0, 1200)
    if (d.length < 40) throw new Error('Descreva o lugar com detalhes: o que tem nele, cores e hora do dia.')
    const prompt = `Flat 2D cartoon BACKGROUND for a vertical animated short, in the style of a children's TV cartoon: thick clean black outlines, simple shapes, flat bright colors with soft cel shading, no gradients noise, no photo realism, no 3D render look. The place: ${d}. EMPTY of people, characters and animals, no text, no logos. Eye-level straight view, horizon line at about 45% of the image height; the lower half is open flat ground/floor (characters will stand there), with the place's objects arranged along the sides and in the back. Rich, appealing, full of details that belong to this place. WIDE HORIZONTAL 3:2 composition: the place stretches sideways, with different interesting details on the left, in the center and on the right (the camera will pan across it); keep the center-bottom open for the character.`
    const res = await openAIFetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await chave()}` },
      body: JSON.stringify({ model: IMAGE_MODEL, prompt, size: '1536x1024', quality: 'low', n: 1 }), signal: AbortSignal.timeout(240000)
    }, { label: 'Fundo desenhado do cenário' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A geração de imagem respondeu ${res.status}.`)
    const b64 = data?.data?.[0]?.b64_json
    if (!b64) throw new Error('A OpenAI não devolveu a imagem.')
    const dir = path.join(engineDir, 'public', 'fundos'); await fs.mkdir(dir, { recursive: true })
    const nome = `${episode}-${place}.png`
    await fs.writeFile(path.join(dir, nome), Buffer.from(b64, 'base64'))
    const fundo = `fundos/${nome}`
    let gravado = false
    try {
      const f = path.join(engineDir, 'episodes', episode, 'scenes.json'); const c = JSON.parse(await fs.readFile(f, 'utf8'))
      c.places = c.places || {}; c.places[place] = { ...(c.places[place] || { base: 'field' }), fundo, pieces: [] }
      await fs.writeFile(f, JSON.stringify(c, null, 2)); gravado = true
    } catch {}
    return { fundo, arquivo: `video-production/animated-shorts/public/${fundo}`, gravadoNoScenes: gravado, note: `Fundo pronto. ${gravado ? '' : `Ponha em scenes.places.${place}: { "base": "field", "fundo": "${fundo}", "pieces": [] }. `}Com fundo, o lugar NÃO usa peças 3D nem objetos 3D: os objetos da história aparecem na MÃO dos personagens ("segura") ou já estão desenhados no fundo. Mostre a imagem ao usuário junto com os stills.` }
  }

  // v72h: ADESIVO = desenho NOVO de um objeto que falta na lista do boneco 2D (ralo, peixe, carro...). PNG transparente no mesmo
  // traço dos bonecos, recortado na borda do objeto. Biblioteca: <dados>/biblioteca-adesivos/<id>.png (+ index.json) — reaproveita grátis.
  const adesivosRoot = () => path.join(dataDir(), 'biblioteca-adesivos')
  const ff = (args, saida = false) => new Promise((res, rej) => {
    const ch = spawn(FFMPEG, ['-loglevel', 'error', '-y', ...args], { windowsHide: true, shell: false }); const out = []; let errTxt = ''
    ch.stdout.on('data', c => out.push(c)); ch.stderr.on('data', c => { errTxt += c })
    ch.once('error', rej); ch.once('close', code => code === 0 ? res(saida ? Buffer.concat(out) : null) : rej(new Error(`ffmpeg: ${errTxt.slice(-300)}`)))
  })
  async function recorta(arq) { // corta a sobra transparente em volta do objeto e limita a 640 px
    const N = 256, a = await ff(['-i', arq, '-vf', `alphaextract,scale=${N}:${N}`, '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'], true)
    let x0 = N, y0 = N, x1 = -1, y1 = -1
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (a[y * N + x] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    if (x1 < 0) throw new Error('A imagem do adesivo saiu vazia.')
    const k = 1024 / N, pad = 6
    const cx = Math.max(0, Math.floor(x0 * k) - pad), cy = Math.max(0, Math.floor(y0 * k) - pad), cw = Math.min(1024 - cx, Math.ceil((x1 - x0 + 1) * k) + 2 * pad), ch = Math.min(1024 - cy, Math.ceil((y1 - y0 + 1) * k) + 2 * pad)
    const tmp = arq.replace(/\.png$/, '-tmp.png')
    await ff(['-i', arq, '-vf', `crop=${cw}:${ch}:${cx}:${cy},scale='min(640,iw)':'min(640,ih)':force_original_aspect_ratio=decrease`, '-pix_fmt', 'rgba', tmp])
    await fs.rename(tmp, arq)
  }
  async function itemList() {
    const idx = JSON.parse(await fs.readFile(path.join(adesivosRoot(), 'index.json'), 'utf8').catch(() => '[]'))
    return { adesivos: idx.map(i => ({ id: i.id, descricao: i.descricao })), note: 'Adesivos já criados (grátis para reaproveitar): use "segura": "adesivo:<id>" (na mão) ou fx { "type": "adesivo", "id": "<id>", "place": "left|center|right" } (no chão da cena). Para um objeto novo: item_2d_create.' }
  }
  async function item2d({ engineDir, id, descricao }) {
    const nome = String(id || '').toLowerCase()
    if (!/^[a-z0-9_-]{1,40}$/.test(nome)) throw new Error('id inválido: use letras minúsculas, números, - ou _ (ex.: "ralo", "peixe_dourado").')
    const lib = path.join(adesivosRoot(), `${nome}.png`)
    const dest = path.join(engineDir, 'public', 'adesivos', `${nome}.png`); await fs.mkdir(path.dirname(dest), { recursive: true })
    const uso = `Use "segura": "adesivo:${nome}" (na mão) ou fx { "type": "adesivo", "id": "${nome}", "place": "left|center|right", "strength": 1 } (no chão da cena).`
    if (await existe(lib)) { await fs.copyFile(lib, dest); return { id: nome, reaproveitado: true, custo: 0, arquivo: `public/adesivos/${nome}.png`, note: `Já estava na biblioteca (grátis). ${uso}` } }
    const d = String(descricao || '').trim().slice(0, 600)
    if (d.length < 8) throw new Error('Descreva o objeto (o que é, cor, forma). Ex.: "ralo redondo de metal no chão, com grade".')
    const base = `ONE single object, isolated sticker for a 2D cartoon short: ${d}. Flat 2D children's TV cartoon style: thick clean black outlines, simple shapes, flat bright colors with soft cel shading, no photo realism, no 3D render. The whole object visible and centered, nothing else: no characters, no hands, no ground, no shadow, no text.`
    const gera = async (extra, transp) => {
      const body = { model: IMAGE_MODEL, prompt: base + extra, size: '1024x1024', quality: 'low', n: 1, ...(transp ? { background: 'transparent', output_format: 'png' } : {}) }
      const res = await openAIFetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await chave()}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(240000) }, { label: 'Adesivo 2D' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { const e = new Error(data?.error?.message || `A geração de imagem respondeu ${res.status}.`); e.status = res.status; throw e }
      const b64 = data?.data?.[0]?.b64_json; if (!b64) throw new Error('A OpenAI não devolveu a imagem.')
      return Buffer.from(b64, 'base64')
    }
    await fs.mkdir(adesivosRoot(), { recursive: true })
    let buf, chroma = false
    try { buf = await gera(' Transparent background.', true) } catch (e) { if (e.status !== 400) throw e; buf = await gera(' Solid pure magenta (#FF00FF) background, flat, no gradient.', false); chroma = true }
    await fs.writeFile(lib, buf)
    if (chroma) { const tmp = lib.replace(/\.png$/, '-k.png'); await ff(['-i', lib, '-vf', 'colorkey=0xFF00FF:0.32:0.08,format=rgba', tmp]); await fs.rename(tmp, lib) }
    await recorta(lib)
    const idxF = path.join(adesivosRoot(), 'index.json'); const idx = JSON.parse(await fs.readFile(idxF, 'utf8').catch(() => '[]'))
    await fs.writeFile(idxF, JSON.stringify([...idx.filter(i => i.id !== nome), { id: nome, descricao: d, criado: new Date().toISOString() }], null, 2))
    await fs.copyFile(lib, dest)
    return { id: nome, reaproveitado: false, custoEstimadoUSD: 0.02, arquivo: `public/adesivos/${nome}.png`, note: `Adesivo criado e guardado na biblioteca. ${uso} Mostre ao usuário junto com a lista do roteiro.` }
  }

  async function review({ engineDir, episode, place, shot }) {
    ok(place, 'Lugar')
    const cenas = await lerCenas(engineDir, episode)
    const doLugar = (cenas.scenes || []).filter(s => s.set === place).map(s => Number(s.shot))
    if (!doLugar.length) throw new Error(`Nenhuma tomada usa o lugar "${place}" no scenes.json.`)
    const alvo = shot !== undefined && shot !== null && shot !== '' ? Number(shot) : doLugar[0]
    const stills = path.join(engineDir, 'out', 'stills', ok(episode, 'Episódio'))
    const nomes = (await fs.readdir(stills).catch(() => [])).filter(n => new RegExp(`^s0*${alvo}(-v\\d+)?\\.png$`, 'i').test(n))
    if (!nomes.length) throw new Error(`Falta o still da tomada ${alvo}. Gere antes: generate_video_stills { episode: "${episode}", shotId: ${alvo} } e espere com get_video_job.`)
    const ver = n => Number((/-v(\d+)/.exec(n) || [0, 1])[1])
    const foto = path.join(stills, nomes.sort((a, b) => ver(b) - ver(a))[0])
    const ref = path.join(pasta(engineDir, episode), `${place}-ref.png`)
    const temRef = await existe(ref)
    const img = async f => ({ type: 'input_image', image_url: `data:image/png;base64,${(await fs.readFile(f)).toString('base64')}`, detail: 'high' })
    const spec = cenas.places?.[place]
    const parts = [{ type: 'input_text', text: `Você é diretor de arte de shorts animados. Avalie o CENÁRIO "${place}" na FOTO 1 (quadro do vídeo; ignore os personagens e a legenda).${temRef ? ' A IMAGEM 2 é a referência que o cenário deve lembrar (objetos, cores, luz).' : ''}\nMontagem atual (scenes.places.${place}):\n${JSON.stringify(spec || {}).slice(0, 6000)}\n\nResponda SÓ em JSON: {"nota": 0-10, "parece": "o que o lugar parece ser de verdade", "bom": true/false (true só se nota >= 7 e parece o lugar certo), "problemas": ["..."], "consertos": ["ação concreta: trocar peça X por objeto 3D real 'termo em inglês', aproximar, mudar cor, tirar..."]}. Seja exigente: lugar vazio, objetos de caixinha/cilindro, escala errada (balcão gigante, fruta minúscula), objeto no chão que devia estar em móvel, cores sem graça ou lugar que parece outro (ex.: mercado parecendo farmácia) = nota baixa.` }, await img(foto)]
    if (temRef) parts.push(await img(ref))
    const res = await openAIFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await chave()}` },
      body: JSON.stringify({ model, reasoning: { effort: 'low' }, store: false, max_output_tokens: 1200, input: [{ role: 'user', content: parts }] }), signal: AbortSignal.timeout(180000)
    }, { label: 'Conferência do cenário' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A conferência respondeu ${res.status}.`)
    const txt = data.output_text || (data.output || []).flatMap(o => o.content || []).map(c => c.text || '').join('')
    let avaliacao = null
    try { avaliacao = JSON.parse(String(txt).replace(/^[^{]*/, '').replace(/[^}]*$/, '')) } catch { avaliacao = { texto: String(txt).slice(0, 2000) } }
    const dir = pasta(engineDir, episode); await fs.mkdir(dir, { recursive: true })
    await fs.copyFile(foto, path.join(dir, `${place}-foto.png`))
    const fotoProjeto = path.relative(path.resolve(engineDir, '..', '..'), path.join(dir, `${place}-foto.png`)).split(path.sep).join('/')
    return { tomada: alvo, foto: fotoProjeto, comReferencia: temRef, avaliacao, note: avaliacao?.bom || Number(avaliacao?.nota) >= 6 ? `Mostre a foto (${fotoProjeto}) ao usuário e pergunte numa linha: "Gostou do cenário?". Com o SIM dele, siga e salve com place_library_save. Se ele pedir mudança, conserte só o que ele pediu.` : 'Conserte UMA vez o que a conferência apontou, gere o still de novo e confira de novo. Depois disso, mostre a foto ao usuário e pergunte se aprova (não faça mais rodadas sozinha).' }
  }

  // v72i: CONFERÊNCIA DAS FOTOS FRASE POR FRASE (aba 2D). A Luna olha a foto REAL de cada tomada com a frase e a lista
  // do roteiro (plano.lista) e diz se dá para VER o que a frase pede (objeto cortado/escondido, efeito fraco, boneco sumido...).
  // Máx. 2 rodadas de conserto por episódio; depois a Miku mostra a folha ao usuário.
  async function scenesReview({ engineDir, episode, tomadas }) {
    const ep = ok(episode, 'Episódio'), epDir = path.join(engineDir, 'episodes', ep)
    const ler = async f => JSON.parse(await fs.readFile(path.join(epDir, f), 'utf8'))
    const cenas = await ler('scenes.json'), plano = await ler('plano.json').catch(() => ({})), shotsRaw = await ler('shots.json').catch(() => [])
    const shots = Array.isArray(shotsRaw) ? shotsRaw : (shotsRaw.shots || [])
    const lista = Array.isArray(plano.lista) ? plano.lista : []
    const todas = (cenas.scenes || []).map(c => Number(c.shot))
    const alvo = Array.isArray(tomadas) && tomadas.length ? tomadas.map(Number).filter(n => todas.includes(n)) : todas
    if (!alvo.length) throw new Error('Nenhuma tomada para conferir.')
    const stills = path.join(engineDir, 'out', 'stills', ep), nomes = await fs.readdir(stills).catch(() => [])
    const ver = n => Number((/-v(\d+)/.exec(n) || [0, 1])[1])
    const regF = path.join(epDir, 'conferencia-cenas.json'), reg = JSON.parse(await fs.readFile(regF, 'utf8').catch(() => '{"rodadas":0}'))
    const parts = [{ type: 'input_text', text: `Você confere um short animado 2D (bonecos desenhados de cabeça redonda num cenário desenhado; a narração conta a história). Para CADA foto abaixo você recebe a frase narrada e a lista do que ela precisa mostrar. Diga se dá para VER claramente na foto o que a frase pede: personagem presente e inteiro (não cortado na borda), objeto na mão visível e reconhecível (não cortado/escondido), efeito visível (chuva, lama, água, brotos...), ação que combina com a frase, expressão que combina (não sorrir em frase triste). Seja justo: estilo simples é proposital. "ok": true quando um espectador ENTENDE a frase olhando a foto, mesmo com detalhe imperfeito (ponha o detalhe em "falta" e mantenha ok true). "ok": false SÓ quando falta o principal: personagem ausente ou cortado, objeto/efeito principal da frase invisível ou irreconhecível, ou expressão oposta à frase.\nResponda SÓ em JSON: {"tomadas":[{"tomada":N,"ok":true/false,"ve":"o que aparece de fato","falta":["..."],"conserto":"mudança concreta no scenes.json (ex.: camera medium em vez de close; segura na mao esquerda; fx lama strength 2; tirar o 2º ator)"}],"resumo":"..."}` }]
    const faltaFoto = []
    for (const n of alvo) {
      const f = nomes.filter(x => new RegExp(`^s0*${n}(-v\\d+)?\\.png$`, 'i').test(x)).sort((a, b) => ver(b) - ver(a))[0]
      if (!f) { faltaFoto.push(n); continue }
      const jpg = await ff(['-i', path.join(stills, f), '-vf', 'scale=432:-2', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '4', 'pipe:1'], true)
      const frase = String((shots.find(x => Number(x.id) === n) || {}).text || '')
      const precisa = ((lista.find(x => Number(x && x.tomada) === n) || {}).precisa || []).map(x => `${x.o} (${x.usa})`).join('; ')
      const cena = (cenas.scenes || []).find(c => Number(c.shot) === n) || {}
      const trocas = (cena.actors || []).flatMap(x => (x.then || []).map(c => `${x.who} em ${c.at ?? 0}s: ${Object.entries(c).filter(([k]) => k !== 'at').map(([k, v]) => `${k}=${v}`).join(', ')}`)).concat((cena.fx || []).filter(f => (f.at ?? 0) > 1).map(f => `efeito ${f.type} começa em ${f.at}s`))
      parts.push({ type: 'input_text', text: `TOMADA ${n} (${cena.camera?.shot === 'close' ? 'CLOSE: corpo cortado é normal, só o rosto e o objeto da mão precisam aparecer' : 'plano ' + (cena.camera?.shot || 'medium')}) — frase: "${frase}"${precisa ? ` — precisa mostrar: ${precisa}` : ''}${trocas.length ? ` — a foto é do COMEÇO da tomada; depois acontece: ${trocas.join('; ')} (não reprove pelo que só aparece depois)` : ''}` }, { type: 'input_image', image_url: `data:image/jpeg;base64,${jpg.toString('base64')}`, detail: 'high' })
    }
    if (faltaFoto.length) throw new Error(`Faltam as fotos das tomadas ${faltaFoto.join(', ')}. Gere antes com generate_video_stills e espere com get_video_job.`)
    const res = await openAIFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await chave()}` },
      body: JSON.stringify({ model, reasoning: { effort: 'low' }, store: false, max_output_tokens: 4000, input: [{ role: 'user', content: parts }] }), signal: AbortSignal.timeout(240000)
    }, { label: 'Conferência das cenas' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A conferência respondeu ${res.status}.`)
    const txt = data.output_text || (data.output || []).flatMap(o => o.content || []).map(c => c.text || '').join('')
    let r = null
    try { r = JSON.parse(String(txt).replace(/^[^{]*/, '').replace(/[^}]*$/, '')) } catch { r = { texto: String(txt).slice(0, 3000) } }
    const reprovadas = (r.tomadas || []).filter(t => t && t.ok === false).map(t => Number(t.tomada))
    reg.rodadas = (Array.isArray(tomadas) && tomadas.length ? Number(reg.rodadas || 0) : 0) + 1; // conferir TODAS recomeça a contagem; reg.ultima = { quando: new Date().toISOString(), tomadas: alvo, reprovadas }
    await fs.writeFile(regF, JSON.stringify(reg, null, 2))
    const fim = reg.rodadas >= 3
    return { rodada: reg.rodadas, conferidas: alvo, reprovadas, avaliacao: r, note: !reprovadas.length ? 'Todas as tomadas mostram o que a frase pede. MODO DIRETO: NÃO pare — chame approve_video_stills e siga para voz/som/render até o vídeo pronto; mostre a folha de fotos só no fim, junto com o vídeo.' : fim ? `Já foram ${reg.rodadas - 1} rodadas de conserto: NÃO conserte mais. MODO DIRETO: NÃO pare — chame approve_video_stills e siga para voz/som/render até o vídeo pronto; no fim, junto com o vídeo, diga em 1 linha o que ainda pode estar fraco (tomadas ${reprovadas.join(', ')}).` : `Conserte no scenes.json SÓ as tomadas ${reprovadas.join(', ')} (use o "conserto" de cada uma; mantenha plano.lista igual ao que a cena faz), gere de novo SÓ essas fotos numa chamada só (generate_video_stills com shotIds: [${reprovadas.join(', ')}]) e espere com get_video_job e chame scenes_check { episode, tomadas: [${reprovadas.join(', ')}] }.` }
  }

  async function libList() {
    await fs.mkdir(libRoot(), { recursive: true })
    const out = []
    for (const id of await fs.readdir(libRoot())) {
      try { const c = JSON.parse(await fs.readFile(path.join(libRoot(), id, 'cenario.json'), 'utf8')); out.push({ id, nome: c.nome, tags: c.tags, base: c.spec?.base, modelos: c.modelos, temFoto: await existe(path.join(libRoot(), id, 'foto.png')), criado: c.criado }) } catch {}
    }
    return { cenarios: out.sort((a, b) => (b.criado || 0) - (a.criado || 0)), note: out.length ? 'Se algum combina com o lugar da história, use place_library_use (não gera imagem nem monta de novo).' : 'Biblioteca vazia.' }
  }

  async function libSave({ engineDir, episode, place, nome, tags }) {
    ok(place, 'Lugar')
    const spec = (await lerCenas(engineDir, episode)).places?.[place]
    if (!spec) throw new Error(`O lugar "${place}" não existe em scenes.places.`)
    const id = String(nome || place).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || place
    const d = path.join(libRoot(), id)
    if (await existe(path.join(d, 'cenario.json'))) await fs.copyFile(path.join(d, 'cenario.json'), path.join(d, 'cenario-anterior.json'))
    await fs.mkdir(d, { recursive: true })
    const p = pasta(engineDir, episode)
    for (const [de, para] of [[`${place}-ref.png`, 'referencia.png'], [`${place}-foto.png`, 'foto.png']]) if (await existe(path.join(p, de))) await fs.copyFile(path.join(p, de), path.join(d, para))
    if (spec.fundo && await existe(path.join(engineDir, 'public', spec.fundo))) await fs.copyFile(path.join(engineDir, 'public', spec.fundo), path.join(d, 'fundo.png')) // v72f
    await fs.writeFile(path.join(d, 'cenario.json'), JSON.stringify({ id, nome: String(nome || place).slice(0, 60), tags: (Array.isArray(tags) ? tags : []).map(String).slice(0, 12), spec, modelos: modelosDe(spec), criado: Date.now() }, null, 2))
    return { id, salvo: true, modelos: modelosDe(spec).length }
  }

  async function libUse({ projectId, engineDir, episode, id, as, writeScenes }) {
    ok(id, 'Cenário'); const nomeLugar = ok(as || id.replace(/-/g, '_'), 'Lugar')
    const c = JSON.parse(await fs.readFile(path.join(libRoot(), id, 'cenario.json'), 'utf8'))
    const baixados = []
    for (const m of c.modelos || []) { try { await fetchModel(projectId, m); baixados.push(m) } catch (e) { if (!/não encontrado|invalid|inválido/i.test(e.message)) throw e } }
    const cenas = await lerCenas(engineDir, episode)
    let spec = c.spec
    if (spec?.fundo && await existe(path.join(libRoot(), id, 'fundo.png'))) { // v72f: fundo desenhado vai junto
      const nome = `${ok(episode, 'Episódio')}-${nomeLugar}.png`; await fs.mkdir(path.join(engineDir, 'public', 'fundos'), { recursive: true })
      await fs.copyFile(path.join(libRoot(), id, 'fundo.png'), path.join(engineDir, 'public', 'fundos', nome)); spec = { ...spec, fundo: `fundos/${nome}` }
    }
    cenas.places = { ...(cenas.places || {}), [nomeLugar]: spec }
    await writeScenes(episode, JSON.stringify(cenas, null, 2))
    const p = pasta(engineDir, episode); await fs.mkdir(p, { recursive: true })
    if (await existe(path.join(libRoot(), id, 'referencia.png'))) await fs.copyFile(path.join(libRoot(), id, 'referencia.png'), path.join(p, `${nomeLugar}-ref.png`))
    const pecas = [...new Set((c.spec?.pieces || []).map(x => x.type))]
    return { lugar: nomeLugar, objetos: baixados, planoLocal: { id: nomeLugar, base: c.spec?.base, pecas }, note: `Pronto: scenes.places.${nomeLugar} veio da biblioteca. Ponha planoLocal em plano.json → cenario.locais (com a descrição da história). Use "set": "${nomeLugar}" nas cenas desse lugar (marcas: ${Object.keys(c.spec?.marks || {}).join(', ') || 'as padrão'}).` }
  }

  return { reference, background, review, libList, libSave, libUse, item2d, itemList, scenesReview }
}

module.exports = { createPlaceDesigner }
