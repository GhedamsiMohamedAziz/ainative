import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SCOPES, scopesForRole, type Scope } from './scopes.js';

const BASE_MEMBER: Scope[] = [
  'files:read', 'files:write', 'data:read', 'data:write', 'web:read', 'web:write', 'mail:read', 'mail:write',
];
const P6_HUMAN: Scope[] = [
  'calendar:read', 'calendar:write', 'contacts:read', 'contacts:write',
  'forms:read', 'forms:write', 'dashboard:read', 'dashboard:write',
];

test('portées de P6', () => {
  for (const s of ['calendar:read', 'calendar:write', 'contacts:read', 'contacts:write', 'chat:read', 'chat:write',
    'tasks:read', 'tasks:write', 'notes:read', 'notes:write', 'forms:read', 'forms:write',
    'sign:read', 'sign:write', 'dashboard:read', 'dashboard:write'] as const) {
    assert.ok((ALL_SCOPES as readonly string[]).includes(s), s);
  }
  assert.equal(ALL_SCOPES.length, 27);
});

test('portées des humains : owner et admin', () => {
  for (const role of ['owner', 'admin'] as const) {
    const scopes = scopesForRole(role);
    assert.equal(scopes.length, 19);
    for (const s of [...BASE_MEMBER, 'files:delete', 'data:delete', 'external:send', ...P6_HUMAN] as const) {
      assert.ok(scopes.includes(s), s);
    }
  }
});

test('portées des humains : member', () => {
  assert.deepEqual(scopesForRole('member'), [...BASE_MEMBER, ...P6_HUMAN]);
});

test('portées des humains : guest', () => {
  assert.deepEqual(scopesForRole('guest'), ['files:read']);
});

test('portées des humains : aucune chat, tasks, notes, sign', () => {
  for (const role of ['owner', 'admin', 'member', 'guest'] as const) {
    assert.ok(scopesForRole(role).every((s) => !/^(chat|tasks|notes|sign):/.test(s)), role);
  }
});
