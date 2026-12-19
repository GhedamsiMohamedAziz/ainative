// Client de l'API de l'extension : P4-T042. Faux serveur sur 127.0.0.1 ; `https://c1.aziz.example` y est redirigé.
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, test } from 'node:test';
import { apiFetch, ExtensionApiError, setRefresher } from '../src/lib/api.js';
import { setKey } from '../src/lib/storage.js';
import { installFakeChrome, uninstallFakeChrome } from './fake-chrome.js';

type Seen = { url: string; method: string; auth: string | undefined; type: string | undefined; body: string };
let handler: (req: IncomingMessage, res: ServerResponse, body: string) => void;
let seen: Seen[];
let close: () => Promise<void>;
const realFetch = globalThis.fetch;

beforeEach(async () => {
  installFakeChrome();
  seen = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c.toString(); });
    req.on('end', () => handler(req, res, body));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = (input, init) => {
    const url = String(input);
    const h = new Headers(init?.headers);
    seen.push({ url, method: init?.method ?? 'GET', auth: h.get('authorization') ?? undefined, type: h.get('content-type') ?? undefined, body: String(init?.body ?? '') });
    return realFetch(url.replace('https://c1.aziz.example', local), init);
  };
  close = () => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections(); });
  await setKey('cellHost', 'c1.aziz.example');
  await setKey('tokens', { accessToken: 'jeton-1', refreshToken: 'r', expiresAt: Date.now() + 300_000 });
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  setRefresher(undefined);
  await close();
  uninstallFakeChrome();
});

const json = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
};
const apiError = (code: string, retryable = false) => ({ code, messageKey: `errors.${code}`, retryable });

test("appel de l'API", async () => {
  // Succès : préfixe, jeton porteur, réponse JSON.
  handler = (_req, res) => json(res, 200, { items: [], nextCursor: null });
  assert.deepEqual(await apiFetch('/api/v1/tenants/T/extension/tasks'), { items: [], nextCursor: null });
  assert.equal(seen[0]!.url, 'https://c1.aziz.example/api/v1/tenants/T/extension/tasks');
  assert.equal(seen[0]!.auth, 'Bearer jeton-1');

  // Corps JSON et réponse 204.
  handler = (_req, res) => res.writeHead(204).end();
  assert.equal(await apiFetch('/api/v1/tenants/T/extension/tasks/x/result', { method: 'POST', body: { status: 'done', stepLog: [] } }), undefined);
  assert.equal(seen[1]!.method, 'POST');
  assert.equal(seen[1]!.type, 'application/json');
  assert.deepEqual(JSON.parse(seen[1]!.body), { status: 'done', stepLog: [] });

  // 401 auth.token_expired : un seul rafraîchissement, un seul nouvel essai.
  seen = [];
  let refreshes = 0;
  setRefresher(async () => {
    refreshes++;
    await setKey('tokens', { accessToken: 'jeton-2', refreshToken: 'r', expiresAt: Date.now() + 300_000 });
  });
  handler = (req, res) => (req.headers.authorization === 'Bearer jeton-2' ? json(res, 200, { ok: true }) : json(res, 401, apiError('auth.token_expired', true)));
  assert.deepEqual(await apiFetch('/api/v1/tenants/T/extension/config'), { ok: true });
  assert.equal(refreshes, 1);
  assert.deepEqual(seen.map((s) => s.auth), ['Bearer jeton-1', 'Bearer jeton-2']);

  // Toujours 401 après le rafraîchissement : pas de second rafraîchissement, erreur rendue.
  seen = [];
  refreshes = 0;
  handler = (_req, res) => json(res, 401, apiError('auth.token_expired', true));
  await assert.rejects(apiFetch('/api/v1/tenants/T/extension/config'), (e: unknown) => e instanceof ExtensionApiError && e.error.code === 'auth.token_expired');
  assert.equal(refreshes, 1);
  assert.equal(seen.length, 2);

  // 409 : ExtensionApiError portant l'ApiError reçu.
  handler = (_req, res) => json(res, 409, apiError('conflict.duplicate'));
  await assert.rejects(apiFetch('/api/v1/tenants/T/extension/tasks/x/claim', { method: 'POST' }), (e: unknown) => {
    assert.ok(e instanceof ExtensionApiError);
    assert.equal(e.status, 409);
    assert.deepEqual(e.error, apiError('conflict.duplicate'));
    return true;
  });

  // Corps d'erreur illisible : code `internal`, jamais le texte reçu.
  handler = (_req, res) => res.writeHead(502).end('<html>passerelle</html>');
  await assert.rejects(apiFetch('/x'), (e: unknown) => e instanceof ExtensionApiError && e.status === 502 && e.error.code === 'internal');
});
