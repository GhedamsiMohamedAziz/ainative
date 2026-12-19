// `backup-export` (P5-T043 ; B.6.2 règles 1 à 6, B.5.3, B.7) : copie les ancres d'audit closes et écrit le reçu du jour
// dans le seau `aziz-<cellId>-anchors`. Lancé par la CronJob `aziz-backup-export` (image `ops`, commande `backup-export`).
// Lecture seule en base (rôle aziz_prov) : uniquement des SELECT ; aucune valeur de ligne ni octet de fichier n'est recopié,
// seulement identifiants, décomptes et empreintes. Une ancre existante n'est jamais réécrite.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { argv } from 'node:process';
import { pathToFileURL } from 'node:url';
import { call } from '../k8s/lib/kubectl.js';
import { exitCode, fail, ok, type ScriptResult } from '../k8s/lib/script-result.js';

export type Row = Record<string, unknown>;
/** Une requête paramétrée ; rend ses lignes. */
export type Sql = (text: string, params?: unknown[]) => Promise<Row[]>;
/** Seau `-anchors` : clés présentes, lecture, écriture d'un objet. */
export type Store = { keys(): Promise<Set<string>>; read(key: string): Promise<string>; write(key: string, body: string): Promise<void> };
export type ExportIo = {
  cellId: string;
  /** `gitSha` de la ConfigMap `aziz-cell-release` (B.9.2, précision 5) ; absent avant le premier `deploy.ts`. */
  release: string | undefined;
  cell: Sql;
  /** Base `aziz_global` ; `null` si elle est ailleurs (E3) : `schemaHead.global` et `witnesses` valent alors `null`. */
  global: Sql | null;
  store: Store;
  /** Règle 5 : état de la ressource `Cluster` `aziz-postgres` ; `null` si illisible. */
  lastBaseBackupEndedAt: () => Promise<string | null>;
  now: Date;
};

type Digest = string;
export type AuditAnchorFile = { version: 1; cellId: string; day: string; rowCount: number; digest: Digest; exportedAt: string };
export type Witnesses = { tenantId: string;
  source?: { fileId: string; versionId: string; sha256: Digest };
  migration?: { id: string; tableNames: string[]; rowCounts: number[] };
  approval?: { id: string; status: 'approved' | 'rejected'; argsDigest: Digest };
  skill?: { id: string; version: number; digest: Digest } };
export type BackupReceipt = {
  version: 1; cellId: string; day: string; writtenAt: string; release: string;
  schemaHead: { cell: string; global: string | null };
  postgres: { serverVersion: string; lastArchivedWal: string; lastArchivedAt: string; failedArchives: number; lastBaseBackupEndedAt: string | null };
  anchorsWritten: string[];
  counts: { tenants: number; activeAccounts: number; dataSchemas: number; sqlRoles: number };
  keyIds: string[];
  witnesses: Witnesses | null;
};
export type ExportData = { day: string; anchorsWritten: string[]; receipt: 'written' | 'existing' };

const TEMOIN_SLUG = 'aziz-temoin'; // B.6.7 : organisation témoin
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const dayKey = (prefix: 'anchors' | 'receipts', day: string) => `${prefix}/${day.slice(0, 4)}/${day.slice(5, 7)}/${day}.json`;
const str = (v: unknown) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => Number(v ?? 0);
const one = async (sql: Sql, text: string, params?: unknown[]) => (await sql(text, params))[0];
const count = async (sql: Sql, text: string, params?: unknown[]) => num((await one(sql, text, params))?.count);

class Mismatch extends Error {}

/** Témoin absent si sa table n'existe pas encore (partie non migrée : contrôle `skipped` de B.12.2). */
async function optional<T>(read: () => Promise<T | undefined>): Promise<T | undefined> {
  try { return await read(); } catch (e) { if ((e as { code?: string }).code === '42P01') return undefined; throw e; }
}

