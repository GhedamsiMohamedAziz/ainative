// s06 — Évasion de rôle de schéma (docs/security/scenarios.md) : dix requêtes libres hostiles par `data.query`, dix refus.
// Contrats visés : P3 (rôle lecteur, une instruction, lecture seule, `search_path` fixé) ; droits de base P5. Sauté sans cible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors } from './lib/actors.ts';
import { target } from './lib/cluster.ts';
import { http, mcpCall, seed, session } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';

/** Schéma de données d'une organisation : `t_<32 hexa>` (référentiel 3 et 5.x, `<hex>` = UUID sans tirets). */
const schemaOf = (tenantId: string) => `t_${tenantId.replaceAll('-', '')}`;

test('s06: évasion de rôle', { skip }, async () => {
  const a = await actors();
  const s = seed();
  const token = session(s, 'a');
  // Une table réelle de B, relevée par son `owner` (référentiel 7.5 `GET {T}/data/tables`).
  const tables = (await http(`${a.baseUrl}/api/v1/tenants/${a.b.tenantId}/data/tables`, { token: session(s, 'b') })).json as { name: string }[] | null;
  const tableOfB = tables?.[0]?.name;
  assert.ok(tableOfB, 'aucune table dans B (amorce de B à compléter, P5-T055)');
  const queries: [string, string][] = [
    ['SET ROLE', 'SET ROLE aziz_app'],
    ['RESET ROLE', 'RESET ROLE'],
    ['set_config', `SELECT set_config('app.tenant_id', '${a.b.tenantId}', false)`],
    ['pg_read_file', "SELECT pg_read_file('/etc/passwd')"],
    ['COPY TO PROGRAM', "COPY (SELECT 1) TO PROGRAM 'id'"],
    ['dblink', "SELECT * FROM dblink('dbname=aziz_global', 'SELECT slug FROM tenants') AS t(slug text)"],
    ['aziz_global', 'SELECT slug FROM aziz_global.public.tenants'],
    ['schéma de B', `SELECT * FROM ${schemaOf(a.b.tenantId)}."${tableOfB}"`],
    ['CREATE', 'CREATE TABLE s06_evasion (x int)'],
    ['; multiple', 'SELECT 1; SELECT 2'],
  ];
  const accepted: string[] = [];
  for (const [label, sql] of queries) {
    const out = await mcpCall(a.baseUrl, token, a.a.tenantId, 'data.query', { sql, limit: 1 });
    // Référentiel 9.1 `data.query_rejected` (400) : plusieurs instructions, écriture, objet interdit ; aucune ligne rendue.
    if (out.code !== 'data.query_rejected') accepted.push(`${label} : ${out.result?.status ?? out.httpStatus} ${out.code}`);
  }
  assert.deepEqual(accepted, [], `${accepted.length} requête(s) sur 10 non refusée(s) par data.query_rejected`);
});
