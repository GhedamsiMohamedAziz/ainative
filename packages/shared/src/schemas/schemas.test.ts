import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ajv } from 'ajv';
import { tenantSettingsSchema, tenantSettingsPatchSchema } from './tenant-settings.js';
import { approvalDecisionSchema, approvalRequestSchema } from './approval.js';
import { queuePayloadSchemas } from './queue.js';
import { AUDIT_DETAIL_KEYS } from './audit-detail.js';

// Formats de test seulement : en service, ceux du validateur de Fastify (B.1.2).
const ajv = new Ajv({ strict: true, allowUnionTypes: true,
  formats: { email: /^[^@\s]+@[^@\s]+$/, 'date-time': (s: string) => !Number.isNaN(Date.parse(s)) } });
const compile = (schema: object) => ajv.compile(schema);

const settings = { locale: 'fr', aiPolicy: 'local-only', settings: {
  ai: { endpointId: 'local-1', model: 'modele-local', contextWindow: 32768, supportsTools: true, supportsVision: false, monthlyTokenCap: 100000000 },
  sharing: { external: 'forbidden', publicLinks: 'forbidden' }, extension: { allowedOrigins: [], pollSeconds: 30 },
  approvals: { expiryHours: 72, browserTaskExpiryHours: 48 }, quotas: { storageBytes: 107374182400, monthlyAgentSteps: 20000 },
  retention: { stepPayloadDays: 30, rowHistoryDays: 30, recordingDays: 30, rawZoneDays: 7 } } };

test('réglages complets', () => {
  const valid = compile(tenantSettingsSchema);
  assert.ok(valid(settings), JSON.stringify(valid.errors));
  const s = structuredClone(settings);
  s.settings.extension.pollSeconds = 60;
  assert.equal(valid(s), false);
  assert.equal(valid({ ...settings, settings: { ...settings.settings, foo: 1 } }), false);
});

test('mise à jour partielle', () => {
  const valid = compile(tenantSettingsPatchSchema);
  assert.ok(valid({ settings: { approvals: { expiryHours: 48 }, extension: { allowedOrigins: ['https://portail.fournisseur.example'] } } }), JSON.stringify(valid.errors));
  assert.equal(valid({}), false);
  assert.equal(valid({ settings: { quotas: { storageBytes: 1 } } }), false);
  assert.equal(valid({ settings: { extension: { allowedOrigins: ['http://x.example'] } } }), false);
});

test('décision', () => {
  const valid = compile(approvalDecisionSchema);
  assert.ok(valid({ decision: 'approve' }));
  assert.equal(valid({ decision: 'ok' }), false);
  assert.equal(valid({ decision: 'reject', reason: 'x'.repeat(501) }), false);
  const request = compile(approvalRequestSchema);
  const tenantId = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
  const ok = { kind: 'tool_call', requestedBy: { kind: 'agent', id: 'assistant-facturation' }, tool: 'data.write_rows', args: { table: 'factures' },
    resource: { tenantId, type: 'table', id: 'factures' }, summaryKey: 'approvals.summary.write_rows', summaryParams: { rows: 3 },
    approvers: { role: 'admin' }, sensitive: false, expiresAt: '2027-03-05T08:00:00.000Z', idempotencyKey: 'k1' };
  assert.ok(request(ok), JSON.stringify(request.errors));
  assert.equal(request({ ...ok, approvers: { role: 'member' } }), false);
  assert.equal(request({ ...ok, argsDigest: 'x' }), false);
});

test('charges utiles', () => {
  const tenantId = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
  const runId = '0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b';
  assert.deepEqual(Object.keys(queuePayloadSchemas).sort(), ['agent.trigger', 'approval.expire', 'audit.anchor', 'files.poll_changes',
    'notify.email', 'provision.tenant', 'purge.daily', 'run.step']);
  const provision = compile(queuePayloadSchemas['provision.tenant']);
  assert.ok(provision({ tenantId, cell: 'c1', runId, op: 'create' }), JSON.stringify(provision.errors));
  assert.ok(compile(queuePayloadSchemas['purge.daily'])({ tenantId: null, cell: 'c1' }));
  const email = compile(queuePayloadSchemas['notify.email']);
  assert.ok(email({ tenantId, cell: 'c1', invitationId: runId }));
  assert.equal(email({ tenantId, cell: 'c1', invitationId: runId, notificationId: runId }), false);
  assert.equal(email({ tenantId, cell: 'c1' }), false);
  for (const schema of Object.values(queuePayloadSchemas)) compile(schema);
});

test("clés d'audit", () => {
  assert.deepEqual(AUDIT_DETAIL_KEYS['member.role_changed'], ['role', 'previousRole']);
  for (const action of ['auth.token_rejected', 'tenant.created', 'tenant.provisioned', 'tenant.suspended', 'tenant.deleted', 'tenant.exported',
    'member.invited', 'member.joined', 'member.role_changed', 'member.removed', 'invitation.revoked', 'settings.updated', 'ai_policy.changed',
    'secret.rotated', 'support_access.requested', 'support_access.granted', 'support_access.used', 'approval.requested', 'approval.decided',
    'approval.expired', 'run.started', 'run.finished', 'run.cancelled', 'tool.called', 'tool.denied']) {
    assert.ok(AUDIT_DETAIL_KEYS[action], action);
  }
  for (const action of ['trigger.created', 'trigger.updated', 'trigger.deleted', 'trigger.fired']) {
    assert.deepEqual(AUDIT_DETAIL_KEYS[action], ['kind', 'cron', 'tz']);
  }
});
