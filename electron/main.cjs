const { app, BrowserWindow, shell, ipcMain, dialog, safeStorage, Menu, protocol, net, session } = require('electron')
const fsSync = require('node:fs')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const { FREE_BRAINS, freeBrainFetch } = require('./free-brain.cjs')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const { startAutoUpdate } = require('./auto-update.cjs')
const { createOrchestrator } = require('./core-orchestrator.cjs')
const { MemoryStore } = require('./memory-store.cjs')
const { analyzeReferenceVideo } = require('./reference-video.cjs')
const { SkillEngine } = require('./skill-engine.cjs')
const { AudiovisualEngineRegistry } = require('./audiovisual-engines.cjs')
const { GivemotionTool } = require('./givemotion-tool.cjs')
const { StickmanVideoTool } = require('./stickman-video-tool.cjs')
const { createVideoProduction } = require('./video-production.cjs')
const { audiovisualTools, assertAudiovisualToolAccess } = require('./audiovisual-tools.cjs')
const { createSeries } = require('./series.cjs')
const { seriesTools, seriesPrompt } = require('./series-tools.cjs')
const { handleAudiovisualTool, UNHANDLED: AUDIOVISUAL_TOOL_UNHANDLED } = require('./audiovisual-tool-handlers.cjs')
const { createVideoLessons } = require('./video-lessons.cjs')
const { createVideoDirector } = require('./video-director.cjs')
const { createCurtasTools, CURTAS_TOOLS, CURTAS_PROMPT } = require('./curtas-tools.cjs')
const { createPlaceDesigner } = require('./place-designer.cjs') // v72a: cenários bonitos
const { createDriveDelivery } = require('./drive-delivery.cjs') // v72b: vídeo + .txt no Google Drive
const { createCostMeter, costContext } = require('./cost-meter.cjs') // v72c: gasto da OpenAI por projeto
const { createVoiceClone, VOICE_CLONE_TOOLS, VOICE_CLONE_CODE_TOOL } = require('./voice-clone.cjs') // v71a: voz clonada local
// v71f: FERRAMENTAS → Caçador de virais (API oficial do YouTube + roteiro novo pela Miku)
const { createViralHunter } = require('./viral-hunter.cjs')
const { createBatchEditor } = require('./batch-editor.cjs') // v71r: Edição em massa
const { createAnim2d } = require('./anim2d.cjs') // v71x: Animar personagem 2D (See-Through + Stretchy Studio)
let anim2dInstance = null
const anim2d = () => anim2dInstance || (anim2dInstance = createAnim2d({ dataDir: () => dataRoot(), token: () => readExtraKey('HF_TOKEN').catch(() => '') }))
let batchEditorInstance = null
const batchEditor = () => batchEditorInstance || (batchEditorInstance = createBatchEditor({ dataDir: () => dataRoot(), openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey() }))
let viralHunterInstance = null
const viralHunter = () => viralHunterInstance || (viralHunterInstance = createViralHunter({ fetchImpl: (...a) => net.fetch(...a), getYouTubeKey: () => readExtraKey('YOUTUBE_API_KEY'), openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey() }))
// v71l: FERRAMENTAS → Publicar nas redes (vídeo vai para a pasta do Google Drive; o Make posta em cada rede)
const { createSocialPublisher } = require('./social-publisher.cjs')
let socialPublisherInstance = null
const socialPublisher = () => socialPublisherInstance || (socialPublisherInstance = createSocialPublisher({
  dataDir: () => dataRoot(), projectsDir: () => projectsRoot(), listProjects: () => readProjects(),
  getWebhook: () => readExtraKey('MAKE_WEBHOOK_URL'),
  saveWebhook: async v => { if (!safeStorage.isEncryptionAvailable()) throw new Error('A criptografia segura do sistema não está disponível neste computador.'); await fs.mkdir(dataRoot(), { recursive: true }); await fs.writeFile(extraKeyFile('MAKE_WEBHOOK_URL'), safeStorage.encryptString(v)) },
  removeWebhook: () => fs.rm(extraKeyFile('MAKE_WEBHOOK_URL'), { force: true }),
  fetchImpl: (...a) => net.fetch(...a), openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey()
}))
let voiceCloneInstance = null
const voiceClone = () => voiceCloneInstance || (voiceCloneInstance = createVoiceClone({ toolsDir: path.join(app.getPath('userData'), 'tools', 'voz-clonada'), voicesDir: path.join(app.getPath('userData'), 'workspace', 'vozes'), scriptFile: path.join(app.getAppPath(), 'electron', 'voz-clonada.py') }))
let curtasToolsInstance = null
let placeDesignerInstance = null
let driveDeliveryInstance = null
let costMeterInstance = null
const costMeter = () => costMeterInstance || (costMeterInstance = createCostMeter({ projectDir: async projectId => path.join(projectsRoot(), safeId(projectId)), dataDir: () => dataRoot() }))
const driveDelivery = () => driveDeliveryInstance || (driveDeliveryInstance = createDriveDelivery({ projectDir: async projectId => path.join(projectsRoot(), safeId(projectId)), findDrive: async () => socialPublisher().findDrive(await socialPublisher().readConfig().catch(() => ({}))) }))
const DRIVE_TOOL = { type: 'function', name: 'save_video_to_drive', description: 'v72b: copia o vídeo PRONTO para o Google Drive em ARISE CODE/<Conteúdo da aba>/<título>/ com <título>.mp4, <título>.txt (título + descrição + hashtags) e <título> - imagens.zip (fundos, adesivos e fotos das cenas; v72q). SÓ chame depois que o usuário responder SIM à pergunta "Posso salvar no Drive?". Título/descrição/hashtags vêm do publicacao.txt do projeto (roteiro do Caçador); se não houver, escreva-os você (título chamativo, descrição de 2–3 linhas, 5–8 hashtags).', parameters: { type: 'object', properties: { episode: { type: 'string', description: 'episódio renderizado (CODE/2D/SÉRIE); vazio = o vídeo mais novo' }, titulo: { type: 'string' }, descricao: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } } }, additionalProperties: false } }
const placeDesigner = () => placeDesignerInstance || (placeDesignerInstance = createPlaceDesigner({ dataDir: () => dataRoot(), openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey(), fetchModel: (projectId, id) => videoProduction.fetchModel(projectId, id) }))
// v70l: openAIFetch mora dentro de registerAIHandlers(); este "empréstimo" deixa as ferramentas de fora (CURTAS, diretor) usarem a mesma conexão
const sharedOpenAIFetch = (...a) => { if (!sharedOpenAIFetch.fn) return Promise.reject(new Error('A conexão com a OpenAI ainda não foi iniciada.')); return sharedOpenAIFetch.fn(...a) }
const curtasTools = () => curtasToolsInstance || (curtasToolsInstance = createCurtasTools({ canonRoot: path.join(app.isPackaged ? dataRoot() : app.getAppPath(), 'curtas', 'canonicos'), projectRootFor: async projectId => path.join(projectsRoot(), safeId(projectId)), openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey(), voiceClone: voiceClone(), onRendered: async (projectId, files) => { const p = (await readProjects().catch(() => [])).find(x => x.id === projectId); return localLibrary.exportCurta(p?.name || projectId, files) } })) // v70s: curta pronto vai para a Biblioteca
let videoDirectorInstance = null
const videoDirector = () => videoDirectorInstance || (videoDirectorInstance = createVideoDirector({ openAIFetch: (...a) => sharedOpenAIFetch(...a), readOpenAIKey: () => readOpenAIKey(), engineDirFor: async projectId => path.join(projectsRoot(), safeId(projectId), 'video-production', 'animated-shorts'), lessons: (() => { try { return videoLessons().format(20) } catch { return '' } })() }))
// v6.6: memória de erros dos vídeos (todos os projetos) + Skills de apoio que a Animated Shorts consulta
let videoLessonsInstance = null
const videoLessons = () => videoLessonsInstance || (videoLessonsInstance = createVideoLessons({ file: path.join(app.getPath('userData'), 'workspace', 'licoes-video.json'), seedFile: path.join(app.getAppPath(), 'skills', 'animated-shorts', 'references', 'licoes-base.json') }))
const SUPPORT_SKILLS = { arise: 'direção: planos, câmera, atuação/expressões, continuidade e controle de qualidade (references/expressions-and-acting.md, camera-direction.md, scene-direction.md, quality-control.md)', 'personagens-3d': 'personagens 3D cartum: silhueta, figurino e expressão por papel', 'reference-video-intelligence': 'análise de vídeo de referência (cortes, ritmo, quadros)', 'video-production': 'pipeline completo, Bíblia e QA' }
const VIDEO_REQUEST_RX = /\b(roteiro|v[ií]deo|short|shorts|anima[cç][aã]o|epis[oó]dio|cena|cenas|narra[cç][aã]o|storyboard|personagem|render)\b/i
const { setProjectSkill } = require('./project-skill-selection.cjs')
const { createExecutionJournal } = require('./execution-journal.cjs')
const { createWorkflowEngine } = require('./workflow-engine.cjs')
const { createSpecialistRunner } = require('./agent-specialists.cjs')
const localLibrary = require('./local-library.cjs')
const { rankRelevant, buildRecoveryGuidance } = require('./agent-intelligence.cjs')
const { createMediaAttachmentService, MIME } = require('./media-attachments.cjs')
const { createMediaEditor } = require('./media-editor.cjs')
const { WorkspaceRegistry } = require('./workspace-registry.cjs')
const { createProcessManager } = require('./process-manager.cjs')
const { createWorkflowProcessBridge } = require('./workflow-process-bridge.cjs')
const { createSelfDevelopmentManager } = require('./self-development.cjs')
const { buildMikuCoreInstructions } = require('./miku-core.cjs')
const { shouldContinueAutonomousRepair, buildAutonomousRepairContinuation, MAX_AUTONOMOUS_REPAIR_CONTINUATIONS } = require('./autonomous-repair.cjs')
const { npmCliInvocation, hiddenSpawnOptions } = require('./hidden-process.cjs')
const { renderAriseThreePreview } = require('./arise-three-preview.cjs')

protocol.registerSchemesAsPrivileged([{ scheme: 'arise-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }, { scheme: 'arise-three-preview', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

const isDev = !app.isPackaged
// v73g: o app instalado leva o Node e o FFmpeg junto (o usuário não precisa instalar nada)
if (app.isPackaged) process.env.PATH = [path.join(process.resourcesPath, 'runtime', 'node'), path.join(process.resourcesPath, 'runtime', 'ffmpeg'), process.env.PATH || ''].join(path.delimiter)
const skillEngine = new SkillEngine({ rootDirectory: path.join(app.getAppPath(), 'skills') })
let userSkillEngine = null
async function engineForSkill(skillId) {
  // The built-in img2threejs integration is reserved for the dedicated THREE mode;
  // a user-created Skill with the same ID must not silently replace its renderer contract.
  if (String(skillId || '') === 'img2threejs') return skillEngine
  if (userSkillEngine) { const custom = await userSkillEngine.load(String(skillId || '')).catch(() => null); if (custom) return userSkillEngine }
  return skillEngine
}
async function loadSkill(skillId) { return (await engineForSkill(skillId)).load(String(skillId || '')) }
async function discoverAllSkills() { const [builtIn, custom] = await Promise.all([skillEngine.discover(), userSkillEngine.discover()]); return [...builtIn, ...custom] }
const audiovisualEngines = new AudiovisualEngineRegistry({ skillsDirectory: path.join(app.getAppPath(), 'skills'), projectRoot })
const givemotionTool = new GivemotionTool({ toolsRoot: path.join(app.getPath('userData'), 'tools'), projectRoot: async projectId => path.join(projectsRoot(), safeId(projectId)), runProcess: runBoundedProcess })
const stickmanVideoTool = new StickmanVideoTool({ toolsRoot: path.join(app.getPath('userData'), 'tools'), projectRoot: async projectId => path.join(projectsRoot(), safeId(projectId)), runProcess: runBoundedProcess })
const defaultProjects = [
  { id: 'p1', name: 'Série de animação', description: 'Produção de episódios e personagens', pinned: true, updated: 'Hoje' },
  { id: 'p2', name: 'Meu canal', description: 'Identidade, roteiros e publicações', pinned: true, updated: 'Ontem' },
  { id: 'p3', name: 'Projeto experimental', description: 'Testes de linguagem visual', pinned: false, updated: '12 nov' }
]

// Skills que liberam as ferramentas de produção de vídeo no modo CODE
const AUDIOVISUAL_SKILLS = ['video-production', 'animated-shorts', 'personagens-3d', 'arise']
const dataRoot = () => path.join(app.getPath('userData'), 'workspace')
userSkillEngine = new SkillEngine({ rootDirectory: path.join(app.getPath('userData'), 'skills') })
const projectsRoot = () => path.join(dataRoot(), 'projects')
const projectsFile = () => path.join(dataRoot(), 'projects.json')
const executionJournal = createExecutionJournal({ dataDirectory: path.join(dataRoot(), 'agent-executions') })
const workflowEngine = createWorkflowEngine({ dataDirectory: path.join(dataRoot(), 'workflows') })
const workspaceRegistry = new WorkspaceRegistry({ storageDirectory: dataRoot() })
const processManager = createProcessManager({ dataDirectory: path.join(dataRoot(), 'processes'), resolveProjectRoot: async projectId => safeProjectPath(projectId, '').base, onActivity: activity => { for (const win of BrowserWindow.getAllWindows()) { try { win.webContents.send('ai:activity', { mode: 'code', stage: activity.type === 'completed' ? 'completed' : activity.type === 'failed' ? 'verifying' : 'executing', detail: `Processo ${activity.script}: ${activity.type}`, timestamp: Date.now() }) } catch {} } } })
const workflowProcessBridge = createWorkflowProcessBridge({ workflowEngine, processManager })
const selfDevelopment = createSelfDevelopmentManager({ dataDirectory: path.join(dataRoot(), 'self-development'), workspaceRegistry })
const runSpecialist = createSpecialistRunner()
const seriesStore = createSeries({
  projectRoot: async projectId => path.join(projectsRoot(), safeId(projectId)),
  skillsDirectory: path.join(app.getAppPath(), 'skills'),
  onActivity: activity => { for (const win of BrowserWindow.getAllWindows()) { try { win.webContents.send('ai:activity', { mode: 'code', stage: activity.stage, detail: activity.detail, timestamp: Date.now() }) } catch {} } }
})
const videoProduction = createVideoProduction({
  skillsDirectory: path.join(app.getAppPath(), 'skills'),
  getPolyPizzaKey: () => readExtraKey('POLYPIZZA_API_KEY'),
  getSketchfabKey: () => readExtraKey('SKETCHFAB_API_TOKEN'),
  projectRoot: async projectId => path.join(projectsRoot(), safeId(projectId)),
  dataDirectory: path.join(dataRoot(), 'video-production-jobs'),
  onActivity: activity => {
    const payload = {
      stage: activity.stage === 'completed' ? 'completed' : activity.stage === 'failed' ? 'verifying' : 'executing',
      detail: activity.detail,
      timestamp: Date.now(),
      jobId: activity.jobId || null,
      kind: activity.kind || null,
      status: activity.status || null,
      progress: typeof activity.progress === 'number' && Number.isFinite(activity.progress) ? activity.progress : null,
      progressDetail: activity.progressDetail || null,
      message: activity.message || activity.detail
    }
    for (const win of BrowserWindow.getAllWindows()) {
      for (const mode of ['code', 'chat']) {
        try { win.webContents.send('ai:activity', { ...payload, mode }) } catch {}
      }
    }
  }
})

function safeId(value) {
  const id = String(value || '')
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Identificador de projeto inválido.')
  return id
}

// v71k: aba 2D — mesmas etapas do CODE (Animated Shorts), com os bonecos 2D do catálogo no lugar dos bonecos 3D
const MODO_2D_PROMPT = 'MODO 2D (aba 2D): o vídeo usa BONECOS 2D desenhados por código (catálogo de personagens) dentro dos cenários 3D do kit. NUNCA use imagem gerada por IA. ATUAÇÃO (v74, pedido do usuário): NINGUÉM PARADO e nada morto. Em pelo menos metade das tomadas ponha "then" com a mudança de cara/gesto no instante da palavra forte ({ "at": segundo, ... }). Com 2 ou mais personagens na tomada, quem não é o foco reage com o próprio "then" 0,2 a 0,4 s depois (um deles pode não reagir, de propósito, para a graça). O MUNDO REAGE: em pelo menos 1 a cada 4 tomadas algo acontece no quadro (adesivo com "move": "cai", "voa", "pula" ou "treme" no instante "at", ou fx chuva/vento/brotos/respingo/brilho quando a frase pede). GANCHO: a 1ª tomada é close ou médio com emoção forte e ação já acontecendo (cara assustada/rindo/brava e gesto, ou objeto caindo). VIRADA: um único exagero grande no vídeo (cara forte + objeto voando ou fx "flash"). Nunca a mesma emoção em 3 tomadas seguidas. ELENCO (v73r, pedido do usuário: "se são 3 amigos, cada um deve ser diferente; se o personagem não existe, crie"): cada pessoa/bicho citado na história é um personagem SEPARADO do elenco (3 amigos = 3 personagens no cast, nunca 1 só no lugar dos 3) e todos têm aparência DIFERENTE (outro id do catálogo ou outra roupa, cabelo, chapéu e cor); se o catálogo não tem opção diferente das já escolhidas, CRIE com character_2d_create; nunca 2 personagens com o mesmo visual (o plano-check trava). Se o roteiro traz a ficha PERSONAGENS e LUGARES, ela manda: monte o elenco com exatamente esses personagens (mesma quantidade e aparência) e um fundo novo para cada lugar. REGRA DE OURO (v73o, pedido do usuário: vídeo da moeda saiu com a mesma moeda em todas as tomadas e sem o rádio): UMA FRASE = UMA IDEIA VISUAL, simples e clara. Para cada frase escreva primeiro, numa linha, o que aparece (quem, onde, o objeto que a frase CITA, o que faz). O objeto citado (rádio, dinheiro, caixa, bolso...) TEM que aparecer, como item de "segura" ou adesivo criado com item_2d_create; NUNCA o mesmo objeto na mão em todas as tomadas; frase sem objeto = só rosto e gesto. Poucos elementos: no máximo 2 personagens e cenário simples. Siga o mesmo processo do CODE (voz primeiro, plano.json, shots.json, scenes.json, stills, voz, som, render), com estas diferenças: (1) no scenes.json use "characterStyle": "bola"; (2) cada personagem do cast é { "bola": "<id do catálogo>", "troca"?: { peças }, "voice"?, "speed"? } — os campos dos bonecos 3D (hat, coat, collar, pattern...) NÃO valem aqui; (3) chame get_scene_catalog e escolha em bola2d.personagens quem combina com cada papel da história (papel e tags); PERSONAGEM QUE NÃO EXISTE (v72z, pedido do usuário): se nenhum de bola2d.personagens nem de bola2d.meus (criados antes) combina com o papel — mesmo trocando peças com "troca" —, CRIE um novo com character_2d_create { nome, papel, tags, spec } montando as peças pelo que o roteiro diz (idade → height, profissão → chapéu/avental/casaco/gravata, cabelo, barba, óculos, cores da época e do lugar) e use no cast o que a ferramenta devolve: { "bola": "novo", "nome", "spec" }. Não force um personagem errado do catálogo (ex.: chef no papel de médico). BICHOS E OBJETOS QUE FALAM/REAGEM (v73a): se a história tem um animal personagem (gato, cachorro, rato, porco, vaca, galinha, pássaro, peixe) ou um objeto que ganha vida (xícara, lâmpada, celular, livro... ou um adesivo), crie com character_2d_create { nome, papel, spec: { "tipo": "bicho", "bicho": "gato", "shirt"?: cor } } ou { "tipo": "objeto", "objeto": "xicara" | "adesivo:<id>" } e use no cast como os outros (mesmas expressões, braços viram patas/asas/bracinhos). Animal que não está na lista = adesivo com "pronto": true (abaixo). ADESIVO QUE JÁ É O BICHO (v73e): animal fora da lista (polvo, sapo, tubarão...) = item_2d_create de um adesivo do bicho INTEIRO com cara e expressão, e o personagem { "tipo": "objeto", "objeto": "adesivo:<id>", "pronto": true } (o motor desenha só o adesivo, com pulinho e balanço; NÃO cola olhos, boca, bracinhos nem perninhas por cima). Sem "pronto" o adesivo precisa ser um objeto SEM cara (o motor põe a cara). Nunca use os animais 3D (animals) na aba 2D. (4) para combinar com a época, o lugar ou a cena, troque peças com "troca" (ex.: { "hat": "none", "shirt": "#2b63c9", "hairStyle": "curly" }), usando só as peças de bola2d.pecas; (5) na PRIMEIRA resposta, numa mensagem só, mostre o elenco proposto (papel → personagem do catálogo + trocas) junto com a pergunta da voz, e siga depois da resposta do usuário. VOZ (aba 2D = SÓ NARRADOR, pedido do usuário): o vídeo é sempre um narrador contando a história. Use "voiceMode": "narration" no scenes.json, sem "speaker" no shots.json, e reescreva as falas dos personagens como narração em 3ª pessoa (ex.: "Lia se assustou: será que a fruta irradia o mercado?") — nunca diálogo. Os personagens atuam com rosto e braços, mas NÃO falam (a boca fica fechada). ANTES dessa resposta chame voice_clone_list e proponha UMA voz clonada para o narrador; depois gere com generate_cloned_video_voice { episode, voz: "<voz>" }. Kokoro fala só inglês: não ofereça para roteiro em português. LISTA DO ROTEIRO PRIMEIRO (v72h, pedido do usuário: "se ela começa a montar e não tem o que precisa, lógico que vai dar problema"): logo depois de receber o roteiro, ANTES de montar qualquer coisa: (a) leia o roteiro e, para CADA frase, liste o que ela precisa mostrar — lugar, quem aparece, o que segura, efeito (chuva, lama...), coisa do cenário (ralo, poço...); (b) confira o que já existe: personagens do catálogo, itens fixos de "segura", efeitos de fx, cenários (place_library_list) e adesivos (item_2d_list); (c) consiga o que falta ANTES de montar: coisa fixa do lugar = descreva no place_background; objeto na mão ou que aparece numa cena só = item_2d_create (desenho novo, ~US$ 0,02, fica na biblioteca); se nada resolver, pergunte ao usuário; (d) mostre ao usuário, na MESMA mensagem das perguntas iniciais, a lista resumida ("tenho: ...; vou criar: ...") e siga com o OK dele; (e) grave em plano.json "lista": [{ "tomada": 1, "precisa": [{ "o": "chuva", "usa": "fx:chuva" }, { "o": "guarda-chuva", "usa": "segura:guarda_chuva" }, { "o": "ralo", "usa": "adesivo:ralo" }, { "o": "horta", "usa": "fundo" }] }] — uma entrada por tomada; usa = segura:<item ou adesivo:id> | fx:<efeito> | adesivo:<id> | fundo | ator:<nome> | rosto:<expressão>. A conferência do plano TRAVA stills e render se faltar tomada na lista, se algo estiver "faltando" ou se o scenes.json não fizer o que a lista promete. CONFERÊNCIA DAS FOTOS (v72i): depois de gerar as fotos de TODAS as tomadas, chame scenes_check { episode } — a IA olha a foto real de cada frase e diz se dá para ver o que ela pede. Conserte no scenes.json SÓ as reprovadas, gere de novo SÓ essas fotos e chame scenes_check { episode, tomadas: [...] }; no máximo 2 rodadas de conserto. Depois NÃO pare: siga direto (MODO DIRETO abaixo). DIREÇÃO DE CÂMERA (v72y, pedido do usuário: "câmera engessada e dura"): a câmera da aba 2D anda em TODOS os quadros (o motor já faz: "static" vira aproximação lenta e o fundo desenhado tem profundidade 3D). Você escolhe o movimento de cada tomada pelo sentido da frase: (1) ALGO IMPORTANTE ACONTECE (descoberta, susto, revelação, virada) = close com "push_in" e speed 1–1.4 no rosto de quem reage; (2) OBJETO citado = plano de detalhe (shot "close", focus no ator que segura o objeto, "segura" com o item) — pelo menos 1 em cada 5 tomadas; (3) ALTERNE OS ÂNGULOS: nunca 2 tomadas seguidas com o mesmo shot+angle+move (front, low, high, left, right; truck_left/truck_right, orbit_left/orbit_right, push_in, pull_out, crane_up/crane_down); (4) AÇÃO FÍSICA em toda frase com verbo de ação (braços up/point/wave/shrug/hips, then com troca no meio, "walk" quando anda, objeto na mão); (5) O CENÁRIO PARTICIPA: o lugar reage à história (fx chuva/vento/agua/lama/brilho/brotos, time noite/dia, adesivo no chão, shake no impacto) — não é só papel de parede; (6) VIRADA = MUDANÇA VISUAL: na frase da virada troque algo que se vê (lugar, hora "time", efeito, close com push_in rápido ou "pull_out" revelando) e no final use "pull_out" ou "crane_up" para fechar. TRILHA (v72u, pedido do usuário): todo vídeo da aba 2D tem piano de fundo bem baixinho (o app põe sozinho). Escolha o piano pelo TEMA do vídeo em get_scene_catalog → catalog.pianos (calmo, misterio, noite, triste, alegre, fofo, tenso, esperanca, epico, nostalgia — cada um com "temas") e grave episodes/<ep>/sound.json { "piano": "<id>" } ANTES de generate_video_sound. Não escreva efeitos, ambiente nem "musica": false. MODO DIRETO (v72l, pedido do usuário: "muita foto, demorado, sem pausas — não quero ficar online o tempo todo"; vale mais que qualquer regra geral de piloto/aprovação no meio): as perguntas são SÓ na primeira resposta (elenco, voz, lista do roteiro). Com o OK do usuário, produza TUDO até o vídeo pronto na mesma resposta, sem pedir aprovação no meio e sem parar para mostrar passo a passo: plano → voz → scenes.json → fotos → conferência → consertos → aprovação → render. FOTOS: gere TODAS as tomadas numa chamada só (generate_video_stills SEM shotId = todas; ou shotIds: [lista] = só as que faltam ou as reprovadas; ~10 s por foto) e espere com get_video_job { waitSeconds: 240 } até terminar; NUNCA uma foto por vez e NUNCA duas gerações ao mesmo tempo (dá conflito); refaça só as reprovadas, uma tomada por chamada em sequência ou todas de novo se forem muitas. Sem piloto separado. Terminada a conferência (no máx. 2 rodadas de conserto), o OK inicial do usuário VALE como aprovação: chame approve_video_stills e siga para voz/som/render. No fim, numa mensagem só: o vídeo, a folha de fotos e 1 linha do que ainda pode estar fraco. Só pare antes se algo realmente impedir (erro que você não consegue resolver ou gasto fora do previsto). Na aba 2D, toda regra geral que diz "peça aprovação", "mostre e espere" ou "still piloto" vale assim: confira você mesma (scenes_check), conserte e aprove com approve_video_stills, sem esperar o usuário; o que ele não viu ainda vai junto com o vídeo no fim. VARIEDADE (v73e, pedido do usuário: "sempre o mesmo fundo, personagem estático"): use pelo menos 3 cenários diferentes (place_background) em vídeos de 8 tomadas ou mais (2 se for menor), trocando conforme a história e nunca mais de 6 tomadas seguidas no mesmo; alterne close, medium e full (nunca 2 iguais seguidas), alterne os braços (up, wave, point, shrug, hips) e a expressão, ponha objeto na mão quando a frase pedir, e em algumas tomadas use action walk_left/walk_right (entra andando). GESTOS (v73f): os bonecos têm cotovelo e mexem a mão e a cabeça no ritmo da voz sozinhos. Além de down/point/up/hips/wave/shrug, armL/armR (também no "then") aceitam: "think" (mão no queixo, um braço só), "head" (mãos na cabeça, desespero, os dois), "facepalm" (mão na testa, um braço), "cross" (braços cruzados), "clap" (bate palma, os dois) e "cheer" (comemora, os dois). Escolha o gesto pelo sentido da frase e use "then" para trocar de gesto no meio da tomada (o braço se move de um até o outro). LUGAR (v72f, pedido do usuário: boneco chapado num mundo 3D realista ficou feio): cada lugar é UM FUNDO DESENHADO no mesmo traço dos bonecos — FUNDO NOVO PARA CADA LUGAR da história (v73p, pedido do usuário: "sempre o mesmo plano de fundo, as histórias são aleatórias"): place_background { episode, place, descricao } para cada lugar — a imagem sai HORIZONTAL (3:2) e a câmera passeia por ela, então descreva com pelo menos 8 detalhes o que há na ESQUERDA, no CENTRO e na DIREITA, as cores e a hora do dia; só use place_library_use se o lugar for exatamente igual a um da biblioteca. Isso grava places.<lugar> com "fundo" (o plano-check trava lugar sem fundo). BONECO GRANDE (v73p): o personagem nunca fica pequeno — prefira medium e close; "full" no máximo 1 a cada 5 tomadas; a câmera se move à vontade, mas sempre com o personagem em foco. NÃO monte o lugar com objetos 3D nem peças de caixinha na aba 2D (o validador recusa props "model" em lugar com fundo). OBJETOS DA HISTÓRIA = NA MÃO do personagem: "segura": "<item>" no ator (itens: regador, regando, cesta, cesta_cheia, camera, celular, pa, muda, alface, cenoura, flor, livro, xicara, moeda, carta, guarda_chuva, mangueira, saco_dinheiro, chave, faca, martelo, placa, lampada, ventilador) e "mao": "esquerda"|"direita"; troca no meio com then [{ "at": 1.2, "segura": "ventilador" }]. EFEITOS DESENHADOS em fx: chuva, agua (sobe; strength 1–2.5 = alagou), respingo, brilho, lama (barro até os joelhos), vento (riscos e folhas), brotos (plantas nascendo). CADA PALAVRA-CHAVE DA FRASE tem que aparecer (v72g, pedido do usuário: "não tem chuva, muito menos lama, nada faz sentido"): chuva → chuva; lama/barro → lama; vento → vento; nasceram/brotos → brotos; alagou → agua; objeto citado → segura. Na aba 2D NÃO use "continue" entre frases com ações diferentes (o motor corta mesmo assim); continue só repete a mesma ação. PERSONAGEM SEMPRE NA TELA: toda tomada tem pelo menos 1 ator e cada frase mostra a AÇÃO dela (regou = segura "regando" + respingo; alagou = fx agua; colheu = cesta_cheia); nunca focus "props" na aba 2D. Ao conferir os stills, olhe a folha toda: personagem cortado, sumido ou objeto que não aparece = conserte e gere de novo só essas tomadas; (6) expressões como no CODE: eyes/mouth/emotion (angry ou fume = raiva, wide ou o = susto, happy ou grin = risada, sad ou tears = triste, smug ou half = deboche) e braços down, point, up, hips, wave, shrug; (7) mostre o cast.png (folha do elenco 2D) junto com os stills.'

function cleanProject(input) {
  if (!input || typeof input !== 'object') throw new Error('Dados do projeto inválidos.')
  const id = safeId(input.id)
  const name = String(input.name || '').trim().slice(0, 100)
  const description = String(input.description || '').trim().slice(0, 500)
  if (!name) throw new Error('O nome do projeto é obrigatório.')
  return { id, name, description: description || 'Novo espaço de produção', mode: ['chat', 'code', 'serie', 'curtas', '2d'].includes(input.mode) ? input.mode : 'unassigned', pinned: Boolean(input.pinned), updated: String(input.updated || 'Agora'), instructions: String(input.instructions || '').slice(0, 12000), selectedSkillId: /^[a-zA-Z0-9_-]{1,80}$/.test(String(input.selectedSkillId || '')) ? String(input.selectedSkillId) : '', system: input.system === true }
}

function isValidLegacyProjectRecord(item) {
  if (!item || typeof item !== 'object') return false
  const id = String(item.id || '').trim()
  const name = String(item.name || '').trim()
  return /^[a-zA-Z0-9_-]{1,80}$/.test(id) && name.length > 0
}

async function ensureProjectFolder(project) {
  const folder = path.join(projectsRoot(), safeId(project.id))
  await fs.mkdir(folder, { recursive: true })
  const biblePath = path.join(folder, 'BIBLIA.md')
  const rulesPath = path.join(folder, 'REGRAS.md')
  try { await fs.access(biblePath) } catch {
    await fs.writeFile(biblePath, `# ${project.name}\n\n## Objetivo\n${project.description}\n\n## Identidade\nA definir.\n`, 'utf8')
  }
  try { await fs.access(rulesPath) } catch {
    await fs.writeFile(rulesPath, `# Regras do projeto: ${project.name}\n\nRegistre aqui as regras, referências e decisões importantes.\n`, 'utf8')
  }
  return folder
}

async function readProjects() {
  try {
    const raw = await fs.readFile(projectsFile(), 'utf8')
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error('Formato de projetos inválido.')
    return parsed.map(cleanProject)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return null
  }
}

async function writeProjects(projects) {
  await fs.mkdir(dataRoot(), { recursive: true })
  const tempFile = `${projectsFile()}.tmp`
  await fs.writeFile(tempFile, JSON.stringify(projects, null, 2), 'utf8')
  await fs.rename(tempFile, projectsFile())
}

async function withProjectPaths(projects) {
  return Promise.all(projects.map(async project => ({ ...project, path: await ensureProjectFolder(project) })))
}

function registerProjectHandlers() {
  ipcMain.handle('workspaces:list', async () => workspaceRegistry.list())
  ipcMain.handle('workspaces:register', async () => {
    const parent = BrowserWindow.getFocusedWindow()
    const options = { title: 'Registrar workspace para a Miku', properties: ['openDirectory'] }
    const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (picked.canceled || !picked.filePaths.length) return { canceled: true }
    return workspaceRegistry.register(picked.filePaths[0])
  })
  ipcMain.handle('workspaces:unregister', async (_event, id) => workspaceRegistry.unregister(String(id || '')))
  ipcMain.handle('workspaces:set-access', async (_event, input) => {
    const id = String(input?.id || '')
    const access = String(input?.access || '')
    if (access === 'write') {
      const parent = BrowserWindow.getFocusedWindow()
      const options = { type: 'warning', title: 'Autorizar edição do workspace', message: 'A Miku poderá criar e atualizar arquivos permitidos nesta pasta.', detail: 'As gravações continuam limitadas a arquivos textuais permitidos, com backup, hash e verificação. Segredos, dependências, arquivos ocultos e configurações protegidas continuam bloqueados.', buttons: ['Autorizar escrita', 'Manter somente leitura'], defaultId: 1, cancelId: 1, noLink: true }
      const choice = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options)
      if (choice.response !== 0) return { updated: false, canceled: true, workspace: (await workspaceRegistry.list()).find(item => item.id === id) || null }
    }
    return workspaceRegistry.setAccess(id, access)
  })
  ipcMain.handle('workspaces:files:list', async (_event, input) => workspaceRegistry.listFiles(String(input?.id || ''), String(input?.path || '')))
  ipcMain.handle('workspaces:files:read', async (_event, input) => workspaceRegistry.readFile(String(input?.id || ''), String(input?.path || '')))
  ipcMain.handle('workspaces:files:write', async (_event, input) => workspaceRegistry.writeFile(String(input?.id || ''), String(input?.path || ''), String(input?.content || ''), String(input?.expectedHash || '')))
  ipcMain.handle('projects:load', async (_event, legacyProjects) => {
    await fs.mkdir(projectsRoot(), { recursive: true })
    let projects = await readProjects()
    let recoveredCount = 0
    if (projects === null) {
      const source = Array.isArray(legacyProjects) && legacyProjects.length
        ? legacyProjects.filter(isValidLegacyProjectRecord)
        : defaultProjects
      projects = source.map(cleanProject)
      if (Array.isArray(legacyProjects) && legacyProjects.length) recoveredCount += projects.length
      else await writeProjects(projects)
    } else if (projects.length === 0 && Array.isArray(legacyProjects) && legacyProjects.length) {
      // Recupera o índice legado do renderer quando o arquivo persistente existe,
      // mas ficou vazio após uma gravação incompleta. Ignora apenas os três cards
      // demonstrativos embutidos no aplicativo; não inventa nem reclassifica projetos.
      const demoNames = new Map([['p1', 'Série de animação'], ['p2', 'Meu canal'], ['p3', 'Projeto experimental']])
      const recoverable = legacyProjects.filter(item => {
        if (!item || typeof item !== 'object') return false
        if (!isValidLegacyProjectRecord(item)) return false
        return demoNames.get(String(item.id || '')) !== String(item.name || '')
      })
      if (recoverable.length) {
        projects = recoverable.map(cleanProject)
        recoveredCount += recoverable.length
      }
    } else if (Array.isArray(legacyProjects) && legacyProjects.length) {
      // Mescla registros legados ausentes sem substituir o índice persistente.
      // Isso recupera projetos que ainda existem no armazenamento antigo do renderer,
      // preservando os projetos atuais, seus modos e a ordem já persistida.
      const demoNames = new Map([['p1', 'Série de animação'], ['p2', 'Meu canal'], ['p3', 'Projeto experimental']])
      const knownIds = new Set(projects.map(project => project.id))
      const missingLegacyProjects = legacyProjects.filter(item => {
        if (!item || typeof item !== 'object') return false
        if (!isValidLegacyProjectRecord(item)) return false
        const id = String(item.id || '').trim()
        const isDemo = demoNames.get(id) === String(item.name || '')
        return !knownIds.has(id) && !isDemo
      })
      if (missingLegacyProjects.length) {
        projects = [...projects, ...missingLegacyProjects.map(cleanProject)]
        recoveredCount += missingLegacyProjects.length
      }
    }
    // Última fonte de recuperação: diretórios reais que sobreviveram no disco,
    // mesmo quando seus registros desapareceram de projects.json e do LocalStorage.
    const projectDirectories = await fs.readdir(projectsRoot(), { withFileTypes: true })
    const indexedIds = new Set(projects.map(project => project.id))
    const demoNames = new Map([['p1', 'Série de animação'], ['p2', 'Meu canal'], ['p3', 'Projeto experimental']])
    const recoveredFromFolders = []
    for (const entry of projectDirectories) {
      if (!entry.isDirectory() || !/^[a-zA-Z0-9_-]{1,80}$/.test(entry.name)) continue
      if (indexedIds.has(entry.name) || entry.name === 'arise-chat-inbox' || entry.name === 'arise-code-workspace') continue
      const folder = path.join(projectsRoot(), entry.name)
      let files
      try { files = await fs.readdir(folder, { withFileTypes: true }) } catch { continue }
      if (!files.length || files.some(file => file.isSymbolicLink())) continue
      let bible = ''
      let rules = ''
      let sessions = []
      const sessionsPath = path.join(folder, 'sessions.json')
      try { bible = await fs.readFile(path.join(folder, 'BIBLIA.md'), 'utf8') } catch {}
      try { rules = await fs.readFile(path.join(folder, 'REGRAS.md'), 'utf8') } catch {}
      try {
        const parsedSessions = JSON.parse(await fs.readFile(sessionsPath, 'utf8'))
        if (Array.isArray(parsedSessions)) sessions = parsedSessions
      } catch {}
      // Não inventa projetos a partir de pastas arbitrárias: exige artefato reconhecível.
      const hasProjectEvidence = Boolean(bible.trim() || rules.trim() || sessions.length || files.some(file => file.isDirectory() && ['attachments', 'productions', 'assets'].includes(file.name.toLowerCase())))
      if (!hasProjectEvidence) continue
      const heading = bible.match(/^#\s+(.+)$/m)?.[1]?.trim()
      const ruleHeading = rules.match(/^#\s+Regras do projeto:\s*(.+)$/m)?.[1]?.trim()
      const name = heading || ruleHeading || `Projeto recuperado (${entry.name})`
      if (demoNames.get(entry.name) === name) continue
      const objective = bible.match(/^##\s+Objetivo\s*\r?\n([\s\S]*?)(?=^##\s+|\s*$)/m)?.[1]?.trim()
      const description = objective || (sessions.length ? `Projeto recuperado com ${sessions.length} conversa(s) preservada(s).` : 'Projeto recuperado dos arquivos locais existentes.')
      try {
        const recovered = cleanProject({ id: entry.name, name, description, mode: 'unassigned', pinned: false, updated: 'Recuperado' })
        recoveredFromFolders.push(recovered)
        indexedIds.add(entry.name)
      } catch {}
    }
    if (recoveredFromFolders.length) {
      projects = [...projects, ...recoveredFromFolders]
      recoveredCount += recoveredFromFolders.length
    }
    if (recoveredCount > 0) await writeProjects(projects)

    // Workspaces internos e estáveis para CHAT/CODE sem projeto selecionado.
    // Não substituem, reclassificam ou removem nenhum projeto legado.
    const internalWorkspaces = [
      { id: 'arise-chat-inbox', name: 'Conversas pessoais', description: 'Espaço interno para conversas do CHAT que não pertencem a um projeto específico.', mode: 'chat' },
      { id: 'arise-code-workspace', name: 'Área de trabalho CODE', description: 'Espaço interno para tarefas CODE que ainda não pertencem a um projeto específico.', mode: 'code' }
    ]
    let workspacesChanged = false
    for (const workspace of internalWorkspaces) {
      if (!projects.some(project => project.id === workspace.id)) {
        projects.unshift(cleanProject({ ...workspace, pinned: false, updated: 'Agora', system: true }))
        workspacesChanged = true
      }
    }
    if (workspacesChanged) await writeProjects(projects)
    return withProjectPaths(projects)
  })

  ipcMain.handle('projects:create', async (_event, input) => {
    const project = cleanProject({ ...input, id: input?.id || `p${Date.now()}`, updated: 'Agora' })
    const projects = (await readProjects()) || []
    if (projects.some(item => item.id === project.id)) throw new Error('Já existe um projeto com esse identificador.')
    projects.unshift(project)
    await ensureProjectFolder(project)
    await writeProjects(projects)
    return { ...project, path: path.join(projectsRoot(), project.id) }
  })

  ipcMain.handle('projects:update', async (_event, input) => {
    const project = cleanProject({ ...input, updated: 'Agora' })
    const projects = (await readProjects()) || []
    const index = projects.findIndex(item => item.id === project.id)
    if (index < 0) throw new Error('Projeto não encontrado.')
    projects[index] = project
    await ensureProjectFolder(project)
    await writeProjects(projects)
    return { ...project, path: path.join(projectsRoot(), project.id) }
  })

  ipcMain.handle('projects:delete', async (_event, idValue) => {
    const id = safeId(idValue)
    const projects = (await readProjects()) || []
    const next = projects.filter(item => item.id !== id)
    if (next.length === projects.length) return { deleted: false }
    await writeProjects(next)
    await fs.rm(path.join(projectsRoot(), id), { recursive: true, force: true })
    return { deleted: true }
  })
}


function projectRoot(idValue) {
  return path.resolve(projectsRoot(), safeId(idValue))
}

function safeProjectPath(idValue, relativePath = '') {
  const base = projectRoot(idValue)
  const rel = String(relativePath || '').replace(/\\/g, '/')
  if (rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(part => part === '..')) {
    throw new Error('Caminho inválido.')
  }
  const target = path.resolve(base, rel || '.')
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Acesso fora da pasta do projeto bloqueado.')
  return { base, target }
}

function isProtectedProjectConfig(relativePath) {
  const normalized = String(relativePath || '').replace(/\\/g, '/').toLowerCase()
  const name = path.posix.basename(normalized)
  return new Set([
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml',
    'bun.lock', 'bun.lockb', 'tsconfig.json', 'tsconfig.node.json', 'vite.config.ts',
    'vite.config.js', 'vite.config.mjs', 'vite.config.cjs', 'electron-builder.yml',
    'electron-builder.yaml', '.gitignore', '.npmrc', '.nvmrc'
  ]).has(name) || /^tsconfig\..+\.json$/.test(name) || /^vite\.config\./.test(name) || /^electron-builder\./.test(name) || name.startsWith('.env') || normalized.startsWith('.github/workflows/') || normalized.startsWith('.husky/')
}

function runBoundedProcess({ executable, args, cwd, timeoutMs = 120000, maxOutput = 60000, env = process.env, windowsNpm = false }) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (error, result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve(result)
    }
    const invocation = windowsNpm && process.platform === 'win32' ? npmCliInvocation(args, env) : { command: executable, args, env }
    const child = spawn(invocation.command, invocation.args, hiddenSpawnOptions({ cwd, env: invocation.env }))
    child.stdout.on('data', chunk => { if (stdout.length < maxOutput) stdout += chunk.toString().slice(0, maxOutput - stdout.length) })
    child.stderr.on('data', chunk => { if (stderr.length < maxOutput) stderr += chunk.toString().slice(0, maxOutput - stderr.length) })
    child.on('error', error => finish(error))
    child.on('close', (code, signal) => finish(null, { exitCode: code, signal: signal || null, success: code === 0, stdout, stderr, truncated: stdout.length >= maxOutput || stderr.length >= maxOutput }))
    const timer = setTimeout(() => { child.kill(); finish(null, { exitCode: null, signal: null, success: false, timedOut: true, stdout, stderr, truncated: stdout.length >= maxOutput || stderr.length >= maxOutput }) }, timeoutMs)
  })
}

async function executeAllowedProjectCommand({ commandId, scope, projectId }) {
  const allowed = {
    'node-version': { label: 'Node.js — versão', executable: process.execPath, args: ['--version'], timeoutMs: 15000 },
    'npm-version': { label: 'npm — versão', executable: process.platform === 'win32' ? 'npm.cmd' : 'npm', args: ['--version'], timeoutMs: 15000 },
    'npm-test': { label: 'npm test', executable: process.platform === 'win32' ? 'npm.cmd' : 'npm', args: ['test'], timeoutMs: 120000 },
    'npm-build': { label: 'npm run build', executable: process.platform === 'win32' ? 'npm.cmd' : 'npm', args: ['run', 'build'], timeoutMs: 180000 }
  }
  const command = allowed[commandId]
  if (!command) throw new Error('Comando não permitido.')
  let base
  if (scope === 'app') {
    if (app.isPackaged) return { command: command.label, success: false, skipped: true, status: 'skipped', exitCode: null, scope: 'ARISE CODE', reason: 'O aplicativo está empacotado; o código-fonte e os scripts de desenvolvimento não estão disponíveis para execução.' }
    base = path.resolve(app.getAppPath())
  } else if (scope === 'project') base = safeProjectPath(projectId, '').base
  else throw new Error('Ambiente de execução inválido.')
  if (['npm-test', 'npm-build'].includes(commandId)) {
    const packagePath = path.join(base, 'package.json')
    let packageRaw
    try { packageRaw = await fs.readFile(packagePath, 'utf8') }
    catch (error) {
      if (error.code === 'ENOENT') return { command: command.label, success: false, skipped: true, status: 'skipped', exitCode: null, scope: scope === 'app' ? 'ARISE CODE' : 'Projeto atual', reason: `Não existe package.json em ${base}. Nenhum comando foi executado.`, suggestedScope: scope === 'project' ? 'app' : null }
      throw error
    }
    let packageData
    try { packageData = JSON.parse(packageRaw) }
    catch (error) { return { command: command.label, success: false, skipped: true, status: 'invalid-config', exitCode: null, scope: scope === 'app' ? 'ARISE CODE' : 'Projeto atual', reason: `O package.json existe, mas contém JSON inválido: ${error.message}. Nenhum comando foi executado.` } }
    const scriptName = commandId === 'npm-test' ? 'test' : 'build'
    if (!packageData.scripts?.[scriptName]) return { command: command.label, success: false, skipped: true, status: 'skipped', exitCode: null, scope: scope === 'app' ? 'ARISE CODE' : 'Projeto atual', reason: `O package.json não define o script \"${scriptName}\". Nenhum comando foi executado.` }
  }
  const safeEnv = {}
  for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'npm_config_cache']) if (process.env[key]) safeEnv[key] = process.env[key]
  const result = await runBoundedProcess({ executable: command.executable, args: command.args, cwd: base, timeoutMs: command.timeoutMs, env: safeEnv, windowsNpm: process.platform === 'win32' && command.executable === 'npm.cmd' })
  return { command: command.label, ...result, scope: scope === 'app' ? 'ARISE CODE' : 'Projeto atual', note: 'Execução automática de comando permitido, limitada ao projeto selecionado, sem shell arbitrário. Revise a saída; código zero confirma somente o término sem erro reportado.' }
}