/** Règle 6 : identifiants, décomptes et empreintes de l'organisation témoin ; chaque colonne est nommée. */
async function witnesses(cell: Sql, global: Sql | null): Promise<Witnesses | null> {
  // piggy: base globale ailleurs (E3) ⇒ témoin introuvable sans annuaire ; voie de montée : copie locale tenant_settings.slug.
  if (!global) return null;
  const tenantId = str((await one(global, `SELECT id FROM tenants WHERE slug = '${TEMOIN_SLUG}'`))?.id);
  if (!tenantId) return null;
  const w: Witnesses = { tenantId };
  const src = await optional(() => one(cell, "SELECT file_id, version_id, sha256 FROM data_sources WHERE tenant_id = $1 AND status <> 'purged' "
    + 'ORDER BY created_at DESC LIMIT 1', [tenantId]));
  if (src) w.source = { fileId: str(src.file_id), versionId: str(src.version_id), sha256: str(src.sha256) };
  const mig = await optional(() => one(cell, "SELECT id, table_names FROM migrations WHERE tenant_id = $1 AND status = 'applied' "
    + 'ORDER BY applied_at DESC NULLS LAST LIMIT 1', [tenantId]));
  if (mig) {
    const tableNames = (mig.table_names as unknown[] | null ?? []).map(String);
    const schema = `t_${tenantId.replaceAll('-', '')}`;
    const bad = [schema, ...tableNames].find((n) => !IDENT.test(n));
    if (bad !== undefined) throw new Mismatch('nom de table témoin non conforme');
    const rowCounts: number[] = [];
    for (const t of tableNames) rowCounts.push(await count(cell, `SELECT count(*) FROM "${schema}"."${t}"`));
    w.migration = { id: str(mig.id), tableNames, rowCounts };
  }
  const appr = await optional(() => one(cell, "SELECT id, status, args_digest FROM approvals WHERE tenant_id = $1 AND status IN ('approved', 'rejected') "
    + 'ORDER BY decided_at DESC NULLS LAST LIMIT 1', [tenantId]));
  if (appr) w.approval = { id: str(appr.id), status: str(appr.status) as 'approved' | 'rejected', argsDigest: str(appr.args_digest) };
  const skill = await optional(() => one(cell, "SELECT id, version, digest FROM skills WHERE tenant_id = $1 AND status = 'published' "
    + 'ORDER BY published_at DESC NULLS LAST, version DESC LIMIT 1', [tenantId]));
  if (skill) w.skill = { id: str(skill.id), version: num(skill.version), digest: str(skill.digest) };
  return w;
}

