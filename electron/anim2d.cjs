// v71x: Animar personagem 2D (aba FERRAMENTAS).
// Imagem do usuário → See-Through (Hugging Face, grátis; separa em camadas pintadas por baixo, PSD)
// → editor Stretchy Studio (MIT, vendor/stretchy-studio) com o painel ARISE (movimentos prontos + vídeo).
// Pasta: <dados>/personagens-2d/<id>/ entrada.png, previa.jpg, camadas.psd, projeto.stretch, videos/, meta.json
const path = require('node:path')
const fs = require('node:fs/promises')
const os = require('node:os')
const { spawn } = require('node:child_process')

const SEE_THROUGH = 'https://24yearsold-see-through-demo.hf.space/gradio_api'

function run(cmd, args, ms = 600000) {
  return new Promise((ok, erro) => {
    const p = spawn(cmd, args, { windowsHide: true }); let err = ''
    const t = setTimeout(() => { p.kill(); erro(new Error('tempo esgotado')) }, ms)
    p.stderr.on('data', d => { err += d })
    p.on('error', e => { clearTimeout(t); erro(e) })
    p.on('close', c => { clearTimeout(t); c === 0 ? ok() : erro(new Error(err.slice(-400) || `ffmpeg saiu com ${c}`)) })
  })
}

