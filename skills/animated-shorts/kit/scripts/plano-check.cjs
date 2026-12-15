// v6.5: PLANO DE GERAÇÃO — portões de qualidade antes dos stills e do render.
// episodes/<ep>/plano.json (a Miku escreve nas etapas 1–4):
// {
//   "entrada": "ideia | roteiro | roteiro técnico | referência",
//   "historia": "a história em prosa, com início, meio e fim (sem descrever câmera)",
//   "estrutura": { "gancho": "...", "escalada": "...", "virada": "...", "final": "...", "loop": "como a última fala/tomada volta ao começo" },
//   "biblia": { "epoca": "...", "lugar": "...", "horario": "night|day|sunset|interior...", "figurinos": { "<nome>": "descrição do figurino" }, "objetos": ["bomb", "sword", ...] },
//   "planos": [ { "shot": 1, "enquadramento": "close|medium|full|wide|establishing", "mostra": "o que aparece", "objeto": "bomb (opcional)" } ],
//   "cenario": {                       (v6.6 — etapa 3b: ENTENDER O CENÁRIO antes do scenes.json)
//     "locais": [ { "id": "cela", "descricao": "cabine de aço fechada que desce por correntes", "base": "elevator_cell", "pecas": ["chains", "bell", "grate"] } ],
//     "objetos": [ { "nome": "bandeja enferrujada", "usa": "tray" }, { "nome": "sino", "usa": "bell" } ],
//     "faltando": [ { "objeto": "trava da porta", "substituto": "grate", "aprovado": true } ]
//   },
//   "planos": [ { ..., "local": "cela" } ],
//   "etapa": 1..8
// }
const fs = require('node:fs')
const path = require('node:path')

const WPS = 2.6 // palavras por segundo da narração (estimativa antes da voz)
const CAMERA_RX = /\b(the camera|camera (widens|pans|zooms|moves|shows)|the scene shows|in this shot|a câmera|o plano mostra|nesta cena)\b/i

let CATALOG = null
try { CATALOG = require('../src/scene/catalog.json') } catch { CATALOG = null }
const catalogIds = () => {
  const c = CATALOG || {}
  return new Set([...Object.keys(c.props || {}), ...((c.character && c.character.prop) || []), ...Object.keys((c.places && c.places.pieces) || {})].filter((k) => k !== 'none'))
}
// palavras do roteiro que indicam cada base (PT e EN). Se a descrição do local cita palavras de OUTRA base e nenhuma da base escolhida, o cenário não tem a ver com a história.
const BASE_WORDS = {
  elevator_cell: ['elevador', 'elevator', 'cabine', 'cabin', 'poço', 'shaft', 'contrapeso', 'counterweight'],
  cell: ['cela', 'prisão', 'prisao', 'prison', 'cell', 'cadeia', 'jail', 'presídio', 'presidio', 'calabouço', 'dungeon'],
  mine: ['mina', 'minério', 'minerio', 'túnel', 'tunel', 'tunnel', 'mine', 'garimpo', 'ore'],
  camp: ['acampamento', 'camp', 'fogueira', 'campfire'],
  tent_in: ['tenda', 'barraca', 'tent'],
  forest: ['floresta', 'mata', 'bosque', 'forest', 'woods'],
  beach: ['praia', 'beach', 'litoral'],
  harbor: ['porto', 'cais', 'harbor', 'dock', 'píer', 'pier'],
  desert: ['deserto', 'desert', 'duna'],
  farm: ['fazenda', 'farm', 'celeiro', 'barn', 'sítio'],
  street: ['rua', 'street', 'avenida', 'beco', 'alley'],
  square: ['praça', 'praca', 'square', 'mercado', 'feira'],
  field: ['campo', 'field', 'prado', 'pasto', 'meadow'],
  room: ['sala', 'quarto', 'room', 'escritório', 'escritorio', 'office', 'cozinha', 'kitchen', 'loja', 'casa', 'house', 'bar', 'taverna'],
}
// v6.6: emoção precisa bater com a frase. Frases de fracasso/medo/perda não podem ter rosto feliz.
const NEG_RX = /\b(nothing|no one|nobody|never|failed?|faded|fades|trapped|stuck|sinking|sank|shut|locked|fear|afraid|scared|terrified|dead|died|dies|lost|alone|panic|impossible|couldn'?t|can'?t|groaned|trembled|wrong|too late|hopeless|cried|pain|hurt|empty|danger|worse|desperate|nada|ningu[eé]m|nunca|falhou|preso|presa|trancad[oa]|medo|morreu|morte|perdeu|perdido|sozinho|p[aâ]nico|imposs[ií]vel|desistiu|afundando|tremeu|vazio|vazia|perigo|dor|desespero)\b/i
const HAPPY = (a) => a && (a.eyes === 'happy' || ['smile', 'grin'].includes(a.mouth) || a.emotion === 'sparkle')
const INCONGRUENT = (a) => a && ((['fume', 'vein', 'tears'].includes(a.emotion) && (['smile', 'grin'].includes(a.mouth) || a.eyes === 'happy')) || (a.eyes === 'sad' && a.mouth === 'grin'))

