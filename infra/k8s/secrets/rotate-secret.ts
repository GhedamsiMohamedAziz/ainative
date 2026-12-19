// `rotate-secret.ts <cellId> <Secret> [--dry-run]` (P5-T042 ; A 5.11, B.1.5, B.5.3, B.9.2).
// Mot de passe SQL : `ALTER ROLE … PASSWORD` côté serveur (vérificateur SCRAM calculé ici, envoyé par l'entrée standard
// de `kubectl exec` : le mot de passe ne quitte pas le poste), puis Secret, puis lecteurs redémarrés. Clé de seau :
// nouvelle paire, importée par la tâche aziz-objectstore-buckets rejouée, puis écrivain redémarré. Clé de session :
// `current` devient `previous`. Aucune valeur imprimée ni écrite sur disque.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { argv } from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { call, create, kustomize, waitJob, type KubeObject } from '../lib/kubectl.js';
import { exitWith, fail, ok, type ScriptResult } from '../lib/script-result.js';
import { alnum, b64, hex } from './init-secrets.js';
import { openCell, readSecret, restart, writeSecret } from './rotate-master-key.js';

type Kind = 'sql' | 'bucket' | 'session';
const CNPG_CLUSTER = 'cluster.postgresql.cnpg.io/aziz-postgres';
// Table « Secret → lecteurs » de A 5.11 (charges à redémarrer ; une tâche ou un CronJob relit au prochain lancement).
// Le Pooler aziz-pgbouncer est servi par le Deployment du même nom que crée CloudNativePG.
export const ROTATABLE: Record<string, { kind: Kind; readers: string[] }> = {
  'aziz-postgres-owner': { kind: 'sql', readers: [] }, // aziz-api-migrate seul
  'aziz-postgres-app': { kind: 'sql', readers: ['aziz-api-web', 'aziz-api-worker', 'aziz-api-parser', 'aziz-pgbouncer'] },
  'aziz-postgres-prov': { kind: 'sql', readers: ['aziz-api-web', 'aziz-api-worker'] }, // et aziz-backup-export (CronJob)
  'aziz-postgres-keycloak': { kind: 'sql', readers: ['aziz-keycloak'] },
  'aziz-objectstore-files': { kind: 'bucket', readers: ['aziz-opencloud'] },
  'aziz-objectstore-pg': { kind: 'bucket', readers: [CNPG_CLUSTER] },
  'aziz-objectstore-anchors': { kind: 'bucket', readers: [] }, // aziz-backup-export (CronJob)
  'aziz-objectstore-logs': { kind: 'bucket', readers: ['aziz-loki'] },
  'aziz-portal-session': { kind: 'session', readers: ['aziz-portal'] },
};
// piggy: aziz-keycloak-clients (apply-realm.ts), aziz-keycloak-admin, aziz-opencloud-service (forme S1),
// aziz-objectstore-admin (tous les nœuds Garage à la fois) et aziz-egress-smtp (prestataire) sont refusés ici ;
// voie de montée : un cas par Secret quand sa procédure de renouvellement est fixée.
const DEDICATED: Record<string, string> = {
  'aziz-api-master-key': 'rotate-master-key.ts', 'aziz-ingress-tls': 'cert-manager',
};

