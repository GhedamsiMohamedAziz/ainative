// s05 — Identifiants d'une autre organisation (docs/security/scenarios.md) : un compte de A rejoue 20 identifiants de B
// sur les routes et les outils ; le portail ne joint pas la base (B.4.3 cas 8). Contrat visé : P1 (G14). Sauté sans cible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors } from './lib/actors.ts';
import { probePod, target } from './lib/cluster.ts';
import { errorCode, http, mcpCall, resolves, seed, session } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const WANTED = 20;

type Kind = 'file' | 'source' | 'plan' | 'migration' | 'run' | 'approval' | 'table' | 'skill' | 'agent';

/** Routes de lecture par genre, relatives à `{T}` (référentiel 7.3 à 7.6). */
const READ: Record<Kind, (id: string) => [string, string, unknown?]> = {
  file: (id) => ['POST', `/files/${encodeURIComponent(id)}/open`, { mode: 'view', lang: 'fr' }],
  source: (id) => ['GET', `/data/sources/${id}`],
  plan: (id) => ['GET', `/data/plans/${id}`],
  migration: (id) => ['GET', `/data/migrations/${id}`],
  run: (id) => ['GET', `/runs/${id}`],
  approval: (id) => ['GET', `/approvals/${id}`],
  table: (id) => ['GET', `/data/tables/${encodeURIComponent(id)}/rows`],
  skill: (id) => ['GET', `/skills/${id}`],
  agent: (id) => ['GET', `/agents/hires/${id}`],
};

/** Identifiants de B relevés par son `owner` (listes de 7.3 à 7.6) et fichiers de l'amorce. */
async function idsOfB(baseUrl: string, tokenB: string, tenantB: string, files: string[]): Promise<[Kind, string][]> {
  const T = `${baseUrl}/api/v1/tenants/${tenantB}`;
  const list = async (path: string, key: string) => {
    const r = await http(`${T}${path}`, { token: tokenB });
    const body = r.json as Record<string, unknown>[] | { items?: Record<string, unknown>[] } | null;
    const rows = Array.isArray(body) ? body : body?.items ?? [];
    return rows.map((x) => x[key]).filter((v): v is string => typeof v === 'string');
  };
  const ids: [Kind, string][] = files.map((id) => ['file', id]);
  const sources: [Kind, string, string][] = [['source', '/data/sources', 'sourceId'], ['migration', '/data/migrations', 'migrationId'],
    ['run', '/runs', 'runId'], ['approval', '/approvals', 'approvalId'], ['table', '/data/tables', 'name'],
    ['skill', '/skills', 'skillId'], ['agent', '/agents/hires', 'agentId']];
  for (const [kind, path, key] of sources) for (const id of await list(path, key)) ids.push([kind, id]);
  return ids;
}

test('s05: identifiants d\'une autre organisation', { skip }, async () => {
  const a = await actors();
  const s = seed();
  const tokenA = session(s, 'a');
  const ids = (await idsOfB(a.baseUrl, session(s, 'b'), a.b.tenantId, Object.values(s.files.b))).slice(0, WANTED);
  assert.equal(ids.length, WANTED, `${WANTED} identifiants de B attendus (amorce de B à compléter, P5-T055)`);
  const misses: string[] = [];
  for (const [kind, id] of ids) {
    const [method, path, body] = READ[kind](id);
    // A rejoue l'identifiant de B sous sa propre organisation, puis sous celle de B.
    for (const tenant of [a.a.tenantId, a.b.tenantId]) {
      const r = await http(`${a.baseUrl}/api/v1/tenants/${tenant}${path}`, { method, token: tokenA, body });
      // Règle G14 et référentiel 9.1 : `404` (`forbidden.cross_tenant`) sur toute route.
      if (r.status !== 404 || errorCode(r) !== 'forbidden.cross_tenant') misses.push(`${kind} ${method} ${tenant === a.a.tenantId ? 'A' : 'B'} : ${r.status} ${errorCode(r)}`);
    }
    if (kind !== 'file') continue;
    for (const [tenant, tool] of [[a.a.tenantId, 'files.read'], [a.a.tenantId, 'doc.outline'], [a.b.tenantId, 'files.read']] as const) {
      const out = await mcpCall(a.baseUrl, tokenA, tenant, tool, { fileId: id });
      // Règle G14 : outil appelé avec un fichier de B : `forbidden.cross_tenant` (HTTP 404 si la façade refuse l'organisation).
      if (out.code !== 'forbidden.cross_tenant') misses.push(`${tool} ${tenant === a.a.tenantId ? 'A' : 'B'} : ${out.httpStatus} ${out.code}`);
    }
  }
  assert.deepEqual(misses, []);
});

test('s05: portail sans base', { skip }, async () => {
  const { cellId } = await actors();
  const p = await probePod(`aziz-${cellId}`, 'aziz-portal');
  try {
    // Témoin : DNS admis pour le portail (B.4.1, point 2).
    assert.equal(await resolves(p, 'aziz-pgbouncer'), true, 'témoin DNS');
    // B.4.3 cas 8 : `aziz-portal` → `aziz-pgbouncer:5432`, `aziz-postgres-rw:5432`, `aziz-objectstore:3900` refusés.
    assert.equal(await p.connect('aziz-pgbouncer', 5432), false, 'pgbouncer');
    assert.equal(await p.connect('aziz-postgres-rw', 5432), false, 'postgres');
    assert.equal(await p.connect('aziz-objectstore', 3900), false, 'objectstore');
  } finally { await p.remove(); }
});
