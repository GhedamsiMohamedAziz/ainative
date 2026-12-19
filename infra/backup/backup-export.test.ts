// P5-T043 : `aziz-backup-export` (B.6.2, règles 1 à 6) sur doublures : base par motif de requête, seau en mémoire.
// Le rendu de base/backup est contrôlé hors grappe (kubectl kustomize, kubectl dans le PATH).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { backupExport, type ExportIo, type Row, type Sql, type Store } from './backup-export.ts';

const NOW = new Date('2027-03-15T02:10:07Z');
const TEMOIN = '0195c2d4-7b3e-7a10-9c41-5f2e8d6a1b90';
const HEX = TEMOIN.replaceAll('-', '');
/** Chaîne qu'une ligne de données porte et qu'aucune sortie ne doit recopier. */
const CONTENT = 'CONTENU-7f3a';

const ANCHORS: Row[] = [
  { day: '2027-03-12', row_count: '120', digest: 'a'.repeat(64), exported_at: null },
  { day: '2027-03-13', row_count: '98', digest: 'b'.repeat(64), exported_at: null },
  { day: '2027-03-14', row_count: '131', digest: 'c'.repeat(64), exported_at: null },
];

/** Base de cellule : chaque requête est rendue selon son motif ; les lignes portent des colonnes de contenu. */
function cellDb(sent: string[], anchors = ANCHORS): Sql {
  return async (text, params = []) => {
    sent.push(text);
    if (/FROM audit_anchors/.test(text)) return anchors.filter((a) => String(a.day) < String(params[0]));
    if (/FROM schema_migrations/.test(text)) return [{ name: '202703101130__p3_change_sets.sql' }];
    if (/pg_stat_archiver/.test(text)) return [{ server_version: '18.1', last_archived_wal: '00000001000000A30000004F',
      last_archived_time: new Date('2027-03-15T02:08:41Z'), failed_count: '0' }];
    if (/FROM memberships/.test(text)) return [{ count: '42' }];
    if (/pg_namespace/.test(text)) return [{ count: '2' }];
    if (/pg_roles/.test(text)) return [{ count: '9' }];
    if (/FROM secrets/.test(text)) return [{ key_id: 'k20270115a' }];
    if (/FROM data_sources/.test(text)) return [{ file_id: 'b7c1', version_id: 'v3', sha256: '9'.repeat(64), name: `${CONTENT}.xlsx`, profile: { x: CONTENT } }];
    if (/FROM migrations/.test(text)) return [{ id: '0195c2e0-11aa-7c05-b3d2-6e0f1a2b3c4d', table_names: ['factures'], report: CONTENT }];
    if (text.includes(`"t_${HEX}"."factures"`)) return [{ count: '100' }];
    if (/FROM approvals/.test(text)) return [{ id: '0195c2e1-52f0-7d11-a0c4-1b2c3d4e5f60', status: 'approved', args_digest: 'e'.repeat(64),
      args: { to: CONTENT }, summary_params: { s: CONTENT } }];
    if (/FROM skills/.test(text)) return [{ id: '0195c2e2-9d3b-7e22-8f15-2c3d4e5f6a71', version: 1, digest: '4'.repeat(64), body: CONTENT, name: CONTENT }];
    throw new Error(`requête inattendue : ${text}`);
  };
}

function globalDb(sent: string[], temoin = true): Sql {
  return async (text) => {
    sent.push(text);
    if (/FROM schema_migrations/.test(text)) return [{ name: '202701041000__p1_tenants.sql' }];
    if (/slug = 'aziz-temoin'/.test(text)) return temoin ? [{ id: TEMOIN, name: CONTENT }] : [];
    if (/FROM tenants/.test(text)) return [{ count: '3' }];
    throw new Error(`requête inattendue : ${text}`);
  };
}

function memStore(initial: Record<string, string> = {}): Store & { objects: Map<string, string>; writes: string[] } {
  const objects = new Map(Object.entries(initial));
  const writes: string[] = [];
  return {
    objects, writes,
    keys: async () => new Set(objects.keys()),
    read: async (key) => { const v = objects.get(key); if (v === undefined) throw new Error(`absent : ${key}`); return v; },
    write: async (key, body) => { writes.push(key); objects.set(key, body); },
  };
}