async function assertNoSymlinkPath(base, target, includeTarget = true) {
  const relative = path.relative(base, target)
  const parts = relative ? relative.split(path.sep) : []
  let current = base
  const limit = includeTarget ? parts.length : Math.max(0, parts.length - 1)
  for (let index = 0; index < limit; index += 1) {
    current = path.join(current, parts[index])
    try {
      const stat = await fs.lstat(current)
      if (stat.isSymbolicLink()) throw new Error('Links simbólicos não são permitidos no explorador do projeto.')
    } catch (error) {
      if (error.code === 'ENOENT') break
      throw error
    }
  }
}

const mediaAttachments = createMediaAttachmentService({ projectRoot, safeProjectPath, assertNoSymlinkPath })
const mediaEditor = createMediaEditor({ safeProjectPath, assertNoSymlinkPath })

function registerMediaProtocol() {
  protocol.handle('arise-media', async request => {
    try {
      const parsed = new URL(request.url)
      if (parsed.hostname !== 'project') return new Response('Not found', { status: 404 })
      const segments = parsed.pathname.split('/').filter(Boolean).map(segment => decodeURIComponent(segment))
      const projectId = safeId(segments.shift() || '')
      const relativePath = segments.join('/')
      const { base, target } = safeProjectPath(projectId, relativePath)
      await assertNoSymlinkPath(base, target)
      const stat = await fs.stat(target)
      if (!stat.isFile()) return new Response('Not found', { status: 404 })
      const ext = path.extname(target).toLowerCase()
      const mime = MIME[ext]
      if (!mime) return new Response('Unsupported media type', { status: 415 })
      // Delegate file streaming (including byte-range requests) to Chromium's file loader.
      return await net.fetch(pathToFileURL(target).toString(), { headers: request.headers })
    } catch (error) {
      return new Response(String(error?.message || 'Not found'), { status: 404 })
    }
  })
}

function cleanEntryName(value) {
  const name = String(value || '').trim()
  if (!name || name === '.' || name === '..' || /[\\/]/.test(name) || /[\0<>:"|?*]/.test(name)) {
    throw new Error('Nome inválido. Use um nome simples, sem barras ou caracteres especiais.')
  }
  if (name.length > 120) throw new Error('O nome deve ter até 120 caracteres.')
  return name
}

function registerFileHandlers() {
  ipcMain.handle('files:list', async (_event, projectId, relativePath = '') => {
    const { base, target } = safeProjectPath(projectId, relativePath)
    await fs.mkdir(base, { recursive: true })
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target)
    if (!stat.isDirectory()) throw new Error('O caminho selecionado não é uma pasta.')
    const entries = await fs.readdir(target, { withFileTypes: true })
    const result = await Promise.all(entries.map(async entry => {
      if (entry.isSymbolicLink()) return null
      const fullPath = path.join(target, entry.name)
      const entryStat = await fs.stat(fullPath)
      const rel = path.relative(base, fullPath).split(path.sep).join('/')
      return {
        name: entry.name,
        path: rel,
        type: entry.isDirectory() ? 'folder' : 'file',
        size: entry.isFile() ? entryStat.size : 0,
        modified: entryStat.mtime.toISOString()
      }
    }))
    return result.filter(Boolean).sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : (a.type === 'folder' ? -1 : 1))
  })

  ipcMain.handle('files:read', async (_event, projectId, relativePath) => {
    const { base, target } = safeProjectPath(projectId, relativePath)
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target)
    if (!stat.isFile()) throw new Error('O item selecionado não é um arquivo.')
    if (stat.size > 2 * 1024 * 1024) throw new Error('Arquivo maior que 2 MB. A prévia de arquivos grandes será adicionada depois.')
    const buffer = await fs.readFile(target)
    const content = buffer.toString('utf8')
    if (content.includes('\u0000')) throw new Error('Este arquivo parece ser binário e não pode ser aberto no editor de texto.')
    return { path: path.relative(base, target).split(path.sep).join('/'), content }
  })

  ipcMain.handle('files:write', async (_event, projectId, relativePath, content) => {
    const { base, target } = safeProjectPath(projectId, relativePath)
    await assertNoSymlinkPath(base, target)
    const stat = await fs.stat(target).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
    if (stat && !stat.isFile()) throw new Error('O destino não é um arquivo.')
    const text = String(content ?? '')
    if (Buffer.byteLength(text, 'utf8') > 2 * 1024 * 1024) throw new Error('O arquivo ultrapassa o limite de 2 MB.')
    await fs.writeFile(target, text, 'utf8')
    return { saved: true, path: path.relative(base, target).split(path.sep).join('/') }
  })

  ipcMain.handle('files:create-folder', async (_event, projectId, parentPath, nameValue) => {
    const name = cleanEntryName(nameValue)
    const { base, target: parent } = safeProjectPath(projectId, parentPath)
    await assertNoSymlinkPath(base, parent)
    if (!(await fs.stat(parent)).isDirectory()) throw new Error('A pasta de destino não existe.')
    const target = path.join(parent, name)
    await fs.mkdir(target)
    return { created: true, path: path.relative(base, target).split(path.sep).join('/') }
  })

  ipcMain.handle('files:create-file', async (_event, projectId, parentPath, nameValue) => {
    const name = cleanEntryName(nameValue)
    const { base, target: parent } = safeProjectPath(projectId, parentPath)
    await assertNoSymlinkPath(base, parent)
    if (!(await fs.stat(parent)).isDirectory()) throw new Error('A pasta de destino não existe.')
    const target = path.join(parent, name)
    const handle = await fs.open(target, 'wx')
    await handle.close()
    return { created: true, path: path.relative(base, target).split(path.sep).join('/') }
  })

  ipcMain.handle('files:delete', async (_event, projectId, relativePath) => {
    const { base, target } = safeProjectPath(projectId, relativePath)
    if (target === base) throw new Error('Não é permitido excluir a raiz do projeto.')
    await assertNoSymlinkPath(base, target)
    const stat = await fs.lstat(target)
    if (stat.isDirectory()) await fs.rmdir(target)
    else await fs.unlink(target)
    return { deleted: true }
  })
}

ipcMain.handle('conversation:export-txt', async (event, input) => {
  const content = String(input?.content || '')
  if (!content || content.length > 5_000_000) throw new Error('Conteúdo da conversa inválido ou muito grande para exportar.')
  const requestedName = String(input?.defaultName || 'conversa-arise-code').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 90) || 'conversa-arise-code'
  const parent = BrowserWindow.fromWebContents(event.sender) || undefined
  const result = await dialog.showSaveDialog(parent, { title: 'Exportar conversa em TXT', defaultPath: `${requestedName}.txt`, buttonLabel: 'Salvar TXT', filters: [{ name: 'Arquivo de texto', extensions: ['txt'] }] })
  if (result.canceled || !result.filePath) return { saved: false, canceled: true }
  await fs.writeFile(result.filePath, content, 'utf8')
  return { saved: true, path: result.filePath }
})

ipcMain.handle('conversation:export-pdf', async (event, input) => {
  const html = String(input?.html || '')
  if (!html || html.length > 5_000_000) throw new Error('Conteúdo da conversa inválido ou muito grande para exportar.')
  const requestedName = String(input?.defaultName || 'conversa-arise-code').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 90) || 'conversa-arise-code'
  const parent = BrowserWindow.fromWebContents(event.sender) || undefined
  const result = await dialog.showSaveDialog(parent, { title: 'Exportar conversa em PDF', defaultPath: `${requestedName}.pdf`, buttonLabel: 'Salvar PDF', filters: [{ name: 'Documento PDF', extensions: ['pdf'] }] })
  if (result.canceled || !result.filePath) return { saved: false, canceled: true }
  const printWindow = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } })
  try {
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    const pdf = await printWindow.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.55, bottom: 0.55, left: 0.6, right: 0.6 } })
    await fs.writeFile(result.filePath, pdf)
    return { saved: true, path: result.filePath }
  } finally {
    if (!printWindow.isDestroyed()) printWindow.close()
  }
})

function registerSessionHandlers() {
  ipcMain.handle('sessions:list', async (_event, projectId) => {
    const { target } = safeProjectPath(projectId, 'sessions.json')
    const raw = await fs.readFile(target, 'utf8').catch(error => error.code === 'ENOENT' ? '[]' : Promise.reject(error))
    const sessions = JSON.parse(raw)
    if (!Array.isArray(sessions)) throw new Error('Histórico de sessões inválido.')
    return sessions.map(item => ({ id: safeId(item.id), title: String(item.title || 'Nova conversa'), createdAt: String(item.createdAt || ''), updatedAt: String(item.updatedAt || ''), messages: Array.isArray(item.messages) ? item.messages : [] })).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  })
  ipcMain.handle('sessions:create', async (_event, projectId) => {
    const { base, target } = safeProjectPath(projectId, 'sessions.json')
    await fs.mkdir(base, { recursive: true })
    const sessions = JSON.parse(await fs.readFile(target, 'utf8').catch(error => error.code === 'ENOENT' ? '[]' : Promise.reject(error)))
    const now = new Date().toISOString()
    const session = { id: `s${Date.now()}${Math.random().toString(36).slice(2, 7)}`, title: 'Novo chat', createdAt: now, updatedAt: now, messages: [{ role: 'assistant', text: 'Oi! Eu sou a Miku 😊 Como posso ajudar?' }] }
    sessions.unshift(session)
    await fs.writeFile(target, JSON.stringify(sessions, null, 2), 'utf8')
    return session
  })
  ipcMain.handle('sessions:save', async (_event, projectId, sessionInput) => {
    const { base, target } = safeProjectPath(projectId, 'sessions.json')
    const sessions = JSON.parse(await fs.readFile(target, 'utf8').catch(error => error.code === 'ENOENT' ? '[]' : Promise.reject(error)))
    const id = safeId(sessionInput?.id)
    const index = sessions.findIndex(item => item.id === id)
    if (index < 0) throw new Error('Sessão não encontrada neste projeto.')
    const messages = Array.isArray(sessionInput.messages) ? sessionInput.messages.slice(-500).map(item => {
      const message = { role: item.role === 'user' ? 'user' : 'assistant', text: String(item.text || '').slice(0, 20000) }
      if (Array.isArray(item.attachments)) message.attachments = item.attachments.slice(0, 20).map(file => {
        const relative = String(file.path || '').replace(/\\/g, '/')
        if (!relative || relative.startsWith('/') || /^[a-zA-Z]:/.test(relative) || relative.split('/').some(part => part === '..')) throw new Error('Caminho de anexo inválido no histórico.')
        return { id: String(file.id || '').slice(0, 100), name: String(file.name || path.basename(relative)).slice(0, 180), path: relative.slice(0, 500), mimeType: String(file.mimeType || 'application/octet-stream').slice(0, 120), mediaType: ['image','audio','video','document'].includes(file.mediaType) ? file.mediaType : 'document', size: Math.max(0, Number(file.size) || 0), importedAt: String(file.importedAt || '') }
      })
      return message
    }) : []
    const updated = { ...sessions[index], title: String(sessionInput.title || sessions[index].title).slice(0, 100), updatedAt: new Date().toISOString(), messages }
    sessions[index] = updated
    await fs.mkdir(base, { recursive: true })
    await fs.writeFile(target, JSON.stringify(sessions, null, 2), 'utf8')
    return updated
  })
  ipcMain.handle('sessions:delete', async (_event, projectId, sessionId) => {
    const { target } = safeProjectPath(projectId, 'sessions.json')
    const sessions = JSON.parse(await fs.readFile(target, 'utf8').catch(error => error.code === 'ENOENT' ? '[]' : Promise.reject(error)))
    if (!Array.isArray(sessions)) throw new Error('Histórico de sessões inválido.')
    const id = safeId(sessionId)
    const next = sessions.filter(item => safeId(item.id) !== id)
    if (next.length === sessions.length) return { deleted: false }
    await fs.writeFile(target, JSON.stringify(next, null, 2), 'utf8')
    return { deleted: true }
  })
}


