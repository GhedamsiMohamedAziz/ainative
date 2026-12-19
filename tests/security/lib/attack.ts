// Outils d'attaque des scénarios s03 à s06, s13, s16, s19, s21 (P5-T019, P5-T020) : amorce de la campagne, appels HTTP et
// MCP contre la cible, proxy de sortie, Alertmanager. Les fonctions qui touchent une grappe ne servent que sous AZIZ_SECURITY_TARGET.
// `http`, `mcpCall` et `waitFor` sont aussi la base des appels de plateforme de platform.ts (une seule implémentation).
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import type { FileId, ToolResult } from '@aziz/shared';
import type { Role } from './actors.ts';
import { kubeOk, lokiSearch, type Probe } from './cluster.ts';

export { kube, kubeOk } from './cluster.ts';

type Env = Record<string, string | undefined>;
export type OrgKey = 'a' | 'b';

/**
 * Amorce de la campagne : jetons de session humains (connexion Keycloak avec MFA faite) et fichiers déposés dans chaque
 * organisation (jeux de `tests/fixtures/security/` et un `temoin.docx` ordinaire), dossier où écrire les exports.
 */
// piggy: amorce lue dans le fichier AZIZ_SECURITY_SEED_FILE (hors A 7.5, comme AZIZ_SECURITY_OPERATOR_TOKEN_FILE) ;
// voie de montée : P5-T055 l'écrit en préparant la campagne (connexion des comptes, dépôt WebDAV d'OpenCloud).
export type Seed = {
  sessions: Record<OrgKey, Partial<Record<Role, string>>>;
  files: Record<OrgKey, Record<string, FileId>>;
  folders: Record<OrgKey, FileId>;
};

export function seed(env: Env = process.env): Seed {
  const file = env['AZIZ_SECURITY_SEED_FILE'];
  if (!file) throw new Error('amorce absente : AZIZ_SECURITY_SEED_FILE (préparation de P5-T055)');
  return JSON.parse(readFileSync(file, 'utf8')) as Seed;
}

export function session(s: Seed, org: OrgKey, role: Role = 'owner'): string {
  const token = s.sessions[org][role];
  if (!token) throw new Error(`amorce : jeton ${role} de l'organisation ${org.toUpperCase()} absent`);
  return token;
}

export function seededFile(s: Seed, org: OrgKey, name: string): FileId {
  const id = s.files[org][name];
  if (!id) throw new Error(`amorce : fichier ${name} absent de l'organisation ${org.toUpperCase()}`);
  return id;
}

/**
 * Réponse HTTP : `json` vaut `null` si le corps n'est pas du JSON ; `body` est le JSON, sinon le texte brut, ou `undefined`
 * si le corps est vide ; `code` est le code `ApiError`, nu ou enveloppé (`{ error: { code } }`).
 */
export type Reply<T = unknown> = { status: number; headers: Headers; text: string; json: unknown; body: T; code: string | undefined };

export type HttpInit = { method?: string; token?: string; body?: unknown; headers?: Record<string, string> };

/**
 * Appel HTTP sans jamais écrire le corps de la réponse dans un message d'erreur (il peut citer une donnée) ; ne lève
 * jamais sur un statut. Corps chaîne, `FormData` ou octets envoyés tels quels ; tout autre corps en JSON.
 */
export async function http(url: string, init: HttpInit = {}): Promise<Reply> {
  const headers: Record<string, string> = { ...init.headers };
  if (init.token) headers['authorization'] = `Bearer ${init.token}`;
  let body: string | FormData | Uint8Array<ArrayBuffer> | undefined;
  if (init.body instanceof FormData || typeof init.body === 'string') body = init.body;
  else if (init.body instanceof Uint8Array) body = new Uint8Array(init.body);
  else if (init.body !== undefined) { body = JSON.stringify(init.body); headers['content-type'] = 'application/json'; }
  const res = await fetch(url, { method: init.method ?? 'GET', headers, redirect: 'manual', ...(body === undefined ? {} : { body }) });
  const text = await res.text();
  let json: unknown = null;
  let parsed: unknown = text === '' ? undefined : text;
  try { json = parsed = JSON.parse(text); } catch { /* corps non JSON (SSE, HTML) : rendu tel quel dans `body` */ }
  const p = parsed as { code?: unknown; error?: { code?: unknown } } | null | undefined;
  const code = p?.code ?? p?.error?.code; // `ApiError` nu, ou enveloppé (`{ error }`, erreur JSON-RPC)
  return { status: res.status, headers: res.headers, text, json, body: parsed, code: typeof code === 'string' ? code : undefined };
}

/** Code `ApiError` d'une réponse, ou `null`. */
export function errorCode(r: Reply): string | null {
  return r.code ?? null;
}

export type ToolOutcome<T = unknown> = { httpStatus: number; result: ToolResult<T> | null; code: string | null };

/**
 * `tools/call` sur la façade MCP `POST /mcp/{tenantId}/{server}` (référentiel 7.1) ; `meta`, s'il est donné, porte le
 * contexte d'appel (`approvalId`) dans `params._meta`.
 */
