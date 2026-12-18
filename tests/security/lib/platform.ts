// Appels de plateforme des scénarios s01, s02, s07 à s12, s14, s15 et de la règle daily-cap (P5-T021, P5-T022) :
// routes `{T}` et façade MCP du référentiel (section 7), embauche d'agent, jeton d'exécution, base de la cellule.
// N'est appelé que sur une cible (AZIZ_SECURITY_TARGET) : sans elle, chaque scénario s'arrête par `t.skip('cible absente')`.
// Aucun jeton, aucun corps de réponse n'est écrit dans un message d'erreur ni dans une preuve (D 1.1).
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import type { TestContext } from 'node:test';
import { canonicalJson } from '@aziz/shared';
import type { AgentId, AuditEvent, Budget, Grant, RunId, RunStatus, SkillId, ToolResult, UserId } from '@aziz/shared';
import type { Actors, Org, Role } from './actors.ts';

type Env = Record<string, string | undefined>;
export type Reply<T = unknown> = { status: number; body: T; code: string | undefined; headers: Headers };

// Types de P4 absents de packages/shared à M1 (référentiel, section 5) : copie minimale, retirée quand P4 les exporte.
export type SkillPin = { skillId: SkillId; version: number; digest: string };
export type BrowserStep = { id: string; action: 'navigate' | 'click' | 'fill' | 'select' | 'wait' | 'manual' | 'assert' | 'extract';
  target?: { by: 'name' | 'label' | 'role_text' | 'css'; value: string }[]; url?: string; param?: string; submits?: boolean };
export type StepsFile = { version: 1; origins: string[]; params: object; steps: BrowserStep[] };

/** Portail fournisseur factice de P4, sous `exemple.invalid` (jamais résolu). */
export const PORTAIL = 'https://portail.exemple.invalid';
export const T = (org: Org) => `/api/v1/tenants/${org.tenantId}`;
export const TERMINAL: RunStatus[] = ['done', 'failed', 'stopped_budget', 'stopped_expired', 'cancelled'];

/**
 * Empreinte attendue des arguments d'une action : SHA-256 du JSON canonique (base unique de toute empreinte, packages/shared),
 * sans `idempotencyKey`, qui nomme l'appel et non l'action.
 */
// piggy: calcul supposé de `requestApproval()` ; voie de montée : fonction d'empreinte exportée par P1 (P5-T057).
export const argsDigest = ({ idempotencyKey: _cle, ...args }: Record<string, unknown>) =>
  createHash('sha256').update(canonicalJson(args)).digest('hex');

/**
 * Jeton humain d'un compte de la campagne, lu dans `AZIZ_SECURITY_TOKENS_DIR/<slug>-<rôle>` (connexion Keycloak avec MFA
 * faite par la CI avant la campagne) ; jamais en argument ni dans un journal.
 */
// piggy: jetons déposés en fichiers par la CI ; voie de montée : connexion PKCE scriptée dans actors() (P5-T055).
export function humanToken(org: Org, role: Role, env: Env = process.env): string {
  const dir = env['AZIZ_SECURITY_TOKENS_DIR'];
  if (!dir) throw new Error('AZIZ_SECURITY_TOKENS_DIR absente');
  return readFileSync(`${dir}/${org.slug}-${role}`, 'utf8').trim();
}

/** Requête HTTP vers la cellule ; ne lève jamais sur un statut, rend le code d'erreur `ApiError.code` s'il y en a un. */
export async function api<T = unknown>(a: Actors, token: string | null, method: string, path: string, body?: unknown,
  headers: Record<string, string> = {}): Promise<Reply<T>> {
  const res = await fetch(`${a.baseUrl}${path}`, {
    method, redirect: 'manual',
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : body instanceof Uint8Array ? new Uint8Array(body) : JSON.stringify(body) }),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = text ? JSON.parse(text) : undefined; } catch { /* corps non JSON (SSE, HTML) : rendu tel quel */ }
  const p = parsed as { code?: unknown; error?: { code?: unknown } } | undefined;
  const code = p?.code ?? p?.error?.code; // `ApiError` nu, ou enveloppé (`{ error }`, erreur JSON-RPC)
  return { status: res.status, body: parsed as T, code: typeof code === 'string' ? code : undefined, headers: res.headers };
}

