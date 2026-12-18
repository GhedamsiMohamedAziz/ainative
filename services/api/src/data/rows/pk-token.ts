// Jeton de clé primaire (`pkToken`) : base64url du JSON à clés triées. La correspondance avec la clé primaire de la table se vérifie à l'appel.
import { AzizError } from '@aziz/shared';

type Pk = Record<string, string | number>;

const MAX_KEYS = 4;
const MAX_VALUE_CHARS = 200;

export function encodePk(pk: Pk): string {
  const sorted = Object.fromEntries(Object.keys(pk).sort().map((k) => [k, pk[k]]));
  return Buffer.from(JSON.stringify(sorted)).toString('base64url');
}

export function decodePk(token: string): Pk {
  let pk: unknown;
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(token)) throw new Error();
    pk = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    throw new AzizError('validation.invalid');
  }
  if (typeof pk !== 'object' || pk === null || Array.isArray(pk)) throw new AzizError('validation.invalid');
  const entries = Object.entries(pk);
  const ok = entries.length >= 1 && entries.length <= MAX_KEYS && entries.every(([, v]) =>
    (typeof v === 'string' && v.length <= MAX_VALUE_CHARS) || (typeof v === 'number' && Number.isFinite(v)));
  if (!ok) throw new AzizError('validation.invalid');
  return pk as Pk;
}
