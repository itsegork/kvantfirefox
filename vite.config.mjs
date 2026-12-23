import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

function buildUserscript() {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
  manifest.version = version;
  writeFileSync('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  const [script] = manifest.content_scripts;
  const css = readFileSync('dist/' + script.css[0], 'utf8');
  const js = readFileSync('dist/' + script.js[0], 'utf8');
  const source = `// ==UserScript==
// @name         ${manifest.name}
// @namespace    https://github.com/itsegork/kvantfirefox
// @version      ${manifest.version}
// @description  Копирует группу или имя ученика и тему занятия из расписания Квантастики.
// @match        ${script.matches[0]}
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_openInTab
// @grant        GM_setClipboard
// ==/UserScript==

GM_addStyle(${JSON.stringify(css)});
${js}`;
  writeFileSync('kvantfirefox.user.js', source);
}

export default defineConfig({
  publicDir: false,
  plugins: [{ name: "kvant-userscript", apply: "build", buildStart() {
    this.addWatchFile('public/manifest.json');
    this.addWatchFile('package.json');
  }, writeBundle: buildUserscript }],
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      name: 'KvantLessonCopy',
      formats: ['iife'],
      fileName: () => 'content.js',
      cssFileName: 'content'
    }
  }
});
