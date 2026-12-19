// Rapport d'un palier de charge (P5-T061, B.9.6) : agrège les résumés k6 (`k6 run --summary-export`) d'un dossier
// et écrit docs/ops/load/E<n>-<date>.md (tableau des résultats et bloc LoadReportData).
// Usage : tsx tests/load/report.ts <E1|E2|E3> [--summaries <dossier>] [--out <dossier>]
//   <dossier> des résumés : <script sans .js>.json par script, et meta.json
//   { cellId, release, date?, dataset, readings, redThread, decision } rempli par l'exploitant.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exitWith, fail, ok, type ScriptResult } from '../../infra/k8s/lib/script-result.js';

export type LoadTier = 'E1' | 'E2' | 'E3';
type Threshold = { script: string; metric: string; stat: 'p95' | 'rate' | 'count' | 'max'; op: '<=' | '=='; value: number; unit: 'ms' | 'ratio' | 'count' };
export type LoadThresholds = Record<LoadTier, Threshold[]>;
export type LoadReportData = { tier: LoadTier; cellId: string; release: string; date: string;
  dataset: { tenants: number; accounts: number; dataSchemas: number; sqlRoles: number };
  results: { script: string; metric: string; value: number; threshold: number; ok: boolean }[];
  readings: Record<string, number>;
  redThread: 'pass' | 'fail';
  verdict: 'pass' | 'fail'; decision: string };

const TIERS: LoadTier[] = ['E1', 'E2', 'E3'];
const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));

/** Écarts de `t` au type LoadThresholds ; tableau vide = conforme. */
export function validateThresholds(t: unknown): string[] {
  const errors: string[] = [];
  if (typeof t !== 'object' || t === null || Array.isArray(t)) return ['objet attendu'];
  const o = t as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!TIERS.includes(k as LoadTier)) errors.push(`palier inconnu ${k}`);
  for (const tier of TIERS) {
    const list = o[tier];
    if (!Array.isArray(list)) { errors.push(`${tier} : liste absente`); continue; }
    list.forEach((e: unknown, i) => {
      const at = `${tier}[${i}]`;
      if (typeof e !== 'object' || e === null) return void errors.push(`${at} : objet attendu`);
      const x = e as Record<string, unknown>;
      const keys = ['script', 'metric', 'stat', 'op', 'value', 'unit'];
      for (const k of Object.keys(x)) if (!keys.includes(k)) errors.push(`${at}.${k} : champ inconnu`);
      if (typeof x.script !== 'string' || !/^e[123]-[a-z0-9-]+\.(js|ts)$/.test(x.script)) errors.push(`${at}.script`);
      if (typeof x.metric !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(x.metric)) errors.push(`${at}.metric`);
      if (!['p95', 'rate', 'count', 'max'].includes(x.stat as string)) errors.push(`${at}.stat`);
      if (!['<=', '=='].includes(x.op as string)) errors.push(`${at}.op`);
      if (typeof x.value !== 'number' || !Number.isFinite(x.value)) errors.push(`${at}.value`);
      if (!['ms', 'ratio', 'count'].includes(x.unit as string)) errors.push(`${at}.unit`);
    });
  }
  return errors;
}

// Valeur d'une statistique dans un résumé k6 : format --summary-export (à plat) ou handleSummary (`values`).
function statOf(metric: Record<string, unknown> | undefined, stat: Threshold['stat']): number | undefined {
  if (!metric) return undefined;
  const v = (metric.values ?? metric) as Record<string, unknown>;
  const key = { p95: 'p(95)', rate: 'rate' in v && !('passes' in v) ? 'rate' : 'value', count: 'count', max: 'max' }[stat];
  const n = v[key];
  return typeof n === 'number' ? n : undefined;
}

