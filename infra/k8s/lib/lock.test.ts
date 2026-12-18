import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkImageLock, readImageLock, type ImageLock } from './lock.js';

const hex = (c: string) => c.repeat(64);
const image = (name: string, over: Partial<ImageLock['images'][number]> = {}): ImageLock['images'][number] => ({
  name, digest: `sha256:${hex('a')}`, version: '1.2.3', license: 'Apache-2.0', source: `https://example.org/${name}`,
  usedBy: ['aziz-x'], ...over,
});
const manifest = (component: string, file: string): ImageLock['manifests'][number] => ({
  component, file, url: `https://example.org/${component}/${file}`, sha256: hex('b'), version: '1.0.0', license: 'Apache-2.0',
});
const valid = (): ImageLock => ({
  images: [image('docker.io/grafana/loki', { license: 'AGPL-3.0' }), image('quay.io/keycloak/keycloak')],
  manifests: [manifest('cnpg', 'a.yaml'), manifest('cnpg', 'b.yaml'), manifest('vip', 'a.yaml')],
});
const wheres = (lock: unknown) => checkImageLock(lock).map((i) => i.where);

test('verrou: forme', () => {
  assert.deepEqual(checkImageLock(valid()), []);
  const lock = valid();
  lock.images[0] = image('docker.io/grafana/loki', { digest: `sha256:${hex('A')}` as `sha256:${string}`, source: 'http://example.org' });
  lock.manifests[0] = { ...manifest('cnpg', 'a.yaml'), sha256: 'abc', url: 'ftp://example.org/a.yaml' };
  const issues = checkImageLock(lock).map((i) => `${i.where} ${i.message}`).join('\n');
  assert.match(issues, /docker\.io\/grafana\/loki.*digest/);
  assert.match(issues, /docker\.io\/grafana\/loki.*source/);
  assert.match(issues, /cnpg\/a\.yaml.*sha256/);
  assert.match(issues, /cnpg\/a\.yaml.*url/);
  assert.equal(checkImageLock({ images: 'x' }).length > 0, true);
});

test('verrou: licence admise', () => {
  for (const license of ['AGPL-3.0', 'GPL-2.0', 'MPL-2.0', 'EPL-2.0', 'PostgreSQL', 'ISC']) {
    const lock = valid();
    lock.images[1] = image('quay.io/keycloak/keycloak', { license });
    assert.deepEqual(checkImageLock(lock), [], license);
  }
  const lock = valid();
  lock.images[1] = image('quay.io/keycloak/keycloak', { license: 'SSPL-1.0' });
  assert.deepEqual(wheres(lock), ['images/quay.io/keycloak/keycloak']);
  assert.match(checkImageLock(lock)[0]?.message ?? '', /SSPL-1\.0/);
});

test('verrou: tri', () => {
  const lock = valid();
  lock.images.reverse();
  const issues = checkImageLock(lock);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.where, 'images/docker.io/grafana/loki');
  assert.match(issues[0]?.message ?? '', /tri/);
  const byFile = valid();
  byFile.manifests = [manifest('cnpg', 'b.yaml'), manifest('cnpg', 'a.yaml'), manifest('vip', 'a.yaml')];
  assert.deepEqual(wheres(byFile), ['manifests/cnpg/a.yaml']);
  const byComponent = valid();
  byComponent.manifests = [manifest('vip', 'a.yaml'), manifest('cnpg', 'a.yaml'), manifest('cnpg', 'b.yaml')];
  assert.deepEqual(wheres(byComponent), ['manifests/cnpg/a.yaml']);
});

test('verrou: aucune étiquette latest', () => {
  const lock = valid();
  lock.images[1] = image('quay.io/keycloak/keycloak', { version: 'latest' });
  assert.deepEqual(wheres(lock), ['images/quay.io/keycloak/keycloak']);
  assert.match(checkImageLock(lock)[0]?.message ?? '', /latest/);
});

test('verrou: fichier du dépôt', () => {
  const { lock, issues } = readImageLock();
  assert.deepEqual(issues, []);
  assert.ok(lock.images.length >= 25);
  // Rempli par P5-T004 : seuls les composants de cluster/ qui ont un dossier vendor/ (A 4).
  const vendored = new Set(['cert-manager', 'cnpg', 'ingress-controller', 'storage', 'vip']);
  assert.deepEqual(lock.manifests.filter((m) => !vendored.has(m.component)), []);
  const dir = mkdtempSync(join(tmpdir(), 'aziz-lock-'));
  try {
    writeFileSync(join(dir, 'bad.json'), '{ pas du JSON');
    assert.deepEqual(readImageLock(join(dir, 'bad.json')).issues.map((i) => i.where), ['json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
