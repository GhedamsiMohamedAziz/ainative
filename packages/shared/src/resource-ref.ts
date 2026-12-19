import type { TenantId } from './ids.js';

export const RESOURCE_TYPES = [
  'tenant', 'member', 'invitation', 'settings', 'space', 'folder', 'file', 'table', 'row',
  'source', 'plan', 'migration', 'change_set', 'agent', 'run', 'approval', 'trigger',
  'skill', 'browser_task', 'recording', 'web', 'mail', 'notification',
  // Ajout P6 (P6/B 0.1).
  'brick', 'event', 'contact', 'room', 'task', 'note', 'form', 'envelope', 'dashboard',
  'api_key', 'webhook', 'invoice', 'hold', 'mail_domain', 'mailbox',
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export type ResourceSub =
  | { kind: 'sheet_range'; sheet: string; range?: string }
  | { kind: 'page'; page: number }
  | { kind: 'text_span'; start: number; end: number }
  | { kind: 'row'; pk: Record<string, string | number> }
  | { kind: 'web'; url: string; selector?: string };
export type ResourceRef = { tenantId: TenantId; type: ResourceType; id: string; version?: string; sub?: ResourceSub };
