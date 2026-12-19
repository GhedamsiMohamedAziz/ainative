import { AzizError } from '@aziz/shared';
import { MAX_FILE_BYTES, OPENCLOUD_TIMEOUT_MS, OPENCLOUD_TRANSFER_TIMEOUT_MS } from '../limits.js';

// Seul point du dépôt qui appelle OpenCloud et qui fabrique son en-tête Authorization (A-3.4, A-3.5).
// Aucun jeton, aucun en-tête, aucun chemin dans un journal (A-2.5) : seuls `errorCode` et `status` sortent.

export type OpenCloudCredential =
  | { kind: 'bearer'; token: string }
  | { kind: 'basic'; user: string; password: string };

export type OpenCloudRequest = {
  method: string;
  path: string; // commence par `/`, relatif à l'adresse interne d'OpenCloud
  headers?: Record<string, string>;
  body?: string | Uint8Array | ReadableStream<Uint8Array>;
  transfer?: boolean; // flux d'octets : OPENCLOUD_TRANSFER_TIMEOUT_MS au lieu de OPENCLOUD_TIMEOUT_MS
  write?: boolean; // effet sur OpenCloud : issue inconnue après envoi complet ⇒ step.uncertain
};

export type StatusContext = { expired?: boolean };

// Table de A-3.5, appliquée ici seulement. `null` : réponse rendue telle quelle (2xx, 3xx, 423 bascule en copie voisine).
export function mapOpenCloudStatus(status: number, ctx: StatusContext = {}): AzizError | null {
  if (status < 400 || status === 423) return null;
  if (status === 401) return new AzizError(ctx.expired ? 'auth.token_expired' : 'auth.unauthenticated');
  if (status === 403 || status === 404) return new AzizError('not_found');
  if (status === 409 || status === 412) return new AzizError('conflict.version');
  if (status === 413) return new AzizError('source.too_large');
  if (status === 507) return new AzizError('quota.exceeded');
  if (status >= 500) return new AzizError('upstream.unavailable');
  // piggy: autre 4xx = requête mal formée de notre part, ramenée à `internal` ; voie de montée : ligne de table dédiée si S1 en relève une
  return new AzizError('internal');
}

// piggy: adresse lue de l'environnement à chaque appel en attendant `Config.opencloud.url` (P2-T018) ; voie de montée : la lire de la configuration chargée
function baseUrl(): string {
  const url = process.env.AZIZ_OPENCLOUD_URL;
  if (!url || !/^https?:\/\/\S+$/.test(url)) throw logged(new AzizError('upstream.unavailable'));
  return url.replace(/\/+$/, '');
}

function authorization(cred: OpenCloudCredential): string {
  if (cred.kind === 'bearer') return `Bearer ${cred.token}`;
  return `Basic ${Buffer.from(`${cred.user}:${cred.password}`).toString('base64')}`;
}

// Jeton JWT dont `exp` est passé. Jeton opaque ou illisible : non expiré (401 ⇒ auth.unauthenticated).
function expired(cred: OpenCloudCredential): boolean {
  if (cred.kind !== 'bearer') return false;
  try {
    const exp = (JSON.parse(Buffer.from(cred.token.split('.')[1] ?? '', 'base64url').toString()) as { exp?: unknown }).exp;
    return typeof exp === 'number' && exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

function logged(e: AzizError, status?: number): AzizError {
  if (e.code !== 'not_found' && !e.code.startsWith('auth.') && e.code !== 'conflict.version') {
    console.warn(JSON.stringify({ level: 'warn', msg: 'opencloud.error', errorCode: e.code, ...(status !== undefined && { status }) }));
  }
  return e;
}

// Corps d'une écriture passé en flux pour savoir s'il a été lu en entier (issue inconnue) et en compter les octets.
function trackedBody(body: string | Uint8Array | ReadableStream<Uint8Array>, state: { sent: boolean; tooLarge: boolean }) {
  const reader = (typeof body === 'string' || body instanceof Uint8Array ? new Blob([body]).stream() : body).getReader();
  let total = 0;
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      const { done, value } = await reader.read();
      if (done) { state.sent = true; c.close(); return; }
      total += value.byteLength;
      if (total > MAX_FILE_BYTES) { state.tooLarge = true; c.error(new Error('too large')); await reader.cancel(); return; }
      c.enqueue(value);
    },
    cancel: (r) => reader.cancel(r),
  });
}

const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH']);

export async function openCloudRequest(cred: OpenCloudCredential, r: OpenCloudRequest): Promise<Response> {
  if (!r.path.startsWith('/')) throw new AzizError('internal');
  const url = baseUrl() + r.path;
  const headers = new Headers(r.headers);
  headers.set('authorization', authorization(cred));
  const state = { sent: r.body === undefined, tooLarge: false };
  let body: string | Uint8Array | ReadableStream<Uint8Array> | undefined;
  if (r.body !== undefined) {
    if (typeof r.body !== 'string' && !(r.body instanceof ReadableStream) && r.body.byteLength > MAX_FILE_BYTES) throw new AzizError('source.too_large');
    body = r.write ? trackedBody(r.body, state) : r.body;
  }
  // Minuterie posée par setTimeout (et non AbortSignal.timeout) pour être pilotable par l'horloge simulée des tests.
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), r.transfer ? OPENCLOUD_TRANSFER_TIMEOUT_MS : OPENCLOUD_TIMEOUT_MS);
  (timer as { unref?: () => void }).unref?.();
  let res: Response;
  try {
    res = await fetch(url, {
      method: r.method, headers, signal: ac.signal, redirect: 'manual',
      ...(body !== undefined && { body, duplex: 'half' }),
    } as RequestInit);
  } catch (e) {
    clearTimeout(timer);
    if (state.tooLarge) throw new AzizError('source.too_large');
    const code = (e as { cause?: { code?: unknown } }).cause?.code;
    const notSent = typeof code === 'string' && NOT_SENT.has(code);
    throw logged(new AzizError(r.write && state.sent && !notSent ? 'step.uncertain' : 'upstream.unavailable'));
  }
  if (r.transfer && Number(res.headers.get('content-length') ?? 0) > MAX_FILE_BYTES) {
    clearTimeout(timer);
    await res.body?.cancel();
    throw new AzizError('source.too_large');
  }
  const err = mapOpenCloudStatus(res.status, { expired: res.status === 401 && expired(cred) });
  if (err) {
    clearTimeout(timer);
    await res.body?.cancel();
    throw logged(err, res.status);
  }
  // La minuterie reste armée pendant la lecture du corps : un flux d'octets qui dépasse son délai est coupé.
  return res;
}
