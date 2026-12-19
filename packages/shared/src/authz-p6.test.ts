import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize, type Action } from './authz.js';
import type { ResourceRef, ResourceType } from './resource-ref.js';
import type { Role, Subject } from './subject.js';

// Jeu d'essai de P1-T077 : organisation A ; humains de chaque rôle avec MFA sauf mention ;
// agent de A, scopes calendar:read, contacts:read, forms:write ; approbation sur forms:write.
const ta = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
const user = (role: Role, mfa = true) =>
  ({ kind: 'user', id: 'u1', tenantId: ta, cell: 'c1', role, mfa }) as unknown as Subject;
const agent = ({ kind: 'agent', id: 'ag1', tenantId: ta, cell: 'c1', onBehalfOf: 'u1', runId: 'r1',
  scopes: ['calendar:read', 'contacts:read', 'forms:write'], approvalScopes: ['forms:write'], grants: [] }) as unknown as Subject;
const operator = (support: boolean) => ({ kind: 'operator', id: 'o1', cell: 'c1', mfa: true,
  ...(support ? { support: { tenantId: ta, approvalId: 'ap1', expiresAt: '2027-01-01T00:00:00Z' } } : {}) }) as unknown as Subject;
const res = (type: string): ResourceRef => ({ tenantId: ta, type, id: 'x1' }) as unknown as ResourceRef;
const reason = (s: Subject, a: Action, t: string) => authorize(s, a, res(t)).reason;

const ACTIONS: Action[] = ['read', 'write', 'delete', 'share', 'admin', 'approve', 'run', 'send', 'migrate'];
const ADMIN_TYPES: ResourceType[] = ['brick', 'api_key', 'webhook', 'invoice', 'hold', 'mail_domain', 'mailbox'];
const P6_TYPES: ResourceType[] = [...ADMIN_TYPES, 'event', 'contact', 'room', 'task', 'note', 'form', 'envelope', 'dashboard'];

test('domaine des types d\'agent', () => {
  assert.deepEqual(authorize(agent, 'read', res('event')), { allow: true, reason: 'ok', needsApproval: false });
  assert.equal(reason(agent, 'write', 'event'), 'forbidden.scope');
  assert.deepEqual(authorize(agent, 'read', res('contact')), { allow: true, reason: 'ok', needsApproval: false });
  assert.deepEqual(authorize(agent, 'write', res('form')), { allow: true, reason: 'ok', needsApproval: true });
  assert.equal(reason(agent, 'read', 'room'), 'forbidden.scope');
});

test("objets d'administration fermés aux agents", () => {
  for (const t of ADMIN_TYPES)
    for (const a of ACTIONS.filter((x) => x !== 'approve'))
      assert.equal(reason(agent, a, t), 'forbidden.role', `${a}:${t}`);
});

test('briques', () => {
  assert.equal(reason(user('member'), 'read', 'brick'), 'ok');
  assert.equal(reason(user('guest'), 'read', 'brick'), 'forbidden.role');
  assert.equal(reason(user('owner'), 'admin', 'brick'), 'ok');
  assert.equal(reason(user('owner', false), 'admin', 'brick'), 'auth.mfa_required');
  assert.equal(reason(user('admin'), 'admin', 'brick'), 'forbidden.role');
});

test("clés d'API", () => {
  for (const a of ['read', 'write', 'delete'] as const) assert.equal(reason(user('guest', false), a, 'api_key'), 'ok', a);
});

test('webhooks', () => {
  assert.equal(reason(user('admin', false), 'read', 'webhook'), 'ok');
  assert.equal(reason(user('admin', false), 'write', 'webhook'), 'auth.mfa_required');
  assert.equal(reason(user('member'), 'write', 'webhook'), 'forbidden.role');
  assert.equal(reason(user('admin', false), 'run', 'webhook'), 'ok');
});

test('factures, gel, courrier hébergé', () => {
  assert.equal(reason(user('admin'), 'read', 'invoice'), 'ok');
  assert.equal(reason(user('owner'), 'write', 'invoice'), 'ok');
  assert.equal(reason(user('admin'), 'write', 'invoice'), 'forbidden.role');
  assert.equal(reason(user('owner'), 'write', 'hold'), 'ok');
  assert.equal(reason(user('admin'), 'write', 'hold'), 'forbidden.role');
  assert.equal(reason(user('admin'), 'read', 'hold'), 'ok');
  assert.equal(reason(user('admin', false), 'write', 'mailbox'), 'auth.mfa_required');
  assert.equal(reason(user('member'), 'read', 'mailbox'), 'ok');
  assert.equal(reason(user('admin', false), 'run', 'mail_domain'), 'ok');
});

