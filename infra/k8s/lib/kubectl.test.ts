import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kustomize, apply, assertCellContext, replace } from './kubectl.js';
import { exitCode, type OpsErrorCode } from './script-result.js';

const fakes = fileURLToPath(new URL('../test/fakes/', import.meta.url));
const savedEnv = { ...process.env };
let work = '';

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'aziz-kubectl-'));
  process.env.PATH = `${fakes}:${savedEnv.PATH ?? ''}`;
  process.env.FAKE_KUBECTL_LOG = join(work, 'log');
  process.env.FAKE_KUBECTL_STDIN = join(work, 'stdin');
  delete process.env.FAKE_KUBECTL_NS_LABEL;
  delete process.env.FAKE_KUBECTL_NS_ABSENT;
});
afterEach(() => {
  process.env = { ...savedEnv };
  rmSync(work, { recursive: true, force: true });
});

test('kustomize rend le YAML', async () => {
  const r = await kustomize('cells/e1/app');
  assert.equal(readFileSync(join(work, 'log'), 'utf8'), 'kustomize cells/e1/app --load-restrictor=LoadRestrictionsNone\n');
  assert.deepEqual(r, { ok: true, data: readFileSync(join(fakes, 'kubectl.d/render-e1.yaml'), 'utf8') });
});

test('garde de contexte', async () => {
  const r = await assertCellContext('c1');
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.error.code, 'context_mismatch');
  assert.equal(exitCode(r), 3);
  assert.match(readFileSync(join(work, 'log'), 'utf8'), /^get namespace aziz-c1 /);
  process.env.FAKE_KUBECTL_NS_LABEL = 'c1';
  assert.deepEqual(await assertCellContext('c1'), { ok: true, data: { cellId: 'c1', namespace: 'aziz-c1' } });
  process.env.FAKE_KUBECTL_NS_ABSENT = '1';
  const absent = await assertCellContext('c1');
  assert.equal(!absent.ok && absent.error.code, 'context_mismatch');
  const bad = await assertCellContext('C1;rm');
  assert.equal(!bad.ok && bad.error.code, 'usage');
});

test('codes de retour', () => {
  const codeOf = (code: OpsErrorCode) => exitCode({ ok: false, error: { code, message: '' } });
  assert.equal(exitCode({ ok: true, data: null }), 0);
  assert.equal(codeOf('usage'), 2);
  assert.equal(codeOf('precondition'), 3);
  assert.equal(codeOf('context_mismatch'), 3);
  assert.equal(codeOf('invalid_cell_env'), 3);
  assert.equal(codeOf('dependency_unreachable'), 4);
  assert.equal(codeOf('check_failed'), 1);
  assert.equal(codeOf('rolled_back'), 1);
});

test('aucun secret en sortie', () => {
  const secretValue = 'c2VjcmV0LXRyZXMtc2VjcmV0';
  const secret = { apiVersion: 'v1', kind: 'Secret', metadata: { name: 'aziz-api-master-key', namespace: 'aziz-e1' },
    data: { 'k1.key': secretValue } };
  // Processus séparé : ses deux sorties sont relevées en entier, sans toucher à celles du lanceur de tests.
  const script = `import { apply } from ${JSON.stringify(new URL('./kubectl.ts', import.meta.url).href)};
    const r = await apply(${JSON.stringify([secret])}, { dryRun: 'server' });
    process.stdout.write(JSON.stringify(r) + '\\n');`;
  const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout.trim().split('\n').at(-1) ?? ''),
    { ok: true, data: { applied: ['secret/aziz-api-master-key'] } });
  assert.ok(readFileSync(join(work, 'stdin'), 'utf8').includes(secretValue), 'le manifeste passe par l’entrée standard');
  assert.equal(readFileSync(join(work, 'log'), 'utf8'), 'apply --dry-run=server -o name -f -\n');
  const printed = run.stdout + run.stderr;
  assert.ok(!printed.includes(secretValue), 'valeur du secret imprimée');
  assert.ok(!printed.includes('k1.key'), 'clé du secret imprimée');
  assert.match(run.stderr, /secret\/aziz-api-master-key/);
});

test('remplacement sans double', async () => {
  const secretValue = 'YW5jaWVubmUtdmFsZXVy';
  const r = await replace([{ apiVersion: 'v1', kind: 'Secret',
    metadata: { name: 'aziz-api-master-key', namespace: 'aziz-e1', resourceVersion: '42', managedFields: [{ manager: 'kubectl' }],
      annotations: { 'kubectl.kubernetes.io/last-applied-configuration': `{"data":{"k1":"${secretValue}"}}`, 'aziz.io/x': 'y' } },
    data: { k2: 'bm91dmVsbGU=' } }]);
  assert.deepEqual(r, { ok: true, data: { replaced: ['secret/aziz-api-master-key'] } });
  assert.equal(readFileSync(join(work, 'log'), 'utf8'), 'replace -o name -f -\n');
  const sent = readFileSync(join(work, 'stdin'), 'utf8');
  const item = (JSON.parse(sent) as { items: { metadata: Record<string, unknown> }[] }).items[0];
  assert.ok(!sent.includes(secretValue), 'annotation last-applied recopiée');
  assert.deepEqual(item?.metadata, { name: 'aziz-api-master-key', namespace: 'aziz-e1', resourceVersion: '42',
    annotations: { 'aziz.io/x': 'y' } });
});

test('kubectl absent', async () => {
  process.env.PATH = work;
  const r = await kustomize('cells/e1/app');
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.error.code, 'dependency_unreachable');
  assert.equal(exitCode(r), 4);
});
