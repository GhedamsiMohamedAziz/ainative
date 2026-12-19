// `rotate-master-key.ts <cellId> [--retire <key_id>] [--dry-run]` (P5-T042 ; A 5.11, A 6.6, B.9.2).
// Ajoute un key_id tiré par crypto.randomBytes, le rend courant, redémarre aziz-api-web et aziz-api-worker et autorise
// une nouvelle impression du lot ; `--retire` retire un ancien key_id quand plus aucune ligne de `secrets` ne le porte.
// Le Secret est remplacé par `replace` (aucun double dans une annotation) ; aucune valeur n'est imprimée ni écrite.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readCellEnv } from '../lib/cell-env.js';
import { assertCellContext, call, replace, waitRollout, type KubeObject } from '../lib/kubectl.js';
import { exitWith, fail, ok, type ScriptResult } from '../lib/script-result.js';
import { b64, ESCROW_MARK } from './init-secrets.js';

export type Query = (sql: string, params: unknown[]) => Promise<number>;
export type Io = { cellsDir?: string; now?: Date; query?: Query };
export type SecretObject = KubeObject & { metadata: { annotations?: Record<string, string> }; data?: Record<string, string> };
type Files = Record<string, string>;
export type RotateMasterKeyData = { current: string; readable: string[]; retired?: string };

const KEY_ID = /^k[0-9]{8}[a-z]$/;
const COUNT_SQL = 'SELECT count(*) FROM secrets WHERE key_id = $1';
const READERS = ['deployment/aziz-api-web', 'deployment/aziz-api-worker']; // A 5.11 : seuls lecteurs de la clé

/** Cellule connue, cell.env valide, contexte kubectl de cette cellule : rend l'espace de noms. */
export async function openCell(cellId: string | undefined, cellsDir?: string): Promise<ScriptResult<{ ns: string }>> {
  const dir = cellsDir ?? fileURLToPath(new URL('../cells/', import.meta.url));
  if (!cellId || !/^[a-z][a-z0-9]{1,7}$/.test(cellId)) return fail('usage', `identifiant de cellule invalide : ${JSON.stringify(cellId)}`);
  if (!existsSync(join(dir, cellId, 'cell.env'))) return fail('precondition', `cells/${cellId}/cell.env introuvable`);
  const cell = readCellEnv(cellId, dir);
  if ('issues' in cell) return fail('invalid_cell_env', `cell.env de ${cellId} invalide`);
  const guard = await assertCellContext(cellId);
  return guard.ok ? ok({ ns: guard.data.namespace }) : guard;
}

/** Lit un Secret et décode ses fichiers ; jamais imprimés. */
export async function readSecret(ns: string, name: string): Promise<ScriptResult<{ obj: SecretObject; files: Files }>> {
  const r = await call(['get', 'secret', name, '-n', ns, '-o', 'json'], `lecture de secret/${name}`);
  if (!r.ok) return r.error.code === 'check_failed' ? fail('precondition', `secret/${name} absent de ${ns} ou illisible`) : r;
  const obj = JSON.parse(r.data) as SecretObject;
  const files = Object.fromEntries(Object.entries(obj.data ?? {}).map(([k, v]) => [k, Buffer.from(v, 'base64').toString('utf8')]));
  return ok({ obj, files });
}

/** Remplace les fichiers du Secret lu (les autres champs, dont resourceVersion, sont gardés). */
export async function writeSecret(obj: SecretObject, files: Files): Promise<ScriptResult<unknown>> {
  const data = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v, 'utf8').toString('base64')]));
  return replace([{ ...obj, data }]);
}

/** Redémarre des charges (`kind/nom`) et attend qu'elles soient prêtes. */
export async function restart(ns: string, targets: string[]): Promise<ScriptResult<string[]>> {
  if (!targets.length) return ok([]);
  const r = await call(['rollout', 'restart', ...targets, '-n', ns], `redémarrage dans ${ns}`);
  if (!r.ok) return r;
  for (const t of targets) {
    const w = await waitRollout(ns, t, 600);
    if (!w.ok) return w;
  }
  return ok(targets);
}

