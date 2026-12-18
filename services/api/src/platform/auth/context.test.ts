import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { currentContext, runInContext } from './context.js';

test('contexte lu dans la fonction et ses suites asynchrones', async () => {
  const ctx = { requestId: 'r-1', via: 'api' } as const;
  const seen = await runInContext(ctx, async () => { await setImmediate(); return currentContext(); });
  assert.equal(seen, ctx);
  assert.equal(currentContext(), undefined);
});

test('contextes concurrents isolés', async () => {
  const read = (id: string) => runInContext({ requestId: id, via: 'api' }, async () => {
    await setImmediate();
    return currentContext()?.requestId;
  });
  assert.deepEqual(await Promise.all([read('a'), read('b')]), ['a', 'b']);
});
