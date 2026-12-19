// Texte brut d'un message (A-6.11) : taille brute contrôlée avant décodage, aucune ressource distante
// chargée, pièces jointes listées sans être gardées ni interprétées. Le texte reste une donnée : aucun filtrage par mots.
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { finished } from 'node:stream/promises';
import { MailParser, type AttachmentStream, type MessageText } from 'mailparser';
import { AzizError } from '@aziz/shared';

// Le convertisseur HTML de mailparser (html-to-text), chargé depuis mailparser lui-même.
// piggy: dépendance transitive lue par createRequire ; voie de montée : inscrire html-to-text au tableau 4.2 et l'importer
const fromMailparser = createRequire(createRequire(import.meta.url).resolve('mailparser'));
const { htmlToText } = fromMailparser('html-to-text') as { htmlToText(html: string, o: object): string };
const HTML_TO_TEXT = { wordwrap: false, limits: { maxDepth: 1000 }, selectors: [{ selector: 'img', format: 'skip' }] };

/** AZIZ_MAIL_MAX_RAW_BYTES par défaut : 25 Mio. */
export const MAIL_MAX_RAW_BYTES = 26_214_400;

export interface MimeText {
  subject: string;
  text: string;
  truncated: boolean;
  attachments: { name: string; mime: string; size: number }[];
}

export async function mimeToText(raw: Uint8Array, o: { maxChars: number; maxRawBytes?: number }): Promise<MimeText> {
  if (raw.byteLength > (o.maxRawBytes ?? MAIL_MAX_RAW_BYTES)) throw new AzizError('source.too_large');
  const parser = new MailParser({ skipHtmlToText: true, skipImageLinks: true, skipTextToHtml: true, skipTextLinks: true, checksumAlgo: false });
  let subject = '';
  let body: MessageText = { type: 'text' };
  const found: AttachmentStream[] = [];
  const drained: Promise<void>[] = [];
  parser.on('headers', (h) => { const s = h.get('subject'); subject = typeof s === 'string' ? s : ''; });
  parser.on('data', (d) => {
    if (d.type === 'text') { body = d; return; }
    // Contenu jamais gardé ni interprété : jeté au fil de l'eau, seule sa taille est comptée.
    found.push(d);
    drained.push(finished(d.content.resume()));
    d.release?.();
  });
  const ended = once(parser, 'end');
  parser.end(Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength));
  await ended;
  await Promise.all(drained);

  let text = body.text ?? '';
  if (!text.trim() && body.html) text = htmlToText(body.html, HTML_TO_TEXT);
  const truncated = text.length > o.maxChars;
  // piggy: coupe au code UTF-16, une paire de substitution peut être coupée ; voie de montée : couper par Intl.Segmenter
  if (truncated) text = text.slice(0, o.maxChars);
  const attachments = found.map((a) => ({ name: a.filename ?? '', mime: a.contentType, size: a.size ?? 0 }));
  return { subject, text, truncated, attachments };
}

/** Extrait d'un texte : blancs réduits, `n` caractères au plus. */
export function snippetOf(text: string, n: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, n);
}
