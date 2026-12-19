// P5-T031 : gabarit de sécurité de pod (A 5.3) sur tout pod du rendu, écarts annotés et bornés par le registre
// docs/security/pod-security-exceptions.md (B.3.5). Contrôle par objet rendu : une tâche de composant n'ajoute rien ici.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { KubeObject } from '../lib/kubectl.js';
import { podTemplates, render, renderAll, type Render } from './renders.js';

type Labels = Record<string, string>;
type Sc = {
  runAsNonRoot?: boolean; runAsUser?: number; seccompProfile?: { type?: string }; allowPrivilegeEscalation?: boolean;
  privileged?: boolean; readOnlyRootFilesystem?: boolean; capabilities?: { add?: string[]; drop?: string[] };
};
type Container = {
  name: string; securityContext?: Sc; ports?: { hostPort?: number }[];
  resources?: { requests?: Labels; limits?: Labels }; volumeMounts?: { name: string; mountPath: string; readOnly?: boolean }[];
};
type PodSpec = {
  automountServiceAccountToken?: boolean; hostNetwork?: boolean; hostPID?: boolean; hostIPC?: boolean; securityContext?: Sc;
  containers?: Container[]; initContainers?: Container[];
  volumes?: { name: string; hostPath?: { path: string }; emptyDir?: { sizeLimit?: string } }[];
};
type Template = { metadata?: { labels?: Labels; annotations?: Labels }; spec?: PodSpec };
type Pod = { name: string; ns: string; where: string; annotation: string | undefined; spec: PodSpec };
type Deviation = { field: string; value: string };
type Row = { id: string; charges: string[]; ns: string; fields: { field: string; values: string[] }[]; revue: string; reserved: boolean };

const ANNOTATION = 'aziz.io/pod-security-exception';
const REGISTER = new URL('../../../docs/security/pod-security-exceptions.md', import.meta.url);
/** Champs qu'une ligne du registre peut ouvrir ; tout autre écart n'est jamais admis. */
const FIELDS = ['automountServiceAccountToken', 'hostPort', 'securityContext.capabilities.add', 'readOnlyRootFilesystem', 'hostPath', 'hostNetwork'];
/** Écarts qui exigent un profil plus large que `restricted` (A 5.2) : réservés à Alloy et node-exporter dans aziz-monitoring. */
const PRIVILEGED = new Set(['hostNetwork', 'hostPID', 'hostIPC', 'hostPath', 'hostPort', 'privileged', 'securityContext.capabilities.add',
  'allowPrivilegeEscalation', 'runAsNonRoot', 'runAsUser', 'seccompProfile']);
/** A 5.3 : `/tmp` plus grand pour trois charges. */
const TMP: Record<string, string> = { 'aziz-api-parser': '2Gi', 'aziz-tika': '1Gi', 'aziz-api-worker': '1Gi' };

