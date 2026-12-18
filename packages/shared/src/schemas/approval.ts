// ApprovalRequest (A.5.4, approvals.ts) et entrée de P1-H30 (ApprovalDecision) ; additionalProperties: false (N-17).
import { defs } from './defs.js';

export const approvalRequestSchema = {
  $defs: defs,
  type: 'object', additionalProperties: false,
  required: ['kind', 'requestedBy', 'args', 'resource', 'summaryKey', 'summaryParams', 'approvers', 'sensitive', 'expiresAt', 'idempotencyKey'],
  properties: {
    kind: { enum: ['tool_call', 'change_set', 'migration', 'browser_task', 'support_access'] },
    requestedBy: { $ref: '#/$defs/actorRef' },
    runId: { $ref: '#/$defs/uuid' },
    stepKey: { type: 'string', minLength: 1, maxLength: 200 },
    tool: { type: 'string', minLength: 1, maxLength: 120 },
    args: {},
    resource: { $ref: '#/$defs/resourceRef' },
    summaryKey: { type: 'string', minLength: 1, maxLength: 200 },
    summaryParams: { type: 'object', additionalProperties: { type: ['string', 'number'], maxLength: 200 } },
    preview: { $ref: '#/$defs/resourceRef' },
    approvers: { oneOf: [
      { type: 'object', additionalProperties: false, required: ['userIds'], properties: {
        userIds: { type: 'array', minItems: 1, uniqueItems: true, items: { $ref: '#/$defs/uuid' } } } },
      { type: 'object', additionalProperties: false, required: ['role'], properties: { role: { enum: ['owner', 'admin'] } } },
    ] },
    sensitive: { type: 'boolean' },
    batchId: { type: 'string', minLength: 1, maxLength: 100 },
    expiresAt: { $ref: '#/$defs/isoDate' },
    idempotencyKey: { type: 'string', minLength: 1, maxLength: 200 },
  },
} as const;

export const approvalDecisionSchema = {
  type: 'object', additionalProperties: false, required: ['decision'], properties: {
    decision: { enum: ['approve', 'reject'] },
    selectedItems: { type: 'array', maxItems: 1000, items: { type: 'string', maxLength: 100 } },
    reason: { type: 'string', maxLength: 500 } },
} as const;
