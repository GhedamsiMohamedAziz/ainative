// Lecture et validation de `infra/k8s/cells/<cellId>/cell.env` (A 5.17, B.1.1, B.1.2) : P5-T001.
// Aucune lecture de l'environnement du processus : le fichier est la seule source.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// piggy: remplacé par l'import quand @aziz/shared existe ; voie de montée : P5-T015
type CellId = string;

export type Tier = 'ephemeral' | 'pilot' | 'nominal';
export type TlsMode = 'acme' | 'provided' | 'selfsigned';
export type OpenCloudShape = 'replicated' | 'single-writer' | 'absent';
export type CellEnv = {
  CELL_ID: CellId; CELL_HOST: string; OFFICE_HOST: string; ID_HOST: string; BACKUP_HOST: string;
  TIER: Tier; NODE_COUNT: string; NODE_ALLOCATABLE_CPU: string; NODE_ALLOCATABLE_MEMORY_GI: string;
  VIP_PUBLIC: string; VIP_API: string; TLS_MODE: TlsMode; ACME_EMAIL: string; REGISTRY: string;
  OPENCLOUD_SHAPE: OpenCloudShape; OBJECTSTORE_ENDPOINT: string; BACKUP_OFFSITE_CIDR: string;
  EGRESS_ALLOWED_DOMAINS: string; EGRESS_MODEL_ADDRESS: string;
  SMTP_RELAY_HOST: string; SMTP_FROM: string; SMTP_DELIVER: 'true' | 'false'; ALERT_EMAIL: string;
  MAX_ACCOUNTS: string; IS_GLOBAL_MIGRATOR: 'true' | 'false'; GLOBAL_DB_HOST: string; GLOBAL_HOST: string;
};
export type CellEnvRule = 'syntax' | 'missing' | 'unknown' | 'duplicate' | 'format' | 'cross' | 'folder';
export type CellEnvIssue = { key: keyof CellEnv | null; rule: CellEnvRule; message: string };

const CELLS_DIR = fileURLToPath(new URL('../cells/', import.meta.url));

