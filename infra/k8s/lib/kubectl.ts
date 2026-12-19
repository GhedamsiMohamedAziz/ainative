// Enveloppe de kubectl pour les scripts de P5 (P5-T003, B.9.1). Toujours execFile, jamais d'interpréteur de
// commandes ; manifestes passés par l'entrée standard ; la grappe visée est celle de KUBECONFIG (A 7.5), héritée.
import { execFile } from 'node:child_process';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exitWith, fail, ok, type ScriptResult } from './script-result.js';

const K8S_DIR = fileURLToPath(new URL('..', import.meta.url)); // chemins relatifs à infra/k8s/
const CELL_ID = /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/;
const UNREACHABLE = /unable to connect|connection refused|no such host|i\/o timeout|dial tcp/i;

export type KubeObject = { apiVersion: string; kind: string; metadata: { name: string; namespace?: string } & Record<string, unknown> }
  & Record<string, unknown>;

type Run = { missing: true } | { missing: false; code: number; stdout: string; stderr: string };

function kubectl(args: string[], input = ''): Promise<Run> {
  return new Promise((resolve) => {
    const child = execFile('kubectl', args, { cwd: K8S_DIR, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err?.code === 'ENOENT') return resolve({ missing: true });
        resolve({ missing: false, code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout, stderr });
      });
    child.stdin?.on('error', () => undefined); // EPIPE si kubectl sort sans lire
    child.stdin?.end(input);
  });
}

// Erreur commune : kubectl absent, grappe injoignable, sinon le code propre à l'appel.
// `quote` : faux pour apply, dont la sortie d'erreur peut citer le manifeste (donc un secret).
function failure<T>(r: Run, what: string, code: 'check_failed' | 'context_mismatch', quote = true): ScriptResult<T> {
  if (r.missing) return fail('dependency_unreachable', 'kubectl introuvable dans le PATH');
  if (UNREACHABLE.test(r.stderr)) return fail('dependency_unreachable', `${what} : grappe injoignable`, { exitCode: r.code });
  if (/timed out/i.test(r.stderr)) return fail('timeout', `${what} : délai dépassé`, { exitCode: r.code });
  const reason = quote ? ` : ${(r.stderr.trim().split('\n')[0] ?? '').slice(0, 300)}` : '';
  return fail(code, `${what} a échoué${reason}`, { exitCode: r.code });
}

// Une surcouche de cellule lit ../cell.env (ConfigMap aziz-cell), hors de son dossier : kustomize le refuse sans
// ce drapeau, qu'aucun fichier ne peut porter. render.test.ts n'admet que ../cell.env comme lecture hors du dossier.
// piggy: `kubectl apply -k` n'accepte pas ce drapeau ; voie de montée : toujours rendre par kustomize() puis apply().
export const KUSTOMIZE_FLAGS = ['--load-restrictor=LoadRestrictionsNone'] as const;

export async function kustomize(dir: string): Promise<ScriptResult<string>> {
  const r = await kubectl(['kustomize', dir, ...KUSTOMIZE_FLAGS]);
  return !r.missing && r.code === 0 ? ok(r.stdout) : failure(r, `kubectl kustomize ${dir}`, 'check_failed');
}

// Seuls `kind/nom` (sortie `-o name`) sont imprimés, sur la sortie d'erreur ; la sortie d'erreur de kubectl est tue.
export async function apply(manifests: string | KubeObject[], opts: { dryRun: 'server' | 'none' }):
  Promise<ScriptResult<{ applied: string[] }>> {
  const input = typeof manifests === 'string' ? manifests : JSON.stringify({ apiVersion: 'v1', kind: 'List', items: manifests });
  const r = await kubectl(['apply', `--dry-run=${opts.dryRun}`, '-o', 'name', '-f', '-'], input);
  if (r.missing || r.code !== 0) return failure(r, 'kubectl apply', 'check_failed', false);
  const applied = r.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const name of applied) process.stderr.write(`apply${opts.dryRun === 'server' ? ' (dry-run)' : ''} ${name}\n`);
  return ok({ applied });
}

// Création seule (jamais de mise à jour) : sans l'annotation last-applied qu'`apply` côté client recopie, donc
// sans double des données d'un Secret. Mêmes garanties de sortie qu'`apply`.
export async function create(objects: KubeObject[]): Promise<ScriptResult<{ created: string[] }>> {
  const input = JSON.stringify({ apiVersion: 'v1', kind: 'List', items: objects });
  const r = await kubectl(['create', '-o', 'name', '-f', '-'], input);
  if (r.missing || r.code !== 0) return failure(r, 'kubectl create', 'check_failed', false);
  const created = r.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const name of created) process.stderr.write(`create ${name}\n`);
  return ok({ created });
}