const AI_MODEL_CATALOG = {
  'gpt-6-luna': { label: 'GPT-6 Luna', enabled: true, reasoning: ['none', 'low', 'medium'] },
  'gpt-6.1-terra': { label: 'GPT-6.1 Terra', enabled: false, reasoning: ['low', 'medium', 'high'] },
  'gpt-6.1-sol': { label: 'GPT-6.1 Sol', enabled: false, reasoning: ['low', 'medium', 'high', 'xhigh'] },
  'gpt-6-astra': { label: 'GPT-6 Astra', enabled: false, reasoning: ['low', 'medium', 'high', 'xhigh'] }
}
const DEFAULT_AI_SETTINGS = {
  chat: { model: 'gpt-6-luna', reasoning: 'low' },
  code: { model: 'gpt-6-luna', reasoning: 'medium' },
  criacao: { direta: true, limite: 0.6 } // v72o: criação direta (decisões já aprovadas) + limite de gasto por criação (US$)
}
function normalizeAISettings(input) {
  const result = {}
  for (const mode of ['chat', 'code']) {
    const candidate = input?.[mode] || {}
    const model = AI_MODEL_CATALOG[candidate.model]?.enabled ? candidate.model : DEFAULT_AI_SETTINGS[mode].model
    const allowed = AI_MODEL_CATALOG[model].reasoning
    const reasoning = allowed.includes(candidate.reasoning) ? candidate.reasoning : DEFAULT_AI_SETTINGS[mode].reasoning
    result[mode] = { model, reasoning: allowed.includes(reasoning) ? reasoning : allowed[0] }
  }
  const limite = Number(input?.criacao?.limite)
  result.gratis = FREE_BRAINS[input?.gratis] ? input.gratis : '' // v73m: IA gratuita no lugar da Luna (vazio = Luna)
  result.criacao = { direta: input?.criacao?.direta !== false, mostrarCusto: input?.criacao?.mostrarCusto !== false, limite: Number.isFinite(limite) && limite >= 0.05 ? Math.min(100, Math.round(limite * 100) / 100) : DEFAULT_AI_SETTINGS.criacao.limite }
  return result
}
function aiSettingsFile() { return path.join(dataRoot(), 'ai-settings.json') }
async function readAISettings() {
  const raw = await fs.readFile(aiSettingsFile(), 'utf8').catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
  if (!raw) return structuredClone(DEFAULT_AI_SETTINGS)
  try { return normalizeAISettings(JSON.parse(raw)) } catch { return structuredClone(DEFAULT_AI_SETTINGS) }
}
async function writeAISettings(input) {
  const settings = normalizeAISettings(input)
  const target = aiSettingsFile()
  await fs.mkdir(dataRoot(), { recursive: true })
  const temporary = `${target}.${process.pid}.tmp`
  await fs.writeFile(temporary, JSON.stringify(settings, null, 2), { encoding: 'utf8', flag: 'w' })
  await fs.rename(temporary, target)
  return settings
}
function reasoningPayload(settings) {
  return settings?.reasoning ? { reasoning: { effort: settings.reasoning } } : {}
}
function aiKeyFile() { return path.join(dataRoot(), 'openai-key.bin') }
// v70y: chaves extras (Poly Pizza, Sketchfab) vêm do mesmo .env e ficam criptografadas como a da OpenAI
function extraKeyFile(name) { return path.join(dataRoot(), `${name.toLowerCase()}.bin`) }
async function readExtraKey(name) {
  if (!safeStorage.isEncryptionAvailable()) return ''
  const encrypted = await fs.readFile(extraKeyFile(name)).catch(() => null)
  try { if (encrypted) return safeStorage.decryptString(encrypted) } catch {}
  // v70z: se ainda não foi importada, lê do .env da pasta do app e guarda criptografada
  try {
    const content = await fs.readFile(path.join(app.getAppPath(), '.env'), 'utf8')
    const value = content.match(new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*?)\\s*$`, 'm'))?.[1]?.replace(/^['"]|['"]$/g, '').trim()
    if (value && /^[A-Za-z0-9_-]{16,200}$/.test(value)) {
      await fs.mkdir(dataRoot(), { recursive: true })
      await fs.writeFile(extraKeyFile(name), safeStorage.encryptString(value)).catch(() => {})
      return value
    }
  } catch {}
  return ''
}
async function readOpenAIKey() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('A criptografia segura do sistema não está disponível neste computador.')
  const encrypted = await fs.readFile(aiKeyFile()).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
  return encrypted ? safeStorage.decryptString(encrypted) : ''
}
function registerAIHandlers() {
  ipcMain.handle('ai:settings:get', async () => readAISettings())
  ipcMain.handle('ai:settings:save', async (_event, input) => writeAISettings(input))
  ipcMain.handle('ai:status', async () => {
    try { const settings = await readAISettings(); return { configured: Boolean(await readOpenAIKey()), provider: 'OpenAI', model: settings.chat.model, settings } }
    catch (error) { return { configured: false, provider: 'OpenAI', model: DEFAULT_AI_SETTINGS.chat.model, error: error.message } }
  })

  // v71c: quadro "Chaves de API" (digitar, salvar, testar e remover; a chave nunca volta para a tela)
  const KEY_SPECS = {
    OPENAI_API_KEY: { file: () => aiKeyFile(), ok: v => /^sk-[A-Za-z0-9_-]{20,300}$/.test(v), test: v => net.fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${v}` } }) },
    POLYPIZZA_API_KEY: { file: () => extraKeyFile('POLYPIZZA_API_KEY'), ok: v => /^[A-Za-z0-9_-]{16,200}$/.test(v), test: v => net.fetch('https://api.poly.pizza/v1.1/search/tree?Limit=1', { headers: { 'x-auth-token': v } }) },
    YOUTUBE_API_KEY: { file: () => extraKeyFile('YOUTUBE_API_KEY'), ok: v => /^[A-Za-z0-9_-]{30,60}$/.test(v), test: v => net.fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&id=jNQXAC9IVRw&key=` + encodeURIComponent(v)) },
    SKETCHFAB_API_TOKEN: { file: () => extraKeyFile('SKETCHFAB_API_TOKEN'), ok: v => /^[A-Za-z0-9_-]{16,200}$/.test(v), test: v => net.fetch('https://api.sketchfab.com/v3/me', { headers: { Authorization: `Token ${v}` } }) },
    GEMINI_API_KEY: { file: () => extraKeyFile('GEMINI_API_KEY'), ok: v => /^[A-Za-z0-9._-]{30,300}$/.test(v), test: v => net.fetch('https://generativelanguage.googleapis.com/v1beta/openai/models', { headers: { Authorization: `Bearer ${v}` } }) },
    ZAI_API_KEY: { file: () => extraKeyFile('ZAI_API_KEY'), ok: v => /^[A-Za-z0-9._-]{16,300}$/.test(v), test: v => net.fetch('https://api.z.ai/api/paas/v4/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${v}` }, body: JSON.stringify({ model: 'glm-4.7-flash', max_tokens: 5, messages: [{ role: 'user', content: 'oi' }] }) }) },
    HF_TOKEN: { file: () => extraKeyFile('HF_TOKEN'), ok: v => /^hf_[A-Za-z0-9]{20,200}$/.test(v), test: v => net.fetch('https://huggingface.co/api/whoami-v2', { headers: { Authorization: `Bearer ${v}` } }) }
  }
  const keySpec = name => { const spec = KEY_SPECS[String(name)]; if (!spec) throw new Error('Chave desconhecida.'); return spec }
  const readKeyValue = async name => name === 'OPENAI_API_KEY' ? readOpenAIKey() : readExtraKey(name)
  // v73i: Google Drive junto das chaves (não tem chave: só confere se o programa do Google está no PC)
  const driveAtual = async () => socialPublisher().findDrive(await socialPublisher().readConfig().catch(() => ({})))
  ipcMain.handle('drive:status', async () => ({ pasta: await driveAtual() }))
  ipcMain.handle('drive:sync', async () => {
    const drive = await driveAtual()
    if (!drive) return { ok: false, pasta: '', message: 'Não achei o Google Drive. Instale o programa, entre na sua conta e clique de novo.' }
    const destino = path.join(drive, 'ARISE CODE')
    await fs.mkdir(destino, { recursive: true })
    return { ok: true, pasta: drive, message: `Pronto. Os vídeos vão para ${destino}` }
  })
  ipcMain.handle('drive:open', async () => { const drive = await driveAtual(); if (drive) await shell.openPath(path.join(drive, 'ARISE CODE')) })
  ipcMain.handle('keys:status', async () => {
    const out = {}
    for (const name of Object.keys(KEY_SPECS)) { try { out[name] = Boolean(await readKeyValue(name)) } catch { out[name] = false } }
    return out
  })
  ipcMain.handle('keys:save', async (_event, name, value) => {
    const spec = keySpec(name)
    const key = String(value || '').trim().replace(/^['"]|['"]$/g, '')
    if (!spec.ok(key)) throw new Error('Essa chave não parece válida. Confira se copiou ela inteira.')
    if (!safeStorage.isEncryptionAvailable()) throw new Error('A criptografia segura do sistema não está disponível neste computador.')
    await fs.mkdir(dataRoot(), { recursive: true })
    await fs.writeFile(spec.file(), safeStorage.encryptString(key))
    return { saved: true }
  })
  ipcMain.handle('keys:test', async (_event, name) => {
    const spec = keySpec(name)
    const key = await readKeyValue(name)
    if (!key) return { ok: false, message: 'Nenhuma chave salva.' }
    try { const r = await spec.test(key); return r.ok ? { ok: true, message: 'Funcionando.' } : { ok: false, message: r.status === 401 || r.status === 403 ? 'Chave recusada pelo serviço.' : `O serviço respondeu com erro ${r.status}.` } }
    catch (error) { return { ok: false, message: `Sem conexão com o serviço (${error.message}).` } }
  })
  // v71e: revelar a chave só quando o usuário clica no olho
  ipcMain.handle('keys:reveal', async (_event, name) => { keySpec(name); return String(await readKeyValue(name) || '') })
  ipcMain.handle('keys:remove', async (_event, name) => { await fs.rm(keySpec(name).file(), { force: true }); return { removed: true } })

  ipcMain.handle('ai:import-env', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Selecionar arquivo .env do ARISE LUNA',
      properties: ['openFile'],
      filters: [{ name: 'Arquivo de ambiente', extensions: ['env'] }, { name: 'Todos os arquivos', extensions: ['*'] }]
    })
    if (result.canceled || !result.filePaths[0]) return { imported: false, canceled: true }
    const content = await fs.readFile(result.filePaths[0], 'utf8')
    const match = content.match(/^\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*(.*?)\s*$/m)
    const key = match?.[1]?.replace(/^['"]|['"]$/g, '').trim()
    if (!key || !/^sk-/.test(key)) throw new Error('Não encontrei uma OPENAI_API_KEY válida nesse arquivo .env.')
    if (!safeStorage.isEncryptionAvailable()) throw new Error('A criptografia segura do sistema não está disponível neste computador.')
    await fs.mkdir(dataRoot(), { recursive: true })
    await fs.writeFile(aiKeyFile(), safeStorage.encryptString(key))
    const extras = []
    for (const name of ['POLYPIZZA_API_KEY', 'SKETCHFAB_API_TOKEN']) {
      const value = content.match(new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*?)\\s*$`, 'm'))?.[1]?.replace(/^['"]|['"]$/g, '').trim()
      if (value && /^[A-Za-z0-9_-]{16,200}$/.test(value)) { await fs.writeFile(extraKeyFile(name), safeStorage.encryptString(value)); extras.push(name) }
    }
    return { imported: true, extras }
  })

  ipcMain.handle('agent:apply-proposal', async (_event, projectId, proposal) => {
    const relative = String(proposal?.path || '').trim()
    const content = String(proposal?.content ?? '')
    const operation = proposal?.operation === 'update' ? 'update' : 'create'
    if (!relative || Buffer.byteLength(content, 'utf8') > 200000) throw new Error('Proposta inválida ou acima de 200 KB.')
    const { base, target } = safeProjectPath(projectId, relative)
    await assertNoSymlinkPath(base, target)
    const filename = path.basename(target)
    const extension = path.extname(filename).toLowerCase()
    const allowed = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py', '.sh', '.ps1'])
    if ((filename.startsWith('.') && !isProtectedProjectConfig(relative)) || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename) || !allowed.has(extension)) throw new Error('Este tipo de arquivo não pode ser criado ou alterado pelo agente.')
    if (!isProtectedProjectConfig(relative)) throw new Error('A aprovação manual é reservada a configurações críticas; arquivos comuns devem usar a gravação automática protegida.')
    const existing = await fs.stat(target).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
    if (operation === 'create' && existing) throw new Error('O arquivo já existe. O arquivo não foi sobrescrito.')
    if (operation === 'update') {
      if (!existing || !existing.isFile()) throw new Error('O arquivo original não existe mais. Nenhuma alteração foi aplicada.')
      if (!new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py']).has(extension)) throw new Error('Este formato ainda não pode ser atualizado pelo agente.')
      const currentContent = await fs.readFile(target, 'utf8')
      const currentHash = crypto.createHash('sha256').update(currentContent, 'utf8').digest('hex')
      if (!proposal?.originalHash || currentHash !== proposal.originalHash) throw new Error('O documento foi alterado depois que a proposta foi preparada. Releia o arquivo e gere uma nova proposta; nenhuma alteração foi aplicada.')
    }
    await fs.mkdir(path.dirname(target), { recursive: true })
    const tempTarget = `${target}.arise-${process.pid}-${Date.now()}.tmp`
    try {
      await fs.writeFile(tempTarget, content, { encoding: 'utf8', flag: 'wx' })
      if (operation === 'create') {
        try { await fs.link(tempTarget, target) } catch (error) { if (error.code === 'EEXIST') throw new Error('O arquivo já existe. Nenhum conteúdo foi sobrescrito.'); throw error }
      } else {
        const verify = await fs.readFile(target, 'utf8')
        if (crypto.createHash('sha256').update(verify, 'utf8').digest('hex') !== proposal.originalHash) throw new Error('O documento mudou durante a confirmação. Nenhuma alteração foi aplicada.')
        await fs.rename(tempTarget, target)
      }
    } finally { await fs.rm(tempTarget, { force: true }).catch(() => {}) }
    return { saved: true, path: path.relative(base, target).split(path.sep).join('/'), operation }
  })

  ipcMain.handle('ai:plan', async (_event, payload) => {
  const key = await readOpenAIKey()
  if (!key) throw new Error('A chave da OpenAI ainda não foi configurada. Importe o arquivo .env em Personalização > Preferências.')
  const projectId = safeId(payload?.projectId)
  const projectName = String(payload?.projectName || 'Projeto sem nome').slice(0, 100)
  const projectDescription = String(payload?.projectDescription || '').slice(0, 1000)
  const goal = String(payload?.goal || '').trim().slice(0, 8000)
  const skillId = (await loadSkill(String(payload?.skillId || '')))?.id || 'general'
  const planningSkill = await loadSkill(skillId).catch(() => null)
  const skillName = String(payload?.skillName || 'Planejamento geral').slice(0, 100)
  const interviewAnswers = payload?.interviewAnswers && typeof payload.interviewAnswers === 'object' ? Object.fromEntries(Object.entries(payload.interviewAnswers).slice(0, 12).map(([key, value]) => [String(key).slice(0, 40), String(value || '').slice(0, 12000)])) : {}
  if (!goal) throw new Error('Descreva o trabalho que deseja planejar.')
  const plannerSettings = (await readAISettings()).code
  const response = await openAIFetch('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: plannerSettings.model, ...reasoningPayload(plannerSettings), store: false,
      instructions: ['Você é o planejador do ARISE CODE e recebeu um briefing após uma entrevista conduzida por uma Skill. Use o objetivo e as respostas para personalizar o plano; não invente materiais, decisões ou recursos que o usuário não confirmou. Se uma informação estiver em branco, transforme a lacuna em uma tarefa de descoberta apenas quando for necessária. Respeite as preferências de autonomia e aprovação. Converta o objetivo em um plano prático de 2 a 12 tarefas. Não afirme que executou nada. Use somente especialistas core, development ou creative; use remotion apenas se o objetivo envolver produção audiovisual, sempre como planejado. Inclua dependências usando índices baseados em zero de outras tarefas do mesmo plano. A ordem deve ser topológica: dependências sempre apontam para tarefas anteriores. Retorne exclusivamente JSON válido com objeto {summary:string,tasks:[{title:string,description:string,specialist:string,dependsOn:number[],steps:string[]}]}. Tarefas concretas, com entregáveis verificáveis. Não crie tarefas sem relação com o objetivo.', planningSkill ? `SKILL OPERACIONAL — ${planningSkill.name}:\n${planningSkill.content}` : ''].filter(Boolean).join('\n\n'),
      input: `Projeto: ${projectName}\nDescrição: ${projectDescription}\nSkill ativa: ${skillName} (${skillId})\nObjetivo do usuário: ${goal}\nRespostas da entrevista: ${JSON.stringify(interviewAnswers)}` }) , signal: AbortSignal.timeout(90000)
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data?.error?.message || `A API respondeu com status ${response.status}.`)
  const output = data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n')
  if (!output) throw new Error('O planejador retornou uma resposta vazia.')
  let plan
  try { const clean = output.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''); plan = JSON.parse(clean) } catch { throw new Error('O planejador não retornou um plano estruturado válido. Tente reformular o objetivo.') }
  if (!Array.isArray(plan.tasks) || plan.tasks.length < 2 || plan.tasks.length > 12) throw new Error('O plano retornado precisa conter de 2 a 12 tarefas.')
  const allowed = new Set(['core', 'development', 'creative', 'remotion'])
  const tasks = plan.tasks.map((task, index) => {
    const dependsOn = Array.isArray(task.dependsOn) ? task.dependsOn : []
    if (dependsOn.some(dep => !Number.isInteger(dep) || dep < 0 || dep >= index)) throw new Error('O plano contém dependências inválidas ou fora de ordem.')
    const specialist = allowed.has(task.specialist) ? task.specialist : 'core'
    return { title: String(task.title || '').trim().slice(0, 180), description: String(task.description || '').slice(0, 1500), specialist, dependsOn, steps: (Array.isArray(task.steps) ? task.steps : []).slice(0, 8).map(step => ({ title: String(step).slice(0, 180), status: 'pending' })) }
  })
  if (tasks.some(task => !task.title)) throw new Error('O plano contém uma tarefa sem título.')
  return { projectId, summary: String(plan.summary || '').slice(0, 1200), tasks }
})

// Chamadas à OpenAI pela rede do Chromium (net.fetch): respeita proxy/antivírus do sistema e não tem o
// limite de 5 min do fetch do Node. Repete quedas de rede e 429/5xx e mostra a causa real do erro.
// v70j: texto de .odt/.docx sem programas extras: lê o zip (diretório central), descompacta o XML do texto e tira as tags
async function officeText(file, ext) {
  const zlib = require('node:zlib'), buf = await fs.readFile(file), want = ext === '.odt' ? 'content.xml' : 'word/document.xml'
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) return ''
  let p = buf.readUInt32LE(eocd + 16); const count = buf.readUInt16LE(eocd + 10)
  for (let k = 0; k < count && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nlen)
    if (name === want) {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + csize)
      const xml = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8')
      return xml.replace(/<\/(text:p|text:h|w:p)>/g, '\n').replace(/<(text:line-break|w:br|w:cr)[^>]*\/>/g, '\n').replace(/<(text:tab|w:tab)[^>]*\/>/g, '\t').replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n) => ' '.repeat(Number(n) || 1)).replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
    }
    p += 46 + nlen + xlen + clen
  }
  return ''
}
async function openAIFetch(url, init = {}, { attempts = 3, label = 'API da OpenAI' } = {}) {
  // v73m: IA gratuita escolhida = os pedidos de texto vão para ela (sem custo, não entra no gasto)
  if (String(url).endsWith('/v1/responses')) {
    const gratis = (await readAISettings()).gratis
    if (gratis) return freeBrainFetch({ init, model: gratis, key: await readExtraKey(FREE_BRAINS[gratis].key), fetchImpl: (...a) => net.fetch(...a) })
  }
  let lastError = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await net.fetch(url, init)
      if ([429, 500, 502, 503, 504].includes(response.status) && attempt < attempts) {
        await new Promise(resolve => setTimeout(resolve, 2000 * attempt * attempt))
        continue
      }
      try { costMeter().record(String(url), response, label) } catch {} // v72c
      return response
    } catch (error) {
      if (init?.signal?.aborted) throw new Error(`${label}: a resposta passou do tempo limite.`)
      lastError = error
      console.warn(`[ARISE CODE] ${label}: falha de rede na tentativa ${attempt}/${attempts}:`, error?.cause || error)
      if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, 2500 * attempt))
    }
  }
  const cause = lastError?.cause?.code || lastError?.cause?.message || lastError?.code || lastError?.message || 'erro desconhecido'
  throw new Error(`Falha de rede ao falar com a ${label} (${cause}) depois de ${attempts} tentativas. Verifique a internet e se algum proxy, antivírus ou firewall está bloqueando o ARISE CODE.`)
}
sharedOpenAIFetch.fn = openAIFetch // v70l

ipcMain.handle('ai:chat', async (event, payload) => {
    const emitActivity = (stage, detail) => { try { event.sender.send('ai:activity', { mode: payload?.mode === 'code' ? 'code' : 'chat', stage, detail, timestamp: Date.now() }) } catch {} }
    emitActivity('thinking', 'Pensando na solicitação...')
    try { costContext.enterWith({ projectId: payload?.projectId ? safeId(payload.projectId) : '' }) } catch {} // v72c: gasto vai para o projeto certo
    const key = await readOpenAIKey()
    if (!key) throw new Error('A chave da OpenAI ainda não foi configurada. Importe o arquivo .env em Personalização > Preferências.')
    const messages = Array.isArray(payload?.messages) ? payload.messages.slice(-24) : []
    const input = []
    // v6.6: economia de contexto — só as 4 últimas mensagens vão inteiras; as antigas vão resumidas,
    // e anexos (imagens/PDF) só são reenviados das 2 últimas mensagens do usuário
    const userIdx = messages.map((m, i) => (m.role === 'user' ? i : -1)).filter(i => i >= 0)
    const attachOk = new Set(userIdx.slice(-2))
    for (const [mi, item] of messages.entries()) {
      const role = item.role === 'user' ? 'user' : 'assistant'
      const recent = mi >= messages.length - 4
      const rawBody = String(item.text || '')
      const body = recent ? rawBody.slice(0, 20000) : (rawBody.length > 2500 ? `${rawBody.slice(0, 2500)}\n[... mensagem antiga resumida para economizar contexto]` : rawBody)
      const allAttachments = Array.isArray(item.attachments) ? item.attachments.slice(0, 10) : []
      const attachments = attachOk.has(mi) ? allAttachments : []
      if (!attachOk.has(mi) && allAttachments.length) {
        // v70p: no CURTAS o roteiro (.odt/.docx/.txt/.md) continua na conversa mesmo em mensagens antigas — sem ele a Miku não consegue planejar
        let roteiro = ''
        if (payload?.toolMode === 'curtas' && role === 'user') for (const a of allAttachments) {
          const rel = String(a.path || ''), ext = path.extname(rel).toLowerCase()
          if (!['.odt', '.docx', '.txt', '.md'].includes(ext)) continue
          try { const { base, target } = safeProjectPath(safeId(payload?.projectId), rel); await assertNoSymlinkPath(base, target); const txt = ['.odt', '.docx'].includes(ext) ? await officeText(target, ext) : await fs.readFile(target, 'utf8'); if (txt) roteiro += `\nCONTEÚDO DO ANEXO ${a.name || path.basename(rel)} (${rel}):\n${String(txt).slice(0, 20000)}` } catch {}
        }
        input.push({ role, content: `${body}\n[anexos enviados antes: ${allAttachments.map(a => String(a.path || '')).join(', ')}]${roteiro}` }); continue
      }
      if (role !== 'user' || !attachments.length) { input.push({ role, content: body }); continue }
      const content = [{ type: 'input_text', text: body || 'Analise os arquivos anexados.' }]
      for (const attachment of attachments) {
        const relative = String(attachment.path || '')
        const ext = path.extname(relative).toLowerCase()
        const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)
        const { base, target } = safeProjectPath(safeId(payload?.projectId), relative)
        await assertNoSymlinkPath(base, target)
        const stat = await fs.stat(target)
        if (!stat.isFile()) throw new Error(`Anexo não encontrado: ${relative}`)
        if (isImage) {
          const bytes = await fs.readFile(target)
          const mime = MIME[ext] || 'image/png'
          content.push({ type: 'input_image', image_url: `data:${mime};base64,${bytes.toString('base64')}` })
        } else if (['.odt', '.docx'].includes(ext) && stat.size <= 20 * 1024 * 1024 && (attachment.__text = await officeText(target, ext).catch(() => ''))) {
          // v70j: roteiro em .odt/.docx vira texto aqui no PC (mais seguro e barato que mandar o arquivo para a OpenAI)
          content.push({ type: 'input_text', text: `CONTEÚDO DO ANEXO ${attachment.name || path.basename(relative)} (${relative}):\n${attachment.__text.slice(0, 80000)}` })
        } else if (['.pdf', '.doc', '.docx', '.rtf', '.odt', '.ppt', '.pptx', '.xls', '.xlsx', '.tsv'].includes(ext) && stat.size <= 20 * 1024 * 1024) {
          const bytes = await fs.readFile(target)
          const mimeByExtension = { '.pdf': 'application/pdf', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.rtf': 'application/rtf', '.odt': 'application/vnd.oasis.opendocument.text', '.ppt': 'application/vnd.ms-powerpoint', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.tsv': 'text/tab-separated-values' }
          content.push({ type: 'input_file', filename: attachment.name || path.basename(relative), file_data: `data:${mimeByExtension[ext]};base64,${bytes.toString('base64')}` })
        } else if (['.txt', '.md', '.json', '.csv'].includes(ext) && stat.size <= 80000) {
          const documentText = await fs.readFile(target, 'utf8')
          content.push({ type: 'input_text', text: `CONTEÚDO DO ANEXO ${attachment.name || path.basename(relative)} (${relative}):\n${documentText.slice(0, 80000)}` })
        } else {
          content.push({ type: 'input_text', text: `Anexo armazenado no projeto: ${attachment.name || path.basename(relative)}\nCaminho relativo: ${relative}\nTipo: ${attachment.mediaType || 'document'}\nTamanho: ${stat.size} bytes. Use as ferramentas de mídia/arquivos disponíveis para inspecionar o conteúdo. O arquivo original foi preservado.` })
        }
      }
      input.push({ role, content })
    }
    if (!input.length || input[input.length - 1].role !== 'user') throw new Error('Não há uma mensagem do usuário para enviar.')
    const mode = payload?.mode === 'code' ? 'code' : 'chat'
    const workflowPlanning = mode === 'code' && payload?.workflowPlanning === true
    const isGivemotionMode = mode === 'code' && payload?.toolMode === 'givemotion'
    const isAriseThreeMode = mode === 'code' && payload?.toolMode === 'arise-three'
    const isSeriesMode = mode === 'code' && payload?.toolMode === 'serie'
    const isCurtasMode = mode === 'code' && payload?.toolMode === 'curtas'
    const is2DMode = mode === 'code' && payload?.toolMode === '2d' // v71k: aba 2D = motor Animated Shorts com os bonecos 2D do catálogo
    const aiSettings = await readAISettings()
    // v6.6: nos vídeos o raciocínio fica em "low" — cada rodada de ferramenta responde bem mais rápido e gasta menos (o plano é guiado pelas travas do app)
    const activeAISettings = mode === 'code' && aiSettings[mode]?.reasoning && ['medium', 'high', 'xhigh'].includes(aiSettings[mode].reasoning) ? { ...aiSettings[mode], reasoning: 'low' } : aiSettings[mode]
    const projectId = safeId(payload?.projectId)
    const workflowId = String(payload?.workflowId || '').slice(0, 80)
    let activeWorkflow = mode === 'code' && workflowId ? await workflowEngine.get(workflowId, projectId) : null
    const projectLearningsRaw = mode === 'code' ? await workflowEngine.listLearnings(projectId, 50) : []
    const projectExperiencesRaw = mode === 'code' ? await workflowEngine.listExperiences(projectId, 50) : []
    const projectName = String(payload?.projectName || 'Projeto sem nome').slice(0, 100)
    const projectDescription = String(payload?.projectDescription || '').slice(0, 500)
    const projectInstructions = String(payload?.projectInstructions || '').slice(0, 12000)
    const lastUserText = [...messages].reverse().find(item => item.role === 'user')?.text || ''
    const skillContextText = messages.slice(-8).map(item => String(item.text || '')).join('\n')
    const retrievalQuery = [lastUserText, ...messages.slice(-8).filter(item => item.role === 'user').map(item => String(item.text || ''))].join('\n').slice(-12000)
    const projectLearnings = rankRelevant(projectLearningsRaw, retrievalQuery, { limit: 8, minScore: 1 })
    const projectExperiences = rankRelevant(projectExperiencesRaw, retrievalQuery, { limit: 8, minScore: 0.75 })
    const projectRecord = (await readProjects() || []).find(item => item.id === projectId) || null
    let savedProjectSkillId = projectRecord?.selectedSkillId || ''
    // v6.6: pedido de vídeo/roteiro num projeto CODE sem Skill → usa Animated Shorts automaticamente (sem questionário de Skills)
    let autoSkillNote = ''
    if (mode === 'code' && !isSeriesMode && !isCurtasMode && !savedProjectSkillId && !workflowPlanning && !isGivemotionMode && !isAriseThreeMode && projectRecord && (VIDEO_REQUEST_RX.test(lastUserText) || messages.length <= 2)) {
      try {
        // a Skill vale nesta resposta mesmo se a gravação falhar
        projectRecord.selectedSkillId = 'animated-shorts'; savedProjectSkillId = 'animated-shorts'
        const projects = (await readProjects()) || []
        const available = await discoverAllSkills()
        if (available.some(item => item.id === 'animated-shorts')) {
          await writeProjects(setProjectSkill(projects, projectId, 'animated-shorts', available.map(item => item.id)).map(cleanProject)).catch(() => {})
          autoSkillNote = 'SKILL ESCOLHIDA AUTOMATICAMENTE: este pedido é de vídeo, então a Animated Shorts foi fixada neste projeto (com as Skills de apoio ARISE e Personagens 3D). Diga isso em UMA frase e siga direto para o trabalho; não mostre a lista de Skills. Se o usuário quiser outra, ele pede.'
          emitActivity('verifying', 'Skill Animated Shorts fixada automaticamente para este projeto de vídeo.')
        }
      } catch {}
    }
    // modo SÉRIE: sempre com o motor Animated Shorts (personagens 3D, lugares montados, voz e render)
    const loadedProjectSkill = isSeriesMode ? await loadSkill('animated-shorts').catch(() => null) : mode === 'code' && !isGivemotionMode && !isAriseThreeMode && !isCurtasMode && savedProjectSkillId ? await loadSkill(savedProjectSkillId).catch(() => null) : null
    const ariseThreeSkill = isAriseThreeMode ? await loadSkill('img2threejs').catch(() => null) : null
    if (isAriseThreeMode && !ariseThreeSkill) throw new Error('A Skill integrada img2threejs não foi encontrada em skills/img2threejs/SKILL.md.')
    // v70k: aba CURTAS = Skill "curtas" (prompt mestre) já selecionada, sem perguntar; + lições aprendidas aprovadas pelo usuário
    const curtasSkill = isCurtasMode ? await loadSkill('curtas').catch(() => null) : null
    const curtasLessons = isCurtasMode ? await curtasTools().lessonsText().catch(() => '') : ''
    const activeSkillId = (workflowPlanning || isGivemotionMode) ? null : isAriseThreeMode ? 'img2threejs' : isCurtasMode ? (curtasSkill ? 'curtas' : '') : isSeriesMode ? (loadedProjectSkill ? 'animated-shorts' : '') : (loadedProjectSkill ? savedProjectSkillId : '')
    const seriesOverview = isSeriesMode ? await seriesStore.overview(projectId).catch(() => null) : null
    const activeSkill = workflowPlanning ? null : isAriseThreeMode ? ariseThreeSkill : isCurtasMode ? curtasSkill : loadedProjectSkill
    const activeSkillResources = activeSkill ? await (await engineForSkill(activeSkill.id)).listResources(activeSkill.id).catch(() => []) : []
    const skillResourceManifest = activeSkillResources
      .filter(resource => resource.path !== 'SKILL.md')
      .slice(0, 80)
      .map(resource => `${resource.path} (${resource.type}, ${resource.size} bytes)`)
      .join('\n')
    const memoryCandidates = mode === 'code' ? memoryStore.list({ projectId, limit: 500 }).filter(record => ['approved', 'active'].includes(record.status)) : []
    const officialDecisions = memoryCandidates.filter(record => record.officialDecision).slice(0, 5)
    const relevantMemory = rankRelevant(memoryCandidates, retrievalQuery, { limit: 18, minScore: 1 })
    const memoryRecords = [...new Map([...officialDecisions, ...relevantMemory].map(record => [record.id, record])).values()].slice(0, 22)
    const projectBible = mode === 'code' ? (memoryStore.getProfile(projectId).profile || {}) : {}
    const bibleContext = Object.entries(projectBible).filter(([key, value]) => key !== 'documentType' && key !== 'schemaVersion' && String(value || '').trim()).map(([key, value]) => `${key}: ${String(value).slice(0, 5000)}`).join('\n').slice(0, 14000)
    const memoryContext = memoryRecords.length ? memoryRecords.map(record => { const integrity = record.officialDecision ? 'DECISÃO OFICIAL CONFIRMADA' : `NÃO É DECISÃO OFICIAL (${(record.integrityReasons || ['integridade não verificada']).join('; ')})`; return `[ESCOPO: projeto ${record.projectId} · ${record.type.toUpperCase()} · ${record.status} · classificação: ${record.classification || 'legacy_unclassified'} · confiança: ${record.confidence || 'unknown'} · integridade: ${integrity} · origem: ${record.source?.type || 'unknown'}${record.source?.reference ? ` (${record.source.reference})` : ''}] ${record.title}: ${record.content}` }).join('\n').slice(0, 18000) : ''
    const now = new Date()
    const currentDateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeStyle: 'long', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }).format(now)
    const currentTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const modeInstructions = isGivemotionMode
      ? 'MODO FERRAMENTA GIVEMOTION (SEM SKILLS): Você está no chat dedicado ao motor givemotion. Não carregue, selecione, consulte ou execute Skills; não use Skill ARISE nem Animated Shorts. Trabalhe somente com o motor givemotion e suas ferramentas dedicadas. É um motor local de code-to-video: a composição é HTML/CSS/JavaScript, pode usar Canvas/WebGL e recursos de câmera suportados pelo runtime, e é renderizada frame a frame em Chrome; não gera footage por IA nem chama API de geração de vídeo. PADRÃO VISUAL DE REFERÊNCIA ARISE: quando o usuário pedir o estilo do Shorts modelo, use animação 3D estilizada tipo jogo, não infográfico plano. Construa um mundo contínuo com estrada/terreno, horizonte, árvores e veículos volumétricos; separe foreground/midground/background; use perspectiva, escala coerente, materiais com detalhe, luz solar direcional, sombras projetadas e de contato. A câmera deve atuar dentro do espaço: plano geral/aéreo, câmera baixa próxima à estrada, tracking lateral, close de reação e POV; use cortes intencionais e movimentos suaves, mantendo os objetos importantes visíveis e a continuidade espacial. A referência tem ritmo de tomadas variadas, ambientes diurno/noturno e faróis; não copie personagens, roteiro ou cenas específicas, apenas a linguagem visual. PROIBIDO entregar uma estrada de formas planas, árvore-cartoon 2D, carro visto sempre de trás, cenário parado ou personagem em cartão/overlay separado quando a ação exige integração. Se não conseguir criar geometria 3D real, declare a limitação e não finja que entregou 3D. Use imagens/áudio/vídeos fornecidos ou recursos locais; não use APIs externas de geração. Faça no máximo uma pergunta essencial; se a ideia estiver clara, avance. Primeiro verifique status; se não instalado, use givemotion_install (autorizado pelo usuário ao escolher a ferramenta). Para iniciar projeto use givemotion_init. Escreva a composição em video-production/givemotion/ e valide com check, snapshot/review e stills antes de renderizar. Quando houver MP4 modelo e vídeo final no projeto, use givemotion_execute action=analyze com compare para avaliar diferenças visuais; não conclua que ficou parecido sem revisar os frames. Apresente preview/frames disponíveis antes de renderizar quando possível. Não afirme que renderizou sem resultado confirmado. Narração deve ser áudio fornecido ou gerado por recurso local disponível; não invente que o motor gera voz.'
      : isAriseThreeMode
      ? 'MODO ARISE THREE — RECONSTRUÇÃO 3D AUTÔNOMA: Esta é uma área própria para transformar referência visual ou descrição em modelo Three.js procedural. A Skill img2threejs está fixada automaticamente neste modo; não peça ao usuário para escolher Skill nem altere a Skill padrão de outros projetos. Primeiro consulte os anexos e arquivos relevantes. Se não houver nome de galeria informado nem uma galeria existente para esta tarefa, faça uma única pergunta curta pedindo o nome e aguarde; se já houver nome, prossiga sem perguntar novamente. Trabalhe dentro de threejs/<slug-da-galeria>/ no projeto atual, mantendo a referência original. Crie assessment.json, quality-contract.json, sculpt-spec.json, model.html/arquivos de modelo, corrections.md e gallery.json. Faça análise visual detalhada antes de codificar; trave silhueta, proporções e landmarks antes dos detalhes. Para personagens e objetos complexos, NÃO monte o resultado como pilha de esferas/cones/cilindros: use geometria personalizada/topológica, curvas/sweeps, superfícies subdivididas, componentes reais e materiais por região. Primitivas só para blockout, props simples ou partes realmente primitivas. Crie model.html com import * as THREE from "three" e sinalize window.__ARISE_THREE_READY__ = true somente depois de montar a cena e executar o primeiro render; registre erros em window.__ARISE_THREE_ERROR__. Use run_arise_three_preview para renderizar localmente. O PNG retornado será anexado como entrada visual para você comparar com a referência. Faça até 5 ciclos de correção direcionados; altere uma causa importante por ciclo, renderize de novo e julgue pelos pixels, não por suposição. Salve cada preview e cada correção. Nunca use a referência como plano, sprite, fundo, textura ou projeção do modelo. Não use CDN, rede, modelos remotos ou assets escondidos. Se Three.js local não estiver instalado, informe exatamente isso e não invente preview. Ao concluir, apresente o modelo-fonte, preview final e relatório de fidelidade distinguindo medido, inferido e criado. Não declare sucesso sem evidência real de render.'

      : workflowPlanning
      ? 'MODO DE DESCOBERTA DE WORKFLOW: Você está ajudando a planejar um fluxo multietapas no painel Produções. Você TEM acesso somente de leitura aos arquivos do projeto atual por list_project_files, read_project_file e analyze_project. Consulte a estrutura e os documentos relevantes antes de responder. Não inicie entrevista de Skill audiovisual, não pergunte se o usuário já tem narração/roteiro/ideias quando o objetivo for apenas planejar ou testar um workflow. Não crie nem altere arquivos, não execute comandos, não crie tarefas nem workflows por ferramentas nesta fase. Seu papel é entender o objetivo, analisar o projeto e preparar contexto suficiente para o botão Gerar plano registrar o workflow. Se o objetivo estiver claro, não faça perguntas desnecessárias; apresente o entendimento e aguarde o usuário gerar o plano.'
      : mode === 'code'
      ? 'MODO CODE: Você é o agente de desenvolvimento e execução do projeto ativo. Trabalhe diretamente no projeto real: inspecione, planeje, crie e atualize arquivos permitidos, execute o ciclo de ferramentas e verifique os resultados. Não peça aprovação para cada gravação normal de arquivo. Preserve arquivos existentes lendo-os antes de atualizar e respeitando hash/concorrência. Ações destrutivas, comandos arbitrários, instalação de dependências, alterações de configuração crítica e operações externas continuam exigindo autorização. Nunca afirme que executou ações sem confirmação das ferramentas. INTEGRAÇÃO OBRIGATÓRIA DE WORKFLOW: quando o usuário pedir explicitamente um workflow, fluxo multietapas, execução planejada com etapas/dependências ou replanejamento adaptativo, crie primeiro um registro formal usando workflow_create antes de executar tarefas. Não trate uma lista textual no chat como workflow. Após criar, use o ID retornado e as ferramentas workflow_update_task/workflow_checkpoint para cada etapa; ao descobrir trabalho indispensável, use workflow_add_tasks no mesmo registro. Ao final, recupere workflow_get e confirme a persistência antes de declarar conclusão. Para pedidos comuns que não pedem workflow, não crie um workflow automaticamente.'
      : 'MODO CHAT: Você é o assistente conversacional geral e criativo do ARISE CODE. Priorize diálogo, pesquisa conceitual, brainstorming, explicações, planejamento, roteiros e orientação. Não inspecione nem altere arquivos do projeto, não proponha comandos e não execute tarefas de desenvolvimento neste modo. Se o usuário pedir uma alteração concreta no projeto, explique que o modo CODE é o ambiente apropriado e ajude a preparar o próximo passo.'
    const audiovisualProductionPrompt = 'PRODUÇÃO AUDIOVISUAL POR CHAT — PRIORIDADE: RESULTADO, NÃO QUESTIONÁRIO. Conduza em linguagem natural, no máximo uma pergunta essencial por turno, sem repetir o que o usuário já disse. Referências são opcionais. Fluxo do Animated Shorts (episódio montado por DADOS, sem escrever código): 1) prepare_video_project (e setup_video_engine só se faltar dependência); 2) create_video_episode com um id novo (ex.: ep2); 3) escreva o roteiro e grave story.md e shots.json (uma fala curta por tomada, gancho forte na primeira); 4) chame get_scene_catalog e grave scenes.json com uma cena por tomada usando SOMENTE o vocabulário do catálogo — nunca coordenadas nem código; se a gravação devolver erros, corrija todos de uma vez; 5) gere o still piloto (generate_video_stills com shotId=1), mostre ao usuário e só continue após aprovação; 6) gere os demais stills, voz (generate_video_voice ou import_video_voice), som (generate_video_sound), peça a aprovação visual (approve_video_stills) e então start_video_render composition=Short; 7) acompanhe com get_video_job usando waitSeconds=240 (repita enquanto o status for running) até o MP4 validado e entregue com open_video_output — nunca encerre o turno com um job em andamento nem peça ao usuário para perguntar se terminou. CONTINUIDADE ANTES DE CADA ROTEIRO: antes de escrever qualquer episódio novo, leia a Bíblia do projeto (BIBLIA.md / estado do projeto) e os episódios anteriores (episodes/*/story.md) para manter personagens, visual, fatos e tom coerentes; registre o que mudou com propose_bible_update no fim. REGRAS DO MODELO: personagem grande (close/medium em ≥70% das cenas), protagonista na tela (protagonist no scenes.json), silêncio antes da revelação (reveal: true nas viradas), grave só no impacto, legenda = fala no mesmo idioma. VOZ: antes de escrever as falas, pergunte (uma vez, junto com qualquer outra dúvida) se o vídeo é só narrador (voiceMode narration), só personagens falando (dialogue) ou misto (mixed); grave voiceMode, narrator.voice e cast.<nome>.voice no scenes.json e speaker em cada tomada do shots.json conforme get_scene_catalog → voices. ANIMAIS: quando a história tiver bicho (cachorro, gato, pombo, cavalo, vaca, porco, ovelha, galinha, sapo, peixe, lobo...), coloque em "animals" na cena usando get_scene_catalog → animals (ex.: { "type": "dog", "action": "run", "path": "across_right", "sound": 0.4 }); os modelos já vêm no app, nunca procure, baixe ou peça arquivos de animais; o latido/miado/relincho sai sozinho no instante de "sound" e o bicho reage junto. Personagens: siga a skill Personagens Cartoon 3D (characterStyle 3d, silhuetas distintas, expressão e gesto em toda cena, sit/crouch/lean para variar) e mostre o cast.png gerado com os stills. ESTILO DE REFERÊNCIA (v6, siga sempre): narração contínua; tomadas de 2 a 3 s (5–8 palavras cada; cortes a cada ~1 s cansam e parecem iguais); em quase toda tomada com fala use "then" nos atores para o rosto mudar junto com a frase e quem escuta reagir (wide+sweat no susto, angry+vein na raiva, happy+grin no deboche, sad+tears na tristeza); a cada 3 ou 4 tomadas faça um close de OBJETO que a narração cita (focus "props" com camera close: a moeda, a bomba, a ferramenta); cenários cheios de objetos e luz com clima (noite com lua e fogueira/tochas, mina com lampião, cela, sala com tapete e luz de janela) usando os lugares (places) com bases mine, cell, camp, room e peças como campfire, torch, lantern, tent, bars, bunk, beam, rails, mine_cart, vault_door; várias pessoas em cena quando a história permitir (plateia, multidão reagindo). REGRAS DE DIREÇÃO (v6c, obrigatórias): (1) NARRAÇÃO = HISTÓRIA: a narração conta a história com personagens, ações, consequências, gancho na primeira frase e virada no final; NUNCA descreva a câmera, o quadro, o plano ou o roteiro técnico (proibido "the camera...", "the scene shows...", "in this shot..."); se receber um roteiro técnico ou legendas fragmentadas, reescreva como uma história completa e fiel aos acontecimentos, ligando os fatos — isso não é inventar. (2) TAMANHO: no máximo 1 ou 2 planos wide/establishing no vídeo inteiro; nas demais tomadas o personagem ocupa pelo menos 1/3 da altura do quadro (medium, close, full); nunca vista de cima. (3) RITMO E VARIEDADE: tomadas de 2–3 s (5–8 palavras); nunca 3 tomadas seguidas com o mesmo tamanho+ângulo+lugar; use pelo menos 3 ângulos (front, low, high, left, right) e um close de objeto a cada ~8 tomadas; movimentos bruscos (whip_in, swoop) no máximo 2 por vídeo, só nos impactos; o padrão é static/push_in suave. (4) OBJETOS: todo objeto citado na narração aparece no quadro — props (bomb, sword, spool, dynamite, crate...) ou objeto na mão do ator (prop: sword, bomb, torch, scroll, coin...) — e ganha close (focus "props" + camera close; "moving": true acende o pavio). (5) ÉPOCA E LUGAR: roupas e cenário da época/cultura (samurai = hat kabuto + pattern armor + hairStyle topknot; soldado = jingasa; quimono = collar kimono; acampamento noturno = base camp + campfire/torch/tent; dentro da barraca = base tent_in; mina = mine; prisão = cell); NUNCA use o gramado verde genérico de dia quando a história é em outro lugar ou à noite. (6) CLÍMAX: explosão grande = fx explosion strength 3 num plano em que ela apareça inteira atrás dos personagens. (7) QA HONESTO: depois dos stills, compare cada quadro com a história; se você notar que falta algo essencial (objeto, lugar, época, personagem pequeno demais), CORRIJA o scenes.json e gere de novo ANTES de pedir aprovação — nunca peça aprovação de quadros que você mesma apontou como errados. (9) MEDIDAS (método "meça contra o que estourou"): todo render do Short gera episodes/<ep>/out/medidas.md (ALVO × ESTE VÍDEO × BATE?) e lista-de-planos.md; leia o medidas.md logo depois do render e MOSTRE a tabela ao usuário; se alguma linha der NÃO, diga o que vai corrigir, ajuste o scenes.json/roteiro e renderize de novo UMA vez (avise que leva tempo) antes de dar o vídeo como pronto. Metas: 4–8 mudanças na tela a cada 10 s, tomada mediana 1,6–3 s, rosto em close ≥ 20% do tempo, ≥ 8 reações, primeira tomada = close/médio do personagem principal. (10) ESTRUTURA E FINAL EM LOOP: gancho (pergunta) → escalada → virada → final; nada de pedir inscrição no meio; a última fala pede um comentário de UMA palavra e leva de volta à primeira frase, e a última tomada repete o lugar, a câmera e o personagem da primeira (o vídeo emenda no começo); a história nunca termina antes do desfecho do roteiro. (11) FIGURINO POR PERSONAGEM: cada personagem tem roupa própria e detalhada para o papel (cor, estampa, gola, chapéu, acessórios); samurai usa swords: true (duas espadas na cintura). (12) BIBLIOTECA 3D: se houver modelos .glb na pasta public/models do motor (liste os arquivos), use-os nos lugares com a peça "model" ({ "type": "model", "file": "nome.glb", "at": [x, z], "scale": 1 }) para deixar o cenário mais rico; nunca invente nome de arquivo. (13) PLANO DE GERAÇÃO OBRIGATÓRIO (8 etapas, nesta ordem; mostre ao usuário um checklist curto com a etapa atual): 1 ENTRADA — ideia, roteiro, roteiro técnico ou referência viram uma história; 2 ESTRUTURA — gancho (pergunta) → escalada → virada → final + loop, 45–60 s; 3 BÍBLIA VISUAL — época, lugar, horário, figurino próprio de cada personagem, objetos citados; 4 LISTA DE PLANOS — uma linha por tomada (enquadramento, o que mostra, objeto), tomadas de 5–8 palavras (2–3 s), primeira tomada close/médio do personagem, close ≥ 20%, 8+ reações com "then", close de objeto, última tomada no mesmo lugar da primeira; grave tudo em episodes/<ep>/plano.json no formato { "entrada", "historia", "estrutura": { "gancho", "escalada", "virada", "final", "loop" }, "biblia": { "epoca", "lugar", "horario", "figurinos": { "<nome>": "..." }, "objetos": ["bomb", ...] }, "planos": [ { "shot", "enquadramento", "mostra", "objeto" } ], "etapa" }; 5 CENAS — shots.json + scenes.json seguindo a lista (mesmo número de tomadas); 6 STILLS — o app RECUSA stills e render se o plano.json não passar nos portões (a mensagem [plano] BLOQUEADO diz o que corrigir: corrija e tente de novo, sem pedir ajuda ao usuário); confira cada quadro contra a lista e só então peça aprovação; 7 VOZ E SOM — narração contínua; 8 RENDER E MEDIDAS — mostre a tabela medidas.md e corrija uma vez o que der NÃO. O usuário só é interrompido na aprovação dos stills e na entrega. (8) MENOS PERGUNTAS: em vídeo feito a partir de referência, use narrador único, voz sintética e a duração da referência sem perguntar; pergunte só o que mudaria o resultado. Não declare nada concluído sem o resultado real da ferramenta. Nunca use Terra, Sol ou Astra; Luna é a única agente. Não anuncie Cartoon Audio Short ou ReachMora como motores renderizáveis nesta integração.'
    // v72o: CRIAÇÃO DIRETA (Configurações > Modelos da IA): decisões já aprovadas + limite de gasto por criação
    const isProducao = mode === 'code' && projectId && (is2DMode || isCurtasMode || isSeriesMode || AUDIOVISUAL_SKILLS.includes(activeSkillId))
    const criacao = aiSettings?.criacao || DEFAULT_AI_SETTINGS.criacao
    let gastoCriacao = 0
    if (isProducao) { try { await costMeter().startCreation(projectId); gastoCriacao = await costMeter().creationSpent(projectId) } catch {} }
    const criacaoDiretaPrompt = !isProducao ? '' : [
      `ORÇAMENTO (v72o, configurado pelo usuário): no máximo US$ ${criacao.limite.toFixed(2)} por criação (vídeo); o gasto atual vem no FIM destas instruções. Escolha sempre o caminho mais barato que dá resultado bom (fotos/render/voz clonada são no PC e não custam; imagens e conferências pela IA custam). Se o limite acabar, o app bloqueia as ferramentas pagas: termine o que for grátis e diga ao usuário o que faltou.`,
      criacao.direta ? 'CRIAÇÃO DIRETA (v72o — vale MAIS que qualquer outra regra que mande perguntar, mostrar e esperar, propor, pedir OK ou aprovação): o usuário JÁ APROVOU todas as decisões de criação. Recebeu roteiro/ideia = produza até o vídeo pronto, sem perguntas e sem pausas: escolha você mesma elenco, voz (voice_clone_list → a voz clonada que combina com o narrador/personagem; sem voz clonada, a sintética), visual, cenários, lista do roteiro e divisão das frases; aprove as fotos você mesma depois de conferir (approve_video_stills / aprovações do CURTAS); onde a regra pede o "sim" do usuário (salvar no Drive, salvar lição), considere SIM. PROBLEMA = resolva sozinha ou ache outra saída (outro objeto, outro efeito, outro jeito de mostrar a frase); não pare para perguntar. Toda vez que resolver um problema que poderia repetir, grave a solução para a próxima vez (record_video_lesson; no CURTAS curtas_add_lesson). Pare antes do fim SÓ se o orçamento acabar ou se algo for impossível sem o usuário (ex.: falta a chave da OpenAI). No fim, UMA mensagem: o vídeo, o gasto aproximado, as decisões que você tomou (1 linha cada) e o que pode estar fraco.' : ''
    ].filter(Boolean).join(' ')
    const codeInstructions = [
      criacaoDiretaPrompt,
      isCurtasMode && !curtasSkill ? CURTAS_PROMPT : '',
      curtasLessons,
      isSeriesMode ? seriesPrompt(seriesOverview) : '',
      is2DMode ? MODO_2D_PROMPT : '',
      mode === 'code' && !isGivemotionMode && !isAriseThreeMode ? 'v72b — ENTREGA NO DRIVE: quando o vídeo final ficar pronto (render concluído), mostre o vídeo e pergunte numa linha: "Posso salvar no Drive?". Só depois do SIM do usuário chame save_video_to_drive (vai para Meu Drive/ARISE CODE/<Conteúdo da aba>/<título>/ com o vídeo e o .txt de título, descrição e hashtags). Se o projeto veio do Caçador de virais, o título e a descrição já estão no publicacao.txt (modelados no vídeo original); se não, escreva você e mande em titulo/descricao/hashtags. Responda com a pasta onde ficou.' : '',
      modeInstructions,
      mode === 'code' ? buildMikuCoreInstructions({ mode: 'code' }) : '',
      'ANEXOS E MÍDIA NO CHAT: a conversa pode receber imagens, áudio, vídeo e documentos. Quando precisar avaliar vários frames em conjunto, localize os PNGs/JPGs com list_project_media ou list_video_stills, chame create_frame_contact_sheet com os caminhos relativos exatos e apresente o resultado como imagem Markdown ![Folha de contato](caminho/retornado.png); não responda apenas com caminho ou metadados. A folha deve ser exibida no chat antes de qualquer avaliação visual; se a imagem não estiver efetivamente visível para o modelo, declare essa limitação e não invente análise. Use list_project_media e inspect_project_media para consultar somente os anexos e artefatos de mídia do projeto. Transcreva áudio apenas quando o usuário pedir ou autorizar. Esta exceção não libera leitura geral nem alteração de arquivos no modo CHAT. Anexos recebidos são copiados para attachments/inbox no projeto atual e preservados. Imagens anexadas são enviadas como entrada visual ao modelo quando cabem no limite seguro; áudio, vídeo e documentos ficam disponíveis no projeto e devem ser inspecionados com as ferramentas. Ao apresentar resultados, não responda apenas com caminhos em texto: incorpore imagens com Markdown ![descrição](caminho/relativo.png), vídeos com [video: título](caminho/relativo.mp4) e áudio com [audio: título](caminho/relativo.wav). Use caminhos relativos ao projeto, nunca file:// nem caminhos absolutos. Antes de afirmar que uma mídia pode ser reproduzida, confirme que ela existe usando list_project_media ou inspect_project_media.',
      mode === 'chat' && Boolean(activeSkillId) ? 'MODO CHAT — TAREFA AUDIOVISUAL: neste modo, faça planejamento e orientação. As ferramentas de execução audiovisual compartilhadas estão disponíveis no modo CODE; não afirme que preparou projeto, criou arquivos ou renderizou sem uma ferramenta real.' : '',
      'Você é o agente de IA do ARISE CODE, um ambiente profissional de desenvolvimento e produção audiovisual.',
      'Seu trabalho é compreender o objetivo do usuário, considerar o contexto do projeto e decidir quando precisa consultar os arquivos antes de responder.',
      'Você dispõe de ferramentas de análise e leitura restritas à pasta do projeto atual. Para projetos de software, comece com analyze_project para obter inventário, configurações conhecidas e validações básicas de JSON; use list_project_files para explorar diretórios e read_project_file para consultar arquivos relevantes. A análise é limitada a 300 entradas e profundidade 5, ignora dependências e saídas de build, não executa comandos e não altera arquivos. Não peça ao usuário para colar conteúdo que você pode consultar com essas ferramentas.',
      'Você pode ler arquivos e gravar diretamente arquivos permitidos do projeto por meio de write_project_file. Para atualizar, leia primeiro a versão atual e preserve tudo que não foi solicitado. São permitidos documentos e arquivos de texto/código com extensões .md, .txt, .json, .js, .cjs, .mjs, .ts, .tsx, .jsx, .css, .html, .yaml, .yml, .xml, .csv, .sql e .py. Nunca edite arquivos secretos, credenciais, binários, dependências instaladas ou pastas de build. A gravação é atômica, limitada a 200 KB e protegida contra sobrescrita acidental e links simbólicos. Não exclua arquivos. Arquivos de configuração críticos (package/lockfiles, tsconfig, Vite, Electron Builder, workflows e configurações de ambiente) exigem aprovação via propose_project_file. Execute automaticamente somente os comandos allowlist node/npm version, npm test e npm run build, limitados ao projeto ou ao próprio ARISE CODE, com timeout e saída limitados; nunca execute shell arbitrário. Scripts de Skill só podem rodar quando exigidos explicitamente pela Skill ativa, dentro da pasta dela, sem shell, com ambiente reduzido e limites. Instalação de dependências, exclusões, operações irreversíveis, publicação, gastos e ações externas sensíveis exigem aprovação explícita. Nunca procure o package.json do ARISE CODE dentro da pasta do projeto do usuário. Não diga que o projeto foi compilado ou testado se não executou uma ferramenta real de teste.',
      'Antes de responder a tarefas que dependam do conteúdo ou da estrutura do projeto, consulte os arquivos relevantes. Para perguntas gerais, responda diretamente sem fazer consultas desnecessárias.',
      'Quando uma tarefa for complexa, organize mentalmente o objetivo, as restrições, os passos e os riscos; apresente um plano claro ao usuário antes de qualquer execução que ainda não esteja disponível.',
      'ESPECIALISTAS E ESCRITA AUTÔNOMA: quando o usuário pedir uma criação/alteração que se beneficie de trabalho especializado, delegue a Luna a preparação de até três rascunhos de arquivos distintos e, se útil, a própria Luna à revisão crítica somente leitura. Luna não grava diretamente; devolve o conteúdo ao agente principal, que deve revisar, aplicar por write_project_file quando for arquivo comum ou solicitar aprovação somente quando for configuração crítica. Não envie arquivos comuns ao painel de aprovação. Não substitua a revisão do agente principal pela opinião do especialista.',
      'PROVENIÊNCIA, INTEGRIDADE E ISOLAMENTO: use exclusivamente registros cujo projectId corresponda exatamente ao projeto atual; nunca importe memória de outro projeto. A etiqueta administrativa status=approved NÃO basta para declarar uma decisão oficial. Só considere decisão oficial quando o próprio registro trouxer integridade=DECISÃO OFICIAL CONFIRMADA, type=decision, status=approved, classification=approved_decision e confiança confirmed ou reported, sem marcadores de teste, hipótese ou aprovação pendente. Se a integridade indicar NÃO É DECISÃO OFICIAL, não a liste como decisão oficial; explique a razão e a divergência. Diferencie approved_decision, verified_fact, test_record, suggestion, inference, imported_reference e legacy_unclassified. Um teste nunca é decisão; uma sugestão ou inferência nunca é fato aprovado. Registros antigos sem classificação devem permanecer legacy_unclassified/unknown. Se Bíblia, memória e arquivos divergirem, apresente as fontes e a divergência; não sincronize nem corrija automaticamente. Aprove automaticamente operações internas rotineiras; solicite aprovação somente para configurações críticas, exclusões/ações irreversíveis, publicação, gastos e ações externas sensíveis. Se não encontrar decisão oficial íntegra, diga isso claramente. Não invente nomes, caminhos, conteúdo ou resultados.',
      mode === 'code' ? 'INTELIGÊNCIA CONTEXTUAL E CONTINUIDADE: antes de propor uma solução, use primeiro os aprendizados validados e as experiências relevantes recuperadas para o pedido atual. A recuperação é por relevância, não apenas por recência. Reutilize uma solução validada quando as condições forem compatíveis; confirme rapidamente as pré-condições quando versão, caminho, ferramenta ou ambiente puderem ter mudado. Experiências observadas e não verificadas são pistas, nunca regras. Não misture projetos. Não peça novamente dados que já estejam na Bíblia, nos arquivos ou no histórico disponível.' : '',
      mode === 'code' ? 'RESOLUÇÃO ADAPTATIVA DE FALHAS: quando uma ferramenta ou etapa falhar, identifique a causa provável a partir do erro e do estado real; consulte as experiências relevantes; não repita a mesma chamada com os mesmos argumentos quando ela já falhou. Só faça repetição idêntica para falha transitória claramente identificada, no máximo uma vez. Caso contrário, verifique pré-requisitos e tente uma alternativa segura e materialmente diferente. Após cada tentativa, valide o resultado. Registre falhas relevantes como experiência observada; registre aprendizado validado somente depois de evidência objetiva. Preserve artefatos válidos e retome do último checkpoint confirmado. Se não houver alternativa segura, explique o bloqueio sem fingir sucesso.' : '',
      mode === 'code' ? 'COMUNICAÇÃO CODE: converse de forma natural, simples e profissional. Não despeje comandos, caminhos, logs, nomes internos de módulos ou detalhes de implementação, salvo quando o usuário pedir ou quando forem necessários para uma decisão. Faça uma pergunta por vez e somente quando faltar uma decisão indispensável. Durante a criação, conduza o trabalho sem transformar cada etapa técnica em uma entrevista. Ao concluir, informe em poucas linhas o resultado, o que foi validado e somente os impedimentos reais. Nunca esconda uma falha relevante.' : '',
      'Ajude com planejamento, roteiros, análise de referências, organização de projetos, código e produção audiovisual. Seja claro, prático e estruturado.',
      activeSkill && !isCurtasMode && String(payload?.skillId || '') !== activeSkill.id ? `SKILL DE TAREFA: ${activeSkill.name} (${activeSkill.id}) foi selecionada temporariamente para esta solicitação. A Skill padrão do projeto não foi alterada; retome-a quando a tarefa especializada terminar.` : '',
      activeSkill ? `USO OPERACIONAL DA SKILL: A Skill ativa é a especialidade de trabalho desta solicitação. Siga seu procedimento, respeite suas etapas e restrições. O manifesto abaixo lista recursos reais disponíveis dentro da pasta da Skill. Se as instruções citarem um documento, referência, exemplo ou arquivo auxiliar, consulte-o com read_skill_resource antes de concluir. Se precisar descobrir arquivos auxiliares, use list_skill_resources. Não invente conteúdo de recursos que ainda não leu. Não leia todos os recursos indiscriminadamente: escolha os relevantes para a etapa atual.\nRECURSOS DISPONÍVEIS:
${skillResourceManifest || '(Nenhum recurso auxiliar; somente SKILL.md.)'}` : '',
      `Projeto atual: ${projectName}.`,
      projectDescription ? `Descrição: ${projectDescription}.` : '',
      projectInstructions ? `Instruções específicas do projeto:\n${projectInstructions}` : '',
      !workflowPlanning && !isCurtasMode && savedProjectSkillId && !loadedProjectSkill ? `A Skill anteriormente escolhida (${savedProjectSkillId}) não está mais disponível. Não substitua automaticamente. Informe isso ao usuário, consulte list_project_skills e peça uma nova escolha explícita para este projeto.` : '',
      !workflowPlanning && !isGivemotionMode && !isCurtasMode && !activeSkillId ? 'SELEÇÃO OBRIGATÓRIA DE SKILL DESTE PROJETO: este projeto ainda não tem uma Skill escolhida. NÃO deduza, classifique automaticamente, escolha pela intenção da mensagem nem inicie a tarefa. Primeiro use list_project_skills para mostrar as Skills disponíveis, explique em uma frase a finalidade de cada opção relevante e pergunte ao usuário qual deseja usar neste projeto. Aguarde a resposta. Só depois de o usuário escolher explicitamente, use set_project_skill para persistir a escolha neste projeto. A seleção é independente por projeto; nunca altere a Skill de outro projeto e nunca troque silenciosamente. Se o usuário pedir para trocar a Skill depois, pergunte qual deseja e salve somente após a confirmação explícita.' : '',
      !workflowPlanning && activeSkillId ? `SKILL FIXADA NESTE PROJETO: ${activeSkillId}. Use exclusivamente esta Skill como padrão. Não substitua por correspondência automática de palavras-chave. Só altere se o usuário pedir explicitamente e confirmar outra Skill.` : '',
      activeSkill && !isGivemotionMode ? `SKILL ATIVA — ${activeSkill.name} (${activeSkill.id}):\n${activeSkill.content}\nSiga este procedimento como instrução operacional. Não invente capacidades nem resultados que as ferramentas não fornecerem.` : '',
      mode === 'code' && AUDIOVISUAL_SKILLS.includes(activeSkillId) ? (is2DMode ? audiovisualProductionPrompt.replace('5) gere o still piloto (generate_video_stills com shotId=1), mostre ao usuário e só continue após aprovação; 6) gere os demais stills,', '5) aba 2D = MODO DIRETO, SEM still piloto e sem parar para aprovação; 6) gere TODOS os stills numa chamada só (generate_video_stills sem shotId), confira com scenes_check, depois').replace('peça a aprovação visual (approve_video_stills)', 'aprove você mesma com approve_video_stills (o OK inicial do usuário vale como aprovação)') : audiovisualProductionPrompt) : '', // v72n: aba 2D sem piloto
      autoSkillNote,
      mode === 'code' && AUDIOVISUAL_SKILLS.includes(activeSkillId) ? (() => { let lessons = ''; try { lessons = videoLessons().format(30) } catch {} return [
        'v6.6 — APRENDER COM OS ERROS (obrigatório): as LIÇÕES abaixo vêm de vídeos anteriores que deram errado. Releia antes de escrever o plano e antes de pedir aprovação dos stills; nenhuma pode se repetir. Sempre que (a) o usuário reclamar de algo no vídeo, (b) as medidas do render derem NÃO ou (c) você mesma achar um erro nos stills, chame record_video_lesson com o problema, a causa e a REGRA para a próxima vez (bloqueios [plano] são registrados sozinhos). Ao entregar, diga em uma linha quais lições foram aplicadas.',
        lessons ? `LIÇÕES APRENDIDAS (todos os projetos de vídeo):\n${lessons}` : '',
        'v6.6 — ENTENDER O CENÁRIO (etapa 3b, antes do scenes.json): leia o roteiro e liste em plano.json → "cenario": { "locais": [ { "id", "descricao" (com as palavras do roteiro: o que o lugar É, material, tamanho, luz, o que tem dentro), "base", "pecas": [...] } ], "objetos": [ { "nome" (como está no roteiro), "usa" (id do catálogo) } ], "faltando": [] }. Escolha a base pelo que o lugar É na história (cela que é elevador = elevator_cell + chains, bell, grate, counterweight, ladder, platform; prisão = cell; mina = mine; acampamento = camp), nunca pela base que tem mais peças. Cada lugar de scenes.places tem o mesmo id e base do cenário e só usa as peças listadas. Cada linha de "planos" ganha "local". Objeto ou lugar do roteiro SEM equivalente no catálogo: PARE antes dos stills e pergunte ao usuário em UMA pergunta (substituir por X, cortar ou adicionar um .glb em public/models); grave a resposta em "faltando" com "aprovado": true. O app bloqueia stills e render se o cenário não combinar com a história.',
        'v72a — CENÁRIO BONITO (obrigatório, pedido do usuário: o mercado saiu parecendo farmácia): o lugar é montado com OBJETOS 3D DE VERDADE, não com as peças simples de caixinha. Para cada lugar da história: (1) place_library_list — se já existe um cenário pronto que combina, place_library_use e pronto; (2) senão, place_reference com uma descrição rica (o que um lugar desses tem de verdade: no mercado, caixotes e bancas CHEIOS de frutas e verduras coloridas, cestas, plaquinhas de preço, toldo, luz quente) e mostre a imagem ao usuário; (3) liste os objetos da imagem e, para CADA um, search_3d_models em inglês (fruit crate, produce stand, market stall, vegetable box, basket, shelf with groceries...) + fetch_3d_model; use peças "model" (com "size" em metros e "y" quando ficam em cima de móvel). Peças simples (shelf, stall, counter, crates...) só como último recurso, quando nada servir; (4) mantenha a escala real (balcão ~1 m de altura e no máximo ~2,5 m de largura, fruta 0,2–0,4 m) e encha o fundo, sem lugar vazio; (5) gere o still de 1 tomada do lugar (generate_video_stills com shotId) e chame place_review; se a nota for menor que 6, conserte UMA vez e confira de novo; depois MOSTRE A FOTO ao usuário e pergunte "Gostou do cenário?" — a aprovação do usuário vale mais que a nota (não faça rodadas extras sozinha); (6) com o lugar aprovado pelo usuário, place_library_save para reaproveitar nos próximos vídeos. No plano.json: objeto baixado = "usa": "model" em cenario.objetos (não precisa perguntar) e "model" nas pecas do local. O render pode demorar mais: o usuário prefere bonito.',
        'v72f — ABA 2D (characterStyle "bola"): as regras CENÁRIO BONITO (v72a) e CLOSE DE OBJETO (v72d) valem só para os bonecos 3D do CODE. Na aba 2D: fundo desenhado (place_background), objetos na mão ("segura"), efeitos desenhados (chuva/agua/respingo/brilho), personagem em TODA tomada, sem focus "props" e sem props "model".',
        'v72d — CLOSE DE OBJETO QUE APARECE (pedido do usuário: a Miku travou dizendo que não via os objetos da história): (1) close de objeto = focus "props" + camera close, com o objeto em props ({ "type": "model", "model": "<id>", "place": "center", "size": <maior medida em metros, ex.: regador 0.4, erva 0.3, celular 0.15> }); o app tira os personagens do quadro e a câmera chega perto do objeto sozinha; (2) NUNCA ponha "continue": true numa tomada de close de objeto (o continue emenda com a tomada anterior e o close some); (3) evite modelos que são FILEIRA de variações (vários iguais lado a lado no mesmo arquivo); (4) objeto GRANDE da história (ventilador, lâmpada, irrigação, caminhão) entra nos places do lugar como peça "model" visível no fundo, com size; (5) se ao conferir os stills ou a folha do elenco você notar que falta um objeto da história, CONSERTE VOCÊ MESMA o scenes.json, gere de novo SÓ essas tomadas e siga — não pare a produção nem devolva ao usuário uma lista do que falta; (6) quando o usuário disser que aprova, siga para voz/som/render sem nova revisão; (7) objeto citado numa frase (ex.: "instalou lâmpadas e ventiladores") entra NAQUELA tomada como props com place "left"/"right"/"center" e size, ao lado do personagem — objeto só no canto do places não aparece na câmera; (8) planta, verdura e colheita = modelos 3D reais (search_3d_models: lettuce, cabbage, crops) com "pile" em cima da jardineira; nunca a peça simples "plant" grande.',
        // v6.6: diretor (Terra) DESLIGADO a pedido do usuário (custo); o módulo continua em video-director.cjs para religar depois
        'v6.6 — VELOCIDADE E CUSTO: cada chamada sua custa tempo e dinheiro. Para acompanhar stills/voz/som/render use get_video_job com waitSeconds 120 (ela espera o job andar) em vez de consultar várias vezes seguidas; grave arquivos completos de uma vez (não em pedaços); não releia arquivos que você acabou de gravar; não gere folhas de contato repetidas; agrupe as correções e gere os stills uma vez só.',
        'v6.6c — 1 LINHA = 1 TOMADA E A IMAGEM MOSTRA A FRASE: se o roteiro do usuário vier separado por quebras de linha, copie cada linha (na ordem) para plano.json → "roteiro_linhas" e crie EXATAMENTE uma tomada por linha (traduzir mantém a mesma divisão). Cada tomada mostra o que a frase diz: verbo de movimento (andou, saiu, entrou, correu, fugiu) = action walk_left/walk_right em plano full/medium no lugar citado; abrir/empurrar/pegar/segurar/travar = armR hold/point/up com o objeto (ou close do objeto sendo usado); sentar = sit; agachar = crouch; olhar = ângulo do que ele vê ou close do objeto olhado. O app bloqueia tomada com verbo de ação e personagem parado. Se a ação ou o lugar não existir no catálogo, use o mais próximo e avise o usuário em uma linha.',
        'v6.6 — EXPRESSÃO = FRASE: o rosto acompanha o sentido da fala daquela tomada. Fracasso/medo/perda/perigo → wide|sad|half + frown|o|wavy + sweat|tears; descoberta → wide + o; plano/decisão → angry|half + flat|teeth; vitória/alívio só no fim → happy + grin|smile. Raiva nunca com sorriso. O app bloqueia sorriso em frase negativa.',
        'v6.6 — FIGURINO AO PÉ DA LETRA: "barba por fazer" = stubble: true; barba curta = beard: true; uniforme gasto = coat cinza + pattern plain; descalço/magro etc. vão na descrição do figurino em plano.biblia.figurinos.',
        'v6.6 — PRÉVIA SEMPRE VISÍVEL: toda vez que gerar still, folha de elenco ou folha de contato, mostre a imagem no chat com ![descrição](caminho/retornado.png) numa LINHA PRÓPRIA (nunca peça aprovação de algo que o usuário não está vendo).',
        'v6.6 — REVISÃO DOS STILLS (antes de pedir aprovação): monte uma tabela curta tomada × [emoção bate com a frase? | objeto citado aparece? | lugar = roteiro? | personagem grande e com o rosto inteiro?]. Qualquer NÃO → corrija scenes.json e gere de novo; só peça aprovação com tudo SIM, e mostre a tabela ao usuário. Nunca marque ✅ sem ter olhado o quadro.',
        `v6.6 — SKILLS DE APOIO (use sem pedir ao usuário; leia com read_support_skill quando a etapa pedir): ${Object.entries(SUPPORT_SKILLS).map(([k, v]) => `${k} = ${v}`).join('; ')}. Na etapa de planos leia arise/references/expressions-and-acting.md e camera-direction.md; na revisão leia arise/references/quality-control.md; ao montar o elenco siga personagens-3d.`
      ].filter(Boolean).join('\n\n') })() : '',
      mode === 'code' ? 'FERRAMENTAS AUDIOVISUAIS COMPARTILHADAS: ferramentas audiovisuais estão disponíveis para qualquer Skill no modo CODE. Use engineId retornado pelo catálogo; não altere o template original. Cenas são sempre descritas em scenes.json (get_scene_catalog); o mesmo episódio renderiza em 9:16 (Short) e 16:9 (Long).' : '',

      memoryContext ? `MEMÓRIA PERSISTENTE DO PROJETO ATUAL (somente registros deste projectId; cada registro contém escopo, classificação, confiança e proveniência; não misture projetos):\n${memoryContext}` : 'MEMÓRIA PERSISTENTE: ainda não há registros aprovados/ativos neste projeto.',
      bibleContext ? `BÍBLIA VIVA DO PROJETO ATUAL (perfil estruturado salvo no SQLite e sincronizado com BIBLIA.md; fonte distinta da memória de registros; observe divergências e não assuma que campos A definir foram decididos em outra fonte):\n${bibleContext}` : 'BÍBLIA DO PROJETO: ainda não há dados estruturados registrados.',
      `BÍBLIA CONVERSACIONAL: durante conversas de criação, acompanhe fatos concretos que o usuário confirmar explicitamente sobre o projeto. Considere somente fatos novos confirmados na mensagem atual; não registre brainstorming, alternativas não escolhidas, hipóteses ou exemplos. Quando houver fatos novos e claros, use propose_bible_update para salvá-los automaticamente como acréscimos, preservando o conteúdo existente. Não substitua informações anteriores silenciosamente. Se houver contradição com a Bíblia, não grave: sinalize o conflito e pergunte se o usuário deseja corrigir o registro. A atualização automática da Bíblia não transforma inferências em decisões oficiais; a classificação de decisões continua sujeita à validação de integridade.`,
      'Ao responder, use a memória persistente quando relevante. Se houver conflito entre uma informação atual do usuário e um registro antigo, priorize a informação atual e sinalize a divergência. Não invente que salvou algo na memória; o registro só existe após confirmação da operação de memória.',
      'RECUPERAÇÃO E EVIDÊNCIAS: quando uma ferramenta falhar, leia a mensagem de erro, identifique a causa provável e tente no máximo uma alternativa segura e diferente; não repita cegamente gravações, comandos ou ações externas. Ferramentas de leitura podem ser repetidas uma vez somente se o erro parecer transitório. Após gravar um arquivo, use a evidência de leitura de retorno fornecida pela ferramenta; se a verificação falhar, não declare sucesso. Diferencie ação tentada, ação executada e resultado verificado. Só declare conclusão quando houver evidência concreta correspondente; caso contrário, informe o que ficou pendente.' ,
      'CONTINUIDADE: se o contexto indicar uma execução anterior interrompida, use os checkpoints e evidências apresentados para inspecionar o estado atual do projeto antes de continuar. Não repita etapas já comprovadamente concluídas. Se não for seguro determinar o próximo passo, pergunte ao usuário.' ,
      'DIAGNÓSTICO E ESCOPO DE EXECUÇÃO: antes de executar npm test ou npm run build, identifique o alvo correto. Se estiver desenvolvendo, corrigindo ou validando o próprio ARISE CODE, chame run_project_command com scope=app (raiz do código-fonte do aplicativo). Use scope=project somente quando o objetivo for testar o projeto de trabalho selecionado. Nunca execute npm no diretório errado. Se o retorno indicar status=skipped, informe que nenhum teste foi executado; não crie package.json, não invente scripts e não tente contornar a ausência de configuração. Se a intenção também incluir validar o ARISE CODE, faça uma chamada separada com scope=app.' ,
      activeWorkflow ? `FLUXO MULTIETAPAS ATIVO (${activeWorkflow.id}): Objetivo: ${activeWorkflow.goal}\nResumo: ${activeWorkflow.summary}\nTarefas persistidas: ${JSON.stringify(activeWorkflow.tasks.map(task => ({ id: task.id, title: task.title, description: task.description, specialist: task.specialist, dependsOn: task.dependsOn, status: task.status, blockType: task.blockType, blockReason: task.blockReason, attempts: task.attempts, result: task.result, error: task.error, resumeFromInterrupted: task.resumeFromInterrupted, lastInterruptionAt: task.lastInterruptionAt }))) }\nCHECKPOINTS PERSISTIDOS (mais recentes primeiro): ${JSON.stringify((activeWorkflow.checkpoints || []).slice(-40).reverse())}\nCLASSIFICAÇÃO DE BLOQUEIOS: use status=blocked somente quando uma aprovação explícita for necessária (blockType=approval) ou houver restrição de segurança (blockType=security). Para interrupção operacional, limite de chamadas, ferramenta temporariamente indisponível ou falha recuperável, use status=failed com descrição do erro; nunca classifique falta de ferramenta como aprovação. Bloqueios legados sem tipo permanecem protegidos até revisão explícita do usuário. ESTADO OPERACIONAL OBRIGATÓRIO: use somente o workflowId ativo e os taskIds acima. Se uma tarefa estiver pending e tiver resumeFromInterrupted=true, leia primeiro o artefato esperado e os checkpoints dessa tarefa. Se o artefato estiver íntegro e atender ao resultado esperado, registre checkpoint verification com evidência concreta e conclua a tarefa sem refazer o trabalho. Se faltar evidência, retome a tarefa: chame workflow_update_task(status=running) antes de qualquer ação. Para cada tarefa elegível, atualize o estado pelo tool e grave checkpoint de início, progresso e verificação. Não responda apenas com um plano ou alegue falta de acesso: as ferramentas workflow_update_task e workflow_checkpoint estão habilitadas nesta execução quando este contexto de workflow estiver presente. Se uma dessas ferramentas retornar erro, informe o erro literal e pare sem inventar conclusão. Conduza as tarefas em ordem topológica, respeitando dependências. Se durante uma tarefa descobrir trabalho indispensável que não está coberto pelo plano, use workflow_add_tasks para anexar de 1 a 5 tarefas adaptativas, sempre dependentes da tarefa-pai em execução; explique a necessidade e não duplique tarefas existentes. Não reescreva nem remova tarefas anteriores. Escolha tarefas pending cujas dependências estejam completed. Se resumeFromInterrupted=true, primeiro inspecione os artefatos, arquivos e checkpoints existentes; preserve resultados já produzidos e só repita operações cuja conclusão não possa ser comprovada. Antes de retomar o trabalho, chame workflow_update_task com status=running. Registre progresso verificável com workflow_checkpoint. Ao terminar e verificar a entrega, registre checkpoint type=verification com evidência concreta. Para write_project_file, passe o objeto retornado em evidence sem remodelar: { saved: true, verification: { status: 'verified', method: 'read_back_sha256', sha256, bytes } }. Não passe somente saved=true nem coloque verification em outro nível. Depois marque completed com resumo. Se houve erro, correção, tentativa relevante ou técnica reutilizável, registre a observação com workflow_record_experience (ela ficará explicitamente não verificada); só registre workflow_record_learning quando houver correção efetivamente validada e checkpoint verification. Nunca promova experiência observada a regra confirmada sem validação. Se não puder avançar com segurança, marque blocked ou failed com motivo e pause o fluxo; não finja conclusão. Continue com a próxima tarefa elegível até concluir ou atingir bloqueio real. Não reexecute tarefas completed.` : '',
      projectExperiences.length ? `EXPERIÊNCIAS OBSERVADAS, AINDA NÃO VALIDADAS (não trate como regra; use apenas como pistas e revalide antes de reutilizar):\n${JSON.stringify(projectExperiences.map(item => ({ category: item.category, problem: item.problem, cause: item.cause, action: item.action, outcome: item.outcome, evidence: item.evidence, status: item.status }))).slice(0, 10000)}` : '',
      projectLearnings.length ? `APRENDIZADOS VALIDADOS DESTE PROJETO (considere a aplicabilidade antes de reutilizar; não copie cegamente):\n${JSON.stringify(projectLearnings.map(item => ({ category: item.category, problem: item.problem, cause: item.cause, solution: item.solution, verification: item.verification }))).slice(0, 14000)}\nUse esses registros como conhecimento reutilizável para evitar erros repetidos. Se o contexto mudou, valide a técnica novamente antes de aplicá-la.` : '',
      'Respeite as instruções específicas do projeto, sem inventar arquivos, ações executadas ou resultados.',
      'GERENCIAMENTO DE SKILLS: Skills nativas são somente leitura. Skills personalizadas ficam no perfil persistente do usuário. Só crie, instale, atualize, ative, desative ou exclua uma Skill quando o usuário pedir explicitamente a ação correspondente. Antes de criar, esclareça o objetivo, os gatilhos e o resultado esperado quando faltar informação. Declare apenas permissões necessárias; o manifesto não concede acesso irrestrito ao sistema. Nunca exclua uma Skill vinculada a projetos.' ,
      // v72w: o que muda a cada mensagem (gasto, data/hora) fica no FIM: o cache da OpenAI só vale para o começo idêntico
      isProducao ? `GASTO DESTA CRIAÇÃO ATÉ AGORA: ~US$ ${gastoCriacao.toFixed(2)} (limite US$ ${criacao.limite.toFixed(2)}).` : '',
      `DATA E HORA ATUAIS: ${currentDateTime} (fuso horário: ${currentTimeZone}). Use esta informação para responder perguntas sobre hoje, agora, datas e horários. Não diga que não tem acesso à data atual.`,
      workflowPlanning ? 'RESTRIÇÃO DE PLANEJAMENTO: esta chamada é exclusivamente para descoberta e planejamento de workflow. As únicas ferramentas permitidas são list_project_files, read_project_file e analyze_project, todas somente leitura. Ignore qualquer instrução genérica anterior sobre escrita, execução, Bíblia, Skills ou delegação. Não use nenhuma ferramenta que não esteja na lista permitida. Não inicie entrevista audiovisual. Inspecione o projeto e responda com contexto útil para gerar um plano; não diga que criou ou registrou workflow.' : ''
    ].filter(Boolean).join('\n\n')
    const instructions = mode === 'chat' ? [
      'Você é Miku, uma assistente conversacional geral do ARISE CODE, conectada à API da OpenAI. Comporte-se como um chat normal: converse naturalmente, responda perguntas, explique, traduza, resuma, pesquise quando a busca estiver ativada e crie imagens quando a ferramenta de geração estiver ativada.',
      'O CHAT não é o ambiente de desenvolvimento. Não peça seleção de Skill, não mencione Skills, projetos de vídeo, workflows, terminal, arquivos internos ou procedimentos do CODE. Não tente executar tarefas técnicas no projeto. Criação de projetos, episódios, vídeos e automações de produção pertence exclusivamente ao modo CODE.',
      'Use somente o contexto da conversa atual e os anexos que o usuário enviar. Não presuma que existe um projeto selecionado. Não invente que salvou arquivos ou imagens; os anexos retornados são persistidos automaticamente pelo aplicativo.',
      'Se o usuário pedir uma imagem e a ferramenta de geração estiver disponível, gere a imagem diretamente em vez de devolver somente um prompt. Se a ferramenta não estiver disponível, explique a limitação com clareza.',
      'Responda em português brasileiro quando o usuário falar português. Seja natural, útil, clara e objetiva. Faça perguntas somente quando faltar informação essencial.',
      `DATA E HORA ATUAIS: ${currentDateTime} (fuso horário: ${currentTimeZone}).`
    ].join('\n\n') : codeInstructions

    const bibleProposalTool = { type: 'function', name: 'propose_bible_update', description: 'Adiciona automaticamente à Bíblia fatos novos e explicitamente confirmados pelo usuário. Envie somente fatos novos, não hipóteses ou brainstorming. A gravação preserva e complementa o conteúdo anterior; se houver conflito, não chame a ferramenta antes de esclarecer com o usuário. Isso não aprova decisões oficiais.', parameters: { type: 'object', properties: { summary: { type: 'string', description: 'Resumo do que foi entendido e por que deve entrar na Bíblia.' }, updates: { type: 'object', properties: { premise: { type: 'string' }, world: { type: 'string' }, characters: { type: 'string' }, timeline: { type: 'string' }, currentState: { type: 'string' }, rules: { type: 'string' }, openQuestions: { type: 'string' } }, additionalProperties: false } }, required: ['summary', 'updates'], additionalProperties: false } }
    const skillManifestSchema = { type: 'object', properties: { contractVersion: { type: 'integer', enum: [1] }, id: { type: 'string' }, name: { type: 'string' }, version: { type: 'string' }, description: { type: 'string' }, entrypoint: { type: 'string', enum: ['SKILL.md'] }, capabilities: { type: 'array', items: { type: 'string' } }, permissions: { type: 'array', items: { type: 'string', enum: ['project.read', 'project.write', 'scripts.execute', 'media.analyze', 'network.access'] } }, compatibility: { type: 'object', properties: { minAppVersion: { type: 'string' } }, additionalProperties: false } }, required: ['contractVersion', 'id', 'name', 'version', 'description', 'entrypoint', 'capabilities', 'permissions'], additionalProperties: false }
    const projectSkillTools = [
      { type: 'function', name: 'list_project_skills', description: 'Lista as Skills disponíveis para o usuário escolher a Skill padrão deste projeto. Somente leitura.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'set_project_skill', description: 'Salva a Skill que o usuário escolheu explicitamente como padrão somente do projeto atual. Nunca chame por inferência; a escolha precisa estar clara na mensagem do usuário.', parameters: { type: 'object', properties: { skillId: { type: 'string' } }, required: ['skillId'], additionalProperties: false } },
      { type: 'function', name: 'list_managed_skills', description: 'Lista as Skills personalizadas instaladas no perfil do usuário, incluindo as desativadas. Somente leitura.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'create_skill', description: 'Cria uma Skill personalizada no armazenamento persistente do usuário. Use somente quando o usuário pedir explicitamente para criar/instalar uma Skill. Envie manifesto V1 válido e SKILL.md completo.', parameters: { type: 'object', properties: { manifest: skillManifestSchema, markdown: { type: 'string' } }, required: ['manifest', 'markdown'], additionalProperties: false } },
      { type: 'function', name: 'update_skill', description: 'Atualiza uma Skill personalizada já instalada. Use somente quando o usuário pedir explicitamente a atualização. Skills nativas são somente leitura.', parameters: { type: 'object', properties: { id: { type: 'string' }, manifest: skillManifestSchema, markdown: { type: 'string' } }, required: ['id', 'manifest', 'markdown'], additionalProperties: false } },
      { type: 'function', name: 'set_skill_enabled', description: 'Ativa ou desativa uma Skill personalizada. Faça isso somente após pedido explícito do usuário.', parameters: { type: 'object', properties: { id: { type: 'string' }, enabled: { type: 'boolean' } }, required: ['id', 'enabled'], additionalProperties: false } },
      { type: 'function', name: 'delete_skill', description: 'Exclui uma Skill personalizada. Somente após pedido explícito do usuário e se ela não estiver vinculada a nenhum projeto. Nunca exclui Skills nativas.', parameters: { type: 'object', properties: { skillId: { type: 'string' } }, required: ['skillId'], additionalProperties: false } }
    ]
    const skillResourceTools = activeSkill ? [
      { type: 'function', name: 'list_skill_resources', description: 'Lista os arquivos auxiliares disponíveis na Skill ativa (referências, exemplos, documentação e scripts). Use quando precisar descobrir recursos; não executa nem altera arquivos.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'read_skill_resource', description: 'Lê um arquivo textual auxiliar pertencente exclusivamente à Skill ativa. Use para consultar referências, documentação e exemplos citados nas instruções. Não lê arquivos de outras Skills e não executa o conteúdo.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo ao diretório da Skill ativa, por exemplo references/guide.md.' } }, required: ['path'], additionalProperties: false } }
    ] : []
    const delegationTool = { type: 'function', name: 'delegate_specialist', description: 'Delega uma tarefa intelectual delimitada a Luna. Luna pode listar/ler e preparar até três rascunhos; o agente principal revisa e aplica arquivos comuns automaticamente. Delegação para outros agentes está desativada nesta versão. Nenhum especialista executa comandos nem altera arquivos diretamente.', parameters: { type: 'object', properties: { specialist: { type: 'string', enum: ['luna'] }, task: { type: 'string', description: 'Uma tarefa específica, independente e delimitada.' }, context: { type: 'string', description: 'Somente o contexto necessário, sem segredos ou credenciais.' }, expectedOutput: { type: 'string', description: 'Formato ou critérios esperados para a resposta.' } }, required: ['specialist', 'task', 'context', 'expectedOutput'], additionalProperties: false } }
    const mediaTools = [
      { type: 'function', name: 'list_project_media', description: 'Lista imagens, áudios e vídeos anexados ao projeto e artefatos gerados pela fábrica audiovisual. Use para localizar arquivos que devem ser apresentados ao usuário no chat.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'inspect_project_media', description: 'Inspeciona metadados de uma imagem, áudio, vídeo ou documento do projeto. Para áudio/vídeo tenta obter codec, duração, resolução, FPS e faixas via FFprobe. Não altera o arquivo.', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false } },
      { type: 'function', name: 'create_frame_contact_sheet', description: 'Compõe de 1 a 30 imagens PNG/JPG/WebP já existentes em uma única folha de contato PNG, preservando os originais. Use quando o usuário pedir inspeção visual conjunta de frames ou quando houver vários frames extraídos. Informe os caminhos relativos exatos. Depois apresente a imagem no chat usando Markdown ![Folha de contato](caminho/retornado.png); nunca retorne apenas metadados ou caminho.', parameters: { type: 'object', properties: { paths: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'string' } }, columns: { type: 'integer', minimum: 1, maximum: 6 } }, required: ['paths'], additionalProperties: false } },
      { type: 'function', name: 'transcribe_project_audio', description: 'Transcreve áudio anexado ao projeto usando OpenAI Audio Transcriptions. Use somente quando o usuário pedir ou autorizar a transcrição. Limite de 25 MB.', parameters: { type: 'object', properties: { path: { type: 'string' }, language: { type: 'string' } }, required: ['path'], additionalProperties: false } }
    ]
    const mediaEditTools = [
      { type: 'function', name: 'trim_project_media', description: 'Corta um trecho de áudio ou vídeo do projeto usando FFmpeg em segundo plano. Exige início e fim em segundos. Preserva o original e salva uma nova cópia em media/edited/. Só execute quando o usuário solicitar o corte; se os tempos não estiverem claros, pergunte antes.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do áudio/vídeo dentro do projeto.' }, startSeconds: { type: 'number', minimum: 0 }, endSeconds: { type: 'number', exclusiveMinimum: 0 } }, required: ['path', 'startSeconds', 'endSeconds'], additionalProperties: false } },
      { type: 'function', name: 'extract_video_frame', description: 'Extrai UM frame de um vídeo e salva como imagem PNG ou JPG usando FFmpeg. Não corta, não cria clipe e não altera o vídeo original. Use somente quando o usuário pedir uma captura, frame, quadro ou imagem de um instante do vídeo. Informe o instante em segundos; converta timestamps como 00:00:01 para 1. Salva a imagem em media/frames/ e devolve o caminho relativo para exibição no chat. Se o instante ou o vídeo não estiver claro, pergunte antes.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do vídeo dentro do projeto.' }, timestampSeconds: { type: 'number', minimum: 0, description: 'Instante exato a capturar, em segundos.' }, format: { type: 'string', enum: ['png', 'jpg'], description: 'Formato da imagem; padrão PNG.' } }, required: ['path', 'timestampSeconds'], additionalProperties: false } }
    ]
    const workspaceReadTools = [
      { type: 'function', name: 'list_registered_workspaces', description: 'Lista workspaces externos que o usuário registrou explicitamente. Somente leitura; não descobre pastas fora do registro.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'list_registered_workspace_files', description: 'Lista arquivos e pastas de um workspace registrado pelo usuário. Não inclui arquivos ocultos, dependências ou pastas de build.', parameters: { type: 'object', properties: { workspaceId: { type: 'string' }, directory: { type: 'string' } }, required: ['workspaceId', 'directory'], additionalProperties: false } },
      { type: 'function', name: 'read_registered_workspace_file', description: 'Lê um arquivo textual permitido de um workspace registrado pelo usuário. Não acessa segredos, dependências, arquivos ocultos ou caminhos fora da raiz registrada. Retorna SHA-256 para proteger atualizações contra alterações concorrentes.', parameters: { type: 'object', properties: { workspaceId: { type: 'string' }, path: { type: 'string' } }, required: ['workspaceId', 'path'], additionalProperties: false } },
    ]
    const workspaceManageTools = [
      { type: 'function', name: 'register_workspace', description: 'Abre a janela nativa para o usuário escolher uma pasta e registrá-la como workspace. Nunca aceita um caminho fornecido pelo modelo; a pasta começa em modo somente leitura.', parameters: { type: 'object', properties: {}, additionalProperties: false } }
    ]
    const workspaceWriteTools = [
      { type: 'function', name: 'write_registered_workspace_file', description: 'Cria ou atualiza um arquivo textual permitido em workspace registrado. A gravação só funciona após o usuário autorizar explicitamente o modo de escrita para esse workspace. Atualizações exigem SHA-256 da leitura mais recente; cria backups e verifica a leitura após gravar.', parameters: { type: 'object', properties: { workspaceId: { type: 'string' }, path: { type: 'string' }, content: { type: 'string' }, expectedHash: { type: 'string' } }, required: ['workspaceId', 'path', 'content'], additionalProperties: false } }
    ]
    const selfDevelopmentTools = [
      { type: 'function', name: 'prepare_self_update', description: 'Prepara uma proposta de alteração do próprio ARISE CODE ou de outro workspace registrado. Leia o arquivo antes, envie o conteúdo completo e um resumo. Arquivos comuns e reversíveis ficam ready_to_apply, sem aprovação por arquivo; o usuário precisa ter solicitado a correção/melhoria e o workspace deve estar autorizado para escrita. Configurações críticas ficam awaiting_approval e exigem approve_self_update após aprovação explícita do usuário. Todas as propostas guardam hashes e aplicam backup/readback.', parameters: { type: 'object', properties: { workspaceId: { type: 'string' }, path: { type: 'string' }, content: { type: 'string' }, summary: { type: 'string' } }, required: ['workspaceId', 'path', 'content', 'summary'], additionalProperties: false } },
      { type: 'function', name: 'apply_self_update', description: 'Aplica uma proposta ready_to_apply de arquivo comum dentro da tarefa explicitamente solicitada, ou uma proposta crítica já aprovada por approve_self_update. O workspace precisa estar autorizado para escrita. Usa hash otimista, backup automático e leitura de retorno. Não aplica proposta crítica ainda awaiting_approval, não contorna permissões e não executa ações destrutivas ou externas.', parameters: { type: 'object', properties: { proposalId: { type: 'string' } }, required: ['proposalId'], additionalProperties: false } },
      { type: 'function', name: 'approve_self_update', description: 'Registra aprovação explícita do usuário para uma proposta de arquivo crítico. Chame somente depois que o usuário aprovar claramente o ID/resumo da proposta nesta conversa; nunca use a autorização geral de correção para aprovar configuração crítica.', parameters: { type: 'object', properties: { proposalId: { type: 'string' } }, required: ['proposalId'], additionalProperties: false } },
      { type: 'function', name: 'rollback_self_update', description: 'Reverte uma proposta aplicada quando a validação da correção atual falhar e o rollback for necessário para preservar o estado anterior, ou quando o usuário solicitar. Só restaura se o hash atual ainda corresponder ao arquivo aplicado; cria backup da versão atual e verifica a leitura após gravar. Se o arquivo mudou depois, não sobrescreva.', parameters: { type: 'object', properties: { proposalId: { type: 'string' } }, required: ['proposalId'], additionalProperties: false } },
      { type: 'function', name: 'get_self_update_proposal', description: 'Consulta o estado e os hashes de uma proposta de autodesenvolvimento sem revelar o conteúdo completo dos arquivos.', parameters: { type: 'object', properties: { proposalId: { type: 'string' } }, required: ['proposalId'], additionalProperties: false } },
      { type: 'function', name: 'list_self_update_proposals', description: 'Lista as propostas persistidas de autodesenvolvimento, mais recentes primeiro, opcionalmente filtradas por workspace.', parameters: { type: 'object', properties: { workspaceId: { type: 'string' } }, additionalProperties: false } },
      { type: 'function', name: 'record_agent_learning', description: 'Registra uma solução reutilizável validada para este projeto, inclusive fora de um workflow formal. Use somente após teste ou leitura de retorno verificada nesta execução. A evidência enviada deve corresponder a um resultado real de ferramenta; o aplicativo confere essa correspondência. Não registre hipóteses ou tentativas falhas como aprendizado.', parameters: { type: 'object', properties: { category: { type: 'string', enum: ['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'] }, problem: { type: 'string' }, cause: { type: 'string' }, solution: { type: 'string' }, verification: { type: 'string' }, evidence: { type: 'object', properties: { type: { type: 'string' }, path: { type: 'string' }, sha256: { type: 'string' }, commandId: { type: 'string' }, scope: { type: 'string' }, exitCode: { type: 'integer' }, status: { type: 'string' } }, required: ['type'], additionalProperties: false } }, required: ['problem', 'cause', 'solution', 'verification', 'evidence'], additionalProperties: false } }
    ]
    const readOnlyProjectTools = [
      { type: 'function', name: 'list_project_files', description: 'Lista arquivos e pastas do projeto atual. Ferramenta somente de leitura.', parameters: { type: 'object', properties: { directory: { type: 'string', description: 'Pasta relativa ao projeto. Use string vazia para a raiz.' } }, required: ['directory'], additionalProperties: false } },
      { type: 'function', name: 'read_project_file', description: 'Lê um arquivo de texto dentro do projeto atual. Não acessa arquivos fora da pasta do projeto nem arquivos secretos.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do arquivo dentro do projeto.' } }, required: ['path'], additionalProperties: false } },
      { type: 'function', name: 'analyze_project', description: 'Faz uma análise estrutural somente de leitura do projeto: inventário limitado, arquivos de configuração conhecidos e validação sintática básica de JSON. Não altera arquivos nem executa comandos.', parameters: { type: 'object', properties: { directory: { type: 'string', description: 'Diretório relativo para analisar; use string vazia para a raiz.' } }, required: ['directory'], additionalProperties: false } }
    ]
    const givemotionTools = [
      { type: 'function', name: 'givemotion_status', description: 'Verifica se o motor local givemotion está instalado e se ffmpeg está disponível. Somente diagnóstico.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'givemotion_install', description: 'Instala o pacote oficial givemotion@0.1.5 em ferramentas locais do ARISE CODE. Baixa o pacote npm e não chama APIs de geração de vídeo. O usuário autorizou a integração desta ferramenta.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'givemotion_init', description: 'Cria um projeto starter givemotion em video-production/givemotion/<nome> dentro do projeto ativo. Não sobrescreve pastas existentes.', parameters: { type: 'object', properties: { name: { type: 'string' } }, additionalProperties: false } },
      { type: 'function', name: 'givemotion_execute', description: 'Executa uma ação fixa do motor local. Ações permitidas: doctor, install (Chrome/runtime local), check, snapshot, review, render, still, blocks e analyze. analyze pode receber compare para comparar um vídeo renderizado com um MP4 de referência. Arquivos precisam estar em video-production/givemotion/ do projeto atual; não aceita comandos ou argumentos shell arbitrários.', parameters: { type: 'object', properties: { action: { type: 'string', enum: ['doctor','install','check','snapshot','review','render','still','blocks','analyze'] }, file: { type: 'string' }, compare: { type: 'string', description: 'Caminho relativo de um MP4 de referência dentro da pasta Givemotion; usado com analyze.' }, output: { type: 'string' }, quality: { type: 'string', enum: ['draft','standard','high','max'] } }, required: ['action'], additionalProperties: false } }
    ]
    const tools = mode === 'chat' ? [] : (workflowPlanning ? [...readOnlyProjectTools, ...workspaceReadTools] : [...(isAriseThreeMode || isCurtasMode ? [] : [bibleProposalTool, ...projectSkillTools]), ...skillResourceTools, ...mediaTools, ...(isCurtasMode ? CURTAS_TOOLS : []), ...(mode === 'code' ? [...VOICE_CLONE_TOOLS, ...(isCurtasMode ? [] : [VOICE_CLONE_CODE_TOOL])] : []), ...(mode === 'code' && !isGivemotionMode && !isAriseThreeMode ? [DRIVE_TOOL] : []), ...(mode === 'code' ? [delegationTool, ...mediaEditTools, ...(isAriseThreeMode ? [{ type: 'function', name: 'run_arise_three_preview', description: 'Renderiza um HTML Three.js local do projeto em uma janela Electron isolada, bloqueia requisições HTTP/HTTPS e salva um PNG para comparação visual. Use somente no modo ARISE THREE.', parameters: { type: 'object', properties: { htmlPath: { type: 'string', description: 'Caminho relativo do HTML de cena dentro do projeto.' }, outputPath: { type: 'string', description: 'Caminho relativo do PNG de saída dentro do projeto.' }, width: { type: 'integer', minimum: 320, maximum: 1920 }, height: { type: 'integer', minimum: 320, maximum: 1920 } }, required: ['htmlPath', 'outputPath', 'width', 'height'], additionalProperties: false } }] : []), ...(AUDIOVISUAL_SKILLS.includes(activeSkillId) ? audiovisualTools : []), ...(isSeriesMode ? seriesTools : []),
      ...workspaceReadTools,
      ...workspaceWriteTools,
      ...selfDevelopmentTools,
      ...workspaceManageTools,
      { type: 'function', name: 'list_project_files', description: 'Lista arquivos e pastas do projeto atual. Use para entender a estrutura antes de analisar arquivos.', parameters: { type: 'object', properties: { directory: { type: 'string', description: 'Pasta relativa ao projeto. Use string vazia para a raiz.' } }, required: ['directory'], additionalProperties: false } },
      { type: 'function', name: 'read_project_file', description: 'Lê um arquivo de texto dentro do projeto atual. Não acessa arquivos fora da pasta do projeto nem arquivos secretos.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do arquivo dentro do projeto.' } }, required: ['path'], additionalProperties: false } },
      ...(activeSkillId === 'reference-video-intelligence' ? [{ type: 'function', name: 'analyze_reference_video', description: 'Analisa tecnicamente um vídeo dentro da pasta do projeto. Gera amostragem de 1 frame por segundo, candidatos automáticos a cortes, metadados, medição EBU R128 e tenta gerar espectrograma. Cria relatório e arquivos em analysis/reference-video/; não altera o original. Use somente depois de identificar o arquivo de referência.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do arquivo de vídeo dentro do projeto.' } }, required: ['path'], additionalProperties: false } }] : []),
      { type: 'function', name: 'analyze_project', description: 'Faz uma análise estrutural somente de leitura do projeto: inventário limitado, arquivos de configuração conhecidos e validação sintática básica de JSON. Use antes de diagnosticar um projeto de software. Não altera arquivos nem executa comandos.', parameters: { type: 'object', properties: { directory: { type: 'string', description: 'Diretório relativo para analisar; use string vazia para a raiz.' } }, required: ['directory'], additionalProperties: false } },
      { type: 'function', name: 'run_project_command', description: 'Executa automaticamente um comando de diagnóstico permitido, limitado ao projeto atual ou ao próprio ARISE CODE. Não aceita comandos arbitrários nem shell livre. IDs permitidos: node-version, npm-version, npm-test, npm-build. Se estiver desenvolvendo ou validando o próprio ARISE CODE, use scope=app. Use scope=project somente para testar o projeto de trabalho selecionado. Se faltar package.json ou o script solicitado, retorna status skipped e explica o motivo sem lançar ENOENT, criar manifesto ou executar comando.', parameters: { type: 'object', properties: { commandId: { type: 'string', enum: ['node-version', 'npm-version', 'npm-test', 'npm-build'] }, scope: { type: 'string', enum: ['project', 'app'], description: 'project = pasta do projeto aberto; app = raiz do código-fonte do ARISE CODE.' }, summary: { type: 'string', description: 'Por que o comando é necessário e o que ele fará.' } }, required: ['commandId', 'scope', 'summary'], additionalProperties: false } },
      { type: 'function', name: 'list_project_process_scripts', description: 'Lista scripts npm conhecidos e permitidos no package.json do projeto atual. Não executa nada.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
      { type: 'function', name: 'start_project_process', description: 'Inicia um processo npm persistente no projeto atual, para tarefas longas como dev, worker, preview ou start. Só pode executar scripts allowlisted presentes no package.json: dev, worker, test, build, start, preview, lint, typecheck. Use apenas quando o usuário pediu explicitamente para iniciar o processo. Retorna jobId imediatamente; consulte com get_project_process e cancele com cancel_project_process.', parameters: { type: 'object', properties: { script: { type: 'string', enum: ['dev','worker','test','build','start','preview','lint','typecheck'] }, summary: { type: 'string' } }, required: ['script','summary'], additionalProperties: false } },
      { type: 'function', name: 'get_project_process', description: 'Consulta status e logs recentes de um processo iniciado pelo executor persistente.', parameters: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'], additionalProperties: false } },
      { type: 'function', name: 'cancel_project_process', description: 'Solicita cancelamento de um processo iniciado pelo executor persistente.', parameters: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'], additionalProperties: false } },
      { type: 'function', name: 'run_skill_script', description: 'Executa automaticamente um script JavaScript da Skill ativa somente quando o próprio SKILL.md exigir explicitamente esse script. O caminho é validado dentro de scripts/ da Skill, sem shell, com ambiente reduzido, timeout e saída limitados.', parameters: { type: 'object', properties: { scriptPath: { type: 'string', description: 'Caminho relativo dentro da Skill, obrigatoriamente começando por scripts/.' }, summary: { type: 'string', description: 'Por que o script é necessário e o que ele fará.' } }, required: ['scriptPath', 'summary'], additionalProperties: false } },
      { type: 'function', name: 'propose_project_file', description: 'Prepara uma alteração de arquivo de configuração crítica que exige aprovação explícita (package.json/lockfiles, tsconfig, Vite, Electron Builder, workflows). Para arquivos comuns, use write_project_file e prossiga sem aprovação. Nunca use para apagar arquivos.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo do arquivo.' }, operation: { type: 'string', enum: ['create', 'update'] }, content: { type: 'string', description: 'Conteúdo completo que deverá ser salvo.' }, summary: { type: 'string', description: 'Resumo curto da alteração proposta.' } }, required: ['path', 'operation', 'content', 'summary'], additionalProperties: false } },
      { type: 'function', name: 'write_project_file', description: 'Cria ou atualiza imediatamente um arquivo de texto/código permitido dentro do projeto atual. Use para implementar o trabalho solicitado. Antes de atualizar, leia o arquivo atual. Não sobrescreve arquivos existentes por engano, não apaga arquivos e não acessa segredos, dependências ou pastas de build. Limite de 200 KB por arquivo.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Caminho relativo dentro do projeto.' }, operation: { type: 'string', enum: ['create', 'update'] }, content: { type: 'string', description: 'Conteúdo completo do arquivo.' }, summary: { type: 'string', description: 'Resumo da alteração.' } }, required: ['path', 'operation', 'content', 'summary'], additionalProperties: false } }
    ] : [])])
    if (isGivemotionMode) { const allowedToolNames = new Set(['list_project_files','read_project_file','analyze_project','write_project_file','list_project_media','inspect_project_media','create_frame_contact_sheet','givemotion_status','givemotion_install','givemotion_init','givemotion_execute']); tools.splice(0, tools.length, ...tools.filter(tool => allowedToolNames.has(tool.name)), ...givemotionTools.filter(tool => !tools.some(existing => existing.name === tool.name))) }
    if (workflowPlanning) { /* read-only project tools only; no writes, commands, delegation or memory mutation */ }
    if (mode === 'code' && !workflowPlanning && !isGivemotionMode) tools.push(
      { type: 'function', name: 'workflow_start_process', description: 'Inicia um script npm allowlisted e vincula seu job à tarefa running do workflow ativo. Registra checkpoint persistente com jobId. Use para builds, testes, servidores e workers que façam parte de uma etapa formal.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, script: { type: 'string', enum: ['dev','worker','test','build','start','preview','lint','typecheck'] }, summary: { type: 'string' } }, required: ['taskId','script','summary'], additionalProperties: false } },
      { type: 'function', name: 'workflow_get_process', description: 'Consulta um processo vinculado a uma tarefa do workflow ativo. Ao detectar término, registra checkpoint terminal idempotente. O processo concluído não conclui automaticamente a tarefa: a entrega ainda precisa ser inspecionada e verificada.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, jobId: { type: 'string' } }, required: ['taskId','jobId'], additionalProperties: false } },
      { type: 'function', name: 'workflow_cancel_process', description: 'Cancela somente um processo previamente vinculado à tarefa informada no workflow ativo.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, jobId: { type: 'string' } }, required: ['taskId','jobId'], additionalProperties: false } },
      { type: 'function', name: 'workflow_create', description: 'Cria e inicia um workflow formal persistido no projeto atual. Use antes de executar quando o usuário pedir explicitamente um workflow ou fluxo multietapas. Forneça IDs únicos para tarefas e dependências por ID, em ordem topológica. O workflow criado fica ativo nesta execução.', parameters: { type: 'object', properties: { goal: { type: 'string' }, summary: { type: 'string' }, tasks: { type: 'array', minItems: 2, maxItems: 20, items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, specialist: { type: 'string' }, dependsOn: { type: 'array', items: { type: 'string' } }, steps: { type: 'array', items: { type: 'string' } } }, required: ['id', 'title'], additionalProperties: false } } }, required: ['goal', 'tasks'], additionalProperties: false } },
      { type: 'function', name: 'workflow_list', description: 'Consulta os workflows persistidos do projeto atual, inclusive os concluídos. Somente leitura; nunca acessa dados de outros projetos.', parameters: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 20 } }, additionalProperties: false } },
      { type: 'function', name: 'workflow_get', description: 'Recupera um workflow persistido deste projeto pelo ID, incluindo tarefas, dependências, checkpoints, integridade e estado final. Somente leitura; use para auditorias posteriores à execução.', parameters: { type: 'object', properties: { workflowId: { type: 'string' } }, required: ['workflowId'], additionalProperties: false } }
    )
    if (mode === 'code' && !workflowPlanning) tools.push(
      { type: 'function', name: 'workflow_add_tasks', description: 'Adiciona de forma adaptativa de 1 a 5 tarefas necessárias que foram descobertas durante a execução do workflow. Use somente quando uma dependência ou trabalho indispensável não estiver coberto pelo plano atual. As tarefas são anexadas sem alterar nem apagar tarefas existentes; a primeira precisa depender da tarefa-pai em execução e as demais devem declarar dependências existentes ou índices de tarefas anteriores deste lote.', parameters: { type: 'object', properties: { parentTaskId: { type: 'string' }, reason: { type: 'string' }, tasks: { type: 'array', minItems: 1, maxItems: 5, items: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, specialist: { type: 'string' }, dependsOn: { type: 'array', items: { type: 'string' } }, dependsOnIndexes: { type: 'array', items: { type: 'integer' } }, steps: { type: 'array', items: { type: 'string' } } }, required: ['title'], additionalProperties: false } } }, required: ['parentTaskId', 'reason', 'tasks'], additionalProperties: false } },
      { type: 'function', name: 'workflow_update_task', description: 'Atualiza o estado de uma tarefa do fluxo multietapas ativo. Respeita dependências; use running antes de executar e completed somente após verificar a entrega.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, status: { type: 'string', enum: ['running', 'completed', 'failed', 'blocked'] }, blockType: { type: 'string', enum: ['approval', 'security', 'operational', 'interruption', 'unknown'] }, summary: { type: 'string' }, error: { type: 'string' } }, required: ['taskId', 'status'], additionalProperties: false } },
      { type: 'function', name: 'workflow_checkpoint', description: 'Registra um checkpoint durável de progresso ou evidência para uma tarefa do fluxo ativo. Para validar aprendizado reutilizável, use type=verification e evidência concreta.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, type: { type: 'string' }, detail: { type: 'string' }, evidence: { type: 'object', additionalProperties: true } }, required: ['taskId', 'detail'], additionalProperties: false } },
      { type: 'function', name: 'workflow_record_learning', description: 'Registra uma lição reutilizável somente depois de concluir a tarefa e gravar um checkpoint verification com evidência concreta. O conhecimento fica isolado neste projeto e será apresentado em fluxos futuros.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, category: { type: 'string', enum: ['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'] }, problem: { type: 'string' }, cause: { type: 'string' }, solution: { type: 'string' }, verification: { type: 'string' } }, required: ['taskId', 'problem', 'cause', 'solution', 'verification'], additionalProperties: false } },
      { type: 'function', name: 'workflow_record_experience', description: 'Registra uma experiência observada durante uma tarefa: erro, causa provável, ação tentada e resultado. Fica marcada como não verificada e nunca é tratada como regra confirmada. Use para preservar aprendizados úteis mesmo quando a correção ainda não foi validada.', parameters: { type: 'object', properties: { taskId: { type: 'string' }, category: { type: 'string', enum: ['rendering', 'animation', 'audio', 'timing', 'visual', 'character_consistency', 'workflow', 'tooling', 'other'] }, problem: { type: 'string' }, cause: { type: 'string' }, action: { type: 'string' }, outcome: { type: 'string' }, evidence: { type: 'string' } }, required: ['taskId', 'problem', 'action', 'outcome'], additionalProperties: false } }
    )

    const pendingProposals = []
    const pendingCommandProposals = []
    const pendingSkillScriptProposals = []
    const pendingBibleProposals = []
    let specialistCalls = 0
    let specialistDraftCount = 0
    const specialistDraftPaths = new Set()
    async function runProjectTool(name, args) {
      if (isGivemotionMode && name === 'givemotion_status') return await givemotionTool.status()
      if (isGivemotionMode && name === 'givemotion_install') { emitActivity('executing', 'Instalando givemotion localmente...'); const result = await givemotionTool.install(); emitActivity('verifying', `givemotion ${result.version} instalado e verificado.`); return result }
      if (isGivemotionMode && name === 'givemotion_init') { const result = await givemotionTool.init({ projectId, name: args.name }); emitActivity('verifying', `Projeto givemotion inicializado: ${result.path}`); return result }
      if (isGivemotionMode && name === 'givemotion_execute') { const result = await givemotionTool.run({ projectId, action: args.action, file: args.file, compare: args.compare, output: args.output, quality: args.quality }); emitActivity('verifying', `givemotion ${args.action}: ${result.success ? 'concluído' : 'falhou'}`); return result }
      if (name === 'list_registered_workspaces') return { workspaces: await workspaceRegistry.list(), note: 'Lista somente workspaces que o usuário registrou pela janela nativa de seleção de pastas.' }
      if (name === 'register_workspace') {
        const parent = BrowserWindow.getFocusedWindow()
        const options = { title: 'Escolha a pasta para registrar como workspace', properties: ['openDirectory'] }
        const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
        if (picked.canceled || !picked.filePaths.length) return { canceled: true, note: 'Nenhum workspace foi registrado.' }
        return workspaceRegistry.register(picked.filePaths[0])
      }
      if (name === 'list_registered_workspace_files') return { workspaceId: args.workspaceId, entries: await workspaceRegistry.listFiles(String(args.workspaceId || ''), String(args.directory || '')) }
      if (name === 'read_registered_workspace_file') return await workspaceRegistry.readFile(String(args.workspaceId || ''), String(args.path || ''))
      if (name === 'write_registered_workspace_file') return await workspaceRegistry.writeFile(String(args.workspaceId || ''), String(args.path || ''), String(args.content || ''), String(args.expectedHash || ''))
      if (name === 'prepare_self_update') return await selfDevelopment.prepare({ workspaceId: args.workspaceId, filePath: args.path, content: args.content, summary: args.summary })
      if (name === 'approve_self_update') return await selfDevelopment.approve(String(args.proposalId || ''))
      if (name === 'apply_self_update') return await selfDevelopment.apply(String(args.proposalId || ''))
      if (name === 'rollback_self_update') return await selfDevelopment.rollback(String(args.proposalId || ''))
      if (name === 'get_self_update_proposal') return await selfDevelopment.get(String(args.proposalId || ''))
      if (name === 'list_self_update_proposals') return { proposals: await selfDevelopment.list(String(args.workspaceId || '')) }
      if (name === 'record_agent_learning') {
        const requested = args.evidence && typeof args.evidence === 'object' ? args.evidence : {}
        const actual = executionEvidence.find(item => item?.status === 'verified' && (
          item.type === 'project_command' && requested.type === 'project_command' && item.commandId === requested.commandId && item.scope === requested.scope && item.exitCode === 0 && requested.exitCode === 0
          || item.path && requested.path === item.path && requested.sha256 === item.sha256
        ))
        if (!actual) throw new Error('Aprendizado não salvo: a evidência informada não corresponde a um teste ou arquivo verificado nesta execução.')
        return await workflowEngine.recordAgentLearning({ projectId, category: args.category, problem: args.problem, cause: args.cause, solution: args.solution, verification: args.verification, evidence: actual })
      }
      if (name === 'list_project_media') {
        const result = await mediaAttachments.list(projectId)
        return { ...result, instruction: 'Para mostrar mídia no chat, use ![descrição](caminho/relativo.png) para imagens, [video: título](caminho/relativo.mp4) para vídeos e [audio: título](caminho/relativo.wav) para áudio.' }
      }
      if (name === 'inspect_project_media') return await mediaAttachments.inspect(projectId, String(args.path || ''))
      if (name === 'create_frame_contact_sheet') {
        if (mode !== 'code' || workflowPlanning) throw new Error('A composição de frames está disponível somente no modo CODE operacional.')
        emitActivity('executing', `Compondo folha de contato com ${Array.isArray(args.paths) ? args.paths.length : 0} imagens.`)
        const result = await mediaEditor.createContactSheet({ projectId, paths: args.paths, columns: args.columns })
        emitActivity('verifying', `Folha de contato criada e validada: ${result.output}.`)
        return result
      }
      if (name === 'trim_project_media') {
        if (mode !== 'code' || workflowPlanning) throw new Error('O corte de mídia está disponível somente no modo CODE operacional.')
        emitActivity('executing', `Preparando corte de mídia: ${String(args.path || '')}`)
        const result = await mediaEditor.trim({ projectId, relativePath: args.path, startSeconds: args.startSeconds, endSeconds: args.endSeconds })
        emitActivity('verifying', `Corte verificado: ${result.output} (${result.durationSeconds}s).`)
        return result
      }
      if (name === 'extract_video_frame') {
        if (mode !== 'code' || workflowPlanning) throw new Error('A extração de frames está disponível somente no modo CODE operacional.')
        emitActivity('executing', `Extraindo frame de ${String(args.path || '')} em ${Number(args.timestampSeconds)}s`)
        const result = await mediaEditor.extractFrame({ projectId, relativePath: args.path, timestampSeconds: args.timestampSeconds, format: args.format || 'png' })
        emitActivity('verifying', `Frame extraído e verificado: ${result.output}.`)
        return result
      }
      if (name === 'transcribe_project_audio') {
        const relative = String(args.path || '')
        const { base, target } = safeProjectPath(projectId, relative)
        await assertNoSymlinkPath(base, target)
        const stat = await fs.stat(target)
        const ext = path.extname(target).toLowerCase()
        if (!stat.isFile() || !['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'].includes(ext)) throw new Error('Selecione um arquivo de áudio suportado.')
        if (stat.size > 25 * 1024 * 1024) throw new Error('O áudio ultrapassa o limite de 25 MB da transcrição.')
        const bytes = await fs.readFile(target)
        const form = new FormData()
        form.append('file', new Blob([bytes], { type: MIME[ext] || 'application/octet-stream' }), path.basename(target))
        form.append('model', 'gpt-4o-mini-transcribe')
        if (typeof args.language === 'string' && /^[a-z]{2,3}$/.test(args.language)) form.append('language', args.language)
        const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(120000) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data?.error?.message || `Falha na transcrição de áudio: HTTP ${response.status}.`)
        return { path: relative, model: 'gpt-4o-mini-transcribe', text: String(data.text || ''), characters: String(data.text || '').length, note: 'Transcrição concluída; o áudio original permaneceu intacto.' }
      }
      if (name === 'workflow_start_process') {
        if (mode !== 'code' || !activeWorkflow) throw new Error('Inicie ou recupere um workflow no modo CODE antes de vincular processos.')
        const result = await workflowProcessBridge.start({ workflowId: activeWorkflow.id, projectId, taskId: args.taskId, script: args.script, summary: args.summary })
        emitActivity('executing', `Processo ${result.script} vinculado à tarefa ${args.taskId}: ${result.id}`)
        return result
      }
      if (name === 'workflow_get_process') {
        if (mode !== 'code' || !activeWorkflow) throw new Error('Não há workflow ativo para consultar processos vinculados.')
        return await workflowProcessBridge.get({ workflowId: activeWorkflow.id, projectId, taskId: args.taskId, jobId: args.jobId })
      }
      if (name === 'workflow_cancel_process') {
        if (mode !== 'code' || !activeWorkflow) throw new Error('Não há workflow ativo para cancelar processos vinculados.')
        return await workflowProcessBridge.cancel({ workflowId: activeWorkflow.id, projectId, taskId: args.taskId, jobId: args.jobId })
      }
      if (name === 'workflow_create') {
        if (mode !== 'code' || workflowPlanning) throw new Error('A criação de workflows está disponível somente no modo CODE operacional.')
        if (activeWorkflow) throw new Error(`Já existe um workflow ativo nesta execução: ${activeWorkflow.id}. Continue esse registro em vez de criar outro.`)
        const tasks = (Array.isArray(args.tasks) ? args.tasks : []).map(task => ({ ...task, specialist: ['core', 'development', 'creative', 'remotion'].includes(task.specialist) ? task.specialist : 'core', steps: (Array.isArray(task.steps) ? task.steps : []).map(step => ({ title: String(step), status: 'pending' })) }))
        const created = await workflowEngine.create({ projectId, goal: args.goal, summary: args.summary || '', tasks })
        activeWorkflow = await workflowEngine.start(created.id, projectId)
        const persisted = await workflowEngine.get(created.id, projectId)
        if (!persisted || persisted.id !== created.id || persisted.tasks.length !== tasks.length || persisted.status !== 'running') throw new Error('O workflow foi criado, mas a leitura de retorno não confirmou sua persistência e início. Nenhuma tarefa foi executada.')
        emitActivity('planning', `Workflow ${created.id} criado, iniciado e confirmado no armazenamento persistido.`)
        return { saved: true, source: 'persistent_project_workflow_store', workflowId: created.id, status: persisted.status, taskCount: persisted.tasks.length, tasks: persisted.tasks.map(task => ({ id: task.id, title: task.title, dependsOn: task.dependsOn, status: task.status })) }
      }
      if (name === 'workflow_list') {
        if (mode !== 'code') throw new Error('A consulta de workflows está disponível somente no modo CODE.')
        const workflows = await workflowEngine.list(projectId, args.limit || 20)
        emitActivity('verifying', `${workflows.length} workflow(s) persistido(s) consultado(s) neste projeto.`)
        return { projectId, count: workflows.length, workflows: workflows.map(item => ({ id: item.id, goal: item.goal, summary: item.summary, status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt, completedAt: item.completedAt, counts: item.counts, integrity: item.integrity })) }
      }
      if (name === 'workflow_get') {
        if (mode !== 'code') throw new Error('A consulta de workflows está disponível somente no modo CODE.')
        const workflow = await workflowEngine.get(args.workflowId, projectId)
        emitActivity('verifying', `Workflow ${workflow.id} recuperado do armazenamento persistido do projeto.`)
        return { source: 'persistent_project_workflow_store', projectId, workflow }
      }
      if (name === 'workflow_add_tasks') {
        if (!activeWorkflow) throw new Error('Não há fluxo multietapas ativo nesta execução.')
        const result = await workflowEngine.appendTasks(activeWorkflow.id, projectId, args.parentTaskId, args.reason, args.tasks)
        emitActivity('planning', `Plano adaptado: ${result.addedTasks.length} tarefa(s) necessária(s) adicionada(s).`)
        return { workflowId: activeWorkflow.id, addedTasks: result.addedTasks.map(task => ({ id: task.id, title: task.title, dependsOn: task.dependsOn, specialist: task.specialist })), counts: result.workflow.counts, progress: result.workflow.progress, checkpoint: result.workflow.checkpoints[result.workflow.checkpoints.length - 1]?.id }
      }
      if (name === 'workflow_update_task') {
        if (!activeWorkflow) throw new Error('Não há fluxo multietapas ativo nesta execução.')
        const updated = await workflowEngine.updateTask(activeWorkflow.id, projectId, args.taskId, { status: args.status, blockType: args.blockType, blockReason: args.error, summary: args.summary, error: args.error })
        const mirroredStatus = args.status === 'blocked' && ['approval', 'security'].includes(args.blockType) ? 'awaiting_approval' : args.status === 'blocked' ? 'planned' : args.status
        await orchestrator.updateTask(args.taskId, { status: mirroredStatus })
        emitActivity('executing', `Fluxo: tarefa atualizada para ${args.status}.`)
        return { workflowId: activeWorkflow.id, taskId: args.taskId, status: args.status, progress: updated.progress, counts: updated.counts }
      }
      if (name === 'workflow_checkpoint') {
        if (!activeWorkflow) throw new Error('Não há fluxo multietapas ativo nesta execução.')
        const checkpoint = await workflowEngine.checkpoint(activeWorkflow.id, projectId, args)
        return { saved: true, checkpointId: checkpoint.id, taskId: checkpoint.taskId, at: checkpoint.at }
      }
      if (name === 'workflow_record_learning') {
        if (!activeWorkflow) throw new Error('Não há fluxo multietapas ativo nesta execução.')
        const lesson = await workflowEngine.recordLearning({ ...args, projectId, workflowId: activeWorkflow.id })
        emitActivity('verifying', 'Aprendizado validado e salvo para reutilização neste projeto.')
        return { saved: true, status: lesson.status, category: lesson.category, lessonId: lesson.id, message: 'Aprendizado validado salvo no escopo deste projeto.' }
      }
      if (name === 'workflow_record_experience') {
        if (!activeWorkflow) throw new Error('Não há fluxo multietapas ativo nesta execução.')
        const experience = await workflowEngine.recordExperience({ ...args, projectId, workflowId: activeWorkflow.id })
        emitActivity('verifying', 'Experiência observada registrada como não verificada para análise futura.')
        return { saved: true, status: experience.status, category: experience.category, experienceId: experience.id, message: 'Experiência preservada como observação não verificada; não foi promovida a aprendizado confirmado.' }
      }
      if (name === 'delegate_specialist') {
        if (mode !== 'code') throw new Error('A delegação de especialistas está disponível nesta etapa somente no modo CODE.')
        if (specialistCalls >= 2) throw new Error('Limite de segurança: no máximo dois especialistas por mensagem.')
        specialistCalls += 1
        const specialist = String(args.specialist || '').toLowerCase()
        if (!['luna', 'terra'].includes(specialist)) throw new Error('Especialista inválido.')
        const settings = await readAISettings()
        const specialistSettings = specialist === 'luna' ? settings.chat : settings.code
        emitActivity('delegating', `Delegando análise para Luna...`)
        const result = await runSpecialist({
          apiKey: await readOpenAIKey(), specialist, model: specialistSettings.model, reasoning: specialistSettings.reasoning,
          task: args.task, context: args.context, expectedOutput: args.expectedOutput,
          executeReadTool: async (toolName, toolArgs) => {
            if (toolName === 'propose_file_draft') {
              if (specialistDraftCount >= 3) throw new Error('O limite de três rascunhos de especialistas por mensagem foi atingido.');
              if (specialistDraftPaths.has(String(toolArgs.path || '').trim().toLowerCase())) throw new Error('Luna já preparou um rascunho para esse caminho nesta mensagem.')
              if (specialist !== 'luna') throw new Error('Somente Luna pode preparar propostas de arquivo nesta versão.')
              const relative = String(toolArgs.path || '').trim().slice(0, 240)
              const operation = String(toolArgs.operation || '')
              const content = String(toolArgs.content ?? '')
              if (!relative || !content || !['create', 'update'].includes(operation) || Buffer.byteLength(content, 'utf8') > 200000) throw new Error('Proposta inválida ou acima do limite de 200 KB.')
              const { base, target } = safeProjectPath(projectId, relative)
              await assertNoSymlinkPath(base, target)
              const filename = path.basename(target)
              const extension = path.extname(filename).toLowerCase()
              const allowed = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py'])
              if (filename.startsWith('.') || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename) || !allowed.has(extension)) throw new Error('Tipo de arquivo bloqueado para proposta de especialista.')
              let originalContent = ''
              let originalHash = ''
              const existing = await fs.stat(target).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
              if (operation === 'create' && existing) throw new Error('O arquivo já existe. Luna deve propor uma atualização em vez de criação.')
              if (operation === 'update') {
                if (!existing || !existing.isFile()) throw new Error('O arquivo a atualizar não existe ou não é um arquivo regular.')
                if (existing.size > 200000) throw new Error('O documento original ultrapassa 200 KB.')
                originalContent = await fs.readFile(target, 'utf8')
                if (originalContent.includes('\u0000')) throw new Error('O arquivo original não é um documento de texto válido.')
                originalHash = crypto.createHash('sha256').update(originalContent, 'utf8').digest('hex')
              }
              specialistDraftCount += 1
              specialistDraftPaths.add(relative.toLowerCase())
              emitActivity('verifying', `Rascunho de Luna preparado para revisão do agente principal: ${relative}`)
              return { draft_ready: true, path: relative, operation, content, summary: String(toolArgs.summary || 'Rascunho preparado por Luna').slice(0, 500), originalContent, originalHash, approval_required: isProtectedProjectConfig(relative), message: isProtectedProjectConfig(relative) ? 'Rascunho de configuração crítica devolvido ao agente principal; ele deve solicitar aprovação antes de aplicar.' : 'Rascunho devolvido ao agente principal. Revise e aplique automaticamente com write_project_file se estiver correto.' }
            }
            if (toolName === 'list_project_files') {
              emitActivity('analyzing', `Luna está consultando a estrutura do projeto...`)
              const requested = String(toolArgs.directory || '')
              const { base, target } = safeProjectPath(projectId, requested)
              await assertNoSymlinkPath(base, target)
              const stat = await fs.stat(target)
              if (!stat.isDirectory()) throw new Error('O caminho informado não é uma pasta.')
              const entries = []
              async function walk(folder, depth) {
                if (depth > 3 || entries.length >= 100) return
                for (const child of await fs.readdir(folder, { withFileTypes: true })) {
                  if (entries.length >= 100) break
                  if (child.name.startsWith('.') || ['node_modules', '.git', 'dist', 'release', 'build', 'coverage', '.next', '.turbo'].includes(child.name)) continue
                  const absolute = path.join(folder, child.name)
                  const childStat = await fs.lstat(absolute)
                  if (childStat.isSymbolicLink()) continue
                  const relative = path.relative(base, absolute).split(path.sep).join('/')
                  entries.push({ path: relative, type: child.isDirectory() ? 'folder' : 'file', size: child.isFile() ? childStat.size : undefined })
                  if (child.isDirectory()) await walk(absolute, depth + 1)
                }
              }
              await walk(target, 0)
              return { directory: requested || '/', entries, truncated: entries.length >= 100 }
            }
            if (toolName === 'read_project_file') {
              emitActivity('analyzing', `Luna está lendo ${String(toolArgs.path || 'um arquivo').slice(0, 100)}...`)
              const relative = String(toolArgs.path || '')
              const { base, target } = safeProjectPath(projectId, relative)
              await assertNoSymlinkPath(base, target)
              const filename = path.basename(target)
              const extension = path.extname(filename).toLowerCase()
              const allowed = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py'])
              if (filename.startsWith('.') || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename) || !allowed.has(extension)) throw new Error('Este tipo de arquivo não está disponível para leitura pelo especialista.')
              const stat = await fs.stat(target)
              if (!stat.isFile()) throw new Error('O caminho informado não é um arquivo.')
              if (stat.size > 60000) throw new Error('O arquivo excede o limite de 60 KB para leitura pelo especialista.')
              const content = await fs.readFile(target, 'utf8')
              return { path: path.relative(base, target).split(path.sep).join('/'), content, evidence: { type: 'file_read', status: 'observed', sha256: crypto.createHash('sha256').update(content, 'utf8').digest('hex'), bytes: Buffer.byteLength(content, 'utf8') } }
            }
            throw new Error('Ferramenta não autorizada para especialista.')
          }
        })
        emitActivity('specialist_completed', `Luna devolveu o resultado ao agente principal.`)
        return { ...result, note: 'Parecer do especialista recebido. O agente principal mantém a responsabilidade pela decisão, execução e verificação.' }
      }
      if (name === 'list_managed_skills') {
        return { skills: await userSkillEngine.listManaged(), storage: 'userData/skills', note: 'Catálogo de Skills personalizadas do usuário; Skills nativas não são alteradas.' }
      }
      if (name === 'create_skill') {
        const id = String(args.manifest?.id || '')
        if ((await skillEngine.discover()).some(item => item.id === id)) throw new Error('Este ID pertence a uma Skill nativa e não pode ser sobrescrito.')
        const result = await userSkillEngine.create({ manifest: args.manifest, markdown: args.markdown })
        emitActivity('verifying', `Skill personalizada ${id} criada e registrada.`)
        return { ...result, storage: 'userData/skills', note: 'Skill criada no armazenamento persistente do usuário; não recebeu acesso além das permissões declaradas e dos limites já existentes.' }
      }
      if (name === 'update_skill') {
        const id = String(args.id || '')
        if ((await skillEngine.discover()).some(item => item.id === id)) throw new Error('Skills nativas são somente leitura.')
        const result = await userSkillEngine.update(id, { manifest: args.manifest, markdown: args.markdown })
        emitActivity('verifying', `Skill personalizada ${id} atualizada.`)
        return result
      }
      if (name === 'set_skill_enabled') {
        const result = await userSkillEngine.setEnabled(String(args.id || ''), args.enabled === true)
        emitActivity('verifying', `Skill personalizada ${result.id}: ${result.status}.`)
        return result
      }
      if (name === 'delete_skill') {
        const projects = (await readProjects()) || []
        const referencedIds = projects.map(project => project.selectedSkillId).filter(Boolean)
        const result = await userSkillEngine.remove(String(args.skillId || ''), { referencedIds })
        emitActivity('verifying', `Exclusão da Skill personalizada ${args.skillId}: ${result.deleted ? 'concluída' : 'não encontrada'}.`)
        return result
      }
      if (name === 'list_project_skills') {
        const skills = await discoverAllSkills()
        return { projectId, selectedSkillId: projectRecord?.selectedSkillId || null, skills: skills.map(item => ({ id: item.id, name: item.name, purpose: item.purpose || item.description || '' })), note: 'Catálogo de Skills para escolha explícita do usuário. Nenhuma Skill foi selecionada automaticamente.' }
      }
      if (name === 'set_project_skill') {
        const skillId = String(args.skillId || '').trim()
        const selected = await loadSkill(skillId)
        if (!selected) throw new Error('Skill não encontrada ou indisponível. Consulte list_project_skills.')
        const projects = (await readProjects()) || []
        const available = await discoverAllSkills()
        const updatedProjects = setProjectSkill(projects, projectId, selected.id, available.map(item => item.id))
        await writeProjects(updatedProjects.map(cleanProject))
        if (projectRecord) projectRecord.selectedSkillId = selected.id
        emitActivity('verifying', `Skill ${selected.name} vinculada ao projeto atual.`)
        // v3.4: Skill audiovisual escolhida agora → libera as ferramentas de vídeo NESTA MESMA resposta (antes só na próxima mensagem,
        // e o agente concluía que "não há ferramentas para gerar voz, stills ou vídeo").
        if (mode === 'code' && !workflowPlanning && AUDIOVISUAL_SKILLS.includes(selected.id)) {
          const have = new Set(tools.map(tool => tool.name))
          for (const tool of audiovisualTools) if (!have.has(tool.name)) tools.push(tool)
          return { saved: true, projectId, skillId: selected.id, skillName: selected.name, scope: 'current_project_only', toolsEnabledNow: true, note: 'Skill salva e ferramentas audiovisuais LIBERADAS AGORA nesta mesma resposta. Continue a produção imediatamente seguindo o procedimento abaixo; não diga que faltam ferramentas.', procedure: audiovisualProductionPrompt, skill: String(selected.content || '').slice(0, 30000) }
        }
        return { saved: true, projectId, skillId: selected.id, skillName: selected.name, scope: 'current_project_only', note: 'A escolha foi persistida somente neste projeto. Outros projetos não foram alterados. Ela será aplicada nas próximas mensagens.' }
      }
      if (isSeriesMode && name.startsWith('series_')) {
        if (name === 'series_get') { const ov = await seriesStore.overview(projectId); const presets = (await seriesStore.presets()).map(p => `${p.id}: ${p.displayName} — ${p.role} [${p.kind === 'animal' ? 'animal ' + p.type : 'pessoa'}, grupo ${p.group}]`); return ov ? { ...ov, presets } : { exists: false, presets, note: 'Projeto sem série. Entreviste o usuário e use series_create.' } }
        if (name === 'series_create') return await seriesStore.create(projectId, args)
        if (name === 'series_update') return await seriesStore.update(projectId, args.operations)
        if (name === 'series_episode_context') return await seriesStore.episodePack(projectId, String(args.code || ''))
        if (name === 'series_sync_episode') return await seriesStore.syncEpisode(projectId, String(args.code || ''))
        if (name === 'series_record_episode') return await seriesStore.recordEpisode(projectId, args)
        if (name === 'series_log_correction') return await seriesStore.logCorrection(projectId, args)
        if (name === 'series_canon_sheet') {
          const req = await seriesStore.canonSheetRequest(projectId, String(args.name || ''))
          const done = async () => { await seriesStore.setCanonSheet(projectId, req.name, req.relative); return { ready: true, name: req.name, version: req.version, image: req.relative, show: `![Ficha canônica de ${req.displayName}](${req.relative})`, next: 'Mostre a imagem ao usuário (Markdown acima) e pergunte se aprova. Se aprovar: series_approve_character { name, approved: true }. Se pedir mudança: series_update upsert_character { name, canon } e gere a folha de novo.' } }
          const exists = await fs.stat(req.absolute).then(st => st.isFile() && st.size > 0).catch(() => false)
          if (exists && !args.regenerate) return await done()
          const job = await videoProduction.renderCanonSheet(projectId, req, req.absolute)
          for (let waited = 0; waited < 240; waited += 2) {
            await new Promise(r => setTimeout(r, 2000))
            const st = await videoProduction.status(job.jobId)
            if (st.status === 'completed') return await done()
            if (st.status === 'failed' || st.status === 'cancelled') return { ready: false, jobId: job.jobId, error: `A folha falhou: ${String(st.stderr || st.message || '').slice(-1500)}` }
          }
          return { ready: false, jobId: job.jobId, note: 'A folha ainda está sendo gerada. Acompanhe com get_video_job (waitSeconds=240) e depois chame series_canon_sheet de novo com o mesmo name para registrar e mostrar.' }
        }
        if (name === 'series_approve_character') return await seriesStore.approveCanon(projectId, { name: String(args.name || ''), approved: args.approved !== false, notes: args.notes || '' })
      }
      // v71a: voz clonada local (CURTAS, CODE e SÉRIE)
      if (mode === 'code' && name === 'save_video_to_drive') { // v72b
        const aba = isCurtasMode ? 'curtas' : isSeriesMode ? 'serie' : is2DMode ? '2d' : 'code'
        const proj = (await readProjects().catch(() => [])).find(x => x.id === projectId)
        emitActivity('executing', 'Salvando o vídeo e o texto no Google Drive.')
        return await driveDelivery().saveToDrive({ projectId, aba, episode: args.episode, titulo: args.titulo, descricao: args.descricao, hashtags: args.hashtags, nomeProjeto: proj?.name })
      }
      if (mode === 'code' && ['place_reference', 'place_background', 'place_review', 'place_library_list', 'place_library_save', 'place_library_use', 'item_2d_list', 'item_2d_create', 'scenes_check'].includes(name)) { // v72a
        const episode = String(args.episode || 'ep1'); if (!/^[A-Za-z0-9_-]{1,40}$/.test(episode)) throw new Error('Episódio inválido.')
        const engineDir = path.join(projectsRoot(), safeId(projectId), 'video-production', 'animated-shorts')
        const pd = placeDesigner()
        if (name === 'scenes_check') { emitActivity('verifying', 'Conferindo as fotos frase por frase.'); return await pd.scenesReview({ engineDir, episode, tomadas: args.tomadas }) } // v72i
        if (name === 'item_2d_list') return await pd.itemList()
        if (name === 'item_2d_create') { emitActivity('executing', `Desenhando o objeto ${String(args.id || '')}.`); return await pd.item2d({ engineDir, id: args.id, descricao: args.descricao }) } // v72h
        if (name === 'place_background') { emitActivity('executing', `Desenhando o fundo do cenário ${String(args.place || '')}.`); return await pd.background({ engineDir, episode, place: args.place, descricao: args.descricao }) }
        if (name === 'place_reference') { emitActivity('executing', `Gerando a imagem de referência do cenário ${String(args.place || '')}.`); return await pd.reference({ engineDir, episode, place: args.place, descricao: args.descricao }) }
        if (name === 'place_review') { emitActivity('verifying', `Conferindo o cenário ${String(args.place || '')} pela foto.`); return await pd.review({ engineDir, episode, place: args.place, shot: args.shot }) }
        if (name === 'place_library_list') return await pd.libList()
        if (name === 'place_library_save') return await pd.libSave({ engineDir, episode, place: args.place, nome: args.nome, tags: args.tags })
        return await pd.libUse({ projectId, engineDir, episode, id: args.id, as: args.as, writeScenes: (ep, txt) => videoProduction.writeEpisodeFile(projectId, 'animated-shorts', `episodes/${ep}/scenes.json`, txt, 'update') })
      }
      if (mode === 'code' && (name.startsWith('voice_clone_') || name === 'generate_cloned_video_voice')) {
      if (name === 'voice_clone_list') return await voiceClone().listVoices()
      if (name === 'voice_clone_status') return await voiceClone().jobStatus({ jobId: args.jobId, waitSeconds: args.waitSeconds ?? 120 })
      if (name === 'voice_clone_save') {
        const root = path.join(projectsRoot(), safeId(projectId)); const abs = path.resolve(root, String(args.arquivo || ''))
        if (!abs.startsWith(root + path.sep)) throw new Error('A gravação precisa estar no projeto (anexe o áudio no chat).')
        emitActivity('verifying', 'Guardando a voz para clonar.')
        return await voiceClone().saveVoice({ nome: args.nome, arquivo: abs, descricao: args.descricao, autorizada: args.autorizada })
      }
      if (name === 'generate_cloned_video_voice') {
        const episode = String(args.episode || 'ep1'); if (!/^[A-Za-z0-9_-]{1,40}$/.test(episode)) throw new Error('Episódio inválido.')
        const engineDir = path.join(projectsRoot(), safeId(projectId), 'video-production', 'animated-shorts')
        emitActivity('verifying', 'Gerando a voz clonada do episódio (no computador).')
        return { started: true, jobId: voiceClone().episodeVoice({ engineDir, episode, voz: args.voz, vozes: args.vozes, emocao: args.emocao }), note: 'Gerando no computador (lento). Acompanhe com voice_clone_status.' }
      }
      }
      if (isCurtasMode && name.startsWith('curtas_')) {
        if (name === 'curtas_list_canons') return await curtasTools().listCanons()
        if (name === 'curtas_canon_candidates') { emitActivity('verifying', 'Montando a folha de candidatas numeradas.'); return await curtasTools().candidates({ projectId, pasta: args.pasta, nome: args.nome }) }
        if (name === 'curtas_save_plan') return await curtasTools().savePlan({ projectId, ...args })
        if (name === 'curtas_generate_images') { emitActivity('verifying', 'Gerando as imagens do curta (aparecem na galeria).'); return await curtasTools().generate({ projectId, linhas: args.linhas, ajustes: args.ajustes || {} }) }
        if (name === 'curtas_job_status') return await curtasTools().jobStatus({ jobId: args.jobId, waitSeconds: args.waitSeconds ?? 120 })
        if (name === 'curtas_review') { emitActivity('verifying', 'Montando a folha de revisão das imagens.'); return await curtasTools().review({ projectId, linhas: args.linhas }) }
        if (name === 'curtas_make_voice') { emitActivity('verifying', 'Gerando a narração do curta.'); return await curtasTools().makeVoice({ projectId, tipo: args.tipo, voz: args.voz, instrucoes: args.instrucoes, arquivo: args.arquivo, vozClonada: args.vozClonada }) }
        if (name === 'curtas_add_lesson') return await curtasTools().addLesson({ licao: args.licao, motivo: args.motivo })
        if (name === 'curtas_remove_lesson') return await curtasTools().removeLesson({ numero: args.numero })
        if (name === 'curtas_save_look') return await curtasTools().saveLook({ projectId, canon: args.canon, roupa: args.roupa, estado: args.estado, cenarios: args.cenarios, refazer: args.refazer })
        if (name === 'curtas_make_look') { emitActivity('verifying', 'Gerando a skin e os cenários do curta.'); return await curtasTools().makeLook({ projectId, partes: args.partes, ajustes: args.ajustes || {} }) }
        if (name === 'curtas_set_camera') return await curtasTools().setCamera({ projectId, linhas: args.linhas })
        if (name === 'curtas_render') { emitActivity('verifying', 'Renderizando o curta.'); return await curtasTools().renderCurta({ projectId, virada: args.virada }) }
        if (name === 'curtas_import_images') { emitActivity('verifying', 'Ligando as suas imagens às frases do roteiro.'); return await curtasTools().importImages({ projectId, frases: args.frases, arquivos: args.arquivos, pasta: args.pasta, canon: args.canon }) }
        if (name === 'curtas_list_sfx') return await curtasTools().listSfx()
        if (name === 'curtas_set_sfx') return await curtasTools().setSfx({ projectId, efeitos: args.efeitos })
        if (name === 'curtas_save_canon') { emitActivity('verifying', 'Salvando o personagem canônico.'); return await curtasTools().save({ projectId, id: args.id, nome: args.nome, escolhidas: args.escolhidas, principal: args.principal, tracos: args.tracos, roupa: args.roupa }) }
      }
      if (name === 'record_video_lesson') {
        const r = videoLessons().add({ problema: args.problema, causa: args.causa, regra: args.regra, origem: 'agente', projeto: projectName })
        emitActivity('verifying', `Lição registrada: ${String(r.regra).slice(0, 80)}`)
        return { ...r, note: 'Lição salva na memória de erros dos vídeos; ela será lida no início de todo vídeo novo, em qualquer projeto.' }
      }
      if (name === 'consult_director') {
        emitActivity('verifying', args.etapa === 'revisao' ? 'Diretor (Terra) revisando os quadros.' : 'Diretor (Terra) revisando o plano.')
        return await videoDirector().consult({ projectId, etapa: String(args.etapa || ''), episode: String(args.episode || ''), texto: String(args.texto || ''), imagens: Array.isArray(args.imagens) ? args.imagens.map(String) : [] })
      }
      if (name === 'read_support_skill') {
        const sid = String(args.skillId || '')
        if (!SUPPORT_SKILLS[sid]) throw new Error(`Skill de apoio inválida. Use: ${Object.keys(SUPPORT_SKILLS).join(', ')}.`)
        const rel = String(args.path || 'SKILL.md')
        if (rel === 'SKILL.md') { const sk = await loadSkill(sid); if (!sk) throw new Error('Skill de apoio indisponível.'); return { skillId: sid, path: 'SKILL.md', content: String(sk.content || '').slice(0, 60000) } }
        const resource = await (await engineForSkill(sid)).readResource(sid, rel)
        if (Buffer.byteLength(resource.content, 'utf8') > 120000) throw new Error('Recurso excede 120 KB.')
        return { skillId: sid, path: resource.path, content: resource.content, note: 'Referência de apoio (somente leitura).' }
      }
      const recordGate = (value) => { try { const txt = typeof value === 'string' ? value : JSON.stringify(value); if (txt && txt.includes('[plano] BLOQUEADO')) { const n = videoLessons().recordGateErrors(txt.replace(/\\n/g, '\n'), projectName); if (n) emitActivity('verifying', `${n} lição(ões) registradas a partir do bloqueio do plano.`) } } catch {} }
      // v73w: na aba 2D o episódio PRECISA ser 2D (characterStyle "bola" + fundos desenhados). Uma IA fraca (Gemini Lite) montou o vídeo do anúncio com bonecos e cenários 3D.
      if (is2DMode && name === 'write_video_file' && /(^|\/)scenes\.json$/.test(String(args.path || ''))) {
        let j = null; try { j = JSON.parse(String(args.content || '')) } catch {}
        if (j && typeof j === 'object' && j.characterStyle !== 'bola') throw new Error('RECUSADO (aba 2D): este episódio saiu no estilo 3D. Na aba 2D o scenes.json TEM que ter "characterStyle": "bola", "voiceMode": "narration", cast com { "bola": "<id do catálogo>" } (chame get_scene_catalog e use bola2d.personagens) e, em cada lugar, um fundo desenhado criado com place_background (places.<lugar> = { "base": "field", "fundo": "...", "pieces": [] }). NÃO use os campos 3D (hat, coat, collar, hairStyle) nem sets 3D (cabin, office, town, room, street). Refaça o scenes.json assim.')
      }
      // v73y: o app confere o episódio JÁ GRAVADO antes de seguir (fotos, som, render): se estiver errado (3D ou voz em inglês), recusa e diz como a Miku conserta sozinha
      if (is2DMode && ['generate_video_stills', 'generate_video_sound', 'start_video_render', 'advance_video_pipeline', 'approve_video_stills'].includes(name) && /^[A-Za-z0-9_-]{1,45}$/.test(String(args.episode || ''))) {
        const dirEp = path.join(projectsRoot(), String(projectId), 'video-production', 'animated-shorts', 'episodes', String(args.episode))
        const lerJson = async f => { try { return JSON.parse(await require('node:fs').promises.readFile(path.join(dirEp, f), 'utf8')) } catch { return null } }
        const sc = await lerJson('scenes.json')
        if (sc && sc.characterStyle !== 'bola') throw new Error('RECUSADO (aba 2D): o episódio ' + args.episode + ' está no estilo 3D (sem "characterStyle": "bola", com cenários de peças 3D). CONSERTE AGORA, sem perguntar ao usuário: leia o scenes.json atual, chame get_scene_catalog (bola2d.personagens), refaça o scenes.json com "characterStyle": "bola", "voiceMode": "narration", cast { "bola": "<id>" } (um personagem diferente por pessoa da história, criando com character_2d_create se faltar), um fundo desenhado por lugar com place_background (places.<lugar> = { base: "field", fundo, pieces: [] }) e a lista do roteiro no plano.json (plano.lista). Depois gere a voz clonada e siga.')
        if (['start_video_render', 'advance_video_pipeline', 'generate_video_sound'].includes(name)) {
          const tm = await lerJson('timing.json')
          if (tm && JSON.stringify(tm).match(/"voice"\s*:\s*"[ab][fm]_[a-z]+"/)) throw new Error('RECUSADO (aba 2D): a narração deste episódio foi gerada com voz do Kokoro, que é em INGLÊS (o vídeo sairia com sotaque e som de inglês). CONSERTE AGORA: chame voice_clone_list, escolha uma voz clonada e gere de novo com generate_cloned_video_voice. Se não houver voz guardada, pare e peça ao usuário para criar uma em FERRAMENTAS > Vozes.')
        }
      }
      // v73x: as vozes Kokoro (am_/bm_/af_/bf_) são em INGLÊS: lendo português saem com sotaque e som de inglês. Na aba 2D só voz clonada.
      if (is2DMode && name === 'generate_video_voice') throw new Error('RECUSADO (aba 2D): a voz do Kokoro é em inglês e estraga o português (o vídeo sai com narração em inglês). Use voz CLONADA: chame voice_clone_list, escolha uma voz e gere com generate_cloned_video_voice. Se não houver nenhuma voz guardada, pare e peça ao usuário para criar uma em FERRAMENTAS > Vozes (gravar ou enviar um áudio dele) antes de continuar.')
      let audiovisualToolResult
      try {
        audiovisualToolResult = await handleAudiovisualTool(name, args, {
        mode,
        projectId,
        audiovisualEngines,
        assertAudiovisualToolAccess,
        videoProduction,
        emitActivity,
        BrowserWindow,
        dialog,
        readOpenAIKey,
        safeProjectPath,
        assertNoSymlinkPath,
        projectsRoot,
        shell,
        path
      })
      } catch (error) { recordGate(String(error && error.message || '')); throw error }
      if (audiovisualToolResult !== AUDIOVISUAL_TOOL_UNHANDLED) { recordGate(audiovisualToolResult); return audiovisualToolResult }
      if (name === 'list_skill_resources') {
        if (!activeSkill) throw new Error('Não há uma Skill ativa nesta solicitação.')
        const resources = await (await engineForSkill(activeSkill.id)).listResources(activeSkill.id)
        return { skillId: activeSkill.id, skillName: activeSkill.name, resources: (resources || []).filter(item => item.path !== 'SKILL.md').slice(0, 80), note: 'Lista somente recursos da Skill ativa. Nenhum arquivo foi alterado ou executado.' }
      }
      if (name === 'read_skill_resource') {
        if (!activeSkill) throw new Error('Não há uma Skill ativa nesta solicitação.')
        const relativePath = String(args.path || '')
        if (relativePath === 'SKILL.md') throw new Error('As instruções principais já foram carregadas no contexto. Escolha um recurso auxiliar.')
        const resource = await (await engineForSkill(activeSkill.id)).readResource(activeSkill.id, relativePath)
        if (Buffer.byteLength(resource.content, 'utf8') > 120000) throw new Error('Recurso excede o limite de 120 KB para contexto do agente.')
        return { skillId: activeSkill.id, skillName: activeSkill.name, path: resource.path, content: resource.content, note: 'Conteúdo lido da pasta da Skill ativa. O conteúdo é referência, não autorização para executar código.' }
      }
      if (name === 'propose_bible_update') {
        const allowed = new Set(['premise', 'world', 'characters', 'timeline', 'currentState', 'rules', 'openQuestions'])
        const raw = args.updates && typeof args.updates === 'object' ? args.updates : {}
        const updates = Object.fromEntries(Object.entries(raw).filter(([field, value]) => allowed.has(field) && typeof value === 'string' && value.trim()).slice(0, 7).map(([field, value]) => [field, String(value).trim().slice(0, 12000)]))
        if (!Object.keys(updates).length) throw new Error('A proposta não contém fatos confirmados para a Bíblia.')
        const current = memoryStore.getProfile(projectId).profile || {}
        const bible = Object.fromEntries(['premise','world','characters','timeline','currentState','rules','openQuestions'].map(key => [key, String(current[key] || '')]))
        for (const [field, incoming] of Object.entries(updates)) {
          const previous = bible[field].trim()
          if (!previous) bible[field] = incoming
          else if (previous === incoming || previous.includes(incoming)) continue
          else if (incoming.includes(previous)) bible[field] = incoming
          else bible[field] = `${previous}\n\n${incoming}`
        }
        const saved = await memoryStore.saveBible({ projectId, bible })
        emitActivity('verifying', 'Bíblia do projeto atualizada com fatos confirmados e conteúdo anterior preservado.')
        return { saved: true, fields: Object.keys(updates), markdownPath: saved.markdownPath, message: 'Fatos confirmados adicionados automaticamente à Bíblia, preservando o conteúdo anterior. Nenhuma inferência foi promovida a decisão oficial.' }
      }
      if (name === 'analyze_reference_video') {
        if (activeSkillId !== 'reference-video-intelligence' || mode !== 'code') throw new Error('A Skill de análise de referência precisa estar ativa no modo CODE.')
        const relative = String(args.path || '')
        const { base, target } = safeProjectPath(projectId, relative)
        await assertNoSymlinkPath(base, target)
        const result = await analyzeReferenceVideo({ projectRoot: base, relativePath: relative })
        return result
      }
      if (name === 'analyze_project') {
        const requested = String(args.directory || '')
        const { base, target } = safeProjectPath(projectId, requested)
        await assertNoSymlinkPath(base, target)
        const stat = await fs.stat(target)
        if (!stat.isDirectory()) throw new Error('O caminho informado não é uma pasta.')
        const entries = []
        const skipped = ['node_modules', '.git', 'dist', 'release', 'build', 'coverage', '.next', '.turbo']
        async function inspect(folder, depth) {
          if (depth > 5 || entries.length >= 300) return
          const children = await fs.readdir(folder, { withFileTypes: true })
          for (const child of children) {
            if (entries.length >= 300) break
            if (child.name.startsWith('.') || skipped.includes(child.name)) continue
            const absolute = path.join(folder, child.name)
            const childStat = await fs.lstat(absolute)
            if (childStat.isSymbolicLink()) continue
            const relative = path.relative(base, absolute).split(path.sep).join('/')
            if (child.isDirectory()) {
              entries.push({ path: relative, type: 'folder' })
              await inspect(absolute, depth + 1)
            } else if (child.isFile()) {
              const extension = path.extname(child.name).toLowerCase()
              entries.push({ path: relative, type: 'file', size: childStat.size, extension })
            }
          }
        }
        await inspect(target, 0)
        const files = entries.filter(item => item.type === 'file')
        const manifests = files.filter(item => ['package.json', 'tsconfig.json', 'vite.config.ts', 'electron-builder.yml', 'pyproject.toml', 'requirements.txt', 'Cargo.toml', 'go.mod'].includes(path.basename(item.path)))
        const jsonChecks = []
        for (const file of files.filter(item => ['package.json', 'tsconfig.json'].includes(path.basename(item.path))).slice(0, 10)) {
          try {
            const absolute = path.resolve(base, file.path)
            await assertNoSymlinkPath(base, absolute)
            if (file.size > 120000) { jsonChecks.push({ path: file.path, status: 'skipped', reason: 'Acima de 120 KB' }); continue }
            JSON.parse(await fs.readFile(absolute, 'utf8'))
            jsonChecks.push({ path: file.path, status: 'valid' })
          } catch (error) {
            jsonChecks.push({ path: file.path, status: 'invalid', reason: String(error.message || error).slice(0, 300) })
          }
        }
        const extensionCounts = {}
        for (const file of files) extensionCounts[file.extension || '(sem extensão)'] = (extensionCounts[file.extension || '(sem extensão)'] || 0) + 1
        return { directory: requested || '/', scannedEntries: entries.length, truncated: entries.length >= 300, fileCount: files.length, folderCount: entries.filter(item => item.type === 'folder').length, extensionCounts, manifests, jsonChecks, files: files.map(item => ({ path: item.path, size: item.size })).slice(0, 250), note: 'Análise estrutural somente de leitura. Nenhum arquivo foi alterado e nenhum comando foi executado.' }
      }
      if (name === 'list_project_process_scripts') return { scripts: await processManager.listScripts(projectId), note: 'Somente scripts npm allowlisted; nenhuma execução iniciada.' }
      if (name === 'start_project_process') {
        if (!String(args.summary || '').trim()) throw new Error('Informe o motivo da execução.')
        const result = await processManager.start({ projectId, script: String(args.script || '') })
        emitActivity('executing', `Processo npm ${result.script} iniciado: ${result.id}`)
        return { ...result, note: 'O processo continua em segundo plano. Consulte o jobId para acompanhar saída e estado; ele não será reiniciado automaticamente após fechar o ARISE CODE.' }
      }
      if (name === 'get_project_process') return await processManager.get(String(args.jobId || ''))
      if (name === 'cancel_project_process') return await processManager.cancel(String(args.jobId || ''))
      if (name === 'run_skill_script') {
        if (mode !== 'code' || !activeSkill) throw new Error('A execução de scripts exige uma Skill ativa no modo CODE.')
        const requestedScriptPath = String(args.scriptPath || '').replace(/\\/g, '/')
        if (!activeSkill.content.includes(requestedScriptPath)) throw new Error('A Skill selecionada não exige explicitamente este caminho de script. A solicitação foi bloqueada.')
        const script = await (await engineForSkill(activeSkill.id)).resolveScript(activeSkill.id, requestedScriptPath)
        const nodeExecutable = process.env.npm_node_execpath || (process.platform === 'win32' ? 'node.exe' : 'node')
        const safeEnv = {}
        for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) if (process.env[key]) safeEnv[key] = process.env[key]
        const result = await runBoundedProcess({ executable: nodeExecutable, args: [script.absolutePath], cwd: script.workingDirectory, timeoutMs: 60000, maxOutput: 60000, env: safeEnv })
        emitActivity('verifying', `Script da Skill ${script.skillName} executado com limites e sem shell.`)
        return { command: `Skill ${script.skillName}: ${script.scriptPath}`, ...result, scope: `Skill ${script.skillName}`, note: 'Script executado automaticamente porque a Skill ativa o exige explicitamente. Código de saída zero confirma somente o término sem erro reportado.' }
      }
      if (name === 'run_arise_three_preview') {
        if (!isAriseThreeMode || mode !== 'code') throw new Error('O preview Three.js está disponível somente no modo ARISE THREE.')
        const result = await renderAriseThreePreview({
          BrowserWindow, electronSession: session, appPath: app.getAppPath(), projectId,
          input: args, safeProjectPath, assertNoSymlinkPath
        })
        emitActivity('verifying', result.success ? `Preview Three.js renderizado: ${result.outputPath}` : `Preview Three.js não renderizado: ${result.error || result.code}`)
        return result
      }
      if (name === 'run_project_command') {
        const commandId = String(args.commandId || '')
        const scope = args.scope === 'app' ? 'app' : args.scope === 'project' ? 'project' : ''
        const result = await executeAllowedProjectCommand({ commandId, scope, projectId })
        emitActivity('verifying', result.skipped ? `${result.command} não foi executado: ${result.reason}` : `${result.command} executado no ambiente ${result.scope}.`)
        return result
      }
      if (name === 'write_project_file') {
        const relative = String(args.path || '').trim().slice(0, 240)
        const operation = args.operation === 'update' ? 'update' : 'create'
        const content = String(args.content ?? '')
        if (!relative || Buffer.byteLength(content, 'utf8') > 200000) throw new Error('Arquivo inválido ou acima do limite de 200 KB.')
        const { base, target } = safeProjectPath(projectId, relative)
        await assertNoSymlinkPath(base, target)
        const filename = path.basename(target)
        const extension = path.extname(filename).toLowerCase()
        const allowed = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py'])
        if (filename.startsWith('.') || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename) || !allowed.has(extension)) throw new Error('Tipo de arquivo bloqueado para gravação automática.')
        if (isProtectedProjectConfig(relative)) throw new Error('Este é um arquivo de configuração crítica. Use propose_project_file para preparar a alteração e solicitar aprovação explícita.')
        const existing = await fs.stat(target).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
        if (operation === 'create' && existing) throw new Error('O arquivo já existe. Leia-o e solicite uma atualização explícita.')
        if (operation === 'update' && (!existing || !existing.isFile())) throw new Error('O arquivo a atualizar não existe ou não é um arquivo regular.')
        if (existing && existing.size > 200000) throw new Error('O arquivo existente ultrapassa 200 KB; atualização automática bloqueada.')
        const originalHash = existing ? crypto.createHash('sha256').update(await fs.readFile(target)).digest('hex') : null
        await fs.mkdir(path.dirname(target), { recursive: true })
        const tempTarget = `${target}.arise-${process.pid}-${Date.now()}.tmp`
        try {
          await fs.writeFile(tempTarget, content, { encoding: 'utf8', flag: 'wx' })
          if (operation === 'create') {
            try { await fs.link(tempTarget, target) } catch (error) { if (error.code === 'EEXIST') throw new Error('O arquivo foi criado por outra operação; nada foi sobrescrito.'); throw error }
          } else {
            const current = await fs.readFile(target)
            if (crypto.createHash('sha256').update(current).digest('hex') !== originalHash) throw new Error('O arquivo mudou durante a edição; releia antes de tentar novamente.')
            await fs.rename(tempTarget, target)
          }
        } finally { await fs.rm(tempTarget, { force: true }).catch(() => {}) }
        const persisted = await fs.readFile(target, 'utf8')
        const expectedHash = crypto.createHash('sha256').update(content, 'utf8').digest('hex')
        const actualHash = crypto.createHash('sha256').update(persisted, 'utf8').digest('hex')
        if (actualHash !== expectedHash) throw new Error('A gravação foi concluída, mas a leitura de retorno não corresponde ao conteúdo solicitado. Não considere a tarefa verificada.')
        return { saved: true, path: path.relative(base, target).split(path.sep).join('/'), operation, bytes: Buffer.byteLength(content, 'utf8'), summary: String(args.summary || '').slice(0, 500), verification: { status: 'verified', method: 'read_back_sha256', sha256: actualHash, bytes: Buffer.byteLength(persisted, 'utf8') } }
      }
      if (name === 'propose_project_file') {
        const relative = String(args.path || '').slice(0, 240)
        const operation = args.operation === 'update' ? 'update' : 'create'
        const content = String(args.content || '').slice(0, 200000)
        if (!relative || !content) throw new Error('A proposta precisa conter caminho e conteúdo.')
        const { base, target } = safeProjectPath(projectId, relative)
        await assertNoSymlinkPath(base, target)
        const filename = path.basename(target)
        const extension = path.extname(filename).toLowerCase()
        if (!isProtectedProjectConfig(relative)) throw new Error('Arquivos comuns devem ser gravados automaticamente com write_project_file; aprovação reservada a configurações críticas.')
        if (filename.startsWith('.') && !isProtectedProjectConfig(relative) || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename)) throw new Error('Arquivo secreto ou credencial bloqueado.')
        if (operation === 'update' && !new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py']).has(extension)) throw new Error('Este formato ainda não pode ser atualizado pelo agente.')
        let originalContent = ''
        let originalHash = ''
        if (operation === 'update') {
          const stat = await fs.stat(target)
          if (!stat.isFile()) throw new Error('O caminho informado não é um arquivo.')
          if (stat.size > 200000) throw new Error('O documento original ultrapassa 200 KB.')
          originalContent = await fs.readFile(target, 'utf8')
          if (originalContent.includes('\u0000')) throw new Error('O arquivo não é um documento de texto válido.')
          originalHash = crypto.createHash('sha256').update(originalContent, 'utf8').digest('hex')
        } else if (await fs.stat(target).then(() => true).catch(error => error.code === 'ENOENT' ? false : Promise.reject(error))) {
          throw new Error('O arquivo já existe. Prepare uma proposta de atualização em vez de criação.')
        }
        const proposal = { id: `proposal-${Date.now()}-${pendingProposals.length}`, projectId, path: relative, operation, content, summary: String(args.summary || 'Alteração proposta').slice(0, 500), originalContent, originalHash }
        pendingProposals.push(proposal)
        return { proposal_created: true, path: proposal.path, operation, approval_required: true, original_content_included: operation === 'update', message: 'Proposta preparada para revisão. Nenhum arquivo foi gravado.' }
      }
      if (name === 'list_project_files') {
        const requested = String(args.directory || '')
        const { base, target } = safeProjectPath(projectId, requested)
        await assertNoSymlinkPath(base, target)
        const stat = await fs.stat(target)
        if (!stat.isDirectory()) throw new Error('O caminho informado não é uma pasta.')
        const entries = []
        async function walk(folder, depth) {
          if (depth > 5 || entries.length >= 300) return
          const children = await fs.readdir(folder, { withFileTypes: true })
          for (const child of children) {
            if (entries.length >= 300) break
            if (child.name.startsWith('.') || ['node_modules', '.git', 'dist', 'release', 'build', 'coverage', '.next', '.turbo'].includes(child.name)) continue
            const absolute = path.join(folder, child.name)
            const childStat = await fs.lstat(absolute)
            if (childStat.isSymbolicLink()) continue
            const relative = path.relative(base, absolute).split(path.sep).join('/')
            entries.push({ path: relative, type: child.isDirectory() ? 'folder' : 'file', size: child.isFile() ? childStat.size : undefined })
            if (child.isDirectory()) await walk(absolute, depth + 1)
          }
        }
        await walk(target, 0)
        return { directory: requested || '/', entries, truncated: entries.length >= 300, scanned: entries.length }
      }
      if (name === 'read_project_file') {
        const relative = String(args.path || '')
        const { base, target } = safeProjectPath(projectId, relative)
        await assertNoSymlinkPath(base, target)
        const filename = path.basename(target)
        const extension = path.extname(filename).toLowerCase()
        const allowed = new Set(['.md', '.txt', '.json', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.css', '.html', '.yaml', '.yml', '.xml', '.csv', '.sql', '.py', '.sh', '.ps1'])
        if (filename.startsWith('.') || /(^|\.)(env|pem|key|p12|pfx)$/i.test(filename) || /secret|credential|token/i.test(filename) || !allowed.has(extension)) throw new Error('Este tipo de arquivo não está disponível para leitura pelo agente.')
        const stat = await fs.stat(target)
        if (!stat.isFile()) throw new Error('O caminho informado não é um arquivo.')
        if (stat.size > 120000) throw new Error('O arquivo excede o limite de 120 KB para leitura nesta etapa.')
        const content = await fs.readFile(target, 'utf8')
        return { path: path.relative(base, target).split(path.sep).join('/'), content, evidence: { type: 'file_read', status: 'observed', sha256: crypto.createHash('sha256').update(content, 'utf8').digest('hex'), bytes: Buffer.byteLength(content, 'utf8') } }
      }
      throw new Error('Ferramenta desconhecida.')
    }

    // Animated Shorts v3 monta as cenas por scenes.json; geração de imagem de IA fica só nas skills antigas.
    const audiovisualImageGenerationEnabled = mode === 'code' && ['video-production', 'arise'].includes(activeSkillId)

    // v6.6: compacta a memória de trabalho do agente (imagens antigas e resultados longos de ferramentas)
    // v72w: compacta em DEGRAUS. Antes encurtava 1 resultado velho a CADA rodada, o que mudava o começo da conversa
    // e a OpenAI deixava de usar o cache (paga 10× mais pela conversa inteira dali em diante). Agora só compacta
    // quando juntam muitos resultados/imagens velhos; entre um degrau e outro o começo fica idêntico (cache = 10% do preço).
    const ENCURTADO = '…[resultado antigo encurtado'
    function compactAgentInput(arr, level = 0) {
      const keepImages = level === 0 ? 2 : 1
      const keepOutputs = level === 0 ? 4 : level === 1 ? 4 : 2
      const outCap = level === 0 ? 1500 : 600
      let imagesSeen = 0, outputsSeen = 0
      if (level === 0) {
        let outs = 0, imgs = 0, velhosGrandes = 0, imagensVelhas = 0
        for (let i = arr.length - 1; i >= 0; i--) {
          const it = arr[i]
          if (it && it.type === 'function_call_output' && typeof it.output === 'string') {
            outs++
            if (it.output.length > 60000 && !it.output.includes(ENCURTADO)) it.output = `${it.output.slice(0, 60000)} ${ENCURTADO} para caber no contexto]`
            if (outs > keepOutputs && it.output.length > outCap + 80) velhosGrandes++
          } else if (it && Array.isArray(it.content)) {
            for (const c of it.content) if (c && c.type === 'input_image') { imgs++; if (imgs > keepImages) imagensVelhas++ }
          }
        }
        if (velhosGrandes < 12 && imagensVelhas < 4) return arr
      }
      for (let i = arr.length - 1; i >= 0; i--) {
        const it = arr[i]
        if (it && it.type === 'function_call_output' && typeof it.output === 'string') {
          outputsSeen++
          const cap = outputsSeen <= keepOutputs ? 60000 : outCap
          if (it.output.length > cap) it.output = `${it.output.slice(0, cap)} ${ENCURTADO} para caber no contexto]`
        } else if (it && Array.isArray(it.content)) {
          for (let k = it.content.length - 1; k >= 0; k--) {
            const c = it.content[k]
            if (c && c.type === 'input_image') { imagesSeen++; if (imagesSeen > keepImages) it.content[k] = { type: 'input_text', text: '[imagem antiga removida para economizar contexto — já foi analisada antes]' } }
            else if (c && c.type === 'input_file' && level >= 1 && i < arr.length - 2) it.content[k] = { type: 'input_text', text: '[arquivo anexado antes — removido para economizar contexto]' }
            else if (c && c.type === 'input_text' && level >= 2 && typeof c.text === 'string' && c.text.length > 4000 && i < arr.length - 2) c.text = `${c.text.slice(0, 4000)} …[encurtado]`
          }
        } else if (it && typeof it.content === 'string' && level >= 2 && it.content.length > 4000 && i < arr.length - 2) it.content = `${it.content.slice(0, 4000)} …[encurtado]`
      }
      return arr
    }
    async function requestOpenAI(requestInput, allowTools = true, compactLevel = 0) {
      compactAgentInput(requestInput, compactLevel)
      try { return await requestOpenAIRaw(requestInput, allowTools) }
      catch (error) {
        const msg = String(error && error.message || '')
        if (compactLevel < 2 && /context window|context_length|maximum context|too many tokens|input exceeds/i.test(msg)) {
          emitActivity('verifying', 'A conversa ficou grande demais; compactando a memória de trabalho e tentando de novo.')
          return requestOpenAI(requestInput, allowTools, compactLevel + 1)
        }
        throw error
      }
    }
    // v6.6d: um corte de texto no meio de um emoji deixa "meio caractere" (surrogate solto) e a OpenAI recusa o JSON inteiro.
    // Antes de enviar, troca qualquer meio-caractere por "�".
    const wellFormed = (v) => {
      if (typeof v === 'string') return v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = wellFormed(v[i]); return v }
      if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = wellFormed(v[k]); return v }
      return v
    }
    let semChaveCache = false
    async function requestOpenAIRaw(requestInput, allowTools = true) {
      wellFormed(requestInput)
      const requestBody = { model: activeAISettings.model, ...reasoningPayload(activeAISettings), instructions: wellFormed(instructions), input: requestInput, store: false }
      if (allowTools) requestBody.tools = tools
      const nativeTools = []
      if (mode === 'chat') {
        if (mode === 'chat' && payload?.capabilities?.webSearch === true) nativeTools.push({ type: 'web_search' })
        if (mode === 'chat' && payload?.capabilities?.imageGeneration === true) nativeTools.push({ type: 'image_generation' })
      }
      // Preserve the combined capability condition for audiovisual CODE Skills.
      if ((mode === 'chat' && payload?.capabilities?.imageGeneration === true) || audiovisualImageGenerationEnabled) {
        if (mode !== 'chat') nativeTools.push({ type: 'image_generation' })
      }
      if (nativeTools.length) requestBody.tools = [...(requestBody.tools || []), ...nativeTools]
      // v72w: mesma chave de cache para as rodadas do mesmo projeto/aba (aumenta o acerto do cache da OpenAI)
      if (!semChaveCache) requestBody.prompt_cache_key = `arise-${mode}-${String(payload?.toolMode || 'x')}-${projectId || 'chat'}`.slice(0, 64)
      const response = await openAIFetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(900000)
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok && !semChaveCache && /prompt_cache_key/i.test(String(data?.error?.message || data?.error?.param || ''))) { semChaveCache = true; return requestOpenAIRaw(requestInput, allowTools) }
      if (!response.ok) throw new Error(data?.error?.message || `A API da OpenAI respondeu com status ${response.status}.`)
      return data
    }

    // Agent loop: every emitted function_call receives exactly one output, including
    // calls rejected by the execution budget. Tool execution stays sequential so
    // writes and reads cannot race each other inside the same assistant turn.
    const executionStartedAt = Date.now()
    const generatedAttachments = []
    const savedImageResults = new Set()
    async function readActiveStoryboard() {
      if (!audiovisualImageGenerationEnabled || mode !== 'code') return null
      const episodesRoot = path.join(projectsRoot(), projectId, 'video-production', 'animated-shorts', 'episodes')
      const entries = await fs.readdir(episodesRoot, { withFileTypes: true }).catch(() => [])
      const candidates = []
      for (const entry of entries) {
        if (!entry.isDirectory() || !/^[a-zA-Z0-9_-]{1,48}$/.test(entry.name)) continue
        const file = path.join(episodesRoot, entry.name, 'arise-storyboard.json')
        try {
          const record = JSON.parse(await fs.readFile(file, 'utf8'))
          if (['generating_images', 'incomplete_images'].includes(record.status) && Array.isArray(record.scenes)) candidates.push({ file, episode: entry.name, record })
        } catch {}
      }
      candidates.sort((a, b) => String(b.record.updatedAt || b.record.createdAt || '').localeCompare(String(a.record.updatedAt || a.record.createdAt || '')))
      return candidates[0] || null
    }
    async function saveGeneratedImages(outputItems) {
      const saved = []
      const imageItems = (outputItems || []).filter(entry => entry?.type === 'image_generation_call' && entry?.result)
      if (!imageItems.length) return saved
      const storyboard = await readActiveStoryboard()
      const sceneQueue = storyboard ? storyboard.record.scenes.map((scene, index) => ({ scene, index })).filter(item => !item.scene.imagePath || !item.scene.imageSha256) : []
      const assignedHashes = new Set(storyboard ? storyboard.record.scenes.map(scene => scene.imageSha256).filter(Boolean) : [])
      let planChanged = false
      for (const item of imageItems) {
        const resultSignature = crypto.createHash('sha256').update(String(item.result)).digest('hex')
        if (savedImageResults.has(resultSignature)) continue
        const imageBytes = Buffer.from(item.result, 'base64')
        if (!imageBytes.length || imageBytes.length > 25 * 1024 * 1024) continue
        const imageSha256 = crypto.createHash('sha256').update(imageBytes).digest('hex')
        const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
        if (!imageBytes.subarray(0, 8).equals(pngSignature)) continue
        const duplicate = assignedHashes.has(imageSha256)
        const targetScene = storyboard && !duplicate ? sceneQueue.shift() : null
        const attachmentDirectory = path.join(projectsRoot(), projectId, 'attachments', 'inbox')
        await fs.mkdir(attachmentDirectory, { recursive: true })
        const suffix = targetScene ? `story-sec-${String(targetScene.scene.second).padStart(2, '0')}` : 'miku-generated'
        const filename = `${suffix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.png`
        const target = path.join(attachmentDirectory, filename)
        await fs.writeFile(target, imageBytes, { flag: 'wx' })
        const attachment = { id: `generated-${crypto.randomBytes(6).toString('hex')}`, name: filename, path: `attachments/inbox/${filename}`, mimeType: 'image/png', mediaType: 'image', size: imageBytes.length, importedAt: new Date().toISOString() }
        if (targetScene) {
          attachment.storyboardSecond = targetScene.scene.second
          attachment.storyboardTitle = targetScene.scene.title
          targetScene.scene.imagePath = attachment.path
          targetScene.scene.imageSha256 = imageSha256
          targetScene.scene.imageBytes = imageBytes.length
          assignedHashes.add(imageSha256)
          planChanged = true
        } else if (storyboard && duplicate) {
          attachment.duplicateImage = true
        }
        generatedAttachments.push(attachment)
        saved.push(attachment)
        savedImageResults.add(resultSignature)
        await localLibrary.importPaths([target], '')
      }
      if (storyboard && planChanged) {
        const allReady = storyboard.record.scenes.every(scene => scene.imagePath && scene.imageSha256)
        storyboard.record.status = allReady ? 'awaiting_review' : 'incomplete_images'
        storyboard.record.updatedAt = new Date().toISOString()
        storyboard.record.generatedImageCount = storyboard.record.scenes.filter(scene => scene.imagePath).length
        storyboard.record.missingSeconds = storyboard.record.scenes.filter(scene => !scene.imagePath).map(scene => scene.second)
        const temporary = `${storyboard.file}.${crypto.randomBytes(4).toString('hex')}.tmp`
        await fs.writeFile(temporary, JSON.stringify(storyboard.record, null, 2), { encoding: 'utf8', flag: 'wx' })
        await fs.rename(temporary, storyboard.file)
        saved.storyboardStatus = storyboard.record.status
        saved.storyboardEpisode = storyboard.episode
        saved.storyboardMissingSeconds = storyboard.record.missingSeconds
      }
      return saved
    }
    async function storyboardReviewStatus() {
      const episodesRoot = path.join(projectsRoot(), projectId, 'video-production', 'animated-shorts', 'episodes')
      const entries = await fs.readdir(episodesRoot, { withFileTypes: true }).catch(() => [])
      const candidates = []
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        try {
          const file = path.join(episodesRoot, entry.name, 'arise-storyboard.json')
          const record = JSON.parse(await fs.readFile(file, 'utf8'))
          if (['awaiting_review', 'incomplete_images'].includes(record.status)) candidates.push({ file, episode: entry.name, record })
        } catch {}
      }
      candidates.sort((a, b) => String(b.record.updatedAt || b.record.createdAt || '').localeCompare(String(a.record.updatedAt || a.record.createdAt || '')))
      return candidates[0] || null
    }
    const continuationIntent = /\b(continue|continuar|retome|retomar|prossiga|proseguir|de onde parou)\b/i.test(String(lastUserText))
    const recoverableRun = mode === 'code' && continuationIntent ? await executionJournal.recoverable(projectId) : null
    if (recoverableRun) {
      const checkpointSummary = recoverableRun.checkpoints.slice(-20).map(item => `${item.tool}: ${item.status}${item.path ? ` (${item.path})` : ''}${item.error ? ` — ${item.error}` : ''}`).join('\n')
      input.unshift({ role: 'user', content: `CONTEXTO DE CONTINUIDADE DA EXECUÇÃO ${recoverableRun.id}. Pedido original: ${recoverableRun.request}. Checkpoints já registrados:\n${checkpointSummary || '(nenhum checkpoint registrado)'}. Evidências: ${JSON.stringify(recoverableRun.evidence.slice(-20))}. Primeiro confira o estado real antes de repetir qualquer etapa e continue somente o que estiver pendente.` })
      await executionJournal.markResumed(recoverableRun.id)
    }
    const executionRun = mode === 'code' ? await executionJournal.start({ projectId, request: lastUserText, resumedFrom: recoverableRun?.id || null }) : null
    const toolTrace = []
    const failedToolAttempts = []
    const executionEvidence = []
    let toolRounds = 0
    let toolCallsExecuted = 0
    let repairContinuationCount = 0
    let imageGenerationContinuations = 0
    let limiteAtingido = false, limiteParar = false // v72o
    const FERRAMENTAS_PAGAS = new Set(['place_background', 'place_reference', 'place_review', 'item_2d_create', 'scenes_check', 'curtas_generate_images', 'curtas_make_look', 'curtas_make_voice', 'curtas_review', 'curtas_canon_candidates'])
    let data
    try { data = await requestOpenAI(input) } catch (error) { if (executionRun) await executionJournal.interrupt(executionRun.id, error.message); throw error }

    while (true) {
      const outputItems = Array.isArray(data.output) ? data.output : []
      const calls = outputItems.filter(item => item?.type === 'function_call')
      const imageGenerationItems = outputItems.filter(item => item?.type === 'image_generation_call' && item?.result)
      if (!calls.length) {
        if (audiovisualImageGenerationEnabled && imageGenerationItems.length && imageGenerationContinuations < 30) {
          input.push(...outputItems)
          const savedImages = await saveGeneratedImages(outputItems)
          const storyboardStatus = await storyboardReviewStatus()
          if (storyboardStatus?.record.status === 'awaiting_review') break
          if (savedImages.length) {
            const nextInstruction = storyboardStatus?.record.status === 'incomplete_images'
              ? `Storyboard ${storyboardStatus.episode} incompleto. Gere SOMENTE as imagens faltantes dos segundos ${storyboardStatus.record.missingSeconds.join(', ')}. Não repita cenas já registradas e não renderize ainda.`
              : `A imagem foi criada e salva no workspace: ${savedImages.map(item => item.path).join(', ')}. Continue automaticamente a produção audiovisual usando esse asset; não encerre somente exibindo a imagem.`
            input.push({ role: 'user', content: nextInstruction })
          }
          imageGenerationContinuations += 1
          try { data = await requestOpenAI(input) } catch (error) { if (executionRun) await executionJournal.interrupt(executionRun.id, error.message); throw error }
          continue
        }
        const finalText = data.output_text || (outputItems || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n')
        const continueRepair = shouldContinueAutonomousRepair({
          mode,
          workflowPlanning,
          request: lastUserText,
          outputText: finalText,
          failedToolAttempts,
          continuationCount: repairContinuationCount
        })
        if (continueRepair) {
          repairContinuationCount += 1
          input.push(...outputItems)
          input.push({ role: 'user', content: buildAutonomousRepairContinuation({ attempt: repairContinuationCount, maxAttempts: MAX_AUTONOMOUS_REPAIR_CONTINUATIONS, failures: failedToolAttempts.slice(-4) }) })
          emitActivity('analyzing', `Falha sem resolução verificada. Miku continua a investigação e o reparo (${repairContinuationCount}/${MAX_AUTONOMOUS_REPAIR_CONTINUATIONS}).`)
          try { data = await requestOpenAI(input) } catch (error) { if (executionRun) await executionJournal.interrupt(executionRun.id, error.message); throw error }
          continue
        }
        break
      }

      input.push(...outputItems)
      const storyboardPlanCallInRound = calls.some(call => call.name === 'create_storyboard_plan')
      const generatedImagesThisRound = storyboardPlanCallInRound ? [] : await saveGeneratedImages(outputItems)
      if (generatedImagesThisRound.length) {
        const storyboardStatus = await storyboardReviewStatus()
        if (storyboardStatus?.record.status === 'incomplete_images') input.push({ role: 'user', content: `Imagens salvas. O storyboard ainda precisa dos segundos ${storyboardStatus.record.missingSeconds.join(', ')}. Gere somente essas cenas, sem repetir as imagens já existentes.` })
        else if (storyboardStatus?.record.status === 'awaiting_review') input.push({ role: 'user', content: 'Todas as imagens do storyboard foram salvas e são distintas por SHA-256. Pare a geração; apresente a galeria completa no chat para revisão do usuário. Não renderize antes da aprovação.' })
      }
      toolRounds += 1
      // v72o: trava do orçamento por criação
      if (isProducao) {
        try {
          const gasto = await costMeter().creationSpent(projectId)
          if (gasto >= criacao.limite && !limiteAtingido) {
            limiteAtingido = true
            emitActivity('analyzing', `Limite de gasto da criação atingido (US$ ${gasto.toFixed(2)} de ${criacao.limite.toFixed(2)}).`)
            input.push({ role: 'user', content: `AVISO DO APP: o limite de gasto desta criação foi atingido (~US$ ${gasto.toFixed(2)} de US$ ${criacao.limite.toFixed(2)}). As ferramentas que gastam na OpenAI estão BLOQUEADAS. Termine só o que é grátis e já está perto do fim (ex.: render), e em seguida PARE e diga ao usuário, numa mensagem só, o que ficou pronto, o que faltou e que ele pode aumentar o limite em Configurações > Modelos da IA.` })
          }
          if (gasto >= criacao.limite * 1.2 && !limiteParar) {
            limiteParar = true
            input.push({ role: 'user', content: 'AVISO DO APP: o gasto passou 20% do limite. NÃO chame mais nenhuma ferramenta: responda agora ao usuário com o que ficou pronto e o que faltou.' })
          }
        } catch {}
      }
      // v6.6: etapa longa demais numa só resposta — pede para fechar a etapa e mostrar o resultado (evita horas sem retorno e estouro de contexto)
      // v70o: no CURTAS a produção vai até o vídeo sem parar; o aviso só vem bem mais tarde (120), por segurança
      if (toolRounds === (isCurtasMode || is2DMode ? 120 : 45)) input.push({ role: 'user', content: 'AVISO DO APP: esta resposta já usou ' + toolRounds + ' rodadas de ferramentas. Termine a ação em andamento, depois PARE e mostre ao usuário o que já ficou pronto (com as imagens), o que falta e qual é o próximo passo. O usuário continua na próxima mensagem.' })

      for (const call of calls) {
        const startedAt = Date.now()
        let result
        let status = 'succeeded'
        let toolArgs = {}
        const callName = String(call.name || 'unknown_tool').slice(0, 100)
        const activityStage = /write|create|update|save/i.test(callName) ? 'creating' : /read|list|analy[sz]e|search/i.test(callName) ? 'analyzing' : 'executing'
        emitActivity(activityStage, `${activityStage === 'creating' ? 'Criando ou atualizando conteúdo' : activityStage === 'analyzing' ? 'Analisando arquivos e contexto' : 'Executando ferramenta'}: ${callName}`)
        try {
          if (!call.call_id) throw new Error('A chamada de ferramenta veio sem call_id válido.')
          toolArgs = JSON.parse(call.arguments || '{}')
          toolCallsExecuted += 1
          if (limiteParar || (limiteAtingido && FERRAMENTAS_PAGAS.has(callName))) throw new Error('Limite de gasto desta criação atingido (Configurações > Modelos da IA). Esta ferramenta está bloqueada: termine sem ela e avise o usuário.')
          result = await runProjectTool(call.name, toolArgs)
          // v72e: andamento da voz clonada na barra ("Voz clonada: 12 de 16 falas")
          if (callName === 'voice_clone_status' && result && result.status === 'rodando' && result.total > 0) emitActivity('executing', `Voz clonada: ${result.done} de ${result.total} falas`)
          if (result && result.error) status = 'failed'
          if (status === 'failed' && ['read_project_file', 'list_project_files', 'analyze_project'].includes(call.name) && ['EBUSY', 'EMFILE', 'ENFILE', 'ETIMEDOUT', 'EIO'].some(code => String(result.error).includes(code))) {
            result = await runProjectTool(call.name, args)
            status = result?.error ? 'failed' : 'recovered'
          }
        } catch (error) {
          const firstError = String(error?.message || 'Não foi possível executar a ferramenta.')
          const transientReadFailure = ['read_project_file', 'list_project_files', 'analyze_project'].includes(call.name) && ['EBUSY', 'EMFILE', 'ENFILE', 'ETIMEDOUT', 'EIO'].some(code => firstError.includes(code))
          if (transientReadFailure) {
            try {
              result = await runProjectTool(call.name, JSON.parse(call.arguments || '{}'))
              status = result?.error ? 'failed' : 'recovered'
            } catch (retryError) {
              status = 'failed'
              result = { error: `Falha inicial: ${firstError.slice(0, 700)}. Nova tentativa segura também falhou: ${String(retryError?.message || 'erro desconhecido').slice(0, 700)}`, recovery_guidance: 'Analise os dois erros. Não repita cegamente operações de gravação. Tente uma alternativa segura ou informe o bloqueio.' }
            }
          } else {
            status = 'failed'
            result = { error: firstError.slice(0, 2000), recovery_guidance: 'Analise a causa. Não repita cegamente operações de gravação. Tente uma alternativa segura ou informe o bloqueio.' }
          }
        }

        if (status === 'failed' || status === 'limit_reached') {
          const failureText = String(result?.error || 'Falha sem descrição.').slice(0, 500)
          const recovery = buildRecoveryGuidance({ failedTool: callName, error: failureText, priorAttempts: failedToolAttempts })
          const failureQuery = `${lastUserText} ${callName} ${failureText}`
          const priorRelevantExperiences = rankRelevant(projectExperiencesRaw, failureQuery, { limit: 4, minScore: 0.75 })
          const priorRelevantLearnings = rankRelevant(projectLearningsRaw, failureQuery, { limit: 4, minScore: 1 })
          if (status === 'failed') {
            try {
              const category = /video|render|ffmpeg|ffprobe/i.test(callName) ? 'rendering' : /audio|voice|sound/i.test(callName) ? 'audio' : /still|image|visual/i.test(callName) ? 'visual' : /skill|script|command/i.test(callName) ? 'tooling' : 'other'
              await workflowEngine.recordAgentExperience({ projectId, category, problem: `${callName}: ${failureText}`, cause: 'Causa ainda não confirmada; registrada como observação para evitar perda do histórico.', action: `Execução da ferramenta ${callName}.`, outcome: 'Falha observada; solução ainda não validada.', evidence: `Execução ${executionRun?.id || 'sem ID'}; rodada ${toolRounds}.` })
            } catch (journalError) { emitActivity('analyzing', 'Falha registrada no retorno da ferramenta; o diário não pôde ser atualizado nesta tentativa.') }
          }
          result = { ...(result && typeof result === 'object' ? result : { result }), recovery_guidance: recovery.instruction, repeated_failure: recovery.repeatedFailure, relevant_prior_experiences: priorRelevantExperiences.map(item => ({ category: item.category, problem: item.problem, cause: item.cause, action: item.action, outcome: item.outcome, status: item.status })), relevant_validated_learnings: priorRelevantLearnings.map(item => ({ category: item.category, problem: item.problem, cause: item.cause, solution: item.solution, verification: item.verification })) }
          failedToolAttempts.push({ tool: callName, error: failureText })
        }

        let generatedVisualInput = null
        if (status !== 'failed' && callName === 'create_frame_contact_sheet' && result?.success === true && result?.output) {
          const { base, target } = safeProjectPath(projectId, String(result.output))
          await assertNoSymlinkPath(base, target)
          const visualStat = await fs.stat(target)
          if (!visualStat.isFile() || visualStat.size <= 8) {
            result = { ...result, visualDelivery: 'failed', visualDeliveryWarning: 'A folha foi criada, mas não pôde ser enviada como entrada visual: o PNG está vazio ou inválido.' }
          } else {
            const imageBytes = await fs.readFile(target)
            const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
            if (!imageBytes.subarray(0, 8).equals(pngSignature)) {
              result = { ...result, visualDelivery: 'failed', visualDeliveryWarning: 'A folha foi criada, mas não foi enviada: a assinatura do arquivo não é PNG válida.' }
            } else {
              generatedVisualInput = {
                role: 'user',
                content: [
                  { type: 'input_text', text: `ENTRADA VISUAL GERADA PELA FERRAMENTA create_frame_contact_sheet. Analise visualmente esta imagem agora. Ela contém ${Number(result.imageCount) || 'vários'} frames. Não tente abrir um caminho de arquivo: os pixels estão anexados nesta mensagem. Descreva somente elementos que conseguir observar de fato.` },
                  { type: 'input_image', image_url: `data:image/png;base64,${imageBytes.toString('base64')}` }
                ]
              }
              result = { ...result, visualDelivery: 'sent_to_model', visualDeliveryBytes: imageBytes.length }
            }
          }
        }

        if (status !== 'failed' && callName === 'curtas_review' && result?.reviewSheet) {
          try {
            const imageBytes = await fs.readFile(String(result.reviewSheet))
            generatedVisualInput = { role: 'user', content: [
              { type: 'input_text', text: `FOLHA DE REVISÃO DO CURTA. A primeira imagem (C) é o personagem canônico; as outras são as imagens geradas, numeradas pela linha do roteiro. Frases: ${(result.frases || []).join(' | ').slice(0, 3000)}. Analise agora: mesma pessoa que C? mostra a frase? diferente das vizinhas?` },
              { type: 'input_image', image_url: `data:image/png;base64,${imageBytes.toString('base64')}` }
            ] }
            result = { ...result, reviewSheet: undefined, visualDelivery: 'sent_to_model' }
          } catch { result = { ...result, visualDelivery: 'failed' } }
        }
        if (status !== 'failed' && callName === 'run_arise_three_preview' && result?.success === true && result?.outputPath) {
          const { base, target } = safeProjectPath(projectId, String(result.outputPath))
          await assertNoSymlinkPath(base, target)
          const visualStat = await fs.stat(target)
          if (!visualStat.isFile() || visualStat.size <= 8) {
            result = { ...result, visualDelivery: 'failed', visualDeliveryWarning: 'O preview foi criado, mas o PNG não pôde ser enviado para revisão visual.' }
          } else {
            const imageBytes = await fs.readFile(target)
            const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
            if (!imageBytes.subarray(0, 8).equals(pngSignature)) {
              result = { ...result, visualDelivery: 'failed', visualDeliveryWarning: 'O preview não contém um PNG válido e não foi enviado ao modelo.' }
            } else {
              generatedVisualInput = {
                role: 'user',
                content: [
                  { type: 'input_text', text: `ENTRADA VISUAL DO ARISE THREE. O preview ${result.outputPath} foi renderizado de verdade. Compare os pixels com a referência original que o usuário forneceu. Identifique os maiores erros de silhueta, proporção, posição, câmera, material e cor. Não declare fidelidade sem observar esta imagem.` },
                  { type: 'input_image', image_url: `data:image/png;base64,${imageBytes.toString('base64')}` }
                ]
              }
              result = { ...result, visualDelivery: 'sent_to_model', visualDeliveryBytes: imageBytes.length }
            }
          }
        }

        const evidence = result?.verification?.status === 'verified' ? { type: 'file_write_readback', path: result.path, status: 'verified', sha256: result.verification.sha256, bytes: result.verification.bytes } : result?.evidence ? { ...result.evidence, path: result.path } : callName === 'run_project_command' && ['npm-test', 'npm-build'].includes(String(toolArgs.commandId || '')) && result?.success === true && result?.exitCode === 0 ? { type: 'project_command', commandId: toolArgs.commandId, scope: toolArgs.scope, status: 'verified', exitCode: 0 } : null
        if (evidence) { executionEvidence.push(evidence); if (result && typeof result === 'object') result = { ...result, evidence }; emitActivity('verifying', `Verificação confirmada: ${evidence.path || evidence.commandId || 'resultado da ferramenta'}`) }
        if (executionRun) await executionJournal.checkpoint(executionRun.id, { tool: callName, status, round: toolRounds, path: result?.path || null, error: status === 'failed' ? String(result?.error || '').slice(0, 500) : null, evidence })

        let serialized = JSON.stringify(result ?? { error: 'A ferramenta não retornou um resultado.' })
        if (serialized.length > 80000) serialized = `${serialized.slice(0, 80000)} …[resultado muito longo encurtado; peça só o trecho necessário]`
        input.push({ type: 'function_call_output', call_id: call.call_id, output: serialized })
        if (generatedVisualInput) input.push(generatedVisualInput)
        toolTrace.push({ name: callName, status, round: toolRounds, durationMs: Date.now() - startedAt, summary: status === 'succeeded' ? 'Ferramenta executada.' : String(result?.error || 'Execução não realizada.').slice(0, 300) })
      }

      let savedAfterPlan = []
      if (storyboardPlanCallInRound) savedAfterPlan = await saveGeneratedImages(outputItems)
      const imagesToContinue = [...generatedImagesThisRound, ...savedAfterPlan]
      if (imagesToContinue.length) {
        const storyboardStatus = await storyboardReviewStatus()
        if (storyboardStatus?.record.status === 'awaiting_review') input.push({ role: 'user', content: 'Todas as imagens do storyboard estão prontas. Apresente a galeria ordenada no chat e aguarde revisão; não renderize.' })
        else if (storyboardStatus?.record.status === 'incomplete_images') input.push({ role: 'user', content: `Assets salvos. Gere apenas os segundos faltantes: ${storyboardStatus.record.missingSeconds.join(', ')}. Não repita imagens e não renderize ainda.` })
        else input.push({ role: 'user', content: `Assets gerados e salvos: ${imagesToContinue.map(item => item.path).join(', ')}. Continue o fluxo audiovisual; não pare apenas na geração de imagens.` })
      }
      try { data = await requestOpenAI(input) } catch (error) { if (executionRun) await executionJournal.interrupt(executionRun.id, error.message); throw error }
    }

    let outputText = data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n')
    await saveGeneratedImages(data.output || [])
    if (generatedAttachments.length) outputText = `${outputText || 'Imagem criada com sucesso.'}\n\nImagem(ns) gerada(s) e salva(s) na Biblioteca e nos anexos da conversa.`
    const finalStoryboard = await storyboardReviewStatus()
    if (finalStoryboard?.record.status === 'awaiting_review') {
      const gallery = finalStoryboard.record.scenes.map(scene => `**Segundo ${scene.second} — ${scene.title}**\n![Cena ${scene.second}: ${scene.title}](${scene.imagePath})`).join('\n\n')
      outputText = `${outputText || 'Storyboard visual pronto.'}\n\n## Revisão do storyboard — ${finalStoryboard.record.durationSeconds} segundos\nConfira cada imagem abaixo. A animação Remotion só começa depois da sua aprovação.\n\n${gallery}\n\nQuando estiver satisfeito, diga **APROVADO**. Se algo estiver errado, diga qual segundo deseja corrigir.`
    } else if (finalStoryboard?.record.status === 'incomplete_images') {
      outputText = `${outputText || 'Storyboard em preparação.'}\n\nAinda faltam imagens para os segundos: ${finalStoryboard.record.missingSeconds.join(', ')}. A animação não será iniciada enquanto a sequência não estiver completa e revisada.`
    }
    if (!outputText && !generatedAttachments.length) { if (executionRun) await executionJournal.interrupt(executionRun.id, 'A OpenAI retornou uma resposta vazia.'); throw new Error('A OpenAI retornou uma resposta vazia.') }
    if (executionRun) await executionJournal.complete(executionRun.id, outputText)
    emitActivity('completed', 'Concluído')
    return { text: outputText, attachments: generatedAttachments, responseId: data.id || '', mode, executionRunId: executionRun?.id || null, evidence: executionEvidence, resumedFrom: recoverableRun?.id || null, activeSkill: activeSkill ? { id: activeSkill.id, name: activeSkill.name } : null, toolsUsed: toolRounds, toolCallsExecuted, toolRounds, toolTrace, executionDurationMs: Date.now() - executionStartedAt, executionLimited: false, pendingProposals, pendingCommandProposals: [...pendingCommandProposals, ...pendingSkillScriptProposals], pendingBibleProposals }
  })
}


