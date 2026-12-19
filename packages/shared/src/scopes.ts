import type { Role } from './subject.js';

export type Scope =
  | 'files:read' | 'files:write' | 'files:delete'
  | 'data:read' | 'data:write' | 'data:delete'
  | 'web:read' | 'web:write'
  | 'mail:read' | 'mail:write'
  | 'external:send'
  // Ajout P6 (P6/B 0.3) : chaque famille entre avec sa brique.
  | 'calendar:read' | 'calendar:write' | 'contacts:read' | 'contacts:write' | 'chat:read' | 'chat:write'
  | 'tasks:read' | 'tasks:write' | 'notes:read' | 'notes:write' | 'forms:read' | 'forms:write'
  | 'sign:read' | 'sign:write' | 'dashboard:read' | 'dashboard:write';

export const ALL_SCOPES = [
  'files:read', 'files:write', 'files:delete',
  'data:read', 'data:write', 'data:delete',
  'web:read', 'web:write',
  'mail:read', 'mail:write',
  'external:send',
  'calendar:read', 'calendar:write', 'contacts:read', 'contacts:write', 'chat:read', 'chat:write',
  'tasks:read', 'tasks:write', 'notes:read', 'notes:write', 'forms:read', 'forms:write',
  'sign:read', 'sign:write', 'dashboard:read', 'dashboard:write',
] as const satisfies readonly Scope[];

// P6/B 0.3 : un humain reçoit calendar, contacts, forms, dashboard ; jamais chat, tasks, notes, sign (interface de la brique).
const P6_HUMAN_SCOPES: readonly Scope[] = [
  'calendar:read', 'calendar:write', 'contacts:read', 'contacts:write',
  'forms:read', 'forms:write', 'dashboard:read', 'dashboard:write',
];

const MEMBER_SCOPES: readonly Scope[] = [
  'files:read', 'files:write', 'data:read', 'data:write', 'web:read', 'web:write', 'mail:read', 'mail:write',
  ...P6_HUMAN_SCOPES,
];

const ADMIN_SCOPES: readonly Scope[] = [
  'files:read', 'files:write', 'files:delete', 'data:read', 'data:write', 'data:delete',
  'web:read', 'web:write', 'mail:read', 'mail:write', 'external:send',
  ...P6_HUMAN_SCOPES,
];

const SCOPES_BY_ROLE: Record<Role, readonly Scope[]> = {
  owner: ADMIN_SCOPES,
  admin: ADMIN_SCOPES,
  member: MEMBER_SCOPES,
  guest: ['files:read'],
};

export function scopesForRole(role: Role): Scope[] {
  return [...SCOPES_BY_ROLE[role]];
}
