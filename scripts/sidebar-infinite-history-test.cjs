const fs = require('node:fs');
const assert = require('node:assert/strict');
const app = fs.readFileSync('src/App.tsx', 'utf8');
assert.match(app, /sidebarVisibleCount, setSidebarVisibleCount/,
  'Sidebar must keep a progressive visible-item limit');
assert.match(app, /handleSidebarScroll[\s\S]*?scrollHeight - el\.scrollTop - el\.clientHeight < 160[\s\S]*?count \+ 30/,
  'Near-bottom scrolling must load the next batch');
assert.match(app, /onScroll=\{handleSidebarScroll\}/,
  'Sidebar scroll container must trigger progressive loading');
assert.match(app, /projectSessions\.slice\(0, sidebarVisibleCount\)/,
  'CHAT history must render progressively');
assert.match(app, /visibleModeProjects\.slice\(0, sidebarVisibleCount\)/,
  'CODE project list must render progressively');
assert.match(app, /\.slice\(0, sidebarVisibleCount\)\.map\(p => <button/,
  'CODE recent conversations must render progressively');
console.log('Sidebar progressive history regression tests: PASS');
