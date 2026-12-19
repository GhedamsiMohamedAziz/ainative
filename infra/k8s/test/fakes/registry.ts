// Faux registre d'images pour deploy.test.ts (P5-T047) : API de distribution réduite à
// `HEAD|GET /v2/<dépôt>/manifests/<étiquette>`, sur un port éphémère de 127.0.0.1 ; rend l'empreinte dans
// `Docker-Content-Digest`, 404 pour toute étiquette inconnue. Les requêtes reçues sont relevées dans `requests`.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** `tags` : « <dépôt>:<étiquette> » → empreinte, par exemple `aziz/api:<gitSha>` → `sha256:…`. */
export async function startRegistry(tags: Record<string, string>):
  Promise<{ host: string; requests: string[]; close: () => Promise<void> }> {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    const m = /^\/v2\/(.+)\/manifests\/([^/]+)$/.exec(req.url ?? '');
    const digest = m ? tags[`${m[1]}:${m[2]}`] : undefined;
    if (!digest || (req.method !== 'HEAD' && req.method !== 'GET')) {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end('{"errors":[{"code":"MANIFEST_UNKNOWN"}]}');
    }
    res.writeHead(200, { 'docker-content-digest': digest, 'content-type': 'application/vnd.oci.image.index.v1+json' });
    res.end(req.method === 'GET' ? '{}' : undefined);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    host: `127.0.0.1:${port}`, requests,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}
