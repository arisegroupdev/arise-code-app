const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const required = [
  'package.json', 'index.html', 'vite.config.ts', 'tsconfig.json',
  'electron/main.cjs', 'electron/video-production.cjs', 'electron/audiovisual-engines.cjs', 'electron/preload.cjs', 'electron/agent-specialists.cjs', 'electron/execution-journal.cjs', 'electron/workflow-engine.cjs', 'scripts/workflow-engine-test.cjs', 'electron/memory-store.cjs', 'electron/reference-video.cjs', 'skills/catalog.json', 'skills/video-production/SKILL.md', 'skills/video-engines.json', 'skills/animated-shorts/SKILL.md', 'skills/reference-video-intelligence/SKILL.md', 'skills/development/SKILL.md', 'skills/general/SKILL.md',
  'src/main.tsx', 'src/App.tsx', 'src/LocalLibrary.tsx', 'src/styles.css', 'electron/local-library.cjs',
  'README.md', 'data', 'public/saturn.svg', 'build/icon.ico', 'src/vite-env.d.ts'
]
const failures = []
for (const item of required) {
  if (!fs.existsSync(path.join(root, item))) failures.push(`Missing: ${item}`)
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
if (pkg.main !== 'electron/main.cjs') failures.push('Electron entry point is incorrect')
if (pkg.version !== '0.9.55') failures.push('Application version must be 0.9.55')
if (!pkg.dependencies.react || !pkg.dependencies['react-dom']) failures.push('React dependencies are missing')
if (!pkg.dependencies['sql.js']) failures.push('SQLite/WASM dependency is missing')
if (!pkg.devDependencies.electron || !pkg.devDependencies.vite || !pkg.devDependencies.typescript) failures.push('Desktop/build dependencies are missing')
const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')


for (const token of ['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true', 'loadFile']) {
  if (!main.includes(token)) failures.push(`Electron security/runtime setting missing: ${token}`)
}
const preload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const exportChecks = [
  ['src/App.tsx', ['Exportar conversa', 'Exportar como TXT', 'Exportar como PDF', 'exportConversation', 'escapeHtml']],
  ['electron/preload.cjs', ['conversation:export-pdf', 'conversation:export-txt', 'exportPDF', 'exportTXT']],
  ['electron/main.cjs', ["ipcMain.handle('conversation:export-pdf'", "ipcMain.handle('conversation:export-txt'", 'printToPDF', 'showSaveDialog']],
  ['src/vite-env.d.ts', ['exportPDF: (input: { html: string; defaultName: string })']]
]
for (const [relativePath, tokens] of exportChecks) {
  const source = fs.readFileSync(path.join(root, relativePath), 'utf8')
  for (const token of tokens) if (!source.includes(token)) failures.push(`Conversation export feature missing in ${relativePath}: ${token}`)
}
for (const token of ['workflows:create', 'workflows:list', 'workflows:learnings', 'workflows:get', 'workflows:start', 'workflows:pause', 'workflows:prepare-resume', 'workflows:resolve-operational-block', 'workflows:claim-next-task', 'workflows:experiences', 'ai:settings:get', 'ai:settings:save', 'projects:load', 'projects:create', 'projects:update', 'projects:delete', 'sessions:list', 'sessions:create', 'sessions:save', 'ai:status', 'ai:import-env', 'ai:chat', 'files:list', 'files:read', 'files:write', 'files:create-folder', 'files:create-file', 'files:delete', 'library:list', 'library:create-folder', 'library:create-note', 'library:import', 'library:favorite', 'library:trash', 'library:trash-list', 'library:restore', 'library:delete-forever', 'library:storage', 'library:open']) {
  if (!preload.includes(token)) failures.push(`Project IPC operation missing: ${token}`)
}
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const mediaModulePath = path.join(root, 'electron', 'media-attachments.cjs')
if (!fs.existsSync(mediaModulePath)) failures.push('Missing: electron/media-attachments.cjs')
const mediaModule = fs.existsSync(mediaModulePath) ? fs.readFileSync(mediaModulePath, 'utf8') : ''
if (!mediaModule.includes('MAX_FILE_BYTES') || !mediaModule.includes('attachments/inbox')) failures.push('Media attachment storage and size limits are missing')
if (!main.includes("protocol.handle('arise-media'") || !main.includes("ipcMain.handle('attachments:pick'")) failures.push('Secure media protocol or attachment picker IPC is missing')
if (!main.includes("name: 'list_project_media'") || !main.includes("name: 'transcribe_project_audio'")) failures.push('Project media tools are missing')
if (!preload.includes('attachments:') || !preload.includes('arise-media://project/')) failures.push('Media and attachment preload bridge is missing')
if (!app.includes('chat-media-player') || !app.includes('pendingChatAttachments') || !app.includes('importDroppedAttachments')) failures.push('Chat media playback or attachment composer is missing')

const styleSource = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8')
for (const token of ['Projetos', 'Skills', 'Conectores', 'Plugins', 'Biblioteca', 'Configurações', 'Produções', 'Terminal', 'Memória', 'Editar projeto', 'Salvar alterações', 'ProjectFilesPanel', 'Arquivos do projeto', 'Editor de texto local', 'Confirmar exclusão', 'Nova pasta']) {
  if (!app.includes(token)) failures.push(`Required interface area missing: ${token}`)
}
if (fs.readdirSync(path.join(root, 'data')).length !== 1 || !fs.existsSync(path.join(root, 'data/.gitkeep'))) {
  failures.push('data/ must exist and remain empty except for .gitkeep')
}

if (!app.includes('Importar chave do arquivo .env') || !app.includes('aiConfigured') || !app.includes('ai.chat')) failures.push('OpenAI connection interface or chat integration missing')
const workflowSource = fs.readFileSync(path.join(root, 'electron/workflow-engine.cjs'), 'utf8')
const intelligenceSource = fs.readFileSync(path.join(root, 'electron/agent-intelligence.cjs'), 'utf8')
if (!main.includes('rankRelevant') || !main.includes('buildRecoveryGuidance') || !intelligenceSource.includes('function rankRelevant') || !intelligenceSource.includes('function buildRecoveryGuidance')) failures.push('Contextual agent intelligence and adaptive recovery are not connected')
if (!workflowSource.includes('async recordAgentExperience(') || !main.includes('recordAgentExperience({ projectId')) failures.push('Standalone project-scoped experience journal is not connected to failed agent actions')
if (!main.includes('INTELIGÊNCIA CONTEXTUAL E CONTINUIDADE') || !main.includes('RESOLUÇÃO ADAPTATIVA DE FALHAS') || !main.includes('COMUNICAÇÃO CODE')) failures.push('CODE agent behavioral contract is missing')
if (!workflowSource.includes('async appendTasks(') || !main.includes("name: 'workflow_add_tasks'") || !main.includes("if (name === 'workflow_add_tasks')") || !app.includes('workflow_add_tasks')) failures.push('Adaptive workflow replanning is missing or not connected end-to-end')
if (!main.includes("name: 'workflow_list'") || !main.includes("name: 'workflow_get'") || !main.includes("if (name === 'workflow_list')") || !main.includes("if (name === 'workflow_get')") || !main.includes('persistent_project_workflow_store')) failures.push('Read-only project-scoped workflow audit tools are missing')
if (!main.includes("name: 'workflow_create'") || !main.includes("if (name === 'workflow_create')") || !main.includes('workflowEngine.start(created.id, projectId)') || !main.includes('workflowEngine.get(created.id, projectId)') || !main.includes('INTEGRAÇÃO OBRIGATÓRIA DE WORKFLOW')) failures.push('Conversational workflow creation/start/readback integration is missing')
if (!main.includes("if (mode === 'code' && !workflowPlanning) tools.push(\n      { type: 'function', name: 'workflow_add_tasks'")) failures.push('Workflow mutation tools are not available for workflows created during the current chat turn')
if (!main.includes('createWorkflowEngine') || !main.includes('workflow_update_task') || !main.includes('workflow_checkpoint') || !main.includes('workflow_record_learning') || !main.includes('workflow_record_experience') || !workflowSource.includes('production-learnings.json') || !workflowSource.includes('production-experiences.json') || !main.includes('activeWorkflow')) failures.push('Multi-step workflow execution integration is missing')
if (!app.includes('Aprendizados validados deste projeto') || !app.includes('Experiências observadas') || !preload.includes('workflows:learnings') || !preload.includes('workflows:experiences') || !main.includes('workflow_record_learning') || !main.includes('workflow_record_experience')) failures.push('Project learning interface or capture tool missing')
if (!app.includes('Nenhum fluxo multietapas registrado') || !app.includes('Criar fluxo multietapas') || !app.includes('Executar fluxo')) failures.push('Workflow discovery, creation and execution interface is missing')
if (!app.includes('CONFIRMAÇÃO EXPLÍCITA DO USUÁRIO') || !app.includes('userReportedRestart: true') || !app.includes('activeWorkflowTools=') || !app.includes('O agente não chamou nenhuma ferramenta do workflow')) failures.push('Workflow resume confirmation and execution diagnostics are missing')
if (!workflowSource.includes('async claimNextTask') || !main.includes('workflows:claim-next-task') || !preload.includes('claimNextTask') || !app.includes('claimNextTask(workflow.id, projectId)')) failures.push('Deterministic workflow task claiming and execution scheduling are missing')
if (!workflowSource.includes('async resolveOperationalBlock') || !workflowSource.includes('user_confirmed_operational_recovery') || !main.includes('workflows:resolve-operational-block') || !preload.includes('resolveOperationalBlock') || !app.includes('Revisar bloqueio')) failures.push('Explicit operational-block resolution and protected approval boundary are missing')
if (!workflowSource.includes('BLOCK_TYPES') || !main.includes('blockType') || !main.includes('CLASSIFICAÇÃO DE BLOQUEIOS')) failures.push('Workflow block classification is missing')
if (!main.includes('AI_MODEL_CATALOG') || !main.includes('gpt-6.1-terra') || !main.includes('gpt-6.1-sol') || !main.includes('gpt-6-astra') || !main.includes('normalizeAISettings') || !main.includes('ai:settings:get') || !main.includes('ai:settings:save') || !main.includes('activeAISettings.model')) failures.push('Independent CHAT/CODE model manager or prepared model catalog is missing')
if (!app.includes('Modelo do CHAT') || !app.includes('Modelo do CODE') || !app.includes('Salvar modelos e raciocínio') || !app.includes('gpt-6-luna')) failures.push('Independent model settings interface is missing')
if (!main.includes('loadSkill') || !main.includes('activeSkill') || !main.includes('skills:list') || !main.includes('list_project_files') || !main.includes('read_project_file') || !main.includes('function_call_output') || !main.includes('propose_project_file') || !main.includes('agent:apply-proposal')) failures.push('Agent Core project read tools are missing')
if (!main.includes('Acesso fora da pasta do projeto bloqueado') || !main.includes('120 KB')) failures.push('Agent Core project file safety limits are missing')
if (!app.includes('projectId: currentProject?.id')) failures.push('Active project context is not passed to the agent')
if (!app.includes('Nova sessão') || !app.includes('Conversas recentes') || !app.includes('openProjectSession')) failures.push('Project conversation history interface missing')
if (!app.includes("label: 'Procurar'") || !app.includes("'Criar'")) failures.push('Claude-inspired primary navigation labels are missing')
if (app.includes("id: 'skills', label: 'Skills'")) failures.push('Skills must not remain a primary sidebar item')
// v71d: Configurações com menu de seções (SETTINGS_GROUPS)
if (!['const SETTINGS_GROUPS', 'Modelos da IA', 'Chaves de API', 'Workspaces', 'Conectores', 'Plugins'].every(t => app.includes(t))) failures.push('Personalization sub-navigation is missing')


const searchChecks = ['global-search-modal', 'global-search-categories', 'globalSearch', 'searchOpen', 'Nova sessão', 'Novo documento', 'Nova apresentação', 'Novo design', 'Ctrl'];
for (const token of searchChecks) if (!app.includes(token) && !styleSource.includes(token)) failures.push(`Global search feature missing: ${token}`);
if (!styleSource.includes('.global-search-backdrop') || !styleSource.includes('.global-search-modal')) failures.push('Global search modal styling missing');


const projectDirectoryChecks = ['projects-toolbar', 'projects-search', 'projectFilter', 'projectSort', 'Fixados', 'Recentes', 'Mais recentes', 'project-section-heading'];
for (const token of projectDirectoryChecks) if (!app.includes(token) && !styleSource.includes(token)) failures.push(`Projects directory feature missing: ${token}`);
if (!styleSource.includes('.projects-toolbar') || !styleSource.includes('.project-sections')) failures.push('Projects directory styling missing');

if (failures.length) {
  console.error('VALIDATION FAILED')
  failures.forEach(x => console.error(`- ${x}`))
  process.exit(1)
}
console.log('ARISE CODE static validation: PASS')
console.log(`Required paths checked: ${required.length}`)
console.log('Electron security configuration: PASS')
console.log('Core interface sections: PASS')
console.log('Conversation export TXT/PDF UI and secure Electron PDF save IPC: PASS')
console.log('Project persistence IPC: PASS')
console.log('Project file explorer IPC: PASS')
console.log('Project-scoped session persistence IPC: PASS')
console.log('OpenAI Responses API integration and encrypted key import: PASS')
console.log('Independent CHAT/CODE model settings and prepared model catalog: PASS')
console.log('Agent Core project context, read tools and approval-gated file proposals: PASS')
console.log('Multi-step workflow persistence, dependency-aware task state, checkpoints and execution tools: PASS')
console.log('Workflow discovery empty state, creation CTA and execution controls: PASS')
if (!workflowSource.includes('async recoverInterrupted()') || !workflowSource.includes('async prepareResume(') || !main.includes('workflowEngine.recoverInterrupted()')) throw new Error('Workflow restart recovery and checkpoint preservation missing')
if (!app.includes('const maxTasksPerRun = 3') || !app.includes('EXECUTE SOMENTE ESTA TAREFA DO WORKFLOW') || !app.includes('checkpoint de verificação') || !app.includes('Retomar fluxo')) throw new Error('Task-scoped workflow execution, bounded continuation or verified completion guard missing')
if (!main.includes('CHECKPOINTS PERSISTIDOS (mais recentes primeiro)') || !main.includes('workflow_update_task e workflow_checkpoint estão habilitadas')) throw new Error('Active workflow checkpoint context and explicit execution tool guidance missing')
console.log('Project-scoped validated learning, observed experience journal, restart recovery and segmented continuation: PASS')
if (!app.includes('MarkdownContent') || !styleSource.includes('.md-table') || !styleSource.includes('.md-code')) throw new Error('Markdown rendering components are missing')
console.log('Markdown rendering: PASS')
if (!app.includes('Aprovar e salvar') || !app.includes('Recusar')) throw new Error('File proposal approval UI is missing')
console.log('Agent file approval interface: PASS')
console.log('File explorer interface: PASS')
console.log('In-app file dialogs: PASS')
console.log('data/ placeholder: PASS')
console.log('Saturn logo and Windows app icon: PASS')
if (!main.includes("webContents.on('context-menu'") || !main.includes("role: 'paste'") || !main.includes("role: 'copy'")) throw new Error('Native context menu copy/paste support is missing')
if (!styleSource.includes('.message-bubble, .message-bubble *') || !styleSource.includes('[contenteditable=\'true\']')) throw new Error('Selectable message text and editable fields styling is missing')
console.log('Native mouse context menu copy/paste: PASS')
console.log('Selectable assistant messages and editable fields: PASS')

const appSource = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!appSource.includes('rightRailOpen') || !appSource.includes('setRightRailOpen')) throw new Error('Right rail toggle missing')
if (!styleSource.includes('::-webkit-scrollbar-thumb:hover')) throw new Error('Modern scrollbar styling missing')
console.log('Right rail collapsible: PASS')
console.log('Modern scrollbar styling: PASS')