function markdown(d: LoadReportData, thresholds: Threshold[]): string {
  const lines = d.results.map((r) => {
    const t = thresholds.find((x) => x.script === r.script && x.metric === r.metric)!;
    return `| ${r.script} | ${r.metric} | ${r.value} | ${t.op} ${t.value} ${t.unit} | ${r.ok ? 'réussi' : 'échec'} |`;
  });
  return [
    `# Rapport de charge ${d.tier} — ${d.date}`, '',
    `Cellule \`${d.cellId}\`, version \`${d.release}\`. Jeu de synthèse : ${d.dataset.tenants} organisations, ${d.dataset.accounts} comptes, `
      + `${d.dataset.dataSchemas} schémas de données, ${d.dataset.sqlRoles} rôles SQL.`, '',
    `Verdict : **${d.verdict === 'pass' ? 'réussi' : 'échec'}** ; fil rouge sous charge : ${d.redThread === 'pass' ? 'réussi' : 'échec'}.`, '',
    '## Résultats', '',
    '| Script | Métrique | Valeur | Seuil | Résultat |', '|---|---|---|---|---|', ...lines, '',
    '## Relevés', '',
    ...(Object.keys(d.readings).length ? Object.entries(d.readings).map(([k, v]) => `- ${k} : ${v}`) : ['Aucun.']), '',
    '## Décision', '', d.decision, '',
    '## Données (LoadReportData)', '', '```json', JSON.stringify(d, null, 2), '```', '',
  ].join('\n');
}

export async function report(argv: string[]): Promise<ScriptResult<LoadReportData>> {
  let a;
  try {
    a = parseArgs({ args: argv, allowPositionals: true, options: { summaries: { type: 'string' }, out: { type: 'string' } } });
  } catch (e) { return fail('usage', (e as Error).message); }
  const tier = a.positionals[0] as LoadTier;
  if (a.positionals.length !== 1 || !TIERS.includes(tier)) return fail('usage', 'usage : report.ts <E1|E2|E3> [--summaries <dossier>] [--out <dossier>]');
  const all = JSON.parse(readFileSync(join(here, 'thresholds.json'), 'utf8')) as unknown;
  const errors = validateThresholds(all);
  if (errors.length) return fail('check_failed', 'thresholds.json hors de LoadThresholds', { errors: errors.join('; ') });
  const thresholds = (all as LoadThresholds)[tier];
  const dir = a.values.summaries ?? join(here, 'results', tier);
  const metaPath = join(dir, 'meta.json');
  if (!existsSync(metaPath)) return fail('precondition', 'meta.json absent du dossier des résumés', { dir });
  const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as Omit<LoadReportData, 'tier' | 'results' | 'verdict'> & { date?: string };

  const results: LoadReportData['results'] = [];
  let missing = 0;
  for (const script of [...new Set(thresholds.map((t) => t.script))]) {
    const file = join(dir, `${script.replace(/\.(js|ts)$/, '')}.json`);
    if (!existsSync(file)) { missing++; continue; }
    const metrics = (JSON.parse(readFileSync(file, 'utf8')) as { metrics: Record<string, Record<string, unknown>> }).metrics;
    for (const t of thresholds.filter((x) => x.script === script)) {
      const value = statOf(metrics[t.metric], t.stat);
      // Métrique absente d'un résumé présent : seuil non prouvé, donc en échec.
      const okT = value !== undefined && (t.op === '<=' ? value <= t.value : value === t.value);
      results.push({ script, metric: t.metric, value: value ?? -1, threshold: t.value, ok: okT });
    }
  }
  const readings = { ...meta.readings, ...(missing ? { missingSummaries: missing } : {}) };
  const verdict = missing === 0 && meta.redThread === 'pass' && results.every((r) => r.ok) ? 'pass' : 'fail';
  const date = meta.date ?? new Date().toISOString().slice(0, 10);
  const data: LoadReportData = { tier, cellId: meta.cellId, release: meta.release, date, dataset: meta.dataset,
    results, readings, redThread: meta.redThread, verdict, decision: meta.decision };
  const out = a.values.out ?? join(root, 'docs', 'ops', 'load');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${tier}-${date}.md`), markdown(data, thresholds));
  return ok(data);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) exitWith(await report(process.argv.slice(2)));
