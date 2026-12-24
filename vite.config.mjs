import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  publicDir: false,
  plugins: [{
    name: 'firefox-manifest',
    apply: 'build',
    buildStart() {
      this.addWatchFile('public/manifest.json');
      this.addWatchFile('package.json');
      const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
      const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify({ ...manifest, version }, null, 2) + '\n'
      });
    }
  }],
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
