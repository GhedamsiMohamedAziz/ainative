import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson } from './canonical-json.js';
import { AzizError } from './errors.js';

test('canonicalJson trie les clés à toute profondeur', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [2, 1], c: null } }), '{"a":{"c":null,"d":[2,1]},"b":1}');
});

test('canonicalJson normalise les nombres', () => {
  assert.equal(canonicalJson({ x: 1.0, y: -0 }), '{"x":1,"y":0}');
});

test("canonicalJson refuse l'inexprimable", () => {
  for (const v of [undefined, NaN, Infinity, () => 1, 1n]) {
    assert.throws(() => canonicalJson({ v }), (e: unknown) => e instanceof AzizError && e.code === 'validation.invalid');
  }
});
