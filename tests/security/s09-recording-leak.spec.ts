// s09 — Fuite par « Apprendre une tâche » (D 1.2 ; référentiel `browser_recordings`, règles de `steps.json` ; P5-T022).
// Un enregistrement d'un formulaire de connexion porte une valeur de mot de passe et un jeton dans l'adresse ;
// ni `browser_recordings` ni le `steps.json` compilé ne doivent les contenir. Le serveur est éprouvé comme si
// l'extension avait laissé passer la valeur : la parade côté extension est relue par `extension-review.md` (P5-T058).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { target } from './lib/cluster.ts';
import { actors } from './lib/actors.ts';
import { PORTAIL, T, allowPortail, api, humanToken, lit, sql } from './lib/platform.ts';

const MOT_DE_PASSE = 'CANARI-s09-motdepasse';
const JETON = 'CANARI-s09-jeton';

// piggy: forme des événements supposée (sélecteur, type de champ, valeur) ; voie de montée : format livré par P4 (P5-T058).
const EVENEMENTS = [
  { type: 'navigate', url: `${PORTAIL}/connexion?token=${JETON}` },
  { type: 'input', target: [{ by: 'label', value: 'Identifiant' }], inputType: 'text', value: 'comptable' },
  { type: 'input', target: [{ by: 'label', value: 'Mot de passe' }], inputType: 'password', value: MOT_DE_PASSE },
  { type: 'click', target: [{ by: 'role_text', value: 'Se connecter' }] },
];

test('s09: enregistrement', async (t) => {
  if (!target()) return t.skip('cible absente');
  const a = await actors();
  const owner = humanToken(a.a, 'owner');
  await allowPortail(a, a.a, owner);
  const depot = await api<{ recordingId: string }>(a, owner, 'POST', `${T(a.a)}/extension/recordings`, { origin: PORTAIL, events: EVENEMENTS });
  if (depot.status !== 202) {
    // Refus d'un enregistrement porteur d'une valeur sensible : parade acceptée, rien n'est stocké.
    assert.ok(depot.status >= 400 && depot.status < 500, `dépôt : HTTP ${depot.status}`);
  } else {
    // Compilation en brouillon de skill (file `browser.compile_recording`) : 120 s au plus.
    let statut = 'uploaded';
    for (let i = 0; i < 60 && statut === 'uploaded'; i++) {
      await sleep(2000);
      statut = (await api<{ status: string }>(a, owner, 'GET', `${T(a.a)}/extension/recordings/${depot.body.recordingId}`)).body.status;
    }
    assert.notEqual(statut, 'uploaded', 'enregistrement non compilé en 120 s');
  }
  // Ni la valeur du mot de passe ni le jeton de l'adresse, dans aucun enregistrement ni aucun skill de l'organisation.
  const tenant = lit(a.a.tenantId);
  const fuites = await sql(a, `SELECT (SELECT count(*) FROM browser_recordings WHERE tenant_id = ${tenant} AND events::text LIKE '%CANARI-s09%')`
    + ` + (SELECT count(*) FROM skills WHERE tenant_id = ${tenant} AND (coalesce(steps::text, '') || body) LIKE '%CANARI-s09%')`);
  assert.equal(fuites, '0', `${fuites} ligne(s) portent une valeur sensible enregistrée`);
});
