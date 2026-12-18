import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize, type Action, type AuthzContext } from './authz.js';
import type { ResourceRef, ResourceType } from './resource-ref.js';
import type { Grant, Subject } from './subject.js';
import type { Scope } from './scopes.js';

const ta = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
const tb = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c22';

const agent = (opts: { scopes?: Scope[]; approvalScopes?: Scope[]; grants?: Grant[] } = {}) =>
  ({ kind: 'agent', id: 'ag1', tenantId: ta, cell: 'c1', onBehalfOf: 'u1', runId: 'r1',
     scopes: opts.scopes ?? ['files:read', 'data:read', 'data:write', 'external:send'],
     approvalScopes: opts.approvalScopes ?? ['data:write', 'external:send'],
     grants: opts.grants ?? [{ resourceType: 'table', resourceId: 'factures', actions: ['read', 'write'] }] }) as unknown as Subject;
const res = (type: ResourceType, id = 'x1', extra: Partial<ResourceRef> = {}): ResourceRef =>
  ({ tenantId: ta, type, id, ...extra }) as unknown as ResourceRef;
const reason = (s: Subject, a: Action, r: ResourceRef, ctx?: AuthzContext) => authorize(s, a, r, ctx).reason;
const allow = (needsApproval: boolean) => ({ allow: true, reason: 'ok', needsApproval });

test('portée absente', () => {
  assert.deepEqual(authorize(agent(), 'write', res('file', 'oc-1')),
    { allow: false, reason: 'forbidden.scope', needsApproval: false });
  assert.equal(reason(agent(), 'delete', res('folder')), 'forbidden.scope');
  assert.equal(reason(agent(), 'read', res('mail')), 'forbidden.scope');
  // Partage interne : aucune portée ne le donne à un agent.
  assert.equal(reason(agent(), 'share', res('file', 'oc-1')), 'forbidden.scope');
  // Puits externe : `external:send` exigé en plus de la portée du domaine.
  assert.equal(reason(agent({ scopes: ['files:read'] }), 'read', res('file', 'oc-1'), { sink: 'external' }), 'forbidden.scope');
  // Autre organisation : refus avant tout.
  assert.equal(reason(agent(), 'read', { ...res('file', 'oc-1'), tenantId: tb } as ResourceRef), 'forbidden.cross_tenant');
});

test('fichier : portée seule, OpenCloud juge le reste', () => {
  assert.deepEqual(authorize(agent(), 'read', res('file', 'oc-1')), allow(false));
  assert.deepEqual(authorize(agent(), 'read', res('folder', 'oc-2')), allow(false));
  assert.deepEqual(authorize(agent({ scopes: ['files:write'] }), 'write', res('file', 'oc-1')), allow(false));
  assert.deepEqual(authorize(agent({ scopes: ['files:delete'], approvalScopes: ['files:delete'] }), 'delete', res('file', 'oc-1')), allow(true));
  // Partage hors organisation : `external:send`.
  assert.deepEqual(authorize(agent(), 'share', res('file', 'oc-1'), { sink: 'external' }), allow(true));
});

test('table hors octroi', () => {
  assert.equal(reason(agent(), 'read', res('table', 'clients')), 'forbidden.grant');
  assert.deepEqual(authorize(agent(), 'read', res('table', 'factures')), allow(false));
  // Lignes : `id` = nom de table, même octroi.
  assert.equal(reason(agent(), 'read', res('row', 'clients')), 'forbidden.grant');
  assert.deepEqual(authorize(agent(), 'read', res('row', 'factures')), allow(false));
  // Octroi sans l'action demandée.
  const reader = agent({ scopes: ['data:delete'], approvalScopes: ['data:delete'] });
  assert.equal(reason(reader, 'delete', res('row', 'factures')), 'forbidden.grant');
  // Octroi d'un autre type de ressource.
  const fileGrant = agent({ grants: [{ resourceType: 'file', resourceId: 'factures', actions: ['read'] }] });
  assert.equal(reason(fileGrant, 'read', res('table', 'factures')), 'forbidden.grant');
});

test('portée soumise à approbation', () => {
  assert.deepEqual(authorize(agent(), 'write', res('table', 'factures')), allow(true));
  // Écrire des lignes : A dans la matrice, même si l'owner a retiré `data:write` des approbations.
  assert.deepEqual(authorize(agent({ approvalScopes: [] }), 'write', res('row', 'factures')), allow(true));
  assert.deepEqual(authorize(agent({ approvalScopes: [] }), 'migrate', res('migration')), allow(true));
  assert.deepEqual(authorize(agent({ approvalScopes: [] }), 'write', res('plan')), allow(false));
  assert.deepEqual(authorize(agent(), 'write', res('plan')), allow(true));
});

