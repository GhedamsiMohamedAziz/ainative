// Tests de B.1.2 (P5-T001) : les douze noms sont ceux du chapitre B.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCellEnv } from './cell-env.ts';

const fakes = fileURLToPath(new URL('../test/fakes/cell-env/', import.meta.url));
const exemple = readFileSync(join(fakes, 'c1', 'cell.env'), 'utf8');

/** Remplace (ou retire, valeur null) des clés de l'exemple, écrit le fichier sous <tmp>/<dossier>/cell.env et le lit. */
function lire(changes: Record<string, string | null>, dossier = 'c1', ajout = '') {
  let texte = exemple;
  for (const [cle, valeur] of Object.entries(changes)) {
    texte = texte.replace(new RegExp(`^${cle}=.*\\n`, 'm'), valeur === null ? '' : `${cle}=${valeur}\n`);
  }
  const racine = mkdtempSync(join(tmpdir(), 'cell-env-'));
  mkdirSync(join(racine, dossier));
  writeFileSync(join(racine, dossier, 'cell.env'), texte + ajout);
  return readCellEnv(dossier, racine);
}

function anomalies(r: ReturnType<typeof readCellEnv>) {
  assert.ok('issues' in r, 'des anomalies sont attendues');
  return r.issues.map(({ key, rule }) => ({ key, rule }));
}

test('fichier valide', () => {
  const r = readCellEnv('c1', fakes);
  assert.ok('env' in r, JSON.stringify(r));
  assert.equal(Object.keys(r.env).length, 27);
  assert.equal(r.env.CELL_ID, 'c1');
});

test('clé manquante', () => {
  assert.deepEqual(anomalies(lire({ ID_HOST: null })), [{ key: 'ID_HOST', rule: 'missing' }]);
});

test('clé inconnue', () => {
  const r = lire({}, 'c1', 'FOO=1\n');
  assert.deepEqual(anomalies(r), [{ key: null, rule: 'unknown' }]);
  assert.ok('issues' in r && r.issues[0]?.message.includes('FOO'));
});

test('hôtes dérivés', () => {
  assert.deepEqual(anomalies(lire({ OFFICE_HOST: 'bureau.c1.aziz.example.tn' })), [{ key: 'OFFICE_HOST', rule: 'cross' }]);
});

test('dossier', () => {
  assert.deepEqual(anomalies(lire({ CELL_ID: 'c2' })), [{ key: 'CELL_ID', rule: 'folder' }]);
});

test('recette muette', () => {
  assert.deepEqual(anomalies(lire({ CELL_ID: 'r1', SMTP_DELIVER: 'true' }, 'r1')), [{ key: 'SMTP_DELIVER', rule: 'cross' }]);
});

test('sortie sans joker', () => {
  for (const valeur of ['*.example.org', '10.0.0.1', 'kubernetes.default.svc']) {
    assert.deepEqual(anomalies(lire({ EGRESS_ALLOWED_DOMAINS: valeur })), [{ key: 'EGRESS_ALLOWED_DOMAINS', rule: 'format' }], valeur);
  }
});

test('plage hors site bornée', () => {
  for (const valeur of ['0.0.0.0/0', '198.51.100.0/24']) {
    assert.deepEqual(anomalies(lire({ BACKUP_OFFSITE_CIDR: valeur })), [{ key: 'BACKUP_OFFSITE_CIDR', rule: 'format' }], valeur);
  }
});

test("adresse de l'API privée", () => {
  assert.deepEqual(anomalies(lire({ VIP_API: '203.0.113.11' })), [{ key: 'VIP_API', rule: 'format' }]);
});

test('certificat de test', () => {
  assert.deepEqual(anomalies(lire({ TLS_MODE: 'selfsigned', ACME_EMAIL: '' })), [{ key: 'TLS_MODE', rule: 'cross' }]);
});

test('plan global cohérent', () => {
  assert.deepEqual(anomalies(lire({ GLOBAL_HOST: 'global.aziz.example.tn' })), [{ key: 'GLOBAL_DB_HOST', rule: 'cross' }]);
});

test('toutes les anomalies', () => {
  const trois = anomalies(lire({ ID_HOST: null, VIP_API: '203.0.113.11', SMTP_DELIVER: 'oui' }));
  assert.equal(trois.length, 3);
  assert.deepEqual(anomalies(lire({}, 'c1', 'TIER=pilot\n')), [{ key: 'TIER', rule: 'duplicate' }]);
  assert.deepEqual(anomalies(lire({}, 'c1', 'CLE = v\n')), [{ key: null, rule: 'syntax' }]);
});
