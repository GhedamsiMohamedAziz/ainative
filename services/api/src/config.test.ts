import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from './config.js';

const dir = mkdtempSync(join(tmpdir(), 'aziz-config-'));
const file = (name: string, content: string): string => {
  const p = join(dir, name);
  writeFileSync(p, content);
  return p;
};
const cellUrl = file('cell', 'postgres://aziz_app:pw@db:5432/aziz_cell\n');

// Jeu complet pour la commande web.
const web = {
  AZIZ_CELL_ID: 'c1',
  AZIZ_CELL_HOST: 'aziz.localhost',
  AZIZ_DB_CELL_URL_FILE: cellUrl,
  AZIZ_DB_GLOBAL_URL_FILE: file('global', 'postgres://aziz_app:pw@db:5432/aziz_global'),
  AZIZ_DB_DIRECT_HOST: 'db:5432',
  AZIZ_KEYCLOAK_INTERNAL_URL: 'http://keycloak:8080',
  AZIZ_SECRETS_KEY_DIR: dir,
  AZIZ_SECRETS_ACTIVE_KEY_ID: 'k1',
  AZIZ_AI_ENDPOINTS_FILE: file('endpoints.json', '[]'),
};
const parser = { AZIZ_CELL_ID: 'c1', AZIZ_CELL_HOST: 'aziz.localhost', AZIZ_DB_CELL_URL_FILE: cellUrl };

const message = (fn: () => unknown): string => {
  try { fn(); } catch (e) { return (e as Error).message; }
  assert.fail('aucune erreur levée');
};

test('variable requise absente', () => {
  const m = message(() => loadConfig({ AZIZ_CELL_HOST: 'aziz.localhost' }, 'web'));
  assert.match(m, /AZIZ_CELL_ID/);
  assert.ok(!m.includes('aziz.localhost'));
});

test('variable AZIZ_ inconnue', () => {
  assert.match(message(() => loadConfig({ ...web, AZIZ_FOO: '1' }, 'web')), /AZIZ_FOO/);
});

test('forme fautive', () => {
  const m = message(() => loadConfig({ ...web, AZIZ_CELL_ID: 'C1' }, 'web'));
  assert.match(m, /AZIZ_CELL_ID/);
  assert.ok(!m.includes('C1'));
});

test('parser sans clé maîtresse', () => {
  assert.match(message(() => loadConfig({ ...parser, AZIZ_SECRETS_KEY_DIR: dir }, 'parser')), /AZIZ_SECRETS_KEY_DIR/);
  assert.equal(loadConfig(parser, 'parser').cellId, 'c1');
});

test('fichiers de secrets lus', () => {
  assert.equal(loadConfig(web, 'web').db.cellUrl, 'postgres://aziz_app:pw@db:5432/aziz_cell');
});

test('défauts', () => {
  const c = loadConfig(web, 'web');
  assert.equal(c.httpPort, 8080);
  assert.equal(c.logLevel, 'info');
  assert.equal(c.shutdownGraceSeconds, 25);
  assert.equal(c.dbPoolMax, 10);
});
