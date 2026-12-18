import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vendor } from './vendor.js';
import { exitCode } from './lib/script-result.js';
import { startVendorServer } from './test/fakes/vendor-server.js';
import type { ImageLock } from './lib/lock.js';

// Les URL du verrou sont en https:// (règle du verrou) ; le fetch injecté les renvoie vers le faux serveur local.
const ORIGIN = 'https://vendor.example';
const BODY = 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: cnpg-system\n';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

let root = '';
let server: Awaited<ReturnType<typeof startVendorServer>>;
const vendorDir = () => join(root, 'cluster', 'cnpg', 'vendor');

function writeLock(url = `${ORIGIN}/cnpg.yaml`): string {
  const lock: ImageLock = {
    images: [],
    manifests: [{ component: 'cnpg', file: 'cnpg.yaml', url, sha256: sha(BODY), version: '1.0.0', license: 'Apache-2.0' }],
  };
  const path = join(root, 'images.lock.json');
  writeFileSync(path, JSON.stringify(lock));
  return path;
}
const run = (check = false, lockPath = writeLock()) => vendor('cnpg', {
  check, lockPath, root,
  fetch: (input, init) => fetch(String(input).replace(ORIGIN, server.url), init),
});

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'aziz-vendor-'));
  server = await startVendorServer({ '/cnpg.yaml': BODY, '/altered.yaml': BODY.replace('cnpg', 'cnpX') });
});
afterEach(async () => {
  await server.close();
  rmSync(root, { recursive: true, force: true });
});

test('vendor: empreinte juste', async () => {
  const r = await run();
  assert.equal(exitCode(r), 0);
  assert.ok(r.ok);
  assert.deepEqual(r.data, { component: 'cnpg', files: [{ file: 'cnpg.yaml', sha256: sha(BODY), ok: true }] });
  assert.equal(r.data.files[0]?.ok, true);
  assert.equal(readFileSync(join(vendorDir(), 'cnpg.yaml'), 'utf8'), BODY);
  assert.deepEqual(readdirSync(vendorDir()), ['cnpg.yaml']); // aucun fichier temporaire laissé
});

test('vendor: empreinte fausse', async () => {
  const r = await run(false, writeLock(`${ORIGIN}/altered.yaml`));
  assert.equal(exitCode(r), 1);
  assert.equal(!r.ok && r.error.code, 'check_failed');
  assert.equal(existsSync(join(vendorDir(), 'cnpg.yaml')), false);
});

test('vendor: --check', async () => {
  assert.equal(exitCode(await run()), 0);
  assert.equal(exitCode(await run(true)), 0);
  writeFileSync(join(vendorDir(), 'cnpg.yaml'), `${BODY}# retouche\n`);
  const r = await run(true);
  assert.equal(exitCode(r), 1);
  assert.equal(!r.ok && r.error.code, 'check_failed');
  assert.ok(!r.ok && r.error.details && 'cnpg.yaml' in r.error.details);
});

test('vendor: fichier orphelin', async () => {
  assert.equal(exitCode(await run()), 0);
  writeFileSync(join(vendorDir(), 'extra.yaml'), 'kind: ConfigMap\n');
  const r = await run(true);
  assert.equal(exitCode(r), 1);
  assert.ok(!r.ok && r.error.details && 'extra.yaml' in r.error.details);
  assert.equal(exitCode(await run()), 1); // le téléchargement refuse aussi un dossier qui contient un orphelin
});

test('vendor: https seulement', async () => {
  mkdirSync(vendorDir(), { recursive: true });
  const r = await run(false, writeLock(`${server.url}/cnpg.yaml`));
  assert.equal(exitCode(r), 2);
  assert.equal(!r.ok && r.error.code, 'usage');
  assert.deepEqual(readdirSync(vendorDir()), []);
});
