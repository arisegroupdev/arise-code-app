const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('ariseDesktop', {
  curtas: { listImages: (projectId) => ipcRenderer.invoke('curtas:list-images', projectId), redo: (projectId, n, ajuste) => ipcRenderer.invoke('curtas:redo', projectId, n, ajuste) },
  refocus: () => ipcRenderer.send('window:refocus'),
  anim2d: { list: () => ipcRenderer.invoke('anim2d:list'), create: (nome) => ipcRenderer.invoke('anim2d:create', nome), retry: (id) => ipcRenderer.invoke('anim2d:retry', id), open: (id) => ipcRenderer.invoke('anim2d:open', id), show: (id, arquivo) => ipcRenderer.invoke('anim2d:show', id, arquivo), remove: (id) => ipcRenderer.invoke('anim2d:remove', id), onProgress: (cb) => { const h = (_e, p) => cb(p); ipcRenderer.on('anim2d:progress', h); return () => ipcRenderer.removeListener('anim2d:progress', h) }, onChanged: (cb) => { const h = () => cb(); ipcRenderer.on('anim2d:changed', h); return () => ipcRenderer.removeListener('anim2d:changed', h) } },
  batch: { state: () => ipcRenderer.invoke('batch:state'), addVideos: () => ipcRenderer.invoke('batch:add-videos'), addPoses: () => ipcRenderer.invoke('batch:add-poses'), addMusicas: () => ipcRenderer.invoke('batch:add-musicas'), removePose: (n) => ipcRenderer.invoke('batch:remove-pose', n), removeMusica: (n) => ipcRenderer.invoke('batch:remove-musica', n), update: (id, patch) => ipcRenderer.invoke('batch:update', id, patch), remove: (id) => ipcRenderer.invoke('batch:remove', id), saveConfig: (c) => ipcRenderer.invoke('batch:config-save', c), texts: (ids) => ipcRenderer.invoke('batch:texts', ids), render: (ids) => ipcRenderer.invoke('batch:render', ids), markSent: (id, r) => ipcRenderer.invoke('batch:mark-sent', id, r), show: (f) => ipcRenderer.invoke('batch:show', f), removeMany: (ids) => ipcRenderer.invoke('batch:remove-many', ids), download: (ids) => ipcRenderer.invoke('batch:download', ids), saveDesign: (id, d, imgs) => ipcRenderer.invoke('batch:save-design', id, d, imgs), applyDesign: (id, ids) => ipcRenderer.invoke('batch:apply-design', id, ids), addImageData: (n, d) => ipcRenderer.invoke('batch:add-image-data', n, d), onProgress: (cb) => { const h = (_e, p) => cb(p); ipcRenderer.on('batch:progress', h); return () => ipcRenderer.removeListener('batch:progress', h) } },
  costs: { project: (projectId) => ipcRenderer.invoke('costs:project', projectId) }, // v72c
  tools: { viralSearch: (input) => ipcRenderer.invoke('tools:viral-search', input), viralStory: (input) => ipcRenderer.invoke('tools:viral-story', input), publishText: (projectId, texto, original) => ipcRenderer.invoke('tools:publish-text', projectId, texto, original), viralSaved: () => ipcRenderer.invoke('tools:viral-saved'), viralSave: (input) => ipcRenderer.invoke('tools:viral-save', input), viralUnsave: (id) => ipcRenderer.invoke('tools:viral-unsave', id) },
  publish: { status: () => ipcRenderer.invoke('publish:status'), saveConfig: (input) => ipcRenderer.invoke('publish:config-save', input), videos: () => ipcRenderer.invoke('publish:videos'), pickVideo: () => ipcRenderer.invoke('publish:pick-video'), texts: (input) => ipcRenderer.invoke('publish:texts', input), saveWebhook: (url) => ipcRenderer.invoke('publish:webhook-save', url), removeWebhook: () => ipcRenderer.invoke('publish:webhook-remove'), revealWebhook: () => ipcRenderer.invoke('publish:webhook-reveal'), test: () => ipcRenderer.invoke('publish:test'), send: (input) => ipcRenderer.invoke('publish:send', input), history: () => ipcRenderer.invoke('publish:history'), kwai: (input) => ipcRenderer.invoke('publish:kwai', input), frames: (input) => ipcRenderer.invoke('publish:frames', input), saveCover: (input) => ipcRenderer.invoke('publish:save-cover', input) },
  voices: { list: () => ipcRenderer.invoke('voices:list'), saveRecording: (input) => ipcRenderer.invoke('voices:save-recording', input), saveFile: (input) => ipcRenderer.invoke('voices:save-file', input), audio: (voz) => ipcRenderer.invoke('voices:audio', voz), remove: (voz) => ipcRenderer.invoke('voices:delete', voz), test: (voz, texto) => ipcRenderer.invoke('voices:test', voz, texto), convert: (input) => ipcRenderer.invoke('voices:convert', input), speak: (input) => ipcRenderer.invoke('voices:speak', input), show: (file) => ipcRenderer.invoke('voices:show', file), onConvertProgress: (cb) => { const h = (_e, p) => cb(p); ipcRenderer.on('voices:convert-progress', h); return () => ipcRenderer.removeListener('voices:convert-progress', h) } },
  platform: process.platform,
  media: { url: (projectId, relativePath) => `arise-media://project/${encodeURIComponent(String(projectId || ''))}/${String(relativePath || '').split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/')}` },
  attachments: { pick: (projectId) => ipcRenderer.invoke('attachments:pick', projectId), list: (projectId) => ipcRenderer.invoke('attachments:list', projectId), importDropped: (projectId, files) => ipcRenderer.invoke('attachments:import-paths', projectId, (files || []).map(file => webUtils.getPathForFile(file))) },
  core: { modules: () => ipcRenderer.invoke('core:modules') },
  engines: { list: () => ipcRenderer.invoke('engines:list'), inspect: (engineId) => ipcRenderer.invoke('engines:inspect', engineId) },
  givemotion: { status: () => ipcRenderer.invoke('givemotion:status'), install: () => ipcRenderer.invoke('givemotion:install') },
  stickmanVideo: { status: () => ipcRenderer.invoke('stickman-video:status'), install: () => ipcRenderer.invoke('stickman-video:install'), demo: (projectId) => ipcRenderer.invoke('stickman-video:demo', projectId) },
  series: { get: (projectId) => ipcRenderer.invoke('series:get', projectId), organize: (projectId, operations) => ipcRenderer.invoke('series:organize', projectId, operations), approve: (projectId, name, approved, notes) => ipcRenderer.invoke('series:approve', projectId, name, approved, notes), presets: () => ipcRenderer.invoke('series:presets'), addPreset: (projectId, preset, opts) => ipcRenderer.invoke('series:add-preset', projectId, preset, opts) },
  video: { inspect: (projectId, engineId) => ipcRenderer.invoke('video:inspect', projectId, engineId), prepare: (projectId, engineId) => ipcRenderer.invoke('video:prepare', projectId, engineId), createEpisode: (projectId, engineId, episode) => ipcRenderer.invoke('video:create-episode', projectId, engineId, episode), setup: (projectId, engineId) => ipcRenderer.invoke('video:setup', projectId, engineId), importVoice: (projectId, engineId, episode) => ipcRenderer.invoke('video:import-voice', projectId, engineId, episode), alignVoice: (projectId, engineId, episode) => ipcRenderer.invoke('video:align-voice', projectId, engineId, episode), generateVoice: (projectId, engineId, episode, voice, speed) => ipcRenderer.invoke('video:generate-voice', projectId, engineId, episode, voice, speed), generateSound: (projectId, engineId, episode) => ipcRenderer.invoke('video:generate-sound', projectId, engineId, episode), generateStills: (projectId, engineId, episode, frame, shotId) => ipcRenderer.invoke('video:generate-stills', projectId, engineId, episode, frame, shotId), listStills: (projectId, engineId, episode) => ipcRenderer.invoke('video:list-stills', projectId, engineId, episode), approveStills: (projectId, engineId, episode, approved, issues) => ipcRenderer.invoke('video:approve-stills', projectId, engineId, episode, approved, issues), pipelineStatus: (projectId, engineId, episode) => ipcRenderer.invoke('video:pipeline-status', projectId, engineId, episode), overallProgress: (projectId) => ipcRenderer.invoke('video:overall-progress', projectId), advancePipeline: (projectId, engineId, episode, composition) => ipcRenderer.invoke('video:pipeline-advance', projectId, engineId, episode, composition), render: (projectId, engineId, options) => ipcRenderer.invoke('video:render', projectId, engineId, options), status: (jobId) => ipcRenderer.invoke('video:status', jobId), listJobs: (projectId) => ipcRenderer.invoke('video:list-jobs', projectId), listInterruptedJobs: (projectId) => ipcRenderer.invoke('video:list-interrupted-jobs', projectId), cancel: (jobId) => ipcRenderer.invoke('video:cancel', jobId), open: (projectId, jobId) => ipcRenderer.invoke('video:open', projectId, jobId) },
  skills: { list: () => ipcRenderer.invoke('skills:list'), diagnose: () => ipcRenderer.invoke('skills:diagnose'), get: (skillId) => ipcRenderer.invoke('skills:get', skillId), resources: (skillId) => ipcRenderer.invoke('skills:resources', skillId), readResource: (skillId, resourcePath) => ipcRenderer.invoke('skills:read-resource', { skillId, path: resourcePath }), manageList: () => ipcRenderer.invoke('skills:manage-list'), create: (input) => ipcRenderer.invoke('skills:create', input), install: (input) => ipcRenderer.invoke('skills:install', input), update: (input) => ipcRenderer.invoke('skills:update', input), setEnabled: (input) => ipcRenderer.invoke('skills:set-enabled', input), remove: (skillId) => ipcRenderer.invoke('skills:delete', skillId) },
  memory: {
    status: () => ipcRenderer.invoke('memory:status'),
    overview: (projectId) => ipcRenderer.invoke('memory:overview', projectId),
    list: (filters) => ipcRenderer.invoke('memory:list', filters),
    search: (filters) => ipcRenderer.invoke('memory:search', filters),
    create: (record) => ipcRenderer.invoke('memory:create', record),
    updateStatus: (input) => ipcRenderer.invoke('memory:update-status', input),
    delete: (input) => ipcRenderer.invoke('memory:delete', input),
    getProfile: (projectId) => ipcRenderer.invoke('memory:profile:get', projectId),
    saveProfile: (input) => ipcRenderer.invoke('memory:profile:save', input),
    saveBible: (input) => ipcRenderer.invoke('memory:bible:save', input),
    applyBibleProposal: (input) => ipcRenderer.invoke('memory:bible:apply-proposal', input)
  },
  tasks: { list: (projectId) => ipcRenderer.invoke('tasks:list', projectId), create: (task) => ipcRenderer.invoke('tasks:create', task), createBatch: (tasks) => ipcRenderer.invoke('tasks:create-batch', tasks), update: (id, patch) => ipcRenderer.invoke('tasks:update', id, patch), delete: (id, projectId) => ipcRenderer.invoke('tasks:delete', id, projectId) },
  workflows: { create: (input) => ipcRenderer.invoke('workflows:create', input), list: (projectId) => ipcRenderer.invoke('workflows:list', projectId), learnings: (projectId) => ipcRenderer.invoke('workflows:learnings', projectId), experiences: (projectId) => ipcRenderer.invoke('workflows:experiences', projectId), get: (id, projectId) => ipcRenderer.invoke('workflows:get', id, projectId), claimNextTask: (id, projectId) => ipcRenderer.invoke('workflows:claim-next-task', id, projectId), start: (id, projectId) => ipcRenderer.invoke('workflows:start', id, projectId), pause: (id, projectId, reason) => ipcRenderer.invoke('workflows:pause', id, projectId, reason), prepareResume: (id, projectId, reason) => ipcRenderer.invoke('workflows:prepare-resume', id, projectId, reason), resolveOperationalBlock: (id, projectId, taskId, confirmed) => ipcRenderer.invoke('workflows:resolve-operational-block', id, projectId, taskId, confirmed) },
  library: { list: (folder) => ipcRenderer.invoke('library:list', folder), createFolder: (folder, name) => ipcRenderer.invoke('library:create-folder', folder, name), createNote: (folder, name, content) => ipcRenderer.invoke('library:create-note', folder, name, content), importFiles: (folder) => ipcRenderer.invoke('library:import', folder), createVideoProject: (name) => ipcRenderer.invoke('library:video-project-create', name), importVideos: (projectPath) => ipcRenderer.invoke('library:video-import', projectPath), favorite: (filePath) => ipcRenderer.invoke('library:favorite', filePath), trash: (filePath) => ipcRenderer.invoke('library:trash', filePath), trashList: () => ipcRenderer.invoke('library:trash-list'), restore: (id) => ipcRenderer.invoke('library:restore', id), deleteForever: (id) => ipcRenderer.invoke('library:delete-forever', id), storage: () => ipcRenderer.invoke('library:storage'), open: (filePath) => ipcRenderer.invoke('library:open', filePath) },
  appName: 'ARISE CODE',
  version: '0.9.55',
  workspaces: {
    list: () => ipcRenderer.invoke('workspaces:list'),
    register: () => ipcRenderer.invoke('workspaces:register'),
    unregister: (id) => ipcRenderer.invoke('workspaces:unregister', id),
    setAccess: (input) => ipcRenderer.invoke('workspaces:set-access', input),
    listFiles: (input) => ipcRenderer.invoke('workspaces:files:list', input),
    readFile: (input) => ipcRenderer.invoke('workspaces:files:read', input),
    writeFile: (input) => ipcRenderer.invoke('workspaces:files:write', input)
  },
  projects: {
    load: (legacyProjects) => ipcRenderer.invoke('projects:load', legacyProjects),
    create: (project) => ipcRenderer.invoke('projects:create', project),
    update: (project) => ipcRenderer.invoke('projects:update', project),
    delete: (id) => ipcRenderer.invoke('projects:delete', id)
  },
  exportTXT: (input) => ipcRenderer.invoke('conversation:export-txt', input),
  exportPDF: (input) => ipcRenderer.invoke('conversation:export-pdf', input),
  sessions: {
    list: (projectId) => ipcRenderer.invoke('sessions:list', projectId),
    create: (projectId) => ipcRenderer.invoke('sessions:create', projectId),
    save: (projectId, session) => ipcRenderer.invoke('sessions:save', projectId, session),
    delete: (projectId, sessionId) => ipcRenderer.invoke('sessions:delete', projectId, sessionId)
  },
  agent: { applyProposal: (projectId, proposal) => ipcRenderer.invoke('agent:apply-proposal', projectId, proposal), runApprovedCommand: (projectId, request) => ipcRenderer.invoke('agent:run-approved-command', projectId, request) },
  processes: { scripts: (projectId) => ipcRenderer.invoke('processes:scripts', projectId), start: (input) => ipcRenderer.invoke('processes:start', input), get: (jobId) => ipcRenderer.invoke('processes:get', jobId), list: (projectId) => ipcRenderer.invoke('processes:list', projectId), cancel: (jobId) => ipcRenderer.invoke('processes:cancel', jobId) },
  ai: {
    settingsGet: () => ipcRenderer.invoke('ai:settings:get'),
    settingsSave: (settings) => ipcRenderer.invoke('ai:settings:save', settings),
    status: () => ipcRenderer.invoke('ai:status'),
    importEnv: () => ipcRenderer.invoke('ai:import-env'),
    drive: { status: () => ipcRenderer.invoke('drive:status'), sync: () => ipcRenderer.invoke('drive:sync'), open: () => ipcRenderer.invoke('drive:open') },
    keys: { status: () => ipcRenderer.invoke('keys:status'), save: (name, value) => ipcRenderer.invoke('keys:save', name, value), test: (name) => ipcRenderer.invoke('keys:test', name), remove: (name) => ipcRenderer.invoke('keys:remove', name), reveal: (name) => ipcRenderer.invoke('keys:reveal', name) },
    chat: (payload) => ipcRenderer.invoke('ai:chat', payload), onActivity: (callback) => { const listener = (_event, activity) => callback(activity); ipcRenderer.on('ai:activity', listener); return () => ipcRenderer.removeListener('ai:activity', listener) }, plan: (payload) => ipcRenderer.invoke('ai:plan', payload)
  },
  files: {
    list: (projectId, relativePath) => ipcRenderer.invoke('files:list', projectId, relativePath),
    read: (projectId, relativePath) => ipcRenderer.invoke('files:read', projectId, relativePath),
    write: (projectId, relativePath, content) => ipcRenderer.invoke('files:write', projectId, relativePath, content),
    createFolder: (projectId, parentPath, name) => ipcRenderer.invoke('files:create-folder', projectId, parentPath, name),
    createFile: (projectId, parentPath, name) => ipcRenderer.invoke('files:create-file', projectId, parentPath, name),
    delete: (projectId, relativePath) => ipcRenderer.invoke('files:delete', projectId, relativePath)
  }
})
