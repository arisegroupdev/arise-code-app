// v73j: a atualização automática só roda no app instalado e não interrompe quem já está usando
const assert = require('node:assert')
const { EventEmitter } = require('node:events')
const { startAutoUpdate, INSTALAR_NA_HORA_MS } = require('../electron/auto-update.cjs')

function cena(empacotado) {
  const updater = new EventEmitter(); let instalou = 0, checou = 0, tempo = 0
  updater.checkForUpdates = async () => { checou++ }
  updater.quitAndInstall = () => { instalou++ }
  const app = { isPackaged: empacotado, getPath: () => require('node:os').tmpdir() + '/nao-existe-arise' }
  const win = { isDestroyed: () => false, setTitle() {}, setProgressBar() {} }
  const r = startAutoUpdate({ app, win, autoUpdater: updater, agora: () => tempo })
  return { r, updater, passar: (ms) => { tempo += ms }, contagem: () => ({ instalou, checou }) }
}

const dev = cena(false)
assert.strictEqual(dev.r, null); assert.strictEqual(dev.contagem().checou, 0)
const rapido = cena(true)
rapido.updater.emit('update-downloaded', { version: '9.9.9' })
assert.deepStrictEqual(rapido.contagem(), { instalou: 1, checou: 1 })
const lento = cena(true)
lento.passar(INSTALAR_NA_HORA_MS + 1); lento.updater.emit('update-downloaded', { version: '9.9.9' })
assert.strictEqual(lento.contagem().instalou, 0); assert.strictEqual(lento.updater.autoInstallOnAppQuit, true)
lento.updater.emit('error', new Error('sem internet'))
console.log('AUTO UPDATE: PASS')
