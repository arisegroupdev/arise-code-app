'use strict'
// v7: aba CURTAS — personagens canônicos (pasta curtas/canonicos/<id>) e revisão dentro do app.
// A Miku monta uma folha de candidatas numeradas a partir de uma pasta de fotos, o usuário escolhe os números
// no chat e a folha canônica final é gerada com as escolhidas.
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { createCurtasRender } = require('./curtas-render.cjs')
const SFX_LIB = require('./curtas-sfx.cjs')
const { CAMERAS, TRANSICOES, camOf, trOf } = require('./curtas-render.cjs')
const AUDIO_RX = /\.(wav|mp3|ogg|m4a|flac)$/i

const IMG_RX = /\.(png|jpe?g|webp)$/i
const slug = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'personagem'
const ff = (args) => new Promise((resolve, reject) => { const ch = spawn('ffmpeg', args, { windowsHide: true }); let err = ''; ch.stderr.on('data', c => { err += c }); ch.once('error', reject); ch.once('close', c => c === 0 ? resolve() : reject(new Error(`ffmpeg falhou: ${err.slice(-400)}`))) })
const fontFile = () => process.platform === 'win32' ? 'C\\:/Windows/Fonts/arialbd.ttf' : '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

// folha em grade: cada imagem numa célula com o número (ou rótulo) no canto
async function makeSheet(files, labels, out, { cellW = 300, cellH = 450, cols = 6, bg = '0xEEEAE2' } = {}) {
  const n = files.length
  if (!n) throw new Error('Nenhuma imagem para montar a folha.')
  const args = ['-hide_banner', '-loglevel', 'error', '-y']
  for (const f of files) args.push('-i', f)
  const parts = []
  files.forEach((_, i) => {
    const lab = String(labels[i]).replace(/[':\\]/g, ' ')
    parts.push(`[${i}:v]scale=${cellW}:${cellH}:force_original_aspect_ratio=decrease,pad=${cellW}:${cellH}:(ow-iw)/2:(oh-ih)/2:color=${bg},drawbox=x=0:y=0:w=${Math.max(56, lab.length * 17 + 20)}:h=44:color=0xFF8C28@1:t=fill,drawtext=fontfile='${fontFile()}':text='${lab}':x=10:y=8:fontsize=28:fontcolor=black[c${i}]`)
  })
  const rows = Math.ceil(n / cols)
  const layout = files.map((_, i) => `${(i % cols) * cellW}_${Math.floor(i / cols) * cellH}`).join('|')
  if (n === 1) parts.push(`[c0]pad=${cellW}:${cellH}[out]`)
  else parts.push(`${files.map((_, i) => `[c${i}]`).join('')}xstack=inputs=${n}:layout=${layout}:fill=${bg}[st];[st]pad=${Math.min(n, cols) * cellW}:${rows * cellH}:0:0:color=${bg}[out]`)
  args.push('-filter_complex', parts.join(';'), '-map', '[out]', '-frames:v', '1', out)
  await fs.mkdir(path.dirname(out), { recursive: true })
  await ff(args)
  return out
}

function createCurtasTools({ canonRoot, projectRootFor, openAIFetch = null, readOpenAIKey = null, emit = () => {}, onRendered = null, voiceClone = null }) {
  const jobs = new Map()
  async function show(projectId, src, name) {
    const root = await projectRootFor(projectId)
    const rel = path.join('media', 'curtas', name)
    await fs.mkdir(path.join(root, 'media', 'curtas'), { recursive: true })
    await fs.copyFile(src, path.join(root, rel))
    return rel.replace(/\\/g, '/')
  }
  async function listCanons() {
    const out = []
    for (const id of await fs.readdir(canonRoot).catch(() => [])) {
      try { const j = JSON.parse(await fs.readFile(path.join(canonRoot, id, `${id}.json`), 'utf8')); out.push({ id, nome: j.nome || id, aprovado: j.aprovado === true, tracos: j.tracos || [], roupa: j.roupa || '', referencias: (j.referencias || []).length, folha: j.folha ? path.join(canonRoot, id, j.folha) : null }) } catch {}
    }
    return { pasta: canonRoot, canonicos: out }
  }
  async function candidates({ projectId, pasta, nome }) {
    const src = path.resolve(String(pasta || ''))
    const st = await fs.stat(src).catch(() => null)
    if (!st?.isDirectory()) throw new Error(`Pasta não encontrada: ${pasta}`)
    const id = slug(nome)
    const dir = path.join(canonRoot, id, 'candidatas')
    await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir, { recursive: true })
    const files = (await fs.readdir(src)).filter(f => IMG_RX.test(f)).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true })).slice(0, 40)
    if (!files.length) throw new Error('A pasta não tem imagens PNG/JPG/WebP.')
    const copied = []
    for (const [i, f] of files.entries()) { const dst = path.join(dir, `${String(i + 1).padStart(2, '0')}${path.extname(f).toLowerCase()}`); await fs.copyFile(path.join(src, f), dst); copied.push(dst) }
    const sheet = await makeSheet(copied, copied.map((_, i) => String(i + 1)), path.join(dir, 'folha-candidatas.png'), { cols: Math.min(8, copied.length) })
    const shown = await show(projectId, sheet, `candidatas-${id}.png`)
    return { id, nome, total: copied.length, mostrar: shown, originais: files.map((f, i) => `${i + 1} = ${f}`), note: `Mostre a imagem ao usuário com ![Candidatas de ${nome}](${shown}) numa linha própria e peça os números que ficam (e qual é o rosto principal). Sugira os melhores: rosto de frente nítido, perfil, corpo inteiro; evite óculos escuros, rosto pequeno, marca d'água.` }
  }
  async function save({ projectId, id, nome, escolhidas, principal, tracos = [], roupa = '' }) {
    const cid = slug(id || nome)
    const dir = path.join(canonRoot, cid)
    const cand = path.join(dir, 'candidatas')
    const all = (await fs.readdir(cand).catch(() => [])).filter(f => IMG_RX.test(f) && !f.startsWith('folha'))
    const pick = (n) => all.find(f => Number(path.parse(f).name) === Number(n))
    const nums = [...new Set((escolhidas || []).map(Number).filter(Boolean))]
    if (!nums.length) throw new Error('Informe os números escolhidos pelo usuário.')
    const refDir = path.join(dir, 'referencias')
    await fs.rm(refDir, { recursive: true, force: true }); await fs.mkdir(refDir, { recursive: true })
    const refs = []
    const order = principal ? [Number(principal), ...nums.filter(n => n !== Number(principal))] : nums
    for (const n of order) { const f = pick(n); if (!f) throw new Error(`A imagem ${n} não existe nas candidatas.`); const name = `${n === Number(principal) ? 'principal' : 'ref'}-${String(n).padStart(2, '0')}${path.extname(f)}`; await fs.copyFile(path.join(cand, f), path.join(refDir, name)); refs.push(name) }
    const folha = await makeSheet(refs.map(r => path.join(refDir, r)), refs.map(r => r.startsWith('principal') ? 'PRINCIPAL' : r.match(/\d+/)[0]), path.join(dir, 'folha-canonica.png'), { cols: Math.min(5, refs.length), cellW: 360, cellH: 540 })
    const data = { schemaVersion: 1, id: cid, nome: nome || cid, aprovado: true, tracos: (tracos || []).map(String).slice(0, 12), roupa: String(roupa || 'muda por história (definida no roteiro)'), referencia_principal: `referencias/${refs[0]}`, folha: 'folha-canonica.png', referencias: refs.map(r => `referencias/${r}`), criado: new Date().toISOString() }
    await fs.writeFile(path.join(dir, `${cid}.json`), JSON.stringify(data, null, 2), 'utf8')
    const shown = await show(projectId, folha, `canonico-${cid}.png`)
    return { saved: true, id: cid, referencias: refs.length, mostrar: shown, note: `Mostre a folha final com ![Folha canônica de ${data.nome}](${shown}).` }
  }

  // ---------------- PARTE 2: plano das imagens, geração, revisão e galeria ----------------
  const IMAGE_MODEL = process.env.ARISE_IMAGE_MODEL || 'gpt-image-2.6-flare' // v70m: gpt-image-1-mini saiu da OpenAI
  const IMAGE_QUALITY = process.env.ARISE_IMAGE_QUALITY || 'low' // v70n: padrão BAIXA a pedido do usuário (~US$ 1 por curta de 19 frases)
  const pad2 = (n) => String(n).padStart(2, '0')
  async function curtasDir(projectId) { const d = path.join(await projectRootFor(projectId), 'curtas'); await fs.mkdir(path.join(d, 'imagens'), { recursive: true }); return d }
  async function readJson(f, fb) { try { return JSON.parse(await fs.readFile(f, 'utf8')) } catch { return fb } }
  async function writeJson(f, v) { const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`; await fs.writeFile(tmp, JSON.stringify(v, null, 2), 'utf8'); await fs.rename(tmp, f) }
  // as gerações rodam 2 por vez: o índice das imagens é atualizado em fila (sem perder registro)
  let indexLock = Promise.resolve()
  const withIndex = (fn) => { const run = indexLock.then(fn, fn); indexLock = run.catch(() => {}); return run }
  async function loadCanon(id) {
    const dir = path.join(canonRoot, String(id || ''))
    const j = await readJson(path.join(dir, `${id}.json`), null)
    if (!j) throw new Error(`Personagem canônico "${id}" não encontrado em curtas/canonicos. Use curtas_list_canons.`)
    const fix = async (r) => { const a = path.join(dir, r); if (await fs.stat(a).catch(() => null)) return a; const b = path.join(dir, 'referencias', path.basename(r)); return (await fs.stat(b).catch(() => null)) ? b : null }
    const refs = (await Promise.all((j.referencias || []).map(fix))).filter(Boolean)
    if (!refs.length) throw new Error(`O canônico "${id}" não tem imagens de referência válidas.`)
    const main = (j.referencia_principal && await fix(j.referencia_principal)) || refs[0]
    return { ...j, dir, refs, main }
  }

  // ---------------- v70i: VISUAL DA HISTÓRIA — skin (figurino fixo do curta) + cenários ----------------
  async function readLook(dir) { return readJson(path.join(dir, 'visual', 'visual.json'), null) }
  async function saveLook({ projectId, canon, roupa, estado = '', cenarios, refazer = [] }) {
    await loadCanon(canon)
    const errs = []
    if (String(roupa || '').trim().length < 10) errs.push('Descreva a roupa completa (peças, cores, tecido, calçado ou descalça).')
    const C = (Array.isArray(cenarios) ? cenarios : []).map(c => ({ id: slug(c.id || c.nome), nome: String(c.nome || c.id || '').trim(), descricao: String(c.descricao || '').trim() }))
    if (!C.length) errs.push('Liste pelo menos um cenário da história.')
    C.forEach(c => { if (c.descricao.length < 15) errs.push(`cenário "${c.nome}": descreva lugar, época, hora e luz.`) })
    if (new Set(C.map(c => c.id)).size !== C.length) errs.push('Cada cenário precisa de um id diferente.')
    if (errs.length) return { saved: false, errors: errs }
    const dir = await curtasDir(projectId); await fs.mkdir(path.join(dir, 'visual'), { recursive: true })
    const old = await readLook(dir)
    // v70p: skin e cenários JÁ GERADOS ficam (mesmo se o texto vier um pouco diferente); só refaz o que vier em "refazer" (o usuário pediu para mudar)
    const R = new Set((Array.isArray(refazer) ? refazer : []).map(x => slug(x)))
    const keepSkin = !!(old?.skinFile && slug(old.canon) === slug(canon) && !R.has('skin'))
    const look = { schemaVersion: 1, canon: keepSkin ? old.canon : String(canon), roupa: keepSkin ? old.roupa : String(roupa).trim(), estado: keepSkin ? old.estado : String(estado).trim(), skinFile: keepSkin ? old.skinFile : '', cenarios: C.map(c => { const o = old?.cenarios?.find(x => x.id === c.id); return o?.file && !R.has(c.id) ? { ...o } : { ...c, file: '' } }), atualizado: new Date().toISOString() }
    await writeJson(path.join(dir, 'visual', 'visual.json'), look)
    return { saved: true, faltam: [...(look.skinFile ? [] : ['skin']), ...look.cenarios.filter(c => !c.file).map(c => c.id)], note: 'Visual salvo. Agora gere com curtas_make_look e mostre a skin e os cenários ao usuário para aprovação.' }
  }
  async function makeLook({ projectId, partes = null, ajustes = {} }) {
    const dir = await curtasDir(projectId)
    const look = await readLook(dir)
    if (!look) throw new Error('Salve o visual antes (curtas_save_look), depois de combinar com o usuário.')
    const canon = await loadCanon(look.canon)
    const want = Array.isArray(partes) && partes.length ? partes.map(String) : [...(look.skinFile ? [] : ['skin']), ...look.cenarios.filter(c => !c.file).map(c => c.id)]
    if (!want.length) return { started: false, note: 'Skin e cenários já existem. Para refazer, passe "partes" (ex.: ["skin"] ou o id do cenário) e "ajustes".' }
    const jobId = startJob(projectId, 'visual', want.length, async (p) => {
      const mostrar = [], falhas = []
      for (const [i, part] of want.entries()) {
        const ajuste = ajustes?.[part] ? ` Correção pedida: ${ajustes[part]}.` : ''
        try {
          const ver = Date.now().toString(36)
          if (part === 'skin') {
            const cp = canonPicks(canon)
            const prompt = `Foto de FIGURINO vertical: a MESMA pessoa das referências (${canon.nome || canon.id}), rosto, cabelo, olhos, pele e corpo IDÊNTICOS: ${(canon.tracos || []).join('; ')}. Corpo inteiro da cabeça aos pés, de frente, em pé, pose neutra, braços soltos, fundo cinza claro liso de estúdio, luz suave e uniforme. Roupa: ${look.roupa}.${look.estado ? ` Estado: ${look.estado}.` : ''} Mostre com nitidez cada peça, cor, tecido, calçado (ou pés descalços), sujeira e detalhes.${ajuste} Uma única pessoa, sem texto, sem marca d'água.`
            const file = `visual/skin-${ver}.png`; await fs.writeFile(path.join(dir, file), await openaiImage(prompt, [canon.main, cp.body, cp.side].filter(Boolean).slice(0, 3), 'Skin do curta'))
            look.skinFile = file; mostrar.push({ parte: 'skin', imagem: await show(projectId, path.join(dir, file), `skin-${ver}.png`) })
          } else {
            const c = look.cenarios.find(x => x.id === part); if (!c) { falhas.push({ parte: part, erro: 'cenário não existe' }); continue }
            const prompt = `Foto vertical 9:16 de CENÁRIO VAZIO, sem nenhuma pessoa: ${c.descricao}. Fotografia cinematográfica realista, luz dramática coerente com a hora do dia, profundidade, espaço livre no centro para a personagem entrar depois.${ajuste} Sem texto, sem marca d'água.`
            const file = `visual/cenario-${c.id}-${ver}.png`; await fs.writeFile(path.join(dir, file), await openaiImage(prompt, [], 'Cenário do curta'))
            c.file = file; mostrar.push({ parte: c.id, imagem: await show(projectId, path.join(dir, file), `cenario-${c.id}-${ver}.png`) })
          }
          await writeJson(path.join(dir, 'visual', 'visual.json'), look)
        } catch (e) { falhas.push({ parte: part, erro: String(e.message || e).slice(0, 200) }) }
        p(i + 1, want.length); emit(`Visual do curta: ${i + 1}/${want.length}`)
      }
      return { mostrar, falhas, note: 'Mostre cada imagem com ![nome](imagem) numa linha própria e peça a aprovação; refaça só o que o usuário pedir.' }
    })
    return { started: true, jobId, partes: want, note: 'Gerando a skin e os cenários. Acompanhe com curtas_job_status (waitSeconds 120).' }
  }

  // v70h: DIREÇÃO — câmera e transição por imagem, conferidas antes de gastar com imagens/render
  function directionErrors(L) {
    const errs = []
    L.forEach((l, i) => {
      if (!camOf(l.camera)) errs.push(`linha ${l.n}: escolha a câmera (${CAMERAS.join(', ')}).`)
      if (l.transicao && !trOf(l.transicao)) errs.push(`linha ${l.n}: transição "${l.transicao}" não existe (${TRANSICOES.join(', ')}).`)
      if (i >= 2 && camOf(l.camera) && [L[i - 2], L[i - 1]].every(o => camOf(o.camera) === camOf(l.camera))) errs.push(`linha ${l.n}: três câmeras "${camOf(l.camera)}" seguidas — varie o movimento.`)
    })
    if (L.filter(l => camOf(l.camera) === 'impacto').length > 2) errs.push('Use a câmera "impacto" no máximo 2 vezes (só nos golpes/viradas).')
    if (L.filter(l => trOf(l.transicao) === 'flash').length > 2) errs.push('Use a transição "flash" no máximo 2 vezes (só nos golpes/viradas).')
    return errs
  }
  const pickDir = (l) => ({ camera: camOf(l.camera) || String(l.camera || '').trim(), transicao: trOf(l.transicao) || String(l.transicao || '').trim(), emocao: String(l.emocao || '').trim() })
  async function savePlan({ projectId, canon, roupa, ambiente, estilo, linhas }) {
    if (!Array.isArray(linhas) || !linhas.length) throw new Error('O plano precisa das linhas do roteiro.')
    await loadCanon(canon)
    const errs = []
    const L = linhas.map((l, i) => ({ n: i + 1, frase: String(l.frase || '').trim(), cena: String(l.cena || '').trim(), enquadramento: String(l.enquadramento || '').trim().toLowerCase() || 'medium', angulo: String(l.angulo || '').trim().toLowerCase() || 'frente', lugar: String(l.lugar || '').trim(), cenario: l.cenario ? slug(l.cenario) : '', estado: String(l.estado || '').trim(), personagem: l.personagem !== false, ...pickDir(l) }))
    // v70i: o plano só sai depois do visual aprovado: skin fixa + cenário existente em cada linha
    const look = await readLook(await curtasDir(projectId))
    // v70p: "Milla" e "milla" são o mesmo canônico; visual já aprovado com outro canônico = erro claro (sem mandar refazer o visual)
    if (look?.skinFile && slug(look.canon) !== slug(canon)) errs.push(`Use canon "${look.canon}" (o mesmo do visual já aprovado). NÃO refaça a skin nem os cenários.`)
    else if (!look?.skinFile) errs.push('Antes do plano: combine com o usuário como a personagem vai estar e os cenários (curtas_save_look), gere a skin e os cenários (curtas_make_look) e peça a aprovação dele.')
    else L.forEach(l => { if (!look.cenarios.some(c => c.id === l.cenario && c.file)) errs.push(`linha ${l.n}: escolha o cenário entre os aprovados (${look.cenarios.filter(c => c.file).map(c => c.id).join(', ')}).`) })
    if (L[0] && !/close|medium|medio|médio|primeiro/.test(L[0].enquadramento)) errs.push('linha 1: a primeira imagem é o GANCHO — use close ou medium no rosto/ação mais forte, nunca plano aberto.')
    errs.push(...directionErrors(L))
    L.forEach((l, i) => {
      if (!l.frase) errs.push(`linha ${l.n}: falta a frase.`)
      // v70q: CONTINUIDADE — o estado físico da personagem em cada frase (onde está, presa/solta, o que segura, de que lado da porta)
      if (l.personagem && l.estado.length < 12) errs.push(`linha ${l.n}: escreva o "estado" da personagem nesta frase (onde ela está EXATAMENTE, presa ou solta, o que tem nas mãos/pulsos, de que lado da porta), continuando o estado da linha anterior.`)
      if (l.cena.length < 15) errs.push(`linha ${l.n}: descreva a cena (o que ela está FAZENDO, pose, expressão, onde) com base na frase.`)
      if (i >= 1 && L[i - 1].enquadramento === l.enquadramento && L[i - 1].angulo === l.angulo) errs.push(`linha ${l.n}: igual à linha ${l.n - 1} (mesmo enquadramento e ângulo) — cada imagem tem que ser diferente da anterior: mude o enquadramento (close/medium/full) ou o ângulo (frente/lado/de cima/de baixo/costas).`)
    })
    if (errs.length) return { saved: false, errors: errs.slice(0, 20), note: 'Corrija e chame curtas_save_plan de novo.' }
    const dir = await curtasDir(projectId)
    const plan = { schemaVersion: 1, canon: String(canon), roupa: look ? `${look.roupa}${look.estado ? `; estado: ${look.estado}` : ''}` : String(roupa || ''), ambiente: String(ambiente || ''), estilo: String(estilo || 'fotografia cinematográfica realista, luz dramática'), linhas: L, atualizado: new Date().toISOString() }
    // v70r: salvar o plano de novo NÃO apaga os efeitos já escolhidos (ficam os das linhas cuja frase não mudou)
    const old = await readJson(path.join(dir, 'plano.json'), null)
    const keep = (old?.efeitos || []).filter(e => { const a = old.linhas?.find(x => x.n === e.linha), b = L.find(x => x.n === e.linha); return a && b && a.frase === b.frase })
    if (keep.length) plan.efeitos = keep
    await writeJson(path.join(dir, 'plano.json'), plan)
    return { saved: true, linhas: L.length, note: 'Plano salvo. Agora gere as imagens com curtas_generate_images (todas de uma vez).' }
  }

  function promptFor(plan, canon, l, ajuste, look = null) {
    const cen = look && l.cenario ? (look.cenarios || []).find(c => c.id === l.cenario) : null
    // v70q: linha SEM a personagem (ex.: o cachorro lá fora, a casa por fora) — sem as fotos dela e sem pessoas
    if (l.personagem === false) return [`Fotografia vertical 9:16, ${plan.estilo}.`, cen?.file ? `MESMO LUGAR da imagem de referência: ${cen.descricao}. Mesmos objetos, cores e luz; mude só o ponto de vista.` : (cen ? `Lugar: ${cen.descricao}.` : ''), `Cena: ${l.cena}.`, `Enquadramento: ${l.enquadramento}; câmera ${l.angulo}.`, ajuste ? `Correção pedida: ${ajuste}.` : '', 'Composição central para vídeo vertical 9:16. Mostre exatamente o que a cena descreve. Sem texto, sem legenda, sem marca d\'água, sem moldura.'].filter(Boolean).join(' ')
    return [
      `Fotografia vertical 9:16, ${plan.estilo}.`,
      `A MESMA pessoa das imagens de referência (${canon.nome || canon.id}), com rosto, cabelo, olhos, pele e corpo IDÊNTICOS aos da referência: ${(canon.tracos || []).join('; ')}.`,
      look?.skinFile ? `FIGURINO FIXO, IDÊNTICO à imagem de figurino (2ª referência): ${look.roupa}${look.estado ? `; estado: ${look.estado}` : ''}. Mesmas peças, cores, sujeira e detalhes; não troque nem invente peças.` : (plan.roupa ? `Roupa: ${plan.roupa}.` : ''),
      cen?.file ? `CENÁRIO IGUAL à imagem de cenário (3ª referência): ${cen.descricao}. Mesmo lugar, objetos, cores e luz; mude só o ponto de vista da câmera.` : (plan.ambiente ? `Ambiente: ${plan.ambiente}${l.lugar ? ` — ${l.lugar}` : ''}.` : (l.lugar ? `Lugar: ${l.lugar}.` : '')),
      l.estado ? `CONTINUIDADE (obrigatório, mostre exatamente assim): ${l.estado}.` : '',
      `Cena: ${l.cena}.`,
      `Enquadramento: ${l.enquadramento}; câmera ${l.angulo}.`,
      l.emocao ? `Expressão e emoção: ${l.emocao}.` : '',
      ajuste ? `Correção pedida: ${ajuste}.` : '',
      'Composição para vídeo vertical 9:16: personagem e ação no centro da imagem, com folga nas laterais (as bordas laterais serão cortadas); luz cinematográfica com profundidade (frente nítida, fundo levemente desfocado).',
      'Uma única pessoa, sem texto, sem legenda, sem marca d\'água, sem moldura.'
    ].filter(Boolean).join(' ')
  }

  // v70m: referência reduzida (lado maior 640 px, JPG) — a OpenAI cobra a entrada pelo tamanho; o rosto continua reconhecível
  async function smallRef(ref) {
    try {
      const st = await fs.stat(ref), key = require('node:crypto').createHash('sha1').update(`512|${ref}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16)
      const out = path.join(require('node:os').tmpdir(), 'arise-curtas-refs', `${key}.jpg`)
      if (await fs.stat(out).catch(() => null)) return out
      await fs.mkdir(path.dirname(out), { recursive: true })
      await ff(['-hide_banner', '-loglevel', 'error', '-y', '-i', ref, '-vf', "scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease", '-q:v', '3', out])
      return out
    } catch { return ref }
  }
  // v70i: uma imagem da OpenAI — com referências (edits) ou do zero (generations, ex.: cenário vazio)
  async function openaiImage(prompt, refs = [], label = 'Imagem do curta') {
    const key = readOpenAIKey ? await readOpenAIKey() : ''
    if (!key || !openAIFetch) throw new Error('A chave da OpenAI não está configurada.')
    let res
    if (refs.length) {
      const form = new FormData()
      form.append('model', IMAGE_MODEL); form.append('prompt', prompt); form.append('size', '1024x1536'); form.append('quality', IMAGE_QUALITY); form.append('n', '1')
      for (const ref of refs) { const small = await smallRef(ref); form.append('image[]', new Blob([await fs.readFile(small)], { type: /\.jpe?g$/i.test(small) ? 'image/jpeg' : /\.webp$/i.test(small) ? 'image/webp' : 'image/png' }), path.basename(ref)) }
      res = await openAIFetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(240000) }, { label })
    } else {
      res = await openAIFetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: IMAGE_MODEL, prompt, size: '1024x1536', quality: IMAGE_QUALITY, n: 1 }), signal: AbortSignal.timeout(240000) }, { label })
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `A geração de imagem respondeu ${res.status}.`)
    const b64 = data?.data?.[0]?.b64_json
    if (!b64) throw new Error('A OpenAI não devolveu a imagem.')
    return Buffer.from(b64, 'base64')
  }
  // v70h: referências do canônico = rosto principal + corpo inteiro + perfil
  function canonPicks(canon) {
    const others = canon.refs.filter(r => r !== canon.main), base = (r) => path.basename(r).toLowerCase()
    const body = others.find(r => /inteiro|full/.test(base(r))) || others.find(r => /corpo|body/.test(base(r))), side = others.find(r => /lado|perfil|giro|side|profile/.test(base(r)) && r !== body)
    return { body, side, all: [...new Set([canon.main, body, side, ...others].filter(Boolean))] }
  }
  async function genOne(projectId, plan, canon, l, ajuste, look = null) {
    const dir = await curtasDir(projectId)
    const cp = canonPicks(canon)
    // v70i: com o visual da história, as referências são: rosto, FIGURINO (skin), CENÁRIO da linha e perfil — nessa ordem
    const cen = look && l.cenario ? (look.cenarios || []).find(c => c.id === l.cenario) : null
    // v70q: economia — 3 referências (rosto, figurino, cenário), sem o perfil; linha sem personagem leva só o cenário
    const refs = l.personagem === false ? (cen?.file ? [path.join(dir, cen.file)] : [])
      : look?.skinFile
      ? [...new Set([canon.main, path.join(dir, look.skinFile), cen?.file ? path.join(dir, cen.file) : null].filter(Boolean))]
      : cp.all.slice(0, 3)
    const b64buf = await openaiImage(promptFor(plan, canon, l, ajuste, look), refs)
    return withIndex(async () => {
      const idx = await readJson(path.join(dir, 'imagens.json'), { linhas: {} })
      const prev = idx.linhas[l.n]
      const version = prev ? (prev.version || 1) + 1 : 1
      const file = `imagens/${pad2(l.n)}${version > 1 ? `-v${version}` : ''}.png`
      await fs.writeFile(path.join(dir, file), b64buf)
      idx.linhas[l.n] = { n: l.n, frase: l.frase, file, version, status: 'pronta', ajuste: ajuste || '', gerada: new Date().toISOString() }
      await writeJson(path.join(dir, 'imagens.json'), idx)
      return idx.linhas[l.n]
    })
  }

  async function generate({ projectId, linhas = null, ajustes = {} }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    if (!plan) throw new Error('Salve o plano antes (curtas_save_plan).')
    const canon = await loadCanon(plan.canon)
    const look = await readLook(dir)
    const want = Array.isArray(linhas) && linhas.length ? plan.linhas.filter(l => linhas.map(Number).includes(l.n)) : plan.linhas
    const id = `cj${Date.now()}`
    const job = { id, projectId, kind: 'imagens', total: want.length, done: 0, failed: [], status: 'running', current: null, startedAt: Date.now() }
    jobs.set(id, job)
    ;(async () => {
      const queue = [...want]
      const worker = async () => {
        while (queue.length) {
          const l = queue.shift(); job.current = l.n
          try { await genOne(projectId, plan, canon, l, ajustes?.[l.n] || ajustes?.[String(l.n)] || '', look) } catch (e) { job.failed.push({ n: l.n, erro: String(e.message || e).slice(0, 200) }) }
          job.done++; emit(`Imagens do curta: ${job.done}/${job.total}`)
        }
      }
      await Promise.all([worker(), worker()])
      job.status = 'done'; job.current = null
    })()
    return { started: true, jobId: id, total: want.length, note: 'Geração iniciada (2 por vez). Acompanhe com curtas_job_status (waitSeconds 120). As imagens aparecem na galeria do app conforme ficam prontas.' }
  }

  async function jobStatus({ jobId, waitSeconds = 120 }) {
    const job = jobs.get(String(jobId))
    if (!job) throw new Error('Job de imagens não encontrado.')
    const deadline = Date.now() + Math.min(240, Math.max(0, Number(waitSeconds) || 0)) * 1000
    // v70o: espera até o job TERMINAR (ou o prazo acabar), não volta a cada imagem pronta — menos rodadas da Miku
    while (job.status === 'running' && Date.now() < deadline) await new Promise(r => setTimeout(r, 1500))
    return { jobId: job.id, kind: job.kind || 'imagens', status: job.status, done: job.done, total: job.total, failed: job.failed, result: job.result || null }
  }

  async function listImages({ projectId }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), { linhas: [] })
    const idx = await readJson(path.join(dir, 'imagens.json'), { linhas: {} })
    const running = [...jobs.values()].some(j => j.projectId === projectId && j.status === 'running')
    return { running, total: plan.linhas.length, images: plan.linhas.map(l => ({ n: l.n, frase: l.frase, path: idx.linhas[l.n] ? `curtas/${idx.linhas[l.n].file}` : null, version: idx.linhas[l.n]?.version || 0 })) }
  }

  // folha de revisão: canônico (C) + as imagens geradas numeradas — a Miku olha uma imagem só
  async function review({ projectId, linhas = null }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    if (!plan) throw new Error('Não há plano neste curta.')
    const canon = plan.canon ? await loadCanon(plan.canon).catch(() => null) : null // v70h: imagens do usuário podem vir sem canônico
    const idx = await readJson(path.join(dir, 'imagens.json'), { linhas: {} })
    const ns = (Array.isArray(linhas) && linhas.length ? linhas.map(Number) : Object.keys(idx.linhas).map(Number)).filter(n => idx.linhas[n]).sort((a, b) => a - b).slice(0, 23)
    if (!ns.length) throw new Error('Ainda não há imagens geradas.')
    const look = await readLook(dir), skin = look?.skinFile && plan.origem !== 'usuario' ? path.join(dir, look.skinFile) : null // v70i: S = skin (figurino fixo)
    const files = [...(canon ? [canon.main] : []), ...(skin ? [skin] : []), ...ns.map(n => path.join(dir, idx.linhas[n].file))]
    const out = path.join(dir, 'revisao.png')
    await makeSheet(files, [...(canon ? ['C'] : []), ...(skin ? ['S'] : []), ...ns.map(String)], out, { cols: 8, cellW: 240, cellH: 360 })
    return { reviewSheet: out, linhas: ns, frases: ns.map(n => `${n}: ${idx.linhas[n].frase}`), note: 'A imagem C é o canônico e S é a skin (roupa e estado fixos deste curta). Confira cada número: é a mesma pessoa (rosto, cabelo, franja, olhos)? a roupa, o calçado e a sujeira são IGUAIS aos da S? o cenário bate com o da frase? mostra o que a frase diz? é diferente das vizinhas? Depois refaça SÓ as ruins com curtas_generate_images({linhas:[...], ajustes:{n:"o que corrigir"}}).' }
  }

  // ---------------- PARTE 3: voz e render (jobs em segundo plano) ----------------
  const renderer = createCurtasRender({ dirFor: curtasDir, openAIFetch, readOpenAIKey, readJson, writeJson, voiceClone })
  function startJob(projectId, kind, total, fn) {
    const id = `cj${Date.now()}${kind}`
    const job = { id, projectId, kind, total, done: 0, failed: [], status: 'running', result: null }
    jobs.set(id, job)
    ;(async () => { try { job.result = await fn((d, t) => { job.done = d; if (t) job.total = t }) ; job.status = 'done' } catch (e) { job.status = 'failed'; job.failed.push({ erro: String(e.message || e).slice(0, 400) }) } })()
    return id
  }
  async function makeVoice({ projectId, tipo = 'sintetica', voz = 'nova', instrucoes = '', arquivo = '', vozClonada = '' }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    if (!plan) throw new Error('Salve o plano antes (curtas_save_plan).')
    if (tipo === 'gravacao') {
      const root = await projectRootFor(projectId)
      const abs = path.resolve(root, String(arquivo || ''))
      if (!abs.startsWith(root + path.sep)) throw new Error('O arquivo de áudio precisa estar no projeto (anexe a gravação no chat).')
      if (!(await fs.stat(abs).catch(() => null))?.isFile()) throw new Error(`Áudio não encontrado: ${arquivo}`)
      const jobId = startJob(projectId, 'voz', 1, async () => renderer.voiceRecording(projectId, plan, abs))
      return { started: true, jobId, note: 'Sincronizando a gravação pelas pausas (grave uma frase por vez, com pausa entre elas).' }
    }
    if (tipo === 'clonada') { // v71a: voz clonada local (Chatterbox), uma frase por linha
      if (!vozClonada) throw new Error('Diga qual voz clonada usar (vozClonada; veja voice_clone_list).')
      const jobId = startJob(projectId, 'voz', plan.linhas.length, async (p) => renderer.voiceSynthetic(projectId, plan, { clone: vozClonada }, p))
      return { started: true, jobId, note: 'Gerando a voz clonada no computador (é lento: alguns segundos por frase). Acompanhe com curtas_job_status.' }
    }
    const jobId = startJob(projectId, 'voz', plan.linhas.length, async (p) => renderer.voiceSynthetic(projectId, plan, { voz, instrucoes }, p))
    return { started: true, jobId, note: 'Gerando a voz sintética em português, uma fala por linha. Acompanhe com curtas_job_status.' }
  }
  async function renderCurta({ projectId, virada }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    const idx = await readJson(path.join(dir, 'imagens.json'), { linhas: {} })
    if (!plan) throw new Error('Não há plano neste curta.')
    if (Number.isInteger(virada) && plan.linhas.some(l => l.n === virada)) plan.virada = virada
    const falta = plan.linhas.filter(l => !idx.linhas[l.n]).map(l => l.n)
    if (falta.length) throw new Error(`Faltam imagens das linhas: ${falta.join(', ')}.`)
    const jobId = startJob(projectId, 'render', plan.linhas.length, async (p) => { const lib = await sfxList(); const byName = Object.fromEntries(lib.map(e => [e.nome, e.arquivo])); const planned = (plan.efeitos || []).filter(e => byName[e.nome]).map(e => ({ ...e, arquivo: byName[e.nome] })); const r = await renderer.render(projectId, plan, idx, p, planned)
      // v70s: manda o curta pronto para a Biblioteca (pasta do projeto, organizada)
      let biblioteca = null
      if (onRendered) {
        const look = await readLook(dir), files = [{ src: path.join(dir, 'curta.mp4'), name: 'Vídeo final (com legenda).mp4' }, { src: path.join(dir, 'curta-sem-audio-sem-legenda.mp4'), name: 'Vídeo sem áudio e sem legenda.mp4' }]
        for (const l of plan.linhas) if (idx.linhas[l.n]?.file) files.push({ src: path.join(dir, idx.linhas[l.n].file), name: `Imagens/${pad2(l.n)}${path.extname(idx.linhas[l.n].file)}` })
        if (look?.skinFile) files.push({ src: path.join(dir, look.skinFile), name: 'Skin e cenários/skin.png' })
        for (const c of look?.cenarios || []) if (c.file) files.push({ src: path.join(dir, c.file), name: `Skin e cenários/cenário - ${c.nome || c.id}.png` })
        biblioteca = await onRendered(projectId, files).catch(e => ({ erro: String(e.message || e).slice(0, 200) }))
      }
      return { ...r, arquivo: 'curtas/curta.mp4', semLegenda: 'curtas/curta-sem-audio-sem-legenda.mp4', biblioteca } })
    return { started: true, jobId, note: 'Render iniciado (zoom lento, transições, efeitos e legenda). Acompanhe com curtas_job_status; ao terminar mostre o vídeo com [video: Curta](curtas/curta.mp4).' }
  }

  // ---------------- ACERVO DE EFEITOS (curtas/efeitos): base gerada no PC + os do usuário ----------------
  const sfxRoot = path.join(path.dirname(canonRoot), 'efeitos')
  async function ensureLibrary() {
    const base = path.join(sfxRoot, 'base'); await fs.mkdir(base, { recursive: true }); await fs.mkdir(path.join(sfxRoot, 'meus'), { recursive: true })
    for (const [k, recipe] of Object.entries(SFX_LIB)) {
      const f = path.join(base, `${k}.wav`)
      if (await fs.stat(f).catch(() => null)) continue
      await ff(['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', recipe, '-ac', '1', '-ar', '48000', '-af', 'alimiter=limit=0.9', f]).catch(() => {})
    }
  }
  async function sfxList() {
    await ensureLibrary()
    const out = []
    for (const sub of ['meus', 'base', '.']) {
      const d = path.join(sfxRoot, sub)
      for (const f of await fs.readdir(d).catch(() => [])) if (AUDIO_RX.test(f)) out.push({ nome: (sub === 'base' ? '' : 'meu:') + path.parse(f).name, arquivo: path.join(d, f), origem: sub === 'base' ? 'base' : 'usuario' })
    }
    const seen = new Set(); return out.filter(e => !seen.has(e.nome) && seen.add(e.nome))
  }
  async function listSfx() { const l = await sfxList(); return { pasta: sfxRoot, dica: 'Coloque seus próprios efeitos (mp3/wav) em curtas\\\\efeitos\\\\meus — eles aparecem aqui como "meu:nome".', efeitos: l.map(e => ({ nome: e.nome, origem: e.origem })) } }
  async function setSfx({ projectId, efeitos }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    if (!plan) throw new Error('Não há plano neste curta.')
    const lib = await sfxList(); const byName = Object.fromEntries(lib.map(e => [e.nome, e]))
    const errs = [], ok = []
    for (const e of Array.isArray(efeitos) ? efeitos : []) {
      const l = plan.linhas.find(x => x.n === Number(e.linha))
      if (!l) { errs.push(`linha ${e.linha} não existe`); continue }
      if (!byName[e.nome]) { errs.push(`efeito "${e.nome}" não existe no acervo`); continue }
      if (e.palavra && !l.frase.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(String(e.palavra).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))) errs.push(`linha ${l.n}: a palavra "${e.palavra}" não está na frase (vai tocar no início da linha)`)
      ok.push({ linha: l.n, nome: e.nome, palavra: e.palavra || '', atraso: Number(e.atraso) || 0, volume: Number(e.volume) || 0.5 })
    }
    plan.efeitos = ok
    await writeJson(path.join(dir, 'plano.json'), plan)
    return { saved: true, efeitos: ok.length, avisos: errs }
  }
  // ---------------- v70k: LIÇÕES APRENDIDAS (a Skill CURTAS melhora com as regras que o usuário aprova) ----------------
  const lessonsFile = path.join(path.dirname(canonRoot), 'licoes-curtas.json')
  async function readLessons() { return (await readJson(lessonsFile, { licoes: [] })).licoes || [] }
  async function lessonsText() {
    const L = await readLessons()
    return L.length ? `LIÇÕES APRENDIDAS DO CURTAS (regras aprovadas pelo usuário; valem em todos os curtas e vencem a Skill quando houver conflito):\n${L.map((l, i) => `${i + 1}. ${l.licao}`).join('\n')}` : ''
  }
  async function addLesson({ licao, motivo = '' }) {
    const txt = String(licao || '').replace(/\s+/g, ' ').trim()
    if (txt.length < 8) throw new Error('Escreva a lição em uma frase objetiva.')
    const L = await readLessons(), norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '')
    if (L.some(l => norm(l.licao) === norm(txt))) return { saved: false, note: 'Essa lição já existe.', licoes: L.map((l, i) => `${i + 1}. ${l.licao}`) }
    if (L.length >= 40) return { saved: false, note: 'Já há 40 lições. Peça ao usuário qual apagar (curtas_remove_lesson) antes de adicionar.' }
    L.push({ licao: txt.slice(0, 300), motivo: String(motivo || '').slice(0, 200), criada: new Date().toISOString() })
    await fs.mkdir(path.dirname(lessonsFile), { recursive: true }); await writeJson(lessonsFile, { schemaVersion: 1, licoes: L })
    return { saved: true, total: L.length, note: 'Lição guardada: vale a partir do próximo pedido em todos os curtas.' }
  }
  async function removeLesson({ numero }) {
    const L = await readLessons(), i = Number(numero) - 1
    if (!L[i]) throw new Error(`Não existe a lição ${numero}.`)
    const [gone] = L.splice(i, 1); await writeJson(lessonsFile, { schemaVersion: 1, licoes: L })
    return { removed: gone.licao, total: L.length }
  }
  // v70h: muda câmera/transição de linhas já planejadas (serve também para as imagens do usuário)
  async function setCamera({ projectId, linhas }) {
    const dir = await curtasDir(projectId)
    const plan = await readJson(path.join(dir, 'plano.json'), null)
    if (!plan) throw new Error('Não há plano neste curta.')
    for (const c of Array.isArray(linhas) ? linhas : []) { const l = plan.linhas.find(x => x.n === Number(c.n)); if (l) Object.assign(l, pickDir({ ...l, ...c })) }
    const errs = directionErrors(plan.linhas)
    if (errs.length) return { saved: false, errors: errs.slice(0, 20), note: 'Corrija e chame curtas_set_camera de novo com as linhas que mudam.' }
    await writeJson(path.join(dir, 'plano.json'), plan)
    return { saved: true, direcao: plan.linhas.map(l => `${l.n}: ${l.camera}${l.transicao ? ` + ${l.transicao}` : ''}`) }
  }
  // ---------------- IMAGENS DO USUÁRIO: cada linha do roteiro = uma imagem enviada (na ordem) ----------------
  async function importImages({ projectId, frases, pasta = '', arquivos = [], canon = '' }) {
    const root = await projectRootFor(projectId)
    let files = []
    if (Array.isArray(arquivos) && arquivos.length) files = arquivos.map(a => path.isAbsolute(String(a)) ? String(a) : path.resolve(root, String(a)))
    else if (pasta) { const d = path.resolve(String(pasta)); files = (await fs.readdir(d)).filter(f => IMG_RX.test(f)).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true })).map(f => path.join(d, f)) }
    const L = (Array.isArray(frases) ? frases : []).map(f => String(f || '').trim()).filter(Boolean)
    if (!L.length) throw new Error('Envie as frases do roteiro (uma por linha).')
    if (!files.length) throw new Error('Nenhuma imagem encontrada (anexe no chat ou informe a pasta).')
    if (files.length !== L.length) return { imported: false, erro: `O roteiro tem ${L.length} linhas e há ${files.length} imagens — precisa ser 1 imagem por linha, na mesma ordem.`, imagens: files.map((f, i) => `${i + 1}: ${path.basename(f)}`) }
    const dir = await curtasDir(projectId)
    const idx = { linhas: {} }
    for (const [i, f] of files.entries()) {
      const n = i + 1, file = `imagens/${pad2(n)}-usuario${path.extname(f).toLowerCase() || '.png'}`
      await fs.copyFile(f, path.join(dir, file))
      idx.linhas[n] = { n, frase: L[i], file, version: 1, status: 'pronta', origem: 'usuario' }
    }
    const old = await readJson(path.join(dir, 'plano.json'), {})
    await writeJson(path.join(dir, 'plano.json'), { schemaVersion: 1, canon: canon || old.canon || '', roupa: '', ambiente: '', estilo: '', origem: 'usuario', linhas: L.map((frase, i) => ({ n: i + 1, frase, cena: 'imagem enviada pelo usuário', enquadramento: '-', angulo: '-', lugar: '' })), efeitos: [] })
    await writeJson(path.join(dir, 'imagens.json'), idx)
    return { imported: true, linhas: L.length, note: 'Imagens do usuário ligadas às frases (1 por linha). Não gere imagens. Próximo: voz (gravação dele ou sintética), efeitos (curtas_list_sfx + curtas_set_sfx) e render.' }
  }

  return { listCanons, candidates, save, savePlan, generate, jobStatus, listImages, review, makeVoice, renderCurta, listSfx, setSfx, importImages, setCamera, saveLook, makeLook, lessonsText, addLesson, removeLesson }
}

const CURTAS_TOOLS = [
  { type: 'function', name: 'curtas_list_canons', description: 'Lista os personagens canônicos da aba CURTAS (pasta curtas/canonicos), com traços fixos e quantidade de referências.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  { type: 'function', name: 'curtas_canon_candidates', description: 'Monta uma folha com as imagens de uma pasta de fotos do personagem, NUMERADAS, para o usuário escolher quais entram no canônico. Mostre a imagem retornada no chat e peça os números.', parameters: { type: 'object', properties: { pasta: { type: 'string', description: 'Caminho completo da pasta com as fotos (ex.: C:\\Users\\...\\MILLA POST FACE).' }, nome: { type: 'string', description: 'Nome do personagem.' } }, required: ['pasta', 'nome'], additionalProperties: false } },
  { type: 'function', name: 'curtas_save_canon', description: 'Salva o canônico com as imagens que o USUÁRIO escolheu (números da folha de candidatas) e gera a folha canônica final. Nunca escolha sozinha: só depois da resposta do usuário.', parameters: { type: 'object', properties: { id: { type: 'string' }, nome: { type: 'string' }, escolhidas: { type: 'array', items: { type: 'integer' } }, principal: { type: 'integer', description: 'Número do rosto de frente principal.' }, tracos: { type: 'array', items: { type: 'string' }, description: 'Traços fixos (cabelo, olhos, pele, rosto, corpo).' }, roupa: { type: 'string' } }, required: ['nome', 'escolhidas', 'principal', 'tracos'], additionalProperties: false } },
  { type: 'function', name: 'curtas_save_plan', description: 'Salva o plano das imagens do curta: o canônico, a roupa da história, o ambiente, o estilo e UMA linha por frase do roteiro, com a cena (o que ela está fazendo, pose, expressão, lugar), o enquadramento (close/medium/full) e o ângulo (frente/lado/de cima/de baixo/costas). Cada imagem mostra o que a frase diz; nunca 2 seguidas iguais (cada uma diferente da anterior no enquadramento ou no ângulo).', parameters: { type: 'object', properties: { canon: { type: 'string' }, roupa: { type: 'string' }, ambiente: { type: 'string' }, estilo: { type: 'string' }, linhas: { type: 'array', items: { type: 'object', properties: { frase: { type: 'string' }, cena: { type: 'string' }, enquadramento: { type: 'string' }, angulo: { type: 'string' }, lugar: { type: 'string' }, cenario: { type: 'string', description: 'id do cenário aprovado (curtas_save_look) onde esta frase acontece.' }, emocao: { type: 'string', description: 'Emoção/expressão exata da personagem nesta frase.' }, camera: { type: 'string', enum: ['aproxima', 'afasta', 'esquerda', 'direita', 'sobe', 'desce', 'parada', 'impacto'] }, transicao: { type: 'string', enum: ['corte', 'fade', 'flash'], description: 'Como esta imagem ENTRA (padrão: corte).' }, estado: { type: 'string', description: 'CONTINUIDADE: como a personagem está NESTA frase — onde exatamente (ex.: no alto da escada, do lado de DENTRO da porta trancada), presa ou solta, o que tem nas mãos/pulsos. Continua o estado da linha anterior; só muda quando a frase muda.' }, personagem: { type: 'boolean', description: 'false = a imagem NÃO mostra a personagem (ex.: o cachorro lá fora). Padrão: true.' } }, required: ['frase', 'cena', 'enquadramento', 'angulo', 'camera', 'cenario', 'estado'], additionalProperties: false } } }, required: ['canon', 'roupa', 'ambiente', 'linhas'], additionalProperties: false } },
  { type: 'function', name: 'curtas_add_lesson', description: 'Guarda uma REGRA FIXA do CURTAS que vale para todos os próximos curtas (melhora a Skill). Só chame depois de perguntar e o usuário dizer sim.', parameters: { type: 'object', properties: { licao: { type: 'string', description: 'A regra em uma frase objetiva e imperativa.' }, motivo: { type: 'string', description: 'O que o usuário corrigiu para gerar a regra.' } }, required: ['licao'], additionalProperties: false } },
  { type: 'function', name: 'curtas_remove_lesson', description: 'Apaga uma lição aprendida pelo número (só quando o usuário pedir).', parameters: { type: 'object', properties: { numero: { type: 'integer' } }, required: ['numero'], additionalProperties: false } },
  { type: 'function', name: 'curtas_save_look', description: 'Salva o VISUAL DA HISTÓRIA depois que o usuário confirmar: a roupa fixa da personagem neste curta (skin), o estado dela (suja, molhada, descalça, machucada, cabelo...) e os cenários por onde a história passa. Só chame depois de perguntar e o usuário confirmar.', parameters: { type: 'object', properties: { canon: { type: 'string' }, roupa: { type: 'string', description: 'Peças, cores, tecidos e calçado (ou descalça).' }, estado: { type: 'string', description: 'Condição: limpa, suja de lama, molhada, rasgada, sem um sapato, cabelo preso...' }, cenarios: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', description: 'id curto, ex.: rua-chuva' }, nome: { type: 'string' }, descricao: { type: 'string', description: 'Lugar, época, hora, luz, objetos principais.' } }, required: ['id', 'nome', 'descricao'], additionalProperties: false } }, refazer: { type: 'array', items: { type: 'string' }, description: 'SÓ quando o usuário pedir para mudar algo já gerado: "skin" e/ou ids dos cenários. O que já foi gerado e não está aqui é mantido.' } }, required: ['canon', 'roupa', 'estado', 'cenarios'], additionalProperties: false } },
  { type: 'function', name: 'curtas_make_look', description: 'Gera a imagem da SKIN (personagem de corpo inteiro com a roupa e o estado da história) e uma imagem de cada CENÁRIO vazio, em segundo plano. Sem "partes" gera o que falta; com "partes" (["skin"] ou ids de cenário) refaz só essas, com "ajustes" por parte.', parameters: { type: 'object', properties: { partes: { type: 'array', items: { type: 'string' } }, ajustes: { type: 'object', additionalProperties: { type: 'string' } } }, additionalProperties: false } },
  { type: 'function', name: 'curtas_set_camera', description: 'Define ou corrige a câmera e a transição de cada imagem (também para as imagens do usuário). Passe só as linhas que mudam.', parameters: { type: 'object', properties: { linhas: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, camera: { type: 'string', enum: ['aproxima', 'afasta', 'esquerda', 'direita', 'sobe', 'desce', 'parada', 'impacto'] }, transicao: { type: 'string', enum: ['corte', 'fade', 'flash'] } }, required: ['n', 'camera'], additionalProperties: false } } }, required: ['linhas'], additionalProperties: false } },
  { type: 'function', name: 'curtas_generate_images', description: 'Gera as imagens do plano (1 por frase) com o canônico como referência, 2 por vez, em segundo plano. Sem "linhas" gera todas; com "linhas" refaz só essas, com "ajustes" por número.', parameters: { type: 'object', properties: { linhas: { type: 'array', items: { type: 'integer' } }, ajustes: { type: 'object', additionalProperties: { type: 'string' } } }, additionalProperties: false } },
  { type: 'function', name: 'curtas_job_status', description: 'Espera e mostra o andamento da geração de imagens (use waitSeconds 120).', parameters: { type: 'object', properties: { jobId: { type: 'string' }, waitSeconds: { type: 'integer' } }, required: ['jobId'], additionalProperties: false } },
  { type: 'function', name: 'curtas_review', description: 'Monta UMA folha com o canônico (C) e as imagens geradas numeradas e a envia para você analisar visualmente. Use depois que as imagens ficarem prontas. Confira em cada imagem: rosto/corpo do canônico, a skin, o que a frase diz E a CONTINUIDADE (o estado da linha: onde ela está, presa/solta, o que segura; quem deveria ou não aparecer). Refaça só as ruins.', parameters: { type: 'object', properties: { linhas: { type: 'array', items: { type: 'integer' } } }, additionalProperties: false } },  { type: 'function', name: 'curtas_make_voice', description: 'Gera a narração do curta. tipo "sintetica" = voz da OpenAI em português (uma fala por linha, tempo exato); tipo "gravacao" = a gravação do usuário anexada ao chat (caminho no projeto), cortada nas pausas; tipo "clonada" = voz clonada no computador (vozClonada = nome de voice_clone_list; grátis, lenta). Pergunte ao usuário qual ele quer.', parameters: { type: 'object', properties: { tipo: { type: 'string', enum: ['sintetica', 'gravacao', 'clonada'] }, vozClonada: { type: 'string', description: 'Nome da voz clonada (tipo clonada).' }, voz: { type: 'string', enum: ['nova', 'shimmer', 'coral', 'sage', 'alloy', 'onyx', 'echo', 'fable', 'ash', 'ballad'] }, instrucoes: { type: 'string', description: 'Tom da narração (ex.: suspense, voz feminina jovem).' }, arquivo: { type: 'string', description: 'Caminho da gravação dentro do projeto (tipo gravacao).' } }, required: ['tipo'], additionalProperties: false } },
  { type: 'function', name: 'curtas_render', description: 'Renderiza o curta final: zoom lento alternando entrada/saída, cortes e transições, efeitos sonoros tirados das frases, trilha grave e legenda amarela palavra a palavra. Só depois das imagens aprovadas e da voz pronta.', parameters: { type: 'object', properties: { virada: { type: 'integer', description: 'Número da linha da VIRADA da história: ali a trilha para, entra um impacto grave e fica só um zumbido baixo até o fim. Sem isso, usa a última linha.' } }, additionalProperties: false } },
  { type: 'function', name: 'curtas_import_images', description: 'Usa as IMAGENS DO USUÁRIO em vez de gerar: cada linha do roteiro recebe uma imagem, na ordem. Passe as frases e os arquivos anexados (caminhos no projeto) ou uma pasta do PC.', parameters: { type: 'object', properties: { frases: { type: 'array', items: { type: 'string' } }, arquivos: { type: 'array', items: { type: 'string' } }, pasta: { type: 'string' }, canon: { type: 'string' } }, required: ['frases'], additionalProperties: false } },
  { type: 'function', name: 'curtas_list_sfx', description: 'Lista o acervo de efeitos sonoros (base gerada no PC + os do usuário em curtas/efeitos/meus).', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  { type: 'function', name: 'curtas_set_sfx', description: 'Define os efeitos do curta: para cada um, a linha, o nome do acervo, a palavra da frase em que deve tocar (sincroniza com a narração), atraso opcional em segundos e volume (0.2 sutil a 1.0 forte). Chame ANTES do render.', parameters: { type: 'object', properties: { efeitos: { type: 'array', items: { type: 'object', properties: { linha: { type: 'integer' }, nome: { type: 'string' }, palavra: { type: 'string' }, atraso: { type: 'number' }, volume: { type: 'number' } }, required: ['linha', 'nome'], additionalProperties: false } } }, required: ['efeitos'], additionalProperties: false } }
]

// v70k: o prompt mestre agora mora na Skill skills/curtas/SKILL.md (selecionada sozinha na aba CURTAS).
// Este texto é só a reserva, caso a Skill não carregue: é o mesmo SKILL.md sem o cabeçalho.
const CURTAS_PROMPT = (() => { try { return require('node:fs').readFileSync(path.join(__dirname, '..', 'skills', 'curtas', 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '') } catch { return 'MODO CURTAS: curtas em imagens a partir de roteiro e narração. Não use Skills nem o motor Animated Shorts. Comece propondo o visual da história (roupa, estado e cenários) e pergunte ao usuário.' } })()

module.exports = { createCurtasTools, CURTAS_TOOLS, CURTAS_PROMPT, makeSheet }
