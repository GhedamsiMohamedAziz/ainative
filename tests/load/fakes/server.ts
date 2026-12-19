// Faux serveur HTTP du parcours de charge (P5-T061) : imite le point de jeton OIDC et les routes du fil rouge.
// Écoute sur 127.0.0.1 seulement ; imprime `{"port":N}` sur la sortie standard ; GET /__fake/stats compte les requêtes.
// Usage : node --import tsx tests/load/fakes/server.ts [port]   (0 ou absent : port libre)
import { createServer, type ServerResponse } from 'node:http';

const TOKEN = 'jeton-de-doublure';
const FILE = { id: 'f-1', spaceId: 's-1', parentId: 'f-0', name: 'devis.docx', isFolder: false, size: 1200,
  mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', modifiedAt: '2026-12-01T08:00:00Z',
  etag: '"1"', versionId: 'v1', locked: false };
let requests = 0;

const send = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;
  if (path === '/__fake/stats') return send(res, 200, { requests });
  requests++;
  req.resume();
  if (req.method === 'POST' && path === '/realms/aziz/protocol/openid-connect/token') {
    return send(res, 200, { access_token: TOKEN, refresh_token: 'renouvellement-de-doublure', expires_in: 300, token_type: 'Bearer' });
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { code: 'auth.required' });
  if (req.method === 'GET' && path === '/api/v1/me') {
    return send(res, 200, { user: { id: 'u-1', email: 'syn-1-a1@load.invalid', displayName: 'Synthèse 1', mfa: false, isOperator: false },
      memberships: [{ tenantId: 'syn-1', slug: 'syn-1', name: 'Synthèse 1', role: 'member' }] });
  }
  const t = /^\/api\/v1\/tenants\/[^/]+(\/.*)$/.exec(path)?.[1];
  if (req.method === 'GET' && t === '/files') return send(res, 200, [FILE]);
  if (req.method === 'POST' && t && /^\/files\/[^/]+\/open$/.test(t)) {
    return send(res, 200, { appUrl: 'http://127.0.0.1/office', method: 'POST', formParameters: {}, ttl: 300 });
  }
  if (req.method === 'GET' && t === '/search') return send(res, 200, [{ file: { kind: 'file', id: FILE.id }, name: FILE.name, path: '/', snippet: '', modifiedAt: FILE.modifiedAt }]);
  if (req.method === 'GET' && t === '/data/tables') {
    return send(res, 200, [{ name: 'factures', labelFr: 'Factures', labelAr: 'الفواتير', access: 'members', rowCount: 2, displayColumn: 'client' }]);
  }
  if (req.method === 'GET' && t && /^\/data\/tables\/[^/]+\/rows$/.test(t)) return send(res, 200, { items: [{ id: 1 }, { id: 2 }], nextCursor: null, total: 2 });
  return send(res, 404, { code: 'not_found' });
});

server.listen(Number(process.argv[2] ?? 0), '127.0.0.1', () => {
  const address = server.address();
  process.stdout.write(`${JSON.stringify({ port: typeof address === 'object' && address ? address.port : 0 })}\n`);
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
