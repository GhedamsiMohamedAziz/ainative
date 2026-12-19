// Sondage par alarme, pastille et version bloquée : P4-T043. Fausse API de la cellule sur 127.0.0.1, fermée à la fin de chaque test.
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, test } from 'node:test';
import { loadConfig, pollOnce, sessionState, startPolling, stopPolling } from '../src/background/poll.js';
import { outboxAdd } from '../src/background/outbox.js';
import { getKey, setKey } from '../src/lib/storage.js';
import { addAuthApis, installFakeChrome, startFakeServer, uninstallFakeChrome, type FakeAuthApis, type FakeChrome } from './fake-chrome.js';

const CELL = 'c1.aziz.example';
const T = `/${CELL}/api/v1/tenants/T/extension`;
let fake: FakeChrome & FakeAuthApis;
let server: Awaited<ReturnType<typeof startFakeServer>>;
let config: unknown;
let items: unknown[];
let results: { taskId: string; body: unknown }[];

const json = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
};
const item = (taskId: string, status: string) => ({ taskId, approvalId: `a-${taskId}`, status, skill: { skillId: 's', version: 1, digest: 'd', name: 'saisir-facture-portail' },
  steps: { version: 1, origins: ['https://portail.fournisseur.example'], params: {}, steps: [] }, params: {}, expiresAt: '2027-03-10T07:21:00.000Z', createdAt: '2027-03-08T07:21:00.000Z' });

beforeEach(async () => {
  fake = addAuthApis(installFakeChrome());
  results = [];
  config = { allowedOrigins: ['https://portail.fournisseur.example'], pollSeconds: 10, minExtensionVersion: '0.1.0' };
  items = [];
  server = await startFakeServer([CELL], (req, res, body) => {
    if (req.headers.authorization !== 'Bearer acces-1') return json(res, 401, { code: 'auth.unauthenticated', messageKey: 'errors.auth.unauthenticated', retryable: false });
    if (req.method === 'GET' && req.url === `${T}/config`) return json(res, 200, config);
    if (req.method === 'GET' && req.url?.startsWith(`${T}/tasks`)) return json(res, 200, { items });
    const done = /^.*\/extension\/tasks\/([^/]+)\/result$/.exec(req.url ?? '');
    if (req.method === 'POST' && done) { results.push({ taskId: done[1]!, body: JSON.parse(body) }); return res.writeHead(204).end(); }
    json(res, 404, { code: 'not_found', messageKey: 'errors.not_found', retryable: false });
  });
  await setKey('cellHost', CELL);
  await setKey('tenantId', 'T');
  await setKey('tokens', { accessToken: 'acces-1', refreshToken: 'rafraichi-1', expiresAt: Date.now() + 300_000 });
});

afterEach(async () => {
  assert.ok(!fake.storage.local.writes.includes('tokens'));
  assert.doesNotMatch(JSON.stringify([...fake.storage.local.data]), /acces-|rafraichi-/);
  await server.close();
  uninstallFakeChrome();
});

test('sondage', async () => {
  // Plancher de 30 s : période de 0,5 minute.
  await startPolling(10);
  assert.equal((await fake.alarms.get('poll'))?.periodInMinutes, 0.5);
  await startPolling(120);
  assert.equal((await fake.alarms.get('poll'))?.periodInMinutes, 2);

  // R16 : config écrite, état prêt, alarme au plancher.
  assert.equal(await loadConfig(), 'ready');
  assert.deepEqual({ ...(await getKey('config')), fetchedAt: undefined }, { ...(config as object), fetchedAt: undefined });
  assert.equal((await fake.alarms.get('poll'))?.periodInMinutes, 0.5);
  assert.equal(await sessionState(), 'ready');

  // 1 `queued` et 1 `needs_help` (une `claimed` n'est pas comptée) : pastille `2` ; boîte d'envoi vidée.
  await outboxAdd('tache-0', { status: 'done', stepLog: [] });
  items = [item('tache-1', 'queued'), item('tache-2', 'needs_help'), item('tache-3', 'claimed')];
  assert.equal((await pollOnce()).length, 3);
  assert.equal(fake.action.badge.text, '2');
  assert.equal(fake.action.badge.color, '#B3261E');
  assert.equal(fake.action.badge.title, 'extension.badge.tasks');
  assert.deepEqual(await getKey('tasks'), items);
  assert.deepEqual(results, [{ taskId: 'tache-0', body: { status: 'done', stepLog: [] } }]);
  assert.deepEqual(await getKey('outbox'), []);

  // Plus de 99 tâches : `99+`.
  items = Array.from({ length: 120 }, (_, i) => item(`t${i}`, 'queued'));
  await pollOnce();
  assert.equal(fake.action.badge.text, '99+');

  // 0 tâche : pastille vide.
  items = [];
  await pollOnce();
  assert.equal(fake.action.badge.text, '');
  assert.equal(fake.action.badge.title, 'extension.badge.idle');

  await stopPolling();
  assert.equal(await fake.alarms.get('poll'), undefined);
});

test('version bloquée', async () => {
  config = { allowedOrigins: [], pollSeconds: 30, minExtensionVersion: '0.2.0' };
  await startPolling(30);
  assert.equal(await loadConfig(), 'blocked');
  assert.equal(await sessionState(), 'blocked');
  assert.equal(await fake.alarms.get('poll'), undefined);
  assert.equal(fake.action.badge.text, '!');
  assert.equal(fake.action.badge.title, 'extension.badge.blocked');

  // Aucun appel de R17 ; comparaison numérique des versions (0.10.0 > 0.9.0).
  const before = server.seen.length;
  assert.deepEqual(await pollOnce(), []);
  assert.equal(server.seen.length, before);
  assert.ok(!server.seen.some((s) => s.url.includes('/extension/tasks')));

  fake.manifestVersion = '0.10.0';
  config = { allowedOrigins: [], pollSeconds: 30, minExtensionVersion: '0.9.0' };
  assert.equal(await loadConfig(), 'ready');
});
