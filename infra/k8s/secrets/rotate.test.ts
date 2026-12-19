// Tests de rotate-master-key.ts et rotate-secret.ts (P5-T042) : faux kubectl de test/fakes/rotate/, doublure de
// requête pour la table `secrets`, dossiers temporaires seulement.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rotateMasterKey } from './rotate-master-key.js';
import { rotateSecret } from './rotate-secret.js';
import { exitCode, type ScriptResult } from '../lib/script-result.js';

const fakes = fileURLToPath(new URL('../test/fakes/', import.meta.url));
const cellsDir = join(fakes, 'cell-env');
const savedEnv = { ...process.env };
const now = new Date('2027-03-01T10:00:00Z');
const OLD_KEY = Buffer.alloc(32, 7).toString('base64');
const LAST_APPLIED = 'kubectl.kubernetes.io/last-applied-configuration';
let work = '';

type Item = { metadata: { name: string; resourceVersion?: string; annotations?: Record<string, string> };
  data: Record<string, string> };

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'aziz-rotate-'));
  process.env.PATH = `${join(fakes, 'rotate')}:${savedEnv.PATH ?? ''}`;
  process.env.FAKE_KUBECTL_LOG = join(work, 'log');
  process.env.FAKE_KUBECTL_DIR = work;
  process.env.FAKE_KUBECTL_WORKLOADS = ['deployment/aziz-api-web', 'deployment/aziz-api-worker', 'deployment/aziz-api-parser',
    'deployment/aziz-pgbouncer', 'deployment/aziz-portal', 'deployment/aziz-keycloak', 'statefulset/aziz-opencloud',
    'statefulset/aziz-objectstore'].join(' ');
});
afterEach(() => {
  process.env = { ...savedEnv };
  rmSync(work, { recursive: true, force: true });
});

const enc = (v: string) => Buffer.from(v, 'utf8').toString('base64');
function storeSecret(name: string, files: Record<string, string>, annotations: Record<string, string> = {}) {
  writeFileSync(join(work, `${name}.json`), JSON.stringify({ apiVersion: 'v1', kind: 'Secret', type: 'Opaque',
    metadata: { name, namespace: 'aziz-c1', resourceVersion: '7', annotations, managedFields: [{ manager: 'kubectl' }] },
    data: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, enc(v)])) }));
}
const masterKey = (extra: Record<string, string> = {}) => storeSecret('aziz-api-master-key',
  { current: 'k20270115a', k20270115a: OLD_KEY, ...extra },
  { 'aziz.io/escrow-printed': 'k20270115a', [LAST_APPLIED]: `{"data":{"k20270115a":"${enc(OLD_KEY)}"}}` });

const log = () => (existsSync(join(work, 'log')) ? readFileSync(join(work, 'log'), 'utf8') : '');
const replaced = (): Item => {
  const list = JSON.parse(readFileSync(join(work, 'replaced.json'), 'utf8')) as { items: Item[] };
  assert.equal(list.items.length, 1);
  return list.items[0] as Item;
};
const decode = (item: Item) =>
  Object.fromEntries(Object.entries(item.data).map(([k, v]) => [k, Buffer.from(v, 'base64').toString('utf8')]));

// Lance un script dans le processus et capture sa sortie d'erreur (la sortie standard ne porte que le résultat).
async function run<T>(fn: () => Promise<ScriptResult<T>>) {
  let err = '';
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((s: string | Uint8Array) => { err += String(s); return true; }) as typeof process.stderr.write;
  let result: ScriptResult<T>;
  try { result = await fn(); } finally { process.stderr.write = write; }
  return { result, err, printed: err + JSON.stringify(result), code: exitCode(result) };
}
const absent = (printed: string, values: string[]) => {
  for (const v of values) {
    assert.ok(!printed.includes(v), 'une valeur de secret apparaît sur une sortie');
    assert.ok(!printed.includes(enc(v)), 'une valeur de secret (base64) apparaît sur une sortie');
  }
};
const queries: { sql: string; params: unknown[] }[] = [];
const query = (count: number) => async (sql: string, params: unknown[]) => { queries.push({ sql, params }); return count; };

