'use strict'

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/
const SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const ALLOWED_PERMISSIONS = new Set([
  'project.read',
  'project.write',
  'scripts.execute',
  'media.analyze',
  'network.access'
])

function isSafeRelativePath(value) {
  if (typeof value !== 'string' || !value.trim()) return false
  const normalized = value.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false
  if (normalized.split('/').some(part => !part || part === '.' || part === '..')) return false
  return true
}

function validateSkillManifest(input) {
  const errors = []
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['O manifesto precisa ser um objeto JSON.'] }
  }

  if (input.contractVersion !== 1) errors.push('contractVersion deve ser o número 1.')
  if (typeof input.id !== 'string' || !ID_PATTERN.test(input.id)) errors.push('id deve conter letras minúsculas, números e hífens, começando por letra ou número (máximo 80 caracteres).')
  if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 100) errors.push('name deve ter entre 2 e 100 caracteres.')
  if (typeof input.version !== 'string' || !SEMVER_PATTERN.test(input.version)) errors.push('version deve seguir SemVer (ex.: 1.0.0).')
  if (typeof input.description !== 'string' || input.description.trim().length < 10 || input.description.trim().length > 500) errors.push('description deve ter entre 10 e 500 caracteres.')

  const entrypoint = input.entrypoint
  if (!isSafeRelativePath(entrypoint)) errors.push('entrypoint deve ser um caminho relativo seguro, sem traversal ou caminho absoluto.')
  else if (!/\.md$/i.test(entrypoint)) errors.push('entrypoint deve apontar para um arquivo Markdown (.md).')

  if (!Array.isArray(input.capabilities)) errors.push('capabilities deve ser uma lista.')
  else {
    const seen = new Set()
    input.capabilities.forEach((item, index) => {
      if (typeof item !== 'string' || !SLUG_PATTERN.test(item)) errors.push(`capabilities[${index}] possui um identificador inválido.`)
      else if (seen.has(item)) errors.push(`capabilities contém valor duplicado: ${item}.`)
      else seen.add(item)
    })
  }

  if (!Array.isArray(input.permissions)) errors.push('permissions deve ser uma lista explícita; use [] quando não precisar de permissões.')
  else {
    const seen = new Set()
    input.permissions.forEach((permission, index) => {
      if (typeof permission !== 'string' || !ALLOWED_PERMISSIONS.has(permission)) errors.push(`permissions[${index}] não é uma permissão reconhecida.`)
      else if (seen.has(permission)) errors.push(`permissions contém valor duplicado: ${permission}.`)
      else seen.add(permission)
    })
  }

  if (input.compatibility !== undefined) {
    if (!input.compatibility || typeof input.compatibility !== 'object' || Array.isArray(input.compatibility)) errors.push('compatibility deve ser um objeto.')
    else if (input.compatibility.minAppVersion !== undefined && (typeof input.compatibility.minAppVersion !== 'string' || !SEMVER_PATTERN.test(input.compatibility.minAppVersion))) errors.push('compatibility.minAppVersion deve seguir SemVer.')
  }

  if (input.metadata !== undefined && (!input.metadata || typeof input.metadata !== 'object' || Array.isArray(input.metadata))) errors.push('metadata, quando informado, deve ser um objeto.')

  return { valid: errors.length === 0, errors }
}

module.exports = { validateSkillManifest, ALLOWED_PERMISSIONS: [...ALLOWED_PERMISSIONS] }
