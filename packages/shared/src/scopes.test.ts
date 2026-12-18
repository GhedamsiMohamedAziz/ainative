import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopesForRole } from './scopes.js';

test('scopesForRole owner et admin', () => {
  for (const role of ['owner', 'admin'] as const) {
    const scopes = scopesForRole(role);
    assert.equal(scopes.length, 11);
    assert.ok(scopes.includes('external:send'));
  }
});

test('scopesForRole member', () => {
  assert.deepEqual(scopesForRole('member'), [
    'files:read', 'files:write', 'data:read', 'data:write', 'web:read', 'web:write', 'mail:read', 'mail:write',
  ]);
});

test('scopesForRole guest', () => {
  assert.deepEqual(scopesForRole('guest'), ['files:read']);
});