function createAnim2d({ dataDir, ffmpeg = 'ffmpeg', token = async () => '' }) {
  const root = () => path.join(dataDir(), 'personagens-2d')
  const safe = id => { if (!/^[a-z0-9-]{3,60}$/.test(String(id))) throw new Error('Personagem inválido.'); return path.join(root(), id) }
  const existe = f => fs.access(f).then(() => true, () => false)
  const lerMeta = async id => JSON.parse(await fs.readFile(path.join(safe(id), 'meta.json'), 'utf8'))
  const gravarMeta = (id, m) => fs.writeFile(path.join(safe(id), 'meta.json'), JSON.stringify(m, null, 2))

  async function list() {
    await fs.mkdir(root(), { recursive: true })
    const out = []
    for (const id of await fs.readdir(root())) {
      try {
        const m = await lerMeta(id); const d = safe(id)
        const prev = path.join(d, 'previa.jpg')
        const videos = []
        for (const v of await fs.readdir(path.join(d, 'videos')).catch(() => [])) if (/\.(mp4|webm)$/i.test(v)) videos.push({ nome: v, arquivo: path.join(d, 'videos', v) })
        out.push({ ...m, previa: await existe(prev) ? 'data:image/jpeg;base64,' + (await fs.readFile(prev)).toString('base64') : '', temProjeto: await existe(path.join(d, 'projeto.stretch')), temCamadas: await existe(path.join(d, 'camadas.psd')), videos: videos.sort((a, b) => a.nome.localeCompare(b.nome)) })
      } catch {}
    }
    return out.sort((a, b) => (b.criado || 0) - (a.criado || 0))
  }

  // manda a imagem ao See-Through e baixa o PSD em camadas
  async function separar(id, onProgress = () => {}) {
    const d = safe(id); const entrada = path.join(d, 'entrada-branco.png')
    // fundo branco (o See-Through espera ilustração sem transparência)
    await run(ffmpeg, ['-loglevel', 'error', '-y', '-i', path.join(d, 'entrada.png'), '-filter_complex', 'color=white:s=16x16[c];[c][0:v]scale2ref[c2][i];[c2][i]overlay=format=auto', '-frames:v', '1', entrada], 60000)
    onProgress('Enviando a imagem ao See-Through...')
    // com a chave grátis da Hugging Face (HF_TOKEN) a cota do dia é a da conta do usuário, não a do anônimo
    const tk = String(await token() || ''); const auth = /^hf_/.test(tk) ? { Authorization: 'Bearer ' + tk } : {}
    const fd = new FormData()
    fd.append('files', new Blob([await fs.readFile(entrada)], { type: 'image/png' }), 'personagem.png')
    const up = await (await fetch(SEE_THROUGH + '/upload', { method: 'POST', body: fd, headers: auth })).json()
    if (!Array.isArray(up) || !up[0]) throw new Error('O See-Through não aceitou a imagem.')
    const call = await (await fetch(SEE_THROUGH + '/call/inference', { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify({ data: [{ path: up[0], meta: { _type: 'gradio.FileData' }, orig_name: 'personagem.png' }, 768, 42, true] }) })).json()
    if (!call.event_id) throw new Error('O See-Through não respondeu (pode estar cheio; tente de novo em alguns minutos).')
    onProgress('Separando as camadas (1–3 min)...')
    const r = await fetch(`${SEE_THROUGH}/call/inference/${call.event_id}`, { headers: auth, signal: AbortSignal.timeout(15 * 60000) })
    const txt = await r.text()
    let tipo = '', resultado = null, erro = ''
    for (const linha of txt.split(/\r?\n/)) {
      if (linha.startsWith('event:')) tipo = linha.slice(6).trim()
      else if (linha.startsWith('data:')) { if (tipo === 'complete') resultado = JSON.parse(linha.slice(5)); if (tipo === 'error') erro = linha.slice(5).trim() }
    }
    if (!resultado?.[0]?.url) throw new Error('O See-Through falhou' + (erro && erro !== 'null' ? ': ' + erro : (tk ? ' (a cota grátis do dia acabou; tente amanhã).' : ' (a cota grátis de quem não tem conta acabou: cadastre a chave grátis da Hugging Face em Configurações > Chaves de API, ou tente amanhã).')))
    if (!/^https:\/\/[a-z0-9-]+\.hf\.space\//.test(resultado[0].url)) throw new Error('Endereço de download inesperado.')
    onProgress('Baixando as camadas...')
    const psd = Buffer.from(await (await fetch(resultado[0].url)).arrayBuffer())
    await fs.writeFile(path.join(d, 'camadas.psd'), psd)
    await fs.rm(entrada, { force: true })
    const m = await lerMeta(id); m.camadas = (resultado[1] || []).length; await gravarMeta(id, m)
  }

  async function create(nome, imagem, onProgress) {
    const base = String(nome || path.parse(imagem).name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'personagem'
    let id = base; let i = 2
    await fs.mkdir(root(), { recursive: true })
    while (await existe(path.join(root(), id))) id = `${base}-${i++}`
    const d = safe(id)
    await fs.mkdir(path.join(d, 'videos'), { recursive: true })
    await run(ffmpeg, ['-loglevel', 'error', '-y', '-i', imagem, '-frames:v', '1', path.join(d, 'entrada.png')], 60000)
    await run(ffmpeg, ['-loglevel', 'error', '-y', '-i', path.join(d, 'entrada.png'), '-vf', 'scale=320:-2', '-frames:v', '1', '-q:v', '4', path.join(d, 'previa.jpg')], 60000).catch(() => {})
    await gravarMeta(id, { id, nome: String(nome || base).slice(0, 60), criado: Date.now() })
    await separar(id, onProgress)
    return id
  }

  async function arquivo(id) {
    const d = safe(id)
    const proj = path.join(d, 'projeto.stretch')
    if (await existe(proj)) return { nome: 'projeto.stretch', dados: await fs.readFile(proj) }
    return { nome: 'camadas.psd', dados: await fs.readFile(path.join(d, 'camadas.psd')) }
  }

  async function salvarProjeto(id, dados) {
    const d = safe(id); const f = path.join(d, 'projeto.stretch')
    if (await existe(f)) await fs.copyFile(f, path.join(d, 'projeto-anterior.stretch'))
    await fs.writeFile(f, Buffer.from(dados))
  }

  // vídeo: o editor manda cada quadro (PNG transparente); aqui o ffmpeg monta .mp4 (com fundo) e .webm (transparente)
  const sessoes = new Map()
  async function videoInicio(id) {
    safe(id)
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-anim2d-'))
    const s = 's' + Date.now() + Math.random().toString(36).slice(2, 6)
    sessoes.set(s, { id, dir }); return s
  }
  async function videoQuadro(s, i, dataUrl) {
    const v = sessoes.get(s); if (!v) throw new Error('Sessão de vídeo inválida.')
    const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl)); if (!m) throw new Error('Quadro inválido.')
    await fs.writeFile(path.join(v.dir, `q${String(i).padStart(5, '0')}.png`), Buffer.from(m[1], 'base64'))
  }
  async function videoFim(s, { fps = 24, fundo = 'verde', nome = '' } = {}) {
    const v = sessoes.get(s); if (!v) throw new Error('Sessão de vídeo inválida.')
    sessoes.delete(s)
    try {
      const cor = { verde: '0x00b140', branco: 'white', preto: 'black' }[fundo] || '0x00b140'
      const data = new Date(); const pad = n => String(n).padStart(2, '0')
      const limpo = String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9 _-]+/g, '').trim().slice(0, 50)
      const base = limpo || `${v.id}-${data.getFullYear()}${pad(data.getMonth() + 1)}${pad(data.getDate())}-${pad(data.getHours())}${pad(data.getMinutes())}${pad(data.getSeconds())}`
      const out = path.join(safe(v.id), 'videos'); await fs.mkdir(out, { recursive: true })
      const entrada = ['-framerate', String(fps), '-i', path.join(v.dir, 'q%05d.png')]
      const mp4 = path.join(out, base + '.mp4'), webm = path.join(out, base + '-transparente.webm')
      await run(ffmpeg, ['-loglevel', 'error', '-y', ...entrada, '-filter_complex', `color=c=${cor}:s=16x16:r=${fps}[c];[c][0:v]scale2ref[c2][i];[c2][i]overlay=shortest=1:format=auto,format=yuv420p`, '-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart', mp4])
      await run(ffmpeg, ['-loglevel', 'error', '-y', ...entrada, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-row-mt', '1', webm]).catch(() => {})
      return { nome: base + '.mp4', arquivo: mp4, transparente: webm }
    } finally { await fs.rm(v.dir, { recursive: true, force: true }) }
  }

  return { root, list, create, separar, arquivo, salvarProjeto, videoInicio, videoQuadro, videoFim, pasta: id => safe(id) }
}

module.exports = { createAnim2d }
