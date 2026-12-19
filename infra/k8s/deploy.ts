// `deploy.ts <cellId> --release <gitSha> [--skip-migrate] [--hold-workers] [--dry-run]` (P5-T047 ; A 3.6, A 6.3,
// B.1.4, B.9.2). Étapes `render`, `dry-run`, `migrate`, `apply`, `rollout`, `realm`, `smoke`, `annotate`, chacune
// chronométrée ; retour arrière vers la version de `aziz.io/release` si l'attente dépasse 600 s ou si la fumée échoue.
// Rendu par kubectl kustomize (drapeau de chargement de lib/kubectl.ts) puis `apply -f -`, jamais `apply -k`.
import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseAllDocuments } from 'yaml';
import type { CellId } from '@aziz/shared';
import { readCellEnv, type CellEnv } from './lib/cell-env.js';
import { apply, assertCellContext, call, create, kustomize, waitJob, waitRollout, type KubeObject } from './lib/kubectl.js';
import type { ImageDigest, Release } from './lib/lock.js';
import { exitWith, fail, ok, type ScriptResult } from './lib/script-result.js';

export type DeployStep = 'render' | 'dry-run' | 'migrate' | 'apply' | 'rollout' | 'realm' | 'smoke' | 'annotate';
export type DeployResult = { cellId: CellId; release: Release; previous: string | null;
  steps: { name: DeployStep; ok: boolean; skipped: boolean; seconds: number }[]; rolledBack: boolean };
export type DeployIo = { cellsDir?: string; smoke?: (env: CellEnv) => Promise<boolean>; fetch?: typeof fetch };

const STEPS: DeployStep[] = ['render', 'dry-run', 'migrate', 'apply', 'rollout', 'realm', 'smoke', 'annotate'];
const IMAGES = ['api', 'portal', 'collabora', 'egress', 'ops'] as const;
const OVERLAYS = ['cluster', 'app', 'office'] as const;
const RELEASE = 'aziz.io/release';
const HELD = 'aziz.io/workers-held';
const ROLLOUT_SECONDS = 600;
const MIGRATE_SECONDS = 900;
const REALM_SECONDS = 300;
const PLACEHOLDER = new RegExp(`[^\\s"']*/(${IMAGES.join('|')})@sha256:0{64}`, 'g');
const WORKLOADS = new Set(['Deployment', 'StatefulSet', 'DaemonSet']);

type Rendered = { images: Release['images']; objects: KubeObject[]; migrate: KubeObject | undefined; realm: KubeObject | undefined };

// Résolution `REGISTRY/<nom>:<gitSha>` → empreinte (API de distribution, `Docker-Content-Digest`).
// piggy: authentification Basic seule, par AZIZ_REGISTRY_AUTH_FILE (« utilisateur:mot de passe ») ; voie de montée :
// échange de jeton Bearer si le registre retenu l'exige.
async function resolveImages(registry: string, gitSha: string, get: typeof fetch): Promise<ScriptResult<Release['images']>> {
  const [host = '', ...path] = registry.split('/');
  const scheme = /^(localhost|127\.0\.0\.1|[a-z0-9.-]+\.localhost)(:\d+)?$/.test(host) ? 'http' : 'https';
  const headers: Record<string, string> = { accept: ['application/vnd.oci.image.index.v1+json', 'application/vnd.oci.image.manifest.v1+json',
    'application/vnd.docker.distribution.manifest.list.v2+json', 'application/vnd.docker.distribution.manifest.v2+json'].join(', ') };
  const authFile = process.env.AZIZ_REGISTRY_AUTH_FILE;
  if (authFile) headers.authorization = `Basic ${Buffer.from(readFileSync(authFile, 'utf8').trim()).toString('base64')}`;
  const images: Partial<Record<(typeof IMAGES)[number], ImageDigest>> = {};
  const missing: string[] = [];
  for (const name of IMAGES) {
    let res: Response;
    try {
      res = await get(`${scheme}://${host}/v2/${[...path, name].join('/')}/manifests/${gitSha}`, { method: 'HEAD', headers });
    } catch (err) {
      return fail('dependency_unreachable', `registre ${host} injoignable : ${(err as Error).message}`);
    }
    const digest = res.headers.get('docker-content-digest') ?? '';
    if (res.status === 404) missing.push(name);
    else if (!res.ok) return fail('dependency_unreachable', `registre ${host} : HTTP ${res.status} pour ${name}`);
    else if (!/^sha256:[a-f0-9]{64}$/.test(digest)) return fail('check_failed', `registre ${host} : empreinte illisible pour ${name}`);
    else images[name] = digest as ImageDigest;
  }
  if (missing.length) return fail('precondition', `images absentes du registre pour ${gitSha} : ${missing.join(', ')}`);
  return ok(images as Release['images']);
}

