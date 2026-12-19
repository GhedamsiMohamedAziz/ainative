// Tests de deploy.ts (P5-T047) : faux kubectl de test/fakes/deploy/, faux registre en processus
// (test/fakes/registry.ts), fumée remplacée par une doublure ; dossiers temporaires seulement.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deploy, type DeployResult } from './deploy.js';
import { startRegistry } from './test/fakes/registry.js';
import { exitCode, type ScriptResult } from './lib/script-result.js';

const fakes = fileURLToPath(new URL('./test/fakes/', import.meta.url));
const savedEnv = { ...process.env };
const SHA = '3f9c2a71d0b84e6fa1c5e7d92b40c8f6a7e1d233';
const PREV = 'a81d0c5e00000000000000000000000000000001';
const NAMES = ['api', 'portal', 'collabora', 'egress', 'ops'] as const;
const ZERO = `sha256:${'0'.repeat(64)}`;
const digest = (name: string, sha: string) => `sha256:${Buffer.from(`${name}-${sha}`).toString('hex').padEnd(64, '0').slice(0, 64)}`;
let work = '';
let cells = '';
let registry: Awaited<ReturnType<typeof startRegistry>>;
let smokes = 0;

type Obj = { kind: string; metadata: { name: string }; spec?: { replicas?: number } };

const img = (name: string) => `REGISTRY/${name}@${ZERO}`;
const deployment = (name: string, image: string, replicas = 2) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: aziz-c1
spec:
  replicas: ${replicas}
  template:
    spec:
      containers:
        - name: main
          image: ${image}
`;
const job = (name: string, image: string) => `apiVersion: batch/v1
kind: Job
metadata:
  name: ${name}
  namespace: aziz-c1
spec:
  template:
    spec:
      containers:
        - name: main
          image: ${image}
