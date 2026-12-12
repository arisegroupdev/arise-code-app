const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const windowsBuild = process.argv.includes('--windows-build')
const failures = []
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'))

function requireFile(relative, label = relative) {
  if (!fs.existsSync(path.join(root, relative))) failures.push(`Arquivo obrigatório ausente: ${label}`)
}

try {
  const pkg = readJson('package.json')
  const build = pkg.build || {}
  if (pkg.name !== 'arise-code') failures.push('package.json: nome do aplicativo incorreto')
  if (pkg.version !== '0.9.55') failures.push('package.json: versão esperada 0.9.55')
  if (pkg.main !== 'electron/main.cjs') failures.push('package.json: entry point Electron incorreto')
  if (!pkg.devDependencies?.['electron-builder']) failures.push('electron-builder não está declarado em devDependencies')
  if (!pkg.scripts?.build) failures.push('Script build ausente')
  if (!pkg.scripts?.test) failures.push('Script test ausente')
  if (build.appId !== 'com.arise.code') failures.push('Identificador do aplicativo incorreto')
  if (build.productName !== 'ARISE CODE') failures.push('Nome do produto incorreto')
  if (build.directories?.output !== 'release') failures.push('Diretório de saída deve ser release')
  if (!Array.isArray(build.files) || !build.files.includes('dist/**/*') || !build.files.includes('electron/**/*') || !build.files.includes('skills/**/*')) failures.push('Lista de arquivos do instalador não inclui dist, electron e skills')
  if (!build.win?.target?.includes('nsis')) failures.push('Alvo Windows NSIS ausente')
  if (build.nsis?.oneClick !== false) failures.push('Instalação deve permitir configuração interativa')
  if (build.nsis?.allowToChangeInstallationDirectory !== true) failures.push('Instalador deve permitir escolher diretório')
  if (build.nsis?.createDesktopShortcut !== true || build.nsis?.createStartMenuShortcut !== true) failures.push('Atalhos desktop e menu iniciar devem estar habilitados')
  requireFile('electron/main.cjs')
  requireFile('electron/preload.cjs')
  requireFile('build/icon.ico', 'ícone Windows build/icon.ico')
  requireFile('index.html')
  requireFile('src/main.tsx')
  requireFile('skills/catalog.json')
  requireFile('skills/video-production/SKILL.md')

  if (windowsBuild) {
    if (process.platform !== 'win32') failures.push('A geração NSIS deve ser executada no Windows')
    if (!fs.existsSync(path.join(root, 'node_modules/electron-builder'))) failures.push('Dependência electron-builder não instalada; execute npm install')
    if (!fs.existsSync(path.join(root, 'node_modules/electron'))) failures.push('Dependência electron não instalada; execute npm install')
  }
} catch (error) {
  failures.push(`Não foi possível validar a configuração: ${error.message}`)
}

if (failures.length) {
  console.error('INSTALLER PREFLIGHT: FAIL')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(windowsBuild ? 'INSTALLER WINDOWS PREFLIGHT: PASS' : 'INSTALLER CONFIG PREFLIGHT: PASS')
