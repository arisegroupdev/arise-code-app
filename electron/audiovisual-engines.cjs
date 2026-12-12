'use strict'

const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { npmCliInvocation } = require('./hidden-process.cjs')

const COMMANDS = {
  node: { candidates: ['node.exe', 'node'], args: ['--version'] },
  npm: { candidates: process.platform === 'win32' ? ['npm.cmd', 'npm.exe', 'npm'] : ['npm'], args: ['--version'], shellScript: process.platform === 'win32' },
  python: { candidates: process.platform === 'win32' ? ['python.exe', 'python3.exe', 'py.exe', 'python', 'py'] : ['python3', 'python'], args: ['--version'] },
  ffmpeg: { candidates: process.platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg'], args: ['-version'] },
  ffprobe: { candidates: process.platform === 'win32' ? ['ffprobe.exe', 'ffprobe'] : ['ffprobe'], args: ['-version'] }
}

function findOnPath(names) {
  const entries = String(process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)
  const extensions = process.platform === 'win32'
    ? [...new Set(String(process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').map(item => item.toLowerCase()))]
    : ['']
  for (const entryRaw of entries) {
    const entry = entryRaw.replace(/^"|"$/g, '')
    for (const name of names) {
      const candidates = path.extname(name) ? [name] : extensions.map(ext => `${name}${ext}`)
      for (const candidateName of candidates) {
        const candidate = path.resolve(entry, candidateName)
        try { if (fsSync.statSync(candidate).isFile()) return candidate } catch {}
      }
    }
  }
  return null
}

function runVersionCommand(id, spec) {
  let command = id === 'node' ? process.execPath : findOnPath(spec.candidates)
  let args = [...spec.args]
  if (!command && id === 'python' && process.platform === 'win32') {
    command = findOnPath(['py.exe', 'py'])
    if (command) args = ['-3', '--version']
  }
  if (!command) return { id, available: false, required: false, reason: `Não encontrado no PATH: ${spec.candidates.join(' / ')}` }
  const isCmd = process.platform === 'win32' && /\.cmd$/i.test(command)
  const invocation = isCmd ? npmCliInvocation(args) : { command, args }
  const result = spawnSync(invocation.command, invocation.args, { encoding: 'utf8', windowsHide: true, timeout: 10000, shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
  if (result.error || result.status !== 0) return { id, available: false, path: command, reason: String(result.error?.message || result.stderr || `exit ${result.status}`).slice(0, 240) }
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim().split(/\r?\n/)[0]
  return { id, available: true, path: command, version: output.slice(0, 160) }
}

function commandVersion(id) {
  const spec = COMMANDS[id]
  if (!spec) return { id, available: false, reason: 'Comando não reconhecido.' }
  return runVersionCommand(id, spec)
}

async function packageInstalled(root, name) {
  if (!root) return { installed: false, version: null, path: null }
  const packageJson = path.join(root, 'node_modules', ...name.split('/'), 'package.json')
  try {
    const raw = await fs.readFile(packageJson, 'utf8')
    const parsed = JSON.parse(raw)
    return { installed: true, version: parsed.version || null, path: packageJson }
  } catch { return { installed: false, version: null, path: packageJson } }
}

class AudiovisualEngineRegistry {
  constructor({ skillsDirectory, projectRoot = null }) {
    this.skillsDirectory = path.resolve(skillsDirectory)
    this.projectRoot = typeof projectRoot === 'function' ? projectRoot : null
  }
  async readManifest() {
    const file = path.join(this.skillsDirectory, 'video-engines.json')
    const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.engines)) throw new Error('Manifesto de motores audiovisuais inválido.')
    return parsed
  }
  async list() {
    const manifest = await this.readManifest()
    return manifest.engines.map(({ id, skillId, name, status, aspectRatios, nativeOutput, notes }) => ({ id, skillId, name, status, aspectRatios, nativeOutput, notes }))
  }
  async inspect(engineId, projectId = null) {
    const manifest = await this.readManifest()
    const engine = manifest.engines.find(item => item.id === engineId)
    if (!engine) throw new Error('Motor audiovisual não encontrado.')
    const skillRoot = path.join(this.skillsDirectory, engine.skillId)
    let projectEngineRoot = null
    let projectRootPath = null
    if (projectId && this.projectRoot) {
      projectRootPath = path.resolve(await this.projectRoot(String(projectId)))
      projectEngineRoot = path.resolve(projectRootPath, 'video-production', engineId)
      if (!projectEngineRoot.startsWith(projectRootPath + path.sep)) throw new Error('Caminho do motor fora do projeto bloqueado.')
      try { if (!(await fs.stat(projectEngineRoot)).isDirectory()) projectEngineRoot = null } catch { projectEngineRoot = null }
    }
    const paths = Object.entries(engine.entrypoints || {}).map(([key, value]) => typeof value === 'string' ? ({ key, path: value, composition: null }) : ({ key, path: value?.path, composition: value?.composition || null })).filter(item => typeof item.path === 'string' && item.path.length > 0)
    const files = []
    for (const item of paths) {
      const absolute = path.resolve(skillRoot, item.path)
      if (!absolute.startsWith(skillRoot + path.sep) && absolute !== skillRoot) throw new Error('Caminho de entrypoint fora da Skill bloqueado.')
      const stat = await fs.stat(absolute).catch(() => null)
      files.push({ ...item, exists: Boolean(stat?.isFile()), size: stat?.isFile() ? stat.size : null })
    }
    const runtimeIds = ['node', 'npm', 'python', 'ffmpeg', 'ffprobe']
    const runtimes = runtimeIds.map(commandVersion)
    const packagePath = path.join(skillRoot, 'kit', 'package.json')
    const packageJson = await fs.readFile(packagePath, 'utf8').then(JSON.parse).catch(() => null)
    const enginePackages = []
    for (const name of engine.runtime.packages || []) {
      if (name.startsWith('three@')) {
        const skillVendorPath = path.join(skillRoot, 'kit', 'vendor', 'three.module.js')
        const projectVendorPath = projectEngineRoot ? path.join(projectEngineRoot, 'kit', 'vendor', 'three.module.js') : null
        const skillVendorExists = await fs.access(skillVendorPath).then(() => true).catch(() => false)
        const projectVendorExists = projectVendorPath ? await fs.access(projectVendorPath).then(() => true).catch(() => false) : null
        enginePackages.push({
          name, ecosystem: 'node', declaredInPackage: true,
          installedInSkill: skillVendorExists, installedInProject: projectVendorExists,
          version: null,
          resolvedPath: projectVendorExists ? projectVendorPath : skillVendorExists ? skillVendorPath : null,
          status: projectVendorExists ? 'present_in_project_vendor' : skillVendorExists ? 'present_in_skill_vendor_only' : 'missing_vendor_file'
        })
        continue
      }
      const declared = Boolean(packageJson && ({ ...(packageJson.dependencies || {}), ...(packageJson.devDependencies || {}) })[name])
      const projectResult = await packageInstalled(projectEngineRoot, name)
      const skillResult = await packageInstalled(path.join(skillRoot, 'kit'), name)
      const installed = projectResult.installed || skillResult.installed
      const chosen = projectResult.installed ? projectResult : skillResult
      enginePackages.push({
        name, ecosystem: 'node', declaredInPackage: declared,
        installedInSkill: skillResult.installed, installedInProject: projectResult.installed,
        version: chosen.version, resolvedPath: chosen.path,
        status: projectResult.installed ? 'present_in_project_node_modules' : skillResult.installed ? 'present_in_skill_node_modules' : 'missing_from_skill_and_project'
      })
    }
    const requiredRuntime = Object.entries(engine.runtime).filter(([key, value]) => ['node', 'python', 'ffmpeg'].includes(key) && value).map(([key]) => key)
    const missingRuntime = requiredRuntime.filter(id => !runtimes.find(item => item.id === id)?.available)
    const missingPackages = enginePackages.filter(item => item.installedInSkill === false && item.installedInProject === false).map(item => item.name)
    // Rendering runs from the active project's engine copy. A package found only
    // inside the Skill template is useful for setup/reference, but is not proof
    // that the active project can execute its local scripts.
    const missingProjectPackages = projectEngineRoot
      ? enginePackages.filter(item => item.installedInProject !== true).map(item => item.name)
      : enginePackages.map(item => item.name)
    const projectMarker = projectEngineRoot ? await fs.readFile(path.join(projectEngineRoot, '.arise-video-project.json'), 'utf8').then(JSON.parse).catch(() => null) : null
    const projectConsistent = Boolean(projectEngineRoot && projectMarker?.projectId === String(projectId) && projectMarker?.engineId === engineId)
    const packageLocation = projectEngineRoot ? 'project' : 'skill_template'
    return {
      engine: { id: engine.id, name: engine.name, aspectRatios: engine.aspectRatios, nativeOutput: engine.nativeOutput },
      project: projectId ? { id: String(projectId), root: projectRootPath, engineRoot: projectEngineRoot, markerValid: projectConsistent, packageLocation } : null,
      files, runtimes, packages: enginePackages, missingRuntime, missingPackages, missingProjectPackages,
      readyToRender: engine.id === 'animated-shorts' && Boolean(projectEngineRoot) && projectConsistent && missingRuntime.length === 0 && missingProjectPackages.length === 0 && files.every(item => item.exists),
      execution: engine.id === 'animated-shorts' ? 'integrated' : 'diagnostic_only',
      note: projectEngineRoot
        ? (missingProjectPackages.length > 0
          ? 'A cópia do projeto foi encontrada, mas não está pronta para renderizar: há dependências presentes somente no template da Skill ou ausentes no projeto. readyToRender permanece false até que todas as dependências exigidas estejam na cópia ativa.'
          : 'Diagnóstico vinculado à cópia do motor no projeto ativo. Prontidão considera somente dependências e arquivos utilizáveis dentro dessa cópia, além dos runtimes e do marcador do projeto.')
        : 'Nenhuma cópia de produção foi encontrada no projeto informado. O template da Skill é apenas referência/setup e não confirma prontidão de renderização do projeto ativo.'
    }
  }
}

module.exports = { AudiovisualEngineRegistry, commandVersion, findOnPath }