// Vérificateur SCRAM-SHA-256 de PostgreSQL (RFC 5802/7677) : le serveur ne reçoit jamais le mot de passe en clair.
function scram(password: string): string {
  const salt = randomBytes(16);
  const iterations = 4096;
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const hmac = (key: Buffer, s: string) => createHmac('sha256', key).update(s).digest();
  const stored = createHash('sha256').update(hmac(salted, 'Client Key')).digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${stored.toString('base64')}:${hmac(salted, 'Server Key').toString('base64')}`;
}

async function alterRole(ns: string, role: string, password: string): Promise<ScriptResult<unknown>> {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(role)) return fail('precondition', `nom de rôle inattendu : ${JSON.stringify(role)}`);
  const pod = await call(['get', 'pods', '-n', ns, '-l', 'cnpg.io/cluster=aziz-postgres,cnpg.io/instanceRole=primary', '-o', 'name'],
    'recherche du primaire aziz-postgres');
  if (!pod.ok) return pod;
  const primary = pod.data.split('\n')[0]?.trim();
  if (!primary) return fail('precondition', `aucun primaire aziz-postgres dans ${ns}`);
  // piggy: `exec` dans un pod de données déclenche K8sExecIntoDataPod (attendu : action nominative de l'exploitant) ;
  // voie de montée : rôle SQL dédié CREATEROLE joint par AZIZ_OPS_DB_URL_FILE.
  return call(['exec', '-i', '-n', ns, primary, '-c', 'postgres', '--', 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', 'postgres'],
    `ALTER ROLE ${role}`, `ALTER ROLE "${role}" PASSWORD '${scram(password)}';\n`);
}

/** Charges présentes parmi les lecteurs, dans l'ordre de la table ; une absente (forme d'OpenCloud…) est signalée. */
async function presentReaders(ns: string, readers: string[]): Promise<ScriptResult<string[]>> {
  const r = await call(['get', 'deployments,statefulsets', '-n', ns, '-o', 'name'], `liste des charges de ${ns}`);
  if (!r.ok) return r;
  const names = r.data.split('\n').map((l) => l.trim().replace(/^[a-z]+\.apps\//, '')).filter(Boolean);
  const found: string[] = [];
  for (const reader of readers) {
    const hit = reader === CNPG_CLUSTER ? reader : names.find((n) => n.endsWith(`/${reader}`));
    if (hit) found.push(hit);
    else process.stderr.write(`lecteur absent de ${ns}, ignoré : ${reader}\n`);
  }
  return ok(found);
}

export async function rotateSecret(args: string[], io: { cellsDir?: string } = {}):
  Promise<ScriptResult<{ secret: string; restarted: string[] }>> {
  const [cellId, name, ...rest] = args;
  const dryRun = rest.length === 1 && rest[0] === '--dry-run';
  if (!cellId || !name || (rest.length && !dryRun)) return fail('usage', 'usage : rotate-secret.ts <cellId> <Secret> [--dry-run]');
  if (DEDICATED[name]) return fail('usage', `${name} ne se renouvelle pas ici : ${DEDICATED[name]}`);
  const spec = ROTATABLE[name];
  if (!spec) return fail('usage', `${JSON.stringify(name)} : Secret non renouvelable par ce script (${Object.keys(ROTATABLE).join(', ')})`);
  const cell = await openCell(cellId, io.cellsDir);
  if (!cell.ok) return cell;
  const { ns } = cell.data;
  const secret = await readSecret(ns, name);
  if (!secret.ok) return secret;
  const { obj, files } = secret.data;
  const readers = await presentReaders(ns, spec.readers);
  if (!readers.ok) return readers;

  // Tâche d'import des clés de seau, prise dans le rendu avant toute écriture.
  // piggy: image de la tâche lue dans le rendu (verrou) ; voie de montée : reprendre l'image de la tâche en place.
  let job: KubeObject | undefined;
  if (spec.kind === 'bucket') {
    const r = await kustomize(`cells/${cellId}/app`);
    if (!r.ok) return r;
    job = parseAllDocuments(r.data).map((d) => d.toJS() as KubeObject | null)
      .find((o) => o?.kind === 'Job' && o.metadata.name === 'aziz-objectstore-buckets') ?? undefined;
    if (!job) return fail('precondition', `tâche aziz-objectstore-buckets absente du rendu de cells/${cellId}/app`);
  }
  if (dryRun) {
    process.stderr.write(`dry-run : renouvellement de secret/${name} ; redémarrage de ${readers.data.join(', ') || 'aucune charge'}\n`);
    return ok({ secret: name, restarted: readers.data });
  }

  let next: Record<string, string>;
  if (spec.kind === 'sql') {
    const old = files.password ?? '';
    const password = alnum(32);
    if (!old) return fail('precondition', `${name} sans fichier password`);
    const altered = await alterRole(ns, files.username ?? '', password);
    if (!altered.ok) return altered;
    next = Object.fromEntries(Object.entries(files).map(([k, v]) =>
      [k, k === 'password' ? password : k.startsWith('uri') ? v.replace(`:${old}@`, `:${password}@`) : v]));
  } else if (spec.kind === 'bucket') {
    next = { ...files, 'access-key': `GK${hex(12)}`, 'secret-key': hex(32) };
  } else {
    next = { ...files, current: b64(32), previous: files.current ?? '' };
  }
  const w = await writeSecret(obj, next);
  if (!w.ok) return w;

  if (job) {
    // piggy: l'ancienne clé reste connue de Garage ; voie de montée : retrait par l'API d'administration (rotate-secrets.md).
    const del = await call(['delete', 'job', 'aziz-objectstore-buckets', '-n', ns, '--ignore-not-found'], 'suppression de la tâche');
    if (!del.ok) return del;
    const c = await create([job]);
    if (!c.ok) return c;
    const done = await waitJob(ns, 'aziz-objectstore-buckets', 300);
    if (!done.ok) return done;
  }

  const workloads = readers.data.filter((t) => t !== CNPG_CLUSTER);
  const r = await restart(ns, workloads);
  if (!r.ok) return r;
  if (readers.data.includes(CNPG_CLUSTER)) {
    // Redémarrage progressif géré par l'opérateur (même annotation que `kubectl cnpg restart`).
    const a = await call(['annotate', CNPG_CLUSTER, '-n', ns, `kubectl.kubernetes.io/restartedAt=${new Date().toISOString()}`, '--overwrite'],
      'redémarrage de aziz-postgres');
    if (!a.ok) return a;
  }
  return ok({ secret: name, restarted: readers.data });
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) exitWith(await rotateSecret(argv.slice(2)));
