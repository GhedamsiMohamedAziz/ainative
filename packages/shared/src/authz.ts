import type { ApprovalId } from './ids.js';
import type { ErrorCode } from './errors.js';
import type { ResourceRef, ResourceType } from './resource-ref.js';
import type { Scope } from './scopes.js';
import type { Grant, Role, Subject } from './subject.js';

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
  // P6/B section 3, colonne « Droit ». « Les siennes », « auteur », « titulaire » : filtrés par la route.
  // Console, quotas, politique de partage : `read:tenant` ; fédération : `write:settings` ; abonnement : `share:tenant`.
  // Briques : lanceur et ouverture ; activation
  'read:brick': r(MEMBER_UP),
  'admin:brick': r(OWNER, true),
  // Clés d'API : chacun les siennes
  'read:api_key': r(ALL),
  'write:api_key': r(ALL),
  'delete:api_key': r(ALL),
  // Webhooks sortants ; `run` = envoi d'essai
  'read:webhook': r(ADMIN_UP),
  'write:webhook': r(ADMIN_UP, true),
  'delete:webhook': r(ADMIN_UP, true),
  'run:webhook': r(ADMIN_UP),
  // Factures et paiements ; `write` = payer
  'read:invoice': r(ADMIN_UP),
  'write:invoice': r(OWNER),
  // Gel légal
  'read:hold': r(ADMIN_UP),
  'write:hold': r(OWNER, true),
  'delete:hold': r(OWNER, true),
  // Courrier hébergé : domaines (`run` = vérification DNS) ; boîtes (`read` : `mine=true` pour un membre)
  'read:mail_domain': r(ADMIN_UP),
  'write:mail_domain': r(ADMIN_UP, true),
  'delete:mail_domain': r(ADMIN_UP, true),
  'run:mail_domain': r(ADMIN_UP),
  'read:mailbox': r(MEMBER_UP),
  'write:mailbox': r(ADMIN_UP, true),
  'delete:mailbox': r(ADMIN_UP, true),
  // Objets de membre ; formulaire : supprimer et publier (`share`) réservés à l'admin
  'read:form': r(MEMBER_UP),
  'write:form': r(MEMBER_UP),
  'delete:form': r(ADMIN_UP),
  'share:form': r(ADMIN_UP),
  'read:dashboard': r(MEMBER_UP),
  'write:dashboard': r(MEMBER_UP),
  'delete:dashboard': r(MEMBER_UP),
  'read:envelope': r(MEMBER_UP),
  'write:envelope': r(MEMBER_UP),
  'read:event': r(MEMBER_UP),
  'write:event': r(MEMBER_UP),
  'read:contact': r(MEMBER_UP),
  'write:contact': r(MEMBER_UP),
  // `room`, `task`, `note` : aucune ligne humaine (interface de la brique, P6/B 0.3).
};

// Colonne « Agent » de la matrice 6.3 et portées de 6.2 : toute clé absente est refusée (`forbidden.role`).
// `grant` : octroi exigé (`table`, `row` : id = nom de table ; `web` : origine) ; `approval` : « A » de la matrice.
type AgentRule = { grant?: true; approval?: true };
const FILES: Record<string, AgentRule> = Object.fromEntries(['file', 'folder', 'space']
  .flatMap((t) => ['read', 'write', 'delete', 'share'].map((a) => [`${a}:${t}`, {}])));
const AGENT_RULES: Readonly<Record<string, AgentRule>> = {
  // Lire, écrire, partager un fichier : portée `files:*` puis OpenCloud (R-18) ; partage externe = `external:send`
  ...FILES,
  // Créer un plan, lancer une exécution à blanc : `data:write` (plan)
  'write:plan': {},
  'run:plan': {},
  // Appliquer une migration : `data:write`, A
  'migrate:migration': { approval: true },
  // Lire une table : `data:read` + octroi ; écrire des lignes : `data:write` + octroi, A ; supprimer : `data:delete` + octroi, A
  'read:table': { grant: true },
  'read:row': { grant: true },
  'write:table': { grant: true, approval: true },
  'write:row': { grant: true, approval: true },
  'delete:row': { grant: true, approval: true },
  // Annuler un lot de changements : `data:write`, A
  'write:change_set': { approval: true },
  // Navigateur (6.2) : lister les skills, lire l'état d'une tâche (`web:read`), en créer une (`web:write`) ; page web : octroi de site
  'read:skill': {},
  'read:browser_task': {},
  'write:browser_task': {},
  'read:web': { grant: true },
  // Courrier (6.2) : lire (`mail:read`) ; envoyer (`external:send`)
  'read:mail': {},
  'send:mail': {},
  // Types de P6 (P6/B 0.3 et 4.1) : lire, écrire par la portée du domaine ; envoyer : `<domaine>:write` et
  // `external:send`, approbation toujours. Aucune ligne pour les sept types d'administration.
  ...Object.fromEntries(['event', 'contact', 'room', 'task', 'note', 'form', 'envelope', 'dashboard']
    .flatMap((t) => [[`read:${t}`, {}], [`write:${t}`, {}]])),
  'send:event': { approval: true },
  'send:room': { approval: true },
  'send:envelope': { approval: true },
};

