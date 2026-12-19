// Stockage typé de l'extension (A-7.4) : P4-T042.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { getKey, removeKey, setKey, STORAGE_ZONES } from '../src/lib/storage.js';
import { installFakeChrome, uninstallFakeChrome, type FakeChrome } from './fake-chrome.js';

let fake: FakeChrome;
beforeEach(() => { fake = installFakeChrome(); });
afterEach(uninstallFakeChrome);

test('zones fixées', async () => {
  assert.equal(Object.keys(STORAGE_ZONES).length, 9);
  await setKey('tokens', { accessToken: 'a', refreshToken: 'r', expiresAt: 1 });
  assert.deepEqual(fake.storage.session.writes, ['tokens']);
  assert.deepEqual(fake.storage.local.writes, []);
  assert.deepEqual(await getKey('tokens'), { accessToken: 'a', refreshToken: 'r', expiresAt: 1 });

  await setKey('outbox', []);
  assert.deepEqual(fake.storage.local.writes, ['outbox']);
  assert.equal(fake.storage.session.data.has('outbox'), false);

  await removeKey('tokens');
  assert.equal(await getKey('tokens'), undefined);

  await assert.rejects(setKey('motDePasse' as 'tokens', {} as never), /unknown_key/);
  await assert.rejects(getKey('motDePasse' as 'tokens'), /unknown_key/);
  for (const k of ['cellHost', 'tenantId', 'outbox']) assert.equal(STORAGE_ZONES[k as keyof typeof STORAGE_ZONES], 'local');
});