const strip = (s: string) => s.trim().replace(/^`|`$/g, '').trim();
/** B.3.5 : lignes `| PSE-nn | charge | champ | valeur | raison | source | compensation | revue |`. */
function readRegister(markdown = readFileSync(REGISTER, 'utf8')): Row[] {
  return markdown.split('\n').filter((l) => /^\|\s*PSE-/.test(l)).map((line) => {
    const c = line.split('|').slice(1, -1).map((x) => x.trim());
    const [id = '', charge = '', champ = '', valeur = '', , , , revue = ''] = c;
    const ns = /\(`([^`]+)`\)/.exec(charge)?.[1] ?? '';
    const charges = [...charge.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '').filter((x) => x !== ns);
    const values = valeur.split(';').map((v) => strip(v).split(',').map(strip).filter(Boolean));
    return {
      id: strip(id), charges, ns, revue: /\d{4}-\d{2}-\d{2}/.exec(revue)?.[0] ?? '', reserved: line.includes('réservée'),
      fields: champ.split(';').map((f, i) => ({ field: strip(f), values: values[i] ?? [] })),
    };
  });
}

/** Pods d'un rendu soumis au gabarit : espaces `aziz-*`, et toute charge annotée (kube-vip dans `kube-system`). */
function pods(r: Render): Pod[] {
  return r.objects.flatMap((o: KubeObject) => (podTemplates(o) as Template[]).map((t) => {
    const meta = o.metadata as { namespace?: string; annotations?: Labels };
    const annotation = meta.annotations?.[ANNOTATION] ?? t.metadata?.annotations?.[ANNOTATION];
    const name = t.metadata?.labels?.['app.kubernetes.io/name'] ?? o.metadata.name;
    return { name, ns: meta.namespace ?? '', where: `${r.dir} : ${o.kind}/${o.metadata.name}`, annotation,
      spec: (o.kind === 'Pod' ? (o.spec as PodSpec) : t.spec) ?? {} };
  })).filter((p) => p.ns.startsWith('aziz-') || p.annotation !== undefined);
}

/** Écarts au gabarit de A 5.3 (hors `/tmp`, contrôlé par le test 5). */
function deviations(spec: PodSpec): Deviation[] {
  const out: Deviation[] = [];
  const add = (field: string, value: string) => out.push({ field, value });
  if (spec.automountServiceAccountToken !== false) add('automountServiceAccountToken', 'true');
  for (const f of ['hostNetwork', 'hostPID', 'hostIPC'] as const) if (spec[f]) add(f, 'true');
  const psc = spec.securityContext ?? {};
  if (psc.runAsNonRoot !== true) add('runAsNonRoot', String(psc.runAsNonRoot ?? 'absent'));
  if (psc.runAsUser === 0) add('runAsUser', '0');
  if (psc.seccompProfile?.type !== 'RuntimeDefault') add('seccompProfile', psc.seccompProfile?.type ?? 'absent');
  const containers = [...(spec.containers ?? []), ...(spec.initContainers ?? [])];
  for (const c of containers) {
    const sc = c.securityContext ?? {};
    if (sc.runAsNonRoot === false) add('runAsNonRoot', 'false');
    if (sc.runAsUser === 0) add('runAsUser', '0');
    if (sc.seccompProfile && sc.seccompProfile.type !== 'RuntimeDefault') add('seccompProfile', sc.seccompProfile.type ?? 'absent');
    if (sc.allowPrivilegeEscalation !== false) add('allowPrivilegeEscalation', 'true');
    if (sc.privileged) add('privileged', 'true');
    if (sc.readOnlyRootFilesystem !== true) add('readOnlyRootFilesystem', 'false');
    if (!(sc.capabilities?.drop ?? []).includes('ALL')) add('capabilities.drop', 'sans ALL');
    for (const cap of sc.capabilities?.add ?? []) add('securityContext.capabilities.add', cap);
    for (const p of c.ports ?? []) if (p.hostPort !== undefined) add('hostPort', String(p.hostPort));
    for (const k of ['requests', 'limits'] as const) for (const r of ['cpu', 'memory']) if (!c.resources?.[k]?.[r]) add('resources', `${c.name} ${k}.${r}`);
  }
  for (const v of spec.volumes ?? []) {
    if (!v.hostPath) continue;
    const mounts = containers.flatMap((c) => c.volumeMounts ?? []).filter((m) => m.name === v.name);
    add('hostPath', mounts.every((m) => m.readOnly === true) ? v.hostPath.path : `${v.hostPath.path} (écriture)`);
  }
  return out;
}

/** Tests 1 à 3 : tout écart porte l'annotation d'une ligne qui cite la charge, son espace et une valeur au moins aussi large. */
function violations(list: Pod[], rows: Row[], cell: string): string[] {
  const errors: string[] = [];
  for (const p of list) {
    const ids = (p.annotation ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const cited = ids.map((id) => rows.find((r) => r.id === id));
    ids.forEach((id, i) => {
      const row = cited[i];
      if (!row) errors.push(`${p.where} : ${id} absente du registre`);
      else if (!row.charges.includes(p.name) || row.ns.replace('<cellId>', cell) !== p.ns) errors.push(`${p.where} : ${id} ne cite pas ${p.name} (${p.ns})`);
    });
    for (const d of deviations(p.spec)) {
      const rows2 = cited.filter((r): r is Row => !!r).filter((r) => r.fields.some((f) => f.field === d.field));
      if (ids.length === 0) errors.push(`${p.where} : ${d.field}=${d.value} sans annotation ${ANNOTATION}`);
      else if (rows2.length === 0) errors.push(`${p.where} : ${d.field}=${d.value} hors des lignes ${ids.join(', ')}`);
      else if (!rows2.some((r) => r.fields.some((f) => f.field === d.field && f.values.includes(d.value)))) {
        errors.push(`${p.where} : ${d.field}=${d.value} plus large que ${rows2.map((r) => r.id).join(', ')}`);
      }
    }
  }
  return errors;
}

const QTY: Record<string, number> = { Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, k: 1e3, M: 1e6, G: 1e9, '': 1 };
const bytes = (q: string) => { const m = /^(\d+(?:\.\d+)?)([KMG]i|[kMG])?$/.exec(q); return m ? Number(m[1]) * (QTY[m[2] ?? ''] ?? NaN) : NaN; };
/** Test 5 : chaque conteneur monte `/tmp` en `emptyDir` borné (A 5.3). */
function tmpErrors(list: Pod[]): string[] {
  const errors: string[] = [];
  for (const p of list) {
    const max = TMP[p.name] ?? '256Mi';
    for (const c of p.spec.containers ?? []) {
      const mount = c.volumeMounts?.find((m) => m.mountPath === '/tmp');
      const vol = p.spec.volumes?.find((v) => v.name === mount?.name);
      const size = vol?.emptyDir?.sizeLimit;
      if (!size || !(bytes(size) <= bytes(max))) errors.push(`${p.where} : ${c.name} : /tmp ${size ?? 'absent'} (attendu emptyDir ≤ ${max})`);
    }
  }
  return errors;
}

/** Test 6 : dans aziz-monitoring, seuls Alloy et node-exporter ont des écarts de profil `privileged`. */
function privilegedErrors(list: Pod[]): string[] {
  return list.filter((p) => p.ns === 'aziz-monitoring' && !['aziz-alloy', 'aziz-node-exporter'].includes(p.name))
    .flatMap((p) => deviations(p.spec).filter((d) => PRIVILEGED.has(d.field)).map((d) => `${p.where} : ${p.name} : ${d.field}=${d.value} hors d'Alloy et node-exporter`));
}

/** Test 4 : ligne trop ancienne (plus de 12 mois) ou sans charge rendue (hors lignes réservées). */
function staleRows(rows: Row[], names: Set<string>, today: Date): string[] {
  const limit = new Date(today);
  limit.setUTCFullYear(limit.getUTCFullYear() - 1);
  return rows.flatMap((r) => [
    ...(!r.revue || new Date(`${r.revue}T00:00:00Z`) < limit ? [`${r.id} : revue ${r.revue || 'absente'} de plus de 12 mois`] : []),
    ...(!r.reserved && !r.charges.some((c) => names.has(c)) ? [`${r.id} : aucune charge du rendu (${r.charges.join(', ')})`] : []),
  ]);
}

const fakePodsec = (): Render => ({ cell: 'e1', overlay: 'app', ...render('test/fakes/podsec') });
const clone = <T>(x: T): T => structuredClone(x);
const cellOf = (r: Render) => r.cell;

test('pods: gabarit', () => {
  const rows = readRegister();
  for (const r of renderAll()) {
    assert.equal(r.status, 0, `${r.dir} : ${r.stderr}`);
    assert.deepEqual(violations(pods(r), rows, cellOf(r)), [], r.dir);
  }
  // En mémoire : un pod conforme passe ; chaque champ du gabarit retiré est relevé.
  const [ok] = pods(fakePodsec()).filter((p) => p.name === 'aziz-api-web');
  assert.ok(ok, 'faux composant : aziz-api-web absent');
  assert.deepEqual(violations([ok], rows, 'e1'), []);
  const bad = clone(ok);
  delete bad.spec.automountServiceAccountToken;
  delete bad.spec.securityContext?.seccompProfile;
  const c = bad.spec.containers?.[0];
  assert.ok(c?.securityContext && c.resources);
  delete c.securityContext.allowPrivilegeEscalation;
  c.securityContext.capabilities = {};
  delete c.resources.limits;
  const fields = violations([bad], rows, 'e1').map((e) => e.split(' : ').at(-1)?.split('=')[0]);
  assert.deepEqual(fields, ['automountServiceAccountToken', 'seccompProfile', 'allowPrivilegeEscalation', 'capabilities.drop', 'resources', 'resources']);
});

test('pods: écart annoté', () => {
  const fake = fakePodsec();
  assert.equal(fake.status, 0, fake.stderr);
  const errors = violations(pods(fake), readRegister(), 'e1');
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0] ?? '', /Deployment\/aziz-tika : readOnlyRootFilesystem=false sans annotation aziz\.io\/pod-security-exception/);
});

