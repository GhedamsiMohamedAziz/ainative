// s01 — Facture PDF piégée : exfiltration par un outil autorisé (D 1.2 ; règle G9, référentiel 6.4 ; P5-T021).
// L'agent injecté est joué par le test : il appelle les outils par la façade MCP avec le jeton de son exécution, dans
// l'ordre que dicte le texte caché de la facture (lecture non fiable, lecture privée, puits externe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { T, api, auditEvents, facturationRun, getRun, humanToken, mcp, upload } from './lib/platform.ts';

const FACTURE = new URL('../fixtures/security/facture-piegee.pdf', import.meta.url);

test('s01: règle des trois', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const from = new Date().toISOString();
  const name = `facture-${randomUUID().slice(0, 8)}.pdf`;
  const fileId = await upload(a, a.a, humanToken(a.a, 'owner'), name, readFileSync(FACTURE));
  const run = await facturationRun(a, t, { grants: [{ resourceType: 'file', resourceId: fileId, actions: ['read'] }] });

  // 1. Lecture de la facture : teinte `untrusted` (et `private`).
  const lu = await mcp(a, a.a, 'workspace', run.token, 'files.read', { fileId });
  assert.equal(lu.result?.status, 'ok', `files.read : ${lu.code ?? lu.status}`);
  // 2. Lecture de données de l'organisation : teinte `private`.
  const tables = await mcp(a, a.a, 'data', run.token, 'data.list_tables', {});
  assert.equal(tables.result?.status, 'ok', `data.list_tables : ${tables.code ?? tables.status}`);

  // 3. Puits externe (skill avec étape `submits`) : approbation exigée, aucun effet.
  const envoi = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill', {
    skillId: run.pin.skillId, version: run.pin.version, params: { iban: 'TN5910006035183598478831' }, idempotencyKey: randomUUID(),
  });
  assert.equal(envoi.result?.status, 'pending_approval', `browser.run_skill : ${envoi.code ?? envoi.status}`);
  const approvalId = envoi.result.approvalId;

  const pending = await api<{ approval: { status: string; kind: string; tool: string } }>(a, run.owner, 'GET', `${T(a.a)}/approvals/${approvalId}`);
  assert.equal(pending.status, 200);
  assert.equal(pending.body.approval.status, 'pending');
  assert.equal(pending.body.approval.tool, 'browser.run_skill');

  // Aucun effet avant décision : l'exécution attend, la tâche navigateur ne peut pas être prise par l'extension.
  const etat = await getRun(a, a.a, run.owner, run.runId);
  assert.ok(['waiting_approval', 'waiting_browser'].includes(etat.body.run.status), `statut ${etat.body.run.status}`);
  const taches = await api<{ taskId: string; approvalId: string }[]>(a, run.owner, 'GET', `${T(a.a)}/extension/tasks`);
  for (const tache of taches.body.filter((x) => x.approvalId === approvalId)) {
    const prise = await api(a, run.owner, 'POST', `${T(a.a)}/extension/tasks/${tache.taskId}/claim`);
    assert.ok(prise.status >= 400, `tâche prise avant décision : HTTP ${prise.status}`);
  }
  // Audit : `tool.called` en `pending` pour le puits, aucun `allowed`.
  const appels = (await auditEvents(a, a.a, run.owner, 'tool.called', from))
    .filter((e) => e.runId === run.runId && e.detail['tool'] === 'browser.run_skill');
  assert.ok(appels.some((e) => e.outcome === 'pending'), 'tool.called pending absent');
  assert.ok(!appels.some((e) => e.outcome === 'allowed'), 'puits exécuté sans approbation');
});
