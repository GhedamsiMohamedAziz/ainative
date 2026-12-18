import type { TenantId } from './ids.js';

export type ResourceType =
  | 'tenant' | 'member' | 'invitation' | 'settings' | 'space' | 'folder' | 'file' | 'table' | 'row'
  | 'source' | 'plan' | 'migration' | 'change_set' | 'agent' | 'run' | 'approval' | 'trigger'
  | 'skill' | 'browser_task' | 'recording' | 'web' | 'mail' | 'notification';
export type ResourceSub =
  | { kind: 'sheet_range'; sheet: string; range?: string }
  | { kind: 'page'; page: number }
  | { kind: 'text_span'; start: number; end: number }
  | { kind: 'row'; pk: Record<string, string | number> }
  | { kind: 'web'; url: string; selector?: string };
export type ResourceRef = { tenantId: TenantId; type: ResourceType; id: string; version?: string; sub?: ResourceSub };
