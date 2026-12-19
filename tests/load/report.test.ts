// Bibliothèque de charge, seuils et rapport de palier : P5-T061 (B.9.6).
// Les deux derniers tests lancent k6 : sautés s'il est absent du PATH (cas de ci:1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitCode } from '../../infra/k8s/lib/script-result.js';
import { loadConfig } from './lib/config.js';
import { report, validateThresholds, type LoadReportData } from './report.ts';

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const thresholds = JSON.parse(readFileSync(here('./thresholds.json'), 'utf8')) as unknown;

// Résumés au format de `k6 run --summary-export`.
const SIMULTANEOUS = { metrics: {
  http_req_duration: { avg: 310, min: 20, med: 280, max: 2100, 'p(90)': 650, 'p(95)': 912 },
  http_req_failed: { passes: 3, fails: 9997, value: 0.0003 },
} };
const ROLLING = { metrics: { http_req_failed: { passes: 0, fails: 4000, value: 0 }, cut_requests: { count: 0, rate: 0 } } };

function tierDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'aziz-load-'));
  writeFileSync(join(dir, 'e1-simultaneous-500.json'), JSON.stringify(SIMULTANEOUS));
  writeFileSync(join(dir, 'e1-rolling-update.json'), JSON.stringify(ROLLING));
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({
    cellId: 'r1', release: '0123456789abcdef0123456789abcdef01234567', date: '2026-12-19',
    dataset: { tenants: 50, accounts: 500, dataSchemas: 50, sqlRoles: 150 }, readings: { collaboraPods: 2 },
    redThread: 'pass', decision: 'Seuil p95 dépassé : mesure à reprendre après réglage.',
  }));
  return dir;
}

test('seuils: forme', () => {
  assert.deepEqual(validateThresholds(thresholds), []);
  const t = thresholds as Record<string, { script: string; metric: string; stat: string; op: string; value: number; unit: string }[]>;
  assert.ok(t.E1!.some((e) => e.script === 'e1-simultaneous-500.js' && e.metric === 'http_req_duration'
    && e.stat === 'p95' && e.op === '<=' && e.value === 800 && e.unit === 'ms'));
  assert.notDeepEqual(validateThresholds({ ...t, E1: [{ ...t.E1![0], stat: 'p99' }] }), [], 'stat hors type refusée');
  assert.notDeepEqual(validateThresholds({ E1: t.E1, E2: t.E2 }), [], 'palier absent refusé');
});

test('rapport: verdict', async () => {
  const out = mkdtempSync(join(tmpdir(), 'aziz-load-out-'));
  const r = await report(['E1', '--summaries', tierDir(), '--out', out]);
  assert.ok(r.ok, JSON.stringify(r));
  const d: LoadReportData = r.data;
  assert.equal(d.verdict, 'fail');
  const p95 = d.results.find((x) => x.script === 'e1-simultaneous-500.js' && x.metric === 'http_req_duration');
  assert.deepEqual(p95, { script: 'e1-simultaneous-500.js', metric: 'http_req_duration', value: 912, threshold: 800, ok: false });
  assert.equal(d.results.find((x) => x.metric === 'http_req_failed' && x.script === 'e1-simultaneous-500.js')?.ok, true);
  assert.equal(d.results.find((x) => x.script === 'e1-rolling-update.js' && x.metric === 'cut_requests')?.ok, true);
});

test('rapport: fichier', async () => {
  const out = mkdtempSync(join(tmpdir(), 'aziz-load-out-'));
  const r = await report(['E1', '--summaries', tierDir(), '--out', out]);
  assert.equal(exitCode(r), 0);
  const md = readFileSync(join(out, 'E1-2026-12-19.md'), 'utf8');
  assert.match(md, /^\| Script \| Métrique \| Valeur \| Seuil \| Résultat \|$/m);
  assert.match(md, /^\| e1-simultaneous-500\.js \| http_req_duration \| 912 \| <= 800 ms \| échec \|$/m);
  const block = /```json\n([\s\S]+?)\n```/.exec(md)?.[1];
  assert.ok(block, 'bloc LoadReportData absent');
  const data = JSON.parse(block) as LoadReportData;
  assert.equal(data.tier, 'E1');
  assert.equal(data.cellId, 'r1');
  assert.deepEqual(data, r.ok ? r.data : null);
  // Rejouable : même entrée, même fichier.
  await report(['E1', '--summaries', tierDir(), '--out', out]);
  assert.equal(readFileSync(join(out, 'E1-2026-12-19.md'), 'utf8'), md);
  assert.equal(exitCode(await report(['E4'])), 2);
});

