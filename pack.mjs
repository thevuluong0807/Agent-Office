// node pack.mjs — build, then copy only what Orca needs into dist/ (install that folder).
// The source folder holds dev captures, vendored Three.js and samples, which exceed
// Orca's plugin install limits.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
execFileSync('node', ['build.mjs'], { stdio: 'inherit' })
fs.rmSync('dist', { recursive: true, force: true })
const files = ['images/icon.png', 'images/cover.jpg', 'images/office-night.jpg', 'images/office-day.jpg', 'orca-plugin.json', 'worker.mjs', 'tasks.mjs', 'editor/index.html', 'templates/empty.office', 'README.md']
for (const f of files) {
  fs.mkdirSync(`dist/${f.split('/').slice(0, -1).join('/') || '.'}`, { recursive: true })
  fs.copyFileSync(f, `dist/${f}`)
}
// Three.js is bundled into editor/index.html: ship its MIT notice.
fs.copyFileSync('vendor/three/LICENSE', 'dist/THIRD_PARTY_NOTICES.txt')
const size = files.concat('THIRD_PARTY_NOTICES.txt').reduce((n, f) => n + fs.statSync(`dist/${f}`).size, 0)
console.log(`dist/: ${files.length + 1} files, ${(size / 1024).toFixed(0)} KB`)
