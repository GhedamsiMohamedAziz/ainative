// `init-secrets.ts <cellId> [--only <Secret>] [--escrow] [--from-escrow]` (P5-T041 ; A 5.11, B.1.5, B.6.6, B.9.2).
// Crée les Secret absents de la cellule avec des valeurs tirées par crypto.randomBytes, envoyées à l'API par l'entrée
// standard de kubectl : rien n'est écrit sur disque, aucune valeur n'est imprimée, sauf le lot de `--escrow`.
// N'écrase jamais un Secret présent. `aziz-egress-smtp` et `aziz-ingress-tls` restent déposés par l'exploitant.
import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readCellEnv, type CellEnv } from '../lib/cell-env.js';
import { apply, assertCellContext, type KubeObject } from '../lib/kubectl.js';
import { exitWith, fail, ok, type ScriptResult } from '../lib/script-result.js';

export const MANAGED = [
  'aziz-api-master-key', 'aziz-postgres-owner', 'aziz-postgres-app', 'aziz-postgres-prov', 'aziz-postgres-keycloak',
  'aziz-keycloak-admin', 'aziz-keycloak-clients', 'aziz-portal-session', 'aziz-opencloud-service',
  'aziz-objectstore-admin', 'aziz-objectstore-files', 'aziz-objectstore-pg', 'aziz-objectstore-anchors',
  'aziz-objectstore-logs',
] as const;
type Managed = (typeof MANAGED)[number];
type Files = Record<string, string>;
export type InitSecretsData = { created: string[]; existing: string[] };
export type Io = { out: (s: string) => void; stdin: () => Promise<string>; cellsDir?: string; now?: Date };

const ESCROW_MARK = 'aziz.io/escrow-printed'; // annotation de aziz-api-master-key : key_id dont le lot a été imprimé
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const alnum = (n: number) => Array.from({ length: n }, () => ALNUM[randomInt(ALNUM.length)]).join('');
const hex = (bytes: number) => randomBytes(bytes).toString('hex');
const b64 = (bytes: number) => randomBytes(bytes).toString('base64');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const pg = (user: string, pw: string, host: string, db: string) => `postgres://${user}:${pw}@${host}:5432/${db}?sslmode=require`;

// Contenu exact de chaque Secret (B.1.5) ; aucun fichier ne finit par un saut de ligne.
function generate(name: Managed, env: CellEnv, master: { keyId: string; key: string }): Files {
  const role = (username: string) => ({ username, password: alnum(32) });
  const globalHost = env.GLOBAL_DB_HOST || 'aziz-pgbouncer';
  switch (name) {
    case 'aziz-api-master-key': return { current: master.keyId, [master.keyId]: master.key };
    case 'aziz-postgres-owner': {
      const r = role('aziz_owner');
      const uri = pg(r.username, r.password, 'aziz-postgres-rw', 'aziz_cell');
      return env.IS_GLOBAL_MIGRATOR === 'true'
        ? { ...r, uri, 'uri-global': pg(r.username, r.password, env.GLOBAL_DB_HOST || 'aziz-postgres-rw', 'aziz_global') }
        : { ...r, uri };
    }
    case 'aziz-postgres-app': {
      const r = role('aziz_app');
      return { ...r, 'uri-cell': pg(r.username, r.password, 'aziz-pgbouncer', 'aziz_cell'),
        'uri-global': pg(r.username, r.password, globalHost, 'aziz_global') };
    }
    case 'aziz-postgres-prov': {
      const r = role('aziz_prov');
      return { ...r, uri: pg(r.username, r.password, 'aziz-pgbouncer', 'aziz_cell') };
    }
    case 'aziz-postgres-keycloak': return role('keycloak');
    case 'aziz-keycloak-admin': return role('aziz-bootstrap');
    case 'aziz-keycloak-clients': return { portal: alnum(48), api: alnum(48) };
    case 'aziz-portal-session': return { current: b64(32), previous: '' };
    // piggy: forme provisoire tant que l'essai S1 n'a pas relevé l'identité de service d'OpenCloud ; voie de montée :
    // remplacer ces deux fichiers par la forme de docs/adr/spikes/S1-resultat.md (seul ce cas change).
    case 'aziz-opencloud-service': return role('aziz-api');
    case 'aziz-objectstore-admin': return { 'rpc-secret': hex(32), 'admin-token': alnum(48) };
    // Clés au format de Garage (ADR p5-03) : identifiant GK + 24 hexadécimaux, secret de 64 hexadécimaux.
    default: return { 'access-key': `GK${hex(12)}`, 'secret-key': hex(32) };
  }
}

