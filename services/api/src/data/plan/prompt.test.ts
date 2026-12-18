import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskSample } from './prompt.js';

test('maskSample remplace une valeur par sa forme', () => {
  assert.equal(maskSample('Sté El Amen 71234567'), 'Xxx Xx Xxxx 99999999');
  assert.equal(maskSample('شركة ٧١'), 'عععع 99');
  assert.equal(maskSample('F-2023/0112'), 'X-9999/9999');
});
