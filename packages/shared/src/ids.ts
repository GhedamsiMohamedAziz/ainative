export type Brand<T, B extends string> = T & { readonly __brand: B };
export type TenantId = Brand<string, 'TenantId'>; // UUID v7, opaque
export type CellId = Brand<string, 'CellId'>; // ex. 'c1'
export type UserId = Brand<string, 'UserId'>; // `sub` du realm aziz de la cellule
export type AgentId = Brand<string, 'AgentId'>; // = agent_hires.id
export type RunId = Brand<string, 'RunId'>;
export type ApprovalId = Brand<string, 'ApprovalId'>;
export type NotificationId = Brand<string, 'NotificationId'>;
export type TriggerId = Brand<string, 'TriggerId'>;
export type InvitationId = Brand<string, 'InvitationId'>;
export type SecretId = Brand<string, 'SecretId'>;
export type SkillId = Brand<string, 'SkillId'>;
export type BrowserTaskId = Brand<string, 'BrowserTaskId'>;
export type RecordingId = Brand<string, 'RecordingId'>;
export type SourceId = Brand<string, 'SourceId'>;
export type PlanId = Brand<string, 'PlanId'>;
export type MigrationId = Brand<string, 'MigrationId'>;
export type ChangeSetId = Brand<string, 'ChangeSetId'>;
export type FileId = Brand<string, 'FileId'>; // identifiant opaque d'OpenCloud (à encoder dans une URL)
export type Digest = string; // SHA-256 hexadécimal
export type Locale = 'fr' | 'ar' | 'en';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** UUID sans tirets (32 hexa). Un nom de schéma n'est jamais dérivé d'autre chose qu'un UUID (R-10). */
export function hexOf(uuid: string): string {
  if (!isUuid(uuid)) throw new TypeError('hexOf : UUID attendu');
  return uuid.replaceAll('-', '');
}