function validatePlano(plano, { scenes = null, shots = null, publicDir = null } = {}) {
  const errors = []
  const err = (w, m) => errors.push(`plano.${w}: ${m}`)
  if (!plano || typeof plano !== 'object') return ['plano.json: não existe ou não é um objeto. Siga o PLANO DE GERAÇÃO (etapas 1 a 4) antes de gerar stills.']
  const txt = (v) => typeof v === 'string' && v.trim().length >= 8
  if (!txt(plano.historia)) err('historia', 'escreva a história completa (início, meio e fim) em prosa.')
  else if (CAMERA_RX.test(plano.historia)) err('historia', 'a história não pode descrever câmera/plano — conte o que acontece com os personagens.')
  const e = plano.estrutura || {}
  for (const k of ['gancho', 'escalada', 'virada', 'final', 'loop']) if (!txt(e[k])) err(`estrutura.${k}`, 'obrigatório (gancho → escalada → virada → final + como o final volta ao começo).')
  const b = plano.biblia || {}
  for (const k of ['epoca', 'lugar', 'horario']) if (!txt(String(b[k] || '')) && !(typeof b[k] === 'string' && b[k].length >= 3)) err(`biblia.${k}`, 'obrigatório.')
  const cast = scenes && scenes.cast ? Object.keys(scenes.cast) : []
  const fig = b.figurinos || {}
  for (const n of cast) if (!txt(fig[n])) err(`biblia.figurinos.${n}`, `descreva o figurino próprio de ${n} (roupa, chapéu, acessórios do papel).`)
  const planos = Array.isArray(plano.planos) ? plano.planos : []
  if (!planos.length) err('planos', 'escreva a lista de planos (uma linha por tomada) antes do scenes.json.')
  // narração: nada de descrever câmera
  if (Array.isArray(shots)) for (const s of shots) if (CAMERA_RX.test(String(s.text || ''))) err(`narração (tomada ${s.id})`, `"${String(s.text).slice(0, 50)}…" descreve a câmera; conte a história.`)
  if (scenes && Array.isArray(scenes.scenes) && planos.length) {
    const sc = scenes.scenes
    if (planos.length !== sc.length) err('planos', `a lista tem ${planos.length} planos e o scenes.json tem ${sc.length} tomadas — precisam bater.`)
    const first = sc[0]
    if (first && !(first.actors && first.actors.length && ['close', 'medium'].includes(first.camera && first.camera.shot))) err('planos[0]', 'a primeira tomada é close/médio do personagem principal (rosto grande no primeiro quadro).')
    const last = sc[sc.length - 1]
    if (first && last && sc.length > 2 && last.set !== first.set) err('loop', `a última tomada precisa voltar ao lugar da primeira ("${first.set}") para o vídeo emendar no começo.`)
    // duração estimada por tomada (antes da voz) e tempo em close
    const words = (id) => { const s = (shots || []).find((x) => x.id === id); return s ? String(s.say || s.text || '').split(/\s+/).filter(Boolean).length : 0 }
    const dur = sc.map((s) => words(s.shot) / WPS)
    const total = dur.reduce((a, b2) => a + b2, 0)
    // v72j: aba 2D — até 5 s numa tomada só se a cena muda no meio ("then": expressão/objeto); assim não precisa refazer a voz
    const muda = (s) => (s.actors || []).some((a) => a && (a.then || []).length)
    const long = sc.filter((s, i) => dur[i] > (scenes.characterStyle === 'bola' && muda(s) ? 5.2 : 3.2)).map((s) => s.shot)
    if (long.length) err('planos', scenes.characterStyle === 'bola' ? `tomadas longas demais: ${long.join(', ')} — na aba 2D, frase de até 5 s pode ficar numa tomada só se a cena MUDA no meio ("then" no ator: troca de expressão ou de objeto, ex.: { "at": 2, "eyes": "wide", "mouth": "o" }); mais longa que isso, divida em 2 tomadas.` : `tomadas longas demais (> 3 s de fala): ${long.join(', ')} — divida em mais tomadas curtas.`)
    const closeT = sc.reduce((a, s, i) => a + (s.camera && s.camera.shot === 'close' && s.focus !== 'props' ? dur[i] : 0), 0)
    if (total > 0 && closeT / total < 0.2) err('planos', `rosto em close em só ${Math.round((closeT / total) * 100)}% do tempo; o mínimo é 20%.`)
    if (total > 0 && (total < 38 || total > 66)) err('duração', `a narração estimada tem ${Math.round(total)} s; o alvo é 45–60 s (conte a história inteira, sem cortar o desfecho).`)
    const reactions = sc.reduce((n, s) => n + (s.actors || []).reduce((k, a) => k + ((a.then && a.then.length) || 0) + (a.emotion && a.emotion !== 'none' ? 1 : 0), 0), 0)
    if (reactions < 8) err('planos', `só ${reactions} reações (trocas de rosto/emoção); o mínimo é 8 — use "then" nos atores.`)
    // objetos citados na bíblia precisam aparecer (prop, objeto na mão, peça do lugar ou modelo)
    const seen = new Set()
    for (const s of sc) {
      for (const p of s.props || []) seen.add(p.type)
      for (const a of s.actors || []) { if (a.prop && a.prop !== 'none') seen.add(a.prop); if (a.segura) seen.add(a.segura); for (const c of a.then || []) if (c && c.segura) seen.add(c.segura) }
    }
    for (const pl of Object.values(scenes.places || {})) for (const pc of pl.pieces || []) { seen.add(pc.type); if (pc.file) seen.add(pc.file) }
    for (const c of Object.values(scenes.cast || {})) if (c && c.swords) seen.add('sword')
    const idsCat = catalogIds() // v72e: "model:<id>" conta como model; palavra comum ("cesta", "foto") não é conferida aqui
    for (const s of [...seen]) if (String(s).includes(':')) seen.add(String(s).split(':')[0])
    if ([...seen].some((x) => x === 'model') || scenes.characterStyle === 'bola') for (const o of Array.isArray(b.objetos) ? b.objetos : []) if (!idsCat.has(String(o).split(':')[0])) seen.add(o)
    for (const o of Array.isArray(b.objetos) ? b.objetos : []) if (!seen.has(o) && !seen.has(String(o).split(':')[0])) err('biblia.objetos', `"${o}" está na bíblia mas não aparece em nenhuma tomada (use props, prop na mão, peça do lugar ou modelo).`)
    const objCloses = sc.filter((s) => (s.focus === 'props' && s.camera && s.camera.shot === 'close') || (scenes.characterStyle === 'bola' && ((s.actors || []).some((a) => a && a.segura) || (s.fx || []).some((x) => x && x.type === 'adesivo')))).length // v72r: adesivo (objeto desenhado) também conta // v72f: na aba 2D o objeto na mão conta
    if ((b.objetos || []).length && !objCloses) err('planos', 'faça pelo menos um close de OBJETO (focus "props" + camera close) do objeto principal da história.')
  }

  // ---------- v6.6d: COR DO FIGURINO = COR NA TELA ----------
  // a bíblia diz "uniforme laranja" mas o coat era cinza: o app confere a cor citada no figurino com a cor do casaco
  if (scenes && scenes.cast && plano.biblia && plano.biblia.figurinos && typeof plano.biblia.figurinos === 'object') {
    const COLORS = [
      ['laranja|orange', (h, s2, l) => s2 > 0.35 && h >= 12 && h <= 45 && l > 0.25],
      ['vermelh\\w*|red', (h, s2, l) => s2 > 0.35 && (h >= 340 || h <= 14) && l > 0.15],
      ['azul|blue|navy|marinho', (h, s2) => s2 > 0.2 && h >= 185 && h <= 255],
      ['verde|green|oliva|olive', (h, s2) => s2 > 0.15 && h >= 65 && h <= 170],
      ['amarel\\w*|yellow|dourad\\w*|gold', (h, s2, l) => s2 > 0.35 && h >= 40 && h <= 68 && l > 0.3],
      ['roxo|roxa|violeta|purple|lilás|lilas', (h, s2) => s2 > 0.15 && h >= 255 && h <= 300],
      ['rosa|pink', (h, s2, l) => s2 > 0.25 && (h >= 300 && h <= 350) && l > 0.4],
      ['marrom|castanho|brown', (h, s2, l) => h >= 10 && h <= 45 && l < 0.45],
      ['preto|preta|black', (h, s2, l) => l < 0.22],
      ['branc\\w*|white', (h, s2, l) => l > 0.8],
      ['cinza|gray|grey', (h, s2, l) => s2 < 0.18 && l >= 0.15 && l <= 0.85],
    ]
    const hsl = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null; const n = parseInt(m[1], 16); const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360 } const s3 = d ? d / (1 - Math.abs(2 * l - 1)) : 0; return [h, s3, l] }
    for (const [name, fig] of Object.entries(plano.biblia.figurinos)) {
      const c = scenes.cast[name]; if (!c) continue
      const t = String(fig || '').toLowerCase()
      const roupa = t.match(/(uniforme|macac[aã]o|roupa|casaco|camisa|jaleco|t[uú]nica|kimono|jumpsuit|uniform|coat|shirt|jacket|robe)[^.;,]{0,30}/)
      if (!roupa) continue
      const said = COLORS.filter(([w]) => new RegExp(`\\b(${w})\\b`, 'i').test(roupa[0]))
      if (!said.length) continue
      const v = hsl(c.coat)
      if (!v) continue
      if (!said.some(([, ok]) => ok(...v))) err(`cast.${name}.coat`, `o figurino diz "${roupa[0].trim()}" mas a cor do casaco é ${c.coat} — use a cor do roteiro (ex.: laranja ≈ #e8742a).`)
    }
  }
  // ---------- v6.6: ENTENDER O CENÁRIO ----------
  const cen = plano.cenario
  const ids = catalogIds(); ids.add('fundo'); ids.add('segura') // v72f: aba 2D — objeto desenhado no fundo ou na mão ("segura:regador")
  if (!cen || typeof cen !== 'object' || !Array.isArray(cen.locais) || !cen.locais.length) err('cenario', 'obrigatório (etapa 3b): liste cada LOCAL da história com descrição tirada do roteiro, a base escolhida e as peças. Não monte cenário sem entender onde a história acontece.')
  else {
    const bases = (CATALOG && CATALOG.places && CATALOG.places.bases) || {}
    const bola2d = !!(scenes && scenes.characterStyle === 'bola') // v72j: lugar = fundo desenhado (base "fundo..." aceita)
    for (const [i, l] of cen.locais.entries()) {
      const w = `cenario.locais[${i}]`
      if (!l || !l.id) { err(w, 'precisa de "id".'); continue }
      if (!txt(l.descricao)) err(`${w}.descricao`, `descreva "${l.id}" com as palavras da história (o que é, como é, o que tem).`)
      if (!bases[l.base] && !(CATALOG && CATALOG.sets && CATALOG.sets[l.base]) && !(bola2d && /^fundo/i.test(String(l.base || '')))) err(`${w}.base`, `base "${l.base}" não existe no catálogo.`)
      const d = String(l.descricao || '').toLowerCase()
      const hit = (b) => (BASE_WORDS[b] || []).some((k) => new RegExp(`(^|[^a-zà-ú])${k}`, 'i').test(d))
      if (BASE_WORDS[l.base] && !hit(l.base) && !bola2d) { // v72r: na aba 2D o lugar é o fundo desenhado (a base não importa)
        const other = Object.keys(BASE_WORDS).filter((b) => b !== l.base && hit(b))
        if (other.length) err(`${w}.base`, `o local "${l.id}" é descrito como "${String(l.descricao).slice(0, 60)}" mas a base é "${l.base}" — use ${other.map((o) => `"${o}"`).join(' ou ')} ou peça ao usuário para aprovar a troca (cenario.faltando).`)
      }
      for (const pc of l.pecas || []) if (!ids.has(String(pc).split(':')[0])) err(`${w}.pecas`, `peça "${pc}" não existe no catálogo.`)
    }
    for (const [i, o] of (Array.isArray(cen.objetos) ? cen.objetos : []).entries()) {
      if (!o || !o.nome) { err(`cenario.objetos[${i}]`, 'precisa de "nome".'); continue }
      if (bola2d) continue // v72j: na aba 2D os objetos são conferidos pela plano.lista (segura/fx/adesivo/fundo)
      if (o.usa && !ids.has(String(o.usa).split(':')[0])) err(`cenario.objetos[${i}].usa`, `"${o.usa}" não existe no catálogo.`)
      if (!o.usa) {
        const f = (cen.faltando || []).find((x) => x && x.objeto === o.nome)
        if (!f || f.aprovado !== true) err(`cenario.objetos[${i}]`, `"${o.nome}" não existe no catálogo. PARE e pergunte ao usuário (substituir por algo do catálogo, cortar da história ou adicionar um modelo .glb). Registre a resposta em cenario.faltando com "aprovado": true.`)
      }
    }
    for (const [i, f] of (Array.isArray(cen.faltando) ? cen.faltando : []).entries()) if (f && f.aprovado !== true) err(`cenario.faltando[${i}]`, `a troca de "${f.objeto}" ainda não foi aprovada pelo usuário.`)
    if (scenes) {
      const byId = Object.fromEntries(cen.locais.filter((l) => l && l.id).map((l) => [l.id, l]))
      for (const [pid, pl] of Object.entries(scenes.places || {})) {
        const l = byId[pid]
        if (!l) { err(`scenes.places.${pid}`, `o lugar "${pid}" não está em cenario.locais — todo lugar montado precisa vir de um local da história.`); continue }
        if (pl.base !== l.base && !(scenes.characterStyle === 'bola' && pl.fundo)) err(`scenes.places.${pid}.base`, `"${pl.base}" diferente do planejado em cenario ("${l.base}").`)
        const allowed = new Set((l.pecas || []).map((x) => String(x).split(':')[0]))
        const extra = [...new Set((pl.pieces || []).map((p) => p.type).filter((t) => !allowed.has(t)))]
        if (extra.length) err(`scenes.places.${pid}.pieces`, `peças fora do plano do cenário: ${extra.join(', ')}. Só use peças que fazem sentido na história (liste-as em cenario.locais[].pecas com motivo).`)
      }
      const sc = Array.isArray(scenes.scenes) ? scenes.scenes : []
      sc.forEach((s2, i) => {
        if (s2.set && scenes.places && scenes.places[s2.set] === undefined && !byId[s2.set]) err(`tomada ${s2.shot ?? i + 1}`, `set "${s2.set}" não é um local da história.`)
        const pl = planos[i]
        if (pl && pl.local && s2.set && pl.local !== s2.set) err(`planos[${i}].local`, `o plano diz "${pl.local}" mas a tomada usa "${s2.set}".`)
      })
    }
    // objetos da história que têm equivalente no catálogo precisam aparecer
    if (scenes && Array.isArray(scenes.scenes)) {
      const seen = new Set()
      for (const pl of Object.values(scenes.places || {})) if (pl && pl.fundo) seen.add('fundo')
      for (const s2 of scenes.scenes) { for (const a of s2.actors || []) { if (a && a.segura) { seen.add('segura'); seen.add(`segura:${a.segura}`) } for (const c of (a && a.then) || []) if (c && c.segura) { seen.add('segura'); seen.add(`segura:${c.segura}`) } } for (const p of s2.props || []) { seen.add(p.type); if (p.model) seen.add(`model:${p.model}`) } for (const a of s2.actors || []) { if (a.prop) seen.add(a.prop); for (const c of a.then || []) if (c.prop) seen.add(c.prop) } }
      for (const pl of Object.values(scenes.places || {})) for (const pc of pl.pieces || []) { seen.add(pc.type); if (pc.model) seen.add(`model:${pc.model}`) }
      // v72j: na aba 2D quem confere os objetos é a plano.lista
      for (const o of Array.isArray(cen.objetos) ? cen.objetos : []) if (scenes.characterStyle !== 'bola' && o && o.usa && !seen.has(o.usa)) err('cenario.objetos', `"${o.nome}" (${o.usa}) é da história mas não aparece em nenhuma tomada.`)
    }
  }
  // ---------- v6.6: EMOÇÃO BATE COM A FRASE + planos vazios ----------
  if (scenes && Array.isArray(scenes.scenes)) {
    const sc = scenes.scenes
    const line = (id) => { const s2 = (shots || []).find((x) => x.id === id); return s2 ? String(s2.say || s2.text || '') : '' }
    let emptyRun = 0
    sc.forEach((s2, i) => {
      const tag = `tomada ${s2.shot ?? i + 1}`
      const t = line(s2.shot)
      const states = []
      for (const a of s2.actors || []) { states.push(a); for (const c of a.then || []) states.push({ ...a, ...c }) }
      if (NEG_RX.test(t) && states.some(HAPPY)) err(tag, `a frase "${t.slice(0, 50)}" é de fracasso/medo/perda, mas o personagem está feliz (eyes happy / mouth smile|grin / sparkle). Use worried/sad/wide/frown/o/sweat.`)
      if (states.some(INCONGRUENT)) err(tag, 'expressão contraditória (raiva/choro com sorriso). Raiva = eyes angry + mouth frown|teeth; choro = eyes sad + mouth frown|wavy.')
      const empty = !(s2.actors && s2.actors.length)
      const objShot = s2.focus === 'props' && (s2.props || []).length > 0
      if (empty && !objShot) err(tag, 'plano sem personagem e sem objeto em close — todo plano mostra alguém reagindo ou um OBJETO da história de perto (focus "props").')
      emptyRun = empty ? emptyRun + 1 : 0
      if (emptyRun === 2) err(tag, 'dois planos seguidos sem personagem — o espectador perde o protagonista. Intercale uma reação.')
    })
    // v6.6b: VARIEDADE e RITMO (vídeo anterior: 52 cortes em 58 s, imagens todas iguais)
    const wordsOf = (id) => { const s3 = (shots || []).find((x) => x.id === id); return s3 ? String(s3.say || s3.text || '').split(/\s+/).filter(Boolean).length : 0 }
    const avgWords = sc.length ? sc.reduce((n, s2) => n + wordsOf(s2.shot), 0) / sc.length : 0
    if (sc.length >= 8 && avgWords < 4.5 && !(Array.isArray(plano.roteiro_linhas) && plano.roteiro_linhas.length)) err('planos', `tomadas curtas demais (média de ${avgWords.toFixed(1)} palavras); junte falas em tomadas de 5–8 palavras (≈2–3 s) — cortes a cada 1 s cansam e parecem iguais.`)
    const sig = (s2) => `${s2.camera && s2.camera.shot}|${(s2.camera && s2.camera.angle) || 'front'}|${s2.focus || 'actors'}|${s2.set}${scenes && scenes.characterStyle === 'bola' ? '|' + JSON.stringify([(s2.fx || []).map((x) => x && (x.id || x.type)), (s2.actors || []).map((x) => x && [x.segura, x.eyes, x.armR, x.armL])]) : ''}` // v72r: na aba 2D, ação/objeto diferente já muda a imagem
    for (let i = 2; i < sc.length; i++) if (sig(sc[i]) === sig(sc[i - 1]) && sig(sc[i]) === sig(sc[i - 2])) err(`tomada ${sc[i].shot ?? i + 1}`, 'três tomadas seguidas com o mesmo enquadramento, ângulo e lugar — mude o tamanho (close/medium/full), o ângulo (low/high/left/right) ou mostre um objeto.')
    const angles = new Set(sc.map((s2) => (s2.camera && s2.camera.angle) || 'front'))
    if (sc.length >= 12 && angles.size < 3) err('planos', `só ${angles.size} ângulo(s) de câmera no vídeo; use pelo menos 3 (front, low, high, left, right) para as imagens não parecerem iguais.`)
    const objShots = sc.filter((s2) => (s2.focus === 'props' && (s2.props || []).length) || (s2.actors || []).some((a) => a && (a.segura || (a.then || []).some((c) => c && c.segura))) || (s2.fx || []).some((x) => x && x.type === 'adesivo')).length // v72f: objeto na mão (aba 2D) conta
    if (sc.length >= 12 && objShots < Math.floor(sc.length / 8)) err('planos', `só ${objShots} close(s) de objeto; faça pelo menos ${Math.floor(sc.length / 8)} (um a cada ~8 tomadas) com os objetos da história.`)
    const fast = sc.filter((s2) => ['whip_in', 'swoop', 'fly_along', 'flyover'].includes(s2.camera && s2.camera.move)).length
    if (fast > 2) err('planos', `${fast} movimentos de câmera bruscos (whip_in/swoop/fly_along); use no máximo 2, só nos impactos.`)
    // v6.6c: A IMAGEM MOSTRA O QUE A FRASE DIZ — verbo de ação na fala exige a ação correspondente na tomada
    const VERBS = [
      { rx: /\b(andou|anda|caminh\w*|saiu|sai|entrou|entra|atravess\w*|correu|corre|fugiu|foge|escapou|walk\w*|ran|runs?|running|left|leaves|entered|enters|crossed|escaped|fled|stepped|climb\w*|subiu|desceu|escal\w*)\b/i, need: 'andar', ok: (a) => /walk_/.test(a.action || '') },
      { rx: /\b(sentou|senta|sentad\w*|sat|sits|sitting)\b/i, need: 'sentar', ok: (a) => a.action === 'sit' || a.sit === true },
      { rx: /\b(agach\w*|abaix\w*|ajoelh\w*|crouch\w*|knelt|kneel\w*|ducked)\b/i, need: 'agachar', ok: (a) => a.action === 'crouch' },
      { rx: /\b(abriu|abre|empurr\w*|puxou|puxa|pegou|pega|agarr\w*|segur\w*|enfiou|travou|jogou|opened|opens|pushed|pulls?|pulled|grabbed|grabs|took|picks?|picked|holds?|held|jammed|shoved|threw|wedged)\b/i, need: 'mão/objeto', ok: (a) => ['point', 'hold', 'up', 'wave'].includes(a.armR) || ['point', 'hold', 'up', 'wave'].includes(a.armL) || ['point', 'hold', 'up', 'wave'].includes(a.arm) || (a.prop && a.prop !== 'none') },
      { rx: /\b(apontou|aponta|pointed|points)\b/i, need: 'apontar', ok: (a) => [a.armR, a.armL, a.arm].includes('point') },
      { rx: /\b(acenou|acena|waved|waves)\b/i, need: 'acenar', ok: (a) => [a.armR, a.armL, a.arm].includes('wave') },
      { rx: /\b(bebeu|bebe|drank|drinks)\b/i, need: 'beber', ok: (a) => [a.armR, a.armL, a.arm].includes('drink') },
    ]
    sc.forEach((s2, i) => {
      const t = line(s2.shot)
      if (!t) return
      const states = []
      for (const a of s2.actors || []) { states.push(a); for (const c of a.then || []) states.push({ ...a, ...c }) }
      const objClose = (s2.focus === 'props' && (s2.props || []).length > 0) || states.some((a) => a && a.segura) // v72f: segurando o objeto = ação de mão
      for (const v of VERBS) {
        if (!v.rx.test(t)) continue
        if (objClose && v.need === 'mão/objeto') continue // close do objeto sendo usado também mostra a ação
        if (!states.some(v.ok)) err(`tomada ${s2.shot ?? i + 1}`, `a frase "${t.slice(0, 60)}" pede a ação "${v.need}", mas o personagem está parado — mostre a ação (action walk_left/walk_right, sit, crouch; armR point/hold/up/wave; prop na mão) ou faça close do objeto sendo usado.`)
      }
    })
    // 1 linha do roteiro = 1 tomada (quando o plano registra as linhas originais)
    if (Array.isArray(plano.roteiro_linhas) && plano.roteiro_linhas.length) {
      const L = plano.roteiro_linhas.map((x) => String(x || '').trim()).filter(Boolean)
      if (Array.isArray(shots) && shots.length !== L.length) err('roteiro_linhas', `o roteiro tem ${L.length} linhas, mas há ${shots.length} tomadas — cada linha do roteiro vira exatamente UMA tomada.`)
    }
    if (scenes.characterStyle === 'bola') listaDoRoteiro(plano, scenes, shots, publicDir, err)
    const noActor = sc.filter((s2) => !(s2.actors && s2.actors.length)).length
    if (sc.length && noActor / sc.length > 0.25) err('planos', `${noActor} de ${sc.length} tomadas sem personagem (máximo 25%).`)
  }
  return errors
}

