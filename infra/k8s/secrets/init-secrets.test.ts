// Tests de init-secrets.ts (P5-T041) : faux kubectl de test/fakes/secrets/, dossiers temporaires seulement.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initSecrets, MANAGED } from './init-secrets.js';
import { exitCode, type ScriptResult } from '../lib/script-result.js';

const fakes = fileURLToPath(new URL('../test/fakes/', import.meta.url));
const k8sDir = fileURLToPath(new URL('../', import.meta.url));
const savedEnv = { ...process.env };
const now = new Date('2026-12-18T10:00:00Z');
let work = '';

type Item = { kind: string; metadata: { name: string; namespace: string; annotations?: Record<string, string> };
  data: Record<string, string> };

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'aziz-init-secrets-'));
  process.env.PATH = `${join(fakes, 'secrets')}:${savedEnv.PATH ?? ''}`;
  process.env.FAKE_KUBECTL_LOG = join(work, 'log');
  process.env.FAKE_KUBECTL_STDIN = join(work, 'stdin');
  process.env.FAKE_KUBECTL_SECRETS = '';
  delete process.env.FAKE_KUBECTL_SECRET_JSON;
  writeFileSync(join(work, 'k3s-token'), 'K10jeton-de-grappe-essai::server:abc\n');
  writeFileSync(join(work, 'etcd-key'), 'Y2xlLWRlLWNoaWZmcmVtZW50LWV0Y2QtZXNzYWktMzI=\n');
  process.env.AZIZ_K3S_TOKEN_FILE = join(work, 'k3s-token');
  process.env.AZIZ_ETCD_KEY_FILE = join(work, 'etcd-key');
});
afterEach(() => {
  process.env = { ...savedEnv };
  rmSync(work, { recursive: true, force: true });
});

// Lance le script dans le processus ; capture la sortie standard (io.out) et la sortie d'erreur.
async function run(args: string[], stdin = '', cellsDir = join(fakes, 'cell-env')) {
  let out = '';
  let err = '';
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((s: string | Uint8Array) => { err += String(s); return true; }) as typeof process.stderr.write;
  let result: ScriptResult<{ created: string[]; existing: string[] }>;
  try {
    result = await initSecrets(args, { out: (s) => { out += s; }, stdin: async () => stdin, cellsDir, now });
  } finally {
    process.stderr.write = write;
  }
  return { result, out, err, code: exitCode(result) };
}

const log = () => (existsSync(join(work, 'log')) ? readFileSync(join(work, 'log'), 'utf8') : '');
const applied = (): Item[] => JSON.parse(readFileSync(join(work, 'stdin'), 'utf8')).items as Item[];
const decode = (item: Item) =>
  Object.fromEntries(Object.entries(item.data).map(([k, v]) => [k, Buffer.from(v, 'base64').toString('utf8')]));
const byName = (items: Item[], name: string) => {
  const item = items.find((i) => i.metadata.name === name);
  assert.ok(item, `${name} absent`);
  return decode(item);
};