const secret = (name: string, ns: string, files: Files, annotations?: Record<string, string>): KubeObject => ({
  apiVersion: 'v1', kind: 'Secret', type: 'Opaque',
  metadata: { name, namespace: ns, ...(annotations ? { annotations } : {}) },
  data: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v, 'utf8').toString('base64')])),
});

// Appels de kubectl propres à ce script (lecture de Secret, annotation) ; la sortie d'erreur de kubectl n'est jamais
// recopiée : elle peut citer une valeur.
function kubectl(args: string[]): Promise<{ code: number; stdout: string } | null> {
  return new Promise((resolve) => {
    execFile('kubectl', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      if (err?.code === 'ENOENT') return resolve(null);
      resolve({ code: err ? 1 : 0, stdout });
    });
  });
}
const kubeFail = (r: { code: number } | null, what: string) => (r === null
  ? fail<never>('dependency_unreachable', 'kubectl introuvable dans le PATH')
  : fail<never>('check_failed', `${what} a échoué`, { exitCode: r.code }));

// Lot de séquestre (B.6.6) : lignes 1 à 4, puis empreinte SHA-256 de ces quatre lignes jointes par « \n ».
const LABELS = ['1. key_id courant        : ', '2. clé maîtresse         : ', '3. jeton de grappe k3s   : ',
  "4. clé de chiffrement des secrets d'etcd : "];
const DIGEST_LABEL = 'empreinte du lot (SHA-256 des lignes 1 à 4) : ';

function bundleText(cellId: string, date: string, values: string[]): string {
  const four = LABELS.map((l, i) => `${l}${values[i]}`);
  return [`AZIZ — LOT DE SÉQUESTRE — cellule ${cellId} — ${date} — exemplaire à imprimer en 2 copies`, ...four,
    '5. phrase du disque hors site : (à compléter à la main par le dépositaire)', `${DIGEST_LABEL}${sha256(four.join('\n'))}`, ''].join('\n');
}

function parseBundle(text: string): ScriptResult<{ keyId: string; key: string }> {
  const lines = text.split('\n').map((l) => l.replace(/\s+$/, ''));
  const four = LABELS.map((l) => lines.find((line) => line.startsWith(l.trimEnd().replace(/\s+:$/, ''))) ?? '');
  const digest = lines.find((l) => l.startsWith(DIGEST_LABEL))?.slice(DIGEST_LABEL.length) ?? '';
  if (four.some((l) => !l) || !digest) return fail('check_failed', 'lot de séquestre incomplet : lignes 1 à 4 et empreinte attendues');
  if (sha256(four.join('\n')) !== digest) return fail('check_failed', "empreinte du lot fausse : rien n'est écrit");
  const value = (l: string) => l.slice(l.indexOf(' : ') + 3);
  const keyId = value(four[0] ?? '');
  const key = value(four[1] ?? '');
  if (!/^k[0-9]{8}[a-z]$/.test(keyId) || Buffer.from(key, 'base64').length !== 32) {
    return fail('check_failed', 'lot de séquestre : key_id ou clé maîtresse hors format');
  }
  return ok({ keyId, key });
}

const readValue = (variable: string): string | null => {
  const path = process.env[variable];
  if (!path) return null;
  try { return readFileSync(path, 'utf8').replace(/\r?\n$/, ''); } catch { return null; }
};

async function printEscrow(cellId: string, ns: string, io: Io, date: string): Promise<ScriptResult<null>> {
  const r = await kubectl(['get', 'secret', 'aziz-api-master-key', '-n', ns, '-o', 'json']);
  if (!r || r.code !== 0) return r ? fail('precondition', `aziz-api-master-key absent de ${ns}`) : kubeFail(r, 'lecture');
  const obj = JSON.parse(r.stdout) as { metadata: { annotations?: Record<string, string> }; data?: Record<string, string> };
  const data = (k: string) => Buffer.from(obj.data?.[k] ?? '', 'base64').toString('utf8');
  const keyId = data('current');
  const key = data(keyId);
  if (!keyId || !key) return fail('precondition', 'aziz-api-master-key sans clé courante');
  if (obj.metadata.annotations?.[ESCROW_MARK] === keyId) {
    return fail('precondition', `lot déjà imprimé pour ${keyId} : une nouvelle impression attend rotate-master-key.ts`);
  }
  const token = readValue('AZIZ_K3S_TOKEN_FILE');
  const etcdKey = readValue('AZIZ_ETCD_KEY_FILE');
  if (!token || !etcdKey) return fail('precondition', 'AZIZ_K3S_TOKEN_FILE et AZIZ_ETCD_KEY_FILE doivent désigner des fichiers lisibles');
  // La marque est posée avant l'impression : un échec entre les deux exige rotate-master-key.ts, jamais deux lots.
  const mark = await kubectl(['annotate', 'secret', 'aziz-api-master-key', '-n', ns, `${ESCROW_MARK}=${keyId}`, '--overwrite']);
  if (!mark || mark.code !== 0) return kubeFail(mark, 'annotation du lot');
  io.out(bundleText(cellId, date, [keyId, key, token, etcdKey]));
  return ok(null);
}