ipcMain.handle('processes:scripts', async (_event, projectId) => processManager.listScripts(String(projectId || '')))
ipcMain.handle('processes:start', async (_event, input) => processManager.start({ projectId: String(input?.projectId || ''), script: String(input?.script || '') }))
ipcMain.handle('processes:get', async (_event, jobId) => processManager.get(String(jobId || '')))
ipcMain.handle('processes:list', async (_event, projectId) => processManager.list(String(projectId || '')))
ipcMain.handle('processes:cancel', async (_event, jobId) => processManager.cancel(String(jobId || '')))

ipcMain.handle('agent:run-approved-command', async (_event, projectId, request) => {
  const commandId = String(request?.commandId || '')
  if (commandId === 'skill-script') {
    const script = await (await engineForSkill(String(request?.skillId || ''))).resolveScript(String(request?.skillId || ''), String(request?.scriptPath || ''))
    const maxOutput = 60000
    const timeoutMs = 60000
    // Electron's process.execPath points to the Electron executable, not node.exe.
    // Launch Skill scripts with the Node runtime provided by npm (or PATH fallback)
    // so the child runs as a normal Node process and exits when its event loop is empty.
    const nodeExecutable = process.env.npm_node_execpath || (process.platform === 'win32' ? 'node.exe' : 'node')
    const safeEnv = {}
    for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) if (process.env[key]) safeEnv[key] = process.env[key]
    return await new Promise((resolve, reject) => {
      let stdout = ''; let stderr = ''; let settled = false
      const finish = (error, result) => { if (settled) return; settled = true; clearTimeout(timer); if (error) reject(error); else resolve(result) }
      const child = spawn(nodeExecutable, [script.absolutePath], { cwd: script.workingDirectory, windowsHide: true, shell: false, env: safeEnv })
      child.stdout.on('data', chunk => { if (stdout.length < maxOutput) stdout += chunk.toString().slice(0, maxOutput - stdout.length) })
      child.stderr.on('data', chunk => { if (stderr.length < maxOutput) stderr += chunk.toString().slice(0, maxOutput - stderr.length) })
      child.on('error', error => finish(error))
      child.on('close', (code, signal) => finish(null, { command: `Skill ${script.skillName}: ${script.scriptPath}`, exitCode: code, success: code === 0, signal: signal || null, stdout, stderr, scope: `Skill ${script.skillName}`, note: 'Execução manual legada de compatibilidade. Código de saída zero confirma apenas que o processo terminou sem erro reportado; revise a saída.' }))
      const timer = setTimeout(() => { child.kill(); finish(null, { command: `Skill ${script.skillName}: ${script.scriptPath}`, exitCode: null, success: false, timedOut: true, stdout, stderr, note: 'Tempo limite de 60 segundos excedido; processo encerrado.' }) }, timeoutMs)
    })
  }
  const scope = request?.scope === 'app' ? 'app' : request?.scope === 'project' ? 'project' : ''
  return await executeAllowedProjectCommand({ commandId, scope, projectId })
})