test('secrets: formats', async () => {
  const { code, result } = await run(['c1']);
  assert.equal(code, 0);
  const items = applied();
  assert.deepEqual(items.map((i) => i.metadata.name).sort(), [...MANAGED].sort());
  assert.ok(items.every((i) => i.kind === 'Secret' && i.metadata.namespace === 'aziz-c1'));
  assert.deepEqual(result.ok && result.data, { created: [...MANAGED], existing: [] });
  // Création seule : jamais `apply`, qui recopierait les données dans l'annotation last-applied.
  assert.match(log(), /^create -o name -f -$/m);
  assert.doesNotMatch(log(), /^apply/m);
  const PW = /^[A-Za-z0-9]{32}$/;
  for (const [name, user] of [['aziz-postgres-owner', 'aziz_owner'], ['aziz-postgres-app', 'aziz_app'],
    ['aziz-postgres-prov', 'aziz_prov'], ['aziz-postgres-keycloak', 'keycloak'], ['aziz-keycloak-admin', 'aziz-bootstrap']] as const) {
    const s = byName(items, name);
    assert.equal(s.username, user);
    assert.match(s.password ?? '', PW, name);
  }
  const clients = byName(items, 'aziz-keycloak-clients');
  assert.match(clients.portal ?? '', /^[A-Za-z0-9]{48}$/);
  assert.match(clients.api ?? '', /^[A-Za-z0-9]{48}$/);
  const master = byName(items, 'aziz-api-master-key');
  assert.equal(master.current, 'k20261218a');
  assert.match(master.current ?? '', /^k[0-9]{8}[a-z]$/);
  assert.equal(Buffer.from(master.k20261218a ?? '', 'base64').length, 32);
  assert.deepEqual(Object.keys(master).sort(), ['current', 'k20261218a']);
  const app = byName(items, 'aziz-postgres-app');
  assert.equal(app['uri-cell'], `postgres://aziz_app:${app.password}@aziz-pgbouncer:5432/aziz_cell?sslmode=require`);
  assert.equal(app['uri-global'], `postgres://aziz_app:${app.password}@aziz-pgbouncer:5432/aziz_global?sslmode=require`);
  const prov = byName(items, 'aziz-postgres-prov');
  assert.equal(prov.uri, `postgres://aziz_prov:${prov.password}@aziz-pgbouncer:5432/aziz_cell?sslmode=require`);
  const owner = byName(items, 'aziz-postgres-owner');
  assert.equal(owner.uri, `postgres://aziz_owner:${owner.password}@aziz-postgres-rw:5432/aziz_cell?sslmode=require`);
  assert.equal(owner['uri-global'], `postgres://aziz_owner:${owner.password}@aziz-postgres-rw:5432/aziz_global?sslmode=require`);
  const session = byName(items, 'aziz-portal-session');
  assert.equal(Buffer.from(session.current ?? '', 'base64').length, 32);
  assert.equal(session.previous, '');
  const admin = byName(items, 'aziz-objectstore-admin');
  assert.match(admin['rpc-secret'] ?? '', /^[0-9a-f]{64}$/);
  assert.match(admin['admin-token'] ?? '', /^[A-Za-z0-9]{48}$/);
  for (const name of ['files', 'pg', 'anchors', 'logs']) {
    const key = byName(items, `aziz-objectstore-${name}`);
    assert.match(key['access-key'] ?? '', /^GK[0-9a-f]{24}$/);
    assert.match(key['secret-key'] ?? '', /^[0-9a-f]{64}$/);
  }
  for (const item of items) {
    for (const [file, value] of Object.entries(decode(item))) assert.ok(!value.endsWith('\n'), `${item.metadata.name}/${file}`);
  }
});

test("secrets: jamais d'écrasement", async () => {
  process.env.FAKE_KUBECTL_SECRETS = 'aziz-postgres-app aziz-api-master-key aziz-egress-smtp';
  const { code, result } = await run(['c1']);
  assert.equal(code, 0);
  assert.deepEqual(result.ok && result.data.existing, ['aziz-api-master-key', 'aziz-postgres-app']);
  const names = applied().map((i) => i.metadata.name);
  assert.equal(names.length, MANAGED.length - 2);
  assert.ok(!names.includes('aziz-postgres-app') && !names.includes('aziz-api-master-key'));

  rmSync(join(work, 'log'));
  process.env.FAKE_KUBECTL_SECRETS = MANAGED.join(' ');
  const again = await run(['c1']);
  assert.deepEqual(again.result.ok && again.result.data, { created: [], existing: [...MANAGED].sort() });
  assert.doesNotMatch(log(), /^(apply|create|replace|patch|annotate)/m);

  process.env.FAKE_KUBECTL_SECRETS = '';
  const only = await run(['c1', '--only', 'aziz-portal-session']);
  assert.deepEqual(only.result.ok && only.result.data, { created: ['aziz-portal-session'], existing: [] });
  assert.equal((await run(['c1', '--only', 'aziz-ingress-tls'])).code, 2);
});

test('secrets: rien sur disque', async () => {
  delete process.env.FAKE_KUBECTL_STDIN;
  const tmp = join(work, 'tmp');
  mkdirSync(tmp);
  process.env.TMPDIR = tmp;
  const tree = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort();
  const before = { cwd: tree(process.cwd()), k8s: tree(k8sDir), work: tree(work) };
  const { code } = await run(['c1']);
  assert.equal(code, 0);
  assert.deepEqual(tree(tmp), []);
  assert.deepEqual(tree(process.cwd()), before.cwd);
  assert.deepEqual(tree(k8sDir), before.k8s);
  assert.deepEqual(tree(work), [...before.work, 'log'].sort());
});

const masterJson = (annotation?: string) => JSON.stringify({
  apiVersion: 'v1', kind: 'Secret',
  metadata: { name: 'aziz-api-master-key', namespace: 'aziz-c1', ...(annotation ? { annotations: { 'aziz.io/escrow-printed': annotation } } : {}) },
  data: { current: Buffer.from('k20261218a').toString('base64'),
    k20261218a: Buffer.from(Buffer.alloc(32, 7).toString('base64')).toString('base64') },
});

