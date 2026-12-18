// Doublure de Loki (P5-T016) : sert `GET /loki/api/v1/query_range` sur des lignes enregistrées, filtre `|= "…"`.
// Doublure de test seulement (C 0.2), jamais employée par un livrable.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FakeLine = { ns: string; line: string };

export async function startFakeLoki(lines: FakeLine[]) {
  const requests: URLSearchParams[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://loki');
    if (url.pathname !== '/loki/api/v1/query_range') return void res.writeHead(404).end();
    requests.push(url.searchParams);
    const query = url.searchParams.get('query') ?? '';
    const needle = /\|= "((?:[^"\\]|\\.)*)"/.exec(query)?.[1]?.replace(/\\(.)/g, '$1') ?? '';
    const ns = new RegExp(`^(?:${/namespace=~"([^"]*)"/.exec(query)?.[1] ?? '.*'})$`);
    const result = lines.filter((l) => ns.test(l.ns) && l.line.includes(needle))
      .map((l, i) => ({ stream: { namespace: l.ns }, values: [[String(1_766_000_000_000_000_000 + i), l.line]] }));
    res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ status: 'success', data: { resultType: 'streams', result } }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
