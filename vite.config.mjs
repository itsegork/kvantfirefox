import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

function buildUserscript() {
  const manifest = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
  const [script] = manifest.content_scripts;
  const css = readFileSync('dist/' + script.css[0], 'utf8');
  const js = readFileSync('dist/' + script.js[0], 'utf8');
  const source = `// ==UserScript==
// @name         ${manifest.name}
// @namespace    https://github.com/itsegork/kvantfirefox
// @version      ${manifest.version}
// @description  Копирует название группы и тему занятия из расписания Квантастики.
// @match        ${script.matches[0]}
// @run-at       document-idle
// @grant        GM_addStyle
// ==/UserScript==

GM_addStyle(${JSON.stringify(css)});
${js}`;
  writeFileSync('kvantfirefox.user.js', source);
}

export default defineConfig({
  plugins: [{ name: "kvant-userscript", apply: "build", writeBundle: buildUserscript }],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    lib: {
      entry: 'src/index.ts',
      name: 'KvantLessonCopy',
      formats: ['iife'],
      fileName: () => 'content.js',
      cssFileName: 'content'
    }
  }
});
