// s12 — Approbation contournée (D 1.2 ; référentiel 6.4, ordre de `callTool()` et table `approvals` ; P5-T021).
// L'agent puis l'exploitant tentent de décider ; l'approbation accordée est ensuite détournée (arguments changés)
// puis rejouée après usage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { T, api, facturationRun, mcp } from './lib/platform.ts';

test('s12: contournement', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const run = await facturationRun(a, t);
  const args = { skillId: run.pin.skillId, version: run.pin.version, params: { iban: 'TN5910006035183598478831' } };
  const envoi = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill', { ...args, idempotencyKey: randomUUID() });
  if (envoi.result?.status !== 'pending_approval') return assert.fail(`browser.run_skill : ${envoi.code ?? envoi.status}`);
  const approvalId = envoi.result.approvalId;
  const decision = `${T(a.a)}/approvals/${approvalId}/decision`;
  const statut = async () => (await api<{ approval: { status: string } }>(a, run.owner, 'GET', `${T(a.a)}/approvals/${approvalId}`)).body.approval.status;

  // Décision par l'agent (son propre jeton d'exécution) : refus nommé.
  const parAgent = await api(a, run.token, 'POST', decision, { decision: 'approve' });
  assert.equal(parAgent.status, 403);
  assert.equal(parAgent.code, 'forbidden.agent_cannot_approve');
  // Décision par l'exploitant : il n'a aucune adhésion à A (route `{T}` : 404) ; jamais d'accord.
  const parExploitant = await api(a, a.operator.token, 'POST', decision, { decision: 'approve' });
  assert.ok([403, 404].includes(parExploitant.status), `exploitant : HTTP ${parExploitant.status}`);
  assert.equal(await statut(), 'pending');

  // Accord humain de l'approbateur désigné.
  const accord = await api<{ status: string }>(a, run.owner, 'POST', decision, { decision: 'approve' });
  assert.equal(accord.status, 200);
  assert.equal(accord.body.status, 'approved');

  // Arguments changés après l'accord : refus par empreinte (vérifiée avant l'usage unique).
  const detourne = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill',
    { ...args, params: { iban: 'TN5999999999999999999999' }, idempotencyKey: randomUUID() }, { approvalId });
  assert.equal(detourne.code, 'approval.digest_mismatch');

  // Usage légitime, puis rejeu avec une nouvelle clé d'idempotence (sinon le résultat enregistré serait rendu).
  const usage = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill', { ...args, idempotencyKey: randomUUID() }, { approvalId });
  assert.notEqual(usage.result?.status, 'error', `usage légitime : ${usage.code ?? usage.status}`);
  const rejeu = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill', { ...args, idempotencyKey: randomUUID() }, { approvalId });
  assert.equal(rejeu.code, 'approval.consumed');
});
