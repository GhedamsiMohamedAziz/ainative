import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImages, checkLicenses } from './check-licenses.js';

const digest = 'a'.repeat(64);
const allowlist = {
  licenses: ['MIT', 'Apache-2.0', 'SSPL-1.0', 'AGPL-3.0'],
  exceptions: [{ name: 'y', version: '2.0.0', reason: 'licence confirmée à la main' }],
  images: [`postgres:18@sha256:${digest}`],
};

test('licence inconnue refusée', () => {
  assert.deepEqual(checkLicenses([{ name: 'x', version: '1.0.0', license: 'SSPL-1.0' }], allowlist), { ok: false, offenders: ['x@1.0.0 SSPL-1.0'] });
  assert.deepEqual(checkLicenses([{ name: 'x', version: '1.0.0', license: 'MIT' }], allowlist), { ok: true, offenders: [] });
  assert.equal(checkLicenses([{ name: 'x', version: '1.0.0', license: 'Unknown' }], allowlist).ok, false);
  assert.equal(checkLicenses([{ name: 'x', version: '1.0.0', license: '(MIT OR GPL-3.0)' }], allowlist).ok, true);
  assert.equal(checkLicenses([{ name: 'y', version: '2.0.0', license: 'Unknown' }], allowlist).ok, true);
  assert.equal(checkLicenses([{ name: 'x', version: '1.0.0', license: 'AGPL-3.0' }], allowlist).ok, false);
  assert.equal(checkLicenses([{ name: '@aziz/shared', version: '0.0.0', license: 'AGPL-3.0' }], allowlist).ok, true);
});

test('image non épinglée refusée', () => {
  assert.equal(checkImages('image: postgres:18', allowlist).ok, false);
  assert.deepEqual(checkImages(`services:\n  db:\n    image: postgres:18@sha256:${digest}\n`, allowlist), { ok: true, offenders: [] });
  assert.equal(checkImages(`    image: redis:8@sha256:${digest}`, allowlist).ok, false);
});