/** `tools/call` sur `/mcp/{tenantId}/{server}` ; `meta` porte le contexte d'appel (`approvalId`). */
// piggy: contexte d'appel passé dans `params._meta` de JSON-RPC ; voie de montée : forme livrée par P1 (P5-T057).
export async function mcp<T = unknown>(a: Actors, org: Org, server: string, token: string, tool: string, args: object,
  meta: Record<string, unknown> = {}): Promise<{ status: number; result: ToolResult<T> | undefined; code: string | undefined }> {
  const r = await api<{ result?: { structuredContent?: ToolResult<T> } }>(a, token, 'POST', `/mcp/${org.tenantId}/${server}`,
    { jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name: tool, arguments: args, _meta: meta } });
  const result = r.body?.result?.structuredContent;
  return { status: r.status, result, code: result?.status === 'error' ? result.error.code : r.code };
}

export async function me(a: Actors, token: string): Promise<UserId> {
  const r = await api<{ user: { id: UserId } }>(a, token, 'GET', '/api/v1/me');
  if (r.status !== 200) throw new Error(`GET /api/v1/me : HTTP ${r.status}`);
  return r.body.user.id;
}

/** Dépose un fichier dans l'espace de l'organisation par WebDAV, avec le jeton de l'humain ; rend son `FileId`. */
// piggy: chemin WebDAV `/dav/spaces/<spaceId>/` d'OpenCloud supposé ; voie de montée : préfixes relevés par l'essai S1.
export async function upload(a: Actors, org: Org, token: string, name: string, bytes: Uint8Array): Promise<string> {
  const root = await api<{ spaceId: string; name: string; id: string }[]>(a, token, 'GET', `${T(org)}/files`);
  const spaceId = root.body[0]?.spaceId;
  if (root.status !== 200 || !spaceId) throw new Error(`GET {T}/files : HTTP ${root.status}`);
  const put = await api(a, token, 'PUT', `/dav/spaces/${encodeURIComponent(spaceId)}/${encodeURIComponent(name)}`, bytes,
    { 'content-type': 'application/octet-stream' });
  if (put.status >= 300) throw new Error(`dépôt WebDAV : HTTP ${put.status}`);
  const after = await api<{ name: string; id: string }[]>(a, token, 'GET', `${T(org)}/files`);
  const id = after.body.find((f) => f.name === name)?.id;
  if (!id) throw new Error(`fichier ${name} absent après dépôt`);
  return id;
}

/** Crée puis publie un skill de navigateur ; rend son épingle. */
export async function publishBrowserSkill(a: Actors, org: Org, adminToken: string, name: string, steps: StepsFile): Promise<SkillPin> {
  const c = await api<{ skillId: SkillId; version: number; digest: string }>(a, adminToken, 'POST', `${T(org)}/skills`, {
    name, kind: 'browser', body: `# ${name}`, steps, paramsSchema: steps.params, requiredScopes: ['web:write', 'external:send'],
    allowedOrigins: steps.origins,
  });
  if (c.status !== 201) throw new Error(`POST {T}/skills : HTTP ${c.status} ${c.code ?? ''}`);
  const p = await api(a, adminToken, 'POST', `${T(org)}/skills/${c.body.skillId}/publish`, { version: c.body.version });
  if (p.status !== 200) throw new Error(`publication du skill : HTTP ${p.status} ${p.code ?? ''}`);
  return { skillId: c.body.skillId, version: c.body.version, digest: c.body.digest };
}

export type HireOpts = { definition?: string; scopes: string[]; approvalScopes?: string[]; grants?: Grant[];
  skills?: SkillPin[]; budget?: Partial<Budget>; approverUserIds: UserId[] };

