import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SCOPES } from './scopes.js';
import { TOOL_SERVERS } from './tools.js';
import { RESOURCE_TYPES } from './resource-ref.js';
import { RUN_KINDS } from './runs.js';
import { NOTIFICATION_TYPES } from './notifications.js';

const has = (list: readonly string[], values: readonly string[]) => {
  for (const v of values) assert.ok(list.includes(v), v);
};

test('valeurs présentes (P6/B 0.1)', () => {
  has(TOOL_SERVERS, ['calendar', 'contacts', 'chat', 'tasks', 'notes', 'forms', 'sign', 'dashboard']);
  assert.equal(TOOL_SERVERS.length, 13);
  has(RESOURCE_TYPES, ['brick', 'event', 'contact', 'room', 'task', 'note', 'form', 'envelope', 'dashboard',
    'api_key', 'webhook', 'invoice', 'hold', 'mail_domain', 'mailbox']);
  assert.equal(RESOURCE_TYPES.length, 38);
  has(RUN_KINDS, ['mail_import']);
  has(NOTIFICATION_TYPES, ['invoice.issued', 'payment.failed', 'mail_connection.failed', 'envelope.completed',
    'envelope.failed', 'webhook.disabled']);
});

test('aucun doublon dans les constantes', () => {
  for (const list of [ALL_SCOPES, TOOL_SERVERS, RESOURCE_TYPES, RUN_KINDS, NOTIFICATION_TYPES] as readonly (readonly string[])[]) {
    assert.equal(new Set(list).size, list.length);
  }
});

// Liste figée des valeurs de A.5.4 (avant P6) : aucune ne disparaît.
test('rien de retiré', () => {
  has(ALL_SCOPES, ['files:read', 'files:write', 'files:delete', 'data:read', 'data:write', 'data:delete',
    'web:read', 'web:write', 'mail:read', 'mail:write', 'external:send']);
  has(TOOL_SERVERS, ['workspace', 'data', 'agents', 'browser', 'mail']);
  has(RESOURCE_TYPES, ['tenant', 'member', 'invitation', 'settings', 'space', 'folder', 'file', 'table', 'row',
    'source', 'plan', 'migration', 'change_set', 'agent', 'run', 'approval', 'trigger',
    'skill', 'browser_task', 'recording', 'web', 'mail', 'notification']);
  has(RUN_KINDS, ['provision', 'index', 'import', 'plan', 'dry_run', 'migration', 'assistant', 'agent', 'recording',
    'file_import']);
  has(NOTIFICATION_TYPES, ['approval.requested', 'approval.decided', 'run.done', 'run.failed', 'run.stopped_budget',
    'browser_task.assigned', 'browser_task.needs_help', 'migration.review_ready', 'migration.applied',
    'member.joined', 'agent.suspended', 'quota.reached', 'support_access.requested']);
});

test('le schéma resourceRef suit RESOURCE_TYPES', async () => {
  const { defs } = await import('./schemas/defs.js');
  assert.equal(defs.resourceRef.properties.type.enum, RESOURCE_TYPES);
});
