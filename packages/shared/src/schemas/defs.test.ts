import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defs } from './defs.js';

test('defs.slug', () => {
  const slug = new RegExp(defs.slug.pattern);
  assert.ok(slug.test('societe-pilote'));
  for (const s of ['Ab', '-ab', 'a']) assert.ok(!slug.test(s), s);
  assert.ok(new RegExp(defs.uuid.pattern).test('0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11'));
});
