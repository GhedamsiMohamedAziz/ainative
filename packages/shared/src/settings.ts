import type { SecretId } from './ids.js';

export type AiPolicy = 'local-only' | 'api-allowed';
export type TenantSettings = {
  ai: { endpointId: string; model: string; contextWindow: number; supportsTools: boolean; supportsVision: boolean;
        apiKeySecretId?: SecretId; monthlyTokenCap: number; transferAuthorizationRef?: string };
  sharing: { external: 'forbidden' | 'allowed'; publicLinks: 'forbidden' | 'allowed' };
  extension: { allowedOrigins: string[]; pollSeconds: number };
  approvals: { expiryHours: number; browserTaskExpiryHours: number };
  quotas: { storageBytes: number; monthlyAgentSteps: number };
  retention: { stepPayloadDays: number; rowHistoryDays: number; recordingDays: number; rawZoneDays: number };
};
