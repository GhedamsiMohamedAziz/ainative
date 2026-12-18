// P1-H19 (lecture complète) et P1-H20 (mise à jour partielle) ; additionalProperties: false partout (N-17).
import { defs } from './defs.js';

const int = { type: 'integer' } as const;
const sharingValue = { enum: ['forbidden', 'allowed'] } as const;

export const tenantSettingsSchema = {
  $defs: defs,
  type: 'object', additionalProperties: false, required: ['locale', 'aiPolicy', 'settings'], properties: {
    locale: { $ref: '#/$defs/locale' }, aiPolicy: { enum: ['local-only', 'api-allowed'] },
    settings: { type: 'object', additionalProperties: false, required: ['ai', 'sharing', 'extension', 'approvals', 'quotas', 'retention'], properties: {
      ai: { type: 'object', additionalProperties: false,
        required: ['endpointId', 'model', 'contextWindow', 'supportsTools', 'supportsVision', 'monthlyTokenCap'], properties: {
          endpointId: { type: 'string' }, model: { type: 'string' }, contextWindow: int,
          supportsTools: { type: 'boolean' }, supportsVision: { type: 'boolean' }, apiKeySecretId: { $ref: '#/$defs/uuid' },
          monthlyTokenCap: int, transferAuthorizationRef: { type: 'string' } } },
      sharing: { type: 'object', additionalProperties: false, required: ['external', 'publicLinks'], properties: {
        external: sharingValue, publicLinks: sharingValue } },
      extension: { type: 'object', additionalProperties: false, required: ['allowedOrigins', 'pollSeconds'], properties: {
        allowedOrigins: { type: 'array', items: { type: 'string' } }, pollSeconds: { const: 30 } } },
      approvals: { type: 'object', additionalProperties: false, required: ['expiryHours', 'browserTaskExpiryHours'], properties: {
        expiryHours: int, browserTaskExpiryHours: int } },
      quotas: { type: 'object', additionalProperties: false, required: ['storageBytes', 'monthlyAgentSteps'], properties: {
        storageBytes: int, monthlyAgentSteps: int } },
      retention: { type: 'object', additionalProperties: false, required: ['stepPayloadDays', 'rowHistoryDays', 'recordingDays', 'rawZoneDays'], properties: {
        stepPayloadDays: int, rowHistoryDays: int, recordingDays: int, rawZoneDays: int } } } } },
} as const;

const days = (maximum: number) => ({ type: 'integer', minimum: 1, maximum }) as const;
const hours = { type: 'integer', minimum: 1, maximum: 168 } as const;

export const tenantSettingsPatchSchema = {
  $defs: defs,
  type: 'object', additionalProperties: false, minProperties: 1, properties: {
    locale: { $ref: '#/$defs/locale' },
    settings: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      ai: { type: 'object', additionalProperties: false, properties: {
        endpointId: { type: 'string', minLength: 1, maxLength: 64 }, model: { type: 'string', minLength: 1, maxLength: 120 },
        apiKey: { type: 'string', minLength: 8, maxLength: 512 } } },
      sharing: { type: 'object', additionalProperties: false, properties: { external: sharingValue, publicLinks: sharingValue } },
      extension: { type: 'object', additionalProperties: false, properties: {
        allowedOrigins: { type: 'array', maxItems: 50, uniqueItems: true,
          items: { type: 'string', pattern: '^https://[a-z0-9.-]+(:[0-9]{1,5})?$', maxLength: 255 } } } },
      approvals: { type: 'object', additionalProperties: false, properties: { expiryHours: hours, browserTaskExpiryHours: hours } },
      retention: { type: 'object', additionalProperties: false, properties: {
        stepPayloadDays: days(365), rowHistoryDays: days(365), recordingDays: days(365), rawZoneDays: days(30) } } } } },
} as const;
