import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authorize, type Action } from './authz.js';
import type { ResourceRef, ResourceType } from './resource-ref.js';
import type { Role, Subject } from './subject.js';

const ta = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
const tb = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c22';

const user = (role: Role, mfa = true, tenantId = ta) =>
  ({ kind: 'user', id: 'u1', tenantId, cell: 'c1', role, mfa }) as unknown as Subject;
// Le type `Subject` de l'exploitant ne porte pas `mfa` : authorize lit un champ facultatif, absent = sans MFA.
const operator = (opts: { mfa?: boolean; support?: string } = {}) =>
  ({ kind: 'operator', id: 'o1', cell: 'c1', mfa: opts.mfa ?? true,
     ...(opts.support ? { support: { tenantId: opts.support, approvalId: 'ap1', expiresAt: '2027-01-01T00:00:00Z' } } : {}) }) as unknown as Subject;
const res = (type: ResourceType, tenantId = ta): ResourceRef => ({ tenantId, type, id: 'x1' }) as unknown as ResourceRef;

const reason = (s: Subject, a: Action, t: ResourceType, tenantId = ta) => authorize(s, a, res(t, tenantId)).reason;
const ALLOW = { allow: true, reason: 'ok', needsApproval: false };

test('autre organisation', () => {
  const actions: Action[] = ['read', 'write', 'delete', 'share', 'admin', 'approve', 'run', 'send', 'migrate'];
  const types: ResourceType[] = ['tenant', 'member', 'settings', 'file', 'run', 'approval', 'notification', 'table'];
  for (const role of ['owner', 'admin', 'member', 'guest'] as const)
    for (const a of actions)
      for (const t of types)
        assert.deepEqual(authorize(user(role), a, res(t, tb)),
          { allow: false, reason: 'forbidden.cross_tenant', needsApproval: false }, `${role} ${a}:${t}`);
  const sys = { kind: 'system', cell: 'c1', reason: 'purge_daily', tenantId: ta } as unknown as Subject;
  assert.equal(reason(sys, 'read', 'run', tb), 'forbidden.cross_tenant');
  assert.equal(reason(sys, 'read', 'run'), 'ok');
});

test('inviter un membre', () => {
  assert.deepEqual(authorize(user('owner'), 'admin', res('member')), ALLOW);
  assert.deepEqual(authorize(user('admin'), 'admin', res('member')), ALLOW);
  assert.equal(reason(user('admin'), 'admin', 'invitation'), 'ok');
  assert.equal(reason(user('member'), 'admin', 'member'), 'forbidden.role');
  assert.equal(reason(user('guest'), 'admin', 'member'), 'forbidden.role');
  assert.equal(reason(user('member'), 'admin', 'invitation'), 'forbidden.role');
  assert.equal(reason(user('admin', false), 'admin', 'member'), 'auth.mfa_required');
  assert.equal(reason(user('owner', false), 'admin', 'invitation'), 'auth.mfa_required');
});

test('réglages', () => {
  for (const a of ['read', 'write'] as const) {
    assert.equal(reason(user('owner'), a, 'settings'), 'ok');
    assert.equal(reason(user('admin'), a, 'settings'), 'ok');
    assert.equal(reason(user('member'), a, 'settings'), 'forbidden.role');
    assert.equal(reason(user('guest'), a, 'settings'), 'forbidden.role');
    assert.equal(reason(user('admin', false), a, 'settings'), 'auth.mfa_required');
    assert.equal(reason(operator({ support: ta }), a, 'settings'), 'forbidden.role');
  }
});

test('politique IA', () => {
  assert.equal(reason(user('owner'), 'admin', 'settings'), 'ok');
  assert.equal(reason(user('admin'), 'admin', 'settings'), 'forbidden.role');
  assert.equal(reason(user('member'), 'admin', 'settings'), 'forbidden.role');
  assert.equal(reason(user('owner', false), 'admin', 'settings'), 'auth.mfa_required');
});

test('audit et usage', () => {
  assert.equal(reason(user('owner'), 'read', 'tenant'), 'ok');
  assert.equal(reason(user('admin', false), 'read', 'tenant'), 'ok');
  assert.equal(reason(user('member'), 'read', 'tenant'), 'forbidden.role');
  assert.equal(reason(user('guest'), 'read', 'tenant'), 'forbidden.role');
  assert.equal(reason(operator(), 'read', 'tenant'), 'forbidden.role');
  assert.deepEqual(authorize(operator({ support: ta }), 'read', res('tenant')), ALLOW);
  assert.equal(reason(operator({ support: ta }), 'write', 'tenant'), 'forbidden.role');
  assert.equal(reason(operator({ support: tb }), 'read', 'tenant'), 'forbidden.role');
});

