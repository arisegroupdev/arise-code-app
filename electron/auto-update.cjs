// v73j: o app instalado procura versão nova na página pública do GitHub e se atualiza sozinho.
// Rodando pela pasta do projeto (não instalado) nada disso acontece. Sem internet ou com erro, abre normal.
const fs = require('node:fs')
const path = require('node:path')

// baixou logo depois de abrir: instala na hora; demorou (usuário já trabalhando): instala ao fechar
const INSTALAR_NA_HORA_MS = 90 * 1000

function startAutoUpdate({ app, win, autoUpdater = require('electron-updater').autoUpdater, agora = Date.now }) {
  if (!app.isPackaged) return null
  const inicio = agora()
  const anotar = (texto) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'atualizacao.log'), `${new Date().toISOString()} ${texto}\n`) } catch {} }
  const titulo = (texto) => { if (!win || win.isDestroyed()) return; win.setTitle(texto ? `ARISE CODE — ${texto}` : 'ARISE CODE') }
  const barra = (v) => { if (win && !win.isDestroyed()) win.setProgressBar(v) }

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true // ao fechar, instala sem janela
  autoUpdater.on('update-available', (info) => { anotar(`versão nova ${info.version}`); titulo('baixando atualização…') })
  autoUpdater.on('download-progress', (p) => { titulo(`baixando atualização ${Math.round(p.percent)}%`); barra(p.percent / 100) })
  autoUpdater.on('update-downloaded', (info) => {
    barra(-1)
    if (agora() - inicio <= INSTALAR_NA_HORA_MS) {
      anotar(`instalando ${info.version} agora`)
      titulo('atualizando…')
      autoUpdater.quitAndInstall(false, true) // mostra a barra de instalação e abre de novo (leva alguns minutos)
    } else {
      anotar(`${info.version} será instalada ao fechar`)
      titulo('atualização pronta, instala ao fechar')
    }
  })
  autoUpdater.on('error', (error) => { barra(-1); titulo(''); anotar(`erro: ${String(error?.message || error).split('\n')[0]}`) })
  Promise.resolve(autoUpdater.checkForUpdates()).catch(() => {})
  return autoUpdater
}

module.exports = { startAutoUpdate, INSTALAR_NA_HORA_MS }
