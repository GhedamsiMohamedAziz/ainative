// P5-T044 : règles d'alerte de Prometheus (B.8.3, D 8.3), configuration d'Alertmanager (A 5.14). Lecture des fichiers et
// rendu de cells/e1/cluster (kubectl dans le PATH, hors grappe). `promtool`/`amtool` (binaires officiels de Prometheus)
// contrôlent la syntaxe s'ils sont dans le PATH ou désignés par PROMTOOL et AMTOOL ; sinon le test 4 est sauté.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { readCellEnv } from '../lib/cell-env.js';
import { K8S_DIR, render } from './renders.js';

type Rule = { alert?: string; record?: string; expr: string; for?: string; labels?: Record<string, string>; annotations?: Record<string, string> };
type RuleFile = { groups: { name: string; rules: Rule[] }[] };

/** B.8.3 : 34 noms sur 32 lignes ; 29 fondés sur une métrique (Prometheus), 5 sur les journaux (Loki, P5-T045). */
const METRIC_ALERTS = [
  'WorkloadUnavailable', 'WorkloadDegraded', 'CollaboraPodDown', 'Api5xxHigh', 'ApiLatencyHigh', 'RateLimitedHigh',
  'PostgresPrimaryDown', 'PostgresReplicaLag', 'PostgresConnectionsHigh', 'PostgresDiskHigh', 'WalArchiveFailing',
  'BaseBackupMissing', 'BackupReceiptMissing', 'AuditAnchorMismatch', 'AuditPartitionsLow', 'RestoreDrillStale',
  'EtcdSnapshotStale', 'ObjectStoreDegraded', 'QueueStalled', 'ParserOomKilled', 'ApprovalFatigue', 'NodeNotReady',
  'NodeDiskHigh', 'NodeMemoryHigh', 'CertExpiringSoon', 'MigrateFailed', 'RealmApplyFailed', 'ReleaseSkew', 'CellNearlyFull',
];
const LOG_ALERTS = ['LogSecretLeak', 'K8sExecIntoDataPod', 'K8sSecretReadByHuman', 'EgressDeniedSpike', 'ModelUnavailable'];
/** D 8.3 : `QueueStalled` est porté par deux règles de même nom (seuils et gravités distincts). */
const TWICE = new Set(['QueueStalled']);
/** D 9 et 10.1 point 5 : les seize fiches d'incident. */
const RUNBOOKS = ['node-lost', 'database-full', 'certificate', 'backup-failed', 'cross-tenant-leak', 'secret-in-logs', 'operator-access',
  'collabora', 'queue', 'egress', 'capacity', 'deploy-failed', 'workload-down', 'postgres', 'approval-fatigue', 'critical-cve'];
const FILES = ['availability.yaml', 'backup.yaml', 'data.yaml', 'nodes.yaml', 'security.yaml'];

const RULES_DIR = join(K8S_DIR, 'base/monitoring/prometheus/rules');
const ruleFiles = (): [string, RuleFile][] => readdirSync(RULES_DIR).filter((f) => f.endsWith('.yaml')).sort()
  .map((f) => [f, parse(readFileSync(join(RULES_DIR, f), 'utf8')) as RuleFile]);
const alerts = (): (Rule & { file: string })[] => ruleFiles()
  .flatMap(([file, rf]) => rf.groups.flatMap((g) => g.rules.filter((r) => r.alert).map((r) => ({ ...r, file }))));

/** Rendu du niveau grappe de e1 : fichiers des ConfigMap de supervision après les remplacements de cell.env. */
function renderedFiles(): Record<string, string> {
  const r = render('cells/e1/cluster');
  assert.equal(r.status, 0, r.stderr);
  const out: Record<string, string> = {};
  for (const o of r.objects.filter((x) => x.kind === 'ConfigMap' && x.metadata.namespace === 'aziz-monitoring')) {
    for (const [k, v] of Object.entries((o.data ?? {}) as Record<string, string>)) out[k] = v;
  }
  return out;
}
const e1 = () => {
  const r = readCellEnv('e1');
  assert.ok('env' in r);
  return r.env;
};

