import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirOf, formatDate, formatNumber } from './i18n.js';

test("sens d'écriture", () => {
  assert.equal(dirOf('ar'), 'rtl');
  assert.equal(dirOf('fr'), 'ltr');
  assert.equal(dirOf('en'), 'ltr');
});

test('chiffres latins', () => {
  const n = formatNumber('ar', 1234.5);
  assert.doesNotMatch(n, /[٠-٩۰-۹]/);
  assert.equal(n.replace(/\D/g, ''), '12345');
  const d = formatDate('ar', new Date('2027-03-02T07:15:00Z'));
  assert.match(d, /2027/);
  assert.doesNotMatch(d, /[٠-٩۰-۹]/);
});
