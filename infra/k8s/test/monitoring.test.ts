// P5-T044 : règles d'alerte de Prometheus (B.8.3, D 8.3), configuration d'Alertmanager (A 5.14). Lecture des fichiers et
// rendu de cells/e1/cluster (kubectl dans le PATH, hors grappe). `promtool`/`amtool` (binaires officiels de Prometheus)
// contrôlent la syntaxe s'ils sont dans le PATH ou désignés par PROMTOOL et AMTOOL ; sinon le test 4 est sauté.
// P5-T045 : Loki, Alloy, Grafana, exportateurs (B.8.1, B.8.5, D 8.2, D 8.5) ; `lokitool`, `loki` et `alloy` (binaires
// officiels, LOKITOOL, LOKI, ALLOY ou PATH) contrôlent la syntaxe de leurs fichiers s'ils sont présents.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { readCellEnv } from '../lib/cell-env.js';
import type { KubeObject } from '../lib/kubectl.js';
import { K8S_DIR, render, renderAll } from './renders.js';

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

let cached: ReturnType<typeof render> | undefined;
/** Rendu du niveau grappe de e1 (une fois par fichier de test). */
function cluster(): ReturnType<typeof render> {
  cached ??= render('cells/e1/cluster');
  assert.equal(cached.status, 0, cached.stderr);
  return cached;
}
/** Rendu du niveau grappe de e1 : fichiers des ConfigMap de supervision après les remplacements de cell.env. */
function renderedFiles(): Record<string, string> {
  const r = cluster();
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

// ---------------------------------------------------------------------------------------------------------------
// P5-T045 : journaux, tableaux de bord, exportateurs.

/** A 5.4 : charges de aziz-monitoring livrées par P5-T045, dans l'ordre du contrôle. */
const T045_WORKLOADS: [string, string][] = [['aziz-loki', 'Deployment'], ['aziz-alloy', 'DaemonSet'], ['aziz-grafana', 'Deployment'],
  ['aziz-node-exporter', 'DaemonSet'], ['aziz-kube-state-metrics', 'Deployment']];
/** B.8.1 : étiquettes d'index de Loki, et elles seules. */
const LOKI_LABELS = ['namespace', 'workload', 'pod', 'level'];

type Volume = { name: string; hostPath?: { path: string }; configMap?: { name: string }; emptyDir?: object; persistentVolumeClaim?: object };
type PodSpecLite = {
  hostNetwork?: boolean; tolerations?: { key?: string; operator?: string; effect?: string }[]; volumes?: Volume[];
  containers: { name: string; args?: string[]; ports?: { name?: string; containerPort: number }[];
    volumeMounts?: { name: string; mountPath: string; readOnly?: boolean }[] }[];
};
type Workload = KubeObject & { spec: { replicas?: number; strategy?: { type?: string }; volumeClaimTemplates?: unknown[];
  template: { spec: PodSpecLite } } };

function workload(name: string): Workload {
  const o = cluster().objects.find((x) => x.metadata.namespace === 'aziz-monitoring'
    && ['Deployment', 'StatefulSet', 'DaemonSet'].includes(x.kind) && x.metadata.name === name);
  assert.ok(o, `${name}: charge absente`);
  return o as Workload;
}

/**
 * Étiquettes qu'une configuration d'Alloy pose sur les flux : `target_label` des règles de réétiquetage, clés de
 * `stage.labels` et `stage.static_labels`, clés des cibles statiques. Rend aussi les `loki.process` sans
 * `stage.label_keep` borné à B.8.1 et les sources qui écrivent sans passer par un `loki.process`.
 */
function alloyLabels(text: string): { labels: string[]; errors: string[] } {
  const labels = new Set<string>();
  for (const m of text.matchAll(/target_label\s*=\s*"([^"]+)"/g)) labels.add(m[1] ?? '');
  for (const m of text.matchAll(/stage\.(?:static_)?labels\s*\{\s*values\s*=\s*\{([^}]*)\}/g)) {
    for (const k of (m[1] ?? '').matchAll(/"?([A-Za-z_][\w]*)"?\s*=/g)) labels.add(k[1] ?? '');
  }
  for (const m of text.matchAll(/path_targets\s*=\s*\[([^\]]*)\]/g)) {
    for (const k of (m[1] ?? '').matchAll(/"([A-Za-z_][\w]*)"\s*=/g)) labels.add(k[1] ?? '');
  }
  const errors: string[] = [];
  const blocks = [...text.matchAll(/^loki\.process\s+"([^"]+)"\s*\{([\s\S]*?)^\}/gm)];
  for (const [, name, body] of blocks) {
    const keep = /stage\.label_keep\s*\{\s*values\s*=\s*\[([^\]]*)\]/.exec(body ?? '');
    if (!keep) { errors.push(`loki.process ${name ?? ''} sans stage.label_keep`); continue; }
    const kept = [...(keep[1] ?? '').matchAll(/"([^"]+)"/g)].map((k) => k[1] ?? '');
    for (const k of kept) if (!LOKI_LABELS.includes(k)) errors.push(`loki.process ${name ?? ''} garde ${k}`);
  }
  for (const m of text.matchAll(/^loki\.source\.\w+\s+"([^"]+)"\s*\{([\s\S]*?)^\}/gm)) {
    if (!/forward_to\s*=\s*\[\s*loki\.process\.\w+\.receiver\s*\]/.test(m[2] ?? '')) errors.push(`loki.source ${m[1] ?? ''} hors loki.process`);
  }
  if (blocks.length === 0) errors.push('aucun loki.process');
  return { labels: [...labels].filter((l) => !l.startsWith('__')).sort(), errors };
}

