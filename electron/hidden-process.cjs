'use strict'

const fs = require('node:fs')
const path = require('node:path')

function existingFile(value) {
  if (!value || typeof value !== 'string') return null
  try { return fs.statSync(value).isFile() ? path.resolve(value) : null } catch { return null }
}

function pathEntries(env = process.env) {
  return String(env.PATH || env.Path || '').split(path.delimiter).filter(Boolean).map(item => item.replace(/^"|"$/g, ''))
}

function resolveNodeExecutable(env = process.env) {
  const candidates = [env.npm_node_execpath, env.NODE, ...pathEntries(env).flatMap(entry => [path.join(entry, process.platform === 'win32' ? 'node.exe' : 'node'), path.join(entry, 'node')])]
  for (const candidate of candidates) {
    const resolved = existingFile(candidate)
    if (resolved && /(^|[\\/])node(?:\.exe)?$/i.test(resolved)) return resolved
  }
  // In ordinary Node.js/test contexts execPath is node; never treat Electron.exe as Node.
  const execPath = existingFile(process.execPath)
  if (execPath && /(^|[\\/])node(?:\.exe)?$/i.test(execPath)) return execPath
  throw new Error('Node.js não foi localizado. Instale Node.js ou disponibilize node.exe no PATH para executar tarefas audiovisuais em segundo plano.')
}

function resolveNpmCli(env = process.env) {
  const direct = existingFile(env.npm_execpath)
  if (direct && /npm-cli\.js$/i.test(direct)) return direct
  for (const entry of pathEntries(env)) {
    const cmd = existingFile(path.join(entry, 'npm.cmd'))
    if (cmd) {
      const candidate = existingFile(path.join(path.dirname(cmd), 'node_modules', 'npm', 'bin', 'npm-cli.js'))
      if (candidate) return candidate
    }
    const candidate = existingFile(path.join(entry, 'node_modules', 'npm', 'bin', 'npm-cli.js'))
    if (candidate) return candidate
  }
  throw new Error('npm-cli.js não foi localizado. A instalação do npm precisa estar disponível no PATH ou em npm_execpath; nenhum CMD foi aberto.')
}

function npmCliInvocation(args, env = process.env) {
  return { command: resolveNodeExecutable(env), args: [resolveNpmCli(env), ...args.map(String)], env: { ...env } }
}

function hiddenSpawnOptions(options = {}) {
  return { ...options, windowsHide: true, shell: false, stdio: options.stdio || ['ignore', 'pipe', 'pipe'] }
}

module.exports = { resolveNodeExecutable, resolveNpmCli, npmCliInvocation, hiddenSpawnOptions }