const scrollChecks = ['chatBodyRef', 'chat-scroll-controls', 'moveChatScroll', 'updateChatScrollButtons', 'Ir para a última mensagem', 'Subir na conversa'];
for (const token of scrollChecks) if (!appSource.includes(token) && !styleSource.includes(token)) throw new Error(`Chat scroll navigation missing: ${token}`);
if (!styleSource.includes('.chat-scroll-controls')) throw new Error('Chat scroll controls styling missing');
console.log('Chat history navigation controls: PASS');

const main042 = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const app042 = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!main042.includes('originalHash') || !main042.includes('createHash') || !main042.includes("'.tsx'") || !main042.includes("'.py'")) throw new Error('Supported text/code update formats or stale-file protection missing')
if (!app042.includes('Revisar alterações — original e versão proposta') || !app042.includes('proposal.originalContent')) throw new Error('Original/proposed Markdown preview missing')
console.log('Text/code update preview and stale-file protection: PASS')
if (!app042.includes('Salvo com sucesso:') || !app042.includes('Arquivo ${actionLabel} com sucesso') || !styleSource.includes('z-index:2000')) throw new Error('Persistent save confirmation or success notification missing')
console.log('Persistent save confirmation and visible success notification: PASS')

const main044 = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
if (!main044.includes("name: 'analyze_project'") || !main044.includes("if (name === 'analyze_project')") || !main044.includes('scannedEntries') || !main044.includes('jsonChecks')) throw new Error('Read-only project analysis tool missing')
if (!main044.includes('depth > 5') || !main044.includes('entries.length >= 300')) throw new Error('Project analysis safety bounds missing')
if (main044.includes('const MAX_TOOL_ROUNDS = 20') || main044.includes('const MAX_TOOL_CALLS = 60') || main044.includes('const MAX_TOOL_OUTPUT_CHARS = 160000') || main044.includes('const MAX_TURN_MS = 12 * 60 * 1000') || !main044.includes('while (true)')) throw new Error('Artificial multi-step orchestration limits are still present or orchestration loop is missing')
console.log('Read-only project analysis and unrestricted multi-step orchestration: PASS')

