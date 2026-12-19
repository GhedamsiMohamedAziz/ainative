export type ReadCursor = { etag: string; offset: number };

/** Curseur opaque de files.read : JSON en base64url. */
export function encodeCursor(c: ReadCursor): string {
  return Buffer.from(JSON.stringify({ etag: c.etag, offset: c.offset }), 'utf8').toString('base64url');
}

/** Curseur reçu de l'appelant (frontière de confiance) : toute forme inattendue rend null. */
export function decodeCursor(s: string): ReadCursor | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  let v: unknown;
  try {
    v = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const { etag, offset, ...rest } = v as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (typeof etag !== 'string' || etag.length === 0 || etag.length > 255) return null;
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0) return null;
  return { etag, offset };
}