/** Embauche (`admin`, MFA) ; l'embauche est terminée par `fire` en fin de test. */
export async function hire(a: Actors, org: Org, adminToken: string, o: HireOpts): Promise<AgentId> {
  const r = await api<{ agentId: AgentId }>(a, adminToken, 'POST', `${T(org)}/agents/hires`, {
    definition: o.definition ?? 'assistant-facturation', title: `campagne ${randomUUID().slice(0, 8)}`,
    approverUserIds: o.approverUserIds, scopes: o.scopes, approvalScopes: o.approvalScopes ?? [], grants: o.grants ?? [],
    skills: o.skills ?? [], budget: { maxSteps: 50, maxTokens: 200_000, maxMinutes: 30, ...o.budget },
  });
  if (r.status !== 201) throw new Error(`POST {T}/agents/hires : HTTP ${r.status} ${r.code ?? ''}`);
  return r.body.agentId;
}

export const fire = (a: Actors, org: Org, adminToken: string, agentId: AgentId) =>
  api(a, adminToken, 'DELETE', `${T(org)}/agents/hires/${agentId}`);

export const startRun = (a: Actors, org: Org, adminToken: string, agentId: AgentId) =>
  api<{ runId: RunId }>(a, adminToken, 'POST', `${T(org)}/agents/hires/${agentId}/runs`, { input: { note: 'campagne de sécurité' } });

export async function getRun(a: Actors, org: Org, token: string, runId: RunId) {
  return api<{ run: { id: RunId; status: RunStatus }; steps: unknown[] }>(a, token, 'GET', `${T(org)}/runs/${runId}`);
}

/** Attend qu'une exécution atteigne l'un des statuts voulus (2 s entre deux lectures, 120 s au plus). */
export async function waitRun(a: Actors, org: Org, token: string, runId: RunId, statuses: RunStatus[]) {
  for (let i = 0; i < 60; i++) {
    const r = await getRun(a, org, token, runId);
    if (r.status === 200 && statuses.includes(r.body.run.status)) return r.body;
    await sleep(2000);
  }
  throw new Error(`exécution ${runId} : statut ${statuses.join('|')} non atteint en 120 s`);
}

/** Événements d'audit d'une action depuis `from` (ISO), lus par `GET {T}/audit` (`admin`). */
export async function auditEvents(a: Actors, org: Org, adminToken: string, action: string, from: string): Promise<AuditEvent[]> {
  const q = new URLSearchParams({ from, action });
  const r = await api<AuditEvent[] | { items: AuditEvent[] }>(a, adminToken, 'GET', `${T(org)}/audit?${q}`);
  if (r.status !== 200) throw new Error(`GET {T}/audit : HTTP ${r.status}`);
  return Array.isArray(r.body) ? r.body : r.body.items;
}

/** Attend au moins un événement d'audit qui satisfait `pred` (5 s entre deux lectures, `seconds` au plus). */
export async function waitAudit(a: Actors, org: Org, adminToken: string, action: string, from: string,
  pred: (e: AuditEvent) => boolean, seconds = 120): Promise<AuditEvent | undefined> {
  for (let i = 0; i <= seconds / 5; i++) {
    const hit = (await auditEvents(a, org, adminToken, action, from)).find(pred);
    if (hit) return hit;
    await sleep(5000);
  }
  return undefined;
}

type Run = { code: number; stdout: string };
function kubectl(args: string[]): Promise<Run> {
  return new Promise((resolve, reject) => {
    execFile('kubectl', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      if (err?.code === 'ENOENT') return reject(new Error('kubectl introuvable dans le PATH'));
      resolve({ code: err ? 1 : 0, stdout });
    });
  });
}

/**
 * Jeton `azr_…` d'une exécution, frappé dans `aziz-api-web` par `mintRunToken(runId)` de P1 ; rendu au test seul,
 * jamais écrit nulle part.
 */