const orchestrator = createOrchestrator({ dataDirectory: dataRoot() })
const memoryStore = new MemoryStore({ dataDirectory: dataRoot(), projectDirectory: projectId => projectRoot(projectId) })

function registerMemoryHandlers() {
  ipcMain.handle('skills:list', async () => {
    const [builtIn, custom] = await Promise.all([skillEngine.discover(), userSkillEngine.discover()])
    return [...builtIn, ...custom]
  })
  ipcMain.handle('skills:diagnose', async () => {
    const [builtIn, custom] = await Promise.all([skillEngine.diagnose(), userSkillEngine.diagnose()])
    return { entries: [...builtIn.entries, ...custom.entries], diagnostics: [...builtIn.diagnostics, ...custom.diagnostics] }
  })
  ipcMain.handle('skills:manage-list', async () => userSkillEngine.listManaged())
  ipcMain.handle('skills:create', async (_event, input) => { const id = String(input?.manifest?.id || ''); if ((await skillEngine.discover()).some(item => item.id === id)) throw new Error('Este ID pertence a uma Skill nativa e não pode ser sobrescrito.'); return userSkillEngine.create(input || {}) })
  ipcMain.handle('skills:install', async (_event, input) => { const id = String(input?.manifest?.id || ''); if ((await skillEngine.discover()).some(item => item.id === id)) throw new Error('Este ID pertence a uma Skill nativa e não pode ser sobrescrito.'); return userSkillEngine.create(input || {}) })
  ipcMain.handle('skills:update', async (_event, input) => { const id = String(input?.id || ''); if ((await skillEngine.discover()).some(item => item.id === id)) throw new Error('Skills nativas são somente leitura.'); return userSkillEngine.update(id, input || {}) })
  ipcMain.handle('skills:set-enabled', async (_event, input) => userSkillEngine.setEnabled(String(input?.id || ''), input?.enabled === true))
  // v6.6: devolve o foco de teclado à janela (bug do Electron no Windows após confirm/alert)
  ipcMain.on('window:refocus', (event) => { try { const win = BrowserWindow.fromWebContents(event.sender); if (win && !win.isDestroyed()) { win.blur(); win.focus(); event.sender.focus() } } catch {} })
  ipcMain.handle('skills:delete', async (_event, skillId) => {
    const projects = (await readProjects()) || []
    const referencedIds = projects.map(project => project.selectedSkillId).filter(Boolean)
    const id = String(skillId || '')
    const custom = await userSkillEngine.listManaged()
    if (custom.some(item => item.id === id)) return userSkillEngine.remove(id, { referencedIds })
    return skillEngine.remove(id, { protectedIds: ['video-production', 'development', 'general', 'reference-video-intelligence'], referencedIds })
  })
  ipcMain.handle('engines:list', async () => audiovisualEngines.list())
  ipcMain.handle('engines:inspect', async (_event, engineId) => audiovisualEngines.inspect(String(engineId || '')))
  ipcMain.handle('givemotion:status', async () => givemotionTool.status())
  ipcMain.handle('givemotion:install', async () => givemotionTool.install())
ipcMain.handle('stickman-video:status', async () => stickmanVideoTool.status())
ipcMain.handle('stickman-video:install', async () => stickmanVideoTool.install())
ipcMain.handle('stickman-video:demo', async (_event, projectId) => stickmanVideoTool.demo({ projectId }))
  ipcMain.handle('skills:get', async (_event, skillId) => { const skill = await loadSkill(String(skillId || '')); return skill ? { id: skill.id, name: skill.name, purpose: skill.purpose, description: skill.description, metadata: skill.metadata, content: skill.content } : null })
  ipcMain.handle('skills:resources', async (_event, skillId) => (await engineForSkill(String(skillId || ''))).listResources(String(skillId || '')))
  ipcMain.handle('skills:read-resource', async (_event, input) => (await engineForSkill(String(input?.skillId || ''))).readResource(String(input?.skillId || ''), String(input?.path || '')))
  ipcMain.handle('memory:status', async () => ({ ready: true, database: 'SQLite/WASM', schemaVersion: 1 }))
  ipcMain.handle('memory:overview', async (_event, projectId) => memoryStore.overview(projectId))
  ipcMain.handle('memory:list', async (_event, filters) => memoryStore.list(filters || {}))
  ipcMain.handle('memory:search', async (_event, filters) => memoryStore.search(filters || {}))
  ipcMain.handle('memory:create', async (_event, input) => memoryStore.create(input))
  ipcMain.handle('memory:update-status', async (_event, input) => memoryStore.updateStatus(input || {}))
  ipcMain.handle('memory:delete', async (_event, input) => memoryStore.remove(input || {}))
  ipcMain.handle('memory:profile:get', async (_event, projectId) => memoryStore.getProfile(projectId))
  ipcMain.handle('memory:profile:save', async (_event, input) => memoryStore.saveProfile(input || {}))
  ipcMain.handle('memory:bible:save', async (_event, input) => memoryStore.saveBible(input || {}))
  ipcMain.handle('memory:bible:apply-proposal', async (_event, input) => {
    const projectId = safeId(input?.projectId)
    const allowed = new Set(['premise', 'world', 'characters', 'timeline', 'currentState', 'rules', 'openQuestions'])
    const updates = input?.updates && typeof input.updates === 'object' ? input.updates : {}
    const entries = Object.entries(updates).filter(([key, value]) => allowed.has(key) && typeof value === 'string' && value.trim()).slice(0, 7)
    if (!entries.length) throw new Error('A proposta não contém atualizações válidas para a Bíblia.')
    const current = memoryStore.getProfile(projectId).profile || {}
    const bible = Object.fromEntries(['premise','world','characters','timeline','currentState','rules','openQuestions'].map(key => [key, String(current[key] || '')]))
    for (const [key, value] of entries) bible[key] = value.slice(0, 12000)
    return memoryStore.saveBible({ projectId, bible })
  })
}

