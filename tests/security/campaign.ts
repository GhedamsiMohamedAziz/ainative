// Campagne de sécurité (P5-T016, B.9.3, B.9.7) : `tsx campaign.ts [--only s<nn>[,s<nn>…]]`.
// Lance chaque `s<nn>-*.spec.ts` par `node --test` (rapporteur tap), écrit docs/security/campaigns/<date>.md ;
// code 1 si un scénario n'est pas `proven`. Registre des scénarios : docs/security/scenarios.md.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CellId } from '@aziz/shared';
import { target, type Target } from './lib/cluster.ts';
import { CELL_OF } from './lib/actors.ts';

export type ScenarioState = 'open' | 'mitigated' | 'proven' | 'regressed';
type Owner = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';
export type Scenario = { id: `s${string}`; owner: Owner; test: string; state: ScenarioState; evidence: string };
// Écart à B.9.7 : `target` et `cellId` valent null pour une campagne sans cible (21 scénarios au plus `mitigated`).
export type CampaignReport = { date: string; target: Target | null; cellId: CellId | null; release: string;
  scenarios: Scenario[]; verdict: 'pass' | 'fail' };
export type RegistryRow = Omit<Scenario, 'evidence'>;
/** `incomplete` : fichier absent, cible absente, ou test sauté ; rien n'est prouvé. */
export type SpecResult = { status: 'pass' | 'fail' | 'incomplete'; evidence: string };
type Env = Record<string, string | undefined>;

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HERE = fileURLToPath(new URL('.', import.meta.url));

/** Les 21 lignes du registre `docs/security/scenarios.md` (id, propriétaire, test, état). */
export function readRegistry(file = join(ROOT, 'docs/security/scenarios.md')): RegistryRow[] {
  const rows = readFileSync(file, 'utf8').split('\n').filter((l) => /^\| s\d\d \|/.test(l)).map((l) => {
    const c = l.split('|').map((x) => x.trim());
    const [id = '', owner = '', test = '', state = ''] = [c[1], /P[1-6]/.exec(c[5] ?? '')?.[0], c[6]?.replaceAll('`', ''), c[7]];
    if (!['open', 'mitigated', 'proven', 'regressed'].includes(state) || !owner || !test.startsWith('tests/security/')) {
      throw new Error(`scenarios.md : ligne ${id} illisible`);
    }
    return { id: id as Scenario['id'], owner: owner as Owner, test, state: state as ScenarioState };
  });
  if (rows.length !== 21) throw new Error(`scenarios.md : 21 scénarios attendus, ${rows.length} lus`);
  return rows;
}

/** A 6.9 : seul un passage complet prouve ; un échec fait régresser ce qui était prouvé, sans rien prouver d'autre. */
export function nextState(previous: ScenarioState, result: SpecResult['status']): ScenarioState {
  if (result === 'pass') return 'proven';
  if (result === 'fail') return previous === 'proven' || previous === 'regressed' ? 'regressed' : previous;
  return previous === 'open' ? 'open' : 'mitigated';
}

/** Lance un fichier de scénario ; la preuve est un nom de test et des décomptes, jamais une sortie de test. */
export function runSpecFile(test: string, env: Env): Promise<SpecResult> {
  const file = join(ROOT, test);
  if (!existsSync(file)) return Promise.resolve({ status: 'incomplete', evidence: `${basename(test)} : fichier absent` });
  return new Promise((resolve) => {
    execFile(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', file],
      { cwd: HERE, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
        const n = (k: string) => Number(new RegExp(`^# ${k} (\\d+)$`, 'm').exec(stdout)?.[1] ?? 0);
        const [pass, fail, skipped] = [n('pass'), n('fail') + n('cancelled'), n('skipped') + n('todo')];
        const evidence = `${basename(test)} : ${pass} réussis, ${fail} échecs, ${skipped} sautés`;
        const status = err || fail > 0 ? 'fail' : skipped > 0 || pass === 0 ? 'incomplete' : 'pass';
        resolve({ status, evidence });
      });
  });
}