test('alertes: noms contractuels', () => {
  assert.equal(METRIC_ALERTS.length + LOG_ALERTS.length, 34);
  assert.equal(new Set([...METRIC_ALERTS, ...LOG_ALERTS]).size, 34);
  const found = alerts().map((r) => r.alert ?? '');
  for (const name of METRIC_ALERTS) {
    const n = found.filter((x) => x === name).length;
    assert.ok(n > 0, `alerte ${name} absente`);
    assert.equal(n, TWICE.has(name) ? 2 : 1, `alerte ${name} : ${n} règles`);
  }
  for (const name of LOG_ALERTS) assert.ok(!found.includes(name), `${name} : règle de journaux (Loki, P5-T045), pas de Prometheus`);
  assert.deepEqual(found.filter((x) => !METRIC_ALERTS.includes(x)), [], 'noms hors de B.8.3');
  assert.deepEqual(ruleFiles().map(([f]) => f), FILES);
  // Aucune règle d'enregistrement ni groupe vide : chaque règle est une alerte.
  for (const [f, rf] of ruleFiles()) for (const g of rf.groups) {
    assert.ok(g.rules.length > 0, `${f} : groupe ${g.name} vide`);
    for (const r of g.rules) assert.ok(r.alert && !r.record, `${f} : règle sans nom d'alerte`);
  }
});

test('alertes: forme', () => {
  for (const r of alerts()) {
    const where = `${r.file} : ${r.alert}`;
    assert.ok(r.labels?.severity === 'page' || r.labels?.severity === 'ticket', `${where} : severity`);
    assert.match(r.labels.component ?? '', /^[a-z][a-z0-9-]*$/, `${where} : component`);
    assert.deepEqual(Object.keys(r.labels).sort(), ['component', 'severity'], `${where} : étiquettes de règle`);
    assert.deepEqual(Object.keys(r.annotations ?? {}).sort(), ['runbook', 'summary'], `${where} : annotations`);
    assert.ok((r.annotations?.summary ?? '').startsWith(`${r.alert ?? ''} :`), `${where} : summary commence par la règle`);
    assert.match(r.annotations?.summary ?? '', /\$externalLabels\.cell/, `${where} : summary sans cellule`);
    const m = /^docs\/ops\/incidents\/([a-z-]+)\.md$/.exec(r.annotations?.runbook ?? '');
    assert.ok(m && RUNBOOKS.includes(m[1] ?? ''), `${where} : runbook ${r.annotations?.runbook ?? ''}`);
    assert.ok(r.expr.trim().length > 0, `${where} : expression`);
  }
  // B.8.3 : gravités contractuelles.
  const sev = (name: string) => alerts().filter((r) => r.alert === name).map((r) => r.labels?.severity).sort();
  for (const name of ['WorkloadUnavailable', 'CollaboraPodDown', 'Api5xxHigh', 'PostgresPrimaryDown', 'PostgresDiskHigh', 'WalArchiveFailing',
    'BaseBackupMissing', 'AuditAnchorMismatch', 'ObjectStoreDegraded', 'NodeNotReady', 'MigrateFailed', 'RealmApplyFailed']) {
    assert.deepEqual(sev(name), ['page'], name);
  }
  assert.deepEqual(sev('QueueStalled'), ['page', 'ticket']);
  const page = alerts().find((r) => r.alert === 'QueueStalled' && r.labels?.severity === 'page');
  assert.match(page?.expr ?? '', /queue="run\.step"/, 'QueueStalled : page pour run.step seul');
  // L'étiquette `cell` vient des étiquettes externes de Prometheus, posées depuis cell.env au rendu.
  const prom = parse(renderedFiles()['prometheus.yml'] ?? '') as { global: { external_labels: Record<string, string> } };
  assert.deepEqual(prom.global.external_labels, { cell: 'e1' });
  // CellNearlyFull : MAX_ACCOUNTS de cell.env recopié au rendu.
  const data = parse(renderedFiles()['data.yaml'] ?? '') as RuleFile;
  const full = data.groups.flatMap((g) => g.rules).find((r) => r.alert === 'CellNearlyFull');
  assert.equal(full?.expr.replace(/\s+/g, ' ').trim(), `aziz_accounts_active >= 0.9 * ${e1().MAX_ACCOUNTS ?? ''}`);
});

