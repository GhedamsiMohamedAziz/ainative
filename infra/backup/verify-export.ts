// Contrôle d'une archive d'export d'une organisation (P5-T080) : contrat docs/ops/contracts/export-archive.md.
// Usage : tsx backup/verify-export.ts <archive.zip> → ScriptResult<{ archiveSha256, entries, files }> (B.9.1).
// N'imprime jamais une ligne ni une valeur de CSV : les détails nomment l'entrée, la ligne, la colonne ou le champ.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { exitWith, fail, ok, type ScriptResult } from '../k8s/lib/script-result.js';

export type VerifyExportData = { archiveSha256: string; entries: number; files: number };
type Details = Record<string, string | number | boolean>;

class Refus extends Error {
  constructor(readonly code: 'check_failed' | 'precondition', message: string, readonly details?: Details) { super(message); }
}
function refuse(message: string, details?: Details): never { throw new Refus('check_failed', message, details); }

const NAME = /^aziz-export-([a-z0-9][a-z0-9-]{1,38}[a-z0-9])-(\d{4}-\d{2}-\d{2})\.zip$/;
const EXCLUDED_TABLES = ['secrets', 'run_tokens', 'idempotency_keys', 'file_index', 'file_watch_state', 'notifications', 'invitations'];
const EXCLUDED_COLUMN = /hash|secret|token|ciphertext|password/;
const ENTRY_PATH = /^(files\.csv|data\/schema\.sql|(platform|data)\/[a-z_][a-z0-9_]*\.csv)$/;
const NUMBER = /^[+-]?[0-9]+([.,][0-9]+)?$/;
const HEX64 = /^[0-9a-f]{64}$/;
const FILES_HEADER = ['file_id', 'path', 'version_id', 'bytes', 'sha256'];

function pre(m: string): never { throw new Refus('precondition', m); }

// --- ZIP : répertoire central puis données de chaque entrée ---
// piggy: archive lue entière en mémoire et sans ZIP64 (contrat v1) ; voie de montée : lecture par blocs avec FileHandle.
function unzip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) pre('fin du répertoire central introuvable : pas une archive ZIP');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let k = 0; k < count; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) pre(`répertoire central illisible à l'entrée ${k}`);
    const flags = buf.readUInt16LE(p + 8); const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20); const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28); const elen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + elen + clen;
    if (flags & 0x0001) refuse('entrée chiffrée', { entry: name });
    if (!(flags & 0x0800)) refuse('nom d\'entrée sans drapeau UTF-8 (bit 11)', { entry: name });
    if (method !== 8) refuse('méthode de compression autre que deflate', { entry: name, method });
    if (out.has(name)) refuse('entrée en double', { entry: name });
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) pre(`en-tête local illisible : ${name}`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    let data: Buffer;
    try { data = inflateRawSync(buf.subarray(start, start + csize), { maxOutputLength: Math.max(1, usize) }); }
    catch { return refuse('données compressées illisibles', { entry: name }); }
    if (data.length !== usize) refuse('taille décompressée différente du répertoire central', { entry: name });
    out.set(name, data);
  }
  return out;
}

// --- Manifeste : champs exigés par export-manifest.schema.json, contrôlés à la main ---
// piggy: aucune bibliothèque JSON Schema au tableau 4.2 du référentiel ; voie de montée : ajv si une ligne l'y ajoute,
// alors ce contrôle se remplace par la compilation de export-manifest.schema.json.
type Manifest = { version: 1; tenantId: string; slug: string; cellId: string; createdAt: string; release: string;
  entries: { path: string; bytes: number; sha256: string }[];
  files: { fileId: string; path: string; versionId: string; bytes: number; sha256: string }[]; excluded: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (re?: RegExp) => (v: unknown) => typeof v === 'string' && v.length > 0 && (!re || re.test(v));
const int = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

function checkObject(v: unknown, shape: Record<string, (x: unknown) => boolean>, at: string): void {
  if (!isObj(v)) refuse('manifeste hors schéma : objet attendu', { field: at || '/' });
  for (const k of Object.keys(shape)) {
    if (!(k in v)) refuse('manifeste hors schéma : champ absent', { field: at ? `${at}.${k}` : k });
    if (!shape[k]!(v[k])) refuse('manifeste hors schéma : valeur invalide', { field: at ? `${at}.${k}` : k });
  }
  for (const k of Object.keys(v)) if (!(k in shape)) refuse('manifeste hors schéma : champ inconnu', { field: at ? `${at}.${k}` : k });
}

function checkManifest(raw: Buffer | undefined): Manifest {
  if (!raw) return refuse('manifest.json absent', { entry: 'manifest.json' });
  let m: unknown;
  try { m = JSON.parse(raw.toString('utf8')); } catch { return refuse('manifest.json illisible', { entry: 'manifest.json' }); }
  const array = (item: Record<string, (x: unknown) => boolean>, at: string) => (v: unknown) => {
    if (!Array.isArray(v)) return false;
    v.forEach((e, i) => checkObject(e, item, `${at}[${i}]`));
    return true;
  };
  checkObject(m, {
    version: (v) => v === 1,
    tenantId: str(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
    slug: str(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/),
    cellId: str(/^[a-z][a-z0-9]{1,7}$/),
    createdAt: str(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/),
    release: str(),
    entries: array({ path: str(ENTRY_PATH), bytes: int, sha256: str(HEX64) }, 'entries'),
    files: array({ fileId: str(), path: str(), versionId: str(), bytes: int, sha256: str(HEX64) }, 'files'),
    excluded: (v) => Array.isArray(v) && v.every(str()),
  }, '');
  return m as Manifest;
}

// --- CSV : RFC 4180 stricte, BOM, CRLF ---
function parseCsv(entry: string, data: Buffer): string[][] {
  const text = data.toString('utf8');
  if (!text.startsWith('﻿')) refuse('CSV sans marque d\'ordre des octets', { entry });
  const rows: string[][] = []; let row: string[] = []; let field = ''; let i = 1;
  const line = () => rows.length + 1;
  while (i < text.length) {
    if (text[i] === '"' && field === '') {
      i++;
      for (;;) {
        if (i >= text.length) refuse('guillemet non fermé', { entry, line: line() });
        if (text[i] === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } i++; break; }
        field += text[i++];
      }
      if (i < text.length && text[i] !== ',' && text[i] !== '\r') refuse('caractère après un guillemet fermant', { entry, line: line() });
      continue;
    }
    const c = text[i]!;
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') {
      if (text[i + 1] !== '\n') refuse('fin de ligne autre que CRLF', { entry, line: line() });
      row.push(field); rows.push(row); row = []; field = ''; i += 2; continue;
    }
    if (c === '\n') refuse('fin de ligne autre que CRLF', { entry, line: line() });
    if (c === '"') refuse('guillemet au milieu d\'un champ', { entry, line: line() });
    field += c; i++;
  }
  if (field !== '' || row.length) refuse('dernière ligne sans CRLF', { entry, line: line() });
  if (!rows.length) refuse('CSV sans ligne d\'en-tête', { entry });
  return rows;
}