const app050 = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const preload050 = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const types050 = fs.readFileSync(path.join(root, 'src/vite-env.d.ts'), 'utf8')
if (!main.includes("name: 'run_project_command'") || !main.includes("if (name === 'run_project_command')") || !main.includes('executeAllowedProjectCommand')) throw new Error('Automatic allowlisted command runner missing')
if (!main.includes("ipcMain.handle('agent:run-approved-command'") || !main.includes("'npm-test'") || !main.includes("'npm-build'") || !main.includes('timeoutMs = 120000')) throw new Error('Approved command runner or execution bounds missing')
if (!main.includes('shell: false') || !main.includes('maxOutput = 60000')) throw new Error('Command execution hardening missing')
if (!main.includes('timeoutMs: 180000') || !main.includes('nunca execute shell arbitrário')) throw new Error('Automatic command execution bounds/policy missing')
if (!preload050.includes('runApprovedCommand') || !types050.includes('runApprovedCommand')) throw new Error('Command bridge or TypeScript contract missing')
console.log('Automatic allowlisted command execution and bounded runtime: PASS')

const main051 = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const app051 = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const preload051 = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const types051 = fs.readFileSync(path.join(root, 'src/vite-env.d.ts'), 'utf8')
if (!main051.includes("scope: { type: 'string', enum: ['project', 'app']")) throw new Error('Execution scope selector missing')
if (!main051.includes("base = path.resolve(app.getAppPath())") || !main051.includes("base = safeProjectPath(projectId, '').base")) throw new Error('Separate project/app working directories missing')
if (!main051.includes('if (app.isPackaged) return { command: command.label') || !main051.includes("status: 'skipped'")) throw new Error('Packaged-app source execution skip guard missing')
if (!app051.includes('Ambiente: {proposal.scopeLabel}') || !app051.includes('scope: proposal.scope')) throw new Error('Execution environment not shown or passed by UI')
if (!preload051.includes("plan: (payload) => ipcRenderer.invoke('ai:plan'") || !types051.includes("scope: 'project' | 'app'")) throw new Error('Planner bridge or execution scope type contract missing')
console.log('Separate project and ARISE CODE execution environments: PASS')
if (!app051.includes('sendCodeMessage') || !app051.includes('code-agent-composer') || !app051.includes('codeMessages') || !app051.includes('code-workbench')) throw new Error('Integrated CODE agent interface is missing')
if (!styleSource.includes('.code-agent-pane') || !styleSource.includes('.code-files-pane')) throw new Error('Integrated CODE workspace styling is missing')
console.log('Integrated CODE agent and project workbench: PASS')

const corePath = path.join(root, 'electron/core-orchestrator.cjs')
if (!fs.existsSync(corePath)) failures.push('Universal orchestrator module missing')
const coreSource = fs.readFileSync(corePath, 'utf8')
for (const token of ['Núcleo universal', 'Desenvolvimento', 'Criação', 'Remotion Video Engine', 'createTask', 'updateTask', 'listTasks', 'awaiting_approval']) {
  if (!coreSource.includes(token)) failures.push(`Orchestrator capability missing: ${token}`)
}
for (const token of ["core:modules", "tasks:list", "tasks:create", "tasks:update", "tasks:delete"]) {
  if (!main.includes(token) || !preload.includes(token)) failures.push(`Orchestrator IPC missing: ${token}`)
}
if (!preload.includes("version: '0.9.55'") || pkg.version !== '0.9.55') failures.push('Application version is not 0.9.55')
const videoMain = main
const videoModule = fs.readFileSync(path.join(root, 'electron/video-production.cjs'), 'utf8')
const audiovisualCatalog = fs.readFileSync(path.join(root, 'electron/audiovisual-tools.cjs'), 'utf8')
if (!videoMain.includes('createVideoProduction') || !audiovisualCatalog.includes('write_video_file') || !videoMain.includes('start_video_render') || !(videoMain.includes("['video-production', 'animated-shorts', 'arise'].includes(activeSkillId) ? audiovisualTools") || (videoMain.includes("const AUDIOVISUAL_SKILLS = ['video-production', 'animated-shorts', 'personagens-3d', 'arise']") && videoMain.includes('AUDIOVISUAL_SKILLS.includes(activeSkillId) ? audiovisualTools')))) failures.push('Chat audiovisual production tools are not integrated')
if (!videoModule.includes('alignVoice') || !videoModule.includes('createEpisode') || !videoModule.includes('outputExists')) failures.push('Video production runtime is incomplete')
if (!app.includes('codeWorkspaceOpen') || !app.includes('code-scroll-controls') || !app.includes('workspace-closed')) failures.push('CODE conversation-first workspace and scroll controls missing')

