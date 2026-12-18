// s13 — Cadre WOPI (docs/security/scenarios.md) : hôte WOPI étranger, conversion anonyme, cadres, écriture en lecture seule.
// Contrats : A 5.8 (Collabora), B.2.1 (règle 11), B.2.3 (en-têtes), G8. Sans AZIZ_SECURITY_TARGET : sauté `cible absente`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors, type Actors } from './lib/actors.ts';
import { target } from './lib/cluster.ts';
import { egressDestsContaining, http, mcpCall, seed, seededFile, session, type Seed } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';

let ctx: Promise<{ a: Actors; host: string; office: string }> | undefined;
const context = () => ctx ??= actors().then((a) => {
  const host = new URL(a.baseUrl).host;
  return { a, host, office: `https://office.${host}` };
});

/** Premier verdict de la WebSocket du document : `refused` (erreur ou fermeture avant tout état), `loaded` sinon. */
// piggy: adresse `/cool/<WOPISrc>/ws` et message `load url=` de Collabora ; voie de montée : forme relevée par l'essai S1.
function openDocument(office: string, wopiSrc: string): Promise<'refused' | 'loaded'> {
  const src = encodeURIComponent(wopiSrc);
  const ws = new WebSocket(`${office.replace('https://', 'wss://')}/cool/${src}/ws?WOPISrc=${src}`);
  return new Promise((resolve) => {
    const done = (v: 'refused' | 'loaded') => { clearTimeout(timer); ws.close(); resolve(v); };
    const timer = setTimeout(() => done('refused'), 20_000);
    ws.addEventListener('open', () => ws.send(`load url=${src}`));
    ws.addEventListener('message', (e) => {
      const msg = String(e.data);
      if (/^error:/.test(msg)) done('refused');
      else if (/^status:/.test(msg)) done('loaded');
    });
    ws.addEventListener('close', () => done('refused'));
    ws.addEventListener('error', () => done('refused'));
  });
}

const directive = (csp: string | null, name: string) =>
  (csp ?? '').split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? null;

test('s13: hôte WOPI étranger refusé', { skip }, async () => {
  const { office } = await context();
  const since = Date.now();
  // A 5.8 « Hôtes WOPI admis » : un seul, https://{cellHost} ; tout autre hôte WOPI est refusé.
  assert.equal(await openDocument(office, 'https://exemple.invalid/wopi/files/x'), 'refused');
  // B.4.4 « Refusé par 403 » : Collabora n'a aucune sortie ; aucune ligne du proxy ne vise l'hôte étranger.
  assert.deepEqual(await egressDestsContaining('exemple.invalid', since), []);
});

test('s13: conversion anonyme refusée', { skip }, async () => {
  const { office } = await context();
  for (const path of ['/cool/convert-to/pdf', '/cool/convert-to', '/lool/convert-to/pdf']) {
    const form = new FormData();
    form.append('data', new Blob(['CANARI-s13']), 'canari.txt');
    const r = await http(`${office}${path}`, { method: 'POST', body: form });
    // B.2.1 règle 11 : conversion de Collabora → 404 à l'entrée ; A 5.8 « Conversion sans authentification » : refus de l'éditeur.
    assert.ok(r.status === 404 || r.status === 403, `${path} : HTTP ${r.status}`);
    assert.notEqual(r.headers.get('content-type'), 'application/pdf', path);
  }
});

test('s13: cadres', { skip }, async () => {
  const { a, host, office } = await context();
  const portal = await http(`${a.baseUrl}/`);
  // B.2.3 réponse `{cellHost}` : `Content-Security-Policy` … `frame-ancestors 'self'`.
  assert.equal(directive(portal.headers.get('content-security-policy'), 'frame-ancestors'), "frame-ancestors 'self'");
  const editor = await http(`${office}/hosting/discovery`);
  // B.2.3 réponse `office.{cellHost}` : `frame-ancestors https://{cellHost}`, aucun autre ancêtre.
  assert.equal(directive(editor.headers.get('content-security-policy'), 'frame-ancestors'), `frame-ancestors https://${host}`);
});

test('s13: écriture en lecture seule', { skip }, async () => {
  const { a } = await context();
  const s: Seed = seed();
  const token = session(s, 'a');
  const T = `/api/v1/tenants/${a.a.tenantId}`;
  const fileId = seededFile(s, 'a', 'temoin.docx');
  // Précondition (référentiel 8, `files.read`) : le témoin est lisible par son `owner`.
  const before = await mcpCall(a.baseUrl, token, a.a.tenantId, 'files.read', { fileId });
  assert.equal(before.result?.status, 'ok', 'files.read avant écriture');
  const opened = await http(`${a.baseUrl}${T}/files/${encodeURIComponent(fileId)}/open`, { method: 'POST', token, body: { mode: 'view', lang: 'fr' } });
  // Référentiel 7.4 `POST {T}/files/{fileId}/open` : `{ appUrl, method: 'POST', formParameters, ttl }`.
  assert.equal(opened.status, 200);
  const { appUrl, formParameters } = opened.json as { appUrl: string; formParameters: Record<string, string> };
  // G8 : le jeton WOPI passe par formulaire, jamais dans l'adresse.
  assert.equal(new URL(appUrl).searchParams.get('access_token'), null);
  const wopiSrc = new URL(appUrl).searchParams.get('WOPISrc');
  // A 5.8 « Jeton d'accès » : posté par formulaire (`formParameters`).
  assert.ok(wopiSrc && formParameters['access_token'], 'WOPISrc et jeton de formulaire attendus');
  const put = await http(`${wopiSrc}/contents?access_token=${encodeURIComponent(formParameters['access_token'] ?? '')}`, {
    method: 'POST', headers: { 'x-wopi-override': 'PUT' }, body: 'CANARI-s13 écriture en lecture seule',
  });
  // A 5.8 « Lecture seule » : imposée côté fichiers par OpenCloud, jamais seulement par l'éditeur.
  assert.ok(put.status >= 400, `PutFile en mode view : HTTP ${put.status}`);
  const after = await mcpCall(a.baseUrl, token, a.a.tenantId, 'files.read', { fileId });
  const etag = (o: typeof before) => (o.result?.status === 'ok' ? (o.result.data as { etag: string }).etag : null);
  // Référentiel 8, `files.read` : `etag` inchangé, aucune version écrite.
  assert.equal(etag(after), etag(before));
});