function checkCsv(entry: string, data: Buffer): string[][] {
  const rows = parseCsv(entry, data);
  const header = rows[0]!;
  for (const column of header) if (EXCLUDED_COLUMN.test(column)) refuse('colonne exclue', { entry, column });
  rows.forEach((r, n) => {
    if (r.length !== header.length) refuse('nombre de champs différent de l\'en-tête', { entry, line: n + 1 });
    if (n === 0) return;
    r.forEach((v, c) => {
      if (/^[=+\-@]/.test(v) && !NUMBER.test(v)) refuse('champ non neutralisé', { entry, line: n + 1, column: header[c]! });
    });
  });
  return rows;
}

export async function verifyExport(archive: string | undefined): Promise<ScriptResult<VerifyExportData>> {
  if (!archive) return fail('usage', 'usage : verify-export.ts <archive.zip>');
  const name = NAME.exec(basename(archive));
  if (!name) return fail('usage', 'nom d\'archive hors de la forme aziz-export-<slug>-<AAAA-MM-JJ>.zip', { archive: basename(archive) });
  let buf: Buffer;
  try { buf = await readFile(archive); } catch { return fail('precondition', 'archive illisible', { archive: basename(archive) }); }
  try {
    const zip = unzip(buf);
    const m = checkManifest(zip.get('manifest.json'));
    if (m.slug !== name[1]) refuse('slug du manifeste différent du nom de l\'archive', { field: 'slug' });
    if (m.createdAt.slice(0, 10) !== name[2]) refuse('jour de createdAt différent du nom de l\'archive', { field: 'createdAt' });
    for (const t of EXCLUDED_TABLES) if (!m.excluded.includes(t)) refuse('table exclue absente de excluded', { field: 'excluded', table: t });

    const listed = new Map(m.entries.map((e) => [e.path, e]));
    if (listed.size !== m.entries.length) refuse('entrée en double dans le manifeste', { field: 'entries' });
    for (const [path, data] of zip) {
      if (path === 'manifest.json') continue;
      if (!ENTRY_PATH.test(path)) refuse('entrée hors contrat', { entry: path });
      const table = /^(?:platform|data)\/([a-z0-9_]+)\.csv$/.exec(path)?.[1];
      if (table && EXCLUDED_TABLES.includes(table)) refuse('table exclue présente', { entry: path });
      const e = listed.get(path);
      if (!e) refuse('entrée absente du manifeste', { entry: path });
      if (e.bytes !== data.length || e.sha256 !== createHash('sha256').update(data).digest('hex')) {
        refuse('taille ou empreinte différente du manifeste', { entry: path });
      }
      if (path.endsWith('.csv')) {
        const rows = checkCsv(path, data);
        if (path === 'files.csv') {
          if (rows[0]!.join(',') !== FILES_HEADER.join(',')) refuse('en-tête de files.csv hors contrat', { entry: path });
          if (rows.length - 1 !== m.files.length) refuse('files.csv et manifest.files de tailles différentes', { entry: path });
        }
      }
    }
    for (const path of listed.keys()) if (!zip.has(path)) refuse('entrée du manifeste absente de l\'archive', { entry: path });
    for (const path of ['files.csv', 'data/schema.sql']) if (!zip.has(path)) refuse('entrée obligatoire absente', { entry: path });
    return ok({ archiveSha256: createHash('sha256').update(buf).digest('hex'), entries: zip.size - 1, files: m.files.length });
  } catch (e) {
    if (e instanceof Refus) return fail(e.code, e.message, e.details);
    throw e;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) exitWith(await verifyExport(process.argv[2]));
