import type { ApprovalId } from './ids.js';
import type { ErrorCode } from './errors.js';
import type { ResourceRef, ResourceType } from './resource-ref.js';
import type { Role, Subject } from './subject.js';

export type Action = 'read' | 'write' | 'delete' | 'share' | 'admin' | 'approve' | 'run' | 'send' | 'migrate';
export type AuthzContext = { approvalId?: ApprovalId; tableAccess?: 'members' | 'admins';
  sink?: 'none' | 'internal' | 'external'; taint?: { private: boolean; untrusted: boolean }; alwaysApprove?: boolean };
export type Decision = { allow: boolean; reason: 'ok' | ErrorCode; needsApproval: boolean };

// Une ligne de la matrice 6.3 (A.3.7). `operator` : 'only' = l'exploitant seul ; 'support' = lecture sous accès support.
// `membersTable` : `member` admis seulement si `ctx.tableAccess = 'members'`.
type Rule = { roles: readonly Role[]; mfa: boolean; operator?: 'only' | 'support'; needsApproval?: boolean; membersTable?: boolean };

const ALL: readonly Role[] = ['owner', 'admin', 'member', 'guest'];
const MEMBER_UP: readonly Role[] = ['owner', 'admin', 'member'];
const ADMIN_UP: readonly Role[] = ['owner', 'admin'];
const OWNER: readonly Role[] = ['owner'];
const NONE: readonly Role[] = [];

const r = (roles: readonly Role[], mfa = false, extra: Omit<Rule, 'roles' | 'mfa'> = {}): Rule => ({ roles, mfa, ...extra });

// Clé `<action>:<ResourceType>` ; correspondance DC-04. Toute clé absente est refusée.
export const RULES: Readonly<Record<string, Rule>> = {
  // Inviter, retirer un membre, changer un rôle
  'admin:member': r(ADMIN_UP, true),
  'admin:invitation': r(ADMIN_UP, true),
  // Lire et modifier les réglages ; changer la politique IA
  'read:settings': r(ADMIN_UP, true),
  'write:settings': r(ADMIN_UP, true),
  'admin:settings': r(OWNER, true),
  // Lire l'audit, l'usage
  'read:tenant': r(ADMIN_UP, false, { operator: 'support' }),
  // Approbations : décider (« si désigné » est vérifié par la route) ; l'exploitant demande l'accès support
  'read:approval': r(MEMBER_UP),
  'approve:approval': r(MEMBER_UP),
  'write:approval': r(NONE, false, { operator: 'only' }),
  // Exécutions : voir (« les siennes » filtré par la route), annuler, lancer une exécution d'agent
  'read:run': r(MEMBER_UP, false, { operator: 'support' }),
  'write:run': r(MEMBER_UP),
  'run:agent': r(ADMIN_UP),
  // Agents et déclencheurs
  'admin:agent': r(ADMIN_UP, true),
  'write:trigger': r(ADMIN_UP, true),
  // Notifications
  'read:notification': r(MEMBER_UP),
  'write:notification': r(MEMBER_UP),
  // Assistant
  'run:space': r(MEMBER_UP),
  // Fichiers : OpenCloud juge (R-18)
  'read:file': r(ALL, false, { operator: 'support' }),
  'write:file': r(ALL),
  'share:file': r(ALL),
  'delete:file': r(ALL),
  'read:folder': r(ALL, false, { operator: 'support' }),
  'write:folder': r(ALL),
  'share:folder': r(ALL),
  'delete:folder': r(ALL),
  'read:space': r(ALL, false, { operator: 'support' }),
  'write:space': r(ALL),
  'share:space': r(ALL),
  'delete:space': r(ALL),
  // Organisation (exploitant) ; export (owner)
  'admin:tenant': r(NONE, true, { operator: 'only' }),
  'share:tenant': r(OWNER, true),
  // Data Studio (lignes de 6.3, décrites par P3)
  'write:source': r(MEMBER_UP),
  'write:plan': r(MEMBER_UP),
  'run:plan': r(MEMBER_UP),
  'migrate:migration': r(ADMIN_UP, false, { needsApproval: true }),
  'delete:migration': r(ADMIN_UP, true),
  'admin:table': r(ADMIN_UP, true),
  'read:table': r(ADMIN_UP, false, { membersTable: true }),
  'write:table': r(ADMIN_UP, false, { membersTable: true }),
  'read:row': r(ADMIN_UP, false, { membersTable: true }),
  'write:row': r(ADMIN_UP, false, { membersTable: true }),
  'delete:row': r(ADMIN_UP),
  'write:change_set': r(ADMIN_UP),
  // Skills et tâches navigateur (destinataire vérifié par la route)
  'write:skill': r(ADMIN_UP),
  'run:browser_task': r(MEMBER_UP),
  // Boîte aux lettres (P6)
  'write:mail': r(MEMBER_UP),
};

const ok = (needsApproval = false): Decision => ({ allow: true, reason: 'ok', needsApproval });
const deny = (reason: ErrorCode): Decision => ({ allow: false, reason, needsApproval: false });
const ruleOf = (action: Action, type: ResourceType): Rule | undefined =>
  Object.hasOwn(RULES, `${action}:${type}`) ? RULES[`${action}:${type}`] : undefined;

export function authorize(subject: Subject, action: Action, resource: ResourceRef, ctx: AuthzContext = {}): Decision {
  // (a) Organisation : un sujet d'organisation (ou système sans organisation) n'agit que sur la sienne.
  if (subject.kind !== 'operator' && subject.tenantId !== resource.tenantId) return deny('forbidden.cross_tenant');
  // (d) Seul un humain décide une approbation.
  if (action === 'approve' && subject.kind !== 'user') return deny('forbidden.agent_cannot_approve');

  const rule = ruleOf(action, resource.type);
  switch (subject.kind) {
    case 'operator': {
      // Le type `Subject` de l'exploitant ne porte pas `mfa` : un champ absent vaut « sans MFA » (refus).
      const mfa = (subject as { mfa?: unknown }).mfa === true;
      if (rule?.operator === 'only') return rule.mfa && !mfa ? deny('auth.mfa_required') : ok();
      if (rule?.operator === 'support' && action === 'read' && subject.support?.tenantId === resource.tenantId) return ok();
      return deny('forbidden.role');
    }
    case 'agent':
      return deny('forbidden.role');                   // sujets agent : P1-T006
    case 'system':
      return ok();                                     // tâches de fond, sur sa propre organisation
    case 'user': {
      if (!rule) return deny('forbidden.role');
      const member = subject.role === 'member' && rule.membersTable === true && ctx.tableAccess === 'members';
      if (!rule.roles.includes(subject.role) && !member) return deny('forbidden.role');
      if (rule.mfa && !subject.mfa) return deny('auth.mfa_required');
      return ok(rule.needsApproval === true);
    }
  }
}