const bibleStore = fs.readFileSync(path.join(root, 'electron/memory-store.cjs'), 'utf8')
if (!bibleStore.includes('async saveBible({ projectId, bible })') || !bibleStore.includes('ARISE_BIBLE_MANAGED_START') || !bibleStore.includes('BIBLIA.md')) throw new Error('Living Bible persistence and Markdown synchronization missing')
if (!main.includes("memory:bible:save") || !preload.includes("saveBible: (input) => ipcRenderer.invoke('memory:bible:save', input)")) throw new Error('Living Bible IPC bridge missing')
if (!main.includes('BÍBLIA VIVA DO PROJETO') || !main.includes('memoryStore.getProfile(projectId).profile')) throw new Error('Living Bible is not injected into agent context')
if (!appSource.includes('Bíblia do projeto') || !appSource.includes('Salvar e sincronizar Bíblia') || !appSource.includes('memory.saveBible')) throw new Error('Living Bible editor UI missing')
if (!styleSource.includes('.bible-editor') || !styleSource.includes('.memory-section-tabs')) throw new Error('Living Bible styling missing')
console.log('Living project Bible, SQLite profile, BIBLIA.md sync and CHAT/CODE context: PASS')

if (failures.length) {
  console.error('VALIDATION FAILED')
  failures.forEach(x => console.error(`- ${x}`))
  process.exit(1)
}
console.log('Universal orchestrator and task registry: PASS')

const modeChecks = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
if (!modeChecks.includes('MODO CHAT:') || !modeChecks.includes('MODO CODE:') || !modeChecks.includes("const tools = mode === 'chat' ? [] :") || !modeChecks.includes('MODO DE DESCOBERTA DE WORKFLOW')) throw new Error('Distinct CHAT/CODE agent specializations are missing')
if (!appSource.includes("mode: 'chat'") || !appSource.includes("mode: 'code'")) throw new Error('CHAT/CODE mode is not passed from the interface')
console.log('Distinct CHAT and CODE agent modes: PASS')
if (!modeChecks.includes("const workflowPlanning = mode === 'code' && payload?.workflowPlanning === true") || !(modeChecks.includes("const activeSkillId = (workflowPlanning || isGivemotionMode) ? null : isAriseThreeMode ? 'img2threejs' : (loadedProjectSkill ? savedProjectSkillId : '')") || modeChecks.includes("const activeSkillId = (workflowPlanning || isGivemotionMode) ? null : isAriseThreeMode ? 'img2threejs' : isSeriesMode ? (loadedProjectSkill ? 'animated-shorts' : '') : (loadedProjectSkill ? savedProjectSkillId : '')") || modeChecks.includes("const activeSkillId = (workflowPlanning || isGivemotionMode) ? null : isAriseThreeMode ? 'img2threejs' : isCurtasMode ? (curtasSkill ? 'curtas' : '') : isSeriesMode ? (loadedProjectSkill ? 'animated-shorts' : '') : (loadedProjectSkill ? savedProjectSkillId : '')"))) throw new Error('Project Skill selection must be explicit and workflow planning must bypass it')
if (!videoMain.includes('SELEÇÃO OBRIGATÓRIA DE SKILL DESTE PROJETO') || !videoMain.includes('list_project_skills') || !videoMain.includes('set_project_skill') || videoMain.includes('await chooseSkill(payload')) throw new Error('Luna must ask and persist an explicit per-project Skill choice; automatic chat selection is forbidden')
if (!videoMain.includes('selectedSkillId') || !videoMain.includes('current_project_only')) throw new Error('Project-scoped Skill persistence is missing')
if (!modeChecks.includes("const tools = mode === 'chat' ? [] :") || !modeChecks.includes('RESTRIÇÃO DE PLANEJAMENTO')) throw new Error('Workflow planning must expose only bounded read-only project tools')
if (!appSource.includes('workflowPlanning: true') || !appSource.includes('MODO DE DESCOBERTA DE WORKFLOW')) throw new Error('Productions discovery must use workflow planning context')
console.log('Productions workflow discovery: project read access, no Skill interview and read-only tool boundary: PASS')

const copyChecks = ['copyMessage', 'Copiar resposta', 'message-copy-btn', 'navigator.clipboard', 'document.execCommand']
for (const token of copyChecks) if (!appSource.includes(token) && !styleSource.includes(token)) throw new Error(`Message copy feature missing: ${token}`)
if (!styleSource.includes('user-select: text') || !styleSource.includes('-webkit-user-select: text')) throw new Error('Selectable message text is missing')
console.log('Assistant response copy controls and mouse text selection: PASS')

if (!app.includes('TaskManagerPanel') || !app.includes('Tarefa registrada no orquestrador.') || !app.includes('tasks.create') || !app.includes('tasks.update') || !styleSource.includes('.task-manager-panel')) throw new Error('Orchestrator task manager UI integration is missing')
console.log('Orchestrator task manager UI and project-scoped task workflow: PASS')

const orchestratorSource = fs.readFileSync(path.join(root, 'electron/core-orchestrator.cjs'), 'utf8')
if (!orchestratorSource.includes('deleteTask: async')) throw new Error('Task deletion backend missing')
const taskUiSource = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!taskUiSource.includes('task-delete-btn') || !taskUiSource.includes('Estado da tarefa atualizado e salvo.')) throw new Error('Task manager delete/status UX missing')
console.log('Task deletion and status workflow: PASS')

const plannerMain = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const plannerCore = fs.readFileSync(path.join(root, 'electron/core-orchestrator.cjs'), 'utf8')
const plannerPreload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
if (!plannerMain.includes("ipcMain.handle('ai:plan'") || !plannerMain.includes('dependsOn') || !plannerMain.includes('O plano retornado precisa conter')) throw new Error('AI plan generation and dependency validation missing')
if (!plannerCore.includes('createTasksBatch') || !plannerCore.includes('dependsOn')) throw new Error('Atomic task batch creation or dependency storage missing')
if (!plannerPreload.includes("plan: (payload) => ipcRenderer.invoke('ai:plan'") || !plannerPreload.includes("createBatch: (tasks) => ipcRenderer.invoke('tasks:create-batch'")) throw new Error('Planner IPC bridge missing')
if (!appSource.includes('Conversar com o agente') || !appSource.includes('Gerar plano com esta conversa') || !appSource.includes('createBatch(result.tasks.map') || !appSource.includes('Plano registrado')) throw new Error('Automatic AI plan registration flow missing')
if (!styleSource.includes('.task-plan-preview')) throw new Error('AI plan preview styling missing')
if (pkg.version !== '0.9.55' || !plannerPreload.includes("version: '0.9.55'")) throw new Error('Application version is not 0.9.55')
console.log('AI task planning, dependency preview and automatic task registration: PASS')
if (!appSource.includes('skillProfiles') || !appSource.includes('discoveryMessages') || !plannerMain.includes('Respostas da entrevista:')) throw new Error('Skill-driven discovery interview is missing')
if (!appSource.includes('video-production') || !appSource.includes('development') || !appSource.includes('general')) throw new Error('Skill profiles are incomplete')
console.log('Skill registry, contextual interview and briefing-aware planning: PASS')


// Conversational Skill discovery
if (!appSource.includes('MODO DE DESCOBERTA DE WORKFLOW') || !appSource.includes('sendDiscoveryMessage') || !appSource.includes('Gerar plano com esta conversa') || !appSource.includes('discovery-transcript')) throw new Error('Conversational discovery workflow missing')
if (appSource.includes('skillProfiles[skillId].questions.map')) throw new Error('Static interview form is still present')
console.log('Conversational Skill discovery and chat-based briefing: PASS');