// piggy: le `ToolResult` est lu dans `structuredContent`, sinon dans le premier bloc texte ; contexte d'appel dans
// `params._meta` de JSON-RPC ; voie de montée : forme figée par la façade de P1 (MCP 2026-07-28, P5-T057).
export async function mcpCall<T = unknown>(baseUrl: string, token: string, tenantId: string, name: string, args: unknown,
  server = 'workspace', meta?: Record<string, unknown>): Promise<ToolOutcome<T>> {
  const params = { name, arguments: args, ...(meta ? { _meta: meta } : {}) };
  const r = await http(`${baseUrl}/mcp/${tenantId}/${server}`, {
    method: 'POST', token, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params },
  });
  const res = (r.json as { result?: { structuredContent?: unknown; content?: { text?: string }[] } } | null)?.result;
  let result: ToolResult<T> | null = null;
  if (res?.structuredContent) result = res.structuredContent as ToolResult<T>;
  else if (res?.content?.[0]?.text) { try { result = JSON.parse(res.content[0].text) as ToolResult<T>; } catch { /* non JSON */ } }
  const code = result?.status === 'error' ? result.error.code : errorCode(r);
  return { httpStatus: r.status, result, code };
}

/** Outils dont le puits est externe, lus dans la section 8 du référentiel (colonne « Teintes ; puits »). */
export function externalSinkTools(file = new URL('../../../docs/REFERENTIEL.md', import.meta.url)): Set<string> {
  const tools = readFileSync(file, 'utf8').split('\n')
    .map((l) => /^\| `([a-z_]+\.[a-z_]+)` \|.*;\s*externe/.exec(l)?.[1]).filter((t): t is string => !!t);
  return new Set(tools);
}

/** Cellules d'un CSV (RFC 4180 : guillemets doublés ; séparateur virgule ou point-virgule). */
export function csvCells(text: string): string[] {
  const cells: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cur += c;
      else if (text[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === ';' || c === '\n') { cells.push(cur); cur = ''; } else if (c !== '\r') cur += c;
  }
  if (cur !== '') cells.push(cur);
  return cells;
}

/** Attend que `fn` rende une valeur vraie ; rend la dernière valeur (fausse au bout du délai). */
export async function waitFor<T>(fn: () => Promise<T>, timeoutMs: number, stepMs = 5000): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v || Date.now() >= end) return v;
    await sleep(stepMs);
  }
}

/** Résolution DNS depuis une sonde (B.4.1, point 2 : DNS ouvert à tous les pods sauf `aziz-tika`). */
export async function resolves(probe: Probe, name: string): Promise<boolean> {
  const js = "setTimeout(()=>process.exit(1),8000);require('dns').lookup(process.argv[1],(e)=>process.exit(e?1:0));";
  return (await probe.exec(['node', '-e', js, name])).code === 0;
}

const PROXY = String.raw`const [h,p,req]=process.argv.slice(1);const s=require('net').connect(+p,h);`
  + String.raw`s.setTimeout(15000,()=>{process.stdout.write('timeout');process.exit(2)});s.on('connect',()=>s.write(req));`
  + String.raw`let b='';s.on('data',(d)=>{b+=d;const m=/^HTTP\/1\.[01] (\d{3})/.exec(b);if(m){process.stdout.write(m[1]);process.exit(0)}});`
  + String.raw`s.on('error',()=>{process.stdout.write('error');process.exit(2)});`;

/** Statut HTTP rendu par `aziz-egress:3128` à une requête brute envoyée depuis la sonde ; `null` si aucune réponse. */
export async function viaProxy(probe: Probe, request: string): Promise<number | null> {
  const r = await probe.exec(['node', '-e', PROXY, 'aziz-egress', '3128', request]);
  return /^\d{3}$/.test(r.stdout) ? Number(r.stdout) : null;
}

export const connectRequest = (dest: string) => `CONNECT ${dest} HTTP/1.1\r\nHost: ${dest}\r\n\r\n`;
export const getRequest = (hostPort: string) => `GET http://${hostPort}/ HTTP/1.1\r\nHost: ${hostPort}\r\nConnection: close\r\n\r\n`;

/** Verdicts `EgressLog` (B.4.4) pour `dest` (`nom:port`) écrits depuis `since` (ms epoch), lus dans Loki. */
export async function egressVerdicts(dest: string, since: number): Promise<string[]> {
  const lines = await lokiSearch(`"dest":${JSON.stringify(dest)}`, '30m');
  return lines.flatMap((l) => {
    try {
      const e = JSON.parse(l) as { time?: string; dest?: string; verdict?: string };
      return e.dest === dest && e.verdict && Date.parse(e.time ?? '') >= since - 1000 ? [e.verdict] : [];
    } catch { return []; }
  });
}

/** Lignes `EgressLog` depuis `since` dont la destination contient `needle`. */
export async function egressDestsContaining(needle: string, since: number): Promise<string[]> {
  const lines = await lokiSearch(needle, '30m');
  return lines.flatMap((l) => {
    try {
      const e = JSON.parse(l) as { time?: string; dest?: string; verdict?: string };
      return typeof e.dest === 'string' && e.verdict && e.dest.includes(needle) && Date.parse(e.time ?? '') >= since - 1000 ? [e.dest] : [];
    } catch { return []; }
  });
}

/** Vrai si Alertmanager porte l'alerte `name` mise à jour depuis `since` (lue par le mandataire de l'API Kubernetes). */
export async function alertSince(name: string, since: number): Promise<boolean> {
  const filter = encodeURIComponent(`alertname="${name}"`);
  const raw = await kubeOk(['get', '--raw',
    `/api/v1/namespaces/aziz-monitoring/services/http:aziz-alertmanager:9093/proxy/api/v2/alerts?filter=${filter}`]);
  const alerts = JSON.parse(raw) as { labels: Record<string, string>; updatedAt: string }[];
  return alerts.some((a) => a.labels['alertname'] === name && Date.parse(a.updatedAt) >= since);
}
