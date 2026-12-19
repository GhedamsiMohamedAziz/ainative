import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { AzizError } from '@aziz/shared';
import { egressFetch, isPrivateAddress } from './egress.js';

// Faux proxy local : note la ligne de requête de chaque demande ; `onConnect` décide du tunnel.
async function fakeProxy(o: { onConnect?: (s: Socket) => void; onRequest?: (res: import('node:http').ServerResponse) => void } = {}) {
  const seen: string[] = [];
  const sockets = new Set<Socket>();
  const server: Server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    (o.onRequest ?? ((r) => { r.writeHead(502).end(); }))(res);
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  server.on('connect', (req, sock: Socket) => {
    seen.push(`CONNECT ${req.url}`);
    (o.onConnect ?? ((s) => { s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }))(sock);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return {
    proxyUrl: `http://127.0.0.1:${port}`,
    seen,
    close: () => new Promise<void>((r) => { for (const s of sockets) s.destroy(); server.close(() => r()); }),
  };
}

const publicLookup = async () => [{ address: '41.226.1.1', family: 4 }];

function isCode(code: string) {
  return (e: unknown) => e instanceof AzizError && e.code === code;
}

test('plages privées refusées', () => {
  for (const ip of ['10.1.2.3', '172.16.0.1', '192.168.1.1', '127.0.0.1', '169.254.169.254', '::1', 'fc00::1', '100.64.0.1']) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  assert.equal(isPrivateAddress('41.226.1.1'), false);
  assert.equal(isPrivateAddress('::ffff:10.0.0.1'), true);
});

test('nom résolu en privé', async () => {
  const proxy = await fakeProxy();
  try {
    await assert.rejects(
      egressFetch('https://interne.example/x', {}, { proxyUrl: proxy.proxyUrl, timeoutMs: 1000, lookup: async () => [{ address: '10.0.0.5', family: 4 }] }),
      isCode('forbidden.policy'),
    );
    await assert.rejects(egressFetch('http://127.0.0.1:1/x', {}, { proxyUrl: proxy.proxyUrl, timeoutMs: 1000 }), isCode('forbidden.policy'));
    assert.deepEqual(proxy.seen, []);
  } finally { await proxy.close(); }
});

test('passage par le proxy', async () => {
  const proxy = await fakeProxy();
  try {
    // Le proxy refuse le tunnel : la fonction ne tente pas de joindre la cible en direct.
    await assert.rejects(
      egressFetch('https://erp.example/api', {}, { proxyUrl: proxy.proxyUrl, timeoutMs: 1000, lookup: publicLookup }),
      isCode('upstream.unavailable'),
    );
    assert.deepEqual(proxy.seen, ['CONNECT erp.example:443']);
  } finally { await proxy.close(); }
});

test('aucune redirection suivie', async () => {
  const proxy = await fakeProxy({ onRequest: (res) => { res.writeHead(302, { location: 'http://169.254.169.254/' }).end(); } });
  try {
    const r = await egressFetch('http://erp.example/x', {}, { proxyUrl: proxy.proxyUrl, timeoutMs: 1000, lookup: publicLookup });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), 'http://169.254.169.254/');
    assert.deepEqual(proxy.seen, ['GET http://erp.example/x']);
  } finally { await proxy.close(); }
});

test('délai', async () => {
  // Tunnel accepté, cible muette.
  const proxy = await fakeProxy({ onConnect: (s) => { s.write('HTTP/1.1 200 Connection established\r\n\r\n'); } });
  try {
    const t0 = Date.now();
    await assert.rejects(
      egressFetch('https://erp.example/lent', {}, { proxyUrl: proxy.proxyUrl, timeoutMs: 200, lookup: publicLookup }),
      isCode('upstream.unavailable'),
    );
    assert.ok(Date.now() - t0 < 400, `${Date.now() - t0} ms`);
  } finally { await proxy.close(); }
});
