import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from './main.js';

test('commande inconnue', async () => {
  assert.equal(await main(['node', 'main.js', 'serve']), 1);
});