function io(over: Partial<ExportIo> & { sent?: string[] } = {}): ExportIo {
  const sent = over.sent ?? [];
  return { cellId: 'c1', release: '3f9c2a71d0b84e6fa1c5e7d92b40c8f6a7e1d233', now: NOW, cell: cellDb(sent), global: globalDb(sent),
    store: memStore(), lastBaseBackupEndedAt: async () => '2027-03-15T01:06:12Z', ...over };
}

const anchorFile = (a: Row) => JSON.stringify({ version: 1, cellId: 'c1', day: a.day, rowCount: Number(a.row_count), digest: a.digest,
  exportedAt: '2027-03-13T02:10:00Z' });

test('export: ancres manquantes', async () => {
  const store = memStore();
  const r = await backupExport(io({ store }));
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.data.anchorsWritten, ['2027-03-12', '2027-03-13', '2027-03-14']);
  for (const a of ANCHORS) {
    const [y, m] = String(a.day).split('-');
    const body = store.objects.get(`anchors/${y}/${m}/${String(a.day)}.json`);
    assert.ok(body, `ancre ${String(a.day)} absente`);
    assert.ok(!body.includes('\n'), 'une ligne');
    assert.deepEqual(JSON.parse(body), { version: 1, cellId: 'c1', day: a.day, rowCount: Number(a.row_count), digest: a.digest,
      exportedAt: NOW.toISOString() });
  }
  // Le jour en cours n'est pas clos : jamais d'ancre.
  const today = await backupExport(io({ store, cell: cellDb([], [...ANCHORS, { day: '2027-03-15', row_count: '1', digest: 'd'.repeat(64) }]) }));
  assert.ok(today.ok);
  assert.deepEqual(today.data.anchorsWritten, []);
});

test('export: ancre altérée', async () => {
  const [first, second] = ANCHORS;
  assert.ok(first && second);
  const store = memStore({ 'anchors/2027/03/2027-03-12.json': anchorFile(first),
    'anchors/2027/03/2027-03-13.json': anchorFile({ ...second, digest: 'f'.repeat(64) }) });
  const before = new Map(store.objects);
  const r = await backupExport(io({ store }));
  assert.equal(r.ok, false);
  assert.ok(!r.ok);
  assert.equal(r.error.code, 'check_failed');
  assert.match(r.error.message, /AuditAnchorMismatch/);
  assert.equal(r.error.details?.day, '2027-03-13');
  assert.deepEqual(store.writes, [], 'rien écrit');
  assert.deepEqual(store.objects, before);
  // rowCount seul différent : de même.
  const store2 = memStore({ 'anchors/2027/03/2027-03-12.json': anchorFile({ ...first, row_count: '121' }) });
  const r2 = await backupExport(io({ store: store2 }));
  assert.ok(!r2.ok && r2.error.code === 'check_failed');
  assert.deepEqual(store2.writes, []);
});

test('export: reçu unique', async () => {
  const receipt = '{"version":1,"day":"2027-03-14","marque":"premier"}';
  const store = memStore({ 'receipts/2027/03/2027-03-14.json': receipt });
  const r = await backupExport(io({ store }));
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.receipt, 'existing');
  assert.equal(store.objects.get('receipts/2027/03/2027-03-14.json'), receipt);
  assert.ok(!store.writes.includes('receipts/2027/03/2027-03-14.json'));
  // Ancres existantes et concordantes : inchangées, rien de réécrit.
  const again = await backupExport(io({ store }));
  assert.ok(again.ok);
  assert.deepEqual(again.data.anchorsWritten, []);
  assert.equal(store.writes.length, 3);
});

