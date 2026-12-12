// v72b: entrega no Google Drive. Depois do vídeo pronto (e do SIM do usuário), copia para
//   <Meu Drive>/ARISE CODE/<Conteúdo 2D | Conteúdo CODE | Conteúdo SÉRIE | Conteúdo CURTAS>/<título>/<título>.mp4 + <título>.txt
// O .txt (título + descrição + hashtags) nasce no projeto como publicacao.txt quando o roteiro vem do Caçador de virais.
const path = require('node:path')
const fs = require('node:fs/promises')
const os = require('node:os')
const { execFile } = require('node:child_process')

const CATEGORIAS = { '2d': 'Conteúdo 2D', code: 'Conteúdo CODE', serie: 'Conteúdo SÉRIE', curtas: 'Conteúdo CURTAS' }
const existe = f => fs.access(f).then(() => true, () => false)
// nome de pasta/arquivo válido no Windows, mantendo acentos
const nomeSeguro = t => String(t || '').replace(/[<>:"/\\|?*\u0000-\u001f#]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 90)

/** Lê TÍTULO / DESCRIÇÃO / HASHTAGS do texto do roteiro (formato do Caçador de virais). */
function parseStory(texto) {
  const t = String(texto || '')
  const linha = re => (t.match(re)?.[1] || '').trim()
  const titulo = linha(/^T[ÍI]TULO:\s*(.+)$/mi)
  const bloco = t.match(/^DESCRI[ÇC][ÃA]O:\s*([\s\S]*?)(?=^\s*(HASHTAGS|POR QUE|O QUE MUDEI|ROTEIRO)\s*:|$(?![\s\S]))/mi)
  const descricao = (bloco?.[1] || '').trim()
  const hashtags = (linha(/^HASHTAGS:\s*(.+)$/mi).match(/#[\p{L}\p{N}_]+/gu) || []).slice(0, 15)
  return { titulo, descricao, hashtags }
}

const textoTxt = ({ titulo, descricao, hashtags, original }) => [
  `TÍTULO: ${titulo}`, '',
  'DESCRIÇÃO:', descricao || '', '',
  `HASHTAGS: ${(hashtags || []).join(' ')}`
].join('\n').trim() + '\n'

function createDriveDelivery({ projectDir, findDrive }) {
  /** Guarda publicacao.txt/.json no projeto (chamado quando o Caçador cria o projeto). */
  async function savePublishText(projectId, texto, original) {
    const d = parseStory(texto)
    if (!d.titulo) return { salvo: false }
    const dir = await projectDir(projectId)
    const dados = { ...d, original: original && original.url ? { titulo: String(original.titulo || '').slice(0, 200), url: String(original.url).slice(0, 200) } : null, criado: Date.now() }
    await fs.writeFile(path.join(dir, 'publicacao.json'), JSON.stringify(dados, null, 2))
    await fs.writeFile(path.join(dir, 'publicacao.txt'), textoTxt(dados))
    return { salvo: true, ...d }
  }

  async function lerPublicacao(dir) {
    try { return JSON.parse(await fs.readFile(path.join(dir, 'publicacao.json'), 'utf8')) } catch { return null }
  }

  async function acharVideo(dir, aba, episode) {
    const cands = []
    if (aba === 'curtas') cands.push(path.join(dir, 'curtas', 'curta.mp4'))
    else if (episode) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(episode))) throw new Error('Episódio inválido.')
      cands.push(path.join(dir, 'video-production', 'animated-shorts', 'episodes', episode, 'out', `${episode}-short.mp4`))
    } else {
      const eps = path.join(dir, 'video-production', 'animated-shorts', 'episodes')
      for (const e of await fs.readdir(eps).catch(() => [])) for (const f of await fs.readdir(path.join(eps, e, 'out')).catch(() => [])) if (/\.mp4$/i.test(f)) cands.push(path.join(eps, e, 'out', f))
    }
    let melhor = null
    for (const c of cands) { try { const st = await fs.stat(c); if (st.isFile() && (!melhor || st.mtimeMs > melhor.t)) melhor = { f: c, t: st.mtimeMs } } catch {} }
    if (!melhor) throw new Error('Não achei o vídeo pronto deste projeto. Renderize primeiro.')
    return melhor.f
  }

  // v72q (pedido do usuário): junto do vídeo vai um .zip com as IMAGENS geradas do projeto.
  // 2D/CODE/SÉRIE: Fundos (desenhados pela IA), Adesivos, Referências dos cenários e Cenas (fotos das tomadas em JPG + elenco).
  // CURTAS: Imagens (uma por frase) e Skin e cenários.
  const rodar = (exe, args, ms = 120000) => new Promise((ok, erro) => execFile(exe, args, { windowsHide: true, timeout: ms }, e => e ? erro(e) : ok()))
  async function copiarPasta(origem, destino, filtro = /\.(png|jpe?g|webp)$/i, prefixo = '') {
    let n = 0
    for (const a of await fs.readdir(origem).catch(() => [])) {
      if (!filtro.test(a) || (prefixo && !a.startsWith(prefixo))) continue
      const st = await fs.stat(path.join(origem, a)).catch(() => null); if (!st?.isFile()) continue
      await fs.mkdir(destino, { recursive: true }); await fs.copyFile(path.join(origem, a), path.join(destino, a)); n++
    }
    return n
  }
  async function zipImagens({ dir, aba, video, destinoZip }) {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'arise-imagens-'))
    try {
      let n = 0
      if (aba === 'curtas') {
        n += await copiarPasta(path.join(dir, 'curtas', 'imagens'), path.join(tmp, 'Imagens'))
        n += await copiarPasta(path.join(dir, 'curtas', 'visual'), path.join(tmp, 'Skin e cenários'))
      } else {
        const eng = path.join(dir, 'video-production', 'animated-shorts')
        const ep = (/[\\/]episodes[\\/]([^\\/]+)[\\/]out[\\/]/.exec(video) || [])[1] || ''
        n += await copiarPasta(path.join(eng, 'public', 'fundos'), path.join(tmp, 'Fundos'), undefined, ep ? ep + '-' : '')
        n += await copiarPasta(path.join(eng, 'public', 'adesivos'), path.join(tmp, 'Adesivos'))
        if (ep) {
          n += await copiarPasta(path.join(eng, 'episodes', ep, 'cenarios'), path.join(tmp, 'Referências dos cenários'))
          const st = path.join(eng, 'out', 'stills', ep), cenas = path.join(tmp, 'Cenas')
          for (const a of await fs.readdir(st).catch(() => [])) {
            if (!/^(s\d+|cast)\.png$/i.test(a)) continue
            await fs.mkdir(cenas, { recursive: true })
            const nomeJpg = a === 'cast.png' ? 'elenco.jpg' : a.replace(/^s(\d+)\.png$/i, 'cena-$1.jpg')
            // foto da tomada em JPG (a PNG tem ~3 MB; a JPG ~0,3 MB). Sem ffmpeg, vai a PNG mesmo.
            try { await rodar(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(st, a), '-q:v', '3', path.join(cenas, nomeJpg)]) } catch { await fs.copyFile(path.join(st, a), path.join(cenas, a)) }
            n++
          }
        }
      }
      if (!n) return { zip: null, imagens: 0 }
      // o tar do Windows não aceita emoji no caminho: monta o zip com nome simples e depois copia para o Drive
      const zipTmp = tmp + '.zip'
      await rodar(path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zipTmp, '-C', tmp, '.'], 10 * 60000)
      await fs.copyFile(zipTmp, destinoZip)
      await fs.rm(zipTmp, { force: true }).catch(() => {})
      return { zip: path.basename(destinoZip), imagens: n }
    } finally { await fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
  }

  /** Copia vídeo + .txt para o Drive. Só chamar depois do SIM do usuário. */
  async function saveToDrive({ projectId, aba = 'code', episode, titulo, descricao, hashtags, nomeProjeto }) {
    const drive = await findDrive()
    if (!drive) throw new Error('Não achei o Google Drive no computador (Google Drive para computador precisa estar aberto e conectado).')
    const dir = await projectDir(projectId)
    const pub = await lerPublicacao(dir) || {}
    const final = {
      titulo: String(titulo || pub.titulo || nomeProjeto || 'Vídeo').trim(),
      descricao: String(descricao || pub.descricao || '').trim(),
      hashtags: Array.isArray(hashtags) && hashtags.length ? hashtags.map(String).slice(0, 15) : (pub.hashtags || []),
      original: pub.original || null
    }
    const nome = nomeSeguro(final.titulo) || 'Video'
    const video = await acharVideo(dir, aba, episode)
    const pastaBase = path.join(drive, 'ARISE CODE', CATEGORIAS[aba] || CATEGORIAS.code)
    let pasta = path.join(pastaBase, nome), i = 2
    // mesmo título já existe com OUTRO vídeo: cria "título (2)" em vez de sobrescrever
    while (await existe(path.join(pasta, `${nome}.mp4`))) {
      const st = await fs.stat(path.join(pasta, `${nome}.mp4`))
      if (st.size === (await fs.stat(video)).size) break
      pasta = path.join(pastaBase, `${nome} (${i++})`)
    }
    await fs.mkdir(pasta, { recursive: true })
    await fs.copyFile(video, path.join(pasta, `${nome}.mp4`))
    await fs.writeFile(path.join(pasta, `${nome}.txt`), textoTxt(final))
    let imagens = { zip: null, imagens: 0 }
    try { imagens = await zipImagens({ dir, aba, video, destinoZip: path.join(pasta, `${nome} - imagens.zip`) }) } catch (e) { imagens = { zip: null, imagens: 0, aviso: 'O vídeo foi salvo, mas o zip das imagens falhou: ' + String(e.message || e).slice(0, 200) } }
    return { salvo: true, pasta, video: `${nome}.mp4`, texto: `${nome}.txt`, imagensZip: imagens.zip, imagensNoZip: imagens.imagens, aviso: imagens.aviso, titulo: final.titulo, temDescricao: Boolean(final.descricao) }
  }

  return { savePublishText, saveToDrive }
}

module.exports = { createDriveDelivery, parseStory, CATEGORIAS }
