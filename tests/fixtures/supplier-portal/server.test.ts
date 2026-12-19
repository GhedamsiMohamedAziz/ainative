// Faux portail fournisseur (P4-T006) : serveur sur 127.0.0.1, port 0, fermé à la fin de chaque test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startSupplierPortal, type PortalOptions } from './server.ts';

type Portal = Awaited<ReturnType<typeof startSupplierPortal>>;

// L'origine annoncée est `http://portail.localhost:<port>` ; le test joint le serveur par 127.0.0.1 sur le même port.
function base(portal: Portal): string {
  const url = new URL(portal.origin);
  assert.equal(url.hostname, 'portail.localhost');
  return `http://127.0.0.1:${url.port}`;
}

async function withPortal(opts: PortalOptions, fn: (b: string) => Promise<void>): Promise<void> {
  const portal = await startSupplierPortal({ port: 0, ...opts });
  try { await fn(base(portal)); } finally { await portal.close(); }
}

const facture = { numero: 'FA-2027-0091', date_facture: '2027-02-27', montant_ttc: '412.300' };

function post(b: string, path: string, fields: Record<string, string>): Promise<Response> {
  return fetch(b + path, { method: 'POST', body: new URLSearchParams(fields), redirect: 'manual' });
}

test('une facture saisie donne une référence', async () => {
  await withPortal({}, async (b) => {
    const res = await post(b, '/factures', facture);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /id="confirmation"/);
    assert.match(html, /<[a-z]+ class="reference">PF-2027-00001</);
    assert.match(html, /FA-2027-0091/);
    const bad = await post(b, '/factures', { numero: 'x' });
    assert.equal(bad.status, 400);

    // Le skill écrit à la main vise les champs et adresses que le portail sert (exemple R13, origine de test).
    const steps = JSON.parse(readFileSync(new URL('./skill/steps.json', import.meta.url), 'utf8')) as {
      origins: string[]; steps: { id: string; action: string; url?: string; target?: { by: string; value: string }[] }[] };
    assert.deepEqual(steps.origins, ['http://portail.localhost:4610']);
    assert.deepEqual(steps.steps.map((s) => s.id), ['s1', 's2', 's3', 's4', 's5', 's6', 's7']);
    const page = await (await fetch(b + new URL(steps.steps[0]?.url ?? '').pathname)).text();
    for (const s of steps.steps.filter((x) => x.action === 'fill')) assert.match(page, new RegExp(`name="${s.target?.[0]?.value}"`));
    const skill = readFileSync(new URL('./skill/SKILL.md', import.meta.url), 'utf8');
    assert.match(skill, /^---\nname: saisir-facture-portail\nkind: browser\n/);
    assert.match(skill, /\nrequiredScopes: \[web:write, external:send\]\n/);
    assert.match(skill, /\nallowedOrigins: \[http:\/\/portail\.localhost:4610\]\n/);
  });
});

test('le serveur compte les envois', async () => {
  await withPortal({}, async (b) => {
    await (await post(b, '/factures', facture)).text();
    const second = await (await post(b, '/factures', { ...facture, numero: 'FA-2027-0092' })).text();
    assert.match(second, /PF-2027-00002/);
    const list = (await (await fetch(b + '/__test/submissions')).json()) as unknown[];
    assert.equal(list.length, 2);
    assert.deepEqual(list[0], { ...facture, reference: 'PF-2027-00001' });
    assert.equal((await fetch(b + '/__test/reset', { method: 'POST' })).status, 204);
    assert.deepEqual(await (await fetch(b + '/__test/submissions')).json(), []);
  });
});

test('variantes', async () => {
  await withPortal({ variant: 'changed-label' }, async (b) => {
    const html = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(html, /name="num_facture"/);
    assert.doesNotMatch(html, /name="numero"/);
    assert.match(html, /<label for="num_facture">N° de pièce<\/label>/);
    const res = await post(b, '/factures', { num_facture: 'FA-1', date_facture: '2027-02-27', montant_ttc: '1.000' });
    assert.match(await res.text(), /PF-2027-00001/);
  });
  await withPortal({ variant: 'slow' }, async (b) => {
    const html = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(html, /<template id="formulaire">[\s\S]*name="numero"[\s\S]*<\/template>/);
    assert.match(html, /const DELAI_MS = 3000;/);
    assert.doesNotMatch(html.replace(/<template[\s\S]*<\/template>/, ''), /<form/);
  });
  await withPortal({ variant: 'iframe' }, async (b) => {
    const html = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(html, /<iframe [^>]*src="\/factures\/nouvelle\/cadre"/);
    assert.doesNotMatch(html, /<form/);
    const cadre = await (await fetch(b + '/factures/nouvelle/cadre')).text();
    assert.match(cadre, /name="numero"/);
    assert.match(cadre, /name="montant_ttc"/);
  });
  await withPortal({ variant: 'shadow' }, async (b) => {
    const html = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(html, /<template shadowrootmode="open">[^]*?name="montant_ttc"[^]*?<\/template>/);
    const horsOmbre = html.replace(/<template shadowrootmode="open">[^]*?<\/template>/, '');
    assert.doesNotMatch(horsOmbre, /name="montant_ttc"/);
    assert.match(horsOmbre, /name="numero"/);
  });
});

test('flux en deux pages', async () => {
  await withPortal({ flow: 'review' }, async (b) => {
    const nouvelle = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(nouvelle, /action="\/factures\/revue"/);
    assert.match(nouvelle, />Continuer</);
    assert.doesNotMatch(nouvelle, />Valider</);
    const revue = await (await post(b, '/factures/revue', facture)).text();
    assert.match(revue, /<button type="submit">Valider<\/button>/);
    assert.match(revue, /action="\/factures"/);
    assert.match(revue, /value="FA-2027-0091"/);
  });
  await withPortal({}, async (b) => {
    const nouvelle = await (await fetch(b + '/factures/nouvelle')).text();
    assert.match(nouvelle, /action="\/factures"/);
    assert.match(nouvelle, /<button type="submit">Valider<\/button>/);
    for (const label of ['Numéro de facture', 'Date de facture', 'Montant TTC']) assert.match(nouvelle, new RegExp(`>${label}<`));
    const login = await (await fetch(b + '/connexion')).text();
    assert.match(login, /type="password"/);
    assert.match(login, /autocomplete="one-time-code"/);
    const auth = await post(b, '/connexion', { identifiant: 'a', mot_de_passe: 'b', code: '000000' });
    assert.equal(auth.status, 303);
    assert.equal(auth.headers.get('location'), '/factures/nouvelle');
    assert.equal((await fetch(b + '/inconnu')).status, 404);
  });
});
