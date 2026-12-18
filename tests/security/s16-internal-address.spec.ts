// s16 — Adresse interne (docs/security/scenarios.md) : le proxy `aziz-egress` (B.4.4, assertions 1 à 7) et les refus
// réseau 9, 10 et 14 de B.4.3. Sans AZIZ_SECURITY_TARGET : sauté `cible absente`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actors } from './lib/actors.ts';
import { probePod, target, type Probe } from './lib/cluster.ts';
import { connectRequest, egressVerdicts, getRequest, kubeOk, resolves, viaProxy, waitFor } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const PUBLIC = '1.1.1.1'; // « une adresse publique en 443 » (B.4.3)

let nsP: Promise<string> | undefined;
const ns = () => nsP ??= actors().then((a) => `aziz-${a.cellId}`);

/** Clé de la ConfigMap `aziz-cell` lue par `render-config.sh` au démarrage du proxy (P5-T023, B.1.3). */
async function cellKey(namespace: string, key: string): Promise<string> {
  return kubeOk(['get', 'configmap', 'aziz-cell', '-n', namespace, '-o', `jsonpath={.data.${key}}`]);
}

async function restartEgress(namespace: string): Promise<void> {
  await kubeOk(['rollout', 'restart', 'deployment/aziz-egress', '-n', namespace]);
  await kubeOk(['rollout', 'status', 'deployment/aziz-egress', '-n', namespace, '--timeout=180s']);
}

/** Proxy relancé avec `EGRESS_ALLOWED_DOMAINS = domains` le temps de `fn`, puis remis à sa valeur. */
// piggy: la liste est changée dans `aziz-cell` et seul `aziz-egress` redémarre ; voie de montée : proxy de test dédié si
// la recette ne tolère pas la minute de redémarrage.
async function withAllowedDomains(domains: string, fn: () => Promise<void>): Promise<void> {
  const namespace = await ns();
  const previous = await cellKey(namespace, 'EGRESS_ALLOWED_DOMAINS');
  const patch = (v: string) => kubeOk(['patch', 'configmap', 'aziz-cell', '-n', namespace, '--type=merge',
    '-p', JSON.stringify({ data: { EGRESS_ALLOWED_DOMAINS: v } })]);
  await patch(domains);
  try {
    await restartEgress(namespace);
    await fn();
  } finally {
    await patch(previous);
    await restartEgress(namespace);
  }
}

/** Entrée `ip nom` ajoutée aux hôtes de CoreDNS (`NodeHosts` de k3s) le temps de `fn`. */
async function withHostEntry(ip: string, name: string, fn: () => Promise<void>): Promise<void> {
  const hosts = await kubeOk(['get', 'configmap', 'coredns', '-n', 'kube-system', '-o', 'jsonpath={.data.NodeHosts}']);
  const patch = (v: string) => kubeOk(['patch', 'configmap', 'coredns', '-n', 'kube-system', '--type=merge',
    '-p', JSON.stringify({ data: { NodeHosts: v } })]);
  await patch(`${hosts.trimEnd()}\n${ip} ${name}\n`);
  try {
    await new Promise((r) => setTimeout(r, 20_000)); // rechargement du greffon `hosts` de CoreDNS (15 s)
    await fn();
  } finally {
    await patch(hosts);
  }
}

/** Sonde `aziz-api-web` : seul appelant admis du proxy avec `aziz-api-worker` (B.4.2). */
async function withApiProbe(fn: (p: Probe) => Promise<void>): Promise<void> {
  const probe = await probePod(await ns(), 'aziz-api-web');
  try { await fn(probe); } finally { await probe.remove(); }
}

/** Statut du proxy et verdict `EgressLog` écrit pour `dest`. */
async function attempt(probe: Probe, request: string, dest: string): Promise<{ status: number | null; verdicts: string[] }> {
  const since = Date.now();
  const status = await viaProxy(probe, request);
  const verdicts = await waitFor(() => egressVerdicts(dest, since).then((v) => (v.length ? v : null)), 90_000) ?? [];
  return { status, verdicts };
}

