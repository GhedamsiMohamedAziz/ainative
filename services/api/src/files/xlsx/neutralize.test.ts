import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neutralize } from './neutralize.js';

test('neutralisation', () => {
  assert.equal(neutralize('=1+1'), "'=1+1");
  assert.equal(neutralize('+33'), "'+33");
  assert.equal(neutralize('-2'), "'-2");
  assert.equal(neutralize('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(neutralize('1=1'), '1=1');
  assert.equal(neutralize(''), '');
});
