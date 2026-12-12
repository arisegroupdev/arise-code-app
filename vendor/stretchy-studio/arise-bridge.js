// ARISE CODE — painel dentro do Stretchy Studio: abre o personagem sozinho, movimentos prontos,
// salvar personagem e gerar vídeo (.mp4 com fundo + .webm transparente). Só roda com ?arise=<id>.
(function () {
  const ID = new URLSearchParams(location.search).get('arise')
  if (!ID || !window.ariseAnim) return
  const api = window.ariseAnim
  const espera = (fn, ms = 30000) => new Promise((ok, erro) => {
    const t0 = Date.now(); (function laco() { const v = fn(); if (v) return ok(v); if (Date.now() - t0 > ms) return erro(new Error('tempo esgotado')); setTimeout(laco, 150) })()
  })
  const FPS = 24

  // ---------- movimentos (graus; 0 = pose da imagem). E = braço do lado esquerdo da tela ----------
  const BASE = { rA: -98, rE: -8, lA: 62, lE: 8, head: 0, torso: 0, y: 0, boca: 0 }
  const MOV = {
    parada: { nome: 'Parada (respirando)', f: t => ({ head: Math.sin(t * 2) * 2, torso: Math.sin(t * 1.6) * 0.8 }) },
    falando: { nome: 'Falando', f: t => ({ boca: Math.abs(Math.sin(t * 9)), head: Math.sin(t * 3) * 3, lA: 45 + Math.sin(t * 2) * 10, lE: -10 }) },
    acenando: { nome: 'Acenando', f: t => ({ lA: -62, lE: -20 + Math.sin(t * 11) * 30, head: Math.sin(t * 5) * 3 }) },
    andando: { nome: 'Andando', f: t => { const w = Math.sin(t * 9); return { rA: -98 + w * 14, lA: 62 + w * 14, y: -Math.abs(w) * 8, torso: w * 1.5, head: w * 1 } } },
    apontando: { nome: 'Apontando', f: t => ({ lA: -12 + Math.sin(t * 3) * 2, lE: 0, head: 4 }) },
    comemorando: { nome: 'Comemorando', f: t => { const s = Math.abs(Math.sin(t * 7)); return { rA: 22, rE: 15 + Math.sin(t * 14) * 18, lA: -45, lE: -15 - Math.sin(t * 14) * 18, y: -s * 40 } } },
    pulando: { nome: 'Pulando', f: t => { const s = Math.abs(Math.sin(t * 4)); return { rA: -40, lA: 10, y: -s * 70, head: -s * 3 } } },
    triste: { nome: 'Triste', f: t => ({ rA: -104, rE: -2, lA: 68, lE: 2, head: 8 + Math.sin(t * 2) * 1.5, torso: 2 }) },
    surpresa: { nome: 'Surpresa', f: t => ({ rA: -30, rE: -40, lA: -10, lE: 40, head: -4, y: -Math.max(0, Math.sin(t * 6)) * 6, boca: 0.9 }) },
  }
  let sequencia = ['parada', 'acenando', 'falando']
  let segPor = 3

  const no = (P, nome) => P.getState().project.nodes.find(n => n.name === nome)

  function montarAnimacao() {
    const A = window.__arise; const P = A.P
    const fala = sequencia.some(k => k === 'falando' || k === 'surpresa')
    // ponto de giro da boca e dos olhos no meio da própria camada (o padrão é o meio da imagem toda)
    P.getState().updateProject(proj => {
      for (const n of proj.nodes) {
        if (n.type === 'part' && /^(mouth|eyelash-[lr]|irides-[lr]|eyewhite-[lr])$/.test(n.name) && n.imageBounds) {
          n.transform.pivotX = (n.imageBounds.minX + n.imageBounds.maxX) / 2
          n.transform.pivotY = (n.imageBounds.minY + n.imageBounds.maxY) / 2
        }
      }
      // braços na frente da roupa (com os braços abaixados eles passam por cima do vestido)
      const roupa = Math.max(...proj.nodes.filter(n => n.type === 'part' && /^(topwear|bottomwear|neck)$/.test(n.name)).map(n => n.draw_order), -1)
      let extra = 0.3
      for (const n of proj.nodes) if (n.type === 'part' && /^handwear/.test(n.name) && n.draw_order < roupa) { n.draw_order = roupa + extra; extra += 0.1 }
    }, { skipHistory: true })
    const total = sequencia.length * segPor
    const quadros = Math.round(total * FPS)
    const atual = { ...BASE }
    const amostras = []
    for (let i = 0; i <= quadros; i++) {
      const t = i / FPS
      const k = sequencia[Math.min(sequencia.length - 1, Math.floor(t / segPor))]
      const alvo = { ...BASE, ...MOV[k].f(t - Math.floor(t / segPor) * segPor) }
      const r = i === 0 ? 1 : (k === 'andando' || k === 'comemorando' || k === 'acenando' || k === 'falando' || k === 'pulando') ? 0.4 : 0.18
      for (const c in atual) atual[c] += (alvo[c] - atual[c]) * r
      // piscar: fecha 0,12 s a cada 2,8 s
      const piscar = (t % 2.8) > 2.68 ? 1 : 0
      amostras.push({ t, ...atual, piscar })
    }
    const tracks = []
    const trilha = (nome, prop, valor) => {
      const n = no(P, nome); if (!n) return
      const base = prop === 'opacity' ? (n.opacity ?? 1) : (n.transform?.[prop] ?? (prop.startsWith('scale') ? 1 : 0))
      tracks.push({ nodeId: n.id, property: prop, keyframes: amostras.map(a => ({ time: Math.round(a.t * 1000), value: valor(a, base), easing: 'linear' })) })
    }
    trilha('rightArm', 'rotation', (a, b) => b + a.rA)
    trilha('rightElbow', 'rotation', (a, b) => b + a.rE)
    trilha('leftArm', 'rotation', (a, b) => b + a.lA)
    trilha('leftElbow', 'rotation', (a, b) => b + a.lE)
    trilha('head', 'rotation', (a, b) => b + a.head)
    trilha('torso', 'rotation', (a, b) => b + a.torso)
    trilha('root', 'y', (a, b) => b + a.y)
    for (const L of ['l', 'r']) {
      trilha('irides-' + L, 'scaleY', (a) => a.piscar ? 0.08 : 1)
      trilha('eyewhite-' + L, 'scaleY', (a) => a.piscar ? 0.08 : 1)
      trilha('eyelash-' + L, 'scaleY', (a) => a.piscar ? 0.35 : 1)
    }
    if (fala) trilha('mouth', 'scaleY', (a) => 0.35 + a.boca * 0.75)
    const id = 'arise-' + Date.now()
    P.getState().updateProject(proj => {
      proj.animations = proj.animations.filter(x => !String(x.id).startsWith('arise-'))
      proj.animations.push({ id, name: 'ARISE', duration: Math.round(total * 1000), fps: FPS, tracks, audioTracks: [] })
    })
    A.E.getState().setEditorMode?.('animation')
    A.A.setState({ activeAnimationId: id, fps: FPS, startFrame: 0, endFrame: quadros, currentTime: 0, isPlaying: true })
    return { id, total }
  }

  async function gerarVideo(fundo, nomeVideo) {
    const A = window.__arise
    let anim = A.P.getState().project.animations.find(x => String(x.id).startsWith('arise-'))
    if (!anim) { montarAnimacao(); anim = A.P.getState().project.animations.find(x => String(x.id).startsWith('arise-')) }
    A.A.setState({ isPlaying: false })
    const cv = A.P.getState().project.canvas
    const lado = 1080, esc = lado / Math.max(cv.width, cv.height)
    const W = Math.round(cv.width * esc / 2) * 2, H = Math.round(cv.height * esc / 2) * 2
    const n = Math.max(1, Math.round(anim.duration / 1000 * FPS))
    const sessao = await api.videoInicio(ID)
    for (let i = 0; i < n; i++) {
      status(`Gerando vídeo: quadro ${i + 1} de ${n}`)
      const url = A.capture.current({ animId: anim.id, timeMs: i * 1000 / FPS, bgEnabled: false, bgColor: '#000000', exportWidth: W, exportHeight: H, format: 'png', quality: 0.92, cropOffset: null })
      await api.videoQuadro(sessao, i, url)
      await new Promise(r => setTimeout(r, 0))
    }
    status('Montando o vídeo...')
    const r = await api.videoFim(sessao, { fps: FPS, fundo, nome: nomeVideo })
    status('Vídeo pronto: ' + r.nome)
    return r
  }

  async function salvar() {
    const A = window.__arise
    const blob = await A.saveProject(A.P.getState().project)
    await api.salvarProjeto(ID, new Uint8Array(await blob.arrayBuffer()))
    status('Personagem salvo.')
  }

  // ---------- painel ----------
  let elStatus
  function status(m) { if (elStatus) elStatus.textContent = m }
  function painel() {
    const css = document.createElement('style')
    css.textContent = `#arise-p{position:fixed;right:12px;bottom:12px;z-index:99999;width:300px;background:#141821;color:#e8ecf3;border:1px solid #3b82f6;border-radius:10px;font:13px system-ui;box-shadow:0 8px 30px #0008}
#arise-p h3{margin:0;padding:9px 12px;font-size:13px;background:#1d4ed8;border-radius:9px 9px 0 0;display:flex;justify-content:space-between;cursor:pointer}
#arise-p .c{padding:10px 12px;display:grid;gap:8px}#arise-p.min .c{display:none}
#arise-p .chips{display:flex;flex-wrap:wrap;gap:4px}#arise-p .chip{background:#26304a;border:1px solid #3a4766;border-radius:12px;padding:3px 8px;cursor:pointer;font-size:12px}
#arise-p .chip.seq{background:#1e3a8a}#arise-p button.b{background:#2563eb;color:#fff;border:0;border-radius:6px;padding:7px;cursor:pointer;font-weight:600}
#arise-p button.s{background:#26304a}#arise-p select,#arise-p input{background:#0d1017;color:#e8ecf3;border:1px solid #3a4766;border-radius:5px;padding:4px}
#arise-p small{color:#9aa6bd}#arise-p .st{color:#86efac;min-height:16px}`
    document.head.append(css)
    const p = document.createElement('div'); p.id = 'arise-p'
    p.innerHTML = `<h3><span>ARISE — Movimentos e vídeo</span><span>▾</span></h3><div class="c">
<small>1) Confira os pontos amarelos do esqueleto (arraste se precisar) e clique em <b>Finish Setup</b>.</small>
<div><small>2) Clique nos movimentos na ordem em que ela vai fazer:</small><div class="chips" id="ap-mov"></div></div>
<div><small>Sequência (clique para tirar):</small><div class="chips" id="ap-seq"></div></div>
<label><small>Segundos por movimento </small><select id="ap-seg"><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label>
<button class="b" id="ap-ver">▶ Ver a animação</button>
<label><small>Fundo do .mp4 </small><select id="ap-fundo"><option value="verde">Verde (chroma)</option><option value="branco">Branco</option><option value="preto">Preto</option></select></label>
<input id="ap-nome" placeholder="Nome do vídeo (opcional)">
<button class="b" id="ap-video">🎬 Gerar vídeo</button>
<button class="b s" id="ap-salvar">💾 Salvar personagem</button>
<div class="st" id="ap-st"></div></div>`
    document.body.append(p)
    elStatus = p.querySelector('#ap-st')
    p.querySelector('h3').onclick = () => p.classList.toggle('min')
    const desenha = () => {
      p.querySelector('#ap-mov').innerHTML = Object.entries(MOV).map(([k, m]) => `<span class="chip" data-k="${k}">${m.nome}</span>`).join('')
      p.querySelector('#ap-seq').innerHTML = sequencia.map((k, i) => `<span class="chip seq" data-i="${i}">${i + 1}. ${MOV[k].nome}</span>`).join('') || '<small>vazia</small>'
    }
    p.addEventListener('click', e => {
      const c = e.target.closest('.chip'); if (!c) return
      if (c.dataset.k) sequencia.push(c.dataset.k); else sequencia.splice(+c.dataset.i, 1)
      desenha()
    })
    p.querySelector('#ap-seg').onchange = e => { segPor = +e.target.value }
    const seguro = fn => async () => { try { if (!sequencia.length) return status('Escolha pelo menos 1 movimento.'); await fn() } catch (err) { console.error(err); status('Erro: ' + (err.message || err)) } }
    p.querySelector('#ap-ver').onclick = seguro(async () => { const r = montarAnimacao(); status(`Animação de ${r.total} s pronta (aba Animation).`) })
    p.querySelector('#ap-video').onclick = seguro(async () => { montarAnimacao(); await gerarVideo(p.querySelector('#ap-fundo').value, p.querySelector('#ap-nome').value.trim()) })
    p.querySelector('#ap-salvar').onclick = seguro(salvar)
    desenha()
  }

  async function abrir() {
    await espera(() => document.body && window.__arise)
    painel()
    const inp = await espera(() => document.querySelector('input[type=file]'))
    status('Abrindo o personagem...')
    const arq = await api.arquivo(ID)
    const dt = new DataTransfer(); dt.items.add(new File([arq.dados], arq.nome))
    inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }))
    status(arq.nome.endsWith('.stretch') ? 'Personagem aberto.' : 'Camadas abertas: clique em Continue, confira o esqueleto e Finish Setup.')
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', abrir); else abrir()
})()
