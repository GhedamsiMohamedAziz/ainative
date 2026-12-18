// Noms SQL d'une organisation (N3, R-10) et garde des identifiants (N5). Seul fichier qui construit `t_<hex>`.
import { AzizError, hexOf } from '@aziz/shared';
import type { AgentId, PlanId, SourceId, TenantId } from '@aziz/shared';

export type DataSchemaNames = { hex: string; data: string; raw: string; try: string; arch: string; mig: string; ro: string; roAdmin: string };

export function schemaNames(tenantId: TenantId): DataSchemaNames {
  const hex = hexOf(tenantId);
  const data = `t_${hex}`;
  return { hex, data, raw: `${data}_raw`, try: `${data}_try`, arch: `${data}_arch`, mig: `${data}_mig`, ro: `${data}_ro`, roAdmin: `${data}_ro_admin` };
}

export const agentRoleName = (agentId: AgentId): string => `a_${hexOf(agentId)}_ro`;
export const rawTableName = (sourceId: SourceId): string => `s_${hexOf(sourceId)}`;
export const tryPrefix = (planId: PlanId): string => `p${hexOf(planId).slice(-12)}_`;

const IDENT = /^[a-z][a-z0-9_]{0,62}$/;

/** Rend le nom s'il est sûr ; il reste à le citer (`format('%I')` ou `escapeIdentifier`). */
export function assertIdent(name: string): string {
  if (!IDENT.test(name) || name.startsWith('pg_') || name.startsWith('aziz_')) throw new AzizError('validation.invalid');
  return name;
}
