// Tests de P5-T016 : cible de la campagne et lecture de Loki (contre la doublure fakes/loki.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lokiSearch, probePod, target } from './cluster.ts';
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
