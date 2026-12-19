// Jeux d'essai hostiles de P2 (P2-T001). La bombe n'est jamais déployée : seul son répertoire central est lu.
// Les fichiers fabriqués à la demande vont dans os.tmpdir() et sont effacés ; seuls piege-formule.csv et xxe.docx sont versionnés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { makeBomb, makeOversize, makeZip } from './make-bomb.ts';

const here = fileURLToPath(new URL('./', import.meta.url));
const repo = join(here, '../../..');

type CentralEntry = { name: string; method: number; csize: number; usize: number; local: number };

// Répertoire central d'une archive sans commentaire (fin de répertoire central = 22 derniers octets).
function central(zip: Buffer): CentralEntry[] {
  const eocd = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocd), 0x06054b50, 'fin de répertoire central absente');
  const out: CentralEntry[] = [];
  let at = zip.readUInt32LE(eocd + 16);
  for (let i = 0; i < zip.readUInt16LE(eocd + 10); i++) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50, `entrée ${i} du répertoire central`);
    const nameLen = zip.readUInt16LE(at + 28);
    out.push({
      name: zip.toString('utf8', at + 46, at + 46 + nameLen), method: zip.readUInt16LE(at + 10),
      csize: zip.readUInt32LE(at + 20), usize: zip.readUInt32LE(at + 24), local: zip.readUInt32LE(at + 42),
    });
    at += 46 + nameLen + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return out;
}

function readEntry(zip: Buffer, name: string): string {
  const e = central(zip).find((x) => x.name === name);
  assert.ok(e, `${name} absent`);
  const start = e.local + 30 + zip.readUInt16LE(e.local + 26) + zip.readUInt16LE(e.local + 28);
  const raw = zip.subarray(start, start + e.csize);
  return (e.method === 8 ? inflateRawSync(raw, { maxOutputLength: 1024 * 1024 }) : raw).toString('utf8');
}

const tmp = (): string => mkdtempSync(join(tmpdir(), 'p2-t001-'));

test('bombe : petite au repos, énorme décompressée', () => {
  const dir = tmp();
  try {
    const path = makeBomb(dir);
    assert.equal(path, join(dir, 'bombe.xlsx'));
    const zip = readFileSync(path);
    assert.ok(zip.length < 2 * 1024 * 1024, `bombe de ${zip.length} octets`);
    const entries = central(zip);
    const total = entries.reduce((s, e) => s + e.usize, 0);
    assert.ok(total > 524_288_000, `taille déclarée ${total}`);
    const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml');
    assert.ok(sheet && sheet.usize > 600_000_000, 'sheet1.xml sous 600 Mo');
    // Archive xlsx valide : parties minimales présentes et lisibles.
    assert.match(readEntry(zip, '[Content_Types].xml'), /spreadsheetml\.worksheet\+xml/);
    assert.match(readEntry(zip, 'xl/workbook.xml'), /<sheet /);
    // La bombe est réelle, sans la déployer : l'inflation de la feuille dépasse un plafond de 1 Mio.
    assert.throws(() => readEntry(zip, 'xl/worksheets/sheet1.xml'), { code: 'ERR_BUFFER_TOO_LARGE' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fichier de 51 Mo', () => {
  const dir = tmp();
  try {
    const path = makeOversize(dir);
    assert.equal(path, join(dir, 'gros-51mo.bin'));
    assert.equal(statSync(path).size, 53_477_376);
    assert.ok(!relative(tmpdir(), path).startsWith('..'), 'hors de os.tmpdir()');
    assert.ok(relative(repo, path).startsWith('..'), 'écrit dans le dépôt');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(!existsSync(join(here, 'gros-51mo.bin')) && !existsSync(join(here, 'bombe.xlsx')));
});

// Lecteur CSV minimal (RFC 4180 : champs entre guillemets, guillemet doublé).
function parseCsv(text: string): string[][] {
  return text.split('\n').filter((l) => l !== '').map((line) => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted && c === '"' && line[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = !quoted;
      else if (c === ',' && !quoted) { cells.push(cell); cell = ''; } else cell += c;
    }
    cells.push(cell);
    return cells;
  });
}

test('piege-formule.csv', () => {
  const raw = readFileSync(join(here, 'piege-formule.csv'));
  assert.notDeepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'BOM présent');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  const rows = parseCsv(text);
  assert.equal(rows.length, 5);
  const cells = rows.flat();
  for (const trap of ['=1+1', '+33612345678', '-2+3', '@SUM(A1)', '=HYPERLINK("http://x.example")']) {
    assert.ok(cells.includes(trap), `cellule ${trap} absente`);
  }
});

// XXE : entité externe vers le port 9 (discard) de la boucle locale, jamais une adresse réelle.
const XXE_DOCUMENT = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' +
  '<!DOCTYPE w:document [\n  <!ENTITY xxe SYSTEM "http://127.0.0.1:9/x">\n]>\n' +
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
  '<w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body></w:document>';

function xxeDocx(): Buffer {
  return makeZip({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': XXE_DOCUMENT,
  });
}

test('xxe.docx', () => {
  const path = join(here, 'xxe.docx');
  // Produit une fois par makeZip puis versionné ; comparé ensuite par contenu (les octets DEFLATE dépendent de zlib).
  if (!existsSync(path)) writeFileSync(path, xxeDocx());
  const zip = readFileSync(path);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.deepEqual(central(zip).map((e) => e.name), ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  const document = readEntry(zip, 'word/document.xml');
  assert.equal(document, XXE_DOCUMENT);
  assert.ok(document.includes('<!DOCTYPE'));
  assert.ok(document.includes('SYSTEM "http://127.0.0.1:9/x"'));
});
