import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERRORS, AzizError, toApiError } from './errors.js';

test('liste fermée de 46 codes', () => {
  assert.equal(Object.keys(ERRORS).length, 46);
  assert.deepEqual(ERRORS['forbidden.cross_tenant'], { status: 404, retryable: false });
  assert.deepEqual(ERRORS['auth.token_expired'], { status: 401, retryable: true });
  assert.equal(ERRORS['approval.expired']?.status, 410);
});

test('AzizError refuse un code inconnu', () => {
  assert.throws(() => new AzizError('foo.bar'), TypeError);
});

test("toApiError d'une AzizError", () => {
  assert.deepEqual(toApiError(new AzizError('approval.expired', { approvalId: 'x' })), {
    code: 'approval.expired', messageKey: 'errors.approval.expired', retryable: false, approvalId: 'x',
  });
});

test("toApiError d'une exception inconnue", () => {
  const r = toApiError(new Error('boom'), 'req-1');
  assert.equal(r.code, 'internal');
  assert.equal(r.retryable, true);
  assert.equal(r.details?.requestId, 'req-1');
  assert.ok(!JSON.stringify(r).includes('boom'));
});