// Remplacement d'objets existants (renouvellement d'un Secret) : `replace` n'ajoute pas l'annotation last-applied ;
// celle qu'un ancien `apply` aurait laissée (double des anciennes données) est retirée, ainsi que managedFields.
// `resourceVersion` est gardé : un objet modifié entre lecture et remplacement fait échouer l'appel. Sortie comme `apply`.
export async function replace(objects: KubeObject[]): Promise<ScriptResult<{ replaced: string[] }>> {
  const items = objects.map((o) => {
    const { managedFields: _m, annotations = {}, ...metadata } = o.metadata as KubeObject['metadata'] & { annotations?: Record<string, string> };
    const kept = Object.fromEntries(Object.entries(annotations).filter(([k]) => k !== LAST_APPLIED));
    return { ...o, metadata: { ...metadata, ...(Object.keys(kept).length ? { annotations: kept } : {}) } };
  });
  const r = await kubectl(['replace', '-o', 'name', '-f', '-'], JSON.stringify({ apiVersion: 'v1', kind: 'List', items }));
  if (r.missing || r.code !== 0) return failure(r, 'kubectl replace', 'check_failed', false);
  const replaced = r.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const name of replaced) process.stderr.write(`replace ${name}\n`);
  return ok({ replaced });
}
const LAST_APPLIED = 'kubectl.kubernetes.io/last-applied-configuration';

// Appel libre (lecture d'un objet, redémarrage, exec…) : la sortie standard est rendue, la sortie d'erreur de kubectl
// n'est jamais citée (elle peut contenir une valeur passée en entrée).
export async function call(args: string[], what: string, input = ''): Promise<ScriptResult<string>> {
  const r = await kubectl(args, input);
  return !r.missing && r.code === 0 ? ok(r.stdout) : failure(r, what, 'check_failed', false);
}

export async function waitRollout(ns: string, name: string, seconds: number): Promise<ScriptResult<{ name: string }>> {
  const target = name.includes('/') ? name : `deployment/${name}`;
  const r = await kubectl(['rollout', 'status', target, '-n', ns, `--timeout=${seconds}s`]);
  return !r.missing && r.code === 0 ? ok({ name: target }) : failure(r, `rollout ${ns}/${target}`, 'check_failed');
}

// piggy: une tâche en échec n'est vue qu'à l'expiration du délai ; voie de montée : lire status.failed en parallèle.
export async function waitJob(ns: string, name: string, seconds: number): Promise<ScriptResult<{ name: string }>> {
  const r = await kubectl(['wait', '--for=condition=complete', `job/${name}`, '-n', ns, `--timeout=${seconds}s`]);
  return !r.missing && r.code === 0 ? ok({ name: `job/${name}` }) : failure(r, `tâche ${ns}/${name}`, 'check_failed');
}

// Garde de contexte (B.9.1) : l'espace aziz-<cellId> du contexte courant doit porter aziz.io/cell=<cellId>.
export async function assertCellContext(cellId: string): Promise<ScriptResult<{ cellId: string; namespace: string }>> {
  if (!CELL_ID.test(cellId)) return fail('usage', `identifiant de cellule invalide : ${JSON.stringify(cellId)}`);
  const namespace = `aziz-${cellId}`;
  const r = await kubectl(['get', 'namespace', namespace, '-o', 'jsonpath={.metadata.labels.aziz\\.io/cell}']);
  if (r.missing || r.code !== 0) return failure(r, `lecture de l'espace ${namespace}`, 'context_mismatch');
  if (r.stdout.trim() !== cellId) {
    return fail('context_mismatch', `l'espace ${namespace} du contexte courant ne porte pas aziz.io/cell=${cellId}`,
      { namespace, label: r.stdout.trim() });
  }
  return ok({ cellId, namespace });
}

// `tsx k8s/lib/kubectl.ts render <dossier>` (script `render` de @aziz/infra) : le rendu est dans data.yaml.
if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const [command, dir] = argv.slice(2);
  if (command !== 'render' || !dir || argv.length !== 4) exitWith(fail('usage', 'usage : kubectl.ts render <dossier relatif à infra/k8s>'));
  const r = await kustomize(dir);
  exitWith(r.ok ? ok({ dir, yaml: r.data }) : r);
}