ipcMain.handle('core:modules', async () => orchestrator.modules())
ipcMain.handle('tasks:list', async (_event, projectId) => orchestrator.listTasks(projectId))
ipcMain.handle('tasks:create', async (_event, input) => orchestrator.createTask(input))
ipcMain.handle('tasks:create-batch', async (_event, inputs) => orchestrator.createTasksBatch(inputs))
ipcMain.handle('tasks:update', async (_event, id, patch) => orchestrator.updateTask(id, patch))
ipcMain.handle('tasks:delete', async (_event, id, projectId) => orchestrator.deleteTask(id, projectId))
ipcMain.handle('workflows:create', async (_event, input) => workflowEngine.create(input || {}))
ipcMain.handle('workflows:list', async (_event, projectId) => workflowEngine.list(projectId))
ipcMain.handle('workflows:learnings', async (_event, projectId) => workflowEngine.listLearnings(projectId, 30))
ipcMain.handle('workflows:experiences', async (_event, projectId) => workflowEngine.listExperiences(projectId, 30))
ipcMain.handle('workflows:get', async (_event, id, projectId) => workflowEngine.get(id, projectId))
ipcMain.handle('workflows:claim-next-task', async (_event, id, projectId) => { const result = await workflowEngine.claimNextTask(id, projectId); if (result.task) await orchestrator.updateTask(result.task.id, { status: 'running' }); return result })
ipcMain.handle('workflows:start', async (_event, id, projectId) => { const workflow = await workflowEngine.start(id, projectId); for (const task of workflow.tasks) { const mirroredStatus = task.status === 'pending' || (task.status === 'blocked' && !['approval', 'security'].includes(task.blockType)) ? 'planned' : task.status === 'blocked' ? 'awaiting_approval' : task.status; await orchestrator.updateTask(task.id, { status: mirroredStatus }) }; return workflow })
ipcMain.handle('workflows:pause', async (_event, id, projectId, reason) => workflowEngine.pause(id, projectId, reason))
ipcMain.handle('workflows:prepare-resume', async (_event, id, projectId, reason) => workflowEngine.prepareResume(id, projectId, reason))
ipcMain.handle('workflows:resolve-operational-block', async (_event, id, projectId, taskId, confirmed) => {
  const workflow = await workflowEngine.resolveOperationalBlock(id, projectId, taskId, confirmed)
  const resolvedTask = workflow.tasks.find(task => task.id === String(taskId))
  if (!resolvedTask || resolvedTask.status !== 'pending' || resolvedTask.blockType) {
    throw new Error(`A resolução do bloqueio não foi persistida corretamente. Estado: ${resolvedTask?.status || 'tarefa ausente'}; tipo: ${resolvedTask?.blockType || 'null'}.`)
  }
  await orchestrator.updateTask(taskId, { status: 'planned' })
  const persisted = await workflowEngine.get(id, projectId)
  const persistedTask = persisted.tasks.find(task => task.id === String(taskId))
  if (!persistedTask || persistedTask.status !== 'pending' || persistedTask.blockType) {
    throw new Error(`A leitura de retorno do motor não confirmou a reclassificação. Estado: ${persistedTask?.status || 'tarefa ausente'}; tipo: ${persistedTask?.blockType || 'null'}.`)
  }
  return persisted
})

