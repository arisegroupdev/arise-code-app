'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createSeries } = require('../electron/series.cjs')
const { seriesTools, seriesPrompt } = require('../electron/series-tools.cjs')

async function main() {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-series-'))
  try {
    const store = createSeries({ projectRoot: async id => path.join(temp, id), skillsDirectory: path.join(__dirname, '..', 'skills') })
    assert.equal(await store.load('p1'), null)
    await store.create('p1', { title: 'Tomato Wars', logline: 'Two rival salesmen fight over a miracle cure.' })
    await assert.rejects(() => store.create('p1', { title: 'x' }), /já tem uma série/)
    await store.update('p1', [
      { op: 'upsert_character', name: 'miles', displayName: 'Archibald Miles', personality: 'Greedy, charming', speech: 'fast talker', look: { hat: 'bowler', coat: '#2f3b5c', voice: 'am_puck' } },
      { op: 'upsert_character', name: 'phelps', displayName: 'Phelps', look: { hat: 'stripecap', coat: '#4f6b3a', beard: true, voice: 'am_fenrir' } },
      { op: 'upsert_place', id: 'farmacia', description: 'Farmácia de 1834', spec: { base: 'room', pieces: [{ type: 'counter', at: [0, -2.6] }] } },
      { op: 'add_rule', text: 'Ninguém usa telefone (1834).' },
      { op: 'add_thread', id: 'segredo', text: 'As pílulas não têm tomate', payoffIn: 's1e02' },
      { op: 'upsert_episode', code: 's1e01', title: 'Pilot', logline: 'Miles opens his shop.' },
      { op: 'upsert_episode', code: 's1e02', title: 'Rivals' }
    ])
    // visual inválido não é salvo (validador do motor)
    await assert.rejects(() => store.update('p1', [{ op: 'upsert_character', name: 'bad', look: { hat: 'sombrero', coat: '#000000' } }]), /inválido/)
    await assert.rejects(() => store.update('p1', [{ op: 'upsert_place', id: 'x1', spec: { base: 'room', pieces: [{ type: 'spaceship', at: [3, -3] }] } }]), /inválido/)
    let s = await store.load('p1')
    assert.equal(Object.keys(s.cast).length, 2)
    assert.ok(!s.cast.bad)
    // registra episódio 1, pacote do episódio 2 lembra do passado e da ponta a pagar
    await store.recordEpisode('p1', { code: 's1e01', summary: 'Miles sells tomato pills.', events: ['Miles abre a loja'], characterStates: { miles: 'rich and smug' }, threadsOpened: [{ id: 'carta', text: 'Carta anônima', payoffIn: 's1e03' }], status: 'renderizado' })
    const pack = await store.episodePack('p1', 's1e02')
    assert.equal(pack.lastEpisode.code, 's1e01')
    assert.equal(pack.cast.miles.currentState, 'rich and smug')
    assert.ok(pack.openThreads.find(t => t.id === 'segredo').dueNow, 'ponta com payoff no s1e02 precisa estar marcada')
    assert.ok(!pack.openThreads.find(t => t.id === 'carta').dueNow)
    assert.deepEqual(pack.rules, ['Ninguém usa telefone (1834).'])
    // v5: ficha canônica — validada, exige folha antes de aprovar, mudar a ficha derruba a aprovação
    const canon = { body: 'male', skin: '#d9a57f', iris: '#3a5a7a', hair: '#2a1d16', hairStyle: 'short', bangs: false, facialHair: 'beard', top: { type: 'suit', color: '#2d3645', accent: '#8a1f2a' }, bottom: { type: 'pants', color: '#2d3645' }, shoes: '#1a1410', accessories: { glasses: '#222222' } }
    await assert.rejects(() => store.update('p1', [{ op: 'upsert_character', name: 'miles', canon: { body: 'robot', top: { type: 'cape' } } }]), /inválida/)
    await store.update('p1', [{ op: 'upsert_character', name: 'miles', canon }])
    s = await store.load('p1')
    assert.equal(s.cast.miles.canonApproved, false); assert.equal(s.cast.miles.canonVersion, 1)
    assert.ok((await store.episodePack('p1', 's1e02')).canonPending.some(x => x.startsWith('miles')))
    await assert.rejects(() => store.approveCanon('p1', { name: 'miles', approved: true }), /Gere a folha/)
    const req = await store.canonSheetRequest('p1', 'miles')
    assert.equal(req.relative, 'serie/canon/miles-v1.png'); assert.ok(req.absolute.endsWith(path.join('serie', 'canon', 'miles-v1.png')))
    await store.setCanonSheet('p1', 'miles', req.relative)
    await store.approveCanon('p1', { name: 'miles', approved: true })
    s = await store.load('p1'); assert.equal(s.cast.miles.canonApproved, true)
    assert.match(await fs.readFile(path.join(temp, 'p1', 'serie', 'SERIE.md'), 'utf8'), /Ficha canônica v1: APROVADA/)
    await store.update('p1', [{ op: 'upsert_character', name: 'miles', canon: { ...canon, hairStyle: 'bald' } }])
    s = await store.load('p1'); assert.equal(s.cast.miles.canonApproved, false); assert.equal(s.cast.miles.canonVersion, 2); assert.equal(s.cast.miles.canonSheet, null)
    assert.ok(seriesTools.some(t => t.name === 'series_canon_sheet') && seriesTools.some(t => t.name === 'series_approve_character'))
    assert.match(seriesPrompt(null), /FICHAS CANÔNICAS/)
    // grupos dos canônicos: padrão, criar, mover personagem, renomear, apagar (personagens vão para "sem grupo")
    s = await store.load('p1')
    assert.deepEqual(s.groups.map(g => g.id), ['protagonistas', 'coadjuvantes', 'antagonistas', 'figurantes', 'animais'])
    await store.update('p1', [{ op: 'upsert_group', name: 'Família Silva' }, { op: 'upsert_character', name: 'miles', group: 'familia_silva' }, { op: 'upsert_character', name: 'phelps', group: 'Antagonistas' }])
    s = await store.load('p1'); assert.equal(s.cast.miles.group, 'familia_silva'); assert.equal(s.cast.phelps.group, 'antagonistas')
    await assert.rejects(() => store.update('p1', [{ op: 'upsert_character', name: 'miles', group: 'nao_existe' }]), /não existe/)
    await store.update('p1', [{ op: 'upsert_group', id: 'familia_silva', name: 'Os Silva' }, { op: 'move_group', id: 'familia_silva', delta: -1 }])
    s = await store.load('p1'); assert.equal(s.groups.find(g => g.id === 'familia_silva').name, 'Os Silva'); assert.equal(s.groups[4].id, 'familia_silva')
    assert.match(await fs.readFile(path.join(temp, 'p1', 'serie', 'SERIE.md'), 'utf8'), /### Os Silva/)
    await store.update('p1', [{ op: 'remove_group', id: 'familia_silva' }])
    s = await store.load('p1'); assert.equal(s.cast.miles.group, undefined); assert.ok(!s.groups.some(g => g.id === 'familia_silva'))
    // biblioteca de modelos prontos (pessoas e animais): adiciona com ficha + folha, aguardando aprovação
    const lib = await store.presets({ withImages: true })
    assert.ok(lib.length >= 25 && lib.some(p => p.kind === 'animal') && lib.some(p => p.kind === 'human'))
    assert.ok(lib.every(p => p.image && p.image.startsWith('data:image/jpeg')), 'toda ficha da biblioteca tem folha')
    const added = await store.addPreset('p1', 'caramelo', {})
    s = await store.load('p1')
    assert.equal(s.cast.caramelo.canon.kind, 'animal'); assert.equal(s.cast.caramelo.group, 'animais'); assert.equal(s.cast.caramelo.canonApproved, false)
    assert.ok((await fs.stat(path.join(temp, 'p1', added.sheet))).size > 1000)
    const again = await store.addPreset('p1', 'caramelo', {}); assert.equal(again.name, 'caramelo2')
    const r = await store.update('p1', [{ op: 'use_preset', preset: 'vo_rosa', displayName: 'Vó Rosa', group: 'figurantes' }])
    assert.ok(r.show && r.show[0].includes('serie/canon/vo_rosa-v1.jpg'))
    await assert.rejects(() => store.update('p1', [{ op: 'use_preset', preset: 'dragao' }]), /não existe na biblioteca/)
    // correção vira regra
    await store.logCorrection('p1', { text: 'Miles nunca grita.', episode: 's1e01' })
    s = await store.load('p1')
    assert.ok(s.rules.some(r => r.text === 'Miles nunca grita.' && r.fromCorrection))
    // personagem que saiu da história aparece como indisponível
    await store.update('p1', [{ op: 'upsert_character', name: 'phelps', status: 'ausente', currentState: 'fled town' }])
    assert.ok((await store.episodePack('p1', 's1e02')).unavailable.some(x => x.startsWith('phelps')))
    // sync: cânone restaura visual e lugar no scenes.json do episódio
    const epDir = path.join(temp, 'p1', 'video-production', 'animated-shorts', 'episodes', 's1e02')
    await fs.mkdir(epDir, { recursive: true })
    await fs.writeFile(path.join(epDir, 'scenes.json'), JSON.stringify({ schemaVersion: 1, cast: { miles: { hat: 'top', coat: '#ff0000' } }, scenes: [{ shot: 1, set: 'farmacia', camera: { shot: 'medium', move: 'push_in' }, actors: [{ who: 'miles' }, { who: 'phelps' }] }] }))
    const sync = await store.syncEpisode('p1', 's1e02')
    const synced = JSON.parse(await fs.readFile(path.join(epDir, 'scenes.json'), 'utf8'))
    assert.equal(synced.cast.miles.hat, 'bowler', 'visual de miles restaurado')
    assert.equal(synced.cast.phelps.voice, 'am_fenrir', 'phelps adicionado com visual do cânone')
    assert.equal(synced.places.farmacia.base, 'room', 'lugar da série injetado')
    assert.ok(sync.warnings.some(w => w.includes('phelps')))
    // v5: todos com ficha aprovada → episódio no estilo "human"; animal em actors vai para animals; elenco = fichas
    await store.approveCanon('p1', { name: 'vo_rosa' }); await store.approveCanon('p1', { name: 'caramelo' })
    const ep3 = path.join(temp, 'p1', 'video-production', 'animated-shorts', 'episodes', 's1e03')
    await fs.mkdir(ep3, { recursive: true })
    await fs.writeFile(path.join(ep3, 'scenes.json'), JSON.stringify({ schemaVersion: 1, cast: { vo_rosa: { hat: 'none', coat: '#aa0000' } }, scenes: [{ shot: 1, set: 'street', camera: { shot: 'medium', move: 'push_in' }, actors: [{ who: 'vo_rosa', action: 'talk' }, { who: 'caramelo' }] }] }))
    const sync3 = await store.syncEpisode('p1', 's1e03')
    const h = JSON.parse(await fs.readFile(path.join(ep3, 'scenes.json'), 'utf8'))
    // v6: fichas no estilo padrão (toon) → characterStyle 3d com o elenco vindo das fichas
    assert.equal(h.characterStyle, '3d', sync3.warnings.join('; '))
    assert.deepEqual(h.scenes[0].actors.map(a => a.who), ['vo_rosa'])
    assert.equal(h.scenes[0].animals[0].who, 'caramelo'); assert.equal(h.scenes[0].animals[0].type, 'dog')
    assert.equal(h.cast.vo_rosa.hairStyle, 'bun'); assert.equal(h.cast.vo_rosa.kind, undefined); assert.equal(h.cast.caramelo, undefined)
    const { validateScenes: vs } = require(path.join(__dirname, '..', 'skills', 'animated-shorts', 'kit', 'scripts', 'scene-schema.cjs'))
    assert.deepEqual(vs(h, { shotIds: new Set([1]) }).errors, [], 'episódio com fichas toon válido')
    // ficha no estilo humano continua funcionando (characterStyle human)
    const hs = (await store.load('p1')); hs.cast.vo_rosa.canon = JSON.parse(require('node:fs').readFileSync(path.join(__dirname, '..', 'skills', 'animated-shorts', 'kit', 'src', 'scene', 'canon-presets.json'), 'utf8')).find(p => p.id === 'caramelo') && { age: 'elder', body: 'female', hairStyle: 'bun', top: { type: 'sweater', color: '#8a2a3a' } }
    await fs.writeFile(path.join(temp, 'p1', 'serie', 'serie.json'), JSON.stringify(hs))
    await store.syncEpisode('p1', 's1e03')
    const hh = JSON.parse(await fs.readFile(path.join(ep3, 'scenes.json'), 'utf8'))
    assert.equal(hh.characterStyle, 'human'); assert.equal(hh.cast.vo_rosa.canon.age, 'elder')
    assert.deepEqual(vs(hh, { shotIds: new Set([1]) }).errors, [], 'episódio human válido')
    // sem aprovação: volta ao estilo antigo com aviso
    await store.approveCanon('p1', { name: 'caramelo', approved: false })
    const back = await store.syncEpisode('p1', 's1e03')
    assert.ok(back.warnings.some(w => w.includes('caramelo')))
    const old3 = JSON.parse(await fs.readFile(path.join(ep3, 'scenes.json'), 'utf8'))
    assert.equal(old3.characterStyle, '3d'); assert.equal(old3.scenes[0].animals[0].type, 'dog')
    assert.deepEqual(vs(old3, { shotIds: new Set([1]) }).errors, [], 'volta ao 3d válido')
    // arquivos legíveis e histórico
    const md = await fs.readFile(path.join(temp, 'p1', 'serie', 'SERIE.md'), 'utf8')
    assert.match(md, /Tomato Wars/); assert.match(md, /Miles nunca grita/)
    assert.ok((await fs.readdir(path.join(temp, 'p1', 'serie', 'historico'))).length >= 3, 'versões anteriores guardadas')
    // ferramentas e prompt
    assert.ok(seriesTools.every(t => t.name.startsWith('series_')))
    assert.match(seriesPrompt(await store.overview('p1')), /CORRIGIR SOZINHA/)
    console.log('Series (bíblia da série, memória de episódios, correções, cânone aplicado no scenes.json): PASS')
  } finally { await fs.rm(temp, { recursive: true, force: true }) }
}
main().catch(e => { console.error(e); process.exit(1) })