export async function initSecrets(args: string[], io: Io): Promise<ScriptResult<InitSecretsData>> {
  const [cellId, ...rest] = args;
  let only: string | undefined;
  let escrow = false;
  let fromEscrow = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--only' && rest[i + 1]) only = rest[++i];
    else if (rest[i] === '--escrow') escrow = true;
    else if (rest[i] === '--from-escrow') fromEscrow = true;
    else return fail('usage', `option inconnue : ${JSON.stringify(rest[i])}`);
  }
  const usage = 'usage : init-secrets.ts <cellId> [--only <Secret>] [--escrow] [--from-escrow]';
  if (!cellId || cellId.startsWith('-')) return fail('usage', usage);
  if (only !== undefined && !(MANAGED as readonly string[]).includes(only)) {
    return fail('usage', `--only : ${JSON.stringify(only)} n'est pas un Secret créé par ce script`);
  }
  if (escrow && fromEscrow) return fail('usage', '--escrow et --from-escrow sont exclusifs');

  const cellsDir = io.cellsDir ?? fileURLToPath(new URL('../cells/', import.meta.url));
  if (!/^[a-z][a-z0-9]{1,7}$/.test(cellId) || !existsSync(join(cellsDir, cellId, 'cell.env'))) {
    return fail('precondition', `cells/${cellId}/cell.env introuvable`);
  }
  const cell = readCellEnv(cellId, cellsDir);
  if ('issues' in cell) {
    return fail('invalid_cell_env', `cell.env de ${cellId} invalide`,
      Object.fromEntries(cell.issues.map((x, i) => [`${i}:${x.key ?? '-'}:${x.rule}`, x.message])));
  }
  const now = io.now ?? new Date();
  const date = now.toISOString().slice(0, 10);

  // Le lot saisi est vérifié avant tout appel qui écrit.
  let master = { keyId: `k${date.replaceAll('-', '')}a`, key: b64(32) };
  if (fromEscrow) {
    const parsed = parseBundle(await io.stdin());
    if (!parsed.ok) return parsed;
    master = parsed.data;
  }

  const guard = await assertCellContext(cellId);
  if (!guard.ok) return guard;
  const ns = guard.data.namespace;
  const list = await kubectl(['get', 'secrets', '-n', ns, '-o', 'name']);
  if (!list || list.code !== 0) return kubeFail(list, `liste des Secret de ${ns}`);
  const present = new Set(list.stdout.split('\n').map((l) => l.trim().replace(/^secret\//, '')).filter(Boolean));

  const wanted = MANAGED.filter((n) => !only || n === only);
  const existing = wanted.filter((n) => present.has(n)).sort();
  const created = wanted.filter((n) => !present.has(n));
  if (created.length) {
    // piggy: `kubectl apply` côté client recopie les données dans l'annotation last-applied du même Secret (même
    // chiffrement d'etcd, mêmes droits) ; voie de montée : `kubectl create -f -` dans lib/kubectl.ts.
    const objects = created.map((n) => secret(n, ns, generate(n, cell.env, master),
      n === 'aziz-api-master-key' && fromEscrow ? { [ESCROW_MARK]: master.keyId } : undefined));
    const r = await apply(objects, { dryRun: 'none' });
    if (!r.ok) return r;
  }
  for (const n of existing) process.stderr.write(`présent, inchangé : secret/${n}\n`);

  if (escrow) {
    const printed = await printEscrow(cellId, ns, io, date);
    if (!printed.ok) return printed;
  }
  return ok({ created, existing });
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const stdin = async () => {
    let text = '';
    for await (const chunk of process.stdin) text += String(chunk);
    return text;
  };
  exitWith(await initSecrets(argv.slice(2), { out: (s) => process.stdout.write(s), stdin }));
}
