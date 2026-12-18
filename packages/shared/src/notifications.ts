export type NotificationType = 'approval.requested' | 'approval.decided' | 'run.done' | 'run.failed' | 'run.stopped_budget'
  | 'browser_task.assigned' | 'browser_task.needs_help' | 'migration.review_ready' | 'migration.applied'
  | 'member.joined' | 'agent.suspended' | 'quota.reached' | 'support_access.requested';
export type NotificationChannel = 'portal' | 'email' | 'extension';
export type TriggerKind = 'schedule' | 'file_change';
export type UsageKind = 'tokens_in' | 'tokens_out' | 'agent_step' | 'agent_minute';