// D 1.1 : une preuve ne contient ni jeton (`azr_`, JWT, en-tête Bearer), ni adresse de courriel, ni saut de ligne.
const CONTENT = /azr_|eyJ[\w-]{8,}|bearer\s|[^\s@]+@[^\s@]+\.[a-z]{2,}|[\r\n]/i;

export function renderReport(r: CampaignReport): string {
  const cible = r.target ? `${r.target} (cellule ${r.cellId})` : 'absente';
  const rows = r.scenarios.map((s) => `| ${s.id} | ${s.owner} | ${s.test} | ${s.state} | ${s.evidence.replaceAll('|', '/')} |`);
  return [`# Campagne de sécurité du ${r.date}`, '', `- Cible : ${cible}`, `- Version : ${r.release}`, `- Verdict : ${r.verdict}`, '',
    '| Id | Propriétaire | Test | État | Preuve |', '|---|---|---|---|---|', ...rows, '',
    '```json', JSON.stringify(r, null, 2), '```', ''].join('\n');
}

/** Écrit `<dir>/<date>.md` ; refuse tout le rapport si une preuve porte un contenu. */
export function writeReport(r: CampaignReport, dir: string): string {
  const bad = r.scenarios.find((s) => CONTENT.test(s.evidence));
  if (bad) throw new Error(`preuve refusée pour ${bad.id} : contenu, jeton ou adresse de courriel`);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${r.date}.md`);
  writeFileSync(file, renderReport(r));
  return file;
}

function gitRelease(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'inconnue';
  }
}

export async function runCampaign(opts: { env?: Env; only?: string[]; outDir?: string; date?: string; release?: string;
  registry?: RegistryRow[]; runSpec?: (test: string, env: Env) => Promise<SpecResult> } = {}) {
  const env = opts.env ?? process.env;
  const t = target(env);
  const registry = opts.registry ?? readRegistry();
  const runSpec = opts.runSpec ?? runSpecFile;
  const scenarios: Scenario[] = [];
  for (const row of registry.filter((r) => !opts.only?.length || opts.only.includes(r.id))) {
    let res = await runSpec(row.test, env);
    if (!t && res.status === 'pass') res = { status: 'incomplete', evidence: `${res.evidence} ; cible absente` };
    scenarios.push({ ...row, state: nextState(row.state, res.status), evidence: res.evidence });
  }
  const report: CampaignReport = {
    date: opts.date ?? new Date().toISOString().slice(0, 10), target: t, cellId: t ? CELL_OF[t] : null,
    release: opts.release ?? env['GITHUB_SHA'] ?? gitRelease(), scenarios,
    verdict: scenarios.every((s) => s.state === 'proven') ? 'pass' : 'fail',
  };
  const file = writeReport(report, opts.outDir ?? join(ROOT, 'docs/security/campaigns'));
  return { report, file, code: report.verdict === 'pass' ? 0 : 1 };
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const args = argv.slice(2);
  const only = args[0] === '--only' && args[1] && args.length === 2 ? args[1].split(',') : args.length === 0 ? [] : null;
  const known = readRegistry().map((r) => r.id as string);
  if (!only || only.some((id) => !known.includes(id))) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: { code: 'usage', message: 'usage : campaign.ts [--only s<nn>[,s<nn>…]], s01 à s21' } })}\n`);
    process.exit(2);
  }
  const { report, file, code } = await runCampaign({ only });
  const data = { file, verdict: report.verdict, proven: report.scenarios.filter((s) => s.state === 'proven').length };
  process.stdout.write(`${JSON.stringify(code === 0 ? { ok: true, data }
    : { ok: false, error: { code: 'check_failed', message: 'au moins un scénario n\'est pas proven', details: data } })}\n`);
  process.exit(code);
}