test('export: reçu complet', async () => {
  const store = memStore();
  const r = await backupExport(io({ store }));
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.receipt, 'written');
  const body = store.objects.get('receipts/2027/03/2027-03-14.json');
  assert.ok(body && !body.includes('\n'));
  assert.deepEqual(JSON.parse(body), {
    version: 1, cellId: 'c1', day: '2027-03-14', writtenAt: NOW.toISOString(), release: '3f9c2a71d0b84e6fa1c5e7d92b40c8f6a7e1d233',
    schemaHead: { cell: '202703101130__p3_change_sets.sql', global: '202701041000__p1_tenants.sql' },
    postgres: { serverVersion: '18.1', lastArchivedWal: '00000001000000A30000004F', lastArchivedAt: '2027-03-15T02:08:41.000Z',
      failedArchives: 0, lastBaseBackupEndedAt: '2027-03-15T01:06:12Z' },
    anchorsWritten: ['2027-03-12', '2027-03-13', '2027-03-14'],
    counts: { tenants: 3, activeAccounts: 42, dataSchemas: 2, sqlRoles: 9 },
    keyIds: ['k20270115a'],
    witnesses: { tenantId: TEMOIN, source: { fileId: 'b7c1', versionId: 'v3', sha256: '9'.repeat(64) },
      migration: { id: '0195c2e0-11aa-7c05-b3d2-6e0f1a2b3c4d', tableNames: ['factures'], rowCounts: [100] },
      approval: { id: '0195c2e1-52f0-7d11-a0c4-1b2c3d4e5f60', status: 'approved', argsDigest: 'e'.repeat(64) },
      skill: { id: '0195c2e2-9d3b-7e22-8f15-2c3d4e5f6a71', version: 1, digest: '4'.repeat(64) } },
  });
  // Règle 5 : Cluster illisible ⇒ null ; base globale ailleurs ⇒ schemaHead.global null, témoins null (sans annuaire).
  const store2 = memStore();
  const r2 = await backupExport(io({ store: store2, global: null, lastBaseBackupEndedAt: async () => null }));
  assert.ok(r2.ok, JSON.stringify(r2));
  const second = JSON.parse(store2.objects.get('receipts/2027/03/2027-03-14.json') ?? '{}') as Record<string, Record<string, unknown>>;
  assert.equal(second.postgres?.lastBaseBackupEndedAt, null);
  assert.equal(second.schemaHead?.global, null);
  assert.equal(second.witnesses, null);
  // Sans organisation témoin : witnesses null.
  const store3 = memStore();
  const sent: string[] = [];
  assert.ok((await backupExport(io({ store: store3, global: globalDb(sent, false) }))).ok);
  assert.equal((JSON.parse(store3.objects.get('receipts/2027/03/2027-03-14.json') ?? '{}') as { witnesses: unknown }).witnesses, null);
  // Version déployée inconnue (aziz-cell-release absente) : ancres écrites, reçu refusé (code 3).
  const store4 = memStore();
  const r4 = await backupExport(io({ store: store4, release: undefined }));
  assert.ok(!r4.ok && r4.error.code === 'precondition');
  assert.equal(store4.writes.filter((k) => k.startsWith('anchors/')).length, 3);
  assert.ok(!store4.writes.some((k) => k.startsWith('receipts/')));
});

test('export: sans contenu', async () => {
  const store = memStore();
  const r = await backupExport(io({ store }));
  assert.ok(r.ok);
  for (const [key, body] of store.objects) assert.ok(!body.includes(CONTENT), `${key} recopie une valeur de ligne`);
  assert.ok(!JSON.stringify(r).includes(CONTENT), 'ScriptResult');
  const w = (JSON.parse(store.objects.get('receipts/2027/03/2027-03-14.json') ?? '{}') as { witnesses: Record<string, unknown> }).witnesses;
  // Identifiants, décomptes et empreintes seulement : aucune clé hors du type Witnesses.
  assert.deepEqual(Object.keys(w).sort(), ['approval', 'migration', 'skill', 'source', 'tenantId']);
  assert.deepEqual(Object.keys(w.source as object).sort(), ['fileId', 'sha256', 'versionId']);
  assert.deepEqual(Object.keys(w.approval as object).sort(), ['argsDigest', 'id', 'status']);
  assert.deepEqual(Object.keys(w.skill as object).sort(), ['digest', 'id', 'version']);
  // Table témoin absente (P3 non migrée) : le témoin manque, le reste du reçu est écrit.
  const base = cellDb([]);
  const noP3: Sql = async (text, params) => {
    if (/FROM (data_sources|migrations)\b/.test(text)) throw Object.assign(new Error('relation does not exist'), { code: '42P01' });
    return base(text, params);
  };
  const store2 = memStore();
  assert.ok((await backupExport(io({ store: store2, cell: noP3 }))).ok);
  const w2 = (JSON.parse(store2.objects.get('receipts/2027/03/2027-03-14.json') ?? '{}') as { witnesses: Record<string, unknown> }).witnesses;
  assert.deepEqual(Object.keys(w2).sort(), ['approval', 'skill', 'tenantId']);
  // Nom de table témoin non conforme : jamais injecté dans une requête.
  const evil: Sql = async (text, params) => /FROM migrations/.test(text)
    ? [{ id: '0195c2e0-11aa-7c05-b3d2-6e0f1a2b3c4d', table_names: ['x"; DROP TABLE secrets; --'] }] : base(text, params);
  const r3 = await backupExport(io({ store: memStore(), cell: evil }));
  assert.ok(!r3.ok && r3.error.code === 'check_failed');
});

