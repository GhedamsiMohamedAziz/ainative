import type { Role } from './subject.js';

export type Scope =
  | 'files:read' | 'files:write' | 'files:delete'
  | 'data:read' | 'data:write' | 'data:delete'
  | 'web:read' | 'web:write'
  | 'mail:read' | 'mail:write'
  | 'external:send';

export const ALL_SCOPES = [
  'files:read', 'files:write', 'files:delete',
  'data:read', 'data:write', 'data:delete',
  'web:read', 'web:write',
  'mail:read', 'mail:write',
  'external:send',
] as const satisfies readonly Scope[];

const MEMBER_SCOPES: readonly Scope[] = [
  'files:read', 'files:write', 'data:read', 'data:write', 'web:read', 'web:write', 'mail:read', 'mail:write',
];

const SCOPES_BY_ROLE: Record<Role, readonly Scope[]> = {
  owner: ALL_SCOPES,
  admin: ALL_SCOPES,
  member: MEMBER_SCOPES,
  guest: ['files:read'],
};

export function scopesForRole(role: Role): Scope[] {
  return [...SCOPES_BY_ROLE[role]];
}
