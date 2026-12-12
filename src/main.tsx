import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// v6.6: no Windows, depois de um window.confirm/alert o Electron deixa a janela sem foco de teclado
// (campos não aceitam digitação até clicar fora do app). Devolve o foco à janela logo após o diálogo.
const nativeConfirm = window.confirm.bind(window)
const nativeAlert = window.alert.bind(window)
window.confirm = (message?: string) => { const answer = nativeConfirm(message); window.ariseDesktop?.refocus?.(); return answer }
window.alert = (message?: string) => { nativeAlert(message); window.ariseDesktop?.refocus?.() }

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)