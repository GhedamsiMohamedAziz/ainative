import type { RunId, UserId } from './ids.js';
import type { ResourceRef } from './resource-ref.js';
import type { ActorRef } from './subject.js';

export type ApprovalKind = 'tool_call' | 'change_set' | 'migration' | 'browser_task' | 'support_access';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';
export type ApprovalRequest = { kind: ApprovalKind; requestedBy: ActorRef; runId?: RunId; stepKey?: string; tool?: string;
  args: unknown; resource: ResourceRef; summaryKey: string; summaryParams: Record<string, string | number>;
  preview?: ResourceRef; approvers: { userIds: UserId[] } | { role: 'owner' | 'admin' }; sensitive: boolean;
  batchId?: string; expiresAt: string; idempotencyKey: string };    // args_digest est calculé par le serveur
export type ApprovalDecision = { decision: 'approve' | 'reject'; selectedItems?: string[]; reason?: string };
