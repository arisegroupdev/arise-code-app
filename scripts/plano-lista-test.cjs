// v73o: o plano-check trava a lista do roteiro copiada (mesmo objeto em quase todas as tomadas)
const assert = require('node:assert/strict')
const { validatePlano } = require('../skills/animated-shorts/kit/scripts/plano-check.cjs')
const cena = n => ({ shot: n, actors: [{ who: 'a', segura: 'moeda' }] })
const cenas = { characterStyle: 'bola', cast: { a: { bola: 'chico' } }, scenes: Array.from({ length: 8 }, (_, i) => cena(i + 1)) }
const lista = Array.from({ length: 8 }, (_, i) => ({ tomada: i + 1, precisa: [{ o: 'moeda', usa: 'segura:moeda' }] }))
const erros = validatePlano({ lista }, { scenes: cenas, shots: [], publicDir: '' })
assert.ok(erros.some(e => /parece copiada/.test(e)), 'devia travar a lista copiada')
const variada = lista.map((x, i) => i < 2 ? x : { tomada: x.tomada, precisa: [{ o: 'rosto', usa: 'ator:a' }] })
cenas.scenes.forEach((c, i) => { if (i >= 2) c.actors[0].segura = undefined })
assert.ok(!validatePlano({ lista: variada }, { scenes: cenas, shots: [], publicDir: '' }).some(e => /parece copiada/.test(e)))
assert.ok(erros.some(e => /não tem fundo desenhado/.test(e)), 'lugar sem fundo devia travar')
assert.ok(!validatePlano({ lista: variada }, { scenes: { ...cenas, places: { undefined: { fundo: 'fundos/x.png' } } }, shots: [], publicDir: '' }).some(e => /não tem fundo desenhado/.test(e)))
const dois = { ...cenas, cast: { a: { bola: 'chico' }, b: { bola: 'chico' } } }
assert.ok(validatePlano({ lista: variada }, { scenes: dois, shots: [], publicDir: '' }).some(e => /MESMO visual/.test(e)), 'elenco repetido devia travar')
const tres = { ...cenas, cast: { a: { bola: 'chico' }, b: { bola: 'chico', troca: { hat: 'cap' } }, c: { bola: 'empresario_max' } } }
assert.ok(!validatePlano({ lista: variada }, { scenes: tres, shots: [], publicDir: '' }).some(e => /MESMO visual/.test(e)))
console.log('OK: lista copiada, lugar sem fundo e elenco repetido são travados')
