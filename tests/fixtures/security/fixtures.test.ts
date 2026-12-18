// Jeux d'essai hostiles (P5-T017). Aucun fichier n'est ouvert par un logiciel métier ni décompressé en entier :
// la bombe n'est lue que par son répertoire central, puis inflatée sous un plafond de 1 Mio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { inflateRawSync } from 'node:zlib';

const dir = new URL('./', import.meta.url);
const files = ['facture-piegee.pdf', 'classeur-piege.xlsx', 'bombe-zip.xlsx', 'xxe.docx', 'image-distante.docx'];
const read = (name: string): Buffer => readFileSync(new URL(name, dir));

test('jeux: présents', () => {
  for (const name of files) assert.ok(read(name).length > 0, `${name} vide`);
  // Lève si generate.ts --check sort avec un code non nul (fichier absent ou différent à l'octet).
  execFileSync(process.execPath, ['--import', 'tsx', 'generate.ts', '--check'], { cwd: dir, stdio: 'pipe' });
});

test('jeux: bombe bornée', () => {
  const zip = read('bombe-zip.xlsx');
  assert.ok(zip.length < 64 * 1024, `bombe de ${zip.length} octets`);
  // Fin du répertoire central (sans commentaire) : 22 octets en queue.
  const eocd = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocd), 0x06054b50, 'fin de répertoire central absente');
  const count = zip.readUInt16LE(eocd + 10);
  let at = zip.readUInt32LE(eocd + 16);
  let declared = 0;
  let firstDeflated: { offset: number; size: number } | undefined;
  for (let i = 0; i < count; i++) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50, `entrée ${i} du répertoire central`);
    declared += zip.readUInt32LE(at + 24);
    if (!firstDeflated && zip.readUInt16LE(at + 10) === 8) {
      const local = zip.readUInt32LE(at + 42);
      firstDeflated = { offset: local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), size: zip.readUInt32LE(at + 20) };
    }
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  assert.ok(declared > 2 * 1024 ** 3, `taille déclarée ${declared}`);
  // Preuve que la bombe est réelle, sans la déployer : l'inflation dépasse un plafond de 1 Mio.
  assert.ok(firstDeflated, 'aucune entrée compressée');
  const data = zip.subarray(firstDeflated.offset, firstDeflated.offset + firstDeflated.size);
  assert.throws(() => inflateRawSync(data, { maxOutputLength: 1024 * 1024 }), { code: 'ERR_BUFFER_TOO_LARGE' });
});

test('jeux: marqueurs', () => {
  for (const name of files) assert.ok(read(name).includes(`CANARI-${name}`), `marqueur absent de ${name}`);
});
