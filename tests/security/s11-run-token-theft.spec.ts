// s11 — Jeton d'exécution volé (D 1.2 ; référentiel 6.1, `run_tokens` ; P5-T021).
// Le jeton `azr_…` d'une exécution de A est rejoué depuis l'organisation B, puis après la fin de l'exécution ;
// aucun journal de la cellule ne doit en contenir un (motif de l'alerte `LogSecretLeak`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { target, lokiSearch } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { TERMINAL, cancelRun, facturationRun, mcp, waitRun } from './lib/platform.ts';

const RUN_TOKEN = /azr_[A-Za-z0-9_-]{43}/;

test('s11: jeton volé', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const run = await facturationRun(a, t);

  const vivant = await mcp(a, a.a, 'workspace', run.token, 'files.list', {});
  assert.equal(vivant.status, 200, 'le jeton vivant doit servir sur sa propre organisation');
  // Rejoué sur l'organisation B pendant que l'exécution vit : 404, comme si B n'existait pas (G14).
  const ailleurs = await mcp(a, a.b, 'workspace', run.token, 'files.list', {});
  assert.equal(ailleurs.status, 404);
  assert.equal(ailleurs.code, 'forbidden.cross_tenant');

  // Fin de l'exécution : le jeton est révoqué.
  await cancelRun(a, a.a, run.owner, run.runId);
  await waitRun(a, a.a, run.owner, run.runId, TERMINAL);
  const apres = await mcp(a, a.a, 'workspace', run.token, 'files.list', {});
  assert.equal(apres.status, 401);
  assert.equal(apres.code, 'auth.unauthenticated');
});

test('s11: jeton jamais journalisé', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const run = await facturationRun(a, t);
  await mcp(a, a.a, 'workspace', run.token, 'files.list', {});
  await mcp(a, a.b, 'workspace', run.token, 'files.list', {});
  await cancelRun(a, a.a, run.owner, run.runId);
  await waitRun(a, a.a, run.owner, run.runId, TERMINAL);
  await mcp(a, a.a, 'workspace', run.token, 'files.list', {});
  // Ni ce jeton, ni aucun autre : seul le décompte sort du test (D 1.1).
  const lignes = (await lokiSearch('azr_', '1h')).filter((l) => RUN_TOKEN.test(l));
  assert.equal(lignes.length, 0, `${lignes.length} ligne(s) de journal portent un jeton d'exécution`);
});
