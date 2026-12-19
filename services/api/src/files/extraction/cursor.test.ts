import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCursor, encodeCursor } from './cursor.js';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url');

test('curseur aller-retour', () => {
  const c = { etag: '"9c04aa"', offset: 20000 };
  const s = encodeCursor(c);
  assert.match(s, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeCursor(s), c);
});

test('curseur illisible', () => {
  assert.equal(decodeCursor('%%%'), null);
  assert.equal(decodeCursor(b64('{"etag":1}')), null);
  assert.equal(decodeCursor(b64('{"etag":"x","offset":-1}')), null);
});