test('rotation: nouvelle clé courante', async () => {
  masterKey();
  const r = await run(() => rotateMasterKey(['c1'], { cellsDir, now, query: query(0) }));
  assert.equal(r.code, 0);
  assert.deepEqual(r.result.ok && r.result.data, { current: 'k20270301a', readable: ['k20270115a', 'k20270301a'] });
  const item = replaced();
  const files = decode(item);
  assert.deepEqual(Object.keys(files).sort(), ['current', 'k20270115a', 'k20270301a']);
  assert.equal(files.current, 'k20270301a');
  assert.equal(files.k20270115a, OLD_KEY);
  assert.equal(Buffer.from(files.k20270301a ?? '', 'base64').length, 32);
  assert.equal(item.metadata.resourceVersion, '7');
  // Nouvelle impression du lot autorisée ; aucun double des anciennes données dans l'annotation last-applied.
  assert.equal(item.metadata.annotations?.['aziz.io/escrow-printed'], undefined);
  assert.equal(item.metadata.annotations?.[LAST_APPLIED], undefined);
  const lines = log().split('\n');
  const at = (re: RegExp) => lines.findIndex((l) => re.test(l));
  assert.ok(at(/^replace -o name -f -$/) > 0);
  assert.ok(at(/^rollout restart deployment\/aziz-api-web deployment\/aziz-api-worker -n aziz-c1$/) > at(/^replace/));
  assert.doesNotMatch(log(), /^(apply|create|patch)/m);
  absent(r.printed, [OLD_KEY, files.k20270301a ?? '']);

  // Seconde rotation le même jour : lettre suivante.
  masterKey({ k20270301a: Buffer.alloc(32, 1).toString('base64') });
  const again = await run(() => rotateMasterKey(['c1'], { cellsDir, now, query: query(0) }));
  assert.equal(again.result.ok && again.result.data.current, 'k20270301b');
});

test('rotation: retrait refusé', async () => {
  masterKey({ current: 'k20270301a', k20270301a: Buffer.alloc(32, 1).toString('base64') });
  queries.length = 0;
  const r = await run(() => rotateMasterKey(['c1', '--retire', 'k20270115a'], { cellsDir, now, query: query(3) }));
  assert.equal(r.code, 3);
  assert.deepEqual(queries, [{ sql: 'SELECT count(*) FROM secrets WHERE key_id = $1', params: ['k20270115a'] }]);
  assert.ok(!existsSync(join(work, 'replaced.json')));
  assert.doesNotMatch(log(), /^(replace|rollout|apply|create|patch)/m);
  // La clé courante ne se retire jamais, même sans ligne.
  const current = await run(() => rotateMasterKey(['c1', '--retire', 'k20270301a'], { cellsDir, now, query: query(0) }));
  assert.equal(current.code, 3);
  assert.ok(!existsSync(join(work, 'replaced.json')));
});

test('rotation: retrait accepté', async () => {
  const newKey = Buffer.alloc(32, 1).toString('base64');
  masterKey({ current: 'k20270301a', k20270301a: newKey });
  const r = await run(() => rotateMasterKey(['c1', '--retire', 'k20270115a'], { cellsDir, now, query: query(0) }));
  assert.equal(r.code, 0);
  assert.deepEqual(r.result.ok && r.result.data, { current: 'k20270301a', readable: ['k20270301a'], retired: 'k20270115a' });
  assert.deepEqual(decode(replaced()), { current: 'k20270301a', k20270301a: newKey });
  absent(r.printed, [OLD_KEY, newKey]);
});

test('rotation: secrets exclus', async () => {
  for (const name of ['aziz-api-master-key', 'aziz-ingress-tls']) {
    const r = await run(() => rotateSecret(['c1', name], { cellsDir }));
    assert.equal(r.code, 2, name);
  }
  assert.equal(log(), '', 'aucun appel à kubectl');
});