// Rend les trois surcouches avec les empreintes de la version ; contrôle B.1.4 règle 1 sur ce rendu.
// piggy: seule la règle 1 de B.1.4 est contrôlée ici ; voie de montée : lancer les tests de politique (render,
// network-policy, pod-security) sur ce rendu — ils tournent dans la tâche `policy` de deploy.yml sur le même commit.
async function renderRelease(cellId: string, env: CellEnv, gitSha: string, hold: boolean, get: typeof fetch):
  Promise<ScriptResult<Rendered>> {
  const images = await resolveImages(env.REGISTRY, gitSha, get);
  if (!images.ok) return images;
  const docs: KubeObject[] = [];
  for (const overlay of OVERLAYS) {
    const r = await kustomize(`cells/${cellId}/${overlay}`);
    if (!r.ok) return r;
    const yaml = r.data.replace(PLACEHOLDER, (_m, name: (typeof IMAGES)[number]) => `${env.REGISTRY}/${name}@${images.data[name]}`);
    const loose = [...yaml.matchAll(/^\s*(?:-\s+)?image:\s*["']?([^\s"']+)/gm)].map((m) => m[1] ?? '')
      .filter((i) => !/^[a-z0-9.:/_-]+@sha256:[a-f0-9]{64}$/.test(i) || /@sha256:0{64}$/.test(i));
    if (loose.length) return fail('check_failed', `cells/${cellId}/${overlay} : image sans empreinte résolue : ${loose[0]}`);
    docs.push(...parseAllDocuments(yaml).map((d) => d.toJS() as KubeObject | null).filter((o): o is KubeObject => o !== null));
  }
  const isJob = (o: KubeObject, prefix: string) => o.kind === 'Job' && o.metadata.name.startsWith(prefix);
  const migrate = docs.find((o) => isJob(o, 'aziz-api-migrate'));
  const realm = docs.find((o) => isJob(o, 'aziz-keycloak-realm'));
  // Une tâche est immuable : une tâche de migration par version (A 5.4).
  if (migrate) migrate.metadata.name = `aziz-api-migrate-${gitSha.slice(0, 7)}`;
  const objects = docs.filter((o) => o.kind !== 'Job');
  if (hold) {
    const worker = objects.find((o) => o.kind === 'Deployment' && o.metadata.name === 'aziz-api-worker');
    if (worker) (worker.spec as { replicas?: number }).replicas = 0;
  }
  return ok({ images: images.data, objects, migrate, realm });
}

// Attend toutes les charges du rendu, `seconds` au total.
async function waitAll(objects: KubeObject[], ns: string, seconds: number): Promise<ScriptResult<unknown>> {
  const start = performance.now();
  for (const o of objects.filter((x) => WORKLOADS.has(x.kind))) {
    const left = seconds - Math.floor((performance.now() - start) / 1000);
    const r = left > 0 ? await waitRollout(o.metadata.namespace ?? ns, `${o.kind.toLowerCase()}/${o.metadata.name}`, left)
      : fail('timeout', `attente des charges au-delà de ${seconds} s`);
    if (!r.ok) return r;
  }
  return ok(null);
}

// Fumée : `/healthz` de l'hôte de la cellule rend 200 par l'entrée (B.2.9, exemple 2).
const httpsSmoke = (env: CellEnv) => new Promise<boolean>((resolve) => {
  const req = request({ host: env.CELL_HOST, path: '/healthz', method: 'GET', timeout: 10_000,
    rejectUnauthorized: env.TLS_MODE !== 'selfsigned' }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('timeout', () => req.destroy());
  req.on('error', () => resolve(false));
  req.end();
});

export async function deploy(args: string[], io: DeployIo = {}): Promise<ScriptResult<DeployResult>> {
  const usage = 'usage : deploy.ts <cellId> --release <gitSha> [--skip-migrate] [--hold-workers] [--dry-run]';
  const [cellId, ...rest] = args;
  let gitSha = '';
  const flags = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] ?? '';
    if (a === '--release' && rest[i + 1]) gitSha = rest[++i] ?? '';
    else if (['--skip-migrate', '--hold-workers', '--dry-run'].includes(a)) flags.add(a);
    else return fail('usage', usage);
  }
  if (!cellId || !/^[a-z][a-z0-9]{1,7}$/.test(cellId) || !/^[0-9a-f]{40}$/.test(gitSha)) return fail('usage', usage);
  const hold = flags.has('--hold-workers');
  const get = io.fetch ?? fetch;

  // Contrôles locaux, avant tout appel à la grappe ou au registre.
  const cellsDir = io.cellsDir ?? fileURLToPath(new URL('./cells/', import.meta.url));
  const envPath = join(cellsDir, cellId, 'cell.env');
  if (!existsSync(envPath)) return fail('precondition', `cells/${cellId}/cell.env introuvable`);
  if (readFileSync(envPath, 'utf8').includes('<à fixer')) return fail('precondition', `cells/${cellId}/cell.env : valeur « <à fixer » (hôtes de P5-T013)`);
  const cell = readCellEnv(cellId, cellsDir);
  if ('issues' in cell) {
    return fail('invalid_cell_env', `cell.env de ${cellId} invalide`,
      Object.fromEntries(cell.issues.map((x, i) => [`${i}:${x.key ?? '-'}:${x.rule}`, x.message])));
  }
  const env = cell.env;
  const guard = await assertCellContext(cellId);
  if (!guard.ok) return guard;
  const ns = guard.data.namespace;
  const nsInfo = await call(['get', 'namespace', ns, '-o', 'json'], `lecture de l'espace ${ns}`);
  if (!nsInfo.ok) return nsInfo;
  const annotations = (JSON.parse(nsInfo.data) as { metadata?: { annotations?: Record<string, string> } }).metadata?.annotations ?? {};
  const previous = annotations[RELEASE] ?? null;
  const wasHeld = annotations[HELD] === 'true';

  const steps: DeployResult['steps'] = [];
  const result = (images: Release['images']): DeployResult =>
    ({ cellId: cellId as CellId, release: { gitSha, images }, previous, steps, rolledBack: false });
  const skip = (...names: DeployStep[]) => names.forEach((name) => steps.push({ name, ok: true, skipped: true, seconds: 0 }));
  async function step<T>(name: DeployStep, fn: () => Promise<ScriptResult<T>>): Promise<ScriptResult<T>> {
    const start = performance.now();
    const r = await fn();
    steps.push({ name, ok: r.ok, skipped: false, seconds: Math.round((performance.now() - start) / 1000) });
    process.stderr.write(`étape ${name} : ${r.ok ? 'faite' : 'en échec'}\n`);
    return r;
  }

  // Rejouable : même version, même état des ouvriers = aucun changement.
  if (previous === gitSha && wasHeld === hold) {
    const images = await resolveImages(env.REGISTRY, gitSha, get);
    if (!images.ok) return images;
    skip(...STEPS);
    process.stderr.write(`${gitSha} déjà en service dans ${ns} : aucun changement\n`);
    return ok(result(images.data));
  }

  const rendered = await step('render', () => renderRelease(cellId, env, gitSha, hold, get));
  if (!rendered.ok) return rendered;
  const { objects, migrate, realm, images } = rendered.data;
  if (!realm || (!migrate && !flags.has('--skip-migrate'))) {
    return fail('precondition', `rendu de cells/${cellId} incomplet : tâches aziz-api-migrate et aziz-keycloak-realm attendues`);
  }
  const checked = await step('dry-run', () => apply(objects, { dryRun: 'server' }));
  if (!checked.ok) return checked;
  if (flags.has('--dry-run')) {
    skip('migrate', 'apply', 'rollout', 'realm', 'smoke', 'annotate');
    return ok(result(images));
  }

  if (migrate && !flags.has('--skip-migrate')) {
    const m = await step('migrate', async () => {
      const a = await apply([migrate], { dryRun: 'none' });
      return a.ok ? waitJob(migrate.metadata.namespace ?? ns, migrate.metadata.name, MIGRATE_SECONDS) : a;
    });
    if (!m.ok) return fail('check_failed', `migration ${migrate.metadata.name} en échec : rien d'autre n'est appliqué`);
  } else {
    // piggy: --skip-migrate ne compare pas encore schema_migrations à la migration attendue par l'image (précision 3
    // de B.9.2) : P1 n'expose pas ce nom ; voie de montée : étiquette d'image lue au registre, comparée par aziz_prov.
    skip('migrate');
  }

  // Retour arrière : la version précédente est réappliquée, sans migration ; l'annotation reste la sienne.
  const rollback = async (cause: string): Promise<ScriptResult<DeployResult>> => {
    if (!previous) return fail('check_failed', `${cause} ; aucune version précédente à réappliquer`, { rolledBack: false });
    process.stderr.write(`${cause} : retour à ${previous}\n`);
    const back = await renderRelease(cellId, env, previous, wasHeld, get);
    const applied = back.ok ? await apply(back.data.objects, { dryRun: 'none' }) : back;
    const ready = back.ok && applied.ok ? await waitAll(back.data.objects, ns, ROLLOUT_SECONDS) : applied;
    return fail('rolled_back', `${cause} : version ${previous} réappliquée`,
      { rolledBack: true, previous, rollbackReady: ready.ok, failedStep: steps.at(-1)?.name ?? '' });
  };

  const applied = await step('apply', () => apply(objects, { dryRun: 'none' }));
  if (!applied.ok) return rollback('application en échec');
  const ready = await step('rollout', () => waitAll(objects, ns, ROLLOUT_SECONDS));
  if (!ready.ok) return rollback(`charges non prêtes en ${ROLLOUT_SECONDS} s`);

  // La tâche du realm est recréée à chaque déploiement (B.7).
  const realmNs = realm.metadata.namespace ?? ns;
  const r = await step('realm', async () => {
    const del = await call(['delete', 'job', realm.metadata.name, '-n', realmNs, '--ignore-not-found'], 'suppression de la tâche du realm');
    if (!del.ok) return del;
    const c = await create([realm]);
    return c.ok ? waitJob(realmNs, realm.metadata.name, REALM_SECONDS) : c;
  });
  if (!r.ok) return fail('check_failed', 'tâche aziz-keycloak-realm en échec (RealmApplyFailed) : version non annotée');

  const smoke = await step('smoke', async () => ((await (io.smoke ?? httpsSmoke)(env))
    ? ok(null) : fail('check_failed', `https://${env.CELL_HOST}/healthz ne rend pas 200`)));
  if (!smoke.ok) return rollback('fumée rouge');

  const annotated = await step('annotate', async () => {
    const cm = await apply([{ apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'aziz-cell-release', namespace: ns },
      data: { gitSha } }], { dryRun: 'none' });
    if (!cm.ok) return cm;
    return call(['annotate', 'namespace', ns, `${RELEASE}=${gitSha}`, hold ? `${HELD}=true` : `${HELD}-`, '--overwrite'],
      `annotation de ${ns}`);
  });
  if (!annotated.ok) return annotated;
  return ok(result(images));
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) exitWith(await deploy(argv.slice(2)));