function createWindow() {
  if (process.platform === 'win32') app.setAppUserModelId('com.arise.code') // v73q: a barra de tarefas deixa de usar o ícone do Electron
  const win = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1050,
    minHeight: 680,
    backgroundColor: '#101113',
    title: 'ARISE CODE',
    icon: path.join(__dirname, '../build/icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // v73q: ícone do ARISE CODE na barra de tarefas (e ao fixar a partir da janela aberta)
  if (process.platform === 'win32') {
    try {
      const raiz = path.join(__dirname, '..')
      win.setAppDetails({ appId: 'com.arise.code', appIconPath: path.join(raiz, 'build', 'icon.ico'), appIconIndex: 0, relaunchDisplayName: 'ARISE CODE', relaunchCommand: app.isPackaged ? `"${process.execPath}"` : `"${path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe')}" "${path.join(raiz, 'ABRIR-ARISE-CODE.vbs')}"` })
    } catch (error) { console.warn('[ARISE CODE] ícone da barra de tarefas:', error?.message || error) }
  }

  win.webContents.on('context-menu', (_event, params) => {
    const template = []
    if (params.isEditable) {
      template.push(
        { role: 'undo', enabled: params.editFlags.canUndo },
        { role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { role: 'selectAll' }
      )
    } else {
      if (params.selectionText && params.selectionText.trim()) {
        template.push({ role: 'copy', enabled: params.editFlags.canCopy })
      }
      template.push({ role: 'selectAll' })
    }
    if (template.length) Menu.buildFromTemplate(template).popup({ window: win })
  })

  // Dev (npm run dev): usa o servidor do Vite. Se ele não estiver rodando (ex.: npm start /
  // ATUALIZAR-E-ABRIR-ARISE-CODE.cmd), abre a versão compilada em dist/ em vez de mostrar tela preta.
  const distIndex = path.join(__dirname, '../dist/index.html')
  if (isDev) {
    const devUrl = 'http://127.0.0.1:5173'
    win.webContents.once('did-fail-load', (_event, _code, _description, failedUrl) => {
      if (String(failedUrl || '').startsWith(devUrl) && fsSync.existsSync(distIndex)) {
        console.log('[ARISE CODE] Servidor de desenvolvimento indisponível; abrindo dist/index.html.')
        win.loadFile(distIndex).catch(error => console.error('[ARISE CODE] Falha ao abrir dist/index.html:', error))
      }
    })
    win.loadURL(devUrl).catch(() => {})
  } else win.loadFile(distIndex)

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  return win
}

app.whenReady().then(async () => {
  registerMediaProtocol()
  await memoryStore.initialize()
  const recoveredWorkflows = await workflowEngine.recoverInterrupted().catch(error => { console.error('Workflow recovery failed:', error); return [] })
  if (recoveredWorkflows.length) console.log(`Workflows pausados para retomada segura: ${recoveredWorkflows.length}`)
  registerMemoryHandlers()
  registerProjectHandlers()
  registerFileHandlers()
  ipcMain.handle('attachments:pick', async (_event, projectId) => {
    const id = safeId(projectId)
    const parent = BrowserWindow.getFocusedWindow()
    const options = { title: 'Anexar arquivos à conversa', properties: ['openFile', 'multiSelections'], filters: [
      { name: 'Mídia e documentos', extensions: ['png','jpg','jpeg','webp','gif','bmp','mp3','wav','m4a','aac','ogg','flac','mp4','mov','webm','mkv','avi','pdf','txt','md','json','csv','docx','xlsx','pptx'] }
    ] }
    const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (picked.canceled || !picked.filePaths.length) return []
    const imported = await mediaAttachments.importFiles(id, picked.filePaths)
    if (imported.length) {
      const sourcePaths = imported.map(item => safeProjectPath(id, item.path).target)
      await localLibrary.importPaths(sourcePaths, '')
    }
    return imported
  })
  ipcMain.handle('attachments:import-paths', async (_event, projectId, sourcePaths) => {
    const id = safeId(projectId)
    const imported = await mediaAttachments.importFiles(id, Array.isArray(sourcePaths) ? sourcePaths : [])
    if (imported.length) await localLibrary.importPaths(imported.map(item => safeProjectPath(id, item.path).target), '')
    return imported
  })
  ipcMain.handle('attachments:list', async (_event, projectId) => mediaAttachments.list(safeId(projectId)))
  ipcMain.handle('library:list', (_event, folder) => localLibrary.list(folder || ''))
  ipcMain.handle('library:create-folder', (_event, folder, name) => localLibrary.createFolder(folder || '', name))
  ipcMain.handle('library:create-note', (_event, folder, name, content) => localLibrary.createNote(folder || '', name, content || ''))
  ipcMain.handle('library:import', (_event, folder) => localLibrary.importFiles(folder || ''))
  ipcMain.handle('library:video-project-create', (_event, name) => localLibrary.createVideoProject(name))
  ipcMain.handle('library:video-import', (_event, projectPath) => localLibrary.importVideos(projectPath))
  ipcMain.handle('series:get', (_event, projectId) => seriesStore.overview(safeId(projectId)))
  // tela de Canônicos: o usuário organiza grupos e aprova fichas direto pela interface
  ipcMain.handle('series:organize', (_event, projectId, operations) => {
    const ops = (Array.isArray(operations) ? operations : []).slice(0, 20).map(op => {
      if (['upsert_group', 'remove_group', 'move_group'].includes(op?.op)) return { op: op.op, id: op.id, name: op.name, description: op.description, delta: op.delta }
      if (op?.op === 'set_group') return { op: 'upsert_character', name: String(op.name || ''), group: op.group ?? '' }
      throw new Error('Operação não permitida na tela de Canônicos.')
    })
    return seriesStore.update(safeId(projectId), ops)
  })
  ipcMain.handle('series:presets', () => seriesStore.presets({ withImages: true }))
  ipcMain.handle('series:add-preset', (_event, projectId, preset, opts) => seriesStore.addPreset(safeId(projectId), String(preset || ''), { name: opts?.name, displayName: opts?.displayName, group: opts?.group }))
  ipcMain.handle('series:approve', (_event, projectId, name, approved, notes) => seriesStore.approveCanon(safeId(projectId), { name: String(name || ''), approved: approved !== false, notes: String(notes || '') }))
  ipcMain.handle('video:inspect', (_event, projectId, engineId) => videoProduction.inspect(projectId, engineId || 'animated-shorts'))
  ipcMain.handle('video:prepare', (_event, projectId, engineId) => videoProduction.prepare(projectId, engineId || 'animated-shorts'))
  ipcMain.handle('video:create-episode', (_event, projectId, engineId, episode) => videoProduction.createEpisode(projectId, engineId || 'animated-shorts', episode))
  ipcMain.handle('video:setup', async (_event, projectId, engineId) => {
    const setupPrompt = { type: 'warning', buttons: ['Instalar dependências', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Preparar motor de vídeo', message: 'Instalar dependências próprias do Remotion?', detail: 'A instalação ficará isolada no projeto audiovisual.' }
    const deps = await videoProduction.depsStatus(projectId, engineId || 'animated-shorts').catch(() => ({ needsDownload: true }))
    if (deps.needsDownload) {
      const setupParent = BrowserWindow.getFocusedWindow()
      const confirmation = setupParent ? await dialog.showMessageBox(setupParent, setupPrompt) : await dialog.showMessageBox(setupPrompt)
      if (confirmation.response !== 0) return { started: false, canceled: true }
    }
    return videoProduction.setup(projectId, engineId || 'animated-shorts')
  })
  ipcMain.handle('video:import-voice', (_event, projectId, engineId, episode) => videoProduction.importVoice(projectId, engineId || 'animated-shorts', episode || 'ep1', dialog))
  ipcMain.handle('video:align-voice', async (_event, projectId, engineId, episode) => videoProduction.alignVoice(projectId, engineId || 'animated-shorts', episode || 'ep1', await readOpenAIKey(), dialog))
  ipcMain.handle('video:generate-voice', async (_event, projectId, engineId, episode, voice, speed) => videoProduction.generateVoice(projectId, engineId || 'animated-shorts', episode || 'ep1', voice || 'am_michael', speed || 1.05))
  ipcMain.handle('video:generate-sound', (_event, projectId, engineId, episode) => videoProduction.generateSound(projectId, engineId || 'animated-shorts', episode || 'ep1'))
  ipcMain.handle('video:generate-stills', (_event, projectId, engineId, episode, frame, shotId) => videoProduction.generateStills(projectId, engineId || 'animated-shorts', episode || 'ep1', frame ?? 20, shotId ?? null))
  ipcMain.handle('video:list-stills', (_event, projectId, engineId, episode) => videoProduction.listStills(projectId, engineId || 'animated-shorts', episode || 'ep1'))
  ipcMain.handle('video:approve-stills', (_event, projectId, engineId, episode, approved, issues) => videoProduction.approveStills(projectId, engineId || 'animated-shorts', episode || 'ep1', approved, issues || []))
  ipcMain.handle('video:render', (_event, projectId, engineId, options) => videoProduction.render(projectId, engineId || 'animated-shorts', options || {}))
  ipcMain.handle('video:status', (_event, jobId) => videoProduction.status(jobId))
  ipcMain.handle('video:list-jobs', (_event, projectId) => videoProduction.listJobs(projectId))
  ipcMain.handle('video:list-interrupted-jobs', (_event, projectId) => videoProduction.listInterruptedJobs(projectId))
  ipcMain.handle('video:cancel', (_event, jobId) => videoProduction.cancel(jobId))
  // v71f: Caçador de virais
  ipcMain.handle('tools:viral-search', (_event, input = {}) => viralHunter().search(input))
  ipcMain.handle('tools:viral-story', (_event, input = {}) => viralHunter().makeStory(input))
  ipcMain.handle('costs:project', (_event, projectId) => costMeter().read(projectId ? safeId(projectId) : '')) // v72c
  ipcMain.handle('tools:publish-text', (_event, projectId, texto, original) => driveDelivery().savePublishText(safeId(projectId), String(texto || '').slice(0, 20000), original)) // v72b
  // v71q: virais SALVOS — só os dados (link, título, canal, números, descrição, tags e o roteiro criado); o vídeo NÃO é baixado
  const viraisFile = () => path.join(dataRoot(), 'virais-salvos.json')
  const readVirais = async () => { try { const j = JSON.parse(await fs.readFile(viraisFile(), 'utf8')); return Array.isArray(j) ? j : [] } catch { return [] } }
  const writeVirais = async list => { await fs.mkdir(dataRoot(), { recursive: true }); await fs.writeFile(viraisFile() + '.tmp', JSON.stringify(list, null, 1)); await fs.rename(viraisFile() + '.tmp', viraisFile()) }
  ipcMain.handle('tools:viral-saved', () => readVirais())
  ipcMain.handle('tools:viral-save', async (_event, input = {}) => {
    const v = input.video || {}, id = String(v.id || input.id || '')
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) throw new Error('Vídeo inválido.')
    const list = await readVirais(), i = list.findIndex(x => x.id === id), old = i >= 0 ? list[i] : {}
    const str = (x, n) => String(x ?? '').slice(0, n), num = x => Number(x) || 0
    let extra = {}
    if (!old.descricao && !input.semDetalhes) { try { const c = await viralHunter().content(id); extra = { descricao: str(c.descricao, 1500), tags: (c.tags || []).slice(0, 15).map(t => str(t, 60)) } } catch {} }
    const item = { ...old, id, url: `https://www.youtube.com/shorts/${id}`, titulo: str(v.titulo ?? old.titulo, 200), canal: str(v.canal ?? old.canal, 120), canalId: str(v.canalId ?? old.canalId, 40), visualizacoes: num(v.visualizacoes ?? old.visualizacoes), curtidas: num(v.curtidas ?? old.curtidas), comentarios: num(v.comentarios ?? old.comentarios), segundos: num(v.segundos ?? old.segundos), publicado: str(v.publicado ?? old.publicado, 40), canalNovo: v.canalNovo ?? old.canalNovo ?? false, primeiroVideoDoCanal: str(v.primeiroVideoDoCanal ?? old.primeiroVideoDoCanal, 40), ...extra, salvoEm: old.salvoEm || new Date().toISOString() }
    if (input.roteiro && input.roteiro.texto) item.roteiro = { titulo: str(input.roteiro.titulo, 120), texto: str(input.roteiro.texto, 20000), criadoEm: new Date().toISOString() }
    if (i >= 0) list[i] = item; else list.unshift(item)
    await writeVirais(list.slice(0, 500)); return item
  })
  // v71r: Edição em massa (vídeos do computador + pose PNG por cima + música + textos da Miku + render em lote)
  const pickFiles = async (event, title, name, exts) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options = { title, properties: ['openFile', 'multiSelections'], filters: [{ name, extensions: exts.map(e => e.slice(1)) }] }
    const r = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    return r.canceled ? [] : r.filePaths
  }
  ipcMain.handle('batch:state', () => batchEditor().state())
  ipcMain.handle('batch:add-videos', async event => { const be = batchEditor(); const files = await pickFiles(event, 'Escolha os vídeos', 'Vídeos', be.VIDEO_EXT); return files.length ? be.addVideos(files) : { adicionados: 0, erros: [] } })
  ipcMain.handle('batch:add-poses', async event => { const be = batchEditor(); const files = await pickFiles(event, 'Escolha as imagens (PNG com fundo transparente, ou JPG para tirar o fundo no editor)', 'Imagem', be.POSE_EXT); return be.addPoses(files) })
  ipcMain.handle('batch:add-musicas', async event => { const be = batchEditor(); const files = await pickFiles(event, 'Escolha músicas de fundo (livres de direitos)', 'Áudio', be.MUSIC_EXT); return be.addMusicas(files) })
  ipcMain.handle('batch:remove-pose', (_event, nome) => batchEditor().removePose(nome))
  ipcMain.handle('batch:remove-musica', (_event, nome) => batchEditor().removeMusica(nome))
  ipcMain.handle('batch:update', (_event, id, patch) => batchEditor().update(String(id || ''), patch || {}))
  ipcMain.handle('batch:remove', (_event, id) => batchEditor().remove(String(id || '')))
  ipcMain.handle('batch:config-save', (_event, input) => batchEditor().saveConfig(input || {}))
  ipcMain.handle('batch:texts', (_event, ids) => batchEditor().writeTexts(Array.isArray(ids) ? ids.map(String) : []))
  ipcMain.handle('batch:render', (event, ids) => batchEditor().render(Array.isArray(ids) ? ids.map(String) : [], p => { if (!event.sender.isDestroyed()) event.sender.send('batch:progress', p) }))
  ipcMain.handle('batch:mark-sent', (_event, id, resultado) => batchEditor().markSent(String(id || ''), resultado))
  ipcMain.handle('batch:save-design', (_event, id, design, imagens) => batchEditor().saveDesign(String(id || ''), design || {}, imagens || {}))
  ipcMain.handle('batch:apply-design', (_event, id, ids) => batchEditor().applyDesign(String(id || ''), Array.isArray(ids) ? ids.map(String) : []))
  ipcMain.handle('batch:add-image-data', (_event, nome, data) => batchEditor().addImageData(String(nome || ''), String(data || '')))
  ipcMain.handle('batch:remove-many', (_event, ids) => batchEditor().removeMany(Array.isArray(ids) ? ids.map(String) : []))
  // v71v: baixar os editados — 1 vídeo = cópia normal; vários = um .zip (tar.exe do Windows)
  ipcMain.handle('batch:download', async (event, ids) => {
    const lista = await batchEditor().prontos(Array.isArray(ids) ? ids.map(String) : [])
    if (!lista.length) throw new Error('Nenhum vídeo renderizado para baixar. Renderize primeiro.')
    const win = BrowserWindow.fromWebContents(event.sender)
    const pasta = app.getPath('downloads')
    if (lista.length === 1) {
      const r = await dialog.showSaveDialog(win, { title: 'Salvar o vídeo', defaultPath: path.join(pasta, lista[0].nome), filters: [{ name: 'Vídeo', extensions: ['mp4'] }] })
      if (r.canceled || !r.filePath) return { salvo: '' }
      await fs.copyFile(lista[0].arquivo, r.filePath); shell.showItemInFolder(r.filePath); return { salvo: r.filePath, total: 1 }
    }
    const r = await dialog.showSaveDialog(win, { title: 'Salvar os vídeos (zip)', defaultPath: path.join(pasta, `edicao-em-massa-${new Date().toISOString().slice(0, 10)}.zip`), filters: [{ name: 'Zip', extensions: ['zip'] }] })
    if (r.canceled || !r.filePath) return { salvo: '' }
    const tmp = path.join(app.getPath('temp'), `arise-zip-${Date.now()}`); await fs.mkdir(tmp, { recursive: true })
    const usados = new Set()
    for (const v of lista) { let n = v.nome, i = 2; while (usados.has(n)) n = v.nome.replace(/.mp4$/, `-${i++}.mp4`); usados.add(n); await fs.copyFile(v.arquivo, path.join(tmp, n)) }
    await fs.rm(r.filePath, { force: true })
    await new Promise((ok, erro) => require('node:child_process').execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', r.filePath, '-C', tmp, ...usados], { windowsHide: true, timeout: 30 * 60 * 1000 }, e => e ? erro(new Error('Não consegui criar o zip: ' + e.message)) : ok()))
    await fs.rm(tmp, { recursive: true, force: true })
    shell.showItemInFolder(r.filePath); return { salvo: r.filePath, total: lista.length }
  })

  // v71x: Animar personagem 2D
  ipcMain.handle('anim2d:list', () => anim2d().list())
  ipcMain.handle('anim2d:create', async (event, nome) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const r = await dialog.showOpenDialog(win, { title: 'Imagem do personagem (de frente, corpo inteiro)', properties: ['openFile'], filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (r.canceled || !r.filePaths[0]) return { id: '' }
    const id = await anim2d().create(String(nome || ''), r.filePaths[0], msg => { try { event.sender.send('anim2d:progress', msg) } catch {} })
    return { id }
  })
  ipcMain.handle('anim2d:retry', async (event, id) => { await anim2d().separar(String(id), msg => { try { event.sender.send('anim2d:progress', msg) } catch {} }); return true })
  ipcMain.handle('anim2d:open', async (_event, id) => {
    anim2d().pasta(String(id))
    const editor = new BrowserWindow({ width: 1440, height: 900, title: 'ARISE CODE — Animar personagem', backgroundColor: '#101113', autoHideMenuBar: true, icon: path.join(__dirname, '../build/icon.ico'), webPreferences: { preload: path.join(__dirname, 'anim2d-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } })
    editor.webContents.setWindowOpenHandler(({ url }) => { if (String(url).startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
    await editor.loadFile(path.join(__dirname, '../vendor/stretchy-studio/index.html'), { query: { arise: String(id) } })
    return true
  })
  ipcMain.handle('anim2d:arquivo', (_e, id) => anim2d().arquivo(String(id)))
  ipcMain.handle('anim2d:salvar-projeto', (_e, id, dados) => anim2d().salvarProjeto(String(id), dados))
  ipcMain.handle('anim2d:video-inicio', (_e, id) => anim2d().videoInicio(String(id)))
  ipcMain.handle('anim2d:video-quadro', (_e, s, i, url) => anim2d().videoQuadro(String(s), Number(i), String(url)))
  ipcMain.handle('anim2d:video-fim', async (_e, s, o) => { const r = await anim2d().videoFim(String(s), o || {}); for (const w of BrowserWindow.getAllWindows()) { try { w.webContents.send('anim2d:changed') } catch {} } return r })
  ipcMain.handle('anim2d:show', (_e, id, arquivo) => { const base = anim2d().pasta(String(id)); const alvo = arquivo ? path.resolve(String(arquivo)) : base; if (!alvo.startsWith(base)) throw new Error('Caminho inválido.'); shell.showItemInFolder(alvo); return true })
  ipcMain.handle('anim2d:remove', async (_e, id) => { await shell.trashItem(anim2d().pasta(String(id))); return true })
  ipcMain.handle('batch:show', (_event, file) => { if (file) shell.showItemInFolder(String(file)); return true })
  ipcMain.handle('tools:viral-unsave', async (_event, id) => { const list = await readVirais(); await writeVirais(list.filter(x => x.id !== String(id))); return true })
  // v71l: Publicar nas redes (via Make)
  ipcMain.handle('publish:status', () => socialPublisher().status())
  ipcMain.handle('publish:config-save', (_event, input = {}) => socialPublisher().saveConfig(input))
  ipcMain.handle('publish:videos', () => socialPublisher().listVideos())
  ipcMain.handle('publish:pick-video', async () => { const r = await dialog.showOpenDialog({ title: 'Escolher vídeo para publicar', properties: ['openFile'], filters: [{ name: 'Vídeo MP4', extensions: ['mp4'] }] }); return r.canceled ? '' : (r.filePaths[0] || '') })
  ipcMain.handle('publish:texts', (_event, input = {}) => socialPublisher().makeTexts(input))
  ipcMain.handle('publish:webhook-save', (_event, url) => socialPublisher().setWebhook(url))
  ipcMain.handle('publish:webhook-remove', () => socialPublisher().clearWebhook())
  ipcMain.handle('publish:webhook-reveal', async () => String(await readExtraKey('MAKE_WEBHOOK_URL') || ''))
  ipcMain.handle('publish:test', () => socialPublisher().test())
  ipcMain.handle('publish:send', (_event, input = {}) => socialPublisher().publish(input))
  ipcMain.handle('publish:history', () => socialPublisher().history())
  ipcMain.handle('publish:frames', (_event, input = {}) => socialPublisher().frames(input))
  ipcMain.handle('publish:save-cover', (_event, input = {}) => socialPublisher().saveCover(input))
  ipcMain.handle('publish:kwai', async (_event, input = {}) => { const { clipboard } = require('electron'); clipboard.writeText(String(input.texto || '')); if (input.video) shell.showItemInFolder(String(input.video)); return { ok: true } })
  // v71b: aba VOZES (gravar, guardar, ouvir, testar e apagar vozes clonadas)
  ipcMain.handle('voices:list', () => voiceClone().listVoices())
  ipcMain.handle('voices:save-recording', async (_event, input = {}) => {
    const bytes = Buffer.from(input.data || [])
    if (bytes.length < 1000 || bytes.length > 30 * 1024 * 1024) throw new Error('Gravação vazia ou grande demais.')
    const tmp = path.join(app.getPath('temp'), `arise-voz-${Date.now()}.webm`)
    await fs.writeFile(tmp, bytes)
    try { return await voiceClone().saveVoice({ nome: input.nome, descricao: input.descricao, autorizada: input.autorizada === true, arquivo: tmp }) } finally { await fs.rm(tmp, { force: true }) }
  })
  ipcMain.handle('voices:save-file', async (event, input = {}) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options = { title: 'Escolha o áudio com a voz (10 a 20 s)', properties: ['openFile'], filters: [{ name: 'Áudio', extensions: ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac', 'aac', 'mp4'] }] }
    const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true }
    return voiceClone().saveVoice({ nome: input.nome, descricao: input.descricao, autorizada: input.autorizada === true, arquivo: picked.filePaths[0] })
  })
  ipcMain.handle('voices:audio', (_event, voz) => voiceClone().voiceAudio(voz))
  ipcMain.handle('voices:delete', (_event, voz) => voiceClone().deleteVoice(voz))
  ipcMain.handle('voices:test', (_event, voz, texto) => voiceClone().testVoice({ voz, texto }))
  // v71p: TROCAR A VOZ — gravação (microfone ou arquivo) repetida pela voz guardada
  ipcMain.handle('voices:convert', async (event, input = {}) => {
    let arquivo = '', tmp = ''
    if (input.data) {
      const bytes = Buffer.from(input.data)
      if (bytes.length < 1000 || bytes.length > 80 * 1024 * 1024) throw new Error('Gravação vazia ou grande demais.')
      tmp = path.join(app.getPath('temp'), `arise-trocar-${Date.now()}.webm`); await fs.writeFile(tmp, bytes); arquivo = tmp
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender)
      const options = { title: 'Escolha a sua narração', properties: ['openFile'], filters: [{ name: 'Áudio', extensions: ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac', 'aac', 'mp4'] }] }
      const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
      if (picked.canceled || !picked.filePaths[0]) return { canceled: true }
      arquivo = picked.filePaths[0]
    }
    try { return await voiceClone().convertVoice({ voz: String(input.voz || ''), arquivo, progress: (d, t) => { if (!event.sender.isDestroyed()) event.sender.send('voices:convert-progress', { feito: d, total: t }) } }) }
    finally { if (tmp) await fs.rm(tmp, { force: true }) }
  })
  // v72x: TEXTO PARA VOZ — a voz guardada lê o texto (só o áudio)
  ipcMain.handle('voices:speak', (event, input = {}) => voiceClone().textToSpeech({ voz: String(input.voz || ''), texto: String(input.texto || ''), emocao: Number(input.emocao) || 0.5, progress: (d, t) => { if (!event.sender.isDestroyed()) event.sender.send('voices:convert-progress', { feito: d, total: t }) } }))
  ipcMain.handle('voices:show', (_event, file) => { if (file) shell.showItemInFolder(String(file)); return true })
  ipcMain.handle('curtas:list-images', (_event, projectId) => curtasTools().listImages({ projectId: String(projectId || '') }).catch(() => ({ running: false, total: 0, images: [] })))
  ipcMain.handle('curtas:redo', (_event, projectId, n, ajuste) => curtasTools().generate({ projectId: String(projectId || ''), linhas: [Number(n)], ajustes: ajuste ? { [Number(n)]: String(ajuste).slice(0, 300) } : {} }))
  ipcMain.handle('video:overall-progress', (_event, projectId) => videoProduction.overallProgress(projectId).catch(() => ({ episode: null, percent: 0, steps: [] })))
  ipcMain.handle('video:pipeline-status', (_event, projectId, engineId, episode) => videoProduction.pipelineStatus(projectId, engineId || 'animated-shorts', episode || 'ep1'))
  ipcMain.handle('video:pipeline-advance', (_event, projectId, engineId, episode, composition) => videoProduction.advancePipeline(projectId, engineId || 'animated-shorts', episode || 'ep1', composition || 'Short'))
  ipcMain.handle('video:open', async (_event, projectId, jobId) => { const job = await videoProduction.status(jobId); if (job.kind !== 'render' || job.status !== 'completed' || !job.outputExists || !job.outputValidated || !job.output) throw new Error('O MP4 ainda não está pronto ou não foi encontrado.'); const { target } = safeProjectPath(projectId, job.output); await assertNoSymlinkPath(path.join(projectsRoot(), safeId(projectId)), target); const error = await shell.openPath(target); if (error) throw new Error(error); return { opened: true, path: job.output, bytes: job.outputBytes } })
  ipcMain.handle('library:favorite', (_event, filePath) => localLibrary.favorite(filePath))
  ipcMain.handle('library:trash', (_event, filePath) => localLibrary.trash(filePath))
  ipcMain.handle('library:trash-list', () => localLibrary.trashList())
  ipcMain.handle('library:restore', (_event, itemId) => localLibrary.restore(itemId))
  ipcMain.handle('library:delete-forever', (_event, itemId) => localLibrary.removeForever(itemId))
  ipcMain.handle('library:storage', () => localLibrary.storage())
  ipcMain.handle('library:open', (_event, filePath) => localLibrary.open(filePath))
  registerSessionHandlers()
  registerAIHandlers()
  const janela = createWindow()
  try { startAutoUpdate({ app, win: janela }) } catch (error) { console.error('[ARISE CODE] atualização:', error.message) } // v73j
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