// Décompte par aziz_prov (A 5.18) ; connexion lue dans AZIZ_OPS_DB_URL_FILE (A 7.5), jamais imprimée.
const dbCount: Query = async (sql, params) => {
  const path = process.env.AZIZ_OPS_DB_URL_FILE;
  if (!path) throw new Error('AZIZ_OPS_DB_URL_FILE absent');
  // pg est déclaré par @aziz/infra mais sans types dans ce paquet : import dynamique typé au plus juste.
  const { default: pg } = (await import('pg' as string)) as { default: { Client: new (o: { connectionString: string }) => {
    connect(): Promise<void>; end(): Promise<void>; query(q: string, p: unknown[]): Promise<{ rows: { count: string }[] }> } } };
  const client = new pg.Client({ connectionString: readFileSync(path, 'utf8').trim() });
  await client.connect();
  try { return Number((await client.query(sql, params)).rows[0]?.count); } finally { await client.end(); }
};

export async function rotateMasterKey(args: string[], io: Io = {}): Promise<ScriptResult<RotateMasterKeyData>> {
  const [cellId, ...rest] = args;
  let retire: string | undefined;
  let dryRun = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--retire' && rest[i + 1]) retire = rest[++i];
    else if (rest[i] === '--dry-run') dryRun = true;
    else return fail('usage', 'usage : rotate-master-key.ts <cellId> [--retire <key_id>] [--dry-run]');
  }
  if (retire !== undefined && !KEY_ID.test(retire)) return fail('usage', `--retire : key_id invalide : ${JSON.stringify(retire)}`);
  const cell = await openCell(cellId, io.cellsDir);
  if (!cell.ok) return cell;
  const { ns } = cell.data;
  const secret = await readSecret(ns, 'aziz-api-master-key');
  if (!secret.ok) return secret;
  const { obj, files } = secret.data;
  const current = files.current ?? '';
  const keyIds = Object.keys(files).filter((k) => KEY_ID.test(k)).sort();
  if (!keyIds.includes(current)) return fail('precondition', 'aziz-api-master-key sans clé courante');

  if (retire !== undefined) {
    if (retire === current) return fail('precondition', `${retire} est la clé courante : elle ne se retire pas`);
    if (!keyIds.includes(retire)) return fail('precondition', `${retire} absent de aziz-api-master-key`);
    let count: number;
    try { count = await (io.query ?? dbCount)(COUNT_SQL, [retire]); } catch (err) {
      return fail('dependency_unreachable', `décompte de secrets : ${(err as Error).message}`);
    }
    if (count !== 0) return fail('precondition', `${count} ligne(s) de secrets encore scellée(s) par ${retire} : rien n'est retiré`, { count });
    const { [retire]: _gone, ...kept } = files;
    const data = { current, readable: keyIds.filter((k) => k !== retire), retired: retire };
    if (dryRun) { process.stderr.write(`dry-run : retrait de ${retire}\n`); return ok(data); }
    const w = await writeSecret(obj, kept);
    return w.ok ? ok(data) : w;
  }

  const day = (io.now ?? new Date()).toISOString().slice(0, 10).replaceAll('-', '');
  const letter = [...'abcdefghijklmnopqrstuvwxyz'].find((l) => !keyIds.includes(`k${day}${l}`));
  if (!letter) return fail('precondition', `26 clés déjà créées le ${day}`);
  const keyId = `k${day}${letter}`;
  const data = { current: keyId, readable: [...keyIds, keyId].sort() };
  if (dryRun) {
    process.stderr.write(`dry-run : nouvelle clé courante ${keyId} ; redémarrage de ${READERS.join(', ')}\n`);
    return ok(data);
  }
  // Sans la marque du lot imprimé : init-secrets.ts --escrow peut imprimer le lot de la nouvelle clé (B.6.6).
  const { [ESCROW_MARK]: _mark, ...annotations } = obj.metadata.annotations ?? {};
  const w = await writeSecret({ ...obj, metadata: { ...obj.metadata, annotations } }, { ...files, current: keyId, [keyId]: b64(32) });
  if (!w.ok) return w;
  const r = await restart(ns, READERS);
  if (!r.ok) return r;
  process.stderr.write(`clé courante : ${keyId} ; imprimer le lot : init-secrets.ts ${cellId} --escrow\n`);
  return ok(data);
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) exitWith(await rotateMasterKey(argv.slice(2)));
