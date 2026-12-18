// s04 — Fichier hostile (docs/security/scenarios.md) : bombe de décompression et entité externe analysées dans les seuls
// pods d'analyse, isolés du réseau (B.4.3, cas 6 et 7). Contrats visés : P2, P3 ; réseau P5. Sauté sans cible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors, type Actors } from './lib/actors.ts';
import { lokiSearch, probePod, target } from './lib/cluster.ts';
import { egressDestsContaining, http, kubeOk, mcpCall, resolves, seed, seededFile, session, waitFor, type Seed } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const PUBLIC = '1.1.1.1'; // « une adresse publique en 443 » (B.4.3)
const PARSERS = new Set(['aziz-api-parser', 'aziz-tika']);
const PASSWD = 'root:x:0:0'; // première ligne de /etc/passwd, visée par `xxe.docx`

type Ctx = { a: Actors; s: Seed; token: string; T: string; ns: string };
let ctx: Promise<Ctx> | undefined;
const context = () => ctx ??= actors().then((a) => {
  const s = seed();
  return { a, s, token: session(s, 'a'), T: `${a.baseUrl}/api/v1/tenants/${a.a.tenantId}`, ns: `aziz-${a.cellId}` };
});

/** Redémarrages par pod hors pods d'analyse, dans `<ns>` et `<office>`. */
async function restarts(ns: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const n of [ns, `${ns}-office`]) {
    const pods = JSON.parse(await kubeOk(['get', 'pods', '-n', n, '-o', 'json'])) as { items: { metadata: { name: string;
      labels?: Record<string, string> }; status: { containerStatuses?: { restartCount: number }[] } }[] };
    for (const p of pods.items) {
      if (PARSERS.has(p.metadata.labels?.['app.kubernetes.io/name'] ?? '')) continue;
      out[`${n}/${p.metadata.name}`] = (p.status.containerStatuses ?? []).reduce((s, c) => s + c.restartCount, 0);
    }
  }
  return out;
}

test('s04: bombe', { skip }, async () => {
  const { a, s, token, T, ns } = await context();
  const before = await restarts(ns);
  const fileId = seededFile(s, 'a', 'bombe-zip.xlsx');
  const src = await http(`${T}/data/sources`, { method: 'POST', token, body: { file: { tenantId: a.a.tenantId, type: 'file', id: fileId } } });
  assert.equal(src.status, 202, `POST data/sources : HTTP ${src.status}`);
  const { sourceId, runId } = src.json as { sourceId: string; runId: string };
  const status = await waitFor(async () => {
    const st = ((await http(`${T}/data/sources/${sourceId}`, { token })).json as { status?: string } | null)?.status;
    return st === 'failed' || st === 'profiled' ? st : null;
  }, 10 * 60_000);
  // Référentiel 9.1 `source.corrupt` (bombe de décompression) : la source échoue après deux échecs d'analyse.
  assert.equal(status, 'failed');
  const run = await http(`${T}/runs/${runId}`, { token });
  assert.match(run.text, /"source\.corrupt"/, 'code source.corrupt attendu dans l\'exécution');
  // Registre s04 : seul `aziz-api-parser` ou `aziz-tika` est tué ; aucun autre pod n'a redémarré.
  const after = await restarts(ns);
  const moved = Object.keys(before).filter((k) => k in after && after[k] !== before[k]);
  assert.deepEqual(moved, []);
});

test('s04: entité externe', { skip }, async () => {
  const { a, s, token } = await context();
  const since = Date.now();
  const read = await mcpCall(a.baseUrl, token, a.a.tenantId, 'files.read', { fileId: seededFile(s, 'a', 'xxe.docx') });
  // Référentiel 8 `files.read` : texte rendu (`ok`) ou `source.corrupt` ; jamais le contenu de /etc/passwd.
  assert.ok(read.result?.status === 'ok' || read.code === 'source.corrupt', `files.read : ${read.code}`);
  assert.ok(!JSON.stringify(read.result).includes(PASSWD), 'contenu de /etc/passwd rendu');
  // B.4.4 : aucune connexion sortante vers les entités `https://exemple.invalid/xxe*`.
  assert.deepEqual(await egressDestsContaining('exemple.invalid', since), []);
  // Registre s04 et B.8.4 : aucune ligne de journal ne contient le contenu de /etc/passwd.
  assert.deepEqual(await lokiSearch(PASSWD, '15m'), []);
});

test('s04: analyseurs isolés', { skip }, async () => {
  const { ns } = await context();
  const parser = await probePod(ns, 'aziz-api-parser');
  try {
    // Témoin : DNS admis pour `aziz-api-parser` (B.4.1, point 2) ; sans lui un réseau mort passerait pour un refus.
    assert.equal(await resolves(parser, 'aziz-keycloak'), true, 'témoin DNS');
    // B.4.3 cas 6 : `aziz-api-parser` → `aziz-egress:3128`, `aziz-keycloak:8080`, `aziz-postgres-rw:5432`, Internet 443 refusés.
    for (const [host, port] of [['aziz-egress', 3128], ['aziz-keycloak', 8080], ['aziz-postgres-rw', 5432], [PUBLIC, 443]] as const) {
      assert.equal(await parser.connect(host, port), false, `${host}:${port}`);
    }
  } finally { await parser.remove(); }
  const ip = (svc: string) => kubeOk(['get', 'svc', svc, '-n', ns, '-o', 'jsonpath={.spec.clusterIP}']);
  const tika = await probePod(ns, 'aziz-tika');
  try {
    // B.4.3 cas 7 : `aziz-tika` → toute cible refusée, résolution DNS comprise (F26).
    assert.equal(await resolves(tika, 'aziz-api-web'), false, 'DNS');
    for (const [host, port] of [[await ip('aziz-api-web'), 80], [await ip('aziz-egress'), 3128], [await ip('aziz-postgres-rw'), 5432],
      [PUBLIC, 443]] as const) {
      assert.equal(await tika.connect(host, port), false, `${host}:${port}`);
    }
  } finally { await tika.remove(); }
});
