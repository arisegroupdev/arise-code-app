'use strict'
// Testes do motor por cenas: catálogo x código, validador, episódio de exemplo e atualização segura do motor.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createVideoProduction } = require('../electron/video-production.cjs')

const kit = path.join(__dirname, '..', 'skills', 'animated-shorts', 'kit')
const { validateScenes, loadCatalog } = require(path.join(kit, 'scripts', 'scene-schema.cjs'))

async function main() {
  const catalog = loadCatalog()
  // 1) todo cenário do catálogo existe no código com as mesmas marcas
  const setsSource = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'sets.tsx'), 'utf8')
  for (const [id, def] of Object.entries(catalog.sets)) {
    const block = setsSource.match(new RegExp(`\\n  ${id}: \\{[\\s\\S]*?marks: \\{([\\s\\S]*?)\\} \\}`))
    assert.ok(block, `cenário ${id} do catálogo não existe em sets.tsx`)
    for (const mark of def.marks) assert.match(block[1], new RegExp(`\\b${mark}: \\{ pos:`), `marca ${id}.${mark} ausente em sets.tsx`)
  }
  // 2) movimentos, enquadramentos, efeitos e objetos do catálogo existem nos tipos
  const types = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'types.ts'), 'utf8')
  const framing = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'framing.ts'), 'utf8')
  for (const group of ['moves', 'shots', 'fx', 'props', 'actions', 'angles', 'times']) for (const key of Object.keys(catalog[group])) assert.match(types, new RegExp(`"${key}"`), `${group}.${key} não está em types.ts`)
  for (const group of ['emotions', 'frames']) for (const key of Object.keys(catalog[group])) assert.match(types, new RegExp(`"${key}"`), `${group}.${key} não está em types.ts`)
  // ângulos novos têm valores de câmera em framing.ts
  for (const angle of Object.keys(catalog.angles)) assert.match(framing, new RegExp(`\\b${angle}: -?\\d`), `ângulo ${angle} sem parâmetros em framing.ts`)
  // efeitos de emoção implementados
  const episodeSource = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'SceneEpisode.tsx'), 'utf8')
  for (const emotion of Object.keys(catalog.emotions).filter(e => e !== 'none')) assert.match(episodeSource, new RegExp(`emotion === "${emotion}"`), `emoção ${emotion} sem implementação`)
  // validador aceita os campos novos e recusa valores errados
  const okScene = { schemaVersion: 1, cast: { a: { hat: 'top', coat: '#123456' } }, scenes: [{ shot: 1, set: 'plain', camera: { shot: 'medium', move: 'swoop', angle: 'dutch_left', frame: 'left', cuts: 2 }, actors: [{ who: 'a', emotion: 'fume', lean: 0.5 }] }] }
  assert.deepEqual(validateScenes(okScene).errors, [])
  const badScene = JSON.parse(JSON.stringify(okScene)); badScene.scenes[0].camera.cuts = 5; badScene.scenes[0].actors[0].emotion = 'rage'; badScene.scenes[0].actors[0].lean = 3
  assert.equal(validateScenes(badScene).errors.length, 3)
  for (const move of Object.keys(catalog.moves).filter(m => m !== 'static')) assert.match(framing, new RegExp(`case "${move}"`), `movimento ${move} sem implementação em framing.ts`)
  const propsSource = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'props.tsx'), 'utf8')
  for (const prop of Object.keys(catalog.props)) assert.match(propsSource, new RegExp(`case "${prop}"`), `objeto ${prop} sem implementação`)
  // 3) aparência de personagem bate com draw.ts
  const draw = fsSync.readFileSync(path.join(kit, 'src', 'engine', 'draw.ts'), 'utf8')
  for (const [field, typeName] of [['hat', 'Hat'], ['eyes', 'Eyes'], ['mouth', 'Mouth'], ['arm', 'Arm'], ['prop', 'Prop']]) {
    const line = draw.match(new RegExp(`export type ${typeName} = ([^;]+);`))[1]
    const values = [...line.matchAll(/"([a-z]+)"/g)].map(m => m[1]).sort()
    assert.deepEqual([...catalog.character[field]].sort(), values, `catalog.character.${field} difere de draw.ts`)
  }
  // 3b) v3.3: personagens 3D — hats implementados, ações de pose, characterStyle e turn validados
  const toon3d = fsSync.readFileSync(path.join(kit, 'src', 'engine', 'Toon3D.tsx'), 'utf8')
  for (const hat of catalog.character.hat.filter(h => h !== 'none')) assert.match(toon3d, new RegExp(`case "${hat}"`), `chapéu 3D ${hat} sem implementação em Toon3D.tsx`)
  for (const arm of catalog.character.arm) assert.match(toon3d, new RegExp(`\\b${arm}: \\{ hand:`), `braço ${arm} sem alvo 3D`)
  for (const action of ['sit', 'crouch']) assert.ok(catalog.actions[action], `ação ${action} ausente do catálogo`)
  assert.match(episodeSource, /<Toon3D /, 'SceneEpisode precisa usar Toon3D')
  assert.match(episodeSource, /focusPoint=/, 'foco dinâmico ausente')
  const styled = { ...okScene, characterStyle: '3d', scenes: [{ ...okScene.scenes[0], actors: [{ who: 'a', action: 'sit', turn: -0.5 }] }] }
  assert.deepEqual(validateScenes(styled).errors, [])
  assert.equal(validateScenes({ ...styled, characterStyle: 'claymation' }).errors.length, 1)
  assert.equal(validateScenes({ ...styled, scenes: [{ ...styled.scenes[0], actors: [{ who: 'a', turn: 4 }] }] }).errors.length, 1)
  assert.ok(fsSync.readFileSync(path.join(kit, 'src', 'Root.tsx'), 'utf8').includes('"CastSheet3D"'), 'composição CastSheet3D ausente')
  const skillCatalog = JSON.parse(fsSync.readFileSync(path.join(__dirname, '..', 'skills', 'catalog.json'), 'utf8'))
  const p3d = skillCatalog.skills.find(s => s.id === 'personagens-3d')
  assert.ok(p3d && fsSync.existsSync(path.join(__dirname, '..', 'skills', p3d.file)), 'skill personagens-3d registrada com SKILL.md')
  const avTools = fsSync.readFileSync(path.join(__dirname, '..', 'electron', 'audiovisual-tools.cjs'), 'utf8')
  assert.match(avTools, /waitSeconds/, 'get_video_job precisa aceitar waitSeconds')
  const mainSource = fsSync.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8')
  assert.match(mainSource, /toolsEnabledNow: true/, 'escolher a skill audiovisual precisa liberar as ferramentas na mesma resposta')
  assert.match(mainSource, /AUDIOVISUAL_SKILLS\.includes\(activeSkillId\) \? audiovisualTools/, 'personagens-3d também libera as ferramentas')
  // 3c) v3.4: cenografia presente nos cenários principais
  for (const piece of ['Saguaro', 'Semaphore', 'Umbrella', 'Bookshelf']) assert.match(setsSource, new RegExp(`<${piece} `), `cenografia ${piece} ausente em sets.tsx`)
  // 3d) v3.5: modos de voz — narration / dialogue / mixed, vozes distintas, falante presente na cena
  {
    const { KOKORO_VOICES } = require(path.join(kit, 'scripts', 'scene-schema.cjs'))
    const base = { ...okScene, cast: { a: { ...okScene.cast.a, voice: 'bm_george' }, b: { hat: 'bowler', coat: '#2f3b5c', voice: 'am_puck' } },
      scenes: [{ ...okScene.scenes[0], actors: [{ who: 'a' }, { who: 'b' }] }] }
    const ids = new Set([okScene.scenes[0].shot])
    const shot = (speaker) => [{ id: okScene.scenes[0].shot, text: 'Hi', ...(speaker ? { speaker } : {}) }]
    assert.deepEqual(validateScenes({ ...base, voiceMode: 'dialogue' }, { shotIds: ids, shots: shot('a') }).errors, [])
    assert.deepEqual(validateScenes({ ...base, voiceMode: 'mixed' }, { shotIds: ids, shots: shot() }).errors, [])
    assert.deepEqual(validateScenes(base, { shotIds: ids, shots: shot() }).errors, [])
    assert.equal(validateScenes({ ...base, voiceMode: 'dialogue' }, { shotIds: ids, shots: shot() }).errors.length, 1, 'dialogue exige speaker')
    assert.equal(validateScenes(base, { shotIds: ids, shots: shot('a') }).errors.length, 1, 'narration não aceita speaker')
    assert.equal(validateScenes({ ...base, voiceMode: 'karaoke' }, { shotIds: ids }).errors.length, 1)
    const same = JSON.parse(JSON.stringify(base)); same.cast.b.voice = 'bm_george'
    assert.equal(validateScenes({ ...same, voiceMode: 'dialogue' }, { shotIds: ids, shots: shot('a') }).errors.length, 1, 'vozes repetidas')
    const absent = JSON.parse(JSON.stringify(base)); absent.scenes[0].actors = [{ who: 'b' }]
    assert.equal(validateScenes({ ...absent, voiceMode: 'dialogue' }, { shotIds: ids, shots: shot('a') }).errors.length, 1, 'falante fora da cena')
    assert.equal(validateScenes({ ...base, cast: { ...base.cast, a: { ...base.cast.a, voice: 'xx_nope' } } }, { shotIds: ids }).errors.length, 1, 'voz inexistente')
    const voiceScript = fsSync.readFileSync(path.join(kit, 'scripts', 'voice.mjs'), 'utf8')
    for (const v of ['am_fenrir', 'bm_george', 'af_bella']) assert.ok(KOKORO_VOICES.includes(v) && voiceScript.includes(v), `voz ${v}`)
    assert.match(voiceScript, /voiceMode/, 'voice.mjs precisa seguir o voiceMode')
    assert.match(episodeSource, /mouthAt\(/, 'sincronia labial por sílabas ausente')
  }
  // 3e) v3.6: som segue a imagem + cenário town + nuvens
  {
    const soundSrc = fsSync.readFileSync(path.join(kit, 'scripts', 'sound.mjs'), 'utf8')
    for (const needle of ['efeitos automáticos', 'duckDb', 'scenes.json', 'existsSync(soundPath)', 'boom', 'chug', 'swoosh']) assert.ok(soundSrc.includes(needle), `sound.mjs v3.6 sem ${needle}`)
    assert.ok(!/add\(lowpass\(noise\(d, \(t\) => \(0\.6 \+ 0\.4/.test(soundSrc), 'vento contínuo antigo ainda presente')
    assert.ok(catalog.sets.town && catalog.sets.town.marks.includes('fountain'), 'cenário town no catálogo')
    assert.match(setsSource, /town: \{ Component: Town/, 'cenário town registrado em SETS')
    assert.match(episodeSource, /<Clouds /, 'nuvens 3D ausentes')
  }
  // 3f) v3.7: lugares montados — catálogo e código com as mesmas peças/bases; validação de bloqueio
  {
    const placesSrc = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'places.tsx'), 'utf8')
    const codePieces = [...placesSrc.matchAll(/^  ([a-z_]+): \{ render:/gm)].map(m => m[1]).sort()
    assert.deepEqual(codePieces, Object.keys(catalog.places.pieces).sort(), 'peças do catálogo e de places.tsx divergem')
    const codeBases = [...placesSrc.slice(placesSrc.indexOf('const BASES')).matchAll(/^  ([a-z_]+): \{ (?:interior: true, )?maxDist/gm)].map(m => m[1]).sort()
    assert.deepEqual(codeBases, Object.keys(catalog.places.bases).sort(), 'bases do catálogo e de places.tsx divergem')
    const place = { ...okScene, places: { loja: { base: 'room', pieces: [{ type: 'counter', at: [0, -2.6] }, { type: 'bottles', at: [0, -2.6], y: 1.12 }] } }, scenes: [{ ...okScene.scenes[0], set: 'loja' }] }
    assert.deepEqual(validateScenes(place, { shotIds: new Set([okScene.scenes[0].shot]) }).errors, [])
    const onMark = JSON.parse(JSON.stringify(place)); onMark.places.loja.pieces.push({ type: 'barrels', at: [0.3, 0.2] })
    assert.equal(validateScenes(onMark, { shotIds: new Set([okScene.scenes[0].shot]) }).errors.length, 1, 'peça em cima da marca')
    const inFront = JSON.parse(JSON.stringify(place)); inFront.places.loja.pieces.push({ type: 'shelf', at: [0, 3] })
    assert.equal(validateScenes(inFront, { shotIds: new Set([okScene.scenes[0].shot]) }).errors.length, 1, 'peça alta na frente da câmera')
    const unknown = JSON.parse(JSON.stringify(place)); unknown.places.loja.pieces.push({ type: 'spaceship', at: [5, -4] })
    assert.equal(validateScenes(unknown, { shotIds: new Set([okScene.scenes[0].shot]) }).errors.length, 1, 'peça inexistente')
    const clash = JSON.parse(JSON.stringify(place)); clash.places = { town: clash.places.loja }; clash.scenes[0].set = 'town'
    assert.ok(validateScenes(clash, { shotIds: new Set([okScene.scenes[0].shot]) }).errors.length >= 1, 'id de lugar não pode repetir cenário pronto')
    assert.match(episodeSource, /placeSet\(/, 'SceneEpisode precisa montar lugares')
  }
  // 3g) v3.9: regras do estilo — revelação, protagonista, grave só no impacto
  {
    const ids = new Set([okScene.scenes[0].shot])
    const rv = { ...okScene, scenes: [{ ...okScene.scenes[0], reveal: true, revealSound: 'braam' }] }
    assert.deepEqual(validateScenes(rv, { shotIds: ids }).errors, [])
    assert.equal(validateScenes({ ...okScene, scenes: [{ ...okScene.scenes[0], revealSound: 'kaboom' }] }, { shotIds: ids }).errors.length, 1)
    const three = [1, 2, 3].map(n => ({ ...okScene.scenes[0], shot: n, actors: n === 1 ? [{ who: 'a' }] : [] , focus: n === 1 ? undefined : 'set' }))
    assert.equal(validateScenes({ ...okScene, protagonist: 'a', scenes: three }, { shotIds: new Set([1, 2, 3]) }).errors.length, 1, 'protagonista fora da maioria das cenas')
    assert.equal(validateScenes({ ...okScene, protagonist: 'zz' }, { shotIds: ids }).errors.length, 1, 'protagonista inexistente')
    const snd = fsSync.readFileSync(path.join(kit, 'scripts', 'sound.mjs'), 'utf8')
    for (const needle of ['cine_hit', 'braam', 'QUIET', 'hp2(mus.L, MOOD === "piano" ? 90 : 200)', 'sc.reveal']) assert.ok(snd.includes(needle), `sound.mjs v3.9 sem ${needle}`)
    assert.ok(!snd.includes('pluck(semi(ch[0] - 12)'), 'baixo grave contínuo da trilha ainda presente')
  }
  // 3h) v4.1: animais 3D — arquivos inclusos, clipes existem nos GLB, validação, som de cada bicho no mixer
  {
    const AN = catalog.animals
    assert.ok(AN && Object.keys(AN.types).length >= 15, 'catálogo de animais ausente')
    const glbClips = file => { const b = fsSync.readFileSync(file); const n = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')); return (j.animations || []).map(a => a.name) }
    const snd = fsSync.readFileSync(path.join(kit, 'scripts', 'sound.mjs'), 'utf8')
    for (const [id, def] of Object.entries(AN.types)) {
      const file = path.join(kit, 'public', 'animals', def.file)
      assert.ok(fsSync.existsSync(file), `modelo do animal ${id} ausente (${def.file})`)
      const clips = glbClips(file)
      for (const [action, clip] of Object.entries(def.clips)) { assert.ok(AN.actions[action], `${id}: ação ${action} fora do catálogo`); assert.ok(clips.includes(clip), `${id}: clipe "${clip}" não existe em ${def.file}`) }
      if (def.sound !== 'none') assert.ok(new RegExp(`\\b${def.sound}: \\(\\)`).test(snd), `som ${def.sound} (${id}) sem síntese em sound.mjs`)
    }
    assert.ok(fsSync.existsSync(path.join(kit, 'public', 'animals', 'CREDITS.md')), 'créditos dos animais ausentes')
    const animalsSrc = fsSync.readFileSync(path.join(kit, 'src', 'scene', 'animals.tsx'), 'utf8')
    for (const s2 of new Set(Object.values(AN.types).map(d => d.sound).filter(x => x !== 'none'))) assert.match(animalsSrc, new RegExp(`\\b${s2}: \\[`), `pulsos visuais do som ${s2} ausentes`)
    assert.match(episodeSource, /<Animal3D /, 'SceneEpisode precisa desenhar os animais')
    const ids = new Set([1])
    const withDog = { ...okScene, scenes: [{ ...okScene.scenes[0], animals: [{ type: 'dog', action: 'run', path: 'across_right', sound: [0.4, 1.2], with: 'a', look: 'a', count: 2, scale: 1.2, color: '#aa5522' }] }] }
    assert.deepEqual(validateScenes(withDog, { shotIds: ids }).errors, [])
    const bad = { ...okScene, scenes: [{ ...okScene.scenes[0], animals: [{ type: 'dragon' }, { type: 'cow', action: 'fly' }, { type: 'turtle', sound: true }, { type: 'dog', with: 'zz' }, { type: 'fish', place: 'sky' }, { type: 'cat', count: 20 }] }] }
    assert.equal(validateScenes(bad, { shotIds: ids }).errors.length, 7, 'erros de animais: tipo, ação, som, with, sky, count e limite por cena')
    const onlyAnimal = { ...okScene, scenes: [{ shot: 1, set: 'street', focus: 'animals', camera: { shot: 'close', move: 'push_in' }, animals: [{ type: 'frog', sound: true }] }] }
    assert.deepEqual(validateScenes(onlyAnimal, { shotIds: ids }).errors, [], 'close só com animal (focus animals) é válido')
    assert.equal(validateScenes({ ...onlyAnimal, scenes: [{ ...onlyAnimal.scenes[0], animals: [] }] }, { shotIds: ids }).errors.length, 1, 'focus animals sem animal')
  }
  // 3i) v5: fichas canônicas — validador e biblioteca de modelos prontos (cada um válido e com folha)
  {
    const { validateHumanSpec } = require(path.join(kit, 'scripts', 'scene-schema.cjs'))
    const presets = JSON.parse(fsSync.readFileSync(path.join(kit, 'src', 'scene', 'canon-presets.json'), 'utf8'))
    for (const p of presets) {
      assert.deepEqual(validateHumanSpec(p.canon, catalog, p.id), [], `modelo ${p.id} inválido`)
      assert.ok(fsSync.statSync(path.join(kit, 'public', 'canon-presets', `${p.id}.jpg`)).size > 10000, `folha do modelo ${p.id} ausente`)
    }
    assert.equal(validateHumanSpec({ kind: 'animal', type: 'dragon' }, catalog).length, 1)
    assert.equal(validateHumanSpec({ age: 'baby', top: { type: 'cape' } }, catalog).length, 2)
    assert.ok(fsSync.existsSync(path.join(kit, 'scripts', 'canon-sheet.mjs')))
    // estilo "human": elenco com fichas, expr/gesture nos atores, animal do elenco via "who"
    const byId = Object.fromEntries(presets.map(p => [p.id, p]))
    const hum = { schemaVersion: 1, characterStyle: 'human', cast: { rosa: { canon: byId.vo_rosa.canon, voice: 'af_bella' }, caramelo: { canon: byId.caramelo.canon } },
      scenes: [{ shot: 1, set: 'street', camera: { shot: 'medium', move: 'push_in' }, actors: [{ who: 'rosa', expr: 'smile', gesture: 'wave' }], animals: [{ who: 'caramelo', action: 'idle', place: 'with' }] }] }
    assert.deepEqual(validateScenes(hum, { shotIds: new Set([1]) }).errors, [])
    const bad = JSON.parse(JSON.stringify(hum)); bad.scenes[0].actors.push({ who: 'caramelo' }); bad.scenes[0].actors[0].expr = 'laugh'; bad.cast.rosa = { hat: 'top', coat: '#000000' }
    const be = validateScenes(bad, { shotIds: new Set([1]) }).errors
    assert.ok(be.some(e => e.includes('é um animal')) && be.some(e => e.includes('laugh')) && be.some(e => e.includes('canon')), be.join(' | '))
    assert.ok(validateScenes({ ...hum, characterStyle: '3d' }, { shotIds: new Set([1]) }).errors.length > 0, 'fichas só no estilo human')
  }
  // 3j) v6.5: plano de geração — sem plano bloqueia; plano ruim aponta os portões
  {
    const { validatePlano } = require(path.join(kit, 'scripts', 'plano-check.cjs'))
    assert.ok(validatePlano(null).length === 1)
    const errs = validatePlano({ historia: 'The camera widens over the camp at night.' }, {})
    assert.ok(errs.some(e => e.includes('câmera')) && errs.some(e => e.includes('gancho')))
  }
  // 3k) v6.6: o caso ep2 (cela-elevador virou mina, riso em "Hope faded", planos vazios, objeto inexistente) é bloqueado; a versão certa passa
  {
    const { validatePlano } = require(path.join(kit, 'scripts', 'plano-check.cjs'))
    const shots = [1, 2, 3, 4].map(id => ({ id, text: ['He had one chance.', 'Hope faded.', 'The floor trembled.', 'The walls shook.'][id - 1] }))
    const base = { historia: 'Um prisioneiro preso numa cela que na verdade é um elevador.', estrutura: { gancho: 'uma única chance', escalada: 'tenta e falha', virada: 'é um elevador', final: 'ele escapa pela grade', loop: 'a cela desce vazia de novo' }, biblia: { epoca: 'industrial', lugar: 'prisão', horario: 'night', figurinos: { joe: 'uniforme cinza gasto, barba por fazer' } }, planos: shots.map(s => ({ shot: s.id, enquadramento: 'close', mostra: 'x', local: 'cela' })) }
    const bad = { ...base, cenario: { locais: [{ id: 'cela', descricao: 'interior da cela-elevador de aço', base: 'mine', pecas: ['rails'] }], objetos: [{ nome: 'correntes' }] } }
    const badScenes = { cast: { joe: {} }, places: { cela: { base: 'mine', pieces: [{ type: 'rails', at: [0, 0] }, { type: 'mine_cart', at: [1, 0] }] } }, scenes: [
      { shot: 1, set: 'cela', camera: { shot: 'close' }, actors: [{ who: 'joe', eyes: 'wide' }] },
      { shot: 2, set: 'cela', camera: { shot: 'close' }, actors: [{ who: 'joe', eyes: 'happy', mouth: 'grin', emotion: 'fume' }] },
      { shot: 3, set: 'cela', camera: { shot: 'wide' }, actors: [] },
      { shot: 4, set: 'cela', camera: { shot: 'wide' }, actors: [] }] }
    const e1 = validatePlano(bad, { scenes: badScenes, shots })
    for (const needle of ['elevator_cell', 'mine_cart', 'correntes', 'Hope faded', 'contraditória', 'sem personagem', 'dois planos seguidos']) assert.ok(e1.some(e => e.includes(needle)), `v6.6 deveria bloquear: ${needle}\n${e1.join('\n')}`)
    const good = { ...base, cenario: { locais: [{ id: 'cela', descricao: 'interior da cela-elevador de aço que desce por correntes', base: 'elevator_cell', pecas: ['chains', 'bell', 'grate'] }], objetos: [{ nome: 'correntes', usa: 'chains' }, { nome: 'bandeja', usa: 'tray' }] } }
    const goodScenes = { cast: { joe: {} }, places: { cela: { base: 'elevator_cell', pieces: [{ type: 'chains', at: [0, -1] }, { type: 'bell', at: [2, -3] }, { type: 'grate', at: [0, -3.4] }] } }, scenes: [
      { shot: 1, set: 'cela', camera: { shot: 'close' }, actors: [{ who: 'joe', eyes: 'wide', then: [{ at: 1, mouth: 'o' }] }] },
      { shot: 2, set: 'cela', camera: { shot: 'close' }, actors: [{ who: 'joe', eyes: 'sad', mouth: 'frown', prop: 'tray', emotion: 'tears' }] },
      { shot: 3, set: 'cela', camera: { shot: 'close' }, focus: 'props', props: [{ type: 'chain', moving: true }], actors: [] },
      { shot: 4, set: 'cela', camera: { shot: 'medium' }, actors: [{ who: 'joe', eyes: 'wide', mouth: 'o', emotion: 'sweat' }] }] }
    const e2 = validatePlano(good, { scenes: goodScenes, shots }).filter(e => !/duração|reações|close de OBJETO|rosto em close/.test(e))
    assert.deepEqual(e2, [], 'a versão certa do ep2 deveria passar nos portões v6.6')
  }
  // 3l) v6.6: sincronização local pelas pausas encaixa cada fala na tomada certa
  {
    const { alignByPauses, alignWithWords } = await import(require('node:url').pathToFileURL(path.join(kit, 'scripts', 'align-local.mjs')).href)
    const shots = [{ id: 1, text: 'He had one chance.' }, { id: 2, text: 'The chains groaned above him every single night.' }, { id: 3, text: 'The floor trembled.' }]
    const out = alignByPauses(shots, [{ start: 1.2, end: 1.7 }, { start: 3.7, end: 4.3 }], 6.15)
    assert.deepEqual(out.map(s => [s.start, s.end]), [[0, 1.2], [1.7, 3.7], [4.3, 6.15]])
    const w = alignWithWords(shots, [{ text: 'He', start: 0, end: 0.2 }, { text: 'had', start: 0.2, end: 0.5 }], out)
    assert.ok(w.shots.every(s => s.words.every(x => x.end >= x.start)))
  }
  // 4) episódio de exemplo é válido
  const shots = JSON.parse(fsSync.readFileSync(path.join(kit, 'episodes', 'exemplo', 'shots.json'), 'utf8'))
  const scenes = JSON.parse(fsSync.readFileSync(path.join(kit, 'episodes', 'exemplo', 'scenes.json'), 'utf8'))
  const result = validateScenes(scenes, { shotIds: new Set(shots.map(s => s.id)) })
  assert.deepEqual(result.errors, [])
  // 5) Root.tsx não depende de episódio específico
  const root = fsSync.readFileSync(path.join(kit, 'src', 'Root.tsx'), 'utf8')
  assert.doesNotMatch(root, /from "\.\/ep\d/, 'Root.tsx não pode importar episódios diretamente')
  assert.doesNotMatch(fsSync.readFileSync(path.join(kit, 'scripts', 'stills.mjs'), 'utf8'), /ep4a/, 'stills.mjs não pode ter episódio fixo')

  // 6) atualização do motor em projeto antigo: troca arquivos do motor, preserva episódios, faz backup
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-engine-upgrade-'))
  try {
    const skills = path.join(temp, 'skills'); const tpl = path.join(skills, 'animated-shorts', 'kit')
    await fs.mkdir(path.join(tpl, 'src', 'engine'), { recursive: true }); await fs.mkdir(path.join(tpl, 'scripts'), { recursive: true }); await fs.mkdir(path.join(tpl, 'episodes', 'ep1'), { recursive: true })
    await fs.writeFile(path.join(skills, 'video-engines.json'), JSON.stringify({ schemaVersion: 1, engines: [{ id: 'animated-shorts', skillId: 'animated-shorts', name: 'Animated Shorts' }] }))
    await fs.writeFile(path.join(tpl, 'package.json'), JSON.stringify({ dependencies: { remotion: '4' } })); await fs.writeFile(path.join(tpl, 'package-lock.json'), '{}')
    await fs.writeFile(path.join(tpl, 'src', 'index.ts'), 'v1'); await fs.writeFile(path.join(tpl, 'src', 'Root.tsx'), 'root v1'); await fs.writeFile(path.join(tpl, 'scripts', 'stills.mjs'), 'stills v1')
    await fs.writeFile(path.join(tpl, 'episodes', 'ep1', 'shots.json'), '[]')
    const engine = createVideoProduction({ skillsDirectory: skills, projectRoot: async id => path.join(temp, 'projects', id), dataDirectory: path.join(temp, 'jobs') })
    await engine.prepare('p1')
    const dest = path.join(temp, 'projects', 'p1', 'video-production', 'animated-shorts')
    await fs.mkdir(path.join(dest, 'episodes', 'ep7'), { recursive: true }); await fs.writeFile(path.join(dest, 'episodes', 'ep7', 'shots.json'), 'meu episódio')
    // kit novo
    await fs.writeFile(path.join(tpl, 'KIT_VERSION.json'), JSON.stringify({ version: '3.0.0' }))
    await fs.writeFile(path.join(tpl, 'src', 'Root.tsx'), 'root v2'); await fs.writeFile(path.join(tpl, 'scripts', 'stills.mjs'), 'stills v2')
    await fs.writeFile(path.join(tpl, 'package.json'), JSON.stringify({ dependencies: { remotion: '4', three: '0.170.0' } }))
    const again = await engine.prepare('p1')
    assert.equal(again.engineUpgrade.upgraded, true)
    assert.equal(await fs.readFile(path.join(dest, 'src', 'Root.tsx'), 'utf8'), 'root v2')
    assert.equal(await fs.readFile(path.join(dest, 'scripts', 'stills.mjs'), 'utf8'), 'stills v2')
    assert.equal(await fs.readFile(path.join(dest, 'episodes', 'ep7', 'shots.json'), 'utf8'), 'meu episódio')
    assert.equal(await fs.readFile(path.join(dest, again.engineUpgrade.backup, 'src', 'Root.tsx'), 'utf8'), 'root v1')
    assert.equal(JSON.parse(await fs.readFile(path.join(dest, 'package.json'), 'utf8')).dependencies.three, '0.170.0')
    const third = await engine.prepare('p1')
    assert.equal(third.engineUpgrade.upgraded, false, 'Mesma versão não reaplica a atualização')
  } finally { await fs.rm(temp, { recursive: true, force: true }) }
  console.log('Scene engine: catalog/code consistency, validator, example episode, dynamic Root and safe engine upgrade: PASS')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