test('décider une approbation', () => {
  for (const role of ['owner', 'admin', 'member'] as const)
    assert.equal(reason(user(role, false), 'approve', 'approval'), 'ok');
  assert.equal(reason(user('guest'), 'approve', 'approval'), 'forbidden.role');
  assert.equal(reason(operator(), 'approve', 'approval'), 'forbidden.agent_cannot_approve');
  assert.equal(reason(operator({ support: ta }), 'approve', 'approval'), 'forbidden.agent_cannot_approve');
  const sys = { kind: 'system', cell: 'c1', reason: 'purge_daily', tenantId: ta } as unknown as Subject;
  assert.equal(reason(sys, 'approve', 'approval'), 'forbidden.agent_cannot_approve');
});

test('organisation', () => {
  assert.deepEqual(authorize(operator(), 'admin', res('tenant')), ALLOW);
  assert.equal(reason(operator(), 'admin', 'tenant', tb), 'ok');
  assert.equal(reason(operator({ mfa: false }), 'admin', 'tenant'), 'auth.mfa_required');
  assert.equal(reason({ kind: 'operator', id: 'o1', cell: 'c1' } as unknown as Subject, 'admin', 'tenant'), 'auth.mfa_required');
  for (const role of ['owner', 'admin', 'member', 'guest'] as const)
    assert.equal(reason(user(role), 'admin', 'tenant'), 'forbidden.role');
});

test('export', () => {
  assert.equal(reason(user('owner'), 'share', 'tenant'), 'ok');
  assert.equal(reason(user('owner', false), 'share', 'tenant'), 'auth.mfa_required');
  assert.equal(reason(user('admin'), 'share', 'tenant'), 'forbidden.role');
  assert.equal(reason(user('member'), 'share', 'tenant'), 'forbidden.role');
  assert.equal(reason(operator(), 'share', 'tenant'), 'forbidden.role');
});

test('pureté', () => {
  const first = authorize(user('admin'), 'admin', res('member'));
  for (let i = 0; i < 1000; i++) assert.deepEqual(authorize(user('admin'), 'admin', res('member')), first);
  const source = readFileSync(new URL('./authz.ts', import.meta.url), 'utf8');
  const imports = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');
  for (const spec of imports) assert.match(spec, /^\.\/[a-z-]+\.js$/, spec);
});

test('exécutions, notifications, accès support', () => {
  // Voir une exécution et sa trace : « les siennes » pour member est filtré par la route.
  assert.equal(reason(user('member'), 'read', 'run'), 'ok');
  assert.equal(reason(user('guest'), 'read', 'run'), 'forbidden.role');
  assert.equal(reason(operator(), 'read', 'run'), 'forbidden.role');
  assert.equal(reason(operator({ support: ta }), 'read', 'run'), 'ok');
  // Lancer, annuler une exécution d'agent.
  assert.equal(reason(user('admin'), 'run', 'agent'), 'ok');
  assert.equal(reason(user('member'), 'run', 'agent'), 'forbidden.role');
  assert.equal(reason(operator({ support: ta }), 'run', 'agent'), 'forbidden.role');
  // Lire et marquer ses notifications.
  assert.equal(reason(user('member'), 'read', 'notification'), 'ok');
  assert.equal(reason(user('member'), 'write', 'notification'), 'ok');
  assert.equal(reason(user('guest'), 'read', 'notification'), 'forbidden.role');
  assert.equal(reason(operator({ support: ta }), 'read', 'notification'), 'forbidden.role');
  // Accorder un accès support : l'exploitant le demande, l'owner le décide (désignation vérifiée par la route).
  assert.equal(reason(operator(), 'write', 'approval'), 'ok');
  assert.equal(reason(user('owner'), 'write', 'approval'), 'forbidden.role');
  assert.equal(reason(user('owner'), 'approve', 'approval'), 'ok');
  // Action absente de la table : refus.
  assert.equal(reason(user('owner'), 'send', 'notification'), 'forbidden.role');
  // Migration : approbation obligatoire.
  assert.deepEqual(authorize(user('admin'), 'migrate', res('migration')), { allow: true, reason: 'ok', needsApproval: true });
  assert.equal(reason(user('member'), 'migrate', 'migration'), 'forbidden.role');
});