const DNS = /^(?=.{1,200}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const IPV4 = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
// piggy: forme d'adresse de courriel sommaire ; voie de montée : contrôle par le relais SMTP à l'envoi
const EMAIL = /^[^\s@]+@([a-z0-9-]+\.)+[a-z]{2,}$/;
const DECIMAL = /^(\d+(\.\d+)?)$/;
const bool = (v: string) => v === 'true' || v === 'false';
const int = (v: string, min: number, max: number) => /^[1-9]\d*$/.test(v) && Number(v) >= min && Number(v) <= max;
const privateIpv4 = (v: string) => IPV4.test(v) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(v);
const domain = (d: string) => /^\.?([a-z0-9-]+\.)+[a-z]{2,}$/.test(d) && !/\.(svc|local|internal)$/.test(d);

/** Format exact de chaque clé (B.1.1) ; l'ordre est celui du fichier. */
const FORMATS: { [K in keyof CellEnv]: (v: string) => boolean } = {
  CELL_ID: (v) => /^[a-z][a-z0-9]{1,7}$/.test(v),
  CELL_HOST: (v) => DNS.test(v),
  OFFICE_HOST: (v) => DNS.test(v),
  ID_HOST: (v) => DNS.test(v),
  BACKUP_HOST: (v) => DNS.test(v),
  TIER: (v) => ['ephemeral', 'pilot', 'nominal'].includes(v),
  NODE_COUNT: (v) => int(v, 1, 99),
  NODE_ALLOCATABLE_CPU: (v) => DECIMAL.test(v) && Number(v) > 0,
  NODE_ALLOCATABLE_MEMORY_GI: (v) => DECIMAL.test(v) && Number(v) > 0,
  VIP_PUBLIC: (v) => IPV4.test(v),
  VIP_API: privateIpv4,
  TLS_MODE: (v) => ['acme', 'provided', 'selfsigned'].includes(v),
  ACME_EMAIL: (v) => v === '' || EMAIL.test(v),
  REGISTRY: (v) => /^[a-z0-9.-]+(:\d{1,5})?(\/[a-z0-9._-]+)+$/.test(v),
  OPENCLOUD_SHAPE: (v) => ['replicated', 'single-writer', 'absent'].includes(v),
  OBJECTSTORE_ENDPOINT: (v) => /^https?:\/\/[a-z0-9.-]+:\d{1,5}$/.test(v),
  BACKUP_OFFSITE_CIDR: (v) => {
    const [ip = '', prefix = '', ...rest] = v.split('/');
    return rest.length === 0 && IPV4.test(ip) && int(prefix, 29, 32);
  },
  EGRESS_ALLOWED_DOMAINS: (v) => v === '' || v.split(',').every(domain),
  EGRESS_MODEL_ADDRESS: (v) => {
    if (v === '') return true;
    const [ip = '', port = '', ...rest] = v.split(':');
    return rest.length === 0 && IPV4.test(ip) && int(port, 1, 65535);
  },
  SMTP_RELAY_HOST: (v) => DNS.test(v),
  SMTP_FROM: (v) => EMAIL.test(v),
  SMTP_DELIVER: bool,
  ALERT_EMAIL: (v) => EMAIL.test(v),
  MAX_ACCOUNTS: (v) => int(v, 1, 100000),
  IS_GLOBAL_MIGRATOR: bool,
  GLOBAL_DB_HOST: (v) => v === '' || DNS.test(v),
  GLOBAL_HOST: (v) => v === '' || DNS.test(v),
};
const KEYS = Object.keys(FORMATS) as (keyof CellEnv)[];
const isKey = (k: string): k is keyof CellEnv => Object.hasOwn(FORMATS, k);

/** Contrôles croisés de B.1.1, sur des valeurs déjà au bon format. */
function crossChecks(e: CellEnv, cellId: CellId): CellEnvIssue[] {
  const out: CellEnvIssue[] = [];
  const fail = (key: keyof CellEnv, rule: CellEnvRule, message: string) => out.push({ key, rule, message });
  if (e.CELL_ID !== cellId) fail('CELL_ID', 'folder', `CELL_ID vaut ${e.CELL_ID} mais le dossier est ${cellId}`);
  for (const [key, prefix] of [['OFFICE_HOST', 'office.'], ['ID_HOST', 'id.'], ['BACKUP_HOST', 'backup.']] as const) {
    if (e[key] !== prefix + e.CELL_HOST) fail(key, 'cross', `${key} doit valoir ${prefix}${e.CELL_HOST}`);
  }
  if (e.TIER === 'ephemeral' && !e.CELL_ID.startsWith('e')) fail('TIER', 'cross', 'TIER=ephemeral exige un CELL_ID commençant par e');
  const nodes = Number(e.NODE_COUNT);
  if (e.TIER === 'pilot' && nodes === 2) fail('NODE_COUNT', 'cross', 'palier pilot : 1 nœud (recette) ou 3 et plus');
  if (e.TIER === 'nominal' && nodes < 6) fail('NODE_COUNT', 'cross', 'palier nominal : 6 nœuds et plus');
  if (e.VIP_PUBLIC === e.VIP_API) fail('VIP_PUBLIC', 'cross', 'VIP_PUBLIC doit différer de VIP_API');
  if (e.TLS_MODE === 'selfsigned' && e.TIER !== 'ephemeral') fail('TLS_MODE', 'cross', 'TLS_MODE=selfsigned seulement si TIER=ephemeral');
  if ((e.ACME_EMAIL !== '') !== (e.TLS_MODE === 'acme')) fail('ACME_EMAIL', 'cross', 'ACME_EMAIL non vide si et seulement si TLS_MODE=acme');
  if (/^[re]/.test(e.CELL_ID) && e.SMTP_DELIVER !== 'false') fail('SMTP_DELIVER', 'cross', 'SMTP_DELIVER=false obligatoire pour une cellule de recette ou k3d');
  if ((e.GLOBAL_DB_HOST !== '') !== (e.GLOBAL_HOST !== '')) fail('GLOBAL_DB_HOST', 'cross', 'GLOBAL_DB_HOST et GLOBAL_HOST sont vides ou remplis ensemble');
  // piggy: égalité d'OPENCLOUD_SHAPE avec S1-resultat.md, unicité de CELL_HOST et de IS_GLOBAL_MIGRATOR=true
  // non contrôlées ici (portée d'un seul fichier) ; voie de montée : contrôle d'ensemble des cellules dans new-cell.ts
  return out;
}

/** Analyse le texte d'un cell.env et rend toutes les anomalies (B.1.2). */
export function checkCellEnv(text: string, cellId: CellId): { env: CellEnv } | { issues: CellEnvIssue[] } {
  const issues: CellEnvIssue[] = [];
  const values = new Map<keyof CellEnv, string>();
  text.split('\n').forEach((line, i) => {
    if (line === '' || line.startsWith('#')) return;
    const m = /^([A-Z][A-Z0-9_]*)=([^\s"'](.*[^\s"'])?)?$/.exec(line);
    if (!m) return void issues.push({ key: null, rule: 'syntax', message: `ligne ${i + 1} : attendu CLE=valeur, sans espace, guillemet ni CR` });
    const [, key = '', value = ''] = m;
    if (!isKey(key)) return void issues.push({ key: null, rule: 'unknown', message: `ligne ${i + 1} : clé inconnue ${key}` });
    if (values.has(key)) return void issues.push({ key, rule: 'duplicate', message: `ligne ${i + 1} : ${key} en double` });
    values.set(key, value);
  });
  for (const key of KEYS) {
    const value = values.get(key);
    if (value === undefined) issues.push({ key, rule: 'missing', message: `${key} absente` });
    else if (!FORMATS[key](value)) issues.push({ key, rule: 'format', message: `${key} : format invalide (${value})` });
  }
  if (issues.length) return { issues }; // les contrôles croisés supposent les 27 clés présentes et bien formées
  const env = Object.fromEntries(values) as CellEnv;
  const cross = crossChecks(env, cellId);
  return cross.length ? { issues: cross } : { env };
}

/** Lit `<cellsDir>/<cellId>/cell.env` (par défaut `infra/k8s/cells/`). */
export function readCellEnv(cellId: CellId, cellsDir = CELLS_DIR): { env: CellEnv } | { issues: CellEnvIssue[] } {
  if (!FORMATS.CELL_ID(cellId)) return { issues: [{ key: 'CELL_ID', rule: 'folder', message: `nom de cellule invalide : ${cellId}` }] };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(join(cellsDir, cellId, 'cell.env')));
  } catch (err) {
    if (err instanceof TypeError) return { issues: [{ key: null, rule: 'syntax', message: 'fichier hors UTF-8' }] };
    throw err;
  }
  return checkCellEnv(text, cellId);
}
