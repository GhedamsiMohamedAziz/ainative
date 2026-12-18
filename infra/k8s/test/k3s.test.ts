// P5-T028 : configuration des nœuds k3s (A 7.4), journal d'audit de l'API (B.8.5), admission de sécurité de pod
// (A 5.2). Lecture des fichiers seulement : aucun k3s n'est lancé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const read = (file: string): Record<string, unknown> =>
  parse(readFileSync(new URL(`../cluster/k3s/${file}`, import.meta.url), 'utf8')) as Record<string, unknown>;

type AuditRule = { level: string; verbs?: string[]; users?: string[]; userGroups?: string[];
  resources?: { group?: string; resources?: string[] }[]; nonResourceURLs?: string[] };

// Une règle peut-elle s'appliquer à la ressource de base `resource` (filtres d'utilisateur et de verbe ignorés) ?
function mayMatch(rule: AuditRule, resource: string): boolean {
  if (rule.nonResourceURLs && !rule.resources) return false;
  if (!rule.resources) return true;
  return rule.resources.some((r) => (r.group ?? '') === '' && (!r.resources?.length || r.resources.includes(resource)));
}
const rules = () => (read('audit-policy.yaml').rules ?? []) as AuditRule[];
const firstMatch = (resource: string) => rules().find((r) => mayMatch(r, resource));

test('k3s: options', () => {
  const c = read('config.server.yaml');
  assert.equal(c['secrets-encryption'], true);
  assert.ok(Array.isArray(c.disable) && c.disable.includes('traefik') && c.disable.includes('servicelb'), 'disable');
  assert.equal(c['etcd-snapshot-retention'], 20);
  assert.equal(c['etcd-snapshot-schedule-cron'], '0 */6 * * *');
  assert.equal(c['flannel-backend'], 'wireguard-native');
  assert.equal(c['protect-kernel-defaults'], true);
  assert.ok(!('datastore-endpoint' in c), 'etcd embarqué attendu');
  const args = c['kube-apiserver-arg'] as string[];
  for (const a of ['audit-log-maxage=30', 'audit-policy-file=/etc/rancher/k3s/audit-policy.yaml',
    'admission-control-config-file=/etc/rancher/k3s/admission.yaml']) assert.ok(args.includes(a), a);
  assert.equal(read('config.agent.yaml')['protect-kernel-defaults'], true);
  assert.ok((read('registries.yaml').mirrors ?? null) !== null, 'registries.yaml : mirrors');
});

test('k3s: audit des secrets', () => {
  for (const resource of ['secrets', 'configmaps']) {
    const first = firstMatch(resource);
    assert.equal(first?.level, 'Metadata', `${resource} : première règle applicable`);
    assert.ok(first?.resources?.some((r) => r.resources?.includes(resource)), `${resource} : règle explicite`);
    for (const r of rules().filter((x) => x.resources?.some((g) => g.resources?.includes(resource)))) {
      assert.equal(r.level, 'Metadata', `${resource} : règle explicite au niveau ${r.level}`);
    }
    for (const r of rules().filter((x) => x.level === 'Request' || x.level === 'RequestResponse')) {
      assert.ok(!mayMatch(r, resource), `${resource} : visé par une règle ${r.level}`);
    }
  }
});

test('k3s: exec tracé', () => {
  for (const sub of ['pods/exec', 'pods/attach', 'pods/portforward']) {
    assert.equal(firstMatch(sub)?.level, 'Metadata', sub);
    assert.ok(firstMatch(sub)?.resources?.some((r) => r.resources?.includes(sub)), `${sub} : règle explicite`);
  }
});

test('k3s: admission', () => {
  const a = read('admission.yaml') as { kind: string; plugins: { name: string; configuration: {
    defaults: Record<string, string>; exemptions: { namespaces?: string[]; usernames?: string[]; runtimeClasses?: string[] } } }[] };
  assert.equal(a.kind, 'AdmissionConfiguration');
  const ps = a.plugins.find((p) => p.name === 'PodSecurity');
  assert.ok(ps, 'greffon PodSecurity absent');
  assert.equal(ps.configuration.defaults.enforce, 'baseline');
  const ns = ps.configuration.exemptions.namespaces ?? [];
  assert.deepEqual([...ns].sort(), ['cert-manager', 'cnpg-system', 'kube-system']);
  assert.ok(!ns.some((n) => n.startsWith('aziz-')), 'espace aziz-* exempté');
  assert.deepEqual(ps.configuration.exemptions.usernames ?? [], []);
  assert.deepEqual(ps.configuration.exemptions.runtimeClasses ?? [], []);
});

test("k3s: adresse de l'API", () => {
  const c = read('config.server.yaml');
  assert.ok((c['tls-san'] as string[]).includes('<VIP_API>'), 'tls-san');
  assert.equal(c['cluster-init'], true);
  assert.equal(read('config.agent.yaml').server, 'https://<VIP_API>:6443');
});
