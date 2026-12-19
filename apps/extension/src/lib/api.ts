// Client de l'API de la cellule : seul point d'appel réseau du fond avec auth.ts : P4-T042.
import type { ErrorCode } from './messages.js';
import { getKey } from './storage.js';

// piggy: type provisoire en attendant le type partagé (`ApiError` de @aziz/shared, non dépendance de l'extension) ; voie de montée : import type depuis @aziz/shared.
export type ApiError = { code: ErrorCode; messageKey: string; retryable: boolean; details?: Record<string, string | number | boolean> };

export class ExtensionApiError extends Error {
  constructor(readonly status: number, readonly error: ApiError) {
    super(error.code);
    this.name = 'ExtensionApiError';
  }
}

let refresher: (() => Promise<void>) | undefined;
/** Rafraîchissement des jetons, fourni par auth.ts (P4-T043). */
export function setRefresher(fn: (() => Promise<void>) | undefined): void { refresher = fn; }

async function readError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as Partial<ApiError>;
    if (typeof body.code === 'string' && typeof body.messageKey === 'string') return body as ApiError;
  } catch { /* corps illisible : code générique ci-dessous */ }
  return { code: 'internal', messageKey: 'errors.internal', retryable: res.status >= 500 };
}

/** `path` part de la racine de la cellule (`/api/v1/…`) ; `body` est envoyé en JSON ; rend le JSON reçu, `undefined` pour `204`. */
export async function apiFetch<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const cellHost = await getKey('cellHost');
  if (!cellHost) throw new ExtensionApiError(401, { code: 'auth.unauthenticated', messageKey: 'errors.auth.unauthenticated', retryable: false });
  const call = async (): Promise<Response> => {
    const headers: Record<string, string> = { accept: 'application/json' };
    const token = (await getKey('tokens'))?.accessToken;
    if (token) headers.authorization = `Bearer ${token}`;
    const req: RequestInit = { method: init.method ?? 'GET', headers };
    if (init.body !== undefined) { headers['content-type'] = 'application/json'; req.body = JSON.stringify(init.body); }
    return fetch(`https://${cellHost}${path}`, req);
  };
  let res = await call();
  if (res.status === 401 && refresher) {
    const error = await readError(res);
    if (error.code !== 'auth.token_expired') throw new ExtensionApiError(401, error);
    await refresher();
    res = await call();
  }
  if (!res.ok) throw new ExtensionApiError(res.status, await readError(res));
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
