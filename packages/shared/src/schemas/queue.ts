// Charges utiles des files P1-Q01 à P1-Q08 (B.3.2 à B.3.9) ; additionalProperties: false (N-17).
import { defs } from './defs.js';

const uuid = { $ref: '#/$defs/uuid' } as const;
const cell = { type: 'string' } as const;

export const queuePayloadSchemas = {
  'provision.tenant': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell', 'runId', 'op'], properties: {
    tenantId: uuid, cell, runId: uuid, op: { enum: ['create', 'delete', 'export'] }, ownerEmail: { $ref: '#/$defs/email' } } },
  'files.poll_changes': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell', 'spaceId'], properties: {
    tenantId: uuid, cell, spaceId: { type: 'string', maxLength: 255 } } },
  'audit.anchor': { type: 'object', additionalProperties: false, required: ['tenantId', 'cell'], properties: {
    tenantId: { type: 'null' }, cell, day: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' } } },
  'run.step': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell', 'runId'], properties: {
    tenantId: uuid, cell, runId: uuid } },
  'agent.trigger': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell', 'triggerId'], properties: {
    tenantId: uuid, cell, triggerId: uuid, file: { $ref: '#/$defs/resourceRef' }, change: { enum: ['created', 'updated', 'deleted'] } } },
  'approval.expire': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell'], properties: {
    tenantId: uuid, cell, approvalId: uuid, runId: uuid, refId: uuid } },
  // Exactement un des deux identifiants (B.3.8).
  'notify.email': { $defs: defs, type: 'object', additionalProperties: false, required: ['tenantId', 'cell'],
    oneOf: [{ required: ['invitationId'], properties: { invitationId: uuid } }, { required: ['notificationId'], properties: { notificationId: uuid } }],
    properties: {
      tenantId: uuid, cell, invitationId: uuid, notificationId: uuid } },
  'purge.daily': { type: 'object', additionalProperties: false, required: ['tenantId', 'cell'], properties: { tenantId: { type: 'null' }, cell } },
} as const;
