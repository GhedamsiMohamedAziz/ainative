import type { ApprovalId, RunId } from './ids.js';
import type { ApiError } from './errors.js';
import type { ResourceRef } from './resource-ref.js';
import type { Scope } from './scopes.js';
import type { Via } from './subject.js';

export type ToolResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'pending_approval'; approvalId: ApprovalId; expiresAt: string; preview?: ResourceRef }
  | { status: 'error'; error: ApiError };
export type ToolCallContext = { runId?: RunId; approvalId?: ApprovalId; idempotencyKey?: string; via: Via };
export const TOOL_SERVERS = [
  'workspace', 'data', 'agents', 'browser', 'mail',
  // Ajout P6 (P6/B 0.1).
  'calendar', 'contacts', 'chat', 'tasks', 'notes', 'forms', 'sign', 'dashboard',
] as const;
export type ToolSpec = { name: string; server: (typeof TOOL_SERVERS)[number]; scopes: Scope[];
  approval: 'never' | 'by_scope' | 'always'; taints: ('private' | 'untrusted')[]; sink: 'none' | 'internal' | 'external';
  writes: boolean; inputSchema: object; outputSchema: object };
