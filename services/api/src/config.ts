// Configuration de `api` (A.7.1) : lue une fois, validée ; un défaut arrête le processus avec la liste des noms fautifs, jamais des valeurs.
// Chaque partie ajoute ses variables `AZIZ_<MODULE>_<NOM>` ici (une entrée de VARS, un champ de Config).
import { readFileSync } from 'node:fs';
import type { CellId } from '@aziz/shared';

export const COMMANDS = ['web', 'worker', 'parser', 'migrate'] as const;
export type Command = (typeof COMMANDS)[number];
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type Config = {
  command: Command;
  cellId: CellId;
  cellHost: string;
  httpPort: number;
  logLevel: LogLevel;
  shutdownGraceSeconds: number;
  dbPoolMax: number;
  db: {
    cellUrl: string | undefined; globalUrl: string | undefined; directHost: string | undefined;
    ownerCellUrl: string | undefined; ownerGlobalUrl: string | undefined;
  };
  keycloak: { internalUrl: string | undefined; clientSecret: string | undefined };
  bootstrapOperator: string | undefined;
  secrets: { keyDir: string | undefined; activeKeyId: string | undefined };
  queueWorkerTakesParser: boolean;
  smtp: { url: string | undefined; password: string | undefined; from: string | undefined };
  aiEndpointsFile: string | undefined;
  settingsDefaultsFile: string | undefined;
  egressProxyUrl: string | undefined;
};

const ALL = COMMANDS;
const INT = /^\d{1,9}$/;
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const URL_HTTP = /^https?:\/\/\S+$/;
const PG_URL = /^postgres(ql)?:\/\/\S+$/;
const PATH = /^\S+$/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

// file : la valeur est le chemin d'un fichier de secret ; la forme s'applique à son contenu.
type Var = { shape: RegExp; def?: string; requiredBy?: readonly Command[]; file?: true };
const VARS = {
  AZIZ_CELL_ID: { shape: /^[a-z][a-z0-9]{0,15}$/, requiredBy: ALL },
  AZIZ_CELL_HOST: { shape: HOST, requiredBy: ALL },
  AZIZ_HTTP_PORT: { shape: /^\d{1,5}$/, def: '8080' },
  AZIZ_LOG_LEVEL: { shape: /^(debug|info|warn|error)$/, def: 'info' },
  AZIZ_API_SHUTDOWN_GRACE_SECONDS: { shape: INT, def: '25' },
  AZIZ_DB_CELL_URL_FILE: { shape: PG_URL, file: true, requiredBy: ['web', 'worker', 'parser'] },
  AZIZ_DB_GLOBAL_URL_FILE: { shape: PG_URL, file: true, requiredBy: ['web', 'worker'] },
  AZIZ_DB_POOL_MAX: { shape: INT, def: '10' },
  AZIZ_DB_DIRECT_HOST: { shape: /^[^\s:]+:\d{1,5}$/, requiredBy: ['web', 'worker'] },
  AZIZ_DB_OWNER_CELL_URL_FILE: { shape: PG_URL, file: true, requiredBy: ['migrate'] },
  AZIZ_DB_OWNER_GLOBAL_URL_FILE: { shape: PG_URL, file: true, requiredBy: ['migrate'] },
  AZIZ_KEYCLOAK_INTERNAL_URL: { shape: URL_HTTP, requiredBy: ['web', 'worker'] },
  AZIZ_KEYCLOAK_CLIENT_SECRET_FILE: { shape: /\S/, file: true, requiredBy: ['worker'] },
  AZIZ_AUTH_BOOTSTRAP_OPERATOR: { shape: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[^\s@]+@[^\s@]+$/ },
  AZIZ_SECRETS_KEY_DIR: { shape: PATH, requiredBy: ['web', 'worker'] },
  AZIZ_SECRETS_ACTIVE_KEY_ID: { shape: /^[a-z0-9-]{1,32}$/, requiredBy: ['web', 'worker'] },
  AZIZ_QUEUE_WORKER_TAKES_PARSER: { shape: /^(true|false)$/, def: 'false' },
  // piggy: SMTP facultatif jusqu'à P1-T061 ; requiredBy: ['worker'] à M4
  AZIZ_SMTP_URL: { shape: /^smtps?:\/\/\S+$/ },
  AZIZ_SMTP_PASSWORD_FILE: { shape: /\S/, file: true },
  AZIZ_SMTP_FROM: { shape: EMAIL },
  AZIZ_AI_ENDPOINTS_FILE: { shape: PATH, requiredBy: ['web', 'worker'] },
  AZIZ_SETTINGS_DEFAULTS_FILE: { shape: PATH },
  AZIZ_EGRESS_PROXY_URL: { shape: URL_HTTP },
} satisfies Record<string, Var>;
type Name = keyof typeof VARS;

