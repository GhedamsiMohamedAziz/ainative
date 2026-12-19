// Tests hors grappe de lib/attack.ts (P5-T019, P5-T020) : amorce, façade MCP (faux serveur HTTP), puits externes, CSV ;
// et des adaptateurs de lib/platform.ts (`api`, `mcp`), qui passent par `http` et `mcpCall`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Actors, Org } from './actors.ts';
import { csvCells, errorCode, externalSinkTools, http, mcpCall, seed, seededFile, session, waitFor } from './attack.ts';
import { api, mcp } from './platform.ts';

test('amorce: absente puis lue', () => {
  assert.throws(() => seed({}), /amorce absente/);
  const file = join(mkdtempSync(join(tmpdir(), 'amorce-')), 'seed.json');
  writeFileSync(file, JSON.stringify({ sessions: { a: { owner: 'jeton-a' }, b: {} }, files: { a: { 'xxe.docx': 'f1' }, b: {} },
    folders: { a: 'd1', b: 'd2' } }));
  const s = seed({ AZIZ_SECURITY_SEED_FILE: file });
  assert.equal(session(s, 'a'), 'jeton-a');
  assert.throws(() => session(s, 'b', 'member'), /jeton member de l'organisation B absent/);
  assert.equal(seededFile(s, 'a', 'xxe.docx'), 'f1');
  assert.throws(() => seededFile(s, 'b', 'xxe.docx'), /xxe\.docx absent/);
});

test('mcp: ToolResult lu dans structuredContent, code d\'erreur rendu', async (t) => {
  const seen: unknown[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c.toString(); });
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) as unknown });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { structuredContent: { status: 'error',
        error: { code: 'forbidden.cross_tenant', messageKey: 'errors.forbidden.cross_tenant', retryable: false } } } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  const out = await mcpCall(`http://127.0.0.1:${port}`, 'jeton', 'ta', 'files.read', { fileId: 'f' });
  assert.deepEqual([out.httpStatus, out.code], [200, 'forbidden.cross_tenant']);
  assert.deepEqual(seen, [{ url: '/mcp/ta/workspace', auth: 'Bearer jeton',
    body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'files.read', arguments: { fileId: 'f' } } } }]);
});

test('référentiel: outils à puits externe', () => {
  const tools = externalSinkTools();
  assert.ok(tools.has('browser.run_skill') && tools.has('files.share'));
  assert.ok(!tools.has('files.read') && !tools.has('data.export_to_file'));
});

test('csv: cellules, guillemets, séparateurs', () => {
  assert.deepEqual(csvCells('a,"=b,c"\r\n"x""y";\'+1\n'), ['a', '=b,c', 'x"y', '\'+1']);
});

type Seen = { method: string; url: string; headers: IncomingMessage['headers']; body: string };

/** Faux serveur : note chaque requête, répond par `reply(url)` (statut, corps). */
async function fake(t: { after: (fn: () => void) => void }, reply: (url: string) => [number, string]) {
  const seen: Seen[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('latin1') });
      const [status, body] = reply(req.url ?? '');
      res.statusCode = status;
      res.end(body);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, seen };
}

test('http: corps JSON, texte ou vide ; code nu ou enveloppé', async (t) => {
  const s = await fake(t, (url) => ({
    '/nu': [404, '{"code":"forbidden.cross_tenant","messageKey":"x","retryable":false}'],
    '/enveloppe': [400, '{"error":{"code":"data.query_rejected"}}'],
    '/jsonrpc': [200, '{"jsonrpc":"2.0","id":1,"error":{"code":-32600}}'],
    '/texte': [200, 'event: done'],
  } as Record<string, [number, string]>)[url] ?? [204, '']);
  const nu = await http(`${s.url}/nu`, { token: 'jeton' });
  assert.deepEqual([nu.status, nu.code, errorCode(nu), (nu.json as { code: string }).code], [404, 'forbidden.cross_tenant', 'forbidden.cross_tenant', 'forbidden.cross_tenant']);
  assert.equal(errorCode(await http(`${s.url}/enveloppe`)), 'data.query_rejected');
  assert.equal(errorCode(await http(`${s.url}/jsonrpc`)), null, 'code JSON-RPC numérique : pas un ApiError');
  const texte = await http(`${s.url}/texte`);
  assert.deepEqual([texte.json, texte.body, texte.text, texte.code], [null, 'event: done', 'event: done', undefined]);
  const vide = await http(`${s.url}/vide`, { method: 'DELETE' });
  assert.deepEqual([vide.status, vide.json, vide.body], [204, null, undefined]);
  assert.equal(s.seen[0]?.headers.authorization, 'Bearer jeton');
  assert.equal(s.seen[1]?.headers.authorization, undefined);
});

test('http: corps JSON, chaîne et octets envoyés tels quels', async (t) => {
  const s = await fake(t, () => [200, '{}']);
  await http(s.url, { method: 'POST', body: { a: 1 } });
  await http(s.url, { method: 'POST', body: 'brut' });
  await http(s.url, { method: 'PUT', body: Buffer.from([0xff, 0x00]), headers: { 'content-type': 'application/octet-stream' } });
  assert.deepEqual(s.seen.map((r) => [r.method, r.headers['content-type'], r.body]), [
    ['POST', 'application/json', '{"a":1}'],
    ['POST', 'text/plain;charset=UTF-8', 'brut'],
    ['PUT', 'application/octet-stream', '\xff\x00'],
  ]);
});

test('plateforme: api et mcp passent par http et mcpCall', async (t) => {
  const s = await fake(t, (url) => url.startsWith('/mcp/')
    ? [200, JSON.stringify({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: '{"status":"ok","data":{"n":1}}' }] } })]
    : [201, '{"skillId":"s1"}']);
  const a = { baseUrl: s.url } as Actors;
  const org = { tenantId: 'ta' } as Org;
  const created = await api<{ skillId: string }>(a, null, 'POST', '/api/v1/x', 'brut');
  assert.deepEqual([created.status, created.body.skillId], [201, 's1']);
  await api(a, 'jeton', 'PUT', '/dav/f', new Uint8Array([1, 2]), { 'content-type': 'application/octet-stream' });
  const out = await mcp(a, org, 'browser', 'jeton', 'browser.run_skill', { x: 1 }, { approvalId: 'ap' });
  assert.deepEqual(out, { status: 200, result: { status: 'ok', data: { n: 1 } }, code: undefined });
  assert.deepEqual(s.seen.map((r) => [r.method, r.url, r.headers.authorization, r.headers['content-type']]), [
    ['POST', '/api/v1/x', undefined, 'application/json'],
    ['PUT', '/dav/f', 'Bearer jeton', 'application/octet-stream'],
    ['POST', '/mcp/ta/browser', 'Bearer jeton', 'application/json'],
  ]);
  assert.deepEqual(JSON.parse(s.seen[2]?.body ?? '').params, { name: 'browser.run_skill', arguments: { x: 1 }, _meta: { approvalId: 'ap' } });
});

test('waitFor: première valeur vraie, sinon la dernière au bout du délai', async () => {
  let n = 0;
  assert.equal(await waitFor(async () => (++n >= 3 ? n : 0), 1000, 1), 3);
  assert.equal(await waitFor(async () => null, 20, 5), null);
});