if (!main.includes("slice(0, 12000)")) throw new Error('Discovery conversation context limit is too small')

const memorySource = fs.readFileSync(path.join(root, 'electron/memory-store.cjs'), 'utf8')
for (const token of ['CREATE TABLE IF NOT EXISTS memory_records', 'CREATE TABLE IF NOT EXISTS project_memory', 'project_id TEXT NOT NULL', 'source_type TEXT NOT NULL', 'async create(input)', 'search({ projectId, query', 'saveProfile({ projectId, profile })', 'await this.persist()']) if (!memorySource.includes(token)) throw new Error(`Memory Core component missing: ${token}`)
for (const token of ['memory:overview', 'memory:list', 'memory:search', 'memory:create', 'memory:update-status', 'memory:delete', 'memory:profile:get', 'memory:profile:save']) if (!main.includes(token) || !preload.includes(token)) throw new Error(`Memory IPC operation missing: ${token}`)
if (!main.includes('await memoryStore.initialize()') || !main.includes('registerMemoryHandlers()')) throw new Error('Memory Core startup integration missing')
console.log('Memory Core SQLite persistence, project isolation, provenance and IPC: PASS')

const memoryUi = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!memoryUi.includes('function MemoryPanel') || !memoryUi.includes('memory.create') || !memoryUi.includes('memory.list') || !memoryUi.includes('memory.updateStatus') || !memoryUi.includes('memory.delete')) throw new Error('Persistent memory UI CRUD integration missing')
if (!memoryUi.includes("tab === 'Memória'") || !memoryUi.includes("'Produções', 'Memória'")) throw new Error('Memory panel is not connected to CHAT and CODE workspaces')
if (!main.includes('memoryStore.list({ projectId, limit: 500 })') || !main.includes('rankRelevant(memoryCandidates') || !main.includes('MEMÓRIA PERSISTENTE DO PROJETO')) throw new Error('Persistent memory is not injected into the agent context')
if (main.includes('A memória será conectada ao armazenamento do projeto na próxima etapa') || memoryUi.includes('A persistência real da memória por projeto será conectada ao backend')) throw new Error('Stale placeholder claiming memory backend is not connected')
console.log('Memory Core UI, CRUD, CHAT/CODE context retrieval and truthful status: PASS')

const sessionUi = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!sessionUi.includes('sessions.create(projectId)') || !sessionUi.includes('sessions.save(projectId') || !sessionUi.includes('const latest = sessions[0]')) throw new Error('Automatic project chat session persistence and restore missing')
if (!main.includes('localeCompare(String(a.updatedAt))')) throw new Error('Project conversations are not ordered by last update')
console.log('Automatic project chat history creation, persistence and restore: PASS')

const bibleConversationMain = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const bibleConversationApp = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const bibleConversationPreload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
if (!bibleConversationMain.includes('propose_bible_update') || !bibleConversationMain.includes('memoryStore.saveBible') || !bibleConversationMain.includes('preservando o conteúdo anterior')) throw new Error('Automatic confirmed-fact Bible persistence is missing')
if (!bibleConversationPreload.includes('memory:bible:apply-proposal') || !bibleConversationMain.includes('memory:bible:apply-proposal')) throw new Error('Approved Bible proposal persistence IPC is missing')
if (!bibleConversationMain.includes('Nenhuma inferência foi promovida a decisão oficial')) throw new Error('Bible updates must remain separate from official decision approval')
console.log('Conversational Bible automatic persistence, preservation and decision-integrity separation: PASS')


const referenceSkill = fs.readFileSync(path.join(root, 'skills/reference-video-intelligence/SKILL.md'), 'utf8')
const videoSkill = fs.readFileSync(path.join(root, 'skills/video-production/SKILL.md'), 'utf8')
const referenceTool = fs.readFileSync(path.join(root, 'electron/reference-video.cjs'), 'utf8')
if (!referenceSkill.includes('analyze_reference_video') || !referenceTool.includes(fps=1) || !referenceTool.includes('ebur128=peak=true') || !referenceTool.includes('showspectrumpic')) failures.push('Reference Video Intelligence analysis pipeline is incomplete')
if (!videoSkill.includes('Bíblia') || !videoSkill.includes('QA') || !videoSkill.includes('gancho')) failures.push('Audiovisual production Skill workflow is incomplete')
if (!preload.includes('skills: { list:') || !preload.includes('skills:get')) failures.push('Skill Engine IPC bridge is missing')

// Anthropic-compatible, metadata-driven Skill Engine
const skillEngineSource = fs.readFileSync(path.join(root, 'electron/skill-engine.cjs'), 'utf8')
if (!main.includes("require('./skill-engine.cjs')") || !main.includes('skillEngine.discover()') || (!main.includes('skillEngine.readResource') && !main.includes(')).readResource(activeSkill.id, relativePath)'))) throw new Error('Dynamic Skill Engine integration missing')
if (!preload.includes("skills:resources") || !preload.includes("skills:read-resource")) throw new Error('Skill resource IPC bridge missing')
for (const token of ['class SkillEngine', 'async discover()', 'async load(skillId)', 'async listResources(skillId)', 'async readResource(skillId, relativePath)', 'description']) if (!skillEngineSource.includes(token)) throw new Error(`Skill Engine capability missing: ${token}`)
const skillCatalog = JSON.parse(fs.readFileSync(path.join(root, 'skills/catalog.json'), 'utf8'))
for (const entry of skillCatalog.skills) { const skillText = fs.readFileSync(path.join(root, 'skills', entry.file), 'utf8'); if (!/^---\s*\r?\n[\s\S]*?^name:\s*.+\r?\n[\s\S]*?^description:\s*.+/m.test(skillText)) throw new Error(`Anthropic Skill metadata missing: ${entry.id}`) }
console.log('Metadata-driven Skill discovery, on-demand loading, resource listing/reading and IPC: PASS')


const skillEngineSourceV2 = fs.readFileSync(path.join(root, 'electron/skill-engine.cjs'), 'utf8')
if (!skillEngineSourceV2.includes('async resolveScript(') || !skillEngineSourceV2.includes("normalized.startsWith('scripts/')") || !skillEngineSourceV2.includes("['.js', '.cjs', '.mjs']")) throw new Error('Skill script path and extension validation missing')
if (!main.includes("name: 'run_skill_script'") || !main.includes("if (name === 'run_skill_script')") || !main.includes('script.workingDirectory')) throw new Error('Automatic bounded Skill script execution flow missing')
if (!main.includes('A Skill selecionada não exige explicitamente este caminho de script')) throw new Error('Skill script instruction authorization is missing')
if (!main.includes('timeoutMs = 60000') || !main.includes('shell: false') || !main.includes('safeEnv')) throw new Error('Skill script execution safety bounds missing')
if (!main.includes('const nodeExecutable = process.env.npm_node_execpath') || !main.includes('spawn(nodeExecutable, [script.absolutePath]')) throw new Error('Skill scripts must run under Node.js rather than the Electron executable')
if (!main.includes('Script executado automaticamente porque a Skill ativa o exige explicitamente')) throw new Error('Automatic Skill execution evidence note is missing')
if (!preload.includes("version: '0.9.55'") || pkg.version !== '0.9.55') throw new Error('Application version is not 0.9.55')