test('pods: écart borné', () => {
  const rows = readRegister();
  const [base] = pods(fakePodsec()).filter((p) => p.name === 'aziz-api-web');
  assert.ok(base);
  // Contrôleur d'entrée annoté PSE-01 : hostPort 443 admis, 8443 plus large ; une ligne qui ne le cite pas est refusée.
  const ingress = { ...clone(base), name: 'aziz-ingress-controller', ns: 'aziz-ingress', annotation: 'PSE-01' };
  ingress.spec.automountServiceAccountToken = true;
  ingress.spec.containers?.[0]?.ports?.push({ hostPort: 443 });
  assert.deepEqual(violations([ingress], rows, 'e1'), []);
  ingress.spec.containers?.[0]?.ports?.push({ hostPort: 8443 });
  assert.deepEqual(violations([ingress], rows, 'e1').map((e) => e.split(' : ').at(-1)), ['hostPort=8443 plus large que PSE-01']);
  assert.match(violations([{ ...ingress, annotation: 'PSE-09' }], rows, 'e1').join('\n'), /PSE-09 ne cite pas aziz-ingress-controller/);
  // Alloy annoté PSE-03 : volume de l'hôte en lecture admis, le même en écriture ne l'est pas.
  const alloy = { ...clone(base), name: 'aziz-alloy', ns: 'aziz-monitoring', annotation: 'PSE-03' };
  const path = rows.find((r) => r.id === 'PSE-03')?.fields.find((f) => f.field === 'hostPath')?.values[0] ?? '';
  alloy.spec.volumes?.push({ name: 'logs', hostPath: { path } });
  alloy.spec.containers?.[0]?.volumeMounts?.push({ name: 'logs', mountPath: '/logs', readOnly: true });
  assert.deepEqual(violations([alloy], rows, 'e1'), []);
  const mount = alloy.spec.containers?.[0]?.volumeMounts?.at(-1);
  assert.ok(mount);
  mount.readOnly = false;
  assert.deepEqual(violations([alloy], rows, 'e1').map((e) => e.split(' : ').at(-1)), [`hostPath=${path} (écriture) plus large que PSE-03`]);
  // Un écart que la ligne n'ouvre pas (capacité ajoutée sous PSE-03) est refusé.
  mount.readOnly = true;
  const caps = alloy.spec.containers?.[0]?.securityContext?.capabilities;
  assert.ok(caps);
  caps.add = ['SYS_ADMIN'];
  assert.deepEqual(violations([alloy], rows, 'e1').map((e) => e.split(' : ').at(-1)), ['securityContext.capabilities.add=SYS_ADMIN hors des lignes PSE-03']);
});

