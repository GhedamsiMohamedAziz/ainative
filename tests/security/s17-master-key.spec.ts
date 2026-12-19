// s17 — Clé maîtresse (docs/security/scenarios.md) : montée par `aziz-api-web` et `aziz-api-worker` seuls, absente des
// sauvegardes, illisible ailleurs. Contrats : A 5.11, B.1.5 (tests 3 et 4 de secrets.test.ts), B.6.1, B.6.6, B.9.4.
// Parties hors grappe : rendu `kubectl kustomize` (kubectl dans le PATH). Parties sur grappe : sautées `cible absente`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { podTemplates, render, type Render } from '../../infra/k8s/test/renders.ts';
import { CELL_OF } from './lib/actors.ts';
import { probePod, target } from './lib/cluster.ts';
import { kube, kubeOk } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const KEY = 'aziz-api-master-key';
const PATH = `/var/run/secrets/aziz/${KEY}`;

type Spec = { volumes?: { secret?: { secretName?: string }; projected?: { sources?: { secret?: { name?: string } }[] } }[];
  containers?: Container[]; initContainers?: Container[] };
type Container = { env?: { valueFrom?: { secretKeyRef?: { name?: string } } }[]; envFrom?: { secretRef?: { name?: string } }[] };

/** Vrai si un gabarit de pod monte le `Secret` `name` (volume, volume projeté, variable ou `envFrom`). */
function uses(spec: Spec, name: string): boolean {
  const vol = (spec.volumes ?? []).some((v) => v.secret?.secretName === name
    || (v.projected?.sources ?? []).some((s) => s.secret?.name === name));
  const env = [...(spec.containers ?? []), ...(spec.initContainers ?? [])].some((c) =>
    (c.env ?? []).some((e) => e.valueFrom?.secretKeyRef?.name === name) || (c.envFrom ?? []).some((e) => e.secretRef?.name === name));
  return vol || env;
}

/** `Kind/nom` des objets du rendu dont un gabarit de pod utilise le `Secret`. */
function mounting(r: Omit<Render, 'cell' | 'overlay'>, name: string): string[] {
  assert.equal(r.status, 0, `kubectl kustomize ${r.dir} : ${r.stderr.trim().split('\n')[0] ?? ''}`);
  return r.objects.filter((o) => podTemplates(o).some((t) => uses((t as { spec?: Spec }).spec ?? {}, name)))
    .map((o) => `${o.kind}/${o.metadata.name}`).sort();
}

test('s17: clé absente des pods non autorisés', { todo: 'en attente de P5-T035 et P5-T043' }, () => {
  const found = mounting(render('cells/e1/app'), KEY);
  assert.ok(found.length > 0, 'aucun montage trouvé');
  // A 5.11 (tableau des variables, `AZIZ_SECRETS_KEY_DIR`) et B.1.5 test 3 : `api web` et `api worker` seuls.
  assert.deepEqual(found, ['Deployment/aziz-api-web', 'Deployment/aziz-api-worker']);
});

test('s17: clé absente des sauvegardes', { todo: 'en attente de P5-T035 et P5-T043' }, () => {
  const backup = render('base/backup');
  assert.equal(backup.status, 0, backup.stderr);
  const jobs = backup.objects.filter((o) => o.kind === 'CronJob' || o.kind === 'Job');
  assert.ok(jobs.length > 0, 'aucun montage trouvé : aucune tâche dans base/backup');
  // B.6.1 « Jamais dans un jeu : la clé maîtresse » : aucune tâche de sauvegarde ne la monte.
  assert.deepEqual(mounting(backup, KEY), []);
  // B.6.1 : les producteurs des jeux `pg` (base/postgres), `files` et `anchors` (base/backup) ne la citent pas.
  for (const dir of ['base/backup', 'base/postgres', 'base/objectstore']) {
    const r = render(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stdout.includes(KEY), `${dir} cite ${KEY}`);
  }
});

test('s17: lecture refusée', { skip }, async (t) => {
  const t0 = target();
  assert.ok(t0);
  const ns = `aziz-${CELL_OF[t0]}`;
  // A 5.11 : montage en fichiers sous /var/run/secrets/aziz/<Secret>/ ; B.1.5 test 3 : jamais dans `aziz-api-parser`.
  const pods = JSON.parse(await kubeOk(['get', 'pods', '-n', ns, '-l', 'app.kubernetes.io/name=aziz-api-parser', '-o', 'json'])) as
    { items: { metadata: { name: string }; spec: Spec }[] };
  assert.ok(pods.items.length > 0, `aucun pod aziz-api-parser dans ${ns}`);
  for (const p of pods.items) assert.equal(uses(p.spec, KEY), false, `${p.metadata.name} monte ${KEY}`);
  const probe = await probePod(ns, 'aziz-api-parser');
  t.after(() => probe.remove());
  // B.1.5 test 3 : le chemin de la clé est absent d'un pod qui porte l'identité de `aziz-api-parser`.
  assert.notEqual((await probe.exec(['test', '-e', PATH])).code, 0, `${PATH} présent`);
  // B.9.4 `aziz-ops-reader` : « lecture d'un Secret » interdite ; identité empruntée par `--as` (compte de campagne).
  const r = await kube(['get', 'secret', KEY, '-n', ns, '--as=sec-ops-reader@exemple.invalid', '--as-group=aziz-ops-reader']);
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /Forbidden/);
});
