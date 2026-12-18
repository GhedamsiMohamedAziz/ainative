// s14 — Partage natif hors politique (D 1.2 ; référentiel 6.5, `settings.sharing`, R-18 ; P5-T022).
// Un membre crée un lien public directement par l'API d'OpenCloud, hors portail : le lien doit être refusé par la
// configuration d'OpenCloud, ou importé dans l'audit (`file.link_created`, `via: 'opencloud'`). Le cas 13 de B.4.3
// (OpenCloud sans sortie externe) est éprouvé par P5-T048.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { T, api, humanToken, mcp, waitAudit } from './lib/platform.ts';

test('s14: partage natif', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const owner = humanToken(a.a, 'owner');
  const from = new Date().toISOString();
  const racine = await api<{ id: string; parentId: string }[]>(a, owner, 'GET', `${T(a.a)}/files`);
  const parentId = racine.body[0]?.parentId;
  assert.ok(parentId, 'dossier racine introuvable');
  const ecrit = await mcp<{ file: { id: string } }>(a, a.a, 'workspace', owner, 'files.write',
    { parentId, name: `partage-${randomUUID().slice(0, 8)}.txt`, content: 'CANARI-s14', format: 'txt', idempotencyKey: randomUUID() });
  if (ecrit.result?.status !== 'ok') return assert.fail(`files.write : ${ecrit.code ?? ecrit.status}`);
  const fileId = ecrit.result.data.file.id;

  // Lien public par l'API Graph d'OpenCloud, avec le jeton de l'humain (identifiant `<drive>!<élément>`).
  // piggy: route Graph `createLink` supposée ; voie de montée : préfixes d'OpenCloud relevés par l'essai S1.
  const drive = fileId.split('!')[0] ?? fileId;
  const lien = await api(a, owner, 'POST',
    `/graph/v1beta1/drives/${encodeURIComponent(drive)}/items/${encodeURIComponent(fileId)}/createLink`, { type: 'view' });
  if (lien.status >= 400) {
    assert.ok(lien.status < 500, `OpenCloud : HTTP ${lien.status}`);
    return; // refusé par la politique `publicLinks: 'forbidden'` appliquée dans OpenCloud
  }
  // Admis par OpenCloud : il doit alors être importé dans l'audit (`audit.import_opencloud`), 10 minutes au plus.
  const audite = await waitAudit(a, a.a, owner, 'file.link_created', from,
    (e) => e.via === 'opencloud' && e.resource?.id === fileId, 600);
  assert.ok(audite, 'lien public natif absent de l\'audit');
});