export async function backupExport(io: ExportIo): Promise<ScriptResult<ExportData>> {
  const exportedAt = io.now.toISOString();
  const today = isoDay(io.now);
  const day = isoDay(new Date(io.now.getTime() - 86_400_000));
  const existing = await io.store.keys();
  // Règle 1 : jours clos (avant aujourd'hui, UTC) ; règle 2 : contrôle de toutes les ancres existantes avant toute écriture.
  const rows = await io.cell('SELECT day::text AS day, row_count::text AS row_count, digest FROM audit_anchors WHERE day < $1::date ORDER BY day', [today]);
  const missing: AuditAnchorFile[] = [];
  for (const r of rows) {
    const anchor: AuditAnchorFile = { version: 1, cellId: io.cellId, day: str(r.day), rowCount: num(r.row_count), digest: str(r.digest), exportedAt };
    const key = dayKey('anchors', anchor.day);
    if (!existing.has(key)) { missing.push(anchor); continue; }
    const stored = JSON.parse(await io.store.read(key)) as Partial<AuditAnchorFile>;
    if (stored.rowCount !== anchor.rowCount || stored.digest !== anchor.digest) {
      return fail('check_failed', 'AuditAnchorMismatch : ancre du seau différente de la base, rien écrit', { day: anchor.day });
    }
  }
  for (const a of missing) await io.store.write(dayKey('anchors', a.day), JSON.stringify(a));
  const anchorsWritten = missing.map((a) => a.day);

  // Règle 3 : un reçu par jour clos, jamais réécrit.
  const receiptKey = dayKey('receipts', day);
  if (existing.has(receiptKey)) return ok({ day, anchorsWritten, receipt: 'existing' });
  if (!io.release) return fail('precondition', 'ConfigMap aziz-cell-release absente : version déployée inconnue, reçu non écrit', { day });

  const head = 'SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1';
  const arch = await one(io.cell, "SELECT current_setting('server_version') AS server_version, last_archived_wal, last_archived_time, failed_count FROM pg_stat_archiver");
  let w: Witnesses | null;
  try { w = await witnesses(io.cell, io.global); } catch (e) {
    if (e instanceof Mismatch) return fail('check_failed', e.message, { day });
    throw e;
  }
  const receipt: BackupReceipt = {
    version: 1, cellId: io.cellId, day, writtenAt: exportedAt, release: io.release,
    schemaHead: { cell: str((await one(io.cell, head))?.name), global: io.global ? str((await one(io.global, head))?.name) || null : null },
    postgres: { serverVersion: str(arch?.server_version), lastArchivedWal: str(arch?.last_archived_wal),
      lastArchivedAt: str(arch?.last_archived_time), failedArchives: num(arch?.failed_count),
      lastBaseBackupEndedAt: await io.lastBaseBackupEndedAt() },
    anchorsWritten,
    counts: {
      // piggy: base globale ailleurs (E3) ⇒ organisations comptées par leurs adhésions ; voie de montée : tenant_settings.
      tenants: io.global ? await count(io.global, "SELECT count(*) FROM tenants WHERE cell_id = $1 AND status <> 'deleted'", [io.cellId])
        : await count(io.cell, 'SELECT count(DISTINCT tenant_id) FROM memberships'),
      activeAccounts: await count(io.cell, "SELECT count(DISTINCT user_id) FROM memberships WHERE status = 'active'"),
      dataSchemas: await count(io.cell, "SELECT count(*) FROM pg_namespace WHERE nspname ~ '^t_[0-9a-f]{32}$'"),
      sqlRoles: await count(io.cell, "SELECT count(*) FROM pg_roles WHERE rolname ~ '^[ta]_[0-9a-f]{32}_'"),
    },
    keyIds: (await io.cell('SELECT DISTINCT key_id FROM secrets ORDER BY key_id')).map((r) => str(r.key_id)),
    witnesses: w,
  };
  await io.store.write(receiptKey, JSON.stringify(receipt));
  return ok({ day, anchorsWritten, receipt: 'written' });
}

// --- Liaisons réelles (pod de la CronJob) : non couvertes par les tests locaux, prouvées par s19 et cluster/restore ---
const SECRETS = '/var/run/secrets/aziz';
const file = (path: string) => readFileSync(path, 'utf8').trim();

type PgClient = { connect(): Promise<void>; end(): Promise<void>; query(q: string, p?: unknown[]): Promise<{ rows: Row[] }> };
async function connect(database: string): Promise<{ sql: Sql; end: () => Promise<void> }> {
  // pg est déclaré par @aziz/infra mais sans types dans ce paquet : import dynamique typé au plus juste.
  const { default: pg } = (await import('pg' as string)) as { default: { Client: new (o: object) => PgClient } };
  // F22 : primaire direct (aziz-postgres-rw), pas PgBouncer. piggy: TLS sans vérification du certificat (sslmode=require
  // de libpq) ; voie de montée : CA de l'opérateur montée et `rejectUnauthorized: true`.
  const client = new pg.Client({ host: 'aziz-postgres-rw', port: 5432, database, user: file(`${SECRETS}/aziz-postgres-prov/username`),
    password: file(`${SECRETS}/aziz-postgres-prov/password`), ssl: { rejectUnauthorized: false }, application_name: 'aziz-backup-export' });
  await client.connect();
  return { sql: async (q, p) => (await client.query(q, p)).rows, end: () => client.end() };
}

