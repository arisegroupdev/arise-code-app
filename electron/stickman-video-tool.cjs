"use strict"

const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const path = require('node:path')
const https = require('node:https')
const { spawnSync } = require('node:child_process')

const REPOSITORY = 'https://github.com/sg9215/stickman-video-skill/archive/refs/heads/main.zip'
const REPOSITORY_NAME = 'sg9215/stickman-video-skill'
const MAX_ARCHIVE_BYTES = 80 * 1024 * 1024

function psQuote(value) { return `'${String(value).replace(/'/g, "''")}'` }
function normalizedRelative(value) { return String(value || '').replace(/\\/g, '/').replace(/^\.\//, '') }

function downloadFile(url, destination, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error('O download do repositório excedeu o limite de redirecionamentos.'))
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { 'User-Agent': 'ARISE-CODE-Stickman-Video-Installer' } }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume()
        const next = new URL(response.headers.location, url).toString()
        resolve(downloadFile(next, destination, redirects + 1))
        return
      }
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error(`GitHub respondeu HTTP ${response.statusCode || 'desconhecido'} ao baixar o motor.`))
        return
      }
      const length = Number(response.headers['content-length'] || 0)
      if (length > MAX_ARCHIVE_BYTES) {
        response.destroy()
        reject(new Error('O arquivo do repositório excede o limite de segurança de 80 MB.'))
        return
      }
      let received = 0
      const file = fsSync.createWriteStream(destination)
      response.on('data', chunk => {
        received += chunk.length
        if (received > MAX_ARCHIVE_BYTES) {
          response.destroy(new Error('O arquivo do repositório excedeu o limite de segurança de 80 MB.'))
          file.destroy()
        }
      })
      response.pipe(file)
      file.on('finish', () => file.close(error => error ? reject(error) : resolve({ bytes: received })))
      file.on('error', reject)
      response.on('error', reject)
    })
    request.setTimeout(60000, () => request.destroy(new Error('Tempo limite ao baixar o repositório do GitHub.')))
    request.on('error', reject)
  })
}

class StickmanVideoTool {
  constructor({ toolsRoot, projectRoot, runProcess }) {
    this.toolsRoot = path.resolve(toolsRoot)
    this.projectRoot = projectRoot
    this.runProcess = runProcess
  }

  get installRoot() { return path.join(this.toolsRoot, 'stickman-video-director') }
  get engineRoot() { return path.join(this.installRoot, 'engine') }
  get venvRoot() { return path.join(this.installRoot, 'venv') }
  get pythonPath() { return process.platform === 'win32' ? path.join(this.venvRoot, 'Scripts', 'python.exe') : path.join(this.venvRoot, 'bin', 'python') }
  get cliPath() { return path.join(this.engineRoot, 'scripts', 'stickman_video.py') }

  async fileExists(file) { try { await fs.access(file); return true } catch { return false } }

