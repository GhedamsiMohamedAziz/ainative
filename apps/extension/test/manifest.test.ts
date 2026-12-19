// Manifeste MV3 de l'extension (A-7.5) : P4-T007.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { finalManifest } from '../build.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8')) as Record<string, unknown>;

test('permissions fermées', () => {
  assert.deepEqual(manifest.permissions, ['identity', 'storage', 'alarms', 'sidePanel', 'scripting']);
  assert.deepEqual(manifest.host_permissions, []);
  assert.deepEqual(manifest.optional_host_permissions, ['https://*/*']);
  // Construction : aucune origine http:// en production ; les deux origines localhost en développement.
  const prod = finalManifest(manifest, { dev: false, version: '0.1.0', key: undefined });
  assert.deepEqual(prod.optional_host_permissions, ['https://*/*']);
  assert.ok(!JSON.stringify(prod).includes('http://'));
  assert.equal('key' in prod, false);
  const dev = finalManifest(manifest, { dev: true, version: '0.1.0', key: 'CLE' });
  assert.deepEqual(dev.optional_host_permissions, ['https://*/*', 'http://localhost/*', 'http://*.localhost/*']);
  assert.equal(dev.key, 'CLE');
});

test("rien d'interdit", () => {
  for (const field of ['content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    assert.equal(field in manifest, false, field);
  }
  const all = JSON.stringify([manifest.permissions, manifest.host_permissions, manifest.optional_host_permissions]);
  for (const p of ['tabs', 'webRequest', 'notifications', 'cookies', 'history', 'downloads', '<all_urls>']) {
    assert.ok(!all.includes(`"${p}"`), p);
  }
});

test('politique de contenu', () => {
  assert.equal((manifest.content_security_policy as { extension_pages: string }).extension_pages, "script-src 'self'; object-src 'self'");
  assert.equal((manifest.background as { type: string }).type, 'module');
  assert.equal(manifest.minimum_chrome_version, '120');
});

test('aucun code dynamique', () => {
  const src = new URL('src/', root);
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const text = readFileSync(new URL(f, src), 'utf8');
    for (const bad of [/\beval\(/, /new Function/, /innerHTML/, /insertAdjacentHTML/, /executeScript\(\{[^}]*\bfunc\b/s]) {
      assert.ok(!bad.test(text), `${f} : ${bad}`);
    }
  }
});