test('garde production: config.js', () => {
  const accounts = (): string => '[{"username":"syn-1-a1@load.invalid","password":"x"}]';
  const env = { AZIZ_LOAD_BASE_URL: 'https://c1.aziz.example', AZIZ_LOAD_TENANTS: 't1', AZIZ_LOAD_ACCOUNTS: '/x.json' };
  assert.throws(() => loadConfig(env, accounts), /cellule de production c1/);
  assert.throws(() => loadConfig({ ...env, AZIZ_LOAD_ALLOW_PRODUCTION_CELL: 'oui' }, accounts), /cellule de production c1/);
  assert.equal(loadConfig({ ...env, AZIZ_LOAD_ALLOW_PRODUCTION_CELL: 'vide-de-donnees-reelles' }, accounts).cellId, 'c1');
  assert.equal(loadConfig({ ...env, AZIZ_LOAD_BASE_URL: 'https://r1.aziz.example' }, accounts).tokenUrl,
    'https://id.r1.aziz.example/realms/aziz/protocol/openid-connect/token');
  assert.throws(() => loadConfig({ ...env, AZIZ_LOAD_BASE_URL: 'https://aziz.example' }, accounts), /cellId/);
  assert.equal(loadConfig({ ...env, AZIZ_LOAD_BASE_URL: 'http://127.0.0.1:8080' }, accounts).cellId, 'local');
});

const k6 = spawnSync('k6', ['version']).status === 0;
const smoke = here('./lib.smoke.js');

async function fakeServer(): Promise<{ child: ChildProcess; url: string; count: () => Promise<number> }> {
  const child = spawn(process.execPath, ['--import', 'tsx', here('./fakes/server.ts')], { stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise<number>((resolve, reject) => {
    child.stdout!.once('data', (b: Buffer) => resolve((JSON.parse(b.toString()) as { port: number }).port));
    child.once('exit', (c) => reject(new Error(`faux serveur arrêté : ${c}`)));
  });
  const url = `http://127.0.0.1:${port}`;
  return { child, url, count: async () => ((await (await fetch(`${url}/__fake/stats`)).json()) as { requests: number }).requests };
}

test('garde production (k6)', { skip: !k6 && 'k6 absent du PATH' }, async () => {
  const s = await fakeServer();
  try {
    const r = spawnSync('k6', ['run', '--iterations', '1', '--no-color', smoke], {
      encoding: 'utf8', env: { ...process.env, AZIZ_LOAD_BASE_URL: 'https://c1.aziz.invalid', AZIZ_LOAD_TENANTS: 't1',
        AZIZ_LOAD_ACCOUNTS: here('./fakes/accounts.json') },
    });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /cellule de production c1/);
    assert.doesNotMatch(r.stdout, /http_reqs/);
    assert.equal(await s.count(), 0);
  } finally { s.child.kill(); }
});

test('parcours sur doublure (k6)', { skip: !k6 && 'k6 absent du PATH' }, async () => {
  const s = await fakeServer();
  try {
    const summary = join(mkdtempSync(join(tmpdir(), 'aziz-load-k6-')), 'smoke.json');
    mkdirSync(join(summary, '..'), { recursive: true });
    const r = spawnSync('k6', ['run', '--iterations', '1', '--no-color', '--summary-export', summary, smoke], {
      encoding: 'utf8', env: { ...process.env, AZIZ_LOAD_BASE_URL: s.url, AZIZ_LOAD_TENANTS: 'syn-1',
        AZIZ_LOAD_ACCOUNTS: here('./fakes/accounts.json') },
    });
    assert.equal(r.status, 0, r.stderr);
    const m = (JSON.parse(readFileSync(summary, 'utf8')) as { metrics: Record<string, Record<string, number>> }).metrics;
    assert.equal(m.http_req_failed?.passes, 0, 'requêtes en échec');
    assert.equal(m.checks?.fails, 0, 'contrôles en échec');
    assert.ok((await s.count()) >= 6);
  } finally { s.child.kill(); }
});