test('journaux: étiquettes', () => {
  for (const [name, kind] of T045_WORKLOADS) assert.equal(workload(name).kind, kind, name);
  const text = renderedFiles()['config.alloy'] ?? '';
  assert.ok(text.length > 0, 'config.alloy absent');
  const { labels, errors } = alloyLabels(text);
  assert.deepEqual(errors, []);
  for (const l of labels) assert.ok(LOKI_LABELS.includes(l), `étiquette ${l} hors de B.8.1`);
  assert.deepEqual(LOKI_LABELS.filter((l) => !labels.includes(l)), [], 'étiquettes de B.8.1 manquantes');
  assert.doesNotMatch(text, /\b(tenantId|runId|requestId)\b/, 'champ de ligne promu');
  assert.doesNotMatch(text, /structured_metadata/, 'métadonnées structurées hors de B.8.1');
  // Lignes de 8 Ko au plus, tronquées par le collecteur (B.8.1).
  for (const name of ['pods', 'audit']) {
    const body = text.slice(text.indexOf(`loki.process "${name}"`));
    assert.match(body, /^loki\.process "\w+" \{\s*(stage\.cri \{\}\s*)?(\/\/[^\n]*\s*)?stage\.truncate\s*\{\s*rule\s*\{\s*limit\s*=\s*"8KiB"/, `loki.process ${name} : troncature`);
  }
  // En mémoire : une étiquette d'organisation ou un processus sans filtre de sortie sont relevés.
  const bad = alloyLabels('loki.process "x" {\n  stage.labels {\n    values = { tenantId = "" }\n  }\n  forward_to = []\n}\n');
  assert.deepEqual(bad.labels, ['tenantId']);
  assert.deepEqual(bad.errors, ['loki.process x sans stage.label_keep']);
  assert.deepEqual(alloyLabels('loki.process "y" {\n  stage.label_keep { values = ["pod", "filename"] }\n}\n'
    + 'loki.source.file "z" {\n  forward_to = [loki.write.w.receiver]\n}\n').errors, ['loki.process y garde filename', 'loki.source z hors loki.process']);
});

type LokiConfig = {
  common: { storage: { s3: { endpoint: string; bucketnames: string; access_key_id: string; secret_access_key: string } } };
  limits_config: { retention_period: string; max_line_size?: string };
  compactor: { retention_enabled: boolean };
  ruler: { alertmanager_url: string; external_labels: Record<string, string>; storage: { type: string; local: { directory: string } } };
};
const lokiConfig = () => parse(renderedFiles()['loki.yaml'] ?? '') as LokiConfig;

test('journaux: conservation', () => {
  const loki = workload('aziz-loki');
  const cfg = lokiConfig();
  assert.ok(cfg, 'loki.yaml absent');
  assert.equal(cfg.limits_config.retention_period, '720h');
  assert.equal(cfg.compactor.retention_enabled, true, 'compacteur sans suppression');
  // Seau aziz-<cellId>-logs du stockage objet de la cellule (B.5.3, F23), clés par variables (A 5.11, exception).
  const env = e1();
  assert.equal(cfg.common.storage.s3.bucketnames, `aziz-${env.CELL_ID ?? ''}-logs`);
  assert.equal(cfg.common.storage.s3.endpoint, `aziz-objectstore.aziz-${env.CELL_ID ?? ''}.svc:3900`);
  assert.deepEqual([cfg.common.storage.s3.access_key_id, cfg.common.storage.s3.secret_access_key], ['${S3_ACCESS_KEY}', '${S3_SECRET_KEY}']);
  // A 5.4 : processus unique, une réplique, `Recreate`, aucun volume persistant (le stockage objet tient les données).
  assert.equal(loki.spec.replicas, 1);
  assert.equal(loki.spec.strategy?.type, 'Recreate');
  assert.ok(!(loki.spec.template.spec.volumes ?? []).some((v) => v.persistentVolumeClaim), 'volume persistant');
  assert.ok(loki.spec.template.spec.containers[0]?.args?.includes('-config.expand-env=true'));
});

test("journaux: audit de l'API", () => {
  const text = renderedFiles()['config.alloy'] ?? '';
  // Cible statique : le journal d'audit des nœuds serveurs sous `workload="k8s-audit"` (B.8.5) ; absent ailleurs.
  const m = /path_targets\s*=\s*\[([^\]]*)\]/.exec(text.slice(text.indexOf('local.file_match "audit"')));
  assert.ok(m, 'local.file_match "audit" absent');
  assert.match(m[1] ?? '', /"__path__"\s*=\s*"\/var\/log\/k3s\/audit\.log"/);
  assert.match(m[1] ?? '', /"workload"\s*=\s*"k8s-audit"/);
  const alloy = workload('aziz-alloy').spec.template.spec;
  const host = (path: string) => alloy.volumes?.find((v) => v.hostPath?.path === path);
  for (const path of ['/var/log/k3s', '/var/log/pods']) {
    const v = host(path);
    assert.ok(v, `hostPath ${path} absent`);
    const mounts = alloy.containers.flatMap((c) => c.volumeMounts ?? []).filter((x) => x.name === v.name);
    assert.ok(mounts.length > 0 && mounts.every((x) => x.readOnly === true && x.mountPath === path), `${path} : montage en lecture seule au même chemin`);
  }
  // Un pod par nœud, nœuds serveurs compris (taint du plan de contrôle toléré).
  assert.ok(alloy.tolerations?.some((t) => t.key === 'node-role.kubernetes.io/control-plane' && t.operator === 'Exists'), 'nœuds serveurs');
});

type Panel = { type?: string; title?: string; datasource?: { type?: string; uid?: string }; panels?: Panel[];
  targets?: { expr?: string; legendFormat?: string; datasource?: { type?: string; uid?: string } }[] };
const DASHBOARDS = ['backup.json', 'cell.json', 'postgres.json'];
const DASH_DIR = join(K8S_DIR, 'base/monitoring/grafana/dashboards');
const LOKI_UID = 'aziz-loki';

/** B.8.4, D 8.5 : panneaux de journaux, requêtes Loki sur le texte des lignes, étiquettes d'organisation. */
function dashboardErrors(name: string, dash: { panels?: Panel[] }): string[] {
  const errors: string[] = [];
  const LABEL = /[{,(]\s*(tenant\w*|slug|email\w*|user\w*|org\w*)\s*(=|!=|=~|!~|,|\))|\{\{\s*(tenant\w*|slug|email\w*|user\w*)\s*\}\}/i;
  const walk = (panels: Panel[] = []): void => {
    for (const p of panels) {
      const where = `${name} : ${p.title ?? p.type ?? '?'}`;
      if (p.type === 'logs' || p.type === 'table-old') errors.push(`${where} : panneau ${p.type}`);
      for (const t of p.targets ?? []) {
        const ds = t.datasource?.uid ?? p.datasource?.uid;
        const expr = t.expr ?? '';
        if (LABEL.test(expr) || LABEL.test(t.legendFormat ?? '')) errors.push(`${where} : étiquette d'organisation`);
        if (ds === LOKI_UID) {
          if (/\|=|\|~|!=\s*"|!~\s*"|\|\s*(line_format|pattern|regexp|unpack)\b/.test(expr)) errors.push(`${where} : filtre sur le texte des lignes`);
          if (!/^\s*(sum|count|max|min|avg|topk)\b[\s\S]*_over_time\(/.test(expr)) errors.push(`${where} : requête Loki sans agrégat`);
        }
      }
      walk(p.panels);
    }
  };
  walk(dash.panels);
  return errors;
}

test('tableaux: aucun contenu', () => {
  assert.deepEqual(readdirSync(DASH_DIR).sort(), DASHBOARDS);
  const files = renderedFiles();
  for (const f of DASHBOARDS) {
    const dash = JSON.parse(files[f] ?? '') as { uid?: string; title?: string; panels?: Panel[]; templating?: { list?: { name: string }[] } };
    assert.ok((dash.panels ?? []).length > 0, `${f} : aucun panneau`);
    assert.deepEqual(dashboardErrors(f, dash), [], f);
    for (const v of dash.templating?.list ?? []) assert.doesNotMatch(v.name, /tenant|slug|org|user|email/i, `${f} : variable ${v.name}`);
  }
  // D 8.5 : comptes actifs contre MAX_ACCOUNTS de cell.env, recopié au rendu.
  assert.match(files['cell.json'] ?? '', new RegExp(`"max":\\s*${e1().MAX_ACCOUNTS ?? ''}\\s*,`));
  // En mémoire : un panneau de journaux, un filtre de ligne, une étiquette d'organisation sont relevés.
  const loki = { uid: LOKI_UID };
  assert.deepEqual(dashboardErrors('x', { panels: [
    { type: 'logs', title: 'a', datasource: loki, targets: [{ expr: '{namespace="aziz-e1"}' }] },
    { type: 'timeseries', title: 'b', datasource: loki, targets: [{ expr: 'sum(count_over_time({workload="aziz-egress"} |= "secret" [5m]))' }] },
    { type: 'timeseries', title: 'c', targets: [{ expr: 'sum by (tenant_id) (x)' }] },
    { type: 'row', panels: [{ type: 'stat', title: 'd', targets: [{ expr: 'x', legendFormat: '{{tenantId}}' }] }] },
  ] }), ['x : a : panneau logs', 'x : a : requête Loki sans agrégat', 'x : b : filtre sur le texte des lignes',
    "x : c : étiquette d'organisation", "x : d : étiquette d'organisation"]);
  assert.deepEqual(dashboardErrors('y', { panels: [{ type: 'timeseries', title: 'e', datasource: loki,
    targets: [{ expr: 'sum by (verdict) (count_over_time({workload="aziz-egress"} | json | verdict=~"deny_.*" [5m]))' }] }] }), []);
});

test('grafana: non exposé', () => {
  const grafana = workload('aziz-grafana');
  // Sans volume persistant : configuration et tableaux par ConfigMap, données en emptyDir (A 5.14).
  for (const v of grafana.spec.template.spec.volumes ?? []) assert.ok(v.configMap ?? v.emptyDir, `volume ${v.name}`);
  for (const r of renderAll()) {
    for (const o of r.objects) {
      const where = `${r.dir} : ${o.kind}/${o.metadata.name}`;
      if (['Ingress', 'HTTPRoute', 'IngressRoute', 'TCPRoute'].includes(o.kind)) assert.doesNotMatch(JSON.stringify(o.spec), /aziz-grafana/, where);
      if (o.kind === 'Service' && o.metadata.name === 'aziz-grafana') assert.equal((o.spec as { type?: string }).type ?? 'ClusterIP', 'ClusterIP', where);
      if (o.kind === 'NetworkPolicy' && o.metadata.name === 'aziz-grafana') {
        assert.deepEqual((o.spec as { ingress?: unknown[] }).ingress ?? [], [], `${where} : entrée admise`);
      }
    }
  }
});

type LogRule = Rule & { labels: Record<string, string>; annotations: Record<string, string> };
const logRules = (): LogRule[] => (parse(renderedFiles()['log-rules.yaml'] ?? 'groups: []') as RuleFile).groups.flatMap((g) => g.rules) as LogRule[];

test('alertes: règles de journaux', () => {
  const rules = logRules();
  assert.deepEqual(rules.map((r) => r.alert).sort(), [...LOG_ALERTS].sort());
  const SEVERITY: Record<string, string> = { LogSecretLeak: 'page', K8sExecIntoDataPod: 'ticket', K8sSecretReadByHuman: 'ticket',
    EgressDeniedSpike: 'page', ModelUnavailable: 'ticket' };
  const RUNBOOK: Record<string, string> = { LogSecretLeak: 'secret-in-logs', K8sExecIntoDataPod: 'operator-access',
    K8sSecretReadByHuman: 'operator-access', EgressDeniedSpike: 'egress', ModelUnavailable: 'egress' };
  const FORBIDDEN = /\$labels\.(tenant\w*|file\w*|path|name|slug|email|line|log\w*|message|msg|query|table\w*|user\w*)\b|\.Value\s*\|\s*query/i;
  for (const r of rules) {
    const name = r.alert ?? '';
    assert.deepEqual(Object.keys(r.labels).sort(), ['component', 'severity'], name);
    assert.equal(r.labels.severity, SEVERITY[name], `${name} : severity`);
    assert.deepEqual(Object.keys(r.annotations).sort(), ['runbook', 'summary'], name);
    assert.equal(r.annotations.runbook, `docs/ops/incidents/${RUNBOOK[name] ?? ''}.md`);
    assert.ok(r.annotations.summary?.startsWith(`${name} :`) && /\$externalLabels\.cell/.test(r.annotations.summary), `${name} : summary`);
    for (const v of Object.values(r.annotations)) assert.doesNotMatch(v, FORBIDDEN, `${name} : annotation`);
  }
  const expr = (name: string) => rules.find((r) => r.alert === name)?.expr ?? '';
  // B.8.3 : les trois motifs de LogSecretLeak, sur toute ligne des espaces aziz-*.
  for (const p of ['azr_[A-Za-z0-9_-]{43}', 'Bearer [A-Za-z0-9._-]{20,}', 'access_token=']) assert.ok(expr('LogSecretLeak').includes(p), `LogSecretLeak : ${p}`);
  assert.match(expr('LogSecretLeak'), /\{namespace=~"aziz-\.\*"\}/);
  // B.8.3, B.8.5 : exec, attach, portforward vers les pods de données, lus dans le journal d'audit.
  assert.match(expr('K8sExecIntoDataPod'), /\{workload="k8s-audit"\}/);
  assert.ok(expr('K8sExecIntoDataPod').includes('exec|attach|portforward') && expr('K8sExecIntoDataPod').includes('aziz-(postgres|objectstore|opencloud)'));
  assert.match(expr('K8sSecretReadByHuman'), /objectRef_resource="secrets"[\s\S]*user_username!~"system:\.\*"/);
  assert.match(expr('EgressDeniedSpike'), /\{workload="aziz-egress"\}[\s\S]*> 20/);
  assert.match(expr('ModelUnavailable'), /errorCode="model\.unavailable"[\s\S]*\[10m\][\s\S]*> 10/);
  // Envoi par F33 à aziz-alertmanager ; étiquette `cell` de cell.env ; règles lues dans le dossier du locataire unique.
  const cfg = lokiConfig();
  assert.equal(cfg.ruler.alertmanager_url, 'http://aziz-alertmanager:9093');
  assert.deepEqual(cfg.ruler.external_labels, { cell: e1().CELL_ID });
  assert.equal(cfg.ruler.storage.type, 'local');
  const loki = workload('aziz-loki').spec.template.spec;
  const mount = loki.containers.flatMap((c) => c.volumeMounts ?? []).find((m) => m.mountPath === cfg.ruler.storage.local.directory);
  assert.ok(mount, 'dossier des règles non monté');
});

/** Binaire officiel désigné par la variable, sinon cherché dans le PATH. */
function bin(name: string, versionArgs: string[]): string | undefined {
  const b = process.env[name.toUpperCase()] ?? name;
  return spawnSync(b, versionArgs, { encoding: 'utf8' }).status === 0 ? b : undefined;
}

test('journaux: syntaxe', (t) => {
  const lokitool = bin('lokitool', ['version']);
  const loki = bin('loki', ['-version']);
  const alloy = bin('alloy', ['--version']);
  if (!lokitool || !loki || !alloy) { t.skip('lokitool, loki ou alloy absent'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'aziz-logs-'));
  try {
    const files = renderedFiles();
    for (const f of ['log-rules.yaml', 'loki.yaml', 'config.alloy']) writeFileSync(join(dir, f), files[f] ?? '');
    const lint = spawnSync(lokitool, ['rules', 'lint', '--dry-run', join(dir, 'log-rules.yaml')], { encoding: 'utf8' });
    assert.equal(lint.status, 0, `log-rules.yaml : ${lint.stdout}${lint.stderr}`);
    const env = { ...process.env, S3_ACCESS_KEY: 'x', S3_SECRET_KEY: 'y' };
    const v = spawnSync(loki, ['-verify-config', '-config.expand-env=true', `-config.file=${join(dir, 'loki.yaml')}`], { encoding: 'utf8', env });
    assert.equal(v.status, 0, `loki.yaml : ${v.stdout}${v.stderr}`);
    const a = spawnSync(alloy, ['validate', join(dir, 'config.alloy')], { encoding: 'utf8', env: { ...process.env, NODE_NAME: 'n1' } });
    assert.equal(a.status, 0, `config.alloy : ${a.stdout}${a.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