`;
const RENDER = {
  cluster: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: aziz-monitoring\n',
  app: [deployment('aziz-api-web', img('api')), deployment('aziz-api-worker', img('api')),
    deployment('aziz-portal', img('portal')), deployment('aziz-egress', img('egress')),
    deployment('aziz-keycloak', `quay.io/keycloak/keycloak@sha256:${'a'.repeat(64)}`),
    job('aziz-api-migrate', img('api')), job('aziz-keycloak-realm', img('ops'))].join('---\n'),
  office: deployment('aziz-collabora', img('collabora')).replace('aziz-c1', 'aziz-c1-office'),
};

beforeEach(async () => {
  smokes = 0;
  work = mkdtempSync(join(tmpdir(), 'aziz-deploy-'));
  process.env.PATH = `${join(fakes, 'deploy')}:${savedEnv.PATH ?? ''}`;
  process.env.FAKE_KUBECTL_LOG = join(work, 'log');
  process.env.FAKE_KUBECTL_DIR = work;
  for (const [overlay, yaml] of Object.entries(RENDER)) writeFileSync(join(work, `render-${overlay}.yaml`), yaml);
  registry = await startRegistry(Object.fromEntries(NAMES.flatMap((n) =>
    [[`aziz/${n}:${SHA}`, digest(n, SHA)], [`aziz/${n}:${PREV}`, digest(n, PREV)]])));
  cells = join(work, 'cells');
  mkdirSync(join(cells, 'c1'), { recursive: true });
  writeCellEnv((env) => env);
});
afterEach(async () => {
  await registry.close();
  process.env = { ...savedEnv };
  rmSync(work, { recursive: true, force: true });
});

function writeCellEnv(edit: (env: string) => string) {
  const env = readFileSync(join(fakes, 'cell-env/c1/cell.env'), 'utf8').replace(/^REGISTRY=.*$/m, `REGISTRY=${registry.host}/aziz`);
  writeFileSync(join(cells, 'c1/cell.env'), edit(env));
}
const namespace = (annotations: Record<string, string>) =>
  writeFileSync(join(work, 'namespace.json'), JSON.stringify({ metadata: { name: 'aziz-c1', annotations } }));

async function run(args: string[], smoke = true) {
  let err = '';
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((s: string | Uint8Array) => { err += String(s); return true; }) as typeof process.stderr.write;
  let result: ScriptResult<DeployResult>;
  try {
    result = await deploy(args, { cellsDir: cells, smoke: async () => { smokes++; return smoke; } });
  } finally { process.stderr.write = write; }
  return { result, err, code: exitCode(result) };
}
const log = () => (existsSync(join(work, 'log')) ? readFileSync(join(work, 'log'), 'utf8') : '');
/** Entrées de `apply` (sans dry-run) et de `create`, dans l'ordre. */
const sent = (prefix: 'apply' | 'create', mode?: string) => readdirSync(work)
  .filter((f) => f.startsWith(`${prefix}-`) && (!mode || f.endsWith(`-${mode}.json`)))
  .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
  .map((f) => readFileSync(join(work, f), 'utf8'));
const items = (text: string) => (JSON.parse(text) as { items: Obj[] }).items;

test('déploiement: empreintes résolues', async () => {
  namespace({ 'aziz.io/release': PREV });
  const { result, code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 0, JSON.stringify(result));
  assert.ok(result.ok);
  const data = result.data;
  assert.deepEqual(data.release, { gitSha: SHA, images: Object.fromEntries(NAMES.map((n) => [n, digest(n, SHA)])) });
  assert.equal(data.previous, PREV);
  assert.equal(data.rolledBack, false);
  assert.deepEqual(data.steps.map((s) => [s.name, s.ok, s.skipped]),
    ['render', 'dry-run', 'migrate', 'apply', 'rollout', 'realm', 'smoke', 'annotate'].map((n) => [n, true, false]));
  assert.ok(data.steps.every((s) => typeof s.seconds === 'number' && s.seconds >= 0));
  for (const n of NAMES) assert.ok(registry.requests.includes(`HEAD /v2/aziz/${n}/manifests/${SHA}`), n);
  const all = [...sent('apply'), ...sent('create')].join('\n');
  assert.ok(!all.includes(ZERO), 'empreinte nulle restée dans le rendu');
  for (const n of NAMES) assert.ok(all.includes(`${registry.host}/aziz/${n}@${digest(n, SHA)}`), n);
  assert.ok(all.includes(`quay.io/keycloak/keycloak@sha256:${'a'.repeat(64)}`), 'image du verrou inchangée');
  // Ordre : rendu des trois surcouches, validation serveur, migration, application, attente, realm, annotation.
  const lines = log().split('\n');
  const at = (re: RegExp) => lines.findIndex((l) => re.test(l));
  for (const o of ['cluster', 'app', 'office']) assert.ok(at(new RegExp(`^kustomize cells/c1/${o} --load-restrictor=LoadRestrictionsNone$`)) >= 0, o);
  assert.ok(at(/^apply --dry-run=server/) < at(/^wait --for=condition=complete job\/aziz-api-migrate-3f9c2a7 -n aziz-c1 --timeout=900s$/));
  const applyNone = lines.flatMap((l, i) => (/^apply --dry-run=none -o name -f -$/.test(l) ? [i] : []));
  const migrateWait = at(/^wait --for=condition=complete job\/aziz-api-migrate-3f9c2a7 /);
  assert.ok((applyNone[0] ?? -1) < migrateWait && migrateWait < (applyNone[1] ?? -1), 'migration avant toute autre application');
  assert.match(lines[at(/^rollout status/)] ?? '', /--timeout=600s$/);
  assert.ok(at(/^delete job aziz-keycloak-realm -n aziz-c1 --ignore-not-found$/) > at(/^rollout status/));
  assert.match(log(), /^annotate namespace aziz-c1 aziz\.io\/release=3f9c2a71d0b84e6fa1c5e7d92b40c8f6a7e1d233 aziz\.io\/workers-held- --overwrite$/m);
  const release = sent('apply', 'none').map(items).flat().find((o) => o.kind === 'ConfigMap' && o.metadata.name === 'aziz-cell-release');
  assert.deepEqual((release as unknown as { data: unknown }).data, { gitSha: SHA });
  assert.equal(smokes, 1);
  // Aucune commande ne passe par `apply -k`, qui refuse le drapeau de chargement.
  assert.doesNotMatch(log(), /apply -k|apply --kustomize/);
});

test('déploiement: image manquante', async () => {
  await registry.close();
  registry = await startRegistry(Object.fromEntries(NAMES.filter((n) => n !== 'ops').map((n) => [`aziz/${n}:${SHA}`, digest(n, SHA)])));
  writeCellEnv((env) => env);
  const { result, code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 3);
  assert.match(!result.ok ? result.error.message : '', /ops/);
  assert.doesNotMatch(log(), /^(apply|create|delete|annotate)/m);
});

test('déploiement: migration échouée', async () => {
  process.env.FAKE_MIGRATE_FAIL = '1';
  const { result, code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 1);
  assert.equal(!result.ok && result.error.code, 'check_failed');
  const applied = sent('apply', 'none');
  assert.equal(applied.length, 1, 'seule la tâche de migration est appliquée');
  assert.deepEqual(items(applied[0] ?? '{"items":[]}').map((o) => `${o.kind}/${o.metadata.name}`), ['Job/aziz-api-migrate-3f9c2a7']);
  assert.doesNotMatch(log(), /^(create|rollout|annotate)/m);
  assert.equal(smokes, 0);
});

test('déploiement: retour arrière', async () => {
  namespace({ 'aziz.io/release': PREV });
  process.env.FAKE_ROLLOUT_FAIL_ONCE = '1';
  const { result, code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 1);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'rolled_back');
  assert.equal(result.error.details?.rolledBack, true);
  assert.equal(result.error.details?.previous, PREV);
  const applied = sent('apply', 'none');
  const last = applied.at(-1) ?? '';
  for (const n of ['api', 'portal', 'egress', 'collabora']) assert.ok(last.includes(`${registry.host}/aziz/${n}@${digest(n, PREV)}`), n);
  assert.ok(!last.includes(digest('api', SHA)));
  // Jamais de migration défaite ni rejouée pour la version précédente ; aucune annotation.
  assert.ok(!items(last).some((o) => o.kind === 'Job'));
  assert.equal(log().split('\n').filter((l) => l.startsWith('wait --for=condition=complete job/aziz-api-migrate')).length, 1);
  assert.doesNotMatch(log(), /^annotate/m);
});

test('déploiement: rejouable', async () => {
  namespace({ 'aziz.io/release': SHA });
  const { result, code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 0);
  assert.ok(result.ok);
  assert.equal(result.data.previous, SHA);
  assert.ok(result.data.steps.every((s) => s.skipped && s.ok));
  assert.doesNotMatch(log(), /^(kustomize|apply|create|delete|annotate|rollout|wait)/m);
});

test('déploiement: ouvriers retenus', async () => {
  namespace({ 'aziz.io/release': SHA });
  const { code } = await run(['c1', '--release', SHA, '--hold-workers']);
  assert.equal(code, 0, 'même version : retenir les ouvriers reste un changement');
  const objects = sent('apply', 'none').map(items).flat();
  assert.equal(objects.find((o) => o.metadata.name === 'aziz-api-worker')?.spec?.replicas, 0);
  assert.equal(objects.find((o) => o.metadata.name === 'aziz-api-web')?.spec?.replicas, 2);
  assert.match(log(), /^annotate namespace aziz-c1 aziz\.io\/release=\S+ aziz\.io\/workers-held=true --overwrite$/m);

  // Un second déploiement sans l'option rend les répliques.
  rmSync(join(work, 'log'));
  namespace({ 'aziz.io/release': SHA, 'aziz.io/workers-held': 'true' });
  const again = await run(['c1', '--release', SHA]);
  assert.equal(again.code, 0);
  assert.match(log(), /^apply --dry-run=none/m);
  assert.match(log(), /aziz\.io\/workers-held- --overwrite$/m);
});

test('déploiement: hôte non fixé', async () => {
  writeCellEnv((env) => env.replace(/^CELL_HOST=.*$/m, 'CELL_HOST=<à fixer par P5-T013>'));
  const { code } = await run(['c1', '--release', SHA]);
  assert.equal(code, 3);
  assert.equal(log(), '', 'aucun appel à kubectl');
  assert.deepEqual(registry.requests, [], 'aucun appel au registre');
});
