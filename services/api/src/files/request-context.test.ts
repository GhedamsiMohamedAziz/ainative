import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { callerBearer, currentOnDelta, withRequestContext } from './request-context.js';

test('jeton visible dans le contexte seulement', async () => {
  const lu = await withRequestContext({ bearer: 'b1' }, async () => callerBearer());
  assert.equal(lu, 'b1');
  assert.equal(callerBearer(), undefined);
});

test('contextes concurrents étanches', async () => {
  const lire = (bearer: string) => withRequestContext({ bearer }, async () => {
    await setTimeout(5);
    return callerBearer();
  });
  assert.deepEqual(await Promise.all([lire('a'), lire('b')]), ['a', 'b']);
});

test('onDelta transmis', async () => {
  const recus: string[] = [];
  const onDelta = (text: string) => { recus.push(text); };
  await withRequestContext({ onDelta }, async () => {
    const f = currentOnDelta();
    assert.equal(f, onDelta);
    f?.('x');
  });
  assert.deepEqual(recus, ['x']);
  assert.equal(currentOnDelta(), undefined);
});