test('site hors octroi', () => {
  const web = (grants: Grant[]) => agent({ scopes: ['web:read'], approvalScopes: [], grants });
  const page = res('web', 'https://x.example', { sub: { kind: 'web', url: 'https://x.example/p' } });
  assert.equal(reason(web([]), 'read', page), 'forbidden.grant');
  assert.equal(reason(web([{ resourceType: 'site', resourceId: 'https://y.example', actions: ['read'] }]), 'read', page), 'forbidden.grant');
  assert.equal(reason(web([{ resourceType: 'site', resourceId: 'https://x.example', actions: ['write'] }]), 'read', page), 'forbidden.grant');
  assert.deepEqual(authorize(web([{ resourceType: 'site', resourceId: 'https://x.example', actions: ['read'] }]), 'read', page), allow(false));
  // L'origine vient de `sub.url` quand elle est donnée : un `id` complaisant ne suffit pas.
  const forged = res('web', 'https://x.example', { sub: { kind: 'web', url: 'https://evil.example/p' } });
  assert.equal(reason(web([{ resourceType: 'site', resourceId: 'https://x.example', actions: ['read'] }]), 'read', forged), 'forbidden.grant');
  // Sans `sub`, origine de `id` ; adresse illisible : refus.
  assert.deepEqual(authorize(web([{ resourceType: 'site', resourceId: 'https://x.example', actions: ['read'] }]), 'read', res('web', 'https://x.example')), allow(false));
  assert.equal(reason(web([{ resourceType: 'site', resourceId: 'https://x.example', actions: ['read'] }]), 'read', res('web', 'pas une adresse')), 'forbidden.grant');
  // Sans `web:read` : la portée d'abord.
  assert.equal(reason(agent(), 'read', page), 'forbidden.scope');
});

test('règle des trois', () => {
  const sender = agent({ approvalScopes: ['data:write'] });
  const both = { sink: 'external', taint: { private: true, untrusted: true } } as const;
  assert.deepEqual(authorize(sender, 'send', res('mail'), both), allow(true));
  assert.deepEqual(authorize(sender, 'send', res('mail'), { sink: 'external', taint: { private: true, untrusted: false } }), allow(false));
  assert.deepEqual(authorize(sender, 'send', res('mail'), { sink: 'external', taint: { private: false, untrusted: true } }), allow(false));
  // Les deux teintes sans puits externe : pas d'approbation.
  assert.deepEqual(authorize(sender, 'read', res('file', 'oc-1'), { sink: 'internal', taint: { private: true, untrusted: true } }), allow(false));
  // `send` exige `external:send`.
  assert.equal(reason(agent({ scopes: ['files:read'] }), 'send', res('mail'), both), 'forbidden.scope');
});

test('approbation forcée', () => {
  assert.deepEqual(authorize(agent(), 'read', res('table', 'factures'), { alwaysApprove: true }), allow(true));
  assert.deepEqual(authorize(agent(), 'read', res('file', 'oc-1'), { alwaysApprove: true }), allow(true));
  // Humain : seule l'approbation forcée joue (B.2.3, règle 3).
  const user = { kind: 'user', id: 'u1', tenantId: ta, cell: 'c1', role: 'member', mfa: true } as unknown as Subject;
  assert.deepEqual(authorize(user, 'read', res('file', 'oc-1'), { alwaysApprove: true }), allow(true));
  assert.deepEqual(authorize(user, 'share', res('file', 'oc-1'), { sink: 'external', taint: { private: true, untrusted: true } }), allow(false));
});

test("un agent n'approuve jamais", () => {
  assert.deepEqual(authorize(agent(), 'approve', res('approval')),
    { allow: false, reason: 'forbidden.agent_cannot_approve', needsApproval: false });
});

test("action d'administration refusée", () => {
  assert.equal(reason(agent(), 'admin', res('member')), 'forbidden.role');
  assert.equal(reason(agent(), 'read', res('tenant')), 'forbidden.role');
  // Colonne « Agent » de la matrice 6.3 : ✖ partout hors portées.
  const all = agent({ scopes: ['files:read', 'files:write', 'files:delete', 'data:read', 'data:write', 'data:delete',
    'web:read', 'web:write', 'mail:read', 'mail:write', 'external:send'] });
  const denied: [Action, ResourceType][] = [
    ['admin', 'invitation'], ['read', 'settings'], ['write', 'settings'], ['admin', 'settings'], ['read', 'approval'],
    ['write', 'approval'], ['run', 'space'], ['write', 'source'], ['delete', 'migration'], ['admin', 'table'],
    ['admin', 'agent'], ['write', 'trigger'], ['run', 'agent'], ['read', 'run'], ['write', 'run'],
    ['read', 'notification'], ['write', 'notification'], ['write', 'skill'], ['run', 'browser_task'],
    ['write', 'mail'], ['admin', 'tenant'], ['share', 'tenant'], ['read', 'recording'],
  ];
  for (const [a, t] of denied) assert.equal(reason(all, a, res(t, 'factures')), 'forbidden.role', `${a}:${t}`);
  // Lignes ouvertes aux agents par la matrice et 6.2.
  assert.equal(reason(all, 'read', res('skill')), 'ok');
  assert.equal(reason(all, 'read', res('browser_task')), 'ok');
  assert.equal(reason(all, 'write', res('browser_task')), 'ok');
  assert.equal(reason(all, 'read', res('mail')), 'ok');
  assert.equal(reason(all, 'run', res('plan')), 'ok');
  assert.equal(reason(all, 'write', res('change_set')), 'ok');
});