test('alertes: sans contenu', () => {
  // Nom d'étiquette en position de filtre ou de regroupement (après `{`, `,` ou `(`), pas une valeur de file.
  const LABEL = /[{,(]\s*(tenant\w*|slug|email\w*|user\w*)\s*(=|!=|=~|!~|,|\))/i;
  const FORBIDDEN = /\$labels\.(tenant\w*|file\w*|path|name|slug|email|line|log\w*|message|msg|query|table\w*)\b|\.Value\s*\|\s*query/i;
  for (const r of alerts()) {
    for (const [k, v] of Object.entries(r.annotations ?? {})) assert.doesNotMatch(v, FORBIDDEN, `${r.alert ?? ''} : ${k}`);
    // B.8.4 : aucune étiquette d'organisation dans l'expression (regroupement ou filtre).
    assert.doesNotMatch(r.expr, LABEL, `${r.alert ?? ''} : expression`);
  }
  assert.match('sum by (tenant_id) (x)', LABEL);
  assert.match('x{slug="a"}', LABEL);
  assert.doesNotMatch('x{queue="notify.email"}', LABEL);
  // En mémoire : une annotation qui cite l'organisation est relevée.
  assert.match('Fuite pour {{ $labels.tenant }}', FORBIDDEN);
  assert.match('{{ $labels.filename }}', FORBIDDEN);
});

/** Binaire officiel désigné par la variable, sinon cherché dans le PATH ; jamais d'image lancée en local. */
function tool(name: 'promtool' | 'amtool'): string | undefined {
  const bin = process.env[name.toUpperCase()] ?? name;
  return spawnSync(bin, ['--version'], { encoding: 'utf8' }).status === 0 ? bin : undefined;
}

test('alertes: syntaxe', (t) => {
  const promtool = tool('promtool');
  const amtool = tool('amtool');
  if (!promtool || !amtool) { t.skip('promtool ou amtool absent (CI policy)'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'aziz-monitoring-'));
  try {
    const files = renderedFiles();
    for (const f of FILES) {
      const r: SpawnSyncReturns<string> = spawnSync(promtool, ['check', 'rules', join(RULES_DIR, f)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f} : ${r.stdout}${r.stderr}`);
      assert.match(r.stdout, /SUCCESS/);
      writeFileSync(join(dir, f), files[f] ?? '');
      const rr: SpawnSyncReturns<string> = spawnSync(promtool, ['check', 'rules', join(dir, f)], { encoding: 'utf8' });
      assert.equal(rr.status, 0, `${f} rendu : ${rr.stdout}${rr.stderr}`);
    }
    writeFileSync(join(dir, 'prometheus.yml'), files['prometheus.yml'] ?? '');
    const c = spawnSync(promtool, ['check', 'config', '--syntax-only', join(dir, 'prometheus.yml')], { encoding: 'utf8' });
    assert.equal(c.status, 0, `prometheus.yml : ${c.stdout}${c.stderr}`);
    writeFileSync(join(dir, 'alertmanager.yml'), files['alertmanager.yml'] ?? '');
    const a = spawnSync(amtool, ['check-config', join(dir, 'alertmanager.yml')], { encoding: 'utf8' });
    assert.equal(a.status, 0, `alertmanager.yml : ${a.stdout}${a.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

type Receiver = { name: string } & Record<string, unknown>;
type RouteNode = { receiver?: string; routes?: RouteNode[] };
const receiversOf = (route: RouteNode): string[] => [route.receiver ?? '', ...(route.routes ?? []).flatMap(receiversOf)].filter(Boolean);

test('alertes: envoi', () => {
  const env = e1();
  const am = parse(renderedFiles()['alertmanager.yml'] ?? '') as { global: Record<string, unknown>; route: RouteNode; receivers: Receiver[] };
  // Un seul destinataire : ALERT_EMAIL, par aziz-egress-smtp:25 de la cellule (F25).
  assert.equal(am.global.smtp_smarthost, `aziz-egress-smtp.aziz-${env.CELL_ID ?? ''}.svc:25`);
  assert.equal(am.global.smtp_from, env.SMTP_FROM);
  assert.equal(am.receivers.length, 1);
  const [rcv] = am.receivers;
  assert.ok(rcv);
  assert.deepEqual(Object.keys(rcv).sort(), ['email_configs', 'name'], 'aucun autre canal');
  const emails = rcv.email_configs as { to: string; smarthost?: string }[];
  assert.equal(emails.length, 1);
  assert.equal(emails[0]?.to, env.ALERT_EMAIL);
  assert.equal(emails[0]?.smarthost, undefined, 'relais commun de global');
  assert.deepEqual([...new Set(receiversOf(am.route))], [rcv.name]);
  // Le fichier de base ne porte aucune adresse réelle : seule la surcouche la recopie depuis cell.env.
  const base = readFileSync(join(K8S_DIR, 'base/monitoring/alertmanager/configmap.yaml'), 'utf8');
  assert.ok(!base.includes(env.ALERT_EMAIL ?? '@'), 'ALERT_EMAIL écrite en dur');
});
