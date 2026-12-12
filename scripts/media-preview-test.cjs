const fs = require('node:fs')
const path = require('node:path')
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.tsx'), 'utf8')
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8')
const checks = [
  ['CHAT pending attachments use visual previews', /Pré-visualização dos anexos CHAT/.test(app) && /pendingChatAttachments\.map\(item => <div className="pending-media-item"/.test(app)],
  ['CODE pending attachments use visual previews', /Pré-visualização dos anexos CODE/.test(app) && /pendingCodeAttachments\.map\(item => <div className="pending-media-item"/.test(app)],
  ['Preview reuses the existing media renderer', (app.match(/<AttachmentPreview key=\{item\.id\}/g) || []).length >= 2],
  ['Each pending preview can be removed independently', /pending-media-remove/.test(app) && /setPendingChatAttachments\(old => old\.filter/.test(app) && /setPendingCodeAttachments\(old => old\.filter/.test(app)],
  ['Preview layout has responsive sizing and overflow', /pending-media-previews/.test(css) && /max-height:260px/.test(css) && /flex-wrap:wrap/.test(css)],
  ['Assistant messages retain image/audio/video/PDF renderers', /function MarkdownContent/.test(app) && /function AttachmentPreview/.test(app) && /<video controls playsInline/.test(app) && /<audio controls/.test(app) && /chat-pdf-preview/.test(app)]
]
for (const [name, ok] of checks) console.log(`${name}: ${ok ? 'PASS' : 'FAIL'}`)
if (checks.some(([, ok]) => !ok)) process.exitCode = 1
else console.log('Media preview tests: PASS')