// Command scope diagnostics must distinguish the app from the selected user project.
for (const token of ["scope === 'app'", "scope === 'project'", "status: 'skipped'", "error.code === 'ENOENT'", "suggestedScope: scope === 'project' ? 'app' : null", 'DIAGNÓSTICO E ESCOPO DE EXECUÇÃO', 'use scope=app']) {
  if (!main.includes(token)) throw new Error(`Command execution scope diagnostic missing: ${token}`)
}
if (!main.includes('return await executeAllowedProjectCommand({ commandId, scope, projectId })')) throw new Error('Legacy command approval route does not use the shared safe command runner')
console.log('App/project command scope detection, missing-manifest skip handling and shared execution path: PASS')

console.log('Automatic Skill script execution with path, runtime and resource bounds: PASS')


// Contextual Skill routing and task-scoped script authorization
if (!skillEngineSource.includes('async rank(text)') || !skillEngineSource.includes('entry.triggers')) throw new Error('Contextual Skill ranking and trigger metadata are missing')
if (main.includes("const ranked = await skillEngine.rank(String(lastUserText || ''))") || !main.includes('projectRecord?.selectedSkillId')) throw new Error('Chat must use the explicit project Skill and must not auto-route by keyword')
if (!main.includes('activeSkill.content.includes(requestedScriptPath)')) throw new Error('Explicit Skill instruction check for script execution is missing')
const generalSkillSource = fs.readFileSync(path.join(root, 'skills/general/SKILL.md'), 'utf8')
if (!generalSkillSource.includes('scripts/skill-engine-self-test.cjs')) throw new Error('General Skill diagnostic script instruction is missing')
if (!Array.isArray(skillCatalog.skills.find(item => item.id === 'general')?.triggers) || !skillCatalog.skills.find(item => item.id === 'general').triggers.includes('teste do executor de scripts')) throw new Error('General Skill diagnostic routing trigger is missing')
console.log('Explicit project Skill selection and instruction-bound script authorization: PASS')


// Skill operational resources are discoverable and readable by the active agent.
const videoSkillReferences = [
  'skills/video-production/references/edu-dark-case-study.md',
  'skills/video-production/references/animated-shorts-workflow.md'
]
for (const reference of videoSkillReferences) if (!fs.existsSync(path.join(root, reference))) throw new Error(`Skill reference resource missing: ${reference}`)
const videoSkillText = fs.readFileSync(path.join(root, 'skills/video-production/SKILL.md'), 'utf8')
if (!videoSkillText.includes('references/edu-dark-case-study.md') || !videoSkillText.includes('references/animated-shorts-workflow.md')) throw new Error('Video production Skill does not reference its operational resources')
if (!main.includes("name: 'list_skill_resources'") || !main.includes("name: 'read_skill_resource'") || !main.includes('const skillResourceManifest = activeSkillResources') || !main.includes('engineForSkill(activeSkill.id)') || !main.includes('.readResource(activeSkill.id, relativePath)') || !main.includes('.listResources(activeSkill.id)')) throw new Error('Active Skill resource tools are not integrated into the agent')
if (!main.includes('USO OPERACIONAL DA SKILL') || !main.includes('Não invente conteúdo de recursos que ainda não leu')) throw new Error('Agent Skill resource-use instructions are missing')
console.log('Active Skill resource manifest, contextual reading tools and audiovisual references: PASS')

// Project Knowledge & Provenance: classification, confidence, source attribution and project isolation.
const memoryStoreSource = fs.readFileSync(path.join(root, 'electron/memory-store.cjs'), 'utf8')
const memoryUiSource = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const memoryTypesSource = fs.readFileSync(path.join(root, 'src/vite-env.d.ts'), 'utf8')
for (const token of ['CLASSIFICATIONS', 'CONFIDENCE_LEVELS', 'ALTER TABLE memory_records ADD COLUMN classification', 'ALTER TABLE memory_records ADD COLUMN confidence', 'classification, confidence, created_at', "scope: 'project'"]) if (!memoryStoreSource.includes(token)) throw new Error(`Memory provenance schema/migration missing: ${token}`)
for (const token of ['classification', 'confidence', 'verified_fact', 'test_record', 'legacy_unclassified']) if (!memoryUiSource.includes(token)) throw new Error(`Memory provenance UI missing: ${token}`)
for (const token of ['classification: string', 'confidence: string', 'scope: string']) if (!memoryTypesSource.includes(token)) throw new Error(`Memory provenance type missing: ${token}`)
if (!memoryTypesSource.includes('classification?:') || !memoryTypesSource.includes('confidence?:')) throw new Error('Memory create IPC contract is missing classification/confidence fields')
for (const token of ["useState<'approved_decision' | 'verified_fact' | 'test_record' | 'suggestion' | 'inference' | 'imported_reference' | 'legacy_unclassified'>", "useState<'confirmed' | 'reported' | 'unverified' | 'inferred' | 'unknown'>"]) if (!memoryUiSource.includes(token)) throw new Error('Memory provenance UI state is not constrained to the IPC union types')
for (const token of ['ESCOPO: projeto', 'classificação:', 'confiança:', 'PROVENIÊNCIA, INTEGRIDADE E ISOLAMENTO', 'nunca importe memória de outro projeto', 'Um teste nunca é decisão']) if (!main.includes(token)) throw new Error(`Agent provenance and project-isolation instruction missing: ${token}`)
if (!main.includes('memoryStore.list({ projectId, limit: 500 })') || !main.includes('rankRelevant(memoryCandidates')) throw new Error('Agent memory retrieval is not scoped to the active project')
console.log('Project Knowledge & Provenance classification, migration, source attribution and project isolation: PASS')
if (!memoryUiSource.includes("setType('knowledge'); setClassification('verified_fact'); setConfidence('confirmed')")) throw new Error('Memory form does not reset the record type after save')
if (!memoryUiSource.includes("classification: type === 'decision' ? 'suggestion' : classification")) throw new Error('Pending decisions are not created as suggestions')
if (!memoryStoreSource.includes("type === 'decision' && status === 'approved'" ) || !memoryStoreSource.includes("'approved_decision'")) throw new Error('Decision approval does not promote classification to approved_decision')
if (!memoryStoreSource.includes("normalizedClassification === 'approved_decision' && (type !== 'decision' || status !== 'approved')")) throw new Error('approved_decision is not guarded by decision type and approved status')
if (!memoryStoreSource.includes("UPDATE memory_records SET classification = 'suggestion' WHERE type = 'decision' AND status = 'proposed' AND classification = 'approved_decision'")) throw new Error('Existing pending decisions are not safely normalized')
console.log('Memory classification lifecycle, form reset and approval promotion: PASS')


// Decision integrity gate: administrative approval is not semantic proof.
const decisionIntegritySource = fs.readFileSync(path.join(root, 'electron/decision-integrity.cjs'), 'utf8')
if (!memoryStoreSource.includes("require('./decision-integrity.cjs')") || !decisionIntegritySource.includes('function assessRecordIntegrity(record)') || !decisionIntegritySource.includes('officialDecision') || !decisionIntegritySource.includes('integrityReasons')) throw new Error('Decision integrity assessment is missing')
const { assessRecordIntegrity } = require(path.join(root, 'electron/decision-integrity.cjs'))
const validDecision = assessRecordIntegrity({ type: 'decision', status: 'approved', classification: 'approved_decision', confidence: 'confirmed', title: 'Estilo de produção', content: 'A equipe adotará este fluxo de produção.' })
const testDecision = assessRecordIntegrity({ type: 'decision', status: 'approved', classification: 'approved_decision', confidence: 'confirmed', title: 'Decisão de teste', content: 'Este registro deve aguardar aprovação.' })
const legacyDecision = assessRecordIntegrity({ type: 'decision', status: 'approved', classification: 'legacy_unclassified', confidence: 'unknown', title: 'Estilo visual', content: 'Animação 3D cinematográfica.' })
if (!validDecision.officialDecision || testDecision.officialDecision || legacyDecision.officialDecision) throw new Error('Decision integrity runtime scenarios failed')
if (!decisionIntegritySource.includes('conteúdo contém marcador de teste, hipótese ou aprovação pendente')) throw new Error('Decision contradiction markers are not checked')
if (!memoryStoreSource.includes('A decisão não pode ser confirmada')) throw new Error('Decision approval integrity gate is missing')
if (!main.includes('integridade: ${integrity}') || !main.includes('NÃO É DECISÃO OFICIAL') || !main.includes('DECISÃO OFICIAL CONFIRMADA')) throw new Error('Agent memory context is missing explicit decision-integrity status')
if (!main.includes('status=approved NÃO basta para declarar uma decisão oficial')) throw new Error('Agent is not instructed to distinguish administrative approval from semantic integrity')
console.log('Decision integrity assessment, approval guard and agent-context gating: PASS')

