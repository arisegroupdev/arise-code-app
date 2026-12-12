'use strict'
// v6.6: MEMÓRIA DE ERROS DOS VÍDEOS — vale para TODOS os projetos de vídeo (não só o atual).
// A Miku lê as lições antes de planejar cada vídeo e registra uma lição nova sempre que:
//  - um portão do plano bloqueia ([plano] BLOQUEADO) — registro automático;
//  - as medidas do render dão NÃO;
//  - o usuário reclama de algo no vídeo.
// Lições base (dos erros já analisados) vêm de skills/animated-shorts/references/licoes-base.json.
const fs = require('node:fs')
const path = require('node:path')

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const clip = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n)

function createVideoLessons({ file, seedFile }) {
  const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }
  const load = () => { const d = readJson(file); return Array.isArray(d && d.lessons) ? d.lessons : [] }
  const save = (lessons) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify({ schemaVersion: 1, lessons }, null, 2), 'utf8')
    fs.renameSync(tmp, file)
  }
  const seed = () => { const d = seedFile ? readJson(seedFile) : null; return Array.isArray(d && d.lessons) ? d.lessons.map((l) => ({ ...l, origem: l.origem || 'base' })) : [] }

  function add({ problema, causa = '', regra, origem = 'agente', projeto = '' }) {
    const r = clip(regra, 400)
    if (r.length < 12) throw new Error('A lição precisa de uma "regra" clara (o que fazer da próxima vez), com pelo menos 12 caracteres.')
    const lessons = load()
    const key = norm(r)
    const hit = lessons.find((l) => norm(l.regra) === key)
    const now = new Date().toISOString()
    if (hit) { hit.vezes = (hit.vezes || 1) + 1; hit.ultima = now; if (problema) hit.problema = clip(problema, 300); save(lessons); return { saved: true, repeated: true, vezes: hit.vezes, regra: hit.regra } }
    lessons.push({ problema: clip(problema, 300), causa: clip(causa, 300), regra: r, origem, projeto: clip(projeto, 80), vezes: 1, criada: now, ultima: now })
    lessons.sort((a, b) => (b.vezes || 1) - (a.vezes || 1) || String(b.ultima).localeCompare(String(a.ultima)))
    save(lessons.slice(0, 80))
    return { saved: true, repeated: false, total: Math.min(80, lessons.length), regra: r }
  }

  // erros do portão do plano viram lições automáticas (uma por tipo de erro, contando repetições)
  function recordGateErrors(text, projeto = '') {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/^\s*-\s*/, '').trim()).filter((l) => /^(plano\.|cenario|tomada|scenes\.places|planos|loop|duração|narração)/.test(l))
    const done = new Set()
    let n = 0
    for (const l of lines.slice(0, 12)) {
      const kind = l.replace(/"[^"]*"/g, '…').replace(/\d+/g, '#').slice(0, 90)
      if (done.has(kind)) continue
      done.add(kind)
      try { add({ problema: `Portão do plano bloqueou: ${clip(l, 220)}`, regra: `Antes dos stills, confira: ${clip(l.replace(/^[^:]+:\s*/, ''), 300)}`, origem: 'automatico', projeto }); n++ } catch {}
    }
    return n
  }

  function format(limit = 25) {
    const own = load()
    const all = [...own, ...seed().filter((s) => !own.some((o) => norm(o.regra) === norm(s.regra)))]
    if (!all.length) return ''
    return all.slice(0, limit).map((l, i) => `${i + 1}. ${l.regra}${l.problema ? ` (erro visto: ${clip(l.problema, 140)}${(l.vezes || 1) > 1 ? `; repetido ${l.vezes}x` : ''})` : ''}`).join('\n')
  }

  return { add, load, format, recordGateErrors }
}

module.exports = { createVideoLessons }
