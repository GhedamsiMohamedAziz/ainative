// Définitions partagées de B.1.2 (draft-07), référencées par `#/$defs/<nom>`.
import { RESOURCE_TYPES } from '../resource-ref.js';

export const defs = {
  uuid:        { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' },
  slug:        { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' },
  email:       { type: 'string', format: 'email', maxLength: 254 },
  locale:      { enum: ['fr', 'ar', 'en'] },
  role:        { enum: ['owner', 'admin', 'member', 'guest'] },
  isoDate:     { type: 'string', format: 'date-time' },
  cursor:      { type: 'string', minLength: 1, maxLength: 512 },
  limit:       { type: 'integer', minimum: 1, maximum: 200, default: 50 },
  actorRef:    { type: 'object', additionalProperties: false, required: ['kind', 'id'],
                 properties: { kind: { enum: ['user', 'agent', 'operator', 'system'] }, id: { type: 'string', maxLength: 64 },
                               onBehalfOf: { $ref: '#/$defs/uuid' } } },
  resourceRef: { type: 'object', additionalProperties: false, required: ['tenantId', 'type', 'id'],
                 properties: { tenantId: { $ref: '#/$defs/uuid' },
                   type: { enum: RESOURCE_TYPES },
                   id: { type: 'string', minLength: 1, maxLength: 512 }, version: { type: 'string', maxLength: 128 },
                   sub: { type: 'object' } } },
  apiError:    { type: 'object', required: ['code', 'messageKey', 'retryable'],
                 properties: { code: { type: 'string' }, messageKey: { type: 'string' }, retryable: { type: 'boolean' },
                   resource: { $ref: '#/$defs/resourceRef' }, runId: { $ref: '#/$defs/uuid' }, approvalId: { $ref: '#/$defs/uuid' },
                   details: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean'] } } } },
} as const;