test('secrets: lot unique', async () => {
  process.env.FAKE_KUBECTL_SECRETS = MANAGED.join(' ');
  writeFileSync(join(work, 'master.json'), masterJson());
  process.env.FAKE_KUBECTL_SECRET_JSON = join(work, 'master.json');
  const first = await run(['c1', '--escrow']);
  assert.equal(first.code, 0);
  const lines = first.out.split('\n');
  assert.equal(lines[0], 'AZIZ — LOT DE SÉQUESTRE — cellule c1 — 2026-12-18 — exemplaire à imprimer en 2 copies');
  const four = [
    '1. key_id courant        : k20261218a',
    `2. clé maîtresse         : ${Buffer.alloc(32, 7).toString('base64')}`,
    '3. jeton de grappe k3s   : K10jeton-de-grappe-essai::server:abc',
    "4. clé de chiffrement des secrets d'etcd : Y2xlLWRlLWNoaWZmcmVtZW50LWV0Y2QtZXNzYWktMzI=",
  ];
  assert.deepEqual(lines.slice(1, 5), four);
  assert.equal(lines[5], '5. phrase du disque hors site : (à compléter à la main par le dépositaire)');
  const digest = createHash('sha256').update(four.join('\n')).digest('hex');
  assert.equal(lines[6], `empreinte du lot (SHA-256 des lignes 1 à 4) : ${digest}`);
  assert.match(log(), /^annotate secret aziz-api-master-key -n aziz-c1 aziz\.io\/escrow-printed=k20261218a --overwrite$/m);

  writeFileSync(join(work, 'master.json'), masterJson('k20261218a'));
  const second = await run(['c1', '--escrow']);
  assert.equal(second.code, 3);
  assert.doesNotMatch(second.out + second.err, /LOT DE SÉQUESTRE|AAAAAAAA|Bwc/);
});

const bundle = (digest?: string) => {
  const four = [
    '1. key_id courant        : k20261101a',
    `2. clé maîtresse         : ${Buffer.alloc(32, 9).toString('base64')}`,
    '3. jeton de grappe k3s   : K10autre',
    "4. clé de chiffrement des secrets d'etcd : ZXRjZA==",
  ];
  return ['AZIZ — LOT DE SÉQUESTRE — cellule c1 — 2026-11-01 — exemplaire à imprimer en 2 copies', ...four,
    '5. phrase du disque hors site : (à compléter à la main par le dépositaire)',
    `empreinte du lot (SHA-256 des lignes 1 à 4) : ${digest ?? createHash('sha256').update(four.join('\n')).digest('hex')}`, ''].join('\n');
};

test('secrets: relecture du lot', async () => {
  const bad = await run(['c1', '--from-escrow'], bundle('0'.repeat(64)));
  assert.equal(bad.code, 1);
  assert.doesNotMatch(log(), /^(apply|create|annotate)/m);
  assert.ok(!existsSync(join(work, 'stdin')));

  const good = await run(['c1', '--from-escrow'], bundle());
  assert.equal(good.code, 0);
  const master = applied().find((i) => i.metadata.name === 'aziz-api-master-key');
  assert.ok(master);
  assert.deepEqual(decode(master), { current: 'k20261101a', k20261101a: Buffer.alloc(32, 9).toString('base64') });
  assert.equal(master.metadata.annotations?.['aziz.io/escrow-printed'], 'k20261101a');
  assert.equal(applied().length, MANAGED.length);
});

test('secrets: global seulement si migrateur', async () => {
  const cells = join(work, 'cells');
  mkdirSync(join(cells, 'c1'), { recursive: true });
  const env = readFileSync(join(fakes, 'cell-env/c1/cell.env'), 'utf8');
  writeFileSync(join(cells, 'c1/cell.env'), env.replace('IS_GLOBAL_MIGRATOR=true', 'IS_GLOBAL_MIGRATOR=false'));
  assert.equal((await run(['c1'], '', cells)).code, 0);
  const owner = byName(applied(), 'aziz-postgres-owner');
  assert.deepEqual(Object.keys(owner).sort(), ['password', 'uri', 'username']);
});

test('secrets: aucune valeur sur la sortie', async () => {
  const { out, err, code } = await run(['c1']);
  assert.equal(code, 0);
  const output = out + err;
  for (const item of applied()) {
    for (const [file, value] of Object.entries(decode(item))) {
      if (file === 'username' || file === 'current' && item.metadata.name === 'aziz-api-master-key' || value === '') continue;
      assert.ok(!output.includes(value), `${item.metadata.name}/${file} apparaît sur une sortie`);
      assert.ok(!output.includes(item.data[file] ?? ''), `${item.metadata.name}/${file} (base64) apparaît sur une sortie`);
    }
  }
  assert.ok(err.length > 0, 'la progression passe par la sortie d\'erreur');
});
