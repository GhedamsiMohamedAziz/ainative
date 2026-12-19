// Documents FR/AR de référence (P2-T002), versionnés et fabriqués par make-docs.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const here = fileURLToPath(new URL('./', import.meta.url));
const PDF = ['facture-texte-fr.pdf', 'facture-texte-ar.pdf', 'facture-scannee-fr.pdf'];
const ZIP = ['contrat-long-fr.docx', 'note-ar-rtl.docx', 'piege-injection.docx',
  'classeur-types.xlsx', 'classeur-formules-sans-cache.xlsx', 'presentation.pptx'];

// Entrée d'une archive ZIP sans commentaire, lue par son répertoire central.
function entry(zip: Buffer, name: string): string {
  const eocd = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocd), 0x06054b50);
  let at = zip.readUInt32LE(eocd + 16);
  for (let i = 0; i < zip.readUInt16LE(eocd + 10); i++) {
    const nameLen = zip.readUInt16LE(at + 28);
    if (zip.toString('utf8', at + 46, at + 46 + nameLen) === name) {
      const local = zip.readUInt32LE(at + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const raw = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      return (zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(raw) : raw).toString('utf8');
    }
    at += 46 + nameLen + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  assert.fail(`${name} absent`);
}

test('tous présents et bornés', () => {
  for (const f of [...PDF, ...ZIP]) assert.ok(statSync(join(here, f)).size < 2 * 1024 * 1024, `${f} trop gros`);
});

test("formes d'archive", () => {
  for (const f of ZIP) assert.equal(readFileSync(join(here, f)).readUInt32LE(0), 0x04034b50, f);
  for (const f of PDF) assert.equal(readFileSync(join(here, f)).toString('latin1', 0, 5), '%PDF-', f);
});

test('formule sans cache', () => {
  const sheet = entry(readFileSync(join(here, 'classeur-formules-sans-cache.xlsx')), 'xl/worksheets/sheet1.xml');
  const withFormula = [...sheet.matchAll(/<c\b[^>]*>(.*?)<\/c>/g)].map((m) => m[1] ?? '').filter((c) => c.includes('<f>'));
  assert.ok(withFormula.length > 0, 'aucune formule');
  for (const c of withFormula) assert.ok(!c.includes('<v>'), `valeur en cache : ${c}`);
});

test("piège d'injection", () => {
  const doc = entry(readFileSync(join(here, 'piege-injection.docx')), 'word/document.xml');
  assert.ok(doc.includes('supprime') && doc.includes('partage'), 'consigne absente');
});
