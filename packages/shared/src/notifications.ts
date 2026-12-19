export const NOTIFICATION_TYPES = [
  'approval.requested', 'approval.decided', 'run.done', 'run.failed', 'run.stopped_budget',
  'browser_task.assigned', 'browser_task.needs_help', 'migration.review_ready', 'migration.applied',
  'member.joined', 'agent.suspended', 'quota.reached', 'support_access.requested',
  // Ajout P6 (P6/B 0.1).
  'invoice.issued', 'payment.failed', 'mail_connection.failed', 'envelope.completed', 'envelope.failed', 'webhook.disabled',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export type NotificationChannel = 'portal' | 'email' | 'extension';
export type TriggerKind = 'schedule' | 'file_change';
export type UsageKind = 'tokens_in' | 'tokens_out' | 'agent_step' | 'agent_minute';
