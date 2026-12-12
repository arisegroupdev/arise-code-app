const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const main = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8')
const attachments = fs.readFileSync(path.join(root, 'electron/media-attachments.cjs'), 'utf8')
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
const types = fs.readFileSync(path.join(root, 'src/vite-env.d.ts'), 'utf8')
const checks = [
  ['Responses API web_search tool is opt-in from CHAT', main.includes("{ type: 'web_search' }") && main.includes('payload?.capabilities?.webSearch === true')],
  ['Responses API image_generation tool is opt-in from CHAT', main.includes("{ type: 'image_generation' }") && main.includes('payload?.capabilities?.imageGeneration === true')],
  ['Generated images are persisted inside the active project', main.includes('image_generation_call') && main.includes('attachments/inbox') && main.includes('generatedAttachments.push')],
  ['Generated images are returned as normal chat attachments', main.includes('attachments: generatedAttachments') && app.includes('result.attachments')],
  ['CHAT UI exposes native web and image tool toggles', app.includes('Busca na web (OpenAI)') && app.includes('Geração de imagens (OpenAI)')],
  ['Responses API office document inputs are supported', main.includes("'.docx'") && main.includes("'.pptx'") && main.includes("'.xlsx'")],
  ['Attachment importer recognizes common office documents', attachments.includes("'.docx'") && attachments.includes("'.pptx'") && attachments.includes("'.xlsx'")],
  ['Renderer IPC types include the new capability flags and returned attachments', types.includes('capabilities?: { webSearch?: boolean; imageGeneration?: boolean }') && types.includes('attachments?: DesktopAttachment[]')]
]
let failed = 0
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failed++ }
if (failed) process.exitCode = 1