export function loadConfig(env: Record<string, string | undefined>, command: Command): Config {
  const bad: string[] = [];
  const val = {} as Record<Name, string | undefined>;
  for (const name of Object.keys(env)) if (name.startsWith('AZIZ_') && !Object.hasOwn(VARS, name)) bad.push(name);
  for (const [name, v] of Object.entries(VARS) as [Name, Var][]) {
    let raw = env[name] ?? v.def;
    if (name === 'AZIZ_SECRETS_KEY_DIR' && command === 'parser' && raw !== undefined) { bad.push(name); continue; }
    if (raw === undefined) { if (v.requiredBy?.includes(command)) bad.push(name); continue; }
    if (v.file) {
      try { raw = readFileSync(raw, 'utf8').replace(/\r?\n$/, ''); } catch { bad.push(name); continue; }
    }
    if (!v.shape.test(raw)) { bad.push(name); continue; }
    val[name] = raw;
  }
  if (bad.length) throw new Error(`configuration invalide, variables fautives : ${bad.join(', ')}`);
  return {
    command,
    cellId: val.AZIZ_CELL_ID as CellId,
    cellHost: val.AZIZ_CELL_HOST!,
    httpPort: Number(val.AZIZ_HTTP_PORT),
    logLevel: val.AZIZ_LOG_LEVEL as LogLevel,
    shutdownGraceSeconds: Number(val.AZIZ_API_SHUTDOWN_GRACE_SECONDS),
    dbPoolMax: Number(val.AZIZ_DB_POOL_MAX),
    db: {
      cellUrl: val.AZIZ_DB_CELL_URL_FILE, globalUrl: val.AZIZ_DB_GLOBAL_URL_FILE, directHost: val.AZIZ_DB_DIRECT_HOST,
      ownerCellUrl: val.AZIZ_DB_OWNER_CELL_URL_FILE, ownerGlobalUrl: val.AZIZ_DB_OWNER_GLOBAL_URL_FILE,
    },
    keycloak: { internalUrl: val.AZIZ_KEYCLOAK_INTERNAL_URL, clientSecret: val.AZIZ_KEYCLOAK_CLIENT_SECRET_FILE },
    bootstrapOperator: val.AZIZ_AUTH_BOOTSTRAP_OPERATOR,
    secrets: { keyDir: val.AZIZ_SECRETS_KEY_DIR, activeKeyId: val.AZIZ_SECRETS_ACTIVE_KEY_ID },
    queueWorkerTakesParser: val.AZIZ_QUEUE_WORKER_TAKES_PARSER === 'true',
    smtp: { url: val.AZIZ_SMTP_URL, password: val.AZIZ_SMTP_PASSWORD_FILE, from: val.AZIZ_SMTP_FROM },
    aiEndpointsFile: val.AZIZ_AI_ENDPOINTS_FILE,
    settingsDefaultsFile: val.AZIZ_SETTINGS_DEFAULTS_FILE,
    egressProxyUrl: val.AZIZ_EGRESS_PROXY_URL,
  };
}