const DOMAIN: Partial<Record<ResourceType, string>> = {
  file: 'files', folder: 'files', space: 'files',
  table: 'data', row: 'data', source: 'data', plan: 'data', migration: 'data', change_set: 'data',
  web: 'web', browser_task: 'web', skill: 'web', mail: 'mail',
  event: 'calendar', contact: 'contacts', room: 'chat', task: 'tasks', note: 'notes',
  form: 'forms', envelope: 'sign', dashboard: 'dashboard',
};
// Envoi depuis une brique de P6 : la portée d'écriture du domaine s'ajoute à `external:send` (P6/B 4.1).
const SEND_NEEDS_WRITE: readonly ResourceType[] = ['event', 'room', 'envelope'];
const VERB: Partial<Record<Action, Grant['actions'][number]>> = { read: 'read', write: 'write', migrate: 'write', run: 'write', delete: 'delete' };

// Portées requises : `<domaine>:<verbe>`, plus `external:send` pour `send` ou un puits externe.
function requiredScopes(action: Action, type: ResourceType, ctx: AuthzContext): Scope[] {
  const verb = VERB[action];
  const scopes = verb && DOMAIN[type] ? [`${DOMAIN[type]}:${verb}` as Scope] : [];
  if (action === 'send' && SEND_NEEDS_WRITE.includes(type)) scopes.push(`${DOMAIN[type]}:write` as Scope);
  if (action === 'send' || ctx.sink === 'external') scopes.push('external:send');
  return scopes;
}

// `URL` existe dans Node et les navigateurs, mais pas dans la bibliothèque ES2023 de ce paquet.
const Url = (globalThis as unknown as { URL: new (s: string) => { origin: string } }).URL;
function originOf(value: string): string | undefined {
  try { const o = new Url(value).origin; return o === 'null' ? undefined : o; } catch { return undefined; }
}

function hasGrant(grants: readonly Grant[], action: Action, resource: ResourceRef): boolean {
  const verb = VERB[action];
  if (!verb) return false;
  const [type, id] = resource.type === 'web'
    ? ['site', originOf(resource.sub?.kind === 'web' ? resource.sub.url : resource.id)]
    : ['table', resource.id];
  if (id === undefined) return false;
  return grants.some((g) => g.resourceType === type && g.actions.includes(verb)
    && (type === 'site' ? originOf(g.resourceId) === id : g.resourceId === id));
}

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
    case 'agent': {
      const key = `${action}:${resource.type}`;
      const agentRule = Object.hasOwn(AGENT_RULES, key) ? AGENT_RULES[key] : undefined;
      if (!agentRule) return deny('forbidden.role');
      const scopes = requiredScopes(action, resource.type, ctx);
      if (scopes.length === 0 || !scopes.every((s) => subject.scopes.includes(s))) return deny('forbidden.scope');
      if (agentRule.grant && !hasGrant(subject.grants, action, resource)) return deny('forbidden.grant');
      const threeRule = ctx.sink === 'external' && ctx.taint?.private === true && ctx.taint.untrusted === true;
      return ok(agentRule.approval === true || ctx.alwaysApprove === true || threeRule
        || scopes.some((s) => subject.approvalScopes.includes(s)));
    }
    case 'system':
      return ok();                                     // tâches de fond, sur sa propre organisation
    case 'user': {
      if (!rule) return deny('forbidden.role');
      const member = subject.role === 'member' && rule.membersTable === true && ctx.tableAccess === 'members';
      if (!rule.roles.includes(subject.role) && !member) return deny('forbidden.role');
      if (rule.mfa && !subject.mfa) return deny('auth.mfa_required');
      return ok(rule.needsApproval === true || ctx.alwaysApprove === true);   // humain : seule l'approbation forcée joue (B.2.3)
    }
  }
}