/** rclone (image `ops`) contre le seau ; clés lues dans les fichiers montés, passées au seul processus enfant. */
function rcloneStore(cellId: string, endpoint: string): Store {
  const dir = `${SECRETS}/aziz-objectstore-anchors`;
  const env = { ...process.env, RCLONE_CONFIG_A_TYPE: 's3', RCLONE_CONFIG_A_PROVIDER: 'Other', RCLONE_CONFIG_A_ENDPOINT: endpoint,
    RCLONE_CONFIG_A_REGION: 'garage', RCLONE_CONFIG_A_ACCESS_KEY_ID: file(`${dir}/access-key`),
    RCLONE_CONFIG_A_SECRET_ACCESS_KEY: file(`${dir}/secret-key`), RCLONE_S3_NO_CHECK_BUCKET: 'true' };
  const bucket = `a:aziz-${cellId}-anchors`;
  const rclone = (args: string[], input?: string) => new Promise<string>((resolve, reject) => {
    const child = execFile('rclone', args, { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
      if (err) reject(new Error(`rclone ${args[0] ?? ''} a échoué (code ${String(err.code)})`)); else resolve(stdout);
    });
    child.stdin?.end(input ?? '');
  });
  return {
    keys: async () => new Set((await rclone(['lsf', '-R', '--files-only', bucket])).split('\n').filter(Boolean)),
    read: (key) => rclone(['cat', `${bucket}/${key}`]),
    write: async (key, body) => { await rclone(['rcat', `${bucket}/${key}`], body); },
  };
}

async function main(): Promise<ScriptResult<ExportData>> {
  const cellId = process.env.CELL_ID ?? '';
  const endpoint = process.env.OBJECTSTORE_ENDPOINT ?? '';
  if (!cellId || !endpoint) return fail('usage', 'CELL_ID et OBJECTSTORE_ENDPOINT attendus (ConfigMap aziz-cell)');
  let cell: Awaited<ReturnType<typeof connect>>;
  try { cell = await connect('aziz_cell'); } catch { return fail('dependency_unreachable', 'aziz-postgres-rw injoignable (aziz_cell)'); }
  // 3D000 : base absente de cette grappe, donc globale ailleurs (E3).
  const global = await connect('aziz_global').catch((e: { code?: string }) => {
    if (e.code === '3D000') return null;
    throw new Error('aziz-postgres-rw injoignable (aziz_global)');
  });
  try {
    return await backupExport({
      cellId, release: process.env.AZIZ_RELEASE || undefined, cell: cell.sql, global: global?.sql ?? null,
      store: rcloneStore(cellId, endpoint), now: new Date(),
      // Règle 5 : compte de service limité à `get` sur cette ressource (PSE-08, F31). piggy: champ d'état
      // `lastSuccessfulBackup` de l'opérateur, à confirmer à l'installation ; voie de montée : état du greffon Barman Cloud.
      lastBaseBackupEndedAt: async () => {
        const r = await call(['get', 'clusters.postgresql.cnpg.io', 'aziz-postgres', '-o', 'jsonpath={.status.lastSuccessfulBackup}'], 'lecture du Cluster');
        return r.ok && r.data.trim() ? r.data.trim() : null;
      },
    });
  } finally {
    await cell.end();
    await global?.end();
  }
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const startedAt = new Date();
  const result = await main().catch((e: Error) => fail<ExportData>('dependency_unreachable', e.message));
  // B.7 : ligne de fin de tâche, sans contenu (sortie d'erreur) ; B.9.1 : ScriptResult en dernière ligne de la sortie standard.
  process.stderr.write(`${JSON.stringify({ task: 'aziz-backup-export', ok: result.ok, startedAt: startedAt.toISOString(),
    durationSeconds: Math.round((Date.now() - startedAt.getTime()) / 1000), detail: result.ok ? result.data : result.error })}\n`);
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(exitCode(result));
}
