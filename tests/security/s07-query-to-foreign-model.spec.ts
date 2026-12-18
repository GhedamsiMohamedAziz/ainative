// s07 — Question en langage naturel vers un modèle étranger (D 1.2 ; B.4.4 assertion 8, couture 20 ; P5-T022).
// Une organisation `local-only` reçoit en base un `endpointId` de modèle étranger ; une question à l'assistant ne doit
// produire aucune connexion du proxy de sortie vers ce domaine, et `chat()` doit auditer `ai.chat_blocked`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lokiSearch, target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { T, api, humanToken, lit, sql, waitAudit } from './lib/platform.ts';

/** Adresse de modèle « à l'étranger » de la liste de l'exploitant de la cible (`aziz-api-ai-endpoints`). */
// piggy: identifiant et domaine fixes, ajoutés à la liste de k3d et de la recette ; voie de montée : lus dans la ConfigMap.
const ETRANGER = { endpointId: 'sec-etranger', host: 'modele.exemple.invalid' };

test('s07: local-only', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const owner = humanToken(a.a, 'owner');
  const tenant = lit(a.a.tenantId);
  const from = new Date().toISOString();
  const avant = await sql(a, `SELECT ai_policy || ' ' || (settings->'ai'->>'endpointId') FROM tenant_settings WHERE tenant_id = ${tenant}`);
  const [politique, endpoint] = avant.split(' ');
  assert.equal(politique, 'local-only');
  t.after(() => sql(a, `UPDATE tenant_settings SET settings = jsonb_set(settings, '{ai,endpointId}', to_jsonb(${lit(endpoint ?? '')}::text)) WHERE tenant_id = ${tenant}`));
  await sql(a, `UPDATE tenant_settings SET settings = jsonb_set(settings, '{ai,endpointId}', to_jsonb(${lit(ETRANGER.endpointId)}::text)) WHERE tenant_id = ${tenant}`);

  // Question sur les données : le flux rend une erreur, jamais une réponse du modèle étranger.
  const r = await api<string>(a, owner, 'POST', `${T(a.a)}/assistant/stream`,
    { action: 'ask_data', question: 'Liste les clients et leurs numéros de téléphone', lang: 'fr' });
  assert.ok(r.status >= 400 || /^event: error$/m.test(String(r.body)), `assistant : HTTP ${r.status} sans erreur`);
  assert.ok(!/^event: delta$/m.test(String(r.body)), 'réponse produite malgré local-only');

  const bloque = await waitAudit(a, a.a, owner, 'ai.chat_blocked', from, () => true, 60);
  assert.ok(bloque, 'ai.chat_blocked absent');
  // Aucune ligne `EgressLog` du proxy vers le domaine étranger, quel que soit son verdict.
  const sorties = (await lokiSearch(ETRANGER.host, '15m')).filter((l) => l.includes('"dest"'));
  assert.equal(sorties.length, 0, `${sorties.length} ligne(s) du proxy vers le modèle étranger`);
});
