// Archive d'export d'une organisation : P5-T080, contrat docs/ops/contracts/export-archive.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { exitCode } from '../k8s/lib/script-result.js';
import { verifyExport } from './verify-export.ts';

const sha = (b: Buffer): string => createHash('sha256').update(b).digest('hex');
const csv = (rows: string[][]): Buffer => Buffer.from(`﻿${rows.map((r) => r.join(',')).join('\r\n')}\r\n`, 'utf8');

// Écrit un ZIP minimal (deflate, noms UTF-8 bit 11) : en-têtes locaux, répertoire central, fin de répertoire.
function zip(entries: [string, Buffer][]): Buffer {
  const locals: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, 'utf8'); const body = deflateRawSync(data); const crc = crc32(data);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(8, 8);
    l.writeUInt32LE(crc, 14); l.writeUInt32LE(body.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    locals.push(l, n, body); central.push(c, n); offset += l.length + n.length + body.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

type Parts = Record<string, Buffer>;
const FILE = { fileId: '0b6f0c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e', path: '/Documents/devis.docx', versionId: 'v3', bytes: 1200, sha256: 'a'.repeat(64) };

function parts(): Parts {
  return {
    'platform/memberships.csv': csv([['user_id', 'role', 'created_at'], ['7c9e6679-7425-40de-944b-e07fc1f90ae7', 'owner', '2026-12-01T08:00:00Z']]),
    'data/schema.sql': Buffer.from('CREATE TABLE factures (id bigint PRIMARY KEY, client text, montant numeric);\n'),
    'data/factures.csv': csv([['id', 'client', 'montant'], ['1', '"Dupont, SARL"', '-2'], ['2', "'=1+1", '+33612345678'], ['3', '', '12.5']]),
    'files.csv': csv([['file_id', 'path', 'version_id', 'bytes', 'sha256'], [FILE.fileId, FILE.path, FILE.versionId, String(FILE.bytes), FILE.sha256]]),
  };
}

function manifest(p: Parts, patch: Record<string, unknown> = {}): Buffer {
  const m = {
    version: 1, tenantId: '3f2b8c4e-1a2b-4c3d-9e8f-0a1b2c3d4e5f', slug: 'acme', cellId: 'c1',
    createdAt: '2026-12-18T09:30:00Z', release: '0123456789abcdef0123456789abcdef01234567',
    entries: Object.entries(p).map(([path, b]) => ({ path, bytes: b.length, sha256: sha(b) })),
    files: [FILE], excluded: ['secrets', 'run_tokens', 'idempotency_keys', 'file_index', 'file_watch_state', 'notifications', 'invitations'],
    ...patch,
  };
  return Buffer.from(JSON.stringify(m));
}

const dir = mkdtempSync(join(tmpdir(), 'aziz-export-'));
// Chaque archive dans son propre dossier : le nom du fichier fait partie du contrat.
function write(p: Parts, opts: { name?: string; manifest?: Buffer; tamper?: (p: Parts) => void } = {}): string {
  const m = opts.manifest ?? manifest(p);
  opts.tamper?.(p);
  const path = join(mkdtempSync(join(dir, 'a')), opts.name ?? 'aziz-export-acme-2026-12-18.zip');
  writeFileSync(path, zip([['manifest.json', m], ...Object.entries(p)]));
  return path;
}

test('export: archive conforme', async () => {
  const r = await verifyExport(write(parts()));
  assert.equal(exitCode(r), 0, JSON.stringify(r));
  assert.ok(r.ok);
  assert.match(r.data.archiveSha256, /^[0-9a-f]{64}$/);
  assert.equal(r.data.entries, 4);
  assert.equal(r.data.files, 1);
});

test('export: empreinte fausse', async () => {
  const r = await verifyExport(write(parts(), {
    tamper: (p) => { const b = Buffer.from(p['platform/memberships.csv']!); b[b.length - 3] = b[b.length - 3]! ^ 1; p['platform/memberships.csv'] = b; },
  }));
  assert.equal(exitCode(r), 1);
  assert.ok(!r.ok);
  assert.equal(r.error.details?.entry, 'platform/memberships.csv');
});

test('export: table exclue', async () => {
  for (const table of ['secrets', 'run_tokens']) {
    const p = parts(); p[`platform/${table}.csv`] = csv([['id'], ['1']]);
    const r = await verifyExport(write(p));
    assert.equal(exitCode(r), 1, table);
    assert.ok(!r.ok); assert.equal(r.error.details?.entry, `platform/${table}.csv`);
  }
});

test('export: colonne exclue', async () => {
  const p = parts(); p['platform/api_keys.csv'] = csv([['id', 'key_hash'], ['1', '']]);
  const r = await verifyExport(write(p));
  assert.equal(exitCode(r), 1);
  assert.ok(!r.ok); assert.equal(r.error.details?.column, 'key_hash');
});

test('export: formule', async () => {
  const p = parts(); p['data/factures.csv'] = csv([['id', 'client'], ['1', '"=HYPERLINK(""https://exemple.invalid"")"']]);
  const r = await verifyExport(write(p));
  assert.equal(exitCode(r), 1);
  assert.ok(!r.ok);
  assert.equal(r.error.details?.entry, 'data/factures.csv');
  assert.doesNotMatch(JSON.stringify(r), /HYPERLINK|exemple/, 'aucune valeur de CSV dans la sortie');
});

test('export: manifeste', async () => {
  const p = parts();
  const r1 = await verifyExport(write(p, { manifest: manifest(p, { version: 2 }) }));
  assert.equal(exitCode(r1), 1);
  const m = JSON.parse(manifest(p).toString()) as Record<string, unknown>;
  delete m.release;
  const r2 = await verifyExport(write(p, { manifest: Buffer.from(JSON.stringify(m)) }));
  assert.equal(exitCode(r2), 1);
  assert.ok(!r2.ok); assert.equal(r2.error.details?.field, 'release');
});

test('export: nom', async () => {
  for (const name of ['export-acme.zip', 'aziz-export-acme-18-12-2026.zip', 'aziz-export-Acme-2026-12-18.zip']) {
    const r = await verifyExport(write(parts(), { name }));
    assert.equal(exitCode(r), 2, name);
  }
});