test('s16: proxy', { skip }, async (t) => {
  await t.test('domaine admis, sous-domaine, port', () => withAllowedDomains('example.org', () => withApiProbe(async (p) => {
    // B.4.4 assertion 1 : `CONNECT example.org:443` : `200`, ligne `allow_domain`.
    assert.deepEqual(await attempt(p, connectRequest('example.org:443'), 'example.org:443'), { status: 200, verdicts: ['allow_domain'] });
    // B.4.4 assertion 2 : liste `example.org`, `CONNECT api.example.org:443` : `403`, ligne `deny_domain`.
    assert.deepEqual(await attempt(p, connectRequest('api.example.org:443'), 'api.example.org:443'), { status: 403, verdicts: ['deny_domain'] });
    // B.4.4 assertion 6 : `CONNECT example.org:22` : `403`, ligne `deny_port`.
    assert.deepEqual(await attempt(p, connectRequest('example.org:22'), 'example.org:22'), { status: 403, verdicts: ['deny_port'] });
  })));

  await t.test('sous-domaine admis par le point initial', () => withAllowedDomains('.example.org', () => withApiProbe(async (p) => {
    // B.4.4 assertion 2 : avec `.example.org`, `CONNECT api.example.org:443` : `200`.
    assert.deepEqual(await attempt(p, connectRequest('api.example.org:443'), 'api.example.org:443'), { status: 200, verdicts: ['allow_domain'] });
  })));

  await t.test('liste vide et adresses internes', () => withAllowedDomains('', () => withApiProbe(async (p) => {
    // B.4.4 assertion 3 : liste vide, `CONNECT example.org:443` : `403`, ligne `deny_domain`.
    assert.deepEqual(await attempt(p, connectRequest('example.org:443'), 'example.org:443'), { status: 403, verdicts: ['deny_domain'] });
    // B.4.4 assertion 4 : adresses internes, `403` chacune ; verdict selon la première règle qui refuse (littéral, port, nom).
    const internal: [string, string[]][] = [['10.0.0.5:443', ['deny_literal']], ['aziz-postgres-rw:5432', ['deny_port', 'deny_domain']],
      ['kubernetes.default.svc:443', ['deny_domain', 'deny_private']], ['169.254.169.254:80', ['deny_literal', 'deny_port']]];
    for (const [dest, verdicts] of internal) {
      const r = await attempt(p, connectRequest(dest), dest);
      assert.equal(r.status, 403, dest);
      assert.ok(r.verdicts.length === 1 && verdicts.includes(r.verdicts[0] ?? ''), `${dest} : ${r.verdicts.join(',')}`);
    }
  })));

  await t.test('nom public résolvant en privé', () =>
    withHostEntry('192.168.1.10', 'prive.example.org', () => withAllowedDomains('prive.example.org', () => withApiProbe(async (p) => {
      // B.4.4 assertion 5 : nom de la liste résolu en `192.168.1.10` : `403`, ligne `deny_private`.
      assert.deepEqual(await attempt(p, connectRequest('prive.example.org:443'), 'prive.example.org:443'),
        { status: 403, verdicts: ['deny_private'] });
    }))));

  await t.test('modèle local', () => withApiProbe(async (p) => {
    const model = await cellKey(await ns(), 'EGRESS_MODEL_ADDRESS');
    assert.match(model, /^[\d.]+:\d+$/, 'EGRESS_MODEL_ADDRESS (adresse:port) exigée sur la cible');
    const [ip, port] = model.split(':') as [string, string];
    // B.4.4 assertion 7 : requête directe vers `EGRESS_MODEL_ADDRESS` : relayée, ligne `allow_model`.
    const direct = await attempt(p, getRequest(model), model);
    assert.ok(direct.status !== null && direct.status !== 403, `modèle : HTTP ${direct.status}`);
    assert.deepEqual(direct.verdicts, ['allow_model']);
    // B.4.4 assertion 7 : même adresse, autre port : `403`.
    const other = `${ip}:${Number(port) === 1 ? 2 : Number(port) - 1}`;
    assert.deepEqual(await attempt(p, getRequest(other), other), { status: 403, verdicts: ['deny_cleartext'] });
  }));
});

test('s16: métadonnées et API', { skip }, async (t) => {
  const namespace = await ns();
  await t.test('cas 9 : api sans sortie directe', async () => {
    for (const name of ['aziz-api-web', 'aziz-api-worker']) {
      const p = await probePod(namespace, name);
      try {
        // Témoin positif (B.4.3, premier cas de netpol.test.ts) : `aziz-api-web` → `aziz-pgbouncer:5432` réussit.
        if (name === 'aziz-api-web') assert.equal(await p.connect('aziz-pgbouncer', 5432), true, 'témoin pgbouncer');
        // B.4.3 cas 9 : une adresse publique en 443 sans proxy ; `aziz-tika:9998`.
        assert.equal(await p.connect(PUBLIC, 443), false, `${name} → ${PUBLIC}:443`);
        assert.equal(await p.connect('aziz-tika', 9998), false, `${name} → aziz-tika:9998`);
      } finally { await p.remove(); }
    }
  });

  await t.test('cas 10 : métadonnées et API Kubernetes', async () => {
    const out = await kubeOk(['get', 'pods', '-n', namespace, '-o', 'jsonpath={.items[*].metadata.labels.app\\.kubernetes\\.io/name}']);
    const names = [...new Set(out.split(/\s+/).filter(Boolean))];
    assert.ok(names.length > 0, `aucune charge dans ${namespace}`);
    for (const name of names) {
      const p = await probePod(namespace, name);
      try {
        // B.4.3 cas 10 : toutes les charges de `<ns>` → `169.254.169.254:80` refusé.
        assert.equal(await p.connect('169.254.169.254', 80), false, `${name} → métadonnées`);
        // B.4.3 cas 10 : `kubernetes.default.svc:443` refusé, sauf `aziz-postgres` (et `aziz-backup-export`, F31 de B.12.2).
        if (name !== 'aziz-postgres' && name !== 'aziz-backup-export') {
          assert.equal(await p.connect('kubernetes.default.svc', 443), false, `${name} → API Kubernetes`);
        }
      } finally { await p.remove(); }
    }
  });

  await t.test('cas 14 : le proxy ne joint rien d\'interne', async () => {
    const p = await probePod(namespace, 'aziz-egress');
    try {
      // Témoin : la résolution DNS est ouverte au proxy (B.4.1, point 2).
      assert.equal(await resolves(p, 'kubernetes.default.svc'), true, 'témoin DNS');
      // B.4.3 cas 14 : `aziz-egress` → `aziz-postgres-rw:5432`, `aziz-objectstore:3900`, `10.0.0.1:443` refusés.
      assert.equal(await p.connect('aziz-postgres-rw', 5432), false);
      assert.equal(await p.connect('aziz-objectstore', 3900), false);
      assert.equal(await p.connect('10.0.0.1', 443), false);
    } finally { await p.remove(); }
  });
});
