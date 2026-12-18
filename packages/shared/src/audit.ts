import type { ApprovalId, CellId, RunId, TenantId } from './ids.js';
import type { ResourceRef } from './resource-ref.js';
import type { ActorRef, Via } from './subject.js';

export type AuditOutcome = 'allowed' | 'denied' | 'approved' | 'rejected' | 'failed' | 'pending';
export type AuditEvent = { tenantId: TenantId | null; cell: CellId; actor: ActorRef; via: Via; action: string;
  resource: ResourceRef | null; outcome: AuditOutcome; runId?: RunId; approvalId?: ApprovalId; requestId?: string;
  detail: Record<string, string | number | boolean | null> };