  async checkFfmpeg() {
    const executable = process.platform === 'win32' ? 'where.exe' : 'which'
    const result = spawnSync(executable, ['ffmpeg'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
    return { available: result.status === 0, path: String(result.stdout || '').trim().split(/\r?\n/)[0] || null }
  }

  async status() {
    const repoReady = await this.fileExists(this.cliPath)
    const pythonReady = await this.fileExists(this.pythonPath)
    const ffmpeg = await this.checkFfmpeg()
    return {
      id: 'stickman-video-director',
      name: 'Stickman Video Director',
      repository: REPOSITORY_NAME,
      installed: repoReady && pythonReady,
      repositoryReady: repoReady,
      pythonReady,
      ffmpegAvailable: ffmpeg.available,
      ffmpegPath: ffmpeg.path,
      installRoot: this.installRoot,
      license: 'MIT',
      note: repoReady && pythonReady ? (ffmpeg.available ? 'Motor instalado e pronto para a demonstração.' : 'Motor instalado; FFmpeg não foi encontrado no PATH.') : 'Motor ainda não preparado. A instalação baixa o código e cria um ambiente Python isolado.'
    }
  }

  async findPython() {
    const candidates = process.platform === 'win32'
      ? [{ executable: 'py.exe', prefix: ['-3.10'] }, { executable: 'py.exe', prefix: ['-3.11'] }, { executable: 'py.exe', prefix: ['-3.12'] }, { executable: 'py.exe', prefix: ['-3.13'] }, { executable: 'py.exe', prefix: ['-3'] }, { executable: 'python.exe', prefix: [] }, { executable: 'python', prefix: [] }]
      : [{ executable: 'python3', prefix: [] }, { executable: 'python', prefix: [] }]
    for (const candidate of candidates) {
      const result = await this.runProcess({ executable: candidate.executable, args: [...candidate.prefix, '-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], cwd: this.installRoot, timeoutMs: 15000, maxOutput: 2000, env: process.env }).catch(() => null)
      if (!result?.success) continue
      const match = String(result.stdout || '').match(/(\d+)\.(\d+)/)
      if (match && (Number(match[1]) > 3 || (Number(match[1]) === 3 && Number(match[2]) >= 10))) return { ...candidate, version: `${match[1]}.${match[2]}` }
    }
    throw new Error('Python 3.10 ou superior não foi encontrado. Instale Python 3.10+ e marque “Add Python to PATH”, depois tente novamente.')
  }

  async ensureRepository() {
    if (await this.fileExists(this.cliPath)) return { downloaded: false }
    await fs.mkdir(this.installRoot, { recursive: true })
    const archive = path.join(this.installRoot, 'source.zip')
    const download = await downloadFile(REPOSITORY, archive)
    const powershell = process.platform === 'win32' ? 'powershell.exe' : 'pwsh'
    const command = `Expand-Archive -LiteralPath ${psQuote(archive)} -DestinationPath ${psQuote(this.installRoot)} -Force`
    const extracted = await this.runProcess({ executable: powershell, args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], cwd: this.installRoot, timeoutMs: 120000, maxOutput: 10000, env: process.env })
    if (!extracted.success) throw new Error(`Não consegui extrair o repositório. ${String(extracted.stderr || extracted.stdout || '').slice(-2000)}`)
    const entries = await fs.readdir(this.installRoot, { withFileTypes: true })
    const source = entries.find(entry => entry.isDirectory() && /^stickman-video-skill-main$/i.test(entry.name))
    if (!source) throw new Error('O ZIP do GitHub foi extraído, mas a pasta do motor não foi encontrada.')
    const sourcePath = path.join(this.installRoot, source.name)
    await fs.rm(this.engineRoot, { recursive: true, force: true })
    await fs.rename(sourcePath, this.engineRoot)
    await fs.rm(archive, { force: true })
    if (!(await this.fileExists(this.cliPath))) throw new Error('O CLI scripts/stickman_video.py não está no repositório baixado.')
    return { downloaded: true, bytes: download.bytes }
  }

  async install() {
    await fs.mkdir(this.installRoot, { recursive: true })
    const python = await this.findPython()
    const repository = await this.ensureRepository()
    if (!(await this.fileExists(this.pythonPath))) {
      const created = await this.runProcess({ executable: python.executable, args: [...python.prefix, '-m', 'venv', this.venvRoot], cwd: this.installRoot, timeoutMs: 120000, maxOutput: 12000, env: process.env })
      if (!created.success) throw new Error(`Não consegui criar o ambiente Python isolado. ${String(created.stderr || created.stdout || '').slice(-2500)}`)
    }
    const dependencies = await this.runProcess({ executable: this.pythonPath, args: ['-m', 'pip', 'install', '--disable-pip-version-check', 'Pillow', 'numpy'], cwd: this.engineRoot, timeoutMs: 300000, maxOutput: 30000, env: process.env })
    if (!dependencies.success) throw new Error(`Instalação das bibliotecas Python falhou. ${String(dependencies.stderr || dependencies.stdout || '').slice(-3000)}`)
    const status = await this.status()
    if (!status.installed) throw new Error('A instalação terminou, mas o CLI do Stickman Video Director não foi validado.')
    return { installed: true, pythonVersion: python.version, repositoryDownloaded: repository.downloaded, installRoot: this.installRoot, ffmpegAvailable: status.ffmpegAvailable, note: status.ffmpegAvailable ? 'Motor instalado. Pronto para gerar a demonstração.' : 'Motor instalado; instale FFmpeg e reabra o ARISE CODE para renderizar.' }
  }

  async findMp4(folder, depth = 0) {
    if (depth > 4) return null
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const target = path.join(folder, entry.name)
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.mp4')) return target
      if (entry.isDirectory()) {
        const found = await this.findMp4(target, depth + 1)
        if (found) return found
      }
    }
    return null
  }

  async demo({ projectId }) {
    if (!projectId) throw new Error('Selecione um projeto no ARISE CODE antes de gerar o vídeo.')
    const status = await this.status()
    if (!status.installed) throw new Error('Instale e prepare o Stickman Video Director antes de gerar a demonstração.')
    if (!status.ffmpegAvailable) throw new Error('FFmpeg não foi encontrado no PATH. Instale FFmpeg e reinicie o ARISE CODE.')
    const root = path.resolve(await this.projectRoot(String(projectId)))
    const outputDir = path.join(root, 'video-production', 'stickman-video-director', 'demo')
    await fs.mkdir(outputDir, { recursive: true })
    const result = await this.runProcess({ executable: this.pythonPath, args: [this.cliPath, 'demo', '--out', outputDir], cwd: this.engineRoot, timeoutMs: 600000, maxOutput: 80000, env: process.env })
    if (!result.success) throw new Error(`A demonstração falhou (exit ${result.exitCode ?? 'timeout'}). ${String(result.stderr || result.stdout || '').slice(-5000)}`)
    const video = await this.findMp4(outputDir)
    if (!video) throw new Error(`O comando terminou, mas nenhum MP4 foi encontrado em ${path.relative(root, outputDir)}. Saída: ${String(result.stdout || '').slice(-2500)}`)
    return { success: true, output: normalizedRelative(path.relative(root, video)), outputDirectory: normalizedRelative(path.relative(root, outputDir)), stdout: String(result.stdout || '').slice(-12000), stderr: String(result.stderr || '').slice(-6000) }
  }
}

module.exports = { StickmanVideoTool, REPOSITORY, REPOSITORY_NAME }
