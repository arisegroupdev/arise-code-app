// v71x: ponte da janela do editor 2D (Stretchy Studio) com o ARISE CODE. Só estas funções.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('ariseAnim', {
  arquivo: (id) => ipcRenderer.invoke('anim2d:arquivo', id),
  salvarProjeto: (id, dados) => ipcRenderer.invoke('anim2d:salvar-projeto', id, dados),
  videoInicio: (id) => ipcRenderer.invoke('anim2d:video-inicio', id),
  videoQuadro: (s, i, url) => ipcRenderer.invoke('anim2d:video-quadro', s, i, url),
  videoFim: (s, o) => ipcRenderer.invoke('anim2d:video-fim', s, o),
})
