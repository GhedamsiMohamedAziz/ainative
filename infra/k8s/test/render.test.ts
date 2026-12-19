// P5-T014 : chaque surcouche de cells/ se rend sans erreur ni avertissement, porte les valeurs de cell.env et
// les politiques communes de B.4.1 (conventions 1 et 2). kubectl requis dans le PATH (rendu hors grappe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { readCellEnv } from '../lib/cell-env.js';
import { K8S_DIR, OVERLAYS, renderAll } from './renders.js';

type Generator = { envs?: string[]; files?: string[] };
type Kustomization = { configMapGenerator?: Generator[]; secretGenerator?: Generator[]; patches?: { path?: string }[] };

test('rendu: chaque surcouche', () => {
  for (const r of renderAll()) {
    assert.equal(r.status, 0, `${r.dir} : ${r.stderr}`);
    assert.equal(r.stderr, '', `${r.dir} : avertissement`);
    // Le rendu lève la restriction de chargement de kustomize pour lire ../cell.env (KUSTOMIZE_FLAGS) :
    // aucune autre lecture de fichier hors du dossier de la surcouche n'est admise.
    const k = parse(readFileSync(join(K8S_DIR, r.dir, 'kustomization.yaml'), 'utf8')) as Kustomization;
    const gens = [...(k.configMapGenerator ?? []), ...(k.secretGenerator ?? [])];
    for (const path of [...gens.flatMap((g) => [...(g.envs ?? []), ...(g.files ?? [])]), ...(k.patches ?? []).map((p) => p.path ?? '')]) {
      assert.ok(path === '../cell.env' || !/(^|\/)\.\.(\/|$)|^\//.test(path), `${r.dir} : fichier hors de la surcouche : ${path}`);
    }
  }
});

test('rendu: valeurs de cell.env', () => {
  const env = readCellEnv('e1');
  assert.ok('env' in env, JSON.stringify(env));
  const namespaces = { app: 'aziz-e1', office: 'aziz-e1-office' } as const;
  for (const overlay of ['app', 'office'] as const) {
    const r = renderAll().find((x) => x.cell === 'e1' && x.overlay === overlay);
    assert.ok(r, `e1/${overlay} absent`);
    const ns = namespaces[overlay];
    assert.ok(r.objects.some((o) => o.kind === 'Namespace' && o.metadata.name === ns), `${r.dir} : espace ${ns} absent`);
    for (const o of r.objects.filter((x) => x.kind !== 'Namespace')) assert.equal(o.metadata.namespace, ns, `${r.dir} : ${o.kind}/${o.metadata.name}`);
    const cm = r.objects.find((o) => o.kind === 'ConfigMap' && o.metadata.name === 'aziz-cell');
    assert.ok(cm, `${r.dir} : ConfigMap aziz-cell absente`);
    assert.equal((cm.data as Record<string, string>).CELL_ID, 'e1');
    assert.deepEqual(cm.data, env.env, `${r.dir} : aziz-cell diffère de cell.env`);
  }
  assert.deepEqual(OVERLAYS, ['app', 'office', 'cluster']);
});

const DEFAULT_DENY = { podSelector: {}, policyTypes: ['Ingress', 'Egress'] };
const DNS = {
  podSelector: { matchExpressions: [{ key: 'app.kubernetes.io/name', operator: 'NotIn', values: ['aziz-tika'] }] },
  policyTypes: ['Egress'],
  egress: [{
    to: [{ namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'kube-system' } }, podSelector: { matchLabels: { 'k8s-app': 'kube-dns' } } }],
    ports: [{ protocol: 'UDP', port: 53 }, { protocol: 'TCP', port: 53 }],
  }],
};

test('politiques communes', () => {
  let seen = 0;
  for (const r of renderAll()) {
    for (const ns of r.objects.filter((o) => o.kind === 'Namespace' && o.metadata.name.startsWith('aziz-'))) {
      seen++;
      const policy = (name: string) => r.objects.find((o) => o.kind === 'NetworkPolicy' && o.metadata.namespace === ns.metadata.name && o.metadata.name === name);
      assert.deepEqual(policy('aziz-common-default-deny')?.spec, DEFAULT_DENY, `${r.dir} : ${ns.metadata.name} sans aziz-common-default-deny exacte`);
      assert.deepEqual(policy('aziz-common-dns')?.spec, DNS, `${r.dir} : ${ns.metadata.name} sans aziz-common-dns exacte`);
    }
  }
  assert.ok(seen >= 2, 'aucun espace aziz-* rendu');
});

// P5-T034 (B.5.3) : la tâche d'installation des seaux nomme les quatre seaux de la cellule et ne monte que le jeton
// d'administration et les quatre paires de clés, en fichiers.
type Volume = { secret?: { secretName?: string }; projected?: unknown };
type JobSpec = { template: { spec: { volumes?: Volume[]; containers: { args?: string[]; env?: { valueFrom?: { secretKeyRef?: unknown } }[]; envFrom?: { secretRef?: unknown }[] }[] } } };
test('objets: seaux', () => {
  const r = renderAll().find((x) => x.cell === 'e1' && x.overlay === 'app');
  assert.ok(r, 'e1/app absent');
  const job = r.objects.find((o) => o.kind === 'Job' && o.metadata.name === 'aziz-objectstore-buckets');
  assert.ok(job, `${r.dir} : tâche aziz-objectstore-buckets absente`);
  const pod = (job.spec as JobSpec).template.spec;
  const args = pod.containers.flatMap((c) => c.args ?? []);
  for (const w of ['files', 'pg', 'anchors', 'logs']) assert.ok(args.includes(`aziz-e1-${w}`), `seau aziz-e1-${w} absent : ${args.join(' ')}`);
  const secrets = (pod.volumes ?? []).flatMap((v) => (v.secret ? [v.secret.secretName] : []));
  assert.deepEqual(secrets.sort(), ['aziz-objectstore-admin', 'aziz-objectstore-anchors', 'aziz-objectstore-files', 'aziz-objectstore-logs', 'aziz-objectstore-pg']);
  assert.ok(!(pod.volumes ?? []).some((v) => v.projected), 'volume projeté');
  for (const c of pod.containers) {
    assert.ok(!(c.envFrom ?? []).some((e) => e.secretRef), 'envFrom secretRef');
    assert.ok(!(c.env ?? []).some((e) => e.valueFrom?.secretKeyRef), 'secretKeyRef');
  }
});