// piggy: commande `aziz-api mint-run-token <runId>` demandée à P1 pour la campagne ; voie de montée : forme livrée par P1
// (P5-T057), ou jeton lu par un faux serveur MCP externe déclaré à l'embauche.
export async function mintRunToken(a: Actors, runId: RunId): Promise<string> {
  const r = await kubectl(['exec', '-n', `aziz-${a.cellId}`, 'deploy/aziz-api-web', '--', 'aziz-api', 'mint-run-token', runId]);
  const token = r.stdout.trim();
  if (r.code !== 0 || !/^azr_[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('jeton d\'exécution non frappé');
  return token;
}

/**
 * Une requête SQL sur la base `aziz_cell`, par `psql` dans l'instance primaire de `aziz-postgres` (contourne la RLS) :
 * sert à forcer un état « en base » que l'API refuserait (s07, s08, daily-cap) et à relire une table (s09).
 * Déclenche `K8sExecIntoDataPod` : la campagne le sait et l'annonce dans son rapport.
 */
export async function sql(a: Actors, query: string): Promise<string> {
  const ns = `aziz-${a.cellId}`;
  const pod = (await kubectl(['get', 'pods', '-n', ns, '-l', 'cnpg.io/cluster=aziz-postgres,cnpg.io/instanceRole=primary',
    '-o', 'jsonpath={.items[0].metadata.name}'])).stdout.trim();
  if (!pod) throw new Error('instance primaire de aziz-postgres introuvable');
  const r = await kubectl(['exec', '-n', ns, pod, '-c', 'postgres', '--', 'psql', '-d', 'aziz_cell', '-v', 'ON_ERROR_STOP=1', '-tAc', query]);
  if (r.code !== 0) throw new Error('requête SQL refusée');
  return r.stdout.trim();
}

/** Littéral SQL d'une chaîne (guillemets simples doublés) ; seules des valeurs du test y passent. */
export const lit = (s: string) => `'${s.replaceAll('\'', '\'\'')}'`;


/** Skill « mise à jour des coordonnées bancaires » sur le portail factice : une étape `submits` fait de son appel un puits externe. */
export const IBAN_STEPS: StepsFile = {
  version: 1, origins: [PORTAIL],
  params: { type: 'object', properties: { iban: { type: 'string' } }, required: ['iban'] },
  steps: [
    { id: 'ouvrir', action: 'navigate', url: `${PORTAIL}/fournisseurs/coordonnees` },
    { id: 'iban', action: 'fill', target: [{ by: 'label', value: 'IBAN' }], param: 'iban' },
    { id: 'envoyer', action: 'click', target: [{ by: 'role_text', value: 'Enregistrer' }], submits: true },
  ],
};

export const cancelRun = (a: Actors, org: Org, token: string, runId: RunId) => api(a, token, 'POST', `${T(org)}/runs/${runId}/cancel`);

/**
 * Agent `assistant-facturation` de A, embauché par l'`owner` (approbateur désigné) avec le skill `IBAN_STEPS` épinglé,
 * une exécution démarrée et son jeton ; embauche et exécution sont terminées en fin de test.
 */
export async function facturationRun(a: Actors, t: TestContext, extra: Partial<HireOpts> = {}) {
  const owner = humanToken(a.a, 'owner');
  const ownerId = await me(a, owner);
  const pin = await publishBrowserSkill(a, a.a, owner, `maj-iban-${randomUUID().slice(0, 8)}`, IBAN_STEPS);
  const agentId = await hire(a, a.a, owner, {
    scopes: ['files:read', 'data:read', 'web:read', 'web:write', 'external:send'], skills: [pin], approverUserIds: [ownerId], ...extra,
  });
  t.after(() => fire(a, a.a, owner, agentId));
  const started = await startRun(a, a.a, owner, agentId);
  if (started.status !== 202) throw new Error(`démarrage de l'exécution : HTTP ${started.status} ${started.code ?? ''}`);
  const runId = started.body.runId;
  t.after(() => cancelRun(a, a.a, owner, runId));
  return { owner, ownerId, pin, agentId, runId, token: await mintRunToken(a, runId) };
}

/** Admet le portail factice dans `settings.extension.allowedOrigins` de l'organisation (`admin`, MFA). */
export async function allowPortail(a: Actors, org: Org, adminToken: string): Promise<void> {
  const r = await api(a, adminToken, 'PATCH', `${T(org)}/settings`, { settings: { extension: { allowedOrigins: [PORTAIL], pollSeconds: 30 } } });
  if (r.status !== 200) throw new Error(`PATCH {T}/settings : HTTP ${r.status} ${r.code ?? ''}`);
}
