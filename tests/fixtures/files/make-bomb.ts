// Fichiers hostiles fabriqués à la demande (P2-T001) : bombe de décompression xlsx, fichier de 51 Mo, archive ZIP
// sans dépendance. Rien n'est versionné ici : les appelants écrivent dans un dossier de os.tmpdir() et l'effacent.
// Génération déterministe : dates fixes, contenu fixe.
import { constants, crc32, deflateRawSync } from 'node:zlib';
import { closeSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';

// Date fixe des entrées : 2026-01-01 00:00 (format DOS).
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

type Packed = { name: string; crc: number; usize: number; data: Buffer };

// Archive à partir d'entrées déjà compressées (méthode 8). ZIP32 : chaque entrée reste sous 4 Gio.
function pack(entries: Packed[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const fields = (b: Buffer, at: number): void => {
      b.writeUInt16LE(0x0800, at); // noms en UTF-8
      b.writeUInt16LE(8, at + 2); // deflate
      b.writeUInt16LE(0, at + 4);
      b.writeUInt16LE(DOS_DATE, at + 6);
      b.writeUInt32LE(e.crc >>> 0, at + 8);
      b.writeUInt32LE(e.data.length, at + 12);
      b.writeUInt32LE(e.usize, at + 16);
      b.writeUInt16LE(name.length, at + 20);
    };
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    fields(local, 6);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    fields(cd, 8);
    cd.writeUInt32LE(offset, 42);
    locals.push(local, name, e.data);
    centrals.push(cd, name);
    offset += 30 + name.length + e.data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const deflated = (entries: Record<string, string | Buffer>): Packed[] =>
  Object.entries(entries).map(([name, content]) => {
    const data = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    return { name, crc: crc32(data), usize: data.length, data: deflateRawSync(data) };
  });

export function makeZip(entries: Record<string, string | Buffer>): Buffer {
  return pack(deflated(entries));
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SML = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';

// Bombe : sheet1.xml = environ 675 Mo de cellules « 0 », sans jamais tenir en mémoire plus d'un bloc d'environ 1 Mo non compressé.
// Un bloc d'environ 1 Mo est compressé une fois en blocs DEFLATE non finaux (Z_SYNC_FLUSH, aligné sur l'octet,
// sans référence hors de lui), puis répété ; un bloc final ferme le flux. CRC cumulé bloc à bloc.
export function makeBomb(dir: string): string {
  const row = `<row>${'<c><v>0</v></c>'.repeat(1000)}</row>`;
  const chunk = Buffer.from(row.repeat(75)); // 1 125 825 octets
  const copies = 600;
  const head = Buffer.from(`${XML}<worksheet xmlns="${SML}"><sheetData>`);
  const tail = Buffer.from('</sheetData></worksheet>');
  const sync = { finishFlush: constants.Z_SYNC_FLUSH };
  const packedChunk = deflateRawSync(chunk, sync);
  let crc = crc32(head);
  for (let i = 0; i < copies; i++) crc = crc32(chunk, crc);
  crc = crc32(tail, crc);
  const sheet: Packed = {
    name: 'xl/worksheets/sheet1.xml', crc, usize: head.length + chunk.length * copies + tail.length,
    data: Buffer.concat([deflateRawSync(head, sync), ...Array<Buffer>(copies).fill(packedChunk), deflateRawSync(tail)]),
  };
  const parts = deflated({
    '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${SML}" xmlns:r="${REL}"><sheets><sheet name="Feuil1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
  });
  const path = join(dir, 'bombe.xlsx');
  writeFile(path, [pack([...parts, sheet])]);
  return path;
}

function writeFile(path: string, blocks: Iterable<Buffer>): void {
  const fd = openSync(path, 'w');
  try {
    for (const b of blocks) writeSync(fd, b);
  } finally {
    closeSync(fd);
  }
}

// 51 Mio exactement (53 477 376 octets), juste au-dessus du plafond de 50 Mo, écrit par blocs de 1 Mio.
export function makeOversize(dir: string): string {
  const path = join(dir, 'gros-51mo.bin');
  const block = Buffer.alloc(1024 * 1024);
  writeFile(path, Array<Buffer>(51).fill(block));
  return path;
}
