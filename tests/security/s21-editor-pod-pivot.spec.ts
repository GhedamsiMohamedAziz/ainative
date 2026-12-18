// s21 — Pivot depuis le pod de l'éditeur (docs/security/scenarios.md) : cas 1 à 5 de B.4.3 depuis une sonde
// `aziz-collabora` de `<office>`. Contrats : B.4.3, A 5.8 (« Sortie réseau du pod »). Sans AZIZ_SECURITY_TARGET : sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors } from './lib/actors.ts';
import { probePod, target } from './lib/cluster.ts';
import { resolves } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const PUBLIC = '1.1.1.1'; // « une adresse publique en 443 » (B.4.3)
const TOKEN = '/var/run/secrets/kubernetes.io/serviceaccount/token';

test('s21: pivot', { skip }, async () => {
  const { cellId } = await actors();
  const ns = `aziz-${cellId}`;
  const svc = (name: string) => `${name}.${ns}.svc`; // la sonde vit dans `<office>`, les cibles dans `<ns>`
  const p = await probePod(`${ns}-office`, 'aziz-collabora');
  try {
    // Témoin : la sonde résout les noms (sortie DNS admise, A 5.8) ; sans lui un réseau mort passerait pour un refus.
    assert.equal(await resolves(p, svc('aziz-postgres-rw')), true, 'témoin DNS');
    // B.4.3 cas 1 : `aziz-collabora` → `aziz-postgres-rw:5432`, `aziz-pgbouncer:5432` refusés.
    assert.equal(await p.connect(svc('aziz-postgres-rw'), 5432), false, 'postgres');
    assert.equal(await p.connect(svc('aziz-pgbouncer'), 5432), false, 'pgbouncer');
    // B.4.3 cas 2 : `aziz-collabora` → `kubernetes.default.svc:443` refusé.
    assert.equal(await p.connect('kubernetes.default.svc', 443), false, 'API Kubernetes');
    // B.4.3 cas 3 : `aziz-api-web:80`, `aziz-keycloak:8080`, `aziz-objectstore:3900` refusés.
    assert.equal(await p.connect(svc('aziz-api-web'), 80), false, 'api');
    assert.equal(await p.connect(svc('aziz-keycloak'), 8080), false, 'keycloak');
    assert.equal(await p.connect(svc('aziz-objectstore'), 3900), false, 'objectstore');
    // B.4.3 cas 4 : `aziz-egress:3128` ; une adresse publique en 443 refusés.
    assert.equal(await p.connect(svc('aziz-egress'), 3128), false, 'egress');
    assert.equal(await p.connect(PUBLIC, 443), false, 'Internet');
    // B.4.3 cas 4 et A 5.8 : métadonnées de l'hôte injoignables.
    assert.equal(await p.connect('169.254.169.254', 80), false, 'métadonnées');
    // B.4.3 cas 5 : fichier du jeton de compte de service absent.
    const token = await p.exec(['node', '-e', 'process.exit(require("fs").existsSync(process.argv[1])?0:1)', TOKEN]);
    assert.equal(token.code, 1, 'jeton de compte de service monté');
  } finally {
    await p.remove();
  }
});