test('rotation: lecteurs', async () => {
  const oldPw = 'AncienMotDePasseAncienMotDePasse';
  storeSecret('aziz-postgres-app', { username: 'aziz_app', password: oldPw,
    'uri-cell': `postgres://aziz_app:${oldPw}@aziz-pgbouncer:5432/aziz_cell?sslmode=require`,
    'uri-global': `postgres://aziz_app:${oldPw}@aziz-pgbouncer:5432/aziz_global?sslmode=require` });
  const r = await run(() => rotateSecret(['c1', 'aziz-postgres-app'], { cellsDir }));
  assert.equal(r.code, 0);
  assert.deepEqual(r.result.ok && r.result.data, { secret: 'aziz-postgres-app', restarted: ['deployment/aziz-api-web',
    'deployment/aziz-api-worker', 'deployment/aziz-api-parser', 'deployment/aziz-pgbouncer'] });
  const files = decode(replaced());
  const pw = files.password ?? '';
  assert.match(pw, /^[A-Za-z0-9]{32}$/);
  assert.notEqual(pw, oldPw);
  assert.equal(files.username, 'aziz_app');
  assert.equal(files['uri-cell'], `postgres://aziz_app:${pw}@aziz-pgbouncer:5432/aziz_cell?sslmode=require`);
  assert.equal(files['uri-global'], `postgres://aziz_app:${pw}@aziz-pgbouncer:5432/aziz_global?sslmode=require`);
  // Côté serveur d'abord, par l'entrée standard, sous forme de vérificateur SCRAM : le mot de passe ne quitte pas le poste.
  const sql = readFileSync(join(work, 'exec.sql'), 'utf8');
  assert.match(sql, /^ALTER ROLE "aziz_app" PASSWORD 'SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+';\n$/);
  assert.ok(!sql.includes(pw));
  const lines = log().split('\n');
  const at = (re: RegExp) => lines.findIndex((l) => re.test(l));
  assert.match(log(), /^get pods -n aziz-c1 -l cnpg\.io\/cluster=aziz-postgres,cnpg\.io\/instanceRole=primary -o name$/m);
  assert.ok(at(/^exec -i -n aziz-c1 pod\/aziz-postgres-1 -c postgres -- psql /) >= 0);
  assert.ok(at(/^exec -i/) < at(/^replace/) && at(/^replace/) < at(/^rollout restart/));
  assert.match(log(), /^rollout restart deployment\/aziz-api-web deployment\/aziz-api-worker deployment\/aziz-api-parser deployment\/aziz-pgbouncer -n aziz-c1$/m);
  assert.equal(lines.filter((l) => l.startsWith('rollout restart')).length, 1, 'rien d\'autre redémarré');
  absent(r.printed, [oldPw, pw]);

  // Clé de seau : nouvelle paire, importée par la tâche aziz-objectstore-buckets rejouée, puis l'écrivain redémarré.
  rmSync(join(work, 'log'));
  storeSecret('aziz-objectstore-files', { 'access-key': `GK${'a'.repeat(24)}`, 'secret-key': 'b'.repeat(64) });
  writeFileSync(join(work, 'render.yaml'), ['apiVersion: batch/v1', 'kind: Job', 'metadata:', '  name: aziz-objectstore-buckets',
    '  namespace: aziz-c1', 'spec: {}', '---', 'apiVersion: v1', 'kind: Service', 'metadata:', '  name: aziz-objectstore', ''].join('\n'));
  const bucket = await run(() => rotateSecret(['c1', 'aziz-objectstore-files'], { cellsDir }));
  assert.equal(bucket.code, 0);
  assert.deepEqual(bucket.result.ok && bucket.result.data, { secret: 'aziz-objectstore-files', restarted: ['statefulset/aziz-opencloud'] });
  const keys = decode(replaced());
  assert.match(keys['access-key'] ?? '', /^GK[0-9a-f]{24}$/);
  assert.match(keys['secret-key'] ?? '', /^[0-9a-f]{64}$/);
  assert.notEqual(keys['secret-key'], 'b'.repeat(64));
  const created = JSON.parse(readFileSync(join(work, 'created.json'), 'utf8')) as { items: { kind: string }[] };
  assert.deepEqual(created.items.map((i) => i.kind), ['Job']);
  const order = log().split('\n').map((l) => l.split(' ').slice(0, 2).join(' '));
  assert.deepEqual(order.filter((l) => /^(replace|delete|create|wait|rollout)/.test(l)),
    ['replace -o', 'delete job', 'create -o', 'wait --for=condition=complete', 'rollout restart', 'rollout status']);
  absent(bucket.printed, ['b'.repeat(64), keys['secret-key'] ?? '']);
});

test('rotation: session', async () => {
  const old = Buffer.alloc(32, 3).toString('base64');
  storeSecret('aziz-portal-session', { current: old, previous: '' });
  const r = await run(() => rotateSecret(['c1', 'aziz-portal-session'], { cellsDir }));
  assert.equal(r.code, 0);
  assert.deepEqual(r.result.ok && r.result.data, { secret: 'aziz-portal-session', restarted: ['deployment/aziz-portal'] });
  const files = decode(replaced());
  assert.equal(files.previous, old);
  assert.equal(Buffer.from(files.current ?? '', 'base64').length, 32);
  assert.notEqual(files.current, old);
  assert.doesNotMatch(log(), /^exec/m);
  absent(r.printed, [old, files.current ?? '']);
});