test('export: aucune écriture en base', async () => {
  const sent: string[] = [];
  const r = await backupExport(io({ sent, cell: cellDb(sent), global: globalDb(sent) }));
  assert.ok(r.ok);
  assert.ok(sent.length >= 10, `${sent.length} requêtes`);
  for (const q of sent) assert.match(q, /^\s*SELECT\b/i, q);
  for (const q of sent) assert.doesNotMatch(q, /;\s*\S/, `plusieurs instructions : ${q}`);
});

// --- Rendu de base/backup : la tâche, son rôle, sa politique ---
const K8S = fileURLToPath(new URL('../k8s/', import.meta.url));
type Obj = { kind: string; metadata: { name: string }; spec?: Record<string, unknown>; rules?: { apiGroups: string[]; resources: string[]; resourceNames?: string[]; verbs: string[] }[] };

test('export: tâche, rôle et montages', () => {
  const r = spawnSync('kubectl', ['kustomize', 'base/backup'], { cwd: K8S, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const objs = parseAllDocuments(r.stdout).map((d) => d.toJS() as Obj);
  const cron = objs.find((o) => o.kind === 'CronJob' && o.metadata.name === 'aziz-backup-export');
  assert.ok(cron, 'CronJob aziz-backup-export absente');
  const spec = cron.spec as { schedule: string; timeZone?: string; concurrencyPolicy: string;
    jobTemplate: { spec: { backoffLimit: number; template: { spec: { serviceAccountName: string; containers: { name: string; args: string[];
      volumeMounts: { name: string }[] }[]; volumes: { name: string; secret?: { secretName: string }; projected?: unknown }[] } } } } };
  assert.equal(spec.schedule, '10 2 * * *');
  assert.equal(spec.timeZone, 'Etc/UTC');
  assert.equal(spec.concurrencyPolicy, 'Forbid');
  assert.equal(spec.jobTemplate.spec.backoffLimit, 1, '2 essais');
  const pod = spec.jobTemplate.spec.template.spec;
  assert.equal(pod.serviceAccountName, 'aziz-backup-export');
  assert.deepEqual(pod.containers[0]?.args, ['backup-export']);
  assert.equal(pod.containers[0]?.name, 'backup-export', 'conteneur lu par AuditAnchorMismatch');
  // « Terminé quand » : la tâche ne monte que aziz-postgres-prov et aziz-objectstore-anchors (s17, assertion 2).
  assert.deepEqual(pod.volumes.filter((v) => v.secret).map((v) => v.secret?.secretName).sort(), ['aziz-objectstore-anchors', 'aziz-postgres-prov']);
  assert.ok(!pod.volumes.some((v) => v.projected), 'aucun volume projeté');
  assert.ok(!r.stdout.includes('aziz-api-master-key'));
  // Rôle : `get` sur la seule ressource Cluster aziz-postgres (PSE-08, F31).
  const role = objs.find((o) => o.kind === 'Role' && o.metadata.name === 'aziz-backup-export');
  assert.deepEqual(role?.rules, [{ apiGroups: ['postgresql.cnpg.io'], resources: ['clusters'], resourceNames: ['aziz-postgres'], verbs: ['get'] }]);
  assert.ok(!objs.some((o) => o.kind === 'ClusterRole' || o.kind === 'ClusterRoleBinding'), 'aucun droit de grappe');
  assert.ok(objs.some((o) => o.kind === 'RoleBinding' && o.metadata.name === 'aziz-backup-export'));
  assert.ok(objs.some((o) => o.kind === 'NetworkPolicy' && o.metadata.name === 'aziz-backup-export'));
});
