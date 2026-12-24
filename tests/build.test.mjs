import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function read(path) {
  return readFileSync(new URL('../' + path, import.meta.url), 'utf8');
}

test('Сборка сохраняет манифест Firefox и подставляет версию из package.json', () => {
  const { version } = JSON.parse(read('package.json'));
  const manifest = JSON.parse(read('dist/manifest.json'));
  assert.deepEqual(manifest, { ...JSON.parse(read('public/manifest.json')), version });
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, version);

  const [content] = manifest.content_scripts;
  for (const file of [...manifest.background.scripts, ...content.js, ...content.css]) {
    assert.ok(read('dist/' + file).length > 0, file);
  }
});