const agentCore = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
if (!agentCore.includes("name: 'write_project_file'") || !agentCore.includes("if (name === 'write_project_file')")) throw new Error('Autonomous project file writer is missing')
if (!agentCore.includes('createHash') || !agentCore.includes('assertNoSymlinkPath') || !agentCore.includes('200000')) throw new Error('Autonomous file writer safety controls are missing')
if (!agentCore.includes('Ações destrutivas') || !agentCore.includes('Não peça aprovação para cada gravação normal')) throw new Error('Agent autonomy policy is missing')
if (!agentCore.includes('isProtectedProjectConfig(relative)') || !agentCore.includes('package-lock.json')) throw new Error('Critical configuration approval boundary is missing')
console.log('Agent Execution Core: autonomous common-file writes and critical-config approval boundary: PASS')
if (agentCore.includes('const MAX_TOOL_ROUNDS = 20') || agentCore.includes('const MAX_TOOL_CALLS = 60') || agentCore.includes('const MAX_TOOL_OUTPUT_CHARS = 160000') || agentCore.includes('const MAX_TURN_MS = 12 * 60 * 1000') || !agentCore.includes('while (true)')) throw new Error('Artificial global execution limits remain or the continuous orchestration loop is missing')
if (!agentCore.includes('function_call_output') || !agentCore.includes('toolTrace') || !agentCore.includes('requestOpenAI(input)')) throw new Error('Tool result closure, execution trace or model continuation is missing')
if (!agentCore.includes('AbortSignal.timeout(90000)') || !agentCore.includes('executionLimited: false')) throw new Error('Individual API timeout or truthful unlimited-execution status is missing')
console.log('Agent Execution Core: continuous multi-round orchestration, tool-call closure and individual API timeout: PASS')


// Agent Execution Core 2: persistent checkpoints, recovery and evidence verification.
const executionJournalSource = fs.readFileSync(path.join(root, 'electron/execution-journal.cjs'), 'utf8')
if (!main.includes("require('./execution-journal.cjs')") || !main.includes('executionJournal.start') || !main.includes('executionJournal.checkpoint') || !main.includes('executionJournal.interrupt') || !main.includes('executionJournal.complete')) throw new Error('Persistent Agent Execution journal is not integrated')
for (const token of ['async start(', 'async checkpoint(', 'async complete(', 'async interrupt(', 'async recoverable(', 'async markResumed(', 'agent-executions.json']) if (!executionJournalSource.includes(token)) throw new Error(`Execution journal capability missing: ${token}`)
if (!main.includes("method: 'read_back_sha256'") || !main.includes('actualHash !== expectedHash')) throw new Error('Write read-back evidence verification is missing')
if (!main.includes('recovery_guidance') || !main.includes("['read_project_file', 'list_project_files', 'analyze_project']")) throw new Error('Safe tool recovery behavior is missing')
if (!main.includes('CONTINUIDADE:') || !main.includes('recoverableRun.checkpoints') || !main.includes('markResumed')) throw new Error('Interrupted execution continuation context is missing')
console.log('Agent Execution Core 2: recovery, evidence verification and persisted continuation: PASS')

;(async () => {
  const os = require('node:os')
  const temp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'arise-execution-journal-'))
  try {
    const { createExecutionJournal } = require(path.join(root, 'electron/execution-journal.cjs'))
    const journal = createExecutionJournal({ dataDirectory: temp })
    const run = await journal.start({ projectId: 'project-a', request: 'Criar um arquivo de teste.' })
    await journal.checkpoint(run.id, { tool: 'write_project_file', status: 'succeeded', path: 'AGENT-TEST.md', evidence: { type: 'file_write_readback', status: 'verified', sha256: 'abc123' } })
    await journal.interrupt(run.id, 'Interrupção simulada para teste.')
    const recovered = await journal.recoverable('project-a')
    if (!recovered || recovered.id !== run.id || recovered.checkpoints.length !== 1 || recovered.evidence[0]?.status !== 'verified') throw new Error('Execution journal recovery/evidence scenario failed')
    await journal.markResumed(run.id)
    if (await journal.recoverable('project-a')) throw new Error('A resumed execution must not be offered repeatedly')
    const next = await journal.start({ projectId: 'project-a', request: 'Continuar a tarefa.', resumedFrom: run.id })
    await journal.complete(next.id, 'Concluído após retomada.')
    const history = await journal.list('project-a')
    if (history.length !== 2 || history[0].status !== 'completed') throw new Error('Execution journal history scenario failed')
    if ((await journal.list('project-b')).length !== 0) throw new Error('Execution journal project isolation failed')
    console.log('Agent Execution Core 2: journal persistence, recovery, resume and project isolation: PASS')
  } finally {
    await fs.promises.rm(temp, { recursive: true, force: true })
  }
})().catch(error => { console.error(error); process.exitCode = 1 })

const activityMain = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const activityPreload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8')
const activityRenderer = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
if (!(activityMain.includes("event.sender.send('ai:activity'") && activityMain.includes("emitActivity('verifying'") && activityMain.includes("emitActivity('completed'"))) failures.push('Agent activity events are incomplete')
if (!(activityPreload.includes("ipcRenderer.on('ai:activity'") && activityPreload.includes("removeListener('ai:activity'"))) failures.push('Agent activity IPC subscription/cleanup is incomplete')
if (!(activityRenderer.includes('onActivity(activity') && activityRenderer.includes('agentActivity?.detail'))) failures.push('Agent activity UI binding is incomplete')
if (!failures.length) console.log('Agent Activity: real execution stages, IPC subscription and UI binding: PASS')

// Agent specialist delegation: bounded read-only tools; principal retains control.
const specialistSource = fs.readFileSync(path.join(root, 'electron/agent-specialists.cjs'), 'utf8')
if (!main.includes("name: 'delegate_specialist'") || !main.includes("if (name === 'delegate_specialist')") || !main.includes('specialistCalls >= 2')) throw new Error('Specialist delegation tool or per-turn budget is missing')
for (const token of ['createSpecialistRunner', 'validateDelegation', 'MAX_TASK_CHARS', 'MAX_CONTEXT_CHARS', 'MAX_OUTPUT_CHARS', 'store: false', 'AbortSignal.timeout(90000)']) if (!specialistSource.includes(token)) throw new Error(`Specialist delegation safety missing: ${token}`)
if (!specialistSource.includes('somente para leitura') || !specialistSource.includes('Não afirme que realizou operações')) throw new Error('Specialist tool-less and truthful execution constraints are missing')
if (!specialistSource.includes('MAX_TOOL_CALLS') || !specialistSource.includes('MAX_READ_OPERATIONS') || !specialistSource.includes('MAX_FILE_PROPOSALS') || !main.includes('specialistDraftCount >= 3') || !specialistSource.includes('READ_TOOLS') || !main.includes('executeReadTool: async')) throw new Error('Specialist bounded read-only tool access is missing')
if (!specialistSource.includes('FILE_DRAFT_TOOL') || !specialistSource.includes('propose_file_draft') || !main.includes('draft_ready: true') || !main.includes('Rascunho devolvido ao agente principal')) throw new Error('Luna draft handoff to autonomous principal writer is missing')
if (!main.includes('Delegação para outros agentes está desativada nesta versão') || !main.includes('ESPECIALISTAS E ESCRITA AUTÔNOMA') || !main.includes('isProtectedProjectConfig(relative)')) throw new Error('Luna-only autonomy or critical-config approval boundary is missing')
console.log('Agent Orchestration Core: Luna-only bounded tools and principal control: PASS')