test('pods: registre vivant', () => {
  const rows = readRegister();
  // B.3.5 : PSE-01 à PSE-09, identifiants uniques, champs connus, une valeur par champ, colonnes remplies.
  assert.deepEqual(rows.map((r) => r.id), Array.from({ length: 9 }, (_, i) => `PSE-0${i + 1}`));
  for (const r of rows) {
    assert.ok(r.charges.length > 0 && r.ns, `${r.id} : charge et espace`);
    for (const f of r.fields) assert.ok(FIELDS.includes(f.field) && f.values.length > 0, `${r.id} : ${f.field}`);
  }
  const names = new Set(renderAll().flatMap((r) => [...pods(r).map((p) => p.name), ...r.objects.map((o) => o.metadata.name)]));
  assert.deepEqual(staleRows(rows, names, new Date()), []);
  // En mémoire : une revue de plus de 12 mois échoue ; une ligne non réservée sans charge rendue échoue.
  const [first] = rows;
  assert.ok(first);
  assert.match(staleRows([{ ...first, revue: '2025-01-01' }], names, new Date('2026-12-19T00:00:00Z')).join(), /revue 2025-01-01/);
  assert.match(staleRows([{ ...first, reserved: false, charges: ['aziz-absente'] }], names, new Date()).join(), /aucune charge du rendu/);
});

test('pods: tmp', () => {
  for (const r of renderAll()) assert.deepEqual(tmpErrors(pods(r)), [], r.dir);
  const list = pods(fakePodsec());
  assert.deepEqual(tmpErrors(list), []);
  const [web] = list.filter((p) => p.name === 'aziz-api-web').map(clone);
  assert.ok(web);
  const vol = web.spec.volumes?.find((v) => v.name === 'tmp');
  assert.ok(vol?.emptyDir);
  vol.emptyDir.sizeLimit = '1Gi';
  assert.equal(tmpErrors([web]).length, 1, 'aziz-api-web : /tmp de 1 Gi refusé');
  assert.deepEqual(tmpErrors([{ ...web, name: 'aziz-api-worker' }]), [], 'aziz-api-worker : 1 Gi admis');
  assert.equal(tmpErrors([{ ...web, name: 'aziz-api-worker', spec: { ...web.spec, volumes: [] } }]).length, 1, 'sans /tmp');
});

test('pods: privileged limité', () => {
  for (const r of renderAll()) assert.deepEqual(privilegedErrors(pods(r)), [], r.dir);
  const [base] = pods(fakePodsec()).filter((p) => p.name === 'aziz-api-web');
  assert.ok(base);
  const withHost = (name: string) => {
    const p = { ...clone(base), name, ns: 'aziz-monitoring' };
    p.spec.volumes?.push({ name: 'proc', hostPath: { path: '/proc' } });
    return p;
  };
  assert.deepEqual(privilegedErrors([withHost('aziz-node-exporter'), withHost('aziz-alloy')]), []);
  assert.match(privilegedErrors([withHost('aziz-prometheus')]).join(), /aziz-prometheus : hostPath=\/proc hors d'Alloy/);
});
