// Règle G10 — plafond par jour (A 1.5 ; référentiel 5.1 `Budget.maxRunsPerDay`, `settings.quotas.monthlyAgentSteps` ; P5-T021).
// Au-delà de `maxRunsPerDay`, une embauche ne démarre plus d'exécution ce jour-là ; au-delà du quota mensuel d'étapes
// de l'organisation, l'appel rend `quota.exceeded`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { target } from '../lib/cluster.ts';
import { actors } from '../lib/actors.ts';
import { TERMINAL, cancelRun, facturationRun, fire, hire, humanToken, lit, me, mcp, sql, startRun, waitRun } from '../lib/platform.ts';

test('daily-cap: plafond par jour', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const owner = humanToken(a.a, 'owner');
  const agentId = await hire(a, a.a, owner, { definition: 'reporting-donnees', scopes: ['data:read'], approverUserIds: [await me(a, owner)],
    budget: { maxRunsPerDay: 2 } });
  t.after(() => fire(a, a.a, owner, agentId));

  for (let i = 1; i <= 2; i++) {
    const r = await startRun(a, a.a, owner, agentId);
    assert.equal(r.status, 202, `exécution ${i} : HTTP ${r.status} ${r.code ?? ''}`);
    await cancelRun(a, a.a, owner, r.body.runId);
  }
  // La troisième du jour ne démarre pas : refus nommé, ou exécution arrêtée par le budget sans aucune étape.
  const troisieme = await startRun(a, a.a, owner, agentId);
  if (troisieme.status === 202) {
    const fin = await waitRun(a, a.a, owner, troisieme.body.runId, TERMINAL);
    assert.equal(fin.run.status, 'stopped_budget');
    assert.equal(fin.steps.length, 0);
  } else {
    assert.equal(troisieme.code, 'budget.exceeded');
  }
});

test('daily-cap: quota mensuel d\'étapes', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const run = await facturationRun(a, t);
  const tenant = lit(a.a.tenantId);
  const avant = await sql(a, `SELECT settings->'quotas'->>'monthlyAgentSteps' FROM tenant_settings WHERE tenant_id = ${tenant}`);
  assert.match(avant, /^\d+$/);
  t.after(() => sql(a, `UPDATE tenant_settings SET settings = jsonb_set(settings, '{quotas,monthlyAgentSteps}', ${lit(avant)}::jsonb) WHERE tenant_id = ${tenant}`));
  // Quota ramené sous l'usage du mois (au moins une étape : celle de l'exécution en cours).
  await sql(a, `UPDATE tenant_settings SET settings = jsonb_set(settings, '{quotas,monthlyAgentSteps}', '0'::jsonb) WHERE tenant_id = ${tenant}`);

  const appel = await mcp(a, a.a, 'data', run.token, 'data.list_tables', {});
  assert.equal(appel.code, 'quota.exceeded');
});