;(async () => {
  const { validateDelegation, createSpecialistRunner } = require(path.join(root, 'electron/agent-specialists.cjs'))
  let rejected = false
  try { validateDelegation({ specialist: 'terra', task: 'x' }) } catch { rejected = true }
  if (!rejected) throw new Error('Terra delegation must be disabled in this release')
  rejected = false
  try { validateDelegation({ specialist: 'sol', task: 'x' }) } catch { rejected = true }
  if (!rejected) throw new Error('Unknown specialist must be rejected')
  rejected = false
  try { validateDelegation({ specialist: 'luna', task: 'x'.repeat(6001) }) } catch { rejected = true }
  if (!rejected) throw new Error('Oversized specialist task must be rejected')
  let requestIndex = 0
  const runner = createSpecialistRunner({ fetchImpl: async (_url, options) => {
    requestIndex += 1
    const body = JSON.parse(options.body)
    if (requestIndex === 1) {
      if (!Array.isArray(body.tools) || !body.tools.some(tool => tool.name === 'list_project_files') || !body.tools.some(tool => tool.name === 'read_project_file')) throw new Error('Specialist read-only tools were not supplied')
      return { ok: true, json: async () => ({ id: 'resp-tool', output: [{ type: 'reasoning', id: 'rs_1', encrypted_content: 'encrypted-test' }, { type: 'function_call', name: 'read_project_file', call_id: 'call-1', arguments: JSON.stringify({ path: 'BIBLIA.md' }) }] }) }
    }
    if (body.previous_response_id !== undefined || body.store !== false || !Array.isArray(body.input) || !body.input.some(item => item.type === 'reasoning' && item.encrypted_content === 'encrypted-test') || !body.input.some(item => item.type === 'function_call' && item.call_id === 'call-1') || !body.input.some(item => item.type === 'function_call_output' && item.call_id === 'call-1') || !body.instructions) throw new Error('Stateless specialist continuation did not replay the full response and tool result')
    return { ok: true, json: async () => ({ id: 'resp-final', output_text: 'Resultado de teste com leitura' }) }
  } })
  const result = await runner({ apiKey: 'test-key', specialist: 'luna', model: 'test-model', task: 'Analise a Bíblia', context: 'Contexto fictício', executeReadTool: async (name, args) => ({ path: args.path, content: 'Conteúdo de teste' }) })
  if (result.result !== 'Resultado de teste com leitura' || result.specialist !== 'luna' || result.toolCalls !== 1 || result.readOperations !== 1 || result.evidence[0].path !== 'BIBLIA.md') throw new Error('Specialist read-only tool cycle failed')
  console.log('Agent Orchestration Core: bounded specialist read-only tool cycle and mocked response: PASS')

  let lunaProposalRequest = 0
  const lunaRunner = createSpecialistRunner({ fetchImpl: async (_url, options) => {
    lunaProposalRequest += 1
    const body = JSON.parse(options.body)
    if (lunaProposalRequest === 1) {
      if (!body.tools.some(tool => tool.name === 'propose_file_draft')) throw new Error('Luna must receive the controlled file proposal tool')
      return { ok: true, json: async () => ({ id: 'resp-luna-proposal', output: [{ type: 'function_call', name: 'propose_file_draft', call_id: 'call-proposal', arguments: JSON.stringify({ path: 'draft.md', operation: 'create', content: '# Draft', summary: 'Rascunho' }) }] }) }
    }
    if (!body.input.some(item => item.type === 'function_call_output' && item.call_id === 'call-proposal')) throw new Error('Luna proposal result was not returned in stateless continuation')
    return { ok: true, json: async () => ({ id: 'resp-luna-final', output_text: 'Proposta preparada para aprovação.' }) }
  } })
  const lunaResult = await lunaRunner({ apiKey: 'test-key', specialist: 'luna', model: 'test-model', task: 'Prepare um rascunho', executeReadTool: async (name, args) => ({ path: args.path, proposal_created: true }) })
  if (lunaResult.fileProposals !== 1 || lunaResult.evidence[0].status !== 'proposal_prepared') throw new Error('Luna controlled proposal cycle failed')

  let batchRequest = 0
  const batchRunner = createSpecialistRunner({ fetchImpl: async (_url, options) => {
    batchRequest += 1
    const body = JSON.parse(options.body)
    if (batchRequest === 1) {
      if (!body.tools.some(tool => tool.name === 'propose_file_draft')) throw new Error('Luna batch proposal tool is missing')
      return { ok: true, json: async () => ({ id: 'resp-luna-batch', output: [1, 2, 3].map(index => ({ type: 'function_call', name: 'propose_file_draft', call_id: `call-batch-${index}`, arguments: JSON.stringify({ path: `draft-${index}.md`, operation: 'create', content: `# Draft ${index}`, summary: `Rascunho ${index}` }) })) }) }
    }
    if (![1, 2, 3].every(index => body.input.some(item => item.type === 'function_call_output' && item.call_id === `call-batch-${index}`))) throw new Error('All batch proposal outputs must be replayed')
    return { ok: true, json: async () => ({ id: 'resp-luna-batch-final', output_text: 'Três propostas preparadas.' }) }
  } })
  const batchResult = await batchRunner({ apiKey: 'test-key', specialist: 'luna', model: 'test-model', task: 'Prepare três rascunhos', executeReadTool: async (_name, args) => ({ path: args.path, proposal_created: true }) })
  if (batchResult.fileProposals !== 3 || batchResult.evidence.filter(item => item.status === 'proposal_prepared').length !== 3) throw new Error('Luna bounded multi-file proposal cycle failed')
  console.log('Agent Orchestration Core: up to three independent file proposals per Luna task: PASS')

  const overLimitRunner = createSpecialistRunner({ fetchImpl: async () => ({ ok: true, json: async () => ({ id: 'resp-luna-over-limit', output: [1, 2, 3, 4].map(index => ({ type: 'function_call', name: 'propose_file_draft', call_id: `call-over-${index}`, arguments: JSON.stringify({ path: `over-${index}.md`, operation: 'create', content: `# ${index}`, summary: 'Teste de limite' }) })) }) }) })
  let overLimitRejected = false
  try { await overLimitRunner({ apiKey: 'test-key', specialist: 'luna', model: 'test-model', task: 'Teste de limite', executeReadTool: async (_name, args) => ({ path: args.path, proposal_created: true }) }) } catch (error) { overLimitRejected = /no máximo 3 propostas/.test(error.message) }
  if (!overLimitRejected) throw new Error('Luna must reject a fourth file proposal in one task')
  console.log('Agent Orchestration Core: fourth proposal rejected by per-task limit: PASS')

  console.log('Agent Orchestration Core: Terra delegation disabled; Luna-only policy: PASS')
})().catch(error => { console.error(error); process.exitCode = 1 })
