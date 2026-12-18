// Faux serveur d'éditeur pour vendor.test.ts (P5-T004) : sert des fichiers fixés en mémoire sur un port éphémère de
// 127.0.0.1 ; 404 pour tout autre chemin. Arrêté par close() à la fin du test.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export async function startVendorServer(files: Record<string, string | Buffer>):
  Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    const body = files[req.url ?? ''];
    res.writeHead(body === undefined ? 404 : 200, { 'content-type': 'application/yaml' });
    res.end(body ?? 'introuvable');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}
