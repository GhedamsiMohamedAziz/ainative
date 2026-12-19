// Boîte d'envoi des résultats de tâches navigateur (A-7.4, R19) : P4-T042.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { ExtensionApiError } from '../src/lib/api.js';
import { OUTBOX_MAX, OUTBOX_MAX_AGE_HOURS } from '../src/lib/constants.js';
import { getKey, setKey } from '../src/lib/storage.js';
import { outboxAdd, outboxFlush, type OutboxEntry } from '../src/background/outbox.js';
import { installFakeChrome, uninstallFakeChrome, type FakeChrome } from './fake-chrome.js';

let fake: FakeChrome;
beforeEach(() => { fake = installFakeChrome(); });
afterEach(() => { mock.restoreAll(); uninstallFakeChrome(); });

const result = (ref: string) => ({ status: 'done' as const, extracted: { reference: ref }, stepLog: [{ stepId: 's1', outcome: 'ok' as const, ms: 10 }] });
const err = (status: number, code: string) => new ExtensionApiError(status, { code, messageKey: `errors.${code}`, retryable: false });

test("boîte d'envoi bornée", async () => {
  assert.equal(OUTBOX_MAX, 20);
  for (let i = 0; i <= OUTBOX_MAX; i++) await outboxAdd(`t${i}`, result(`PF-${i}`));
  const box = (await getKey('outbox'))!;
  assert.equal(box.length, OUTBOX_MAX);
  assert.equal(box[0]!.taskId, 't1');
  assert.equal(box.at(-1)!.taskId, 't20');
  assert.deepEqual(fake.storage.session.writes, []);

  // Même tâche ajoutée deux fois : une seule entrée, la plus récente.
  await outboxAdd('t20', result('PF-bis'));
  assert.equal((await getKey('outbox'))!.filter((e) => e.taskId === 't20').length, 1);

  // Entrée de plus de 48 h : retirée au vidage, sans envoi.
  const old: OutboxEntry = { taskId: 'vieux', result: result('PF-old'), savedAt: new Date(Date.now() - (OUTBOX_MAX_AGE_HOURS * 3600 + 1) * 1000).toISOString() };
  await setKey('outbox', [old]);
  const sent: string[] = [];
  assert.deepEqual(await outboxFlush(async (id) => { sent.push(id); }), { sent: 0, kept: 0, dropped: 1 });
  assert.deepEqual(sent, []);
  assert.deepEqual(await getKey('outbox'), []);
});

test('vidage', async () => {
  const logs: unknown[] = [];
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) mock.method(console, m, (...a: unknown[]) => { logs.push(a); });

  for (const id of ['ok', 'reseau', 'expire', 'absent', 'conflit']) await outboxAdd(id, result(`PF-${id}`));
  const outcome = await outboxFlush(async (id, r) => {
    assert.equal(r.extracted?.reference, `PF-${id}`);
    if (id === 'reseau') throw new TypeError('fetch failed');
    if (id === 'expire') throw err(410, 'task.expired');
    if (id === 'absent') throw err(404, 'not_found');
    if (id === 'conflit') throw err(503, 'unavailable');
  });
  assert.deepEqual(outcome, { sent: 1, kept: 2, dropped: 2 });
  assert.deepEqual((await getKey('outbox'))!.map((e) => e.taskId), ['reseau', 'conflit']);
  assert.ok(!JSON.stringify(logs).includes('PF-'));
  assert.deepEqual(logs, []);
});
