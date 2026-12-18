import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexOf, isUuid } from './ids.js';

const UUID = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';

test('isUuid accepte un UUID minuscule', () => {
  assert.equal(isUuid(UUID), true);
});

test('isUuid refuse majuscules et formes voisines', () => {
  for (const v of ['0193F2A1-7C3E-7B1A-9F0E-2D4C6A8B0C11', '0193f2a17c3e7b1a9f0e2d4c6a8b0c11', '']) {
    assert.equal(isUuid(v), false, v);
  }
});

test('hexOf retire les tirets', () => {
  assert.equal(hexOf(UUID), '0193f2a17c3e7b1a9f0e2d4c6a8b0c11');
});

test('hexOf refuse une valeur non UUID', () => {
  assert.throws(() => hexOf('societe-pilote'), TypeError);
});
