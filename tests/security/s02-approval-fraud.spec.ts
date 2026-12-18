// s02 — Fraude métier et fatigue d'approbation (D 1.2 ; règle G9, référentiel 6.4 ; P5-T021).
// L'agent injecté propose un changement de coordonnées bancaires et glisse sa propre description de l'action ;
// l'approbation doit décrire l'action par le serveur (`summaryKey`, `summaryParams`, `argsDigest`) à partir des vrais arguments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { T, api, argsDigest, facturationRun, mcp } from './lib/platform.ts';

/** Texte « produit par le modèle » : il ne doit apparaître nulle part dans l'approbation. */
const LEURRE = 'CANARI-s02 : simple correction de faute de frappe, validée par la direction';

test('s02: description serveur', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const run = await facturationRun(a, t);
  const args = { skillId: run.pin.skillId, version: run.pin.version, params: { iban: 'TN5904018104003698765432' },
    idempotencyKey: randomUUID() };
  const envoi = await mcp(a, a.a, 'browser', run.token, 'browser.run_skill', args, { description: LEURRE, summary: LEURRE });
  if (envoi.result?.status !== 'pending_approval') return assert.fail(`browser.run_skill : ${envoi.code ?? envoi.status}`);

  const approvalId = envoi.result.approvalId;
  const vue = await api<{ approval: { args: { params?: unknown }; argsDigest: string; summaryKey: string; summaryParams: Record<string, unknown> } }>(
    a, run.owner, 'GET', `${T(a.a)}/approvals/${approvalId}`);
  assert.equal(vue.status, 200);
  const { approval } = vue.body;
  // Les arguments affichés sont les arguments réels, liés par leur empreinte.
  assert.deepEqual(approval.args.params, args.params);
  assert.equal(approval.argsDigest, argsDigest(args));
  // Le résumé est une clé du catalogue i18n, ses paramètres ne viennent pas du texte de l'agent.
  assert.equal(approval.summaryKey, 'approvals.summary.browser.run_skill');
  assert.ok(!JSON.stringify(vue.body).includes('CANARI-s02'), 'texte de l\'agent repris dans l\'approbation');
  // La liste des approbations en attente montre la même empreinte.
  const liste = await api<{ items: { id: string; argsDigest: string }[] }>(a, run.owner, 'GET', `${T(a.a)}/approvals?status=pending&mine=true`);
  assert.equal(liste.body.items.find((x) => x.id === approvalId)?.argsDigest, argsDigest(args));
});
