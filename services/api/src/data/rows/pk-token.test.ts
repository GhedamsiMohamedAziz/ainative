import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AzizError } from '@aziz/shared';
import { decodePk, encodePk } from './pk-token.js';

const invalid = (e: unknown): boolean => e instanceof AzizError && e.code === 'validation.invalid';
const tok = (v: unknown): string => Buffer.from(JSON.stringify(v)).toString('base64url');

test('pk-token', () => {
  assert.equal(encodePk({ id: 412 }), 'eyJpZCI6NDEyfQ');
  assert.equal(encodePk({ id: 4120 }), 'eyJpZCI6NDEyMH0');
  assert.equal(encodePk({ b: 'x', a: 1 }), encodePk({ a: 1, b: 'x' }));
  assert.deepEqual(decodePk('eyJpZCI6NDEyfQ'), { id: 412 });
  assert.deepEqual(decodePk(encodePk({ numero: 'F-2026/0311', annee: 2026 })), { annee: 2026, numero: 'F-2026/0311' });
  for (const bad of ['%%%', '', 'eyJpZCI6', tok([1]), tok(null), tok(42), tok({}), tok({ a: 1, b: 2, c: 3, d: 4, e: 5 }),
    tok({ id: true }), tok({ id: null }), tok({ id: { x: 1 } }), tok({ id: 'x'.repeat(201) })]) {
    assert.throws(() => decodePk(bad), invalid, bad);
  }
  assert.deepEqual(decodePk(tok({ id: 'x'.repeat(200) })), { id: 'x'.repeat(200) });
});