test('objets de membre', () => {
  for (const t of ['form', 'dashboard', 'envelope', 'event', 'contact'] as const)
    for (const a of ['read', 'write'] as const) {
      assert.equal(reason(user('member'), a, t), 'ok', `member ${a}:${t}`);
      assert.equal(reason(user('guest'), a, t), 'forbidden.role', `guest ${a}:${t}`);
    }
  assert.equal(reason(user('member'), 'delete', 'form'), 'forbidden.role');
  assert.equal(reason(user('admin'), 'delete', 'form'), 'ok');
  assert.equal(reason(user('admin'), 'share', 'form'), 'ok');
});

test('exploitant', () => {
  for (const t of P6_TYPES)
    for (const a of ACTIONS) {
      if (a !== 'approve') assert.equal(reason(operator(false), a, t), 'forbidden.role', `${a}:${t}`);
      if (a !== 'read' && a !== 'approve') assert.equal(reason(operator(true), a, t), 'forbidden.role', `support ${a}:${t}`);
    }
});

test('refus par défaut', () => {
  // Types sans interface humaine en version 1 (P6/B 0.3) : aucun rôle, aucune action.
  for (const role of ['owner', 'admin', 'member', 'guest'] as const)
    for (const t of ['room', 'task', 'note'] as const)
      for (const a of ACTIONS.filter((x) => x !== 'approve'))
        assert.equal(reason(user(role), a, t), 'forbidden.role', `${role} ${a}:${t}`);
  // Actions non prévues sur un type de P6, pour l'owner avec MFA.
  for (const [a, t] of [['migrate', 'brick'], ['send', 'form'], ['admin', 'event'], ['share', 'invoice'],
    ['run', 'dashboard'], ['delete', 'invoice'], ['admin', 'api_key']] as const)
    assert.equal(reason(user('owner'), a, t), 'forbidden.role', `${a}:${t}`);
  // Agent : partage et suppression jamais ouverts, même avec toutes les portées de P6.
  const all = { ...(agent as object), scopes: ['calendar:read', 'calendar:write', 'contacts:read', 'contacts:write',
    'chat:read', 'chat:write', 'tasks:read', 'tasks:write', 'notes:read', 'notes:write', 'forms:read', 'forms:write',
    'sign:read', 'sign:write', 'dashboard:read', 'dashboard:write', 'external:send'] } as unknown as Subject;
  for (const t of ['event', 'contact', 'room', 'task', 'note', 'form', 'envelope', 'dashboard'] as const) {
    assert.equal(reason(all, 'read', t), 'ok', `read:${t}`);
    for (const a of ['delete', 'share', 'admin', 'migrate', 'run'] as const) assert.equal(reason(all, a, t), 'forbidden.role', `${a}:${t}`);
  }
  // Type inconnu : refusé à tous.
  for (const s of [user('owner'), all])
    for (const a of ACTIONS.filter((x) => x !== 'approve')) assert.equal(reason(s, a, 'meeting'), 'forbidden.role', a);
});

test('envoi depuis une brique', () => {
  const sender = (scopes: string[]) => ({ ...(agent as object), scopes, approvalScopes: [] }) as unknown as Subject;
  // `chat:write` et `external:send` exigés ensemble ; approbation toujours (P6/B 4.1).
  assert.equal(reason(sender(['external:send']), 'send', 'room'), 'forbidden.scope');
  assert.equal(reason(sender(['chat:write']), 'send', 'room'), 'forbidden.scope');
  assert.deepEqual(authorize(sender(['chat:write', 'external:send']), 'send', res('room')), { allow: true, reason: 'ok', needsApproval: true });
  assert.deepEqual(authorize(sender(['sign:write', 'external:send']), 'send', res('envelope')), { allow: true, reason: 'ok', needsApproval: true });
  assert.deepEqual(authorize(sender(['calendar:write', 'external:send']), 'send', res('event')), { allow: true, reason: 'ok', needsApproval: true });
  // Aucun envoi pour les autres types de P6.
  for (const t of ['contact', 'task', 'note', 'form', 'dashboard'] as const)
    assert.equal(reason(sender(['contacts:write', 'tasks:write', 'notes:write', 'forms:write', 'dashboard:write', 'external:send']), 'send', t), 'forbidden.role', t);
});