// v72h: LISTA DO ROTEIRO (aba 2D) — antes de montar, a Miku lista o que CADA frase precisa mostrar e como vai resolver.
// plano.lista = [{ "tomada": 1, "precisa": [{ "o": "guarda-chuva", "usa": "segura:guarda_chuva" }, { "o": "chuva", "usa": "fx:chuva" }] }]
// usa: "segura:<item ou adesivo:id>" | "fx:<efeito>" | "adesivo:<id>" (desenho novo, no chão) | "fundo" (já desenhado no fundo) | "ator:<nome>" | "rosto:<expressão>"
// Nada "faltando"; e o scenes.json precisa fazer o que a lista promete (senão a frase sai sem a ação).
function listaDoRoteiro(plano, scenes, shots, publicDir, err) {
  let schema = {}; try { schema = require('./scene-schema.cjs') } catch {}
  const ITENS = schema.ITENS_2D || [], ADES = schema.ADESIVO_RE || /^adesivo:[a-z0-9_-]{1,40}$/
  const fxIds = new Set(Object.keys((CATALOG && CATALOG.fx) || {}))
  const L = Array.isArray(plano.lista) ? plano.lista : null
  // v73p: na aba 2D todo lugar precisa de FUNDO DESENHADO (place_background); peças 3D de caixinha deixam o vídeo pobre e igual em todos
  const semFundo = [...new Set((scenes.scenes || []).map((s) => s.set))].filter((k) => !(scenes.places && scenes.places[k] && scenes.places[k].fundo))
  // v73r: dois personagens com o mesmo visual (mesmo id do catálogo e mesmas trocas) = elenco repetido
  const vistos = {}
  for (const [nome, c] of Object.entries((scenes.cast) || {})) {
    if (!c || typeof c !== 'object' || c.identico === true || /duplo|g[eê]meo|clone|s[oó]sia|espelho/i.test(nome)) continue // gêmeo/duplo/clone de propósito (ou "identico": true no cast)
    const k = JSON.stringify([c.bola, c.troca || null, c.spec || null]); if (vistos[k]) err('cast', `"${vistos[k]}" e "${nome}" têm o MESMO visual. Cada personagem da história precisa ser diferente: troque o id do catálogo, a roupa, o cabelo, o chapéu e as cores, ou crie um novo com character_2d_create. (Só se a história pede gêmeos/duplo/clone: "identico": true no cast.)`); else vistos[k] = nome
  }
  if (semFundo.length) err('fundo', `o lugar "${semFundo.join('", "')}" não tem fundo desenhado. Use place_background { episode, place, descricao } para CADA lugar da história (fundo novo, horizontal, cheio de detalhes) em vez de peças 3D.`)
  const ajuda = 'Etapa LISTA DO ROTEIRO (aba 2D): para CADA tomada escreva em plano.lista o que a frase precisa mostrar e como: [{ "tomada": 1, "precisa": [{ "o": "chuva", "usa": "fx:chuva" }, { "o": "guarda-chuva", "usa": "segura:guarda_chuva" }, { "o": "ralo", "usa": "adesivo:ralo" }] }]. Objeto que não está na lista fixa = item_2d_create ANTES de montar.'
  if (!L) { err('lista', `falta a lista do roteiro. ${ajuda}`); return }
  const temAdesivo = (id) => !publicDir || fs.existsSync(path.join(publicDir, 'adesivos', `${id}.png`))
  for (const s of scenes.scenes || []) {
    const n = Number(s.shot), ent = L.find((x) => x && Number(x.tomada) === n)
    if (!ent || !Array.isArray(ent.precisa) || !ent.precisa.length) { err(`lista.tomada ${n}`, `liste o que a frase${shots ? ` "${String((shots.find((x) => Number(x.id) === n) || {}).text || '').slice(0, 50)}"` : ''} precisa mostrar (pelo menos 1 coisa: objeto, efeito ou ação). ${ajuda}`); continue }
    const seg = new Set(); for (const a of s.actors || []) { if (a && a.segura) seg.add(a.segura); for (const c of (a && a.then) || []) if (c && c.segura) seg.add(c.segura) }
    const fx = new Set((s.fx || []).map((f) => f && f.type)), adFx = new Set((s.fx || []).filter((f) => f && f.type === 'adesivo').map((f) => f.id))
    const atores = new Set((s.actors || []).map((a) => a && a.who))
    // v72r: um item pode juntar várias coisas ("ator:vigia; adesivo:cavalo") — confere cada uma
    const itens = []; for (const p of ent.precisa) { const us = String((p && p.usa) || '').split(/s*[;,+]s*/).filter(Boolean); if (us.length > 1) for (const u2 of us) itens.push({ o: p.o, usa: u2 }); else itens.push(p) }
    for (const p of itens) {
      const o = String((p && p.o) || '').trim(); let u = String((p && p.usa) || '').trim()
      if (!u.includes(':') && scenes.cast && scenes.cast[u]) u = `ator:${u}` // nome do personagem sem "ator:"
      const w = `lista.tomada ${n} ("${o.slice(0, 30)}")`
      if (!o || !u) { err(w, 'cada item precisa de "o" (o que a frase pede) e "usa" (como aparece).'); continue }
      if (/^falt/i.test(u)) { err(w, `ainda está faltando — resolva ANTES de montar: item_2d_create (desenho novo), fundo desenhado ou pergunte ao usuário.`); continue }
      const [tipo, ...r] = u.split(':'), v = r.join(':')
      if (tipo === 'segura') {
        if (!ITENS.includes(v) && !ADES.test(v)) err(w, `"${v}" não existe para segurar. Itens: ${ITENS.join(', ')}; ou crie com item_2d_create e use "segura:adesivo:<id>".`)
        else if (ADES.test(v) && !temAdesivo(v.slice(8))) err(w, `o adesivo "${v.slice(8)}" ainda não foi criado: item_2d_create { id: "${v.slice(8)}", descricao } antes de montar.`)
        else if (!seg.has(v)) err(w, `a lista diz que alguém segura "${v}", mas a cena ${n} não tem "segura": "${v}".`)
      } else if (tipo === 'fx') {
        if (!fxIds.has(v)) err(w, `efeito "${v}" não existe (veja get_scene_catalog → fx).`)
        else if (!fx.has(v)) err(w, `a lista promete o efeito "${v}", mas a cena ${n} não tem fx "${v}".`)
      } else if (tipo === 'adesivo') {
        if (!/^[a-z0-9_-]{1,40}$/.test(v)) err(w, 'use "adesivo:<id>".')
        else if (!temAdesivo(v)) err(w, `o adesivo "${v}" ainda não foi criado: item_2d_create { id: "${v}", descricao } antes de montar.`)
        else if (!adFx.has(v) && !seg.has(`adesivo:${v}`)) err(w, `a cena ${n} não mostra o adesivo "${v}" (fx { "type": "adesivo", "id": "${v}" } ou "segura": "adesivo:${v}").`)
      } else if (tipo === 'ator') {
        if (!atores.has(v)) err(w, `a lista diz que "${v}" aparece, mas a cena ${n} não tem esse ator.`)
      } else if (!['fundo', 'rosto'].includes(tipo)) err(w, `"usa" deve começar com segura:, fx:, adesivo:, fundo, ator: ou rosto: (veio "${u}").`)
    }
  }
  // v73o: a MESMA coisa em quase todas as tomadas = lista copiada, não lida frase por frase (ex.: "segura:moeda" em 12 de 12)
  const lista = (scenes.scenes || []).map((s) => { const ent = L.find((x) => x && Number(x.tomada) === Number(s.shot)); return [...new Set(((ent && ent.precisa) || []).flatMap((p) => String((p && p.usa) || '').split(/\s*[;,+]\s*/)).filter((u) => /^(segura|fx|adesivo):/.test(u)))].sort().join(' + ') }).filter(Boolean)
  const cont = {}; for (const k of lista) cont[k] = (cont[k] || 0) + 1
  const [topo, vezes] = Object.entries(cont).sort((a, b) => b[1] - a[1])[0] || ['', 0]
  if ((scenes.scenes || []).length >= 5 && vezes >= 4 && vezes > (scenes.scenes || []).length * 0.6) err('lista', `"${topo}" aparece em ${vezes} de ${(scenes.scenes || []).length} tomadas: a lista parece copiada. Leia cada frase e liste SÓ o que ela cita (o objeto, o efeito, o lugar). Frase que não cita objeto nenhum usa só ator:/rosto:/fundo, sem repetir o mesmo objeto na mão.`)
}

function checkEpisode(epDir) {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(epDir, f), 'utf8')) } catch { return null } }
  const plano = read('plano.json')
  return validatePlano(plano, { scenes: read('scenes.json'), shots: read('shots.json'), publicDir: path.join(epDir, '..', '..', 'public') })
}

module.exports = { validatePlano, checkEpisode }
if (require.main === module) {
  const ep = (process.argv.find((a) => a.startsWith('--ep=')) || '').slice(5)
  const errs = checkEpisode(path.join(__dirname, '..', 'episodes', ep))
  if (errs.length) { console.error(`[plano] ${errs.length} problema(s):\n- ` + errs.join('\n- ')); process.exit(1) }
  console.log('[plano] OK — todos os portões do plano de geração passaram')
}
