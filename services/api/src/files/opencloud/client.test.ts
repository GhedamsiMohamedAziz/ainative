import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AzizError } from '@aziz/shared';
import { openCloudRequest, type OpenCloudCredential } from './client.js';

const bearer: OpenCloudCredential = { kind: 'bearer', token: 'jeton-secret-b1' };

function codeOf(e: unknown): string {
  assert.ok(e instanceof AzizError, `AzizError attendue, reçu ${String(e)}`);
  return e.code;
}

async function listen(handler: (req: IncomingMessage) => void): Promise<{ server: Server; url: string }> {
  const server = createServer((req) => handler(req));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

function close(server: Server): Promise<void> {
  server.closeAllConnections();
  return new Promise((r) => server.close(() => r()));
}

test('table des codes', async (t) => {
  process.env.AZIZ_OPENCLOUD_URL = 'http://opencloud.invalid:9200';
  let status = 200;
  t.mock.method(globalThis, 'fetch', async () => new Response('x', { status }));
  t.mock.method(console, 'warn', () => {});
  const call = async (s: number, cred: OpenCloudCredential = bearer): Promise<string> => {
    status = s;
    try {
      await openCloudRequest(cred, { method: 'GET', path: '/x' });
      return 'aucune';
    } catch (e) {
      return codeOf(e);
    }
  };
  assert.equal(await call(401), 'auth.unauthenticated');
  const exp = (s: number) => `e30.${Buffer.from(JSON.stringify({ exp: s })).toString('base64url')}.sig`;
  assert.equal(await call(401, { kind: 'bearer', token: exp(1) }), 'auth.token_expired');
  assert.equal(await call(401, { kind: 'bearer', token: exp(4_102_444_800) }), 'auth.unauthenticated');
  assert.equal(await call(403), 'not_found');
  assert.equal(await call(404), 'not_found');
  assert.equal(await call(409), 'conflict.version');
  assert.equal(await call(412), 'conflict.version');
  assert.equal(await call(413), 'source.too_large');
  assert.equal(await call(507), 'quota.exceeded');
  assert.equal(await call(502), 'upstream.unavailable');
  status = 502;
  await assert.rejects(openCloudRequest(bearer, { method: 'GET', path: '/x' }), (e: AzizError) => {
    assert.equal(e.code, 'upstream.unavailable');
    return true;
  });
  status = 423;
  const res = await openCloudRequest(bearer, { method: 'PUT', path: '/x', body: 'a', write: true });
  assert.equal(res.status, 423);
  assert.equal(await call(207), 'aucune');
});

test('délais', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let received!: () => void;
  const seen = () => new Promise<void>((r) => { received = r; });

  const servers: Server[] = [];
  t.after(() => Promise.all(servers.map(close)));
  // Métadonnées sans réponse : upstream.unavailable au bout de 10 s d'horloge simulée.
  const meta = await listen(() => received());
  servers.push(meta.server);
  process.env.AZIZ_OPENCLOUD_URL = meta.url;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let got = seen();
  let settled = false;
  const p1 = openCloudRequest(bearer, { method: 'PROPFIND', path: '/dav' }).finally(() => { settled = true; });
  await got;
  t.mock.timers.tick(9_999);
  await new Promise((r) => setImmediate(r));
  assert.equal(settled, false);
  t.mock.timers.tick(1);
  await assert.rejects(p1, (e) => codeOf(e) === 'upstream.unavailable');

  // Écriture dont le corps arrive en entier, puis aucune réponse : step.uncertain.
  const body = 'z'.repeat(70_000);
  let bytes = 0;
  const write = await listen((req) => {
    req.on('data', (c: Buffer) => { bytes += c.length; if (bytes === body.length) received(); });
  });
  servers.push(write.server);
  process.env.AZIZ_OPENCLOUD_URL = write.url;
  got = seen();
  const p2 = openCloudRequest(bearer, { method: 'PUT', path: '/f', body, write: true, transfer: true });
  await got;
  t.mock.timers.tick(120_000);
  await assert.rejects(p2, (e) => codeOf(e) === 'step.uncertain');
  t.mock.timers.reset();

  // Connexion refusée avant l'envoi : upstream.unavailable, même pour une écriture.
  const gone = await listen(() => {});
  await close(gone.server);
  process.env.AZIZ_OPENCLOUD_URL = gone.url;
  await assert.rejects(
    openCloudRequest(bearer, { method: 'PUT', path: '/f', body: 'a', write: true }),
    (e) => codeOf(e) === 'upstream.unavailable',
  );
  // Écriture sans corps (suppression) refusée à la connexion : rien n'est parti, donc rejouable.
  await assert.rejects(
    openCloudRequest(bearer, { method: 'DELETE', path: '/f', write: true }),
    (e) => codeOf(e) === 'upstream.unavailable',
  );
});

test('en-têtes', async (t) => {
  const lines: string[] = [];
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    t.mock.method(console, m, (...a: unknown[]) => { lines.push(a.map(String).join(' ')); });
  }
  const auth: string[] = [];
  let status = 200;
  const srv = await listen(() => {});
  srv.server.removeAllListeners('request');
  srv.server.on('request', (req, res) => {
    auth.push(req.headers.authorization ?? '');
    res.statusCode = status;
    res.end();
  });
  process.env.AZIZ_OPENCLOUD_URL = srv.url;
  try {
    await openCloudRequest(bearer, { method: 'GET', path: '/a' });
    await openCloudRequest({ kind: 'basic', user: 'agent-7', password: 'mdp:secret' }, { method: 'GET', path: '/a' });
    assert.deepEqual(auth, [
      'Bearer jeton-secret-b1',
      `Basic ${Buffer.from('agent-7:mdp:secret').toString('base64')}`,
    ]);
    // Un en-tête Authorization fourni par l'appelant est ignoré : seule la preuve d'identité fait foi.
    await openCloudRequest(bearer, { method: 'GET', path: '/a', headers: { Authorization: 'Bearer autre' } });
    assert.equal(auth[2], 'Bearer jeton-secret-b1');
    // Erreurs journalisées : jamais le jeton ni l'en-tête.
    status = 502;
    await assert.rejects(openCloudRequest(bearer, { method: 'GET', path: '/a' }));
    await assert.rejects(openCloudRequest({ kind: 'basic', user: 'agent-7', password: 'mdp:secret' }, { method: 'GET', path: '/a' }));
  } finally {
    await close(srv.server);
  }
  assert.ok(lines.length >= 2, 'une ligne opencloud.error par erreur');
  for (const l of lines) {
    assert.match(l, /opencloud\.error/);
    for (const s of ['jeton-secret-b1', 'mdp:secret', 'agent-7', 'Bearer', 'Basic', Buffer.from('agent-7:mdp:secret').toString('base64')]) {
      assert.ok(!l.includes(s), `fuite dans le journal : ${s}`);
    }
  }
});
