// Types de fichiers gérés (A-5.5). Tout autre type rend source.unsupported.
export type FileKind = {
  ext: string;
  /** Extraction du texte : Tika, ou lecture UTF-8 directe. */
  text: 'tika' | 'utf8';
  /** Forme de doc.outline ; null = source.unsupported. */
  outline: 'text' | 'sheet' | 'slides' | null;
  /** Outils sheet.* permis. */
  sheet: boolean;
};

const kind = (ext: string, text: FileKind['text'], outline: FileKind['outline'], sheet = false): FileKind => ({
  ext, text, outline, sheet,
});

export const FILE_KINDS: Readonly<Record<string, FileKind>> = Object.freeze({
  pdf: kind('pdf', 'tika', 'text'),
  docx: kind('docx', 'tika', 'text'),
  odt: kind('odt', 'tika', 'text'),
  doc: kind('doc', 'tika', 'text'),
  rtf: kind('rtf', 'tika', 'text'),
  xlsx: kind('xlsx', 'tika', 'sheet', true),
  ods: kind('ods', 'tika', null),
  xls: kind('xls', 'tika', null),
  pptx: kind('pptx', 'tika', 'slides'),
  odp: kind('odp', 'tika', 'slides'),
  ppt: kind('ppt', 'tika', 'slides'),
  txt: kind('txt', 'utf8', 'text'),
  md: kind('md', 'utf8', 'text'),
  csv: kind('csv', 'utf8', 'text'),
  html: kind('html', 'tika', 'text'),
});

/** Type géré d'un nom de fichier, d'après sa dernière extension (casse ignorée) ; null sinon. */
export function kindOfName(name: string): FileKind | null {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = name.slice(dot + 1).toLowerCase();
  return Object.hasOwn(FILE_KINDS, ext) ? FILE_KINDS[ext]! : null;
}
