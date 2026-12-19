// Tests de P5-T016 : cible de la campagne et lecture de Loki (contre la doublure fakes/loki.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kube, kubeOk, lokiSearch, probePod, target } from './cluster.ts';
import { startFakeLoki } from './fakes/loki.ts';

test('cible absente', async () => {
  assert.equal(target({}), null);
  await assert.rejects(probePod('aziz-e1-office', 'aziz-collabora', {}), /cible absente/);
});

test('loki: recherche', async (t) => {
  const loki = await startFakeLoki([
    { ns: 'aziz-e1', line: 'CANARY-facture-piegee.pdf refusé' },
    { ns: 'aziz-e1', line: 'requête ordinaire' },
    { ns: 'aziz-e1-office', line: 'CANARY-xxe.docx refusé' },
  ]);
  t.after(() => loki.close());
  const lignes = await lokiSearch('CANARY', '1h', { url: loki.url });
  assert.deepEqual(lignes, ['CANARY-facture-piegee.pdf refusé', 'CANARY-xxe.docx refusé']);
  assert.equal(loki.requests[0]?.get('since'), '1h');
});

test('kube: code et sorties de kubectl, kubeOk lève sur un échec', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kube-'));
  // Faux kubectl : écho des arguments et de l'entrée ; `echec` sort avec 3 et une erreur sur deux lignes.
  writeFileSync(join(dir, 'kubectl'), '#!/bin/sh\nif [ "$1" = echec ]; then echo "refusé: Forbidden" >&2; echo suite >&2; exit 3; fi\necho "$*"; cat\n');
  chmodSync(join(dir, 'kubectl'), 0o755);
  const path = process.env['PATH'];
  process.env['PATH'] = `${dir}:${path ?? ''}`;
  t.after(() => { process.env['PATH'] = path; });
  assert.deepEqual(await kube(['get', 'pods'], 'entrée'), { code: 0, stdout: 'get pods\nentrée', stderr: '' });
  assert.deepEqual(await kube(['echec']), { code: 3, stdout: '', stderr: 'refusé: Forbidden\nsuite\n' });
  assert.equal(await kubeOk(['version']), 'version\n');
  await assert.rejects(kubeOk(['echec']), /^Error: kubectl echec a échoué : refusé: Forbidden$/);
  process.env['PATH'] = dir.replace(/kube-.*/, 'absent');
  await assert.rejects(kube(['version']), /kubectl introuvable dans le PATH/);
});
