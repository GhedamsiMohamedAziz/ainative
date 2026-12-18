import type { AgentId, ApprovalId, CellId, RunId, TenantId, UserId } from './ids.js';
import type { Scope } from './scopes.js';

export type Role = 'owner' | 'admin' | 'member' | 'guest';
export type Via = 'portal' | 'api' | 'mcp' | 'extension' | 'system' | 'opencloud';
export type Grant = { resourceType: 'folder' | 'file' | 'table' | 'site'; resourceId: string; actions: ('read' | 'write' | 'delete')[] };
export type Subject =
  | { kind: 'user'; id: UserId; tenantId: TenantId; cell: CellId; role: Role; mfa: boolean }
  | { kind: 'agent'; id: AgentId; tenantId: TenantId; cell: CellId; scopes: Scope[]; approvalScopes: Scope[];
      grants: Grant[]; onBehalfOf: UserId; runId: RunId }
  | { kind: 'operator'; id: UserId; cell: CellId; support?: { tenantId: TenantId; approvalId: ApprovalId; expiresAt: string } }
  | { kind: 'system'; cell: CellId; reason: string; tenantId?: TenantId };
export type Principal =                              // ce que rend verifyToken, avant résolution
  | { kind: 'user'; userId: UserId; email: string; mfa: boolean; isOperator: boolean }
  | { kind: 'run'; runId: RunId; tenantId: TenantId };
export type ActorRef = { kind: Subject['kind']; id: string; onBehalfOf?: UserId };

export function actorOf(subject: Subject): ActorRef {
  switch (subject.kind) {
    case 'user': return { kind: 'user', id: subject.id };
    case 'agent': return { kind: 'agent', id: subject.id, onBehalfOf: subject.onBehalfOf };
    case 'operator': return { kind: 'operator', id: subject.id };
    case 'system': return { kind: 'system', id: subject.reason };
  }
}
