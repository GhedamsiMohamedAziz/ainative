import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actorOf, type Subject } from './subject.js';

test('actorOf agent porte le mandant', () => {
  const agent = {
    kind: 'agent', id: 'a1', tenantId: 't1', cell: 'c1', scopes: [], approvalScopes: [],
    grants: [], onBehalfOf: 'u1', runId: 'r1',
  } as unknown as Subject;
  assert.deepEqual(actorOf(agent), { kind: 'agent', id: 'a1', onBehalfOf: 'u1' });
});

test('actorOf système et exploitant', () => {
  assert.deepEqual(actorOf({ kind: 'system', cell: 'c1', reason: 'purge_daily' } as unknown as Subject),
    { kind: 'system', id: 'purge_daily' });
  assert.deepEqual(actorOf({ kind: 'operator', id: 'o1', cell: 'c1' } as unknown as Subject),
    { kind: 'operator', id: 'o1' });
});
