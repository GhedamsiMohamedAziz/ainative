// Tests hors grappe de lib/attack.ts (P5-T019, P5-T020) : amorce, façade MCP (faux serveur HTTP), puits externes, CSV.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { csvCells, externalSinkTools, mcpCall, seed, seededFile, session } from './attack.ts';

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
