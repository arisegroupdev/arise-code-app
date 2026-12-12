'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')

async function backupAndWrite(file, content, root, label) {
  const current = await fs.readFile(file, 'utf8')
  if (current === content) return { file: path.relative(root, file), status: 'already_applied' }
  const backupDir = path.join(root, 'data', 'patch-backups')
  await fs.mkdir(backupDir, { recursive: true })
  const backupPath = path.join(backupDir, `${path.basename(file)}.${label}-${Date.now()}-${randomUUID()}.bak`)
  await fs.writeFile(backupPath, current, { flag: 'wx' })
  const temp = `${file}.${randomUUID()}.tmp`
  try { await fs.writeFile(temp, content, { flag: 'wx' }); await fs.rename(temp, file) }
  catch (error) { await fs.rm(temp, { force: true }).catch(() => {}); throw error }
  const readBack = await fs.readFile(file, 'utf8')
  if (readBack !== content) throw new Error(`Leitura de retorno falhou para ${path.relative(root, file)}.`)
  return { file: path.relative(root, file), status: 'updated', backup: path.relative(root, backupPath), sha256: createHash('sha256').update(readBack).digest('hex'), bytes: Buffer.byteLength(readBack) }
}

async function main() {
  const root = path.resolve(__dirname, '..')
  const mainFile = path.join(root, 'electron', 'main.cjs')
  const original = await fs.readFile(mainFile, 'utf8')
  let updated = original
  const replacements = [
    [
      "new AudiovisualEngineRegistry({ skillsDirectory: path.join(app.getAppPath(), 'skills') })",
      "new AudiovisualEngineRegistry({ skillsDirectory: path.join(app.getAppPath(), 'skills'), projectRoot })",
      'registry receives active-project resolver'
    ],
    [
      "audiovisualEngines.inspect(String(args.engineId || ''))",
      "audiovisualEngines.inspect(String(args.engineId || ''), projectId)",
      'runtime inspection receives active project ID'
    ],
    [
      "description: 'Cria ou atualiza somente arquivos de roteiro e cena dentro de um episódio Animated Shorts já criado. Faz leitura de retorno e SHA-256; não acessa configurações, dependências ou outros arquivos do projeto.'",
      "description: 'Cria ou atualiza arquivos de roteiro e cena em qualquer ramo isolado Animated Shorts já existente, inclusive ramos de reconstrução retomados em mensagens posteriores (ex.: ep4a). Atualizações preservam backup automático e verificam leitura de retorno/SHA-256; não acessa configurações, dependências ou outros arquivos do projeto.'",
      'write tool supports persisted isolated branches'
    ],
    [
      "description: 'Cria uma pasta de episódio independente a partir do kit de referência, preservando os episódios existentes. Use um identificador curto como ep2 ou ep3.'",
      "description: 'Cria uma pasta de episódio independente a partir do kit de referência, preservando os episódios existentes. Também pode criar ramos de reconstrução para um episódio existente (ex.: ep4a), sem editar o episódio canônico.'",
      'episode tool documents isolated reconstruction branches'
    ],
    ["const MAX_TOOL_ROUNDS = 10", "const MAX_TOOL_ROUNDS = 20", 'tool round budget raised'],
    ["const MAX_TOOL_CALLS = 30", "const MAX_TOOL_CALLS = 60", 'tool call budget raised'],
    ["const MAX_TURN_MS = 8 * 60 * 1000", "const MAX_TURN_MS = 12 * 60 * 1000", 'turn budget raised']
  ]
  const applied = []
  for (const [before, after, label] of replacements) {
    const count = updated.split(before).length - 1
    if (count === 0) {
      if (updated.includes(after)) { applied.push({ label, status: 'already_applied' }); continue }
      throw new Error(`Patch incompatível: não encontrei o trecho esperado para ${label}. Nenhuma alteração foi gravada.`)
    }
    if (count !== 1) throw new Error(`Patch ambíguo: ${count} ocorrências para ${label}. Nenhuma alteração foi gravada.`)
    updated = updated.replace(before, after)
    applied.push({ label, status: 'applied' })
  }
  const mainWrite = await backupAndWrite(mainFile, updated, root, 'before-ep4-runtime-recovery')
  const extras = []

  // Animated Shorts does not execute Python in its Remotion/stills pipeline.
  // Keep Python visible in diagnostics, but do not make its absence a blocker.
  const manifestFile = path.join(root, 'skills', 'video-engines.json')
  try {
    const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'))
    const animated = manifest.engines?.find(item => item.id === 'animated-shorts')
    if (animated?.runtime && animated.runtime.python !== false) {
      animated.runtime.python = false
      animated.notes = Array.isArray(animated.notes) ? animated.notes : []
      const note = 'Python não é requisito do pipeline Animated Shorts/Remotion; sua ausência não bloqueia stills nem renderização.'
      if (!animated.notes.includes(note)) animated.notes.push(note)
      extras.push(await backupAndWrite(manifestFile, JSON.stringify(manifest, null, 2) + '\n', root, 'before-ep4-runtime-recovery'))
    } else extras.push({ file: 'skills/video-engines.json', status: animated ? 'already_optional' : 'engine_not_found' })
  } catch (error) { extras.push({ file: 'skills/video-engines.json', status: 'not_updated', reason: error.message }) }

  const skillAddenda = [
    ['skills/video-production/SKILL.md', `\n\n## Reconstrução retomável de episódios existentes\n\nQuando o usuário pedir uma reconstrução sem alterar o episódio original, crie um ramo independente (por exemplo, \`ep4a\`). O ramo pode ser retomado em mensagens posteriores; não exija que tenha sido criado na mesma mensagem da gravação. \`write_video_file\` aceita arquivos permitidos em qualquer ramo isolado existente. Leia antes de atualizar; cada atualização preserva backup automático e confirma SHA-256. Para EP4, trabalhe em \`ep4a\`, mantenha \`ep4\` intacto e não altere EP3/EP3LONG sem pedido explícito.\n\nExecuções continuam limitadas para proteger estabilidade. Não tente remover limites rígidos nem contorná-los. Divida trabalhos longos em etapas persistidas, grave checkpoints e artefatos incrementais, agrupe chamadas e retome em nova mensagem do último checkpoint. Antes de repetir geração, verifique se o artefato já existe e é válido.`, 'video-production-branch-recovery'],
    ['skills/animated-shorts/SKILL.md', `\n\n## Frame piloto e ramo de reconstrução retomável\n\nPara reconstruir episódio existente sem alterar o original, crie um ramo isolado (ex.: \`ep4a\`) e trate-o como persistente entre mensagens. Atualize somente arquivos de cena/roteiro permitidos por \`write_video_file\`; a versão anterior é preservada em backup. Gere um único still piloto, valide o PNG e apresente a imagem ao usuário antes de gerar os demais. Não gere todos os frames nem renderize o vídeo antes da aprovação explícita do frame piloto. Se a execução alcançar seu orçamento de tempo/chamadas, salve o estado e retome depois; não invalide nem recrie o ramo.`, 'animated-shorts-approval-frame'],
  ]
  for (const [relative, addendum, label] of skillAddenda) {
    const file = path.join(root, relative)
    try {
      const content = await fs.readFile(file, 'utf8')
      const marker = label
      if (content.includes(marker)) { extras.push({ file: relative, status: 'already_applied' }); continue }
      extras.push(await backupAndWrite(file, `${content}\n\n<!-- ${marker} -->${addendum}\n`, root, label))
    } catch (error) { extras.push({ file: relative, status: 'not_updated', reason: error.message }) }
  }
  process.stdout.write(JSON.stringify({ updated: true, main: mainWrite, applied, extras }, null, 2) + '\n')
}
main().catch(error => { process.stderr.write(`${error.stack || error.message}\n`); process.exitCode = 1 })
