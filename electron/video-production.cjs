'use strict'

const fs = require('node:fs/promises')
const { createModelLibrary } = require('./model-library.cjs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { randomUUID, createHash } = require('node:crypto')
const { resolveNodeExecutable, npmCliInvocation, hiddenSpawnOptions } = require('./hidden-process.cjs')

const SAFE_ID = /^[a-zA-Z0-9_-]{1,48}$/
const ENGINES = new Set(['animated-shorts']) // v70f: cartoon-audio-short e reachmora-2d-longform arquivados em skills-arquivadas/
const SOUND_AMBIENCE = new Set(['wind', 'pub', 'room', 'desk'])
const SOUND_EFFECTS = new Set(['whoosh', 'coin', 'pop', 'thump', 'knock', 'tick', 'hoof', 'chatter', 'bite', 'shimmer', 'swoosh', 'boom', 'chug', 'whistle', 'hiss', 'step', 'creak', 'twinkle', 'drip', 'crackle', 'clink', 'rustle', 'fuse', 'cine_hit', 'braam', 'bark', 'yip', 'meow', 'coo', 'squeak', 'neigh', 'moo', 'oink', 'baa', 'bleat', 'cluck', 'croak', 'blub', 'tweet', 'caw', 'howl', 'hooves', 'paws', 'flap'])
// Pastas/arquivos do kit que nunca são copiados para um projeto (renders antigos, caches, testes pesados).
const KIT_SKIP_NAMES = new Set(['node_modules', '.git', 'dist', 'build', '.cache', 'output', 'out'])
const kitCopyFilter = source => {
  const name = path.basename(source).toLowerCase()
  return !KIT_SKIP_NAMES.has(name) && !/^teste-.*\.mp4$/.test(name)
}
// Arquivos do MOTOR (não do usuário): atualizados quando a versão do kit muda. Episódios nunca são tocados.
const ENGINE_OWNED_DIRS = ['src/engine', 'src/scene', 'src/lab', 'scripts', 'public/fonts', 'public/animals', 'public/hdri', 'public/models', 'public/tex', 'public/sky', 'public/sfx-cc0']
const ENGINE_OWNED_FILES = ['src/Root.tsx', 'src/index.ts', 'src/registry.generated.ts', 'remotion.config.ts', 'tsconfig.json', 'KIT_VERSION.json']

// Validador do scenes.json: vem do próprio kit (mesmo arquivo usado pelos scripts de stills/render).
const SCHEMA_MTIME = new Map()
function loadSceneSchema(engineDir) {
  const file = path.join(engineDir, 'scripts', 'scene-schema.cjs')
  // v72j: relê o validador quando o arquivo muda (antes ficava a versão de quando o app abriu, e a Miku via regra velha)
  try { const m = require('node:fs').statSync(file).mtimeMs; if (SCHEMA_MTIME.get(file) !== m) { delete require.cache[require.resolve(file)]; SCHEMA_MTIME.set(file, m) } } catch {}
  try { return require(file) } catch (error) { throw new Error(`Validador de cenas indisponível em ${file}: ${error.message}`) }
}

function parseEpisodeJson(content, label) {
  let value
  try { value = JSON.parse(content) }
  catch (error) { throw new Error(`${label} contém JSON inválido: ${error.message}`) }
  return value
}

function validateShots(value, label = 'shots.json') {
  if (!Array.isArray(value)) throw new Error(`${label}: a raiz precisa ser uma lista de tomadas.`)
  const ids = new Set()
  for (let index = 0; index < value.length; index++) {
    const shot = value[index]
    const position = `${label}, tomada ${index + 1}`
    if (!shot || typeof shot !== 'object' || Array.isArray(shot)) throw new Error(`${position}: cada tomada precisa ser um objeto.`)
    if (!Number.isSafeInteger(shot.id) || shot.id < 1) throw new Error(`${position}: id precisa ser um inteiro positivo.`)
    if (ids.has(shot.id)) throw new Error(`${position}: id ${shot.id} duplicado.`)
    ids.add(shot.id)
    if (typeof shot.text !== 'string' || !shot.text.trim()) throw new Error(`${position}: text é obrigatório e não pode ficar vazio.`)
    if (shot.say !== undefined && (typeof shot.say !== 'string' || !shot.say.trim())) throw new Error(`${position}: say, quando informado, precisa ser texto não vazio.`)
    if (shot.base !== undefined && (!Number.isSafeInteger(shot.base) || shot.base < 1)) throw new Error(`${position}: base precisa ser um inteiro positivo.`)
    if (shot.variant !== undefined && (typeof shot.variant !== 'string' || !shot.variant.trim())) throw new Error(`${position}: variant, quando informado, precisa ser texto não vazio.`)
    // v3.9: legenda (text) e fala (say) precisam dizer a mesma coisa, no mesmo idioma
    if (typeof shot.say === 'string' && shot.say.trim()) {
      const toks = (v) => String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z']+/g) || []
      const said = new Set(toks(shot.say)); const shown = toks(shot.text).filter(w => w.length > 2)
      if (shown.length >= 3 && shown.filter(w => said.has(w)).length / shown.length < 0.5) throw new Error(`${position}: text (legenda) e say (fala) estão diferentes — parece outro idioma ou outra frase. A legenda precisa mostrar exatamente o que é falado, no mesmo idioma (say serve só para ajustar pronúncia, ex.: "1834" → "eighteen thirty-four").`)
    }
    if (shot.speaker !== undefined && (typeof shot.speaker !== 'string' || !/^[a-z][a-z0-9_]{0,23}$/.test(shot.speaker))) throw new Error(`${position}: speaker precisa ser o nome de um personagem do cast (ex.: "miles") ou "narrator".`)
  }
  return { ids, count: value.length }
}

function validateSound(value, shotIds, label = 'sound.json') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}: a raiz precisa ser um objeto.`)
  const numberField = (field, min, max) => {
    if (value[field] !== undefined && (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field] < min || value[field] > max)) throw new Error(`${label}: ${field} precisa ser um número entre ${min} e ${max}.`)
  }
  numberField('bpm', 30, 300)
  numberField('music', 0, 1)
  numberField('bedDb', 0, 60)
  numberField('duckDb', 0, 20)
  numberField('sfxLevel', 0, 3)
  // v72u: piano do acervo (catalog.pianos)
  const PIANOS_OK = ['calmo', 'misterio', 'noite', 'triste', 'alegre', 'fofo', 'tenso', 'esperanca', 'epico', 'nostalgia']
  if (value.piano !== undefined && !PIANOS_OK.includes(value.piano)) throw new Error(`${label}: piano "${value.piano}" não existe. Use um de: ${PIANOS_OK.join(', ')}.`)
  if (value.auto !== undefined && typeof value.auto !== 'boolean') throw new Error(`${label}: auto precisa ser true ou false (efeitos automáticos a partir do scenes.json).`)
  if (value.key !== undefined && (typeof value.key !== 'string' || !value.key.trim() || value.key.length > 12)) throw new Error(`${label}: key precisa ser um texto de até 12 caracteres.`)
  if (value.amb !== undefined) {
    if (!value.amb || typeof value.amb !== 'object' || Array.isArray(value.amb)) throw new Error(`${label}: amb precisa ser um objeto indexado pelo ID da tomada.`)
    for (const [id, kind] of Object.entries(value.amb)) {
      if (!/^\d+$/.test(id) || !shotIds.has(Number(id))) throw new Error(`${label}: amb referencia a tomada inexistente ${id}.`)
      if (!SOUND_AMBIENCE.has(kind)) throw new Error(`${label}: ambiente "${kind}" não reconhecido na tomada ${id}.`)
    }
  }
  if (value.sfx !== undefined) {
    if (!Array.isArray(value.sfx)) throw new Error(`${label}: sfx precisa ser uma lista.`)
    value.sfx.forEach((effect, index) => {
      const position = `${label}, efeito ${index + 1}`
      if (!effect || typeof effect !== 'object' || Array.isArray(effect)) throw new Error(`${position}: cada efeito precisa ser um objeto.`)
      if (!Number.isSafeInteger(effect.shot) || !shotIds.has(effect.shot)) throw new Error(`${position}: shot referencia uma tomada inexistente.`)
      if (typeof effect.type !== 'string' || !SOUND_EFFECTS.has(effect.type)) throw new Error(`${position}: type não é um efeito sonoro suportado.`)
      for (const [field, min, max] of [['at', 0, 86400], ['every', 0.001, 3600], ['jitter', 0, 60], ['gain', 0, 2], ['pan', -1, 1]]) {
        if (effect[field] !== undefined && (typeof effect[field] !== 'number' || !Number.isFinite(effect[field]) || effect[field] < min || effect[field] > max)) throw new Error(`${position}: ${field} precisa estar entre ${min} e ${max}.`)
      }
      if (effect.repeat !== undefined && (!Number.isSafeInteger(effect.repeat) || effect.repeat < 1 || effect.repeat > 1000)) throw new Error(`${position}: repeat precisa ser um inteiro entre 1 e 1000.`)
    })
  }
  return true
}

function inside(base, relative) {
  const target = path.resolve(base, relative)
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Caminho fora do projeto bloqueado.')
  return target
}


function resolveRemotionCli(engineDir) {
  const candidates = [
    path.join(engineDir, 'node_modules', '@remotion', 'cli', 'cli.js'),
    path.join(engineDir, 'node_modules', '@remotion', 'cli', 'dist', 'cli.js')
  ]
  for (const candidate of candidates) {
    try { if (require('node:fs').statSync(candidate).isFile()) return candidate } catch {}
  }
  // Respect the package's declared bin entry when its layout differs by version.
  try {
    const manifestPath = path.join(engineDir, 'node_modules', '@remotion', 'cli', 'package.json')
    const manifest = JSON.parse(require('node:fs').readFileSync(manifestPath, 'utf8'))
    const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.remotion || Object.values(manifest.bin || {})[0]
    if (typeof bin === 'string') {
      const resolved = path.resolve(path.dirname(manifestPath), bin)
      if (resolved.startsWith(path.join(engineDir, 'node_modules', '@remotion', 'cli') + path.sep) && require('node:fs').statSync(resolved).isFile()) return resolved
    }
  } catch {}
  return null
}

function windowsNpmInvocation(args) {
  if (process.platform !== 'win32') return { command: 'npm', args, env: process.env }
  return npmCliInvocation(args)
}

function createVideoProduction({ skillsDirectory, projectRoot, dataDirectory, getPolyPizzaKey, getSketchfabKey, onActivity = () => {} }) {
  const jobs = new Map()
  const jobsFile = path.join(dataDirectory || path.join(process.cwd(), '.arise-video-production'), 'jobs.json')
  // v8.1: objetos 3D grátis (Poly Haven) baixados uma vez e reaproveitados em todos os projetos
  const modelLibrary = createModelLibrary({ libIndexFile: path.join(skillsDirectory || '', 'animated-shorts', 'kit', 'public', 'models', 'lib', 'index.json'), cacheDirectory: path.join(path.dirname(jobsFile), 'biblioteca-3d'), getPolyPizzaKey, getSketchfabKey })
  let persistenceQueue = Promise.resolve()
  let recoveryPromise = null

  async function persistJobs() {
    const snapshot = [...jobs.values()].map(({ process: child, ...job }) => job)
    const operation = persistenceQueue.then(async () => {
      await fs.mkdir(path.dirname(jobsFile), { recursive: true })
      const temporary = `${jobsFile}.${process.pid}.tmp`
      await fs.writeFile(temporary, JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), jobs: snapshot }, null, 2), 'utf8')
      await fs.rename(temporary, jobsFile)
    })
    persistenceQueue = operation.catch(() => {})
    return operation
  }

  async function ensureJobsLoaded() {
    if (!recoveryPromise) recoveryPromise = (async () => {
      let stored
      try { stored = JSON.parse(await fs.readFile(jobsFile, 'utf8')) }
      catch (error) { if (error.code === 'ENOENT') return; throw new Error(`Não foi possível recuperar o histórico de jobs audiovisuais: ${error.message}`) }
      if (!stored || stored.schemaVersion !== 1 || !Array.isArray(stored.jobs)) throw new Error('O arquivo persistido de jobs audiovisuais possui formato inválido. O original foi preservado.')
      for (const item of stored.jobs) {
        if (!item || typeof item.id !== 'string' || !item.id || typeof item.projectId !== 'string') continue
        const job = { ...item, process: null }
        if (job.status === 'running') {
          job.status = 'interrupted'
          job.finishedAt = null
          job.interruption = 'O aplicativo foi encerrado ou reiniciado enquanto esta operação estava em andamento. O processo anterior não pode ser retomado automaticamente.'
          job.recovery = { ...(job.recovery || {}), replayable: Boolean(job.executable && Array.isArray(job.args) && job.cwd), policy: 'manual_review_required', reason: 'process_lost_on_restart' }
        }
        jobs.set(job.id, job)
      }
      if ([...jobs.values()].some(job => job.status === 'interrupted')) await persistJobs()
    })()
    return recoveryPromise
  }

  async function resolveProject(projectId) {
    if (!SAFE_ID.test(String(projectId || ''))) throw new Error('Identificador de projeto inválido.')
    const root = path.resolve(await projectRoot(projectId))
    await fs.mkdir(root, { recursive: true })
    return root
  }

  async function getEngineTemplate(engineId) {
    if (!ENGINES.has(engineId)) throw new Error('Motor audiovisual não reconhecido.')
    const manifestPath = path.join(skillsDirectory, 'video-engines.json')
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
    const engine = manifest.engines.find(item => item.id === engineId)
    if (!engine) throw new Error('Motor não encontrado no manifesto.')
    const skillRoot = path.join(skillsDirectory, engine.skillId)
    return { engine, skillRoot, template: path.join(skillRoot, 'kit') }
  }

  async function readKitVersion(dir) {
    try { return String(JSON.parse(await fs.readFile(path.join(dir, 'KIT_VERSION.json'), 'utf8')).version || '') || null } catch { return null }
  }

  // Atualiza somente os arquivos do motor (engine, scene, scripts, Root...) quando a versão do kit muda.
  // A versão anterior vai para .arise-backups/<data>/ — episódios e arquivos do usuário nunca são alterados.
  async function upgradeEngineFiles(template, destination, markerPath, markerData) {
    const to = await readKitVersion(template)
    const from = markerData.kitVersion || null
    if (!to || from === to) return { upgraded: false, from, to }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupRoot = path.join(destination, '.arise-backups', `engine-${from || 'antigo'}-${stamp}`)
    const copied = []
    const syncFile = async relative => {
      const source = path.join(template, relative)
      const target = path.join(destination, relative)
      const stat = await fs.stat(source).catch(() => null)
      if (!stat?.isFile()) return
      const current = await fs.readFile(target).catch(() => null)
      const next = await fs.readFile(source)
      if (current && Buffer.compare(current, next) === 0) return
      if (current) { await fs.mkdir(path.dirname(path.join(backupRoot, relative)), { recursive: true }); await fs.writeFile(path.join(backupRoot, relative), current) }
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, next)
      copied.push(relative.replace(/\\/g, '/'))
    }
    const walk = async relative => {
      const entries = await fs.readdir(path.join(template, relative), { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        const child = path.join(relative, entry.name)
        if (!kitCopyFilter(child)) continue
        if (entry.isDirectory()) await walk(child)
        else if (entry.isFile()) await syncFile(child)
      }
    }
    for (const dir of ENGINE_OWNED_DIRS) await walk(dir)
    for (const file of ENGINE_OWNED_FILES) await syncFile(file)
    // package.json: só acrescenta dependências novas do kit; nunca remove as do usuário.
    try {
      const tplPkg = JSON.parse(await fs.readFile(path.join(template, 'package.json'), 'utf8'))
      const pkgPath = path.join(destination, 'package.json')
      const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'))
      let changed = false
      for (const field of ['dependencies', 'devDependencies']) for (const [name, version] of Object.entries(tplPkg[field] || {})) {
        if (!pkg[field]) pkg[field] = {}
        if (!pkg[field][name]) { pkg[field][name] = version; changed = true }
      }
      if (changed) { await fs.mkdir(backupRoot, { recursive: true }); await fs.copyFile(pkgPath, path.join(backupRoot, 'package.json')); await fs.writeFile(pkgPath, JSON.stringify(pkg, null, 2)); copied.push('package.json (dependências novas)') }
    } catch {}
    await fs.writeFile(markerPath, JSON.stringify({ ...markerData, kitVersion: to, engineUpgradedAt: new Date().toISOString() }, null, 2), 'utf8')
    return { upgraded: true, from, to, files: copied, backup: path.relative(destination, backupRoot).replace(/\\/g, '/') }
  }

  async function prepare(projectId, engineId = 'animated-shorts') {
    const root = await resolveProject(projectId)
    const { engine, template } = await getEngineTemplate(engineId)
    const stat = await fs.stat(template).catch(() => null)
    if (!stat?.isDirectory()) throw new Error(`Kit do motor ${engineId} não encontrado.`)
    const relative = path.join('video-production', engineId)
    const destination = inside(root, relative)
    const existing = await fs.stat(destination).catch(() => null)
    if (existing?.isDirectory()) {
      const markerPath = path.join(destination, '.arise-video-project.json')
      const markerStat = await fs.stat(markerPath).catch(() => null)
      if (!markerStat?.isFile()) {
        // Safe bootstrap for the user's existing partial project: allow only an episodes/ directory.
        // Its contents are preserved because fs.cp uses force:false and errorOnExist:false.
        const entries = await fs.readdir(destination, { withFileTypes: true })
        // v73b: também aceita o que as PRÓPRIAS ferramentas do app gravam antes da preparação (adesivos, fundos,
        // objetos 3D baixados) — antes a Miku travava aqui pedindo ajuda depois de criar adesivos.
        const soPastas = async (dir, ok) => { const es = await fs.readdir(dir, { withFileTypes: true }).catch(() => null); return !es || es.every(e => e.isDirectory() && ok.includes(e.name)) }
        const safePartial = entries.length > 0 && entries.every(e => e.isDirectory() && ['episodes', 'public'].includes(e.name))
          && (!entries.some(e => e.name === 'public') || (await soPastas(path.join(destination, 'public'), ['adesivos', 'fundos', 'models']) && await soPastas(path.join(destination, 'public', 'models'), ['extra']).catch(() => true)))
        if (!safePartial) throw new Error('Já existe uma pasta de destino sem marcador ARISE e com conteúdo adicional. Para evitar sobrescrita, ela foi preservada.')
        await fs.cp(template, destination, {
          recursive: true, force: false, errorOnExist: false,
          filter: kitCopyFilter
        })
        await fs.writeFile(markerPath, JSON.stringify({
          schemaVersion: 1, projectId, engineId, engineName: engine.name,
          createdAt: new Date().toISOString(), template: path.relative(skillsDirectory, template),
          bootstrappedFromEpisodesOnly: true
        }, null, 2), 'utf8')
        await fs.access(path.join(destination, 'package.json'))
        await fs.access(path.join(destination, 'package-lock.json'))
        await fs.access(path.join(destination, 'src', 'index.ts'))
        return { prepared: true, alreadyExisted: true, reconciled: true, bootstrapped: true, engineId, relativePath: relative, projectRoot: root, engineRoot: destination, templateRoot: template, note: 'Pasta parcial (episodes/ e arquivos criados pelo app em public/) foi inicializada com o kit oficial. Arquivos existentes de episódios foram preservados.' }
      }
      const markerData = JSON.parse(await fs.readFile(markerPath, 'utf8'))
      if (markerData.projectId !== projectId || markerData.engineId !== engineId) throw new Error('O marcador da cópia de produção não corresponde ao projeto/motor solicitado. Nenhum arquivo foi alterado.')
      // Reconcile only missing template files. Existing user files are never overwritten.
      await fs.cp(template, destination, {
        recursive: true, force: false, errorOnExist: false,
        filter: kitCopyFilter
      })
      const upgrade = await upgradeEngineFiles(template, destination, markerPath, markerData)
      await fs.access(path.join(destination, 'package.json'))
      await fs.access(path.join(destination, 'package-lock.json'))
      await fs.access(path.join(destination, 'src', 'index.ts'))
      return { prepared: true, alreadyExisted: true, reconciled: true, engineUpgrade: upgrade, engineId, relativePath: relative, projectRoot: root, engineRoot: destination, templateRoot: template, note: upgrade.upgraded ? `Motor atualizado para a versão ${upgrade.to} (backup em ${upgrade.backup}). Episódios do projeto foram preservados.` : 'Cópia de produção conferida e arquivos ausentes recuperados do kit oficial. Arquivos existentes do projeto foram preservados.' }
    }
    await fs.mkdir(path.dirname(destination), { recursive: true })
    await fs.cp(template, destination, {
      recursive: true,
      force: false,
      errorOnExist: true,
      filter: kitCopyFilter
    })
    await fs.writeFile(path.join(destination, '.arise-video-project.json'), JSON.stringify({
      schemaVersion: 1, projectId, engineId, engineName: engine.name,
      createdAt: new Date().toISOString(), template: path.relative(skillsDirectory, template),
      kitVersion: await readKitVersion(template)
    }, null, 2), 'utf8')
    await fs.access(path.join(destination, 'package.json'))
    await fs.access(path.join(destination, 'package-lock.json'))
    await fs.access(path.join(destination, 'src', 'index.ts'))
    return { prepared: true, alreadyExisted: false, engineId, relativePath: relative, projectRoot: root, engineRoot: destination, templateRoot: template, note: 'Kit copiado para a pasta do projeto. A Skill original permaneceu somente leitura.' }
  }

  async function readTemplate(relativePath) {
    const allowed = new Set([
      'src/scene/catalog.json', 'episodes/exemplo/shots.json', 'episodes/exemplo/scenes.json', 'episodes/exemplo/sound.json', 'episodes/exemplo/story.md',
      'episodes/ep1/story.md', 'episodes/ep1/shots.json', 'episodes/ep1/sound.json',
      'src/ep1/sets.tsx', 'src/ep1/shots.tsx', 'src/ep1/cast.ts', 'src/engine/draw.ts'
    ])
    const normalized = String(relativePath || '').replace(/\\/g, '/')
    if (!allowed.has(normalized)) throw new Error('Arquivo não permitido para leitura de template.')
    const { template } = await getEngineTemplate('animated-shorts')
    const target = inside(template, normalized)
    const stat = await fs.stat(target)
    if (!stat.isFile() || stat.size > 100000) throw new Error('Template inexistente ou acima do limite de leitura.')
    return { path: normalized, content: await fs.readFile(target, 'utf8'), bytes: stat.size }
  }

  async function writeEpisodeFile(projectId, engineId = 'animated-shorts', relativePath, content, operation = 'create') {
    if (engineId !== 'animated-shorts') throw new Error('Gravação pelo chat está habilitada somente para Animated Shorts.')
    const normalized = String(relativePath || '').replace(/\\/g, '/')
    if (/^src\//.test(normalized)) throw new Error('Caminho não permitido: o agente não escreve mais código de cena (src/). Descreva as cenas em episodes/<episódio>/scenes.json usando o vocabulário de get_scene_catalog; o kit monta o 3D e o enquadramento automaticamente.')
    const match = normalized.match(/^(episodes)\/(ep(?!1$)[a-zA-Z0-9_-]{1,45})\/(story\.md|shots\.json|sound\.json|scenes\.json|plano\.json)$/)
    if (!match) throw new Error('Caminho não permitido. Só é possível gravar episodes/<episódio>/plano.json, story.md, shots.json, scenes.json ou sound.json (o episódio ep1 é a referência e é somente leitura).')
    if (!['create', 'update'].includes(operation)) throw new Error('Operação inválida.')
    if (typeof content !== 'string' || Buffer.byteLength(content, 'utf8') > 200000) throw new Error('Conteúdo inválido ou acima do limite de 200 KB.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    const target = inside(engineDir, normalized)
    const episodeDirectory = path.join(engineDir, match[1], match[2])
    const episodeStat = await fs.stat(episodeDirectory).catch(() => null)
    if (!episodeStat?.isDirectory()) throw new Error(`O episódio ${match[2]} não existe. Crie-o primeiro com create_video_episode.`)
    const current = await fs.stat(target).catch(() => null)
    if (operation === 'create' && current) throw new Error('O arquivo já existe; use update após lê-lo.')
    if (operation === 'update' && !current) throw new Error('O arquivo não existe; use create.')
    if (current?.isSymbolicLink()) throw new Error('Links simbólicos são bloqueados.')
    if (match[3] === 'plano.json') {
      const plano = parseEpisodeJson(content, normalized)
      if (!plano || typeof plano !== 'object' || Array.isArray(plano)) throw new Error('plano.json precisa ser um objeto { entrada, historia, estrutura, biblia, planos, etapa }.')
    } else if (match[1] === 'episodes' && match[3] === 'shots.json') {
      validateShots(parseEpisodeJson(content, normalized), normalized)
    } else if (match[1] === 'episodes' && match[3] === 'sound.json') {
      const shotsPath = path.join(engineDir, 'episodes', match[2], 'shots.json')
      const shotsStat = await fs.stat(shotsPath).catch(() => null)
      if (!shotsStat?.isFile()) throw new Error(`Não é possível validar sound.json: episodes/${match[2]}/shots.json ainda não existe.`)
      const shotsContent = await fs.readFile(shotsPath, 'utf8')
      const shotInfo = validateShots(parseEpisodeJson(shotsContent, `episodes/${match[2]}/shots.json`), `episodes/${match[2]}/shots.json`)
      validateSound(parseEpisodeJson(content, normalized), shotInfo.ids, normalized)
    } else if (match[1] === 'episodes' && match[3] === 'scenes.json') {
      const { assertScenes } = loadSceneSchema(engineDir)
      const shotsPath = path.join(engineDir, 'episodes', match[2], 'shots.json')
      const shotsStat = await fs.stat(shotsPath).catch(() => null)
      if (!shotsStat?.isFile()) throw new Error(`Grave primeiro episodes/${match[2]}/shots.json (as falas); scenes.json precisa de uma cena para cada tomada.`)
      const shotInfo = validateShots(parseEpisodeJson(await fs.readFile(shotsPath, 'utf8'), `episodes/${match[2]}/shots.json`), `episodes/${match[2]}/shots.json`)
      const scenesValue = parseEpisodeJson(content, normalized)
      assertScenes(scenesValue, { shotIds: shotInfo.ids, shots: parseEpisodeJson(await fs.readFile(shotsPath, 'utf8'), `episodes/${match[2]}/shots.json`) })
      const missingModels = await modelLibrary.missingInProject(engineDir, scenesValue)
      if (missingModels.length) throw new Error(`Objeto(s) 3D ainda não baixado(s) neste projeto: ${missingModels.join(', ')}. Chame fetch_3d_model para cada um (ou search_3d_models para achar o id certo) e grave o scenes.json de novo.`)
    }
    const temp = `${target}.${randomUUID()}.tmp`
    try {
      await fs.writeFile(temp, content, { encoding: 'utf8', flag: 'wx' })
      await fs.rename(temp, target)
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {})
      throw error
    }
    const readBack = await fs.readFile(target, 'utf8')
    const sha256 = createHash('sha256').update(readBack, 'utf8').digest('hex')
    if (readBack !== content) throw new Error('A verificação de leitura de retorno não corresponde ao conteúdo gravado.')
    if (match[1] === 'episodes' && match[3] === 'shots.json') {
      await fs.rm(path.join(engineDir, 'episodes', match[2], 'timing.json'), { force: true })
      await fs.rm(path.join(engineDir, 'public', match[2], 'mix.wav'), { force: true })
    } else if (match[1] === 'episodes' && match[3] === 'sound.json') {
      await fs.rm(path.join(engineDir, 'public', match[2], 'mix.wav'), { force: true })
    }
    if (match[3] === 'scenes.json' || match[3] === 'shots.json') {
      // cenas mudaram: a aprovação visual anterior deixa de valer
      await fs.rm(path.join(engineDir, 'out', 'stills', match[2], 'approval.json'), { force: true })
    }
    return { saved: true, path: normalized, operation, verification: { status: 'verified', method: 'read_back_sha256', sha256, bytes: Buffer.byteLength(readBack, 'utf8') } }
  }

  async function createEpisode(projectId, engineId = 'animated-shorts', episode = 'ep2') {
    if (engineId !== 'animated-shorts') throw new Error('Criação automática de episódios está disponível somente para Animated Shorts.')
    if (!SAFE_ID.test(episode) || episode === 'ep1' || episode === 'exemplo' || episode.endsWith('long')) throw new Error('Identificador de episódio inválido ou reservado.')
    const root = await resolveProject(projectId)
    const relative = path.join('video-production', engineId)
    const engineDir = inside(root, relative)
    const marker = await fs.stat(path.join(engineDir, '.arise-video-project.json')).catch(() => null)
    if (!marker) throw new Error('Prepare primeiro o projeto audiovisual.')
    const targets = [path.join(engineDir, 'episodes', episode), path.join(engineDir, 'public', episode)]
    for (const target of [...targets, path.join(engineDir, 'src', episode)]) if (await fs.stat(target).catch(() => null)) throw new Error(`O episódio ${episode} já existe. Nenhum arquivo foi sobrescrito.`)
    // Episódio por dados: só pastas. O agente grava shots.json (falas) e scenes.json (cenas); nada de código.
    for (const target of targets) await fs.mkdir(target, { recursive: true })
    return {
      created: true, projectId, engineId, episode, mode: 'scenes',
      paths: [`${relative}/episodes/${episode}`, `${relative}/public/${episode}`],
      next: [
        `write_video_file episodes/${episode}/story.md (roteiro e fontes)`,
        `write_video_file episodes/${episode}/shots.json (uma fala por tomada)`,
        `get_scene_catalog e depois write_video_file episodes/${episode}/scenes.json (uma cena por tomada)`,
        `write_video_file episodes/${episode}/sound.json (opcional)`,
        'generate_video_stills (o piloto pode ser gerado antes da voz)'
      ],
      note: 'Episódio criado. Ele é montado por dados (scenes.json): o kit faz cenário, personagens, câmera e enquadramento automaticamente — 9:16 (Short) e 16:9 (Long) a partir do mesmo arquivo.'
    }
  }

  // v72z: BIBLIOTECA DE PERSONAGENS 2D NOVOS — quando nenhum do catálogo serve, a Miku monta um peça por peça
  // (mesmas peças do catálogo) e guarda aqui para usar de novo em outros vídeos. Fica fora do kit (atualização não apaga).
  const libPersonagens2d = () => path.join(dataDirectory || path.join(process.cwd(), '.arise-video-production'), '..', 'biblioteca-personagens-2d.json')
  async function lerPersonagens2d() { try { const j = JSON.parse(await fs.readFile(libPersonagens2d(), 'utf8')); return Array.isArray(j.personagens) ? j.personagens : [] } catch { return [] } }
  async function createCharacter2d({ id, nome, papel = '', tags = [], spec } = {}) {
    const pid = String(id || nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
    if (!pid) throw new Error('Dê um id/nome para o personagem (ex.: "vovo-rosa").')
    const { template } = await getEngineTemplate('animated-shorts')
    const schema = loadSceneSchema(template)
    const cat = schema.loadBolaCatalog()
    if (cat.ids.includes(pid)) throw new Error(`"${pid}" já existe no catálogo: use { "bola": "${pid}" } (com "troca" se precisar).`)
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || !Object.keys(spec).length) throw new Error('spec precisa ter as peças do personagem (shirt, pants, hat, hatColor, hairStyle, hair, coat, dress, moustache, beard, glasses, height...).')
    const erros = schema.validateBolaTroca(spec, cat, 'spec')
    if (erros.length) throw new Error('Peças inválidas: ' + erros.join(' '))
    const full = { shirt: '#7a8aa0', ...spec }
    const lista = await lerPersonagens2d()
    const item = { id: pid, nome: String(nome || pid).slice(0, 40), papel: String(papel).slice(0, 120), tags: (Array.isArray(tags) ? tags : []).map(t => String(t).slice(0, 30)).slice(0, 12), spec: full, criado: new Date().toISOString() }
    const i = lista.findIndex(x => x.id === pid); if (i >= 0) lista[i] = item; else lista.push(item)
    await fs.mkdir(path.dirname(libPersonagens2d()), { recursive: true })
    await fs.writeFile(libPersonagens2d(), JSON.stringify({ personagens: lista.slice(-300) }, null, 2), 'utf8')
    return { id: pid, cast: { bola: 'novo', nome: item.nome, spec: full }, note: `Personagem "${item.nome}" guardado na biblioteca. No scenes.json use cast.<nome> = ${JSON.stringify({ bola: 'novo', nome: item.nome, spec: full })}. Ele aparece em get_scene_catalog → bola2d.meus nos próximos vídeos.` }
  }

  async function sceneCatalog() {
    const { template } = await getEngineTemplate('animated-shorts')
    const catalog = JSON.parse(await fs.readFile(path.join(template, 'src', 'scene', 'catalog.json'), 'utf8'))
    const example = JSON.parse(await fs.readFile(path.join(template, 'episodes', 'exemplo', 'scenes.json'), 'utf8').catch(() => 'null'))
    // v71k: catálogo dos bonecos 2D (aba 2D, characterStyle "bola")
    const bola = JSON.parse(await fs.readFile(path.join(template, 'src', 'engine', 'bola-catalogo.json'), 'utf8').catch(() => 'null'))
    return {
      catalog,
      bola2d: bola ? { uso: 'Só no estilo "bola" (aba 2D): cast.<nome> = { "bola": "<id>", "troca"?: { peças } }. Nenhum serve? Veja "meus" (criados antes) ou crie com character_2d_create e use { "bola": "novo", "nome", "spec" }.', personagens: bola.personagens.map(x => `${x.id} — ${x.nome}: ${x.papel} [${x.tags.join(', ')}]`), meus: (await lerPersonagens2d()).map(x => ({ id: x.id, nome: x.nome, papel: x.papel, tags: x.tags, cast: { bola: 'novo', nome: x.nome, spec: x.spec } })), pecas: bola.pecas } : undefined,
      format: {
        file: 'episodes/<episódio>/scenes.json',
        root: '{ "schemaVersion": 1, "title": "...", "characterStyle"?: "3d"|"2d"|"human" (human = fichas canônicas da série; o series_sync_episode liga sozinho), "voiceMode"?: ..., "protagonist"?: "<id do cast>", "places"?: { "<id>": { "base", "pieces": [ { "type", "at": [x, z], "rot"?, "y"?, "scale"?, "color"?, "color2"?, "text"?, "length"? } ], "marks"? } }, "cast": { "<nome>": { "hat": ..., "coat": "#rrggbb", ... } }, "scenes": [ ...uma por tomada... ] }',
        scene: '{ "shot": <id da tomada>, "set": <cenário pronto OU id de um lugar de "places">, "reveal"?: true, "revealSound"?: "hit"|"braam", "time"?: <horário>, "at"?: <marca do cenário>, "camera": { "shot": <enquadramento>, "move": <movimento>, "angle"?: <ângulo>, "speed"?: 0.3-2.5 }, "actors"?: [ { "who": <nome do cast>, "action"?, "eyes"?, "mouth"?, "armL"?, "armR"?, "prop"?, "look"?: -1..1, "depth"?: "front"|"back", "turn"?: -1..1, "lean"?: -1..1, "emotion"?: none|fume|sweat|sparkle } ], "props"?: [ { "type", "place"?: center|behind|left|right|far|track, "moving"?, "text"?, "color"? } ], "fx"?: [ { "type", "at"?: segundos, "place"?, "strength"?: 0.2-3 } ], "animals"?: [ { "type": <animal>, "action"?, "path"?, "place"?, "with"?: <ator>, "count"?: 1-8, "sound"?: true|segundos|[segundos], "look"?: <ator>, "scale"?: 0.5-2, "color"?: "#rrggbb" } ], "focus"?: "actors"|"props"|"set"|"animals" }',
        rules: [
          'TAMANHO: em planos close/medium o personagem ocupa 70–90% da altura do quadro. Use close/medium em pelo menos 70% das cenas; wide/establishing só para situar (1 a cada ~5 cenas). Duplas em close/medium ficam juntas automaticamente.',
          'PROTAGONISTA: defina "protagonist" na raiz do scenes.json (id do cast). Ele precisa aparecer na tela em pelo menos metade das cenas — mesmo quando a narração fala de outra coisa, ele reage em cena.',
          'REVELAÇÃO/SUSTO: na cena da virada (revelação, susto, punchline) use "reveal": true — o mixer corta TODA a trilha e os efeitos ~0,6 s antes e entra um impacto grave ("revealSound": "hit" ou "braam") no corte. Use 2 a 4 por vídeo, só nos momentos fortes.',
          'GRAVE SÓ NO IMPACTO: a trilha e o ambiente não têm grave; o grave aparece só em impactos (reveal, explosion, shake). Não peça efeitos graves fora disso.',
          'LEGENDA = FALA: "text" é exatamente o que é falado, no idioma da voz (inglês). "say" só ajusta pronúncia (números, siglas); nunca use outro idioma em text.',
          'CENÁRIO: se nenhum cenário pronto combina com a história (farmácia, fazenda, castelo, porto, sala de aula...), MONTE um lugar em "places" com catalog.places (base + 8 a 30 peças, regras em catalog.places.rules) e use o id dele em "set". Vários lugares por episódio são permitidos.',
          'Ordem de actors = esquerda para direita na tela. Use depth "back" para quem fica ao fundo.',
          'Não informe coordenadas: o enquadramento é automático e garante que todos cabem no quadro.',
          'close comporta no máximo 2 personagens na frente; medium/full até 3-4; wide/establishing para cenário.',
          'Varie enquadramento e movimento entre tomadas seguidas (ritmo de Short: câmera sempre em movimento).',
          'Use fx com moderação: explosion/shake/flash só em momentos de impacto.',
          'ANIMAIS: use "animals" na cena (lista e regras em catalog.animals). Já vêm prontos no app (modelos CC0 com animação); não procure nem baixe modelos. Ex.: { "type": "dog", "action": "run", "path": "across_right", "sound": 0.4 } ou { "type": "cat", "place": "with", "with": "bob", "look": "bob" }. Cena só com o bicho: "focus": "animals".'
        ]
      },
      animals: {
        list: Object.fromEntries(Object.entries(catalog.animals?.types || {}).map(([id, d]) => [id, `${d.name}: ações ${Object.keys(d.clips || {}).join('/')}${d.sound && d.sound !== 'none' ? `, som "${d.sound}"` : ', sem som'}`])),
        sound: 'O som do bicho (latido, miado, relincho, mugido, cocoricó...) toca SOZINHO no instante de "sound" (segundos desde o início da tomada) e o bicho reage na mesma hora (estica e levanta a cabeça). Correndo/andando, cavalos/vacas/porcos fazem cascos e cães/lobos/raposas fazem patinhas; aves voando batem asas.',
        rules: catalog.animals?.rules || []
      },
      sound: {
        auto: 'Efeitos AUTOMÁTICOS (sound.json "auto": true, padrão): o kit lê o scenes.json e toca cada efeito curto no instante da ação — troca de cenário/câmera rápida → swoosh; fx explosion → boom+crackle; shake → thump; flash → pop; confetti → pops+shimmer; dust → swoosh; sparks → crackle; locomotive moving → chug ritmado + whistle (1ª vez); locomotive parada → hiss; dynamite → fuse; walk → passos; sit → creak; crouch → rustle; emotion fume → hiss, sweat → drip, sparkle → twinkle; prop coin → coin, mug/teacup → clink; animals → voz do bicho no instante de "sound" + cascos/patas/asas quando se move. Use fx/props/emotions/animals nas cenas e o som vem junto, sincronizado.',
        manual: 'sound.json "sfx": [{ "shot", "at" (s desde o início da tomada), "type", "gain"?, "pan"?, "repeat"?, "every"? }] só para efeitos que a cena não mostra. Tipos: ' + [...SOUND_EFFECTS].join(', ') + '.',
        ambience: 'sound.json "amb": { "<id>": "wind"|"pub"|"room"|"desk" } — baixinho e em rajadas. Use só onde faz sentido (vento no deserto, murmúrio no bar); não precisa em todas as tomadas.',
        music: 'sound.json "bpm", "key", "music" (0..1, padrão 0.16), "duckDb" (quanto a música abaixa sob a voz, padrão 7), "sfxLevel" (volume dos efeitos, padrão 1). sound.json é opcional.',
        rules: [
          'Efeito sonoro é curto e pontual, no momento da ação na tela: nada de som contínuo de fundo.',
          'Não repita o mesmo efeito em toda tomada; deixe pausas silenciosas entre eles.',
          'Para um momento de impacto, coloque fx (explosion/shake/flash) na cena com "at" no instante certo; o som acompanha.'
        ]
      },
      voices: {
        modes: {
          narration: 'Só narrador: uma voz conta a história; personagens atuam e mexem a boca só se tiverem action "talk". shots.json sem "speaker".',
          dialogue: 'Só personagens: toda tomada tem shots.json "speaker" = nome do cast; cada personagem tem sua voz (cast.<nome>.voice); só quem fala mexe a boca (sincronizada às sílabas), os outros olham para ele; legenda na cor do personagem.',
          mixed: 'Personagens + narrador: tomadas com "speaker" são faladas pelo personagem; sem speaker (ou "narrator") ficam com o narrador (gancho e fechamento, por exemplo).'
        },
        fields: 'scenes.json raiz: "voiceMode": "narration"|"dialogue"|"mixed", "narrator"?: { "voice": "am_michael", "speed"?: 0.8..1.4 }. cast.<nome>: "voice"?: id Kokoro, "speed"?: 0.8..1.4. shots.json: "speaker"?: nome do cast ou "narrator".',
        list: {
          am_michael: 'narrador masculino americano, grave e claro (padrão)', am_fenrir: 'masculino americano, firme', am_puck: 'masculino americano, animado/cômico', am_echo: 'masculino americano, jovem', am_eric: 'masculino americano, sério', am_liam: 'masculino americano, jovem e leve', am_onyx: 'masculino americano, muito grave', am_adam: 'masculino americano, neutro', am_santa: 'masculino americano, velho e bonachão',
          bm_george: 'masculino britânico, maduro, aristocrata', bm_lewis: 'masculino britânico, grave', bm_daniel: 'masculino britânico, calmo', bm_fable: 'masculino britânico, contador de histórias',
          af_heart: 'feminina americana, calorosa', af_bella: 'feminina americana, expressiva', af_nicole: 'feminina americana, suave', af_sarah: 'feminina americana, clara', af_sky: 'feminina americana, jovem', af_nova: 'feminina americana, moderna', af_river: 'feminina americana, calma', af_jessica: 'feminina americana', af_kore: 'feminina americana', af_alloy: 'feminina americana', af_aoede: 'feminina americana',
          bf_emma: 'feminina britânica, elegante', bf_isabella: 'feminina britânica, jovem', bf_alice: 'feminina britânica', bf_lily: 'feminina britânica, leve'
        },
        rules: [
          'ANTES de escrever shots.json, pergunte ao usuário qual modo de voz quer: só narrador, só personagens (diálogo) ou misto. Se ele já disse, use o que disse; se não responder, use narration.',
          'Em dialogue/mixed: escolha uma voz diferente para cada personagem combinando com a personalidade (e diferente da do narrador). Sem "voice", o kit escolhe uma automaticamente.',
          'Em dialogue/mixed: quem fala a tomada precisa estar nos actors daquela cena. Escreva as falas em primeira pessoa, curtas, como conversa; alterne quem fala e dê reação (eyes/mouth) a quem escuta.',
          'Gere a voz só depois de gravar shots.json e scenes.json (as vozes dependem dos dois).'
        ]
      },
      characters: {
        style: 'Personagens Cartoon 3D (padrão, characterStyle "3d"): cabeça esférica branca grande com rosto expressivo, corpo de feijão com a roupa, braços e pernas finos pretos, mãos brancas, chapéu 3D, contorno grosso. Use "2d" só para episódios antigos.',
        rules: [
          'Cada personagem precisa ser reconhecível pela silhueta: combine chapéu (hat) + cor do casaco (coat) diferentes para cada um; nunca dois com o mesmo chapéu e casaco parecido.',
          'Cores de casaco saturadas e distintas (ex.: azul-marinho, verde-oliva, laranja-tijolo, roxo-vinho, mostarda). Rosto sempre branco; o roxo (emotion fume) é reservado para raiva.',
          'Detalhes que dão personalidade: collar (vest/tie/bowtie), pattern (pinstripe/dots), chain, moustache/beard/whiskers, glasses, hairStyle. Use 2-4 detalhes por personagem, não todos.',
          'Expressão em toda cena: eyes + mouth combinando com a fala (smug+flat para ironia, wide+o para susto, angry+teeth para raiva, happy+grin para alegria). Personagem que fala usa action "talk".',
          'Corpo: use "sit" (sentado) e "crouch" (agachado examinando algo) para variar a pose; "lean" 0.4-0.8 para se inclinar para a câmera em closes; braços (armL/armR) sempre que houver gesto.',
          'Com 2+ personagens na frente eles se viram sozinhos um para o outro (conversa em 3/4). Use "turn" (-1..1) só para forçar outra direção.',
          'A ferramenta de stills gera cast.png (folha de elenco 3D): mostre ao usuário e ajuste o cast antes de gerar as demais cenas (na aba 2D, em MODO DIRETO: mostre só no fim, junto com o vídeo).',
          'Crie personagens próprios: não copie personagens de canais ou marcas existentes.'
        ]
      },
      example
    }
  }

  async function generateVoice(projectId, engineId = 'animated-shorts', episode = 'ep1', voice = 'am_michael', speed = 1.05) {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    if (!/^[a-z0-9_]{2,40}$/i.test(voice)) throw new Error('Identificador de voz inválido.')
    const numericSpeed = Number(speed)
    if (!Number.isFinite(numericSpeed) || numericSpeed < 0.7 || numericSpeed > 1.4) throw new Error('Velocidade da voz deve ficar entre 0.7 e 1.4.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    await fs.access(path.join(engineDir, 'episodes', episode, 'shots.json'))
    const script = path.join(engineDir, 'scripts', 'voice.mjs')
    await fs.access(script)
    await fs.rm(path.join(engineDir, 'episodes', episode, 'timing.json'), { force: true })
    await fs.rm(path.join(engineDir, 'public', episode, 'mix.wav'), { force: true })
    const node = process.env.npm_node_execpath || (process.platform === 'win32' ? 'node.exe' : 'node')
    const job = await startJob({ projectId, engineId, kind: 'voice', episode, cwd: engineDir, command: node, args: [script, episode, voice, String(numericSpeed)] })
    return { started: true, jobId: job.id, episode, voice, speed: numericSpeed, note: 'Geração de narração Kokoro e alinhamento palavra a palavra iniciados localmente. O modelo de voz pode precisar ser baixado na primeira execução.' }
  }

  async function generateSound(projectId, engineId = 'animated-shorts', episode = 'ep1') {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    const marker = await fs.stat(path.join(engineDir, '.arise-video-project.json')).catch(() => null)
    if (!marker) throw new Error('Prepare primeiro o projeto audiovisual.')
    await fs.access(path.join(engineDir, 'episodes', episode, 'timing.json'))
    // v3.6: sound.json é opcional — sem ele, música padrão + efeitos automáticos do scenes.json
    await fs.access(path.join(engineDir, 'public', episode, 'voice.wav'))
    const script = path.join(engineDir, 'scripts', 'sound.mjs')
    await fs.access(script)
    await fs.rm(path.join(engineDir, 'public', episode, 'mix.wav'), { force: true })
    const node = process.env.npm_node_execpath || (process.platform === 'win32' ? 'node.exe' : 'node')
    const job = await startJob({ projectId, engineId, kind: 'sound', episode, cwd: engineDir, command: node, args: [script, episode] })
    return { started: true, jobId: job.id, episode, note: 'Geração local de música (abaixa sob a voz), ambiente em rajadas, efeitos automáticos tirados do scenes.json (no instante de cada ação) e mix iniciada.' }
  }

  // v6.6: sincronização LOCAL da gravação pessoal (pausas ou Whisper no computador) — sem enviar áudio para a internet
  async function alignVoiceLocal(projectId, engineId = 'animated-shorts', episode = 'ep1', method = 'pausas') {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    if (!['pausas', 'whisper'].includes(method)) throw new Error('Método inválido: use pausas ou whisper.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    const audioStat = await fs.stat(inside(engineDir, path.join('public', episode, 'voice.wav'))).catch(() => null)
    if (!audioStat?.isFile()) throw new Error('A narração WAV não foi encontrada. Importe sua gravação primeiro (import_video_voice).')
    await fs.access(path.join(engineDir, 'episodes', episode, 'shots.json'))
    const script = path.join(engineDir, 'scripts', 'align-local.mjs')
    await fs.access(script).catch(() => { throw new Error('O motor deste projeto ainda não tem o alinhamento local. Rode prepare_video_project para atualizar o motor.') })
    await fs.rm(path.join(engineDir, 'public', episode, 'mix.wav'), { force: true })
    const node = process.env.npm_node_execpath || (process.platform === 'win32' ? 'node.exe' : 'node')
    const job = await startJob({ projectId, engineId, kind: 'align', episode, cwd: engineDir, command: node, args: [script, episode, method] })
    return { started: true, jobId: job.id, episode, method, note: method === 'whisper' ? 'Whisper local iniciado no computador (na primeira vez baixa o modelo, ~150 MB). Acompanhe com get_video_job.' : 'Sincronização pelas pausas iniciada no computador. Acompanhe com get_video_job.' }
  }

  async function alignVoice(projectId, engineId = 'animated-shorts', episode = 'ep1', apiKey, dialog) {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    if (!apiKey) throw new Error('A chave OpenAI não está configurada para alinhar a narração.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    const audioPath = inside(engineDir, path.join('public', episode, 'voice.wav'))
    const scriptPath = inside(engineDir, path.join('episodes', episode, 'shots.json'))
    const audioStat = await fs.stat(audioPath).catch(() => null)
    if (!audioStat?.isFile()) throw new Error('A narração WAV não foi encontrada. Importe sua gravação primeiro.')
    if (audioStat.size > 25 * 1024 * 1024) throw new Error('O áudio ultrapassa 25 MB. Comprima ou divida a gravação antes de alinhar.')
    const shots = JSON.parse(await fs.readFile(scriptPath, 'utf8'))
    if (!Array.isArray(shots) || !shots.length || shots.some(item => !item || !String(item.text || '').trim())) throw new Error('shots.json precisa conter falas não vazias antes do alinhamento.')
    const confirmation = await dialog.showMessageBox({ type: 'info', buttons: ['Enviar áudio para transcrição', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Alinhar sua narração', message: 'Para sincronizar cada palavra com as cenas, o áudio será enviado à API da OpenAI (Whisper).', detail: 'A gravação original permanece salva localmente. O envio é usado somente para obter transcrição e tempos das palavras.' })
    if (confirmation.response !== 0) return { canceled: true, note: 'Envio para transcrição cancelado. A gravação original continua preservada.' }
    const form = new FormData()
    form.append('file', new Blob([await fs.readFile(audioPath)]), path.basename(audioPath))
    form.append('model', 'whisper-1')
    form.append('response_format', 'verbose_json')
    form.append('timestamp_granularities[]', 'word')
    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(180000) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data?.error?.message || `Whisper respondeu com status ${response.status}.`)
    const transcriptWords = Array.isArray(data.words) ? data.words : []
    if (!transcriptWords.length) throw new Error('A transcrição não retornou tempos por palavra. Nenhum timing.json foi criado.')
    const norm = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '')
    const expected = shots.map(shot => ({ id: Number(shot.id), words: String(shot.text).trim().split(/\s+/) }))
    const flat = expected.flatMap(shot => shot.words.map(word => ({ shotId: shot.id, word, normalized: norm(word) })))
    let cursor = 0, matched = 0
    const mapped = []
    for (const word of flat) {
      const target = word.normalized
      let best = -1, bestScore = 0
      for (let j = cursor; j < Math.min(transcriptWords.length, cursor + 5); j++) {
        const candidate = norm(transcriptWords[j].word)
        const score = target === candidate ? 1 : (target && candidate && (target.includes(candidate) || candidate.includes(target)) ? Math.min(target.length, candidate.length) / Math.max(target.length, candidate.length) : 0)
        if (score > bestScore) { bestScore = score; best = j }
        if (score === 1) break
      }
      if (best >= 0 && bestScore >= 0.72) { mapped.push({ ...word, start: Number(transcriptWords[best].start), end: Number(transcriptWords[best].end) }); cursor = best + 1; matched++ }
      else mapped.push({ ...word, start: null, end: null })
    }
    const ratio = matched / Math.max(1, flat.length)
    if (ratio < 0.92 || mapped.some(item => item.start === null)) return { aligned: false, matchRatio: Number(ratio.toFixed(3)), transcript: String(data.text || '').slice(0, 12000), note: 'A fala gravada diverge do roteiro em palavras demais para sincronização confiável. Ajuste shots.json ou a gravação; o timing.json anterior foi preservado.' }
    const timingShots = expected.map(shot => {
      const words = mapped.filter(item => item.shotId === shot.id).map(item => ({ w: item.word, start: Number(item.start.toFixed(3)), end: Number(item.end.toFixed(3)) }))
      return { id: shot.id, start: words[0]?.start ?? 0, end: words.at(-1)?.end ?? 0, words }
    })
    const total = Math.max(...timingShots.map(item => item.end))
    const timingPath = path.join(engineDir, 'episodes', episode, 'timing.json')
    const temp = `${timingPath}.tmp`
    await fs.writeFile(temp, JSON.stringify({ voice: 'user_recording', speed: 1, total: Number(total.toFixed(3)), shots: timingShots }, null, 2), 'utf8')
    await fs.rename(temp, timingPath)
    return { aligned: true, matchRatio: Number(ratio.toFixed(3)), totalSeconds: Number(total.toFixed(2)), words: flat.length, timing: path.join('video-production', engineId, 'episodes', episode, 'timing.json'), note: 'Transcrição alinhada por palavra. A gravação original não foi alterada.' }
  }


  async function startJob({ projectId, engineId, kind, cwd, command, args, env, episode = null, composition = null }) {
    await ensureJobsLoaded()
    const id = randomUUID()
    const job = {
      id, projectId, engineId, kind, episode, composition, status: 'running', startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(), finishedAt: null, exitCode: null, command: [command, ...args].join(' '),
      // Persist the executable and argument vector separately: a display string
      // is not safe or reversible enough to reconstruct a Windows process.
      executable: String(command), args: Array.isArray(args) ? args.map(String) : [], cwd: path.resolve(cwd),
      recovery: { replayable: true, policy: 'manual_review_required', recordedAt: new Date().toISOString() },
      stdout: '', stderr: '', progress: null, progressDetail: null, stage: kind === 'install' ? 'Preparação' : kind === 'render' ? 'Renderização' : 'Inicializando', message: 'Processo iniciado; aguardando saída do motor.', process: null, output: null, outputRelative: null
    }
    const child = spawn(command, args, hiddenSpawnOptions({ cwd, env: env || process.env }))
    job.process = child
    const append = (key, chunk) => {
      const text = chunk.toString()
      job[key] = (job[key] + text).slice(-50000)
      job.updatedAt = new Date().toISOString()
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      const detail = lines.at(-1) || `${kind} em execução`
      const frameMatch = text.match(/(?:rendered|rendering|frame|shot|tomada|still|imagem)\s*(?:#|n[ºo.]?\s*)?(\d+)\s*(?:\/|of|de)\s*(\d+)/i)
        || text.match(/\b(\d+)\s*\/\s*(\d+)\b/)
      if (frameMatch) {
        const current = Number(frameMatch[1]); const total = Number(frameMatch[2])
        if (total > 0 && current >= 0 && current <= total) {
          job.progress = Math.round((current / total) * 100)
          job.progressDetail = { current, total }
        }
      }
      const lower = detail.toLowerCase()
      if (/error|failed|erro|falh/.test(lower)) job.stage = 'Atenção: erro informado pelo processo'
      else if (/frame|render|shot|compos/.test(lower)) job.stage = 'Renderização'
      else if (/install|npm|dependenc/.test(lower)) job.stage = 'Preparação de dependências'
      else if (/voice|kokoro|narra|audio|áudio/.test(lower)) job.stage = 'Áudio e narração'
      else if (/still|image|imagem/.test(lower)) job.stage = 'Geração de imagens'
      else job.stage = job.stage || (kind === 'install' ? 'Preparação' : kind === 'render' ? 'Renderização' : 'Processamento')
      job.message = detail.slice(0, 1000)
      persistJobs().catch(() => {})
      onActivity({ stage: job.stage, detail: `${engineId}: ${job.message}`, jobId: id, kind, status: job.status, progress: job.progress ?? null, progressDetail: job.progressDetail ?? null, message: job.message })
    }
    child.stdout.on('data', chunk => append('stdout', chunk))
    child.stderr.on('data', chunk => append('stderr', chunk))
    child.on('error', error => {
      job.status = 'failed'; job.stage = 'Falha ao iniciar'; job.message = error.message; job.stderr += `\n${error.message}`; job.finishedAt = new Date().toISOString(); job.updatedAt = job.finishedAt; job.process = null
      job.recovery = { ...(job.recovery || {}), replayable: false, policy: 'manual_review_required', reason: 'process_spawn_error' }
      persistJobs().catch(() => {})
    })
    child.on('close', code => {
      if (job.status === 'cancelled') return
      job.exitCode = code
      job.status = code === 0 ? 'completed' : 'failed'
      job.stage = code === 0 ? 'Concluído' : 'Falhou'
      job.message = code === 0 ? 'Processo finalizado com sucesso.' : `Processo finalizado com código ${code}.`
      job.finishedAt = new Date().toISOString()
      job.updatedAt = job.finishedAt
      job.process = null
      persistJobs().catch(() => {})
      onActivity({ stage: job.status === 'completed' ? 'completed' : 'failed', detail: `${engineId}: ${kind} ${job.status === 'completed' ? 'concluído' : 'falhou (código ' + code + ')'}` })
    })
    jobs.set(id, job)
    await persistJobs()
    return job
  }

  async function inspectStillFiles(engineDir, episode) {
    const directory = inside(engineDir, path.join('out', 'stills', episode))
    const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => [])
    const images = []
    for (const entry of entries) {
      if (!entry.isFile() || !/^s\d+(?:-v\d+)?\.png$/i.test(entry.name)) continue
      const file = inside(directory, entry.name)
      const data = await fs.readFile(file)
      if (data.length < 33 || data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || data.subarray(12, 16).toString('ascii') !== 'IHDR') continue
      const width = data.readUInt32BE(16), height = data.readUInt32BE(20)
      if (!width || !height) continue
      const stat = await fs.stat(file)
      const match = entry.name.match(/^s(\d+)(?:-v(\d+))?\.png$/i)
      images.push({ id: Number(match[1]), version: Number(match[2] || 1), file: entry.name, path: path.join('out', 'stills', episode, entry.name), bytes: stat.size, width, height, modifiedAt: stat.mtime.toISOString() })
    }
    // Keep every source file untouched, but expose one deterministic canonical candidate per shot.
    const latestByShot = new Map()
    for (const image of images) {
      const current = latestByShot.get(image.id)
      if (!current || image.version > current.version || (image.version === current.version && image.modifiedAt > current.modifiedAt)) latestByShot.set(image.id, image)
    }
    const selected = [...latestByShot.values()].sort((a, b) => a.id - b.id)
    return { directory, images: selected }
  }

  async function listStills(projectId, engineId = 'animated-shorts', episode = 'ep1') {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    const { directory, images } = await inspectStillFiles(engineDir, episode)
    const approvalPath = path.join(directory, 'approval.json')
    let approval = null
    try { approval = JSON.parse(await fs.readFile(approvalPath, 'utf8')) } catch {}
    const castStat = await fs.stat(path.join(directory, 'cast.png')).catch(() => null)
    const castSheet = castStat?.isFile() ? path.join('out', 'stills', episode, 'cast.png') : null
    // v6.6c: cada still leva a frase da tomada (para a galeria ao vivo mostrar a imagem com o texto embaixo)
    let texts = {}
    try { const sh = JSON.parse(await fs.readFile(path.join(engineDir, 'episodes', episode, 'shots.json'), 'utf8')); for (const x of Array.isArray(sh) ? sh : []) texts[x.id] = String(x.say || x.text || '') } catch {}
    let total = Object.keys(texts).length
    const withText = images.map(img => ({ ...img, text: texts[img.id] || '' }))
    return { projectId, engineId, episode, directory: path.join('video-production', engineId, 'out', 'stills', episode), count: images.length, total, images: withText, castSheet, approval, approved: approval?.approved === true }
  }

  async function approveStills(projectId, engineId = 'animated-shorts', episode = 'ep1', approved = true, issues = []) {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    if (typeof approved !== 'boolean') throw new Error('A aprovação dos stills deve ser verdadeira ou falsa.')
    if (!Array.isArray(issues) || issues.length > 100) throw new Error('Lista de problemas de stills inválida.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    const { directory, images } = await inspectStillFiles(engineDir, episode)
    if (approved && images.length === 0) throw new Error('Não é possível aprovar: nenhuma imagem PNG válida foi encontrada.')
    if (approved) {
      const shotsPath = path.join(engineDir, 'episodes', episode, 'shots.json')
      const shotInfo = validateShots(parseEpisodeJson(await fs.readFile(shotsPath, 'utf8'), `episodes/${episode}/shots.json`), `episodes/${episode}/shots.json`)
      const imageIds = new Set(images.map(image => image.id))
      const missingIds = [...shotInfo.ids].filter(id => !imageIds.has(id))
      const unexpectedIds = [...imageIds].filter(id => !shotInfo.ids.has(id))
      if (missingIds.length || unexpectedIds.length) {
        const details = [missingIds.length ? `faltam ${missingIds.join(', ')}` : '', unexpectedIds.length ? `sobram ${unexpectedIds.join(', ')}` : ''].filter(Boolean).join('; ')
        throw new Error(`Não é possível aprovar o episódio completo: IDs de stills não correspondem às tomadas de shots.json (${details}).`)
      }
    }
    const approvalPath = path.join(directory, 'approval.json')
    await fs.mkdir(directory, { recursive: true })
    const record = {
      schemaVersion: 1, projectId, engineId, episode, approved,
      issues: issues.map(item => String(item).slice(0, 500)).slice(0, 100),
      imageCount: images.length,
      images: images.map(({ id, file, bytes, width, height }) => ({ id, file, bytes, width, height })),
      approvedAt: approved ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString()
    }
    const temp = `${approvalPath}.${randomUUID()}.tmp`
    await fs.writeFile(temp, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' })
    await fs.rename(temp, approvalPath)
    const readBack = JSON.parse(await fs.readFile(approvalPath, 'utf8'))
    if (readBack.projectId !== projectId || readBack.episode !== episode || readBack.approved !== approved) throw new Error('A confirmação da aprovação não passou na verificação de leitura.')
    return { approved, projectId, engineId, episode, imageCount: images.length, issues: record.issues, approvalPath: path.join('video-production', engineId, 'out', 'stills', episode, 'approval.json'), persisted: true }
  }

  // v6.6: progresso TOTAL do vídeo mais recente do projeto (0–100%), calculado pelos arquivos reais + jobs em andamento
  async function overallProgress(projectId, engineId = 'animated-shorts') {
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    const epRoot = path.join(engineDir, 'episodes')
    const names = await fs.readdir(epRoot).catch(() => [])
    let episode = null, newest = 0
    for (const name of names) {
      if (!SAFE_ID.test(name) || ['exemplo', 'animais', 'antest', 'kokoro-test', 'ep4a', 'ep1long'].includes(name)) continue
      const st = await fs.stat(path.join(epRoot, name)).catch(() => null)
      if (!st?.isDirectory()) continue
      let m = st.mtimeMs
      for (const f of ['shots.json', 'plano.json', 'scenes.json', 'timing.json']) { const fst = await fs.stat(path.join(epRoot, name, f)).catch(() => null); if (fst) m = Math.max(m, fst.mtimeMs) }
      if (m > newest) { newest = m; episode = name }
    }
    if (!episode) return { episode: null, percent: 0, steps: [] }
    const has = async (...parts) => Boolean((await fs.stat(path.join(engineDir, ...parts)).catch(() => null))?.size)
    let shotCount = 0
    try { const sh = JSON.parse(await fs.readFile(path.join(epRoot, episode, 'shots.json'), 'utf8')); shotCount = Array.isArray(sh) ? sh.length : 0 } catch {}
    let stillsDone = 0, approved = false
    try { const st = await listStills(projectId, engineId, episode); stillsDone = st.images.length; approved = Boolean(st.approved) } catch {}
    const jobs = ((await listJobs(projectId).catch(() => [])) || []).filter(j => j.episode === episode && ['queued', 'running', 'starting'].includes(String(j.status || '').toLowerCase()))
    const jobPct = (kind) => { const j = jobs.find(x => x.kind === kind); return j ? (typeof j.progress === 'number' ? Math.max(0, Math.min(100, j.progress)) / 100 : 0.3) : null }
    const out = path.join('episodes', episode, 'out')
    const rendered = await has(out, `${episode}-short.mp4`)
    const steps = [
      { key: 'roteiro', label: 'Roteiro', weight: 8, done: await has('episodes', episode, 'shots.json') },
      { key: 'plano', label: 'Plano', weight: 8, done: await has('episodes', episode, 'plano.json') },
      { key: 'cenas', label: 'Cenas', weight: 10, done: await has('episodes', episode, 'scenes.json') },
      { key: 'stills', label: 'Stills', weight: 20, done: shotCount > 0 && stillsDone >= shotCount, partial: shotCount ? Math.min(1, stillsDone / shotCount) : 0, job: jobPct('stills') },
      { key: 'aprovacao', label: 'Aprovação', weight: 4, done: approved || rendered },
      { key: 'voz', label: 'Voz', weight: 10, done: await has('episodes', episode, 'timing.json'), job: jobPct('voice') ?? jobPct('align') },
      { key: 'som', label: 'Som', weight: 5, done: await has('public', episode, 'mix.wav'), job: jobPct('sound') },
      { key: 'render', label: 'Render', weight: 30, done: rendered && !jobs.some(j => j.kind === 'render'), job: jobPct('render') },
      { key: 'medidas', label: 'Medidas', weight: 5, done: await has(out, 'medidas.md') && !jobs.some(j => j.kind === 'render') }
    ]
    let pct = 0
    for (const st of steps) pct += st.weight * (st.done ? 1 : Math.max(st.partial || 0, st.job ?? 0))
    const current = steps.find(st => !st.done) || null
    const job = jobs[0] || null
    return { episode, percent: Math.round(pct), steps: steps.map(({ key, label, done }) => ({ key, label, done })), current: current ? current.label : 'Concluído', running: Boolean(job), jobDetail: job ? `${job.stage || 'Processando'}${typeof job.progress === 'number' ? ` · ${Math.round(job.progress)}%` : ''}${job.progressDetail ? ` · ${job.progressDetail.current}/${job.progressDetail.total}` : ''}` : '' }
  }

  async function pipelineStatus(projectId, engineId = 'animated-shorts', episode = 'ep1') {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    const [shotsStat, timingStat, voiceStat, mixStat, stills] = await Promise.all([
      fs.stat(path.join(engineDir, 'episodes', episode, 'shots.json')).catch(() => null),
      fs.stat(path.join(engineDir, 'episodes', episode, 'timing.json')).catch(() => null),
      fs.stat(path.join(engineDir, 'public', episode, 'voice.wav')).catch(() => null),
      fs.stat(path.join(engineDir, 'public', episode, 'mix.wav')).catch(() => null),
      listStills(projectId, engineId, episode)
    ])
    const shotsPath = path.join(engineDir, 'episodes', episode, 'shots.json')
    const shotInfo = validateShots(parseEpisodeJson(await fs.readFile(shotsPath, 'utf8'), `episodes/${episode}/shots.json`), `episodes/${episode}/shots.json`)
    const expectedShotIds = [...shotInfo.ids].sort((a, b) => a - b)
    const currentImages = stills.images.map(({ id, file, bytes, width, height }) => ({ id, file, bytes, width, height }))
    const actualShotIds = currentImages.map(image => image.id).sort((a, b) => a - b)
    const allStillsPresent = expectedShotIds.length === actualShotIds.length && expectedShotIds.every((id, index) => id === actualShotIds[index])
    const approvedImages = stills.approval?.images || []
    const approvalMatches = stills.approved && approvedImages.length === currentImages.length
      && currentImages.every((image, index) => {
        const approvedImage = approvedImages[index]
        return approvedImage && approvedImage.id === image.id && approvedImage.file === image.file && approvedImage.bytes === image.bytes && approvedImage.width === image.width && approvedImage.height === image.height
      })
    let scenesCheck = null
    let scenesErrors = []
    const scenesPath = path.join(engineDir, 'episodes', episode, 'scenes.json')
    if (await fs.stat(scenesPath).then(item => item.isFile()).catch(() => false)) {
      try {
        const result = loadSceneSchema(engineDir).validateScenes(JSON.parse(await fs.readFile(scenesPath, 'utf8')), { shotIds: shotInfo.ids })
        scenesCheck = result.ok; scenesErrors = result.errors
      } catch (error) { scenesCheck = false; scenesErrors = [error.message] }
    }
    const checks = {
      ...(scenesCheck === null ? {} : { scenes: scenesCheck }),
      shots: Boolean(shotsStat?.isFile() && shotsStat.size > 0),
      timing: Boolean(timingStat?.isFile() && timingStat.size > 0),
      voice: Boolean(voiceStat?.isFile() && voiceStat.size > 0),
      mix: Boolean(mixStat?.isFile() && mixStat.size > 0),
      stills: allStillsPresent,
      stillsApproved: Boolean(allStillsPresent && approvalMatches)
    }
    const missing = Object.entries(checks).filter(([, value]) => !value).map(([key]) => key)
    return { projectId, engineId, episode, mode: scenesCheck === null ? 'code' : 'scenes', sceneErrors: scenesErrors.slice(0, 20), checks, missing, readyToRender: missing.length === 0, stillCount: stills.count, approval: stills.approval || null, note: missing.length ? `Etapas pendentes: ${missing.join(', ')}.` : 'Materiais, imagens e aprovação conferidos. Pronto para renderizar.' }
  }

  async function generateStills(projectId, engineId = 'animated-shorts', episode = 'ep1', frame = 20, shotId = null) {
    if (engineId !== 'animated-shorts' || !SAFE_ID.test(episode)) throw new Error('Motor ou episódio inválido.')
    const numericFrame = Number(frame)
    if (!Number.isSafeInteger(numericFrame) || numericFrame < 0 || numericFrame > 10000) throw new Error('Frame inválido.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual.') })
    const shotsPath = path.join(engineDir, 'episodes', episode, 'shots.json')
    const shotInfo = validateShots(parseEpisodeJson(await fs.readFile(shotsPath, 'utf8'), `episodes/${episode}/shots.json`), `episodes/${episode}/shots.json`)
    // v72m: shotId pode ser uma lista (várias fotos numa chamada só)
    const pedidos = Array.isArray(shotId) ? [...new Set(shotId.map(Number))].sort((a, b) => a - b) : null
    for (const n of pedidos || []) if (!Number.isSafeInteger(n) || !shotInfo.ids.has(n)) throw new Error(`Tomada solicitada não existe em ${episode}/shots.json: ${String(n)}.`)
    const selectedShotId = pedidos ? (pedidos.length === 1 ? pedidos[0] : null) : shotId === null || shotId === undefined || shotId === '' ? null : Number(shotId)
    if (selectedShotId !== null && (!Number.isSafeInteger(selectedShotId) || !shotInfo.ids.has(selectedShotId))) {
      throw new Error(`Tomada solicitada não existe em ${episode}/shots.json: ${String(shotId)}.`)
    }
    const selectedIds = pedidos || (selectedShotId === null ? [...shotInfo.ids].sort((a, b) => a - b) : [selectedShotId])
    const script = path.join(engineDir, 'scripts', 'stills.mjs')
    await fs.access(script).catch(() => { throw new Error('O script scripts/stills.mjs não existe na cópia de produção.') })
    await linkSharedDeps(engineDir, engineId).catch(() => 'missing')
    const cli = resolveRemotionCli(engineDir)
    if (!cli) throw new Error('Remotion CLI não encontrado na pasta de dependências do motor.')
    await fs.mkdir(path.join(engineDir, 'out', 'stills', episode), { recursive: true })
    await fs.rm(path.join(engineDir, 'out', 'stills', episode, 'approval.json'), { force: true })
    const node = resolveNodeExecutable()
    const args = [script, `--ep=${episode}`, `--frame=${numericFrame}`, ...selectedIds.map(String)]
    const job = await startJob({ projectId, engineId, kind: 'stills', cwd: engineDir, command: node, args, episode })
    return { started: true, jobId: job.id, episode, frame: numericFrame, shotId: selectedShotId, count: selectedIds.length, selectedIds, scope: pedidos && pedidos.length > 1 ? 'some-shots' : selectedShotId === null ? 'episode' : 'single-shot', note: pedidos && pedidos.length > 1 ? `Geração de ${pedidos.length} stills iniciada (${pedidos.join(', ')}), em sequência, num job só. Espere com get_video_job waitSeconds 240.` : selectedShotId === null ? 'Geração dos stills do episódio iniciada (todas as tomadas, em sequência, num job só). Espere com get_video_job waitSeconds 240.' : `Geração de um único still iniciada: tomada ${selectedShotId}, frame ${numericFrame}. A aprovação anterior foi invalidada porque uma imagem está sendo atualizada.` }
  }

  // v5: folha da ficha canônica de um personagem da SÉRIE (giro + expressões) — o usuário aprova antes dos episódios
  async function renderCanonSheet(projectId, { name, displayName, spec, version = 1 }, outputAbsolute) {
    if (!SAFE_ID.test(String(name || ''))) throw new Error('Nome de personagem inválido para a ficha.')
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', 'animated-shorts'))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual (prepare_video_project) para gerar fichas.') })
    const script = path.join(engineDir, 'scripts', 'canon-sheet.mjs')
    await fs.access(script).catch(() => { throw new Error('Motor desatualizado: rode prepare_video_project para receber o gerador de fichas.') })
    const out = path.resolve(outputAbsolute)
    if (!out.startsWith(path.resolve(root) + path.sep)) throw new Error('A ficha precisa ser salva dentro do projeto.')
    await linkSharedDeps(engineDir, 'animated-shorts').catch(() => 'missing')
    if (!resolveRemotionCli(engineDir)) throw new Error('Remotion CLI não encontrado na pasta de dependências do motor.')
    const propsFile = path.join(engineDir, 'out', 'canon', `${name}.json`)
    await fs.mkdir(path.dirname(propsFile), { recursive: true })
    await fs.writeFile(propsFile, JSON.stringify({ name, displayName: displayName || name, spec, note: `versão ${version}` }), 'utf8')
    await fs.rm(out, { force: true })
    const job = await startJob({ projectId, engineId: 'animated-shorts', kind: 'canon', cwd: engineDir, command: resolveNodeExecutable(), args: [script, `--props=${propsFile}`, `--out=${out}`] })
    return { started: true, jobId: job.id }
  }

  async function advancePipeline(projectId, engineId = 'animated-shorts', episode = 'ep1', composition = 'Short') {
    const pipeline = await pipelineStatus(projectId, engineId, episode)
    if (!pipeline.readyToRender) return { started: false, blocked: true, pipeline, note: pipeline.note }
    return render(projectId, engineId, { episode, composition })
  }

  // ---- v3.8: dependências compartilhadas entre projetos ----
  // O Remotion é baixado UMA vez para uma pasta do app (por versão do package-lock) e cada projeto novo recebe
  // um atalho (junction no Windows) para ela: sem nova janela de instalação e sem baixar tudo de novo por projeto.
  const sharedDepsRoot = path.join(dataDirectory || path.join(process.cwd(), '.arise-video-production'), 'engine-deps')
  async function depsKey(engineDir) {
    const h = createHash('sha256')
    for (const f of ['package.json', 'package-lock.json']) h.update(await fs.readFile(path.join(engineDir, f), 'utf8').catch(() => ''))
    return h.digest('hex').slice(0, 16)
  }
  async function sharedDepsDir(engineDir, engineId) { return path.join(sharedDepsRoot, `${engineId}-${await depsKey(engineDir)}`) }
  async function linkSharedDeps(engineDir, engineId) {
    if (resolveRemotionCli(engineDir)) return 'installed'
    const shared = await sharedDepsDir(engineDir, engineId)
    if (!resolveRemotionCli(shared)) return 'missing'
    const target = path.join(engineDir, 'node_modules')
    const existing = await fs.lstat(target).catch(() => null)
    if (existing) await fs.rename(target, `${target}.incompleto-${Date.now()}`).catch(async () => { await fs.rm(target, { recursive: true, force: true }) })
    await fs.symlink(path.join(shared, 'node_modules'), target, process.platform === 'win32' ? 'junction' : 'dir')
    return resolveRemotionCli(engineDir) ? 'linked' : 'missing'
  }
  // Para a interface decidir se precisa pedir confirmação de download (só quando não há cópia compartilhada)
  async function depsStatus(projectId, engineId = 'animated-shorts') {
    const root = await resolveProject(projectId)
    const engineDir = path.join(root, 'video-production', engineId)
    const marker = await fs.stat(path.join(engineDir, '.arise-video-project.json')).catch(() => null)
    if (marker && resolveRemotionCli(engineDir)) return { state: 'installed', needsDownload: false }
    const template = (await getEngineTemplate(engineId)).template
    const shared = await sharedDepsDir(marker ? engineDir : template, engineId)
    return resolveRemotionCli(shared) ? { state: 'shared', needsDownload: false } : { state: 'missing', needsDownload: true }
  }

  async function setup(projectId, engineId = 'animated-shorts') {
    await ensureJobsLoaded()
    const root = await resolveProject(projectId)
    const prepared = await prepare(projectId, engineId)
    const engineDir = inside(root, prepared.relativePath)
    const packageFile = path.join(engineDir, 'package.json')
    await fs.access(packageFile)
    const linkState = await linkSharedDeps(engineDir, engineId).catch(() => 'missing')
    if (linkState === 'linked') return { started: false, alreadyInstalled: true, linked: true, status: 'completed', relativePath: prepared.relativePath, note: 'Dependências Remotion reaproveitadas da cópia compartilhada do app (nada foi baixado).' }
    const installedCli = resolveRemotionCli(engineDir)
    if (installedCli) return { started: false, alreadyInstalled: true, status: 'completed', relativePath: prepared.relativePath, note: 'As dependências Remotion já estão instaladas neste projeto. Nenhum pacote foi reinstalado.' }
    const active = [...jobs.values()].find(job => job.projectId === projectId && job.engineId === engineId && job.status === 'running')
    if (active) return { started: false, jobId: active.id, status: active.status, note: 'Já existe uma preparação ou renderização em andamento.' }
    // instala UMA vez na pasta compartilhada; ao terminar, prepare()/setup() ligam o projeto a ela
    const shared = await sharedDepsDir(engineDir, engineId)
    await fs.mkdir(shared, { recursive: true })
    for (const f of ['package.json', 'package-lock.json']) await fs.copyFile(path.join(engineDir, f), path.join(shared, f)).catch(() => {})
    const invocation = windowsNpmInvocation(['ci', '--no-audit', '--no-fund'])
    const job = await startJob({ projectId, engineId, kind: 'install', cwd: shared, command: invocation.command, args: invocation.args })
    return { started: true, jobId: job.id, status: job.status, relativePath: prepared.relativePath, note: 'Instalação das dependências do motor iniciada numa pasta compartilhada do app (só desta vez; os próximos projetos reaproveitam). Ela não altera node_modules do ARISE CODE. Ao terminar, chame setup_video_engine de novo para ligar o projeto.' }
  }

  async function render(projectId, engineId = 'animated-shorts', options = {}) {
    const root = await resolveProject(projectId)
    const { engine } = await getEngineTemplate(engineId)
    const relative = path.join('video-production', engineId)
    const engineDir = inside(root, relative)
    const marker = await fs.stat(path.join(engineDir, '.arise-video-project.json')).catch(() => null)
    if (!marker) throw new Error('O projeto de vídeo ainda não foi preparado. Prepare o motor antes de renderizar.')
    await linkSharedDeps(engineDir, engineId).catch(() => 'missing')
    const cli = resolveRemotionCli(engineDir)
    if (engineId !== 'animated-shorts') throw new Error('A renderização automática desta versão está habilitada somente para Animated Shorts. Os outros motores permanecem disponíveis para planejamento e preparação.')
    if (!cli) {
      const packagePath = path.join(engineDir, 'node_modules', '@remotion', 'cli', 'package.json')
      const packageExists = await fs.access(packagePath).then(() => true).catch(() => false)
      throw new Error(packageExists ? 'O pacote @remotion/cli existe, mas sua entrada executável não foi localizada. Verifique a instalação do pacote.' : 'O @remotion/cli não foi encontrado em video-production/animated-shorts/node_modules. A instalação pode ter ocorrido em outro diretório; execute o diagnóstico de dependências no diretório do motor.')
    }
    const allowedCompositions = new Set(['Short', 'Long', 'Short16x9'])
    const composition = allowedCompositions.has(String(options.composition || '')) ? String(options.composition) : 'Short'
    const episode = String(options.episode || 'ep1')
    if (!SAFE_ID.test(episode)) throw new Error('Identificador de episódio inválido.')
    const outputRelative = path.join('episodes', episode, 'out', `${episode}-${composition.toLowerCase()}.mp4`)
    const output = inside(engineDir, outputRelative)
    await fs.mkdir(path.dirname(output), { recursive: true })
    const entry = path.join(engineDir, 'src', 'index.ts')
    await fs.access(entry)
    const sceneMode = await fs.stat(path.join(engineDir, 'episodes', episode, 'scenes.json')).then(item => item.isFile()).catch(() => false)
    if (sceneMode) {
      const shotInfo = validateShots(parseEpisodeJson(await fs.readFile(path.join(engineDir, 'episodes', episode, 'shots.json'), 'utf8'), `episodes/${episode}/shots.json`), `episodes/${episode}/shots.json`)
      loadSceneSchema(engineDir).assertScenes(parseEpisodeJson(await fs.readFile(path.join(engineDir, 'episodes', episode, 'scenes.json'), 'utf8'), `episodes/${episode}/scenes.json`), { shotIds: shotInfo.ids })
    } else {
      await fs.access(path.join(engineDir, 'src', episode, 'Episode.tsx')).catch(() => { throw new Error(`O episódio ${episode} não tem scenes.json nem código-fonte (src/${episode}/Episode.tsx).`) })
    }
    await fs.access(path.join(engineDir, 'src', 'Root.tsx'))
    const packageData = JSON.parse(await fs.readFile(path.join(engineDir, 'package.json'), 'utf8'))
    await fs.access(path.join(engineDir, 'package-lock.json'))
    if (!packageData.dependencies?.remotion || !packageData.dependencies?.['@remotion/cli']) throw new Error('O package.json da cópia de produção não declara Remotion e @remotion/cli.')
    const realEngineDir = await fs.realpath(engineDir)
    const realEntry = await fs.realpath(entry)
    if (!realEntry.startsWith(realEngineDir + path.sep)) throw new Error('O entrypoint resolvido está fora da raiz física do motor.')
    await fs.access(path.join(engineDir, 'episodes', episode, 'timing.json')).catch(() => { throw new Error(`O episódio ${episode} não possui timing.json. Gere a voz ou alinhe a narração antes de renderizar.`) })
    await fs.access(path.join(engineDir, 'public', episode, 'voice.wav')).catch(() => { throw new Error(`O episódio ${episode} não possui voice.wav. Importe sua gravação ou gere voz sintética antes de renderizar.`) })
    await fs.access(path.join(engineDir, 'public', episode, 'mix.wav')).catch(async () => {
      await fs.access(path.join(engineDir, 'public', episode, 'voice.wav')).catch(() => { throw new Error(`O episódio ${episode} não possui voice.wav.`) })
      throw new Error(`O episódio ${episode} ainda não possui mix.wav. Gere a trilha e a mixagem antes de renderizar.`)
    })
    // Kit novo: scripts/render.mjs escolhe o episódio pelos props (sem editar Root.tsx), confere tipos e valida o MP4.
    const renderScript = path.join(engineDir, 'scripts', 'render.mjs')
    const hasRenderScript = await fs.stat(renderScript).then(item => item.isFile()).catch(() => false)
    if (!hasRenderScript && sceneMode) throw new Error('Este projeto usa um kit antigo sem scripts/render.mjs. Rode prepare_video_project para atualizar o motor.')
    const args = hasRenderScript
      ? [renderScript, `--ep=${episode}`, `--comp=${composition}`, `--out=${output}`]
      : [cli, 'render', realEntry, composition, output, '--codec=h264', '--crf=18']
    const node = resolveNodeExecutable()
    const job = await startJob({ projectId, engineId, kind: 'render', episode, composition, cwd: engineDir, command: node, args })
    job.output = output
    job.outputRelative = path.join(relative, outputRelative)
    await persistJobs()
    return { started: true, jobId: job.id, status: job.status, output: job.outputRelative, composition, episode, projectRoot: root, engineRoot: realEngineDir, entrypoint: realEntry, workingDirectory: realEngineDir, note: 'Renderização iniciada com entrypoint, CLI, saída e diretório de trabalho vinculados à mesma raiz física do motor.' }
  }

  async function inspect(projectId, engineId = 'animated-shorts') {
    const root = await resolveProject(projectId)
    const { template } = await getEngineTemplate(engineId)
    const engineRoot = inside(root, path.join('video-production', engineId))
    const paths = {
      projectRoot: root,
      templateRoot: template,
      productionRoot: engineRoot,
      packageJson: path.join(engineRoot, 'package.json'),
      packageLock: path.join(engineRoot, 'package-lock.json'),
      remotionCli: path.join(engineRoot, 'node_modules', '@remotion', 'cli', 'cli.js'),
      entrypoint: path.join(engineRoot, 'src', 'index.ts'),
      outputRoot: path.join(engineRoot, 'episodes')
    }
    const exists = {}
    for (const [key, value] of Object.entries(paths)) exists[key] = await fs.stat(value).then(st => key.endsWith('Root') ? st.isDirectory() : st.isFile()).catch(() => false)
    let marker = null
    try { marker = JSON.parse(await fs.readFile(path.join(engineRoot, '.arise-video-project.json'), 'utf8')) } catch {}
    return { engineId, paths, exists, marker, consistent: exists.packageJson && exists.packageLock && exists.entrypoint && marker?.projectId === projectId && marker?.engineId === engineId }
  }

  async function status(jobId) {
    await ensureJobsLoaded()
    // A child-process close event updates the in-memory state before its
    // durable write necessarily finishes. Flush pending writes before
    // exposing a terminal state so a newly created instance cannot read
    // a stale 'running' snapshot and misclassify a completed job.
    await persistenceQueue
    const job = jobs.get(String(jobId || ''))
    if (!job) throw new Error('Trabalho audiovisual não encontrado no histórico persistido.')
    const { process: child, ...safe } = job
    const outputPath = safe.output || (safe.outputRelative && safe.cwd ? path.resolve(safe.cwd, safe.outputRelative) : null)
    const outputStat = safe.kind === 'render' && safe.status === 'completed' && outputPath
      ? await fs.stat(outputPath).catch(() => null)
      : null
    const outputExists = Boolean(outputStat?.isFile() && outputStat.size > 0)
    return { ...safe, output: safe.outputRelative || null, outputExists, outputBytes: outputExists ? outputStat.size : null }
  }

  async function listJobs(projectId) {
    await ensureJobsLoaded()
    return [...jobs.values()]
      .filter(job => !projectId || job.projectId === String(projectId))
      .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
      .slice(0, 100)
      .map(({ process: child, stdout, stderr, ...job }) => ({
        ...job,
        hasLogs: Boolean(stdout || stderr),
        recentLogs: [...String(stdout || '').split(/\r?\n/), ...String(stderr || '').split(/\r?\n/)].map(line => line.trim()).filter(Boolean).slice(-6)
      }))
  }

  async function listInterruptedJobs(projectId) {
    await ensureJobsLoaded()
    return [...jobs.values()]
      .filter(job => (!projectId || job.projectId === String(projectId)) && job.status === 'interrupted')
      .sort((a, b) => String(b.updatedAt || b.startedAt).localeCompare(String(a.updatedAt || a.startedAt)))
      .map(({ process: child, stdout, stderr, ...job }) => ({
        ...job,
        stdout: undefined,
        stderr: undefined,
        hasLogs: Boolean(stdout || stderr),
        recovery: {
          ...(job.recovery || {}),
          replayable: false,
          policy: 'manual_review_required',
          action: 'inspect_outputs_before_restarting'
        },
        safeToAutoResume: false
      }))
  }

  async function cancel(jobId) {
    await ensureJobsLoaded()
    const job = jobs.get(String(jobId || ''))
    if (!job || job.status !== 'running' || !job.process) throw new Error('Não existe um processo ativo para cancelar.')
    job.status = 'cancelled'
    job.finishedAt = new Date().toISOString()
    job.updatedAt = job.finishedAt
    job.process.kill()
    job.process = null
    await persistJobs()
    return { cancelled: true, jobId: job.id }
  }

  async function importVoice(projectId, engineId = 'animated-shorts', episode = 'ep1', dialog) {
    const root = await resolveProject(projectId)
    if (engineId !== 'animated-shorts') throw new Error('Importação direta de voz está habilitada somente para Animated Shorts nesta versão.')
    if (!SAFE_ID.test(episode)) throw new Error('Identificador de episódio inválido.')
    const relative = path.join('video-production', engineId)
    const engineDir = inside(root, relative)
    const marker = await fs.stat(path.join(engineDir, '.arise-video-project.json')).catch(() => null)
    if (!marker) throw new Error('Prepare primeiro o projeto audiovisual.')
    const result = await dialog.showOpenDialog({
      title: 'Selecionar sua narração',
      properties: ['openFile'],
      filters: [{ name: 'Áudio', extensions: ['wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg'] }]
    })
    if (result.canceled || !result.filePaths?.[0]) return { canceled: true }
    const source = result.filePaths[0]
    const ext = path.extname(source).toLowerCase()
    const publicDir = inside(engineDir, path.join('public', episode))
    await fs.mkdir(publicDir, { recursive: true })
    const originalName = `voice-original-${randomUUID()}${ext}`
    const original = path.join(publicDir, originalName)
    const wav = path.join(publicDir, 'voice.wav')
    await fs.copyFile(source, original)
    const ffmpeg = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
    const converted = await new Promise((resolve, reject) => {
      const child = spawn(ffmpeg, ['-y', '-i', original, '-vn', '-ac', '1', '-ar', '24000', wav], { cwd: engineDir, windowsHide: true, shell: false })
      let stderr = ''
      child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-12000) })
      child.on('error', reject)
      child.on('close', code => code === 0 ? resolve(true) : reject(new Error(`FFmpeg não conseguiu converter a narração: ${stderr.slice(-2000)}`)))
    })
    await fs.rm(path.join(engineDir, 'episodes', episode, 'timing.json'), { force: true })
    await fs.rm(path.join(publicDir, 'mix.wav'), { force: true })
    return { imported: Boolean(converted), original: path.join(relative, 'public', episode, originalName), voice: path.join(relative, 'public', episode, 'voice.wav'), note: 'A gravação original foi preservada e uma cópia WAV mono 24 kHz foi criada para o motor. Timing e mix anteriores foram invalidados para impedir sincronização incorreta.' }
  }

  async function searchModels(query, limit) { return modelLibrary.search(query, limit) }
  async function fetchModel(projectId, id, engineId = 'animated-shorts') {
    const root = await resolveProject(projectId)
    const engineDir = inside(root, path.join('video-production', engineId))
    await fs.access(path.join(engineDir, '.arise-video-project.json')).catch(() => { throw new Error('Prepare primeiro o projeto audiovisual (prepare_video_project).') })
    return modelLibrary.fetchModel(engineDir, id)
  }

  return { createCharacter2d, searchModels, fetchModel, renderCanonSheet, depsStatus, linkSharedDeps, prepare, createEpisode, sceneCatalog, readTemplate, writeEpisodeFile, setup, render, inspect, status, listJobs, listInterruptedJobs, cancel, importVoice, alignVoice, alignVoiceLocal, generateSound, generateVoice, generateStills, listStills, approveStills, pipelineStatus, advancePipeline, overallProgress }
}

module.exports = { createVideoProduction, resolveRemotionCli, windowsNpmInvocation }
