import type { ApprovalId, BrowserTaskId, CellId, RunId, TenantId } from './ids.js';

export const RUN_KINDS = [
  'provision', 'index', 'import', 'plan', 'dry_run', 'migration', 'assistant', 'agent', 'recording', 'file_import',
  'mail_import', // ajout P6 (P6/B 0.1) ; `runs.kind` et `RUN_QUEUES` : P1-T078
] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export type RunStatus = 'queued' | 'running' | 'waiting_approval' | 'waiting_browser' | 'done' | 'failed'
  | 'stopped_budget' | 'stopped_expired' | 'cancelled';
export type RunTrigger = 'user' | 'schedule' | 'file_change' | 'agent' | 'system';
export type Budget = { maxSteps: number; maxTokens: number; maxMinutes: number; maxRunsPerDay?: number };
export type RunCost = { steps: number; tokensIn: number; tokensOut: number; minutes: number };
export type StepKind = 'model' | 'tool' | 'wait';
export type StepOutcome = 'ok' | 'error' | 'pending_approval' | 'uncertain' | 'skipped';
export type WaitSpec = { kind: 'approval'; refId: ApprovalId; expiresAt: string } | { kind: 'browser_task'; refId: BrowserTaskId; expiresAt: string };
export type QueuePayload = { tenantId: TenantId | null; cell: CellId; runId?: RunId } & Record<string, unknown>;
