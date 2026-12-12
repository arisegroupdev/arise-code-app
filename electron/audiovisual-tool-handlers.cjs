'use strict'

// Audiovisual tool execution adapters.
// The shared catalog/policy lives in audiovisual-tools.cjs; this module owns
// the Electron-backed execution handlers and receives dependencies explicitly.
const UNHANDLED = Symbol('UNHANDLED_AUDIOVISUAL_TOOL')

async function handleAudiovisualTool(name, args, context) {
  const {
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
  } = context

      if (name === 'list_video_engines') {
        if (!['code', 'chat'].includes(mode)) throw new Error('A consulta dos motores audiovisuais não está disponível neste modo.')
        const engines = await audiovisualEngines.list()
        return { count: engines.length, engines, note: 'Catálogo dos motores independentes. A listagem não executa nem instala nada.' }
      }
      if (name === 'inspect_video_engine') {
        if (!['code', 'chat'].includes(mode)) throw new Error('A inspeção dos motores audiovisuais não está disponível neste modo.')
        const result = await audiovisualEngines.inspect(String(args.engineId || ''), projectId)
        emitActivity('analyzing', `Diagnóstico somente leitura do motor ${result.engine.name}.`)
        return result
      }
      if (name === 'read_video_template') {
        assertAudiovisualToolAccess(mode, "A leitura de templates")
        return await videoProduction.readTemplate(String(args.path || ''))
      }
      if (name === 'get_scene_catalog') {
        assertAudiovisualToolAccess(mode, "A leitura do catálogo de cenas")
        return await videoProduction.sceneCatalog()
      }
      if (name === 'character_2d_create') {
        assertAudiovisualToolAccess(mode, "A criação de personagem 2D")
        emitActivity('analyzing', `Criando personagem 2D novo: ${String(args.nome || args.id || '').slice(0, 40)}`)
        return await videoProduction.createCharacter2d(args)
      }
      if (name === 'search_3d_models') {
        assertAudiovisualToolAccess(mode, "A busca de objetos 3D")
        emitActivity('analyzing', `Procurando objeto 3D grátis: ${String(args.query || '').slice(0, 60)}`)
        return await videoProduction.searchModels(String(args.query || ''), Number(args.limit) || 8)
      }
      if (name === 'fetch_3d_model') {
        assertAudiovisualToolAccess(mode, "O download de objetos 3D")
        emitActivity('executing', `Baixando objeto 3D grátis: ${String(args.id || '').slice(0, 60)}`)
        return await videoProduction.fetchModel(projectId, String(args.id || ''))
      }
      if (name === 'write_video_file') {
        assertAudiovisualToolAccess(mode, "A gravação de cenas")
        const result = await videoProduction.writeEpisodeFile(projectId, 'animated-shorts', String(args.path || ''), String(args.content || ''), String(args.operation || 'create'))
        emitActivity('verifying', `Arquivo audiovisual verificado: ${result.path}`)
        return result
      }
      if (name === 'prepare_video_project') {
        assertAudiovisualToolAccess(mode, "A preparação")
        const result = await videoProduction.prepare(projectId, String(args.engineId || 'animated-shorts'))
        emitActivity('verifying', 'Kit audiovisual preparado e isolado no projeto atual.')
        return result
      }
      if (name === 'create_video_episode') {
        assertAudiovisualToolAccess(mode, "A criação de episódio")
        return await videoProduction.createEpisode(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || ''))
      }
      if (name === 'setup_video_engine') {
        assertAudiovisualToolAccess(mode, "A instalação")
        const setupPrompt = { type: 'warning', buttons: ['Instalar dependências', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Preparar motor de vídeo', message: 'O ARISE CODE precisa baixar e instalar as dependências próprias do Remotion (só desta vez neste computador).', detail: 'A instalação ficará isolada em video-production/animated-shorts e não modificará node_modules do ARISE CODE. É necessária conexão com a internet.' }
        // v3.8: só pergunta quando é preciso BAIXAR (primeira vez no computador ou nova versão do motor);
        // projetos seguintes reaproveitam a cópia compartilhada sem janela nenhuma
        const deps = await videoProduction.depsStatus(projectId, String(args.engineId || 'animated-shorts')).catch(() => ({ needsDownload: true }))
        if (deps.needsDownload) {
          const setupParent = BrowserWindow.getFocusedWindow()
          const confirmation = setupParent ? await dialog.showMessageBox(setupParent, setupPrompt) : await dialog.showMessageBox(setupPrompt)
          if (confirmation.response !== 0) return { started: false, canceled: true, note: 'Instalação cancelada pelo usuário.' }
        }
        const result = await videoProduction.setup(projectId, String(args.engineId || 'animated-shorts'))
        emitActivity('executing', `Preparação de dependências iniciada: ${result.jobId || 'já em andamento'}.`)
        return result
      }
      if (name === 'import_video_voice') {
        assertAudiovisualToolAccess(mode, "A importação de voz")
        const result = await videoProduction.importVoice(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), dialog)
        if (result.imported) emitActivity('verifying', 'Narração original preservada e cópia WAV preparada.')
        return result
      }
      if (name === 'align_video_voice') {
        assertAudiovisualToolAccess(mode, "O alinhamento")
        const method = ['pausas', 'whisper', 'openai'].includes(String(args.method)) ? String(args.method) : 'pausas'
        if (method !== 'openai') { emitActivity('verifying', method === 'whisper' ? 'Sincronizando a narração com o Whisper local (no computador).' : 'Sincronizando a narração pelas pausas (no computador).'); return await videoProduction.alignVoiceLocal(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), method) }
        return await videoProduction.alignVoice(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), await readOpenAIKey(), dialog)
      }
      if (name === 'generate_video_voice') {
        assertAudiovisualToolAccess(mode, "A geração de voz")
        // v6.6: voz sintética local (Kokoro) é gerada direto, sem janela de confirmação do Windows (pedido do usuário)
        emitActivity('verifying', 'Gerando a narração sintética localmente (Kokoro).')
        return await videoProduction.generateVoice(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), String(args.voice || 'am_michael'), Number(args.speed || 1.05))
      }
      if (name === 'generate_video_sound') {
        assertAudiovisualToolAccess(mode, "A geração de áudio")
        return await videoProduction.generateSound(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'))
      }
      if (name === 'generate_video_stills') {
        assertAudiovisualToolAccess(mode, "A geração de stills")
        return await videoProduction.generateStills(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), Number(args.frame ?? 20), Array.isArray(args.shotIds) && args.shotIds.length ? args.shotIds : (args.shotId ?? null))
      }
      if (name === 'list_video_stills') {
        assertAudiovisualToolAccess(mode, "A listagem de stills")
        return await videoProduction.listStills(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'))
      }
      if (name === 'approve_video_stills') {
        assertAudiovisualToolAccess(mode, "A aprovação de stills")
        // The model tool is only exposed after the user explicitly approves in the
        // conversation. Do not ask for the same approval a second time in a native dialog.
        return await videoProduction.approveStills(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), true, [])
      }
      if (name === 'get_video_pipeline') {
        assertAudiovisualToolAccess(mode, "O estado do pipeline")
        return await videoProduction.pipelineStatus(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'))
      }
      if (name === 'advance_video_pipeline') {
        assertAudiovisualToolAccess(mode, "O avanço do pipeline")
        return await videoProduction.advancePipeline(projectId, String(args.engineId || 'animated-shorts'), String(args.episode || 'ep1'), String(args.composition || 'Short'))
      }
      if (name === 'start_video_render') {
        assertAudiovisualToolAccess(mode, "A renderização")
        const result = await videoProduction.render(projectId, String(args.engineId || 'animated-shorts'), { episode: args.episode, composition: args.composition })
        emitActivity('executing', `Renderização iniciada: ${result.jobId}.`)
        return result
      }
      if (name === 'get_video_job') {
        if (!['code', 'chat'].includes(mode)) throw new Error('A consulta de renderização não está disponível neste modo.')
        const jobId = String(args.jobId || '')
        const waitMs = Math.max(0, Math.min(240, args.waitSeconds === undefined || args.waitSeconds === null ? 120 : (Number(args.waitSeconds) || 0))) * 1000 // v6.6: espera por padrão (antes a Miku consultava o job dezenas de vezes, cada consulta = uma chamada cara)
        const deadline = Date.now() + waitMs
        let job = await videoProduction.status(jobId)
        let lastProgress = null
        // v3.3: espera ativa — o agente acompanha o job até o fim sem depender de o usuário perguntar "terminou?"
        while (waitMs && ['running', 'queued', 'pending', 'starting'].includes(String(job.status)) && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          job = await videoProduction.status(jobId)
          const progress = job.progress ?? null
          if (progress !== lastProgress && progress !== null) { lastProgress = progress; emitActivity('executing', `Job ${jobId}: ${typeof progress === 'number' ? Math.round(progress * (progress <= 1 ? 100 : 1)) + '%' : progress}`) }
        }
        const finished = !['running', 'queued', 'pending', 'starting'].includes(String(job.status))
        return { ...job, waited: waitMs > 0, finished, next: finished ? undefined : 'Ainda em andamento: chame get_video_job de novo com waitSeconds=240.' }
      }
      if (name === 'cancel_video_job') {
        if (!['code', 'chat'].includes(mode)) throw new Error('O cancelamento não está disponível neste modo.')
        return await videoProduction.cancel(String(args.jobId || ''))
      }
      if (name === 'open_video_output') {
        if (!['code', 'chat'].includes(mode)) throw new Error('A abertura do vídeo não está disponível neste modo.')
        const job = await videoProduction.status(String(args.jobId || ''))
        if (job.kind !== 'render' || job.status !== 'completed' || !job.outputExists || !job.outputValidated || !job.output) throw new Error('O MP4 ainda não está pronto ou não foi encontrado.')
        const { target } = safeProjectPath(projectId, job.output)
        await assertNoSymlinkPath(path.join(projectsRoot(), projectId), target)
        const openError = await shell.openPath(target)
        if (openError) throw new Error(openError)
        return { opened: true, path: job.output, bytes: job.outputBytes }
      }
  return UNHANDLED
}

module.exports = {
  handleAudiovisualTool,
  UNHANDLED
}
