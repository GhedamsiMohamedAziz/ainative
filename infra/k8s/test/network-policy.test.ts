// P5-T030 : les politiques réseau du rendu comparées à la table des flux (flows.ts : A 5.13, B.4.1, B.4.2, C 0.6),
// charge par charge présente. Une tâche de composant est contrôlée sans changer ce fichier ; une brique ajoute des données.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { readCellEnv } from '../lib/cell-env.js';
import type { KubeObject } from '../lib/kubectl.js';
import { ALIASES, IPBLOCK_FLOWS, POLICIES, PRIVATE, type FlowId, type IpKind, type Pair, type Peer, type Policy, type Port, type Zone } from './flows.js';
import { podTemplates, render, renderAll, type Render } from './renders.js';

type Env = Record<string, string>;
type Labels = Record<string, string>;
type Selector = { matchLabels?: Labels; matchExpressions?: { key: string; operator: string; values?: string[] }[] };
type RawPeer = { podSelector?: Selector; namespaceSelector?: Selector; ipBlock?: { cidr: string; except?: string[] } };
type RawRule = { from?: RawPeer[]; to?: RawPeer[]; ports?: { port?: number | string; protocol?: string; endPort?: number }[] };
type NetPol = KubeObject & { spec: { podSelector?: Selector; policyTypes?: string[]; ingress?: RawRule[]; egress?: RawRule[] } };
/** Pair du rendu, ramené à une forme comparable à `Peer`. */
type RPeer =
  | { t: 'pod'; zone?: Zone; name: string }
  | { t: 'labels'; zone?: Zone; labels: Labels }
  | { t: 'vendor'; ns: string; labels: Labels }
  | { t: 'ip'; cidr: string; except: string[] }
  | { t: 'bad'; why: string };
type Ctx = { cell: string; env: Env; ports: Map<string, Map<string, number>> };
type Dir = 'ingress' | 'egress';

const NAME = 'app.kubernetes.io/name';
const WORKLOADS = new Set(['Deployment', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob', 'Pod', 'Cluster', 'Pooler']);
const ZONE_BY_NS: [RegExp, Zone][] = [[/^aziz-ingress$/, 'edge'], [/^aziz-monitoring$/, 'ops'], [/^aziz-global$/, 'global'],
  [/^aziz-[a-z0-9]+-office$/, 'office'], [/^aziz-[a-z0-9]+$/, 'app']];

const envOf = (cell: string): Env => {
  const r = readCellEnv(cell);
  assert.ok('env' in r, `cells/${cell}/cell.env : ${JSON.stringify(r)}`);
  return r.env;
};
const subset = (a: Labels, b: Labels | undefined) => Object.entries(a).every(([k, v]) => b?.[k] === v);
const isPolicy = (o: KubeObject): o is NetPol => o.kind === 'NetworkPolicy';

/** Zone d'un espace : étiquette `aziz.io/zone` de l'objet `Namespace` du rendu, sinon d'après son nom (B.3.1). */
function zoneOf(r: Render, ns: string | undefined): Zone | undefined {
  const o = r.objects.find((x) => x.kind === 'Namespace' && x.metadata.name === ns) as { metadata: { labels?: Labels } } | undefined;
  return (o?.metadata.labels?.['aziz.io/zone'] as Zone | undefined) ?? ZONE_BY_NS.find(([re]) => re.test(ns ?? ''))?.[1];
}

/** Noms de charge choisis par un sélecteur (étiquette de nom, alias d'opérateur, ou `In`) ; `undefined` si aucun. */
function selectorNames(sel: Selector | undefined): string[] | undefined {
  const ml = sel?.matchLabels;
  if (ml?.[NAME]) return [ml[NAME]];
  const alias = Object.entries(ALIASES).find(([, labels]) => subset(labels, ml));
  if (alias) return [alias[0]];
  const inExpr = sel?.matchExpressions?.find((e) => e.key === NAME && e.operator === 'In');
  return inExpr?.values?.length ? inExpr.values : undefined;
}

function matchSelector(sel: Selector, labels: Labels): boolean {
  return subset(sel.matchLabels ?? {}, labels) && (sel.matchExpressions ?? []).every((e) => {
    const v = labels[e.key];
    if (e.operator === 'In') return v !== undefined && (e.values ?? []).includes(v);
    if (e.operator === 'NotIn') return v === undefined || !(e.values ?? []).includes(v);
    return e.operator === 'Exists' ? v !== undefined : v === undefined;
  });
}

/** B.4.1 point 4 : forme d'un pair du rendu. */
function readPeer(raw: RawPeer, cell: string): RPeer[] {
  if (raw.ipBlock) return raw.podSelector || raw.namespaceSelector ? [{ t: 'bad', why: 'ipBlock mêlé à un sélecteur' }]
    : [{ t: 'ip', cidr: raw.ipBlock.cidr, except: raw.ipBlock.except ?? [] }];
  const nsl = raw.namespaceSelector?.matchLabels ?? {};
  const names = selectorNames(raw.podSelector);
  const podLabels = raw.podSelector?.matchLabels ?? {};
  if (raw.namespaceSelector) {
    const vendor = nsl['kubernetes.io/metadata.name'];
    if (vendor) return [{ t: 'vendor', ns: vendor, labels: podLabels }];
    const zone = nsl['aziz.io/zone'] as Zone | undefined;
    if (!zone) return [{ t: 'bad', why: 'espace choisi sans aziz.io/zone' }];
    if ((zone === 'app' || zone === 'office') && nsl['aziz.io/cell'] !== cell) return [{ t: 'bad', why: `zone ${zone} sans aziz.io/cell=${cell}` }];
    if (!raw.podSelector) return [{ t: 'bad', why: `tous les pods de la zone ${zone}` }];
    return names ? names.map((name) => ({ t: 'pod', zone, name })) : [{ t: 'labels', zone, labels: podLabels }];
  }
  if (!raw.podSelector) return [{ t: 'bad', why: 'pair vide' }];
  return names ? names.map((name) => ({ t: 'pod', name })) : [{ t: 'labels', labels: podLabels }];
}

const ip4 = (a: string) => a.split('.').reduce((n, x) => n * 256 + Number(x), 0);
function inCidr(cidr: string, outer: string): boolean {
  const [a = '', p = '32'] = cidr.split('/');
  const [b = '', q = '32'] = outer.split('/');
  const size = 2 ** (32 - Number(q));
  return Number(p) >= Number(q) && Math.floor(ip4(a) / size) === Math.floor(ip4(b) / size);
}
/** Catégories de B.4.1 point 6 auxquelles un `ipBlock` du rendu peut appartenir. */
function ipKinds(rp: { cidr: string; except: string[] }, env: Env): IpKind[] {
  if (rp.cidr === '0.0.0.0/0') {
    if (rp.except.length === 0) return ['internet'];
    return [...rp.except].sort().join() === [...PRIVATE].sort().join() ? ['public'] : [];
  }
  if (rp.except.length > 0) return [];
  const kinds: IpKind[] = [];
  const model = env.EGRESS_MODEL_ADDRESS ?? '';
  if (model && rp.cidr === `${model.split(':')[0]}/32`) kinds.push('model');
  const prefix = Number(rp.cidr.split('/')[1]);
  // piggy: adresses de nœuds et d'adresses virtuelles inconnues hors grappe (B.4.2) ; seule la largeur est bornée.
  if (prefix === 32) kinds.push('kubeApi', 'cellNodes', 'cellVips', 'globalPgbouncer');
  else if (prefix >= 24 && PRIVATE.some((r) => inCidr(rp.cidr, r))) kinds.push('kubeApi', 'cellNodes');
  return kinds;
}

function peerMatches(peer: Peer, rp: RPeer, env: Env): boolean {
  if ('pods' in peer) return rp.t === 'pod' && rp.zone === peer.zone && peer.pods.includes(rp.name);
  if ('vendor' in peer) return rp.t === 'vendor' && rp.ns === peer.vendor && subset(peer.labels ?? {}, rp.labels);
  if ('labels' in peer) return rp.t === 'labels' && rp.zone === peer.zone && subset(peer.labels, rp.labels);
  return rp.t === 'ip' && ipKinds(rp, env).includes(peer.ip);
}

/** B.4.1 point 5 : port de la table (nom ou numéro) contre port du rendu, résolu par les ports nommés de la cible. */
function portMatches(want: Port, got: { port?: number | string; protocol?: string }, targets: string[], ctx: Ctx): boolean {
  let w: number | string = want;
  let proto = 'TCP';
  if (typeof want === 'string' && want.includes('/')) [w, proto] = [Number(want.split('/')[0]), want.split('/')[1] ?? 'TCP'];
  if (want === '$model') w = Number(ctx.env.EGRESS_MODEL_ADDRESS?.split(':')[1]);
  if ((got.protocol ?? 'TCP') !== proto || got.port === undefined) return false;
  if (got.port === w) return true;
  const named = (name: string) => targets.map((t) => ctx.ports.get(t)?.get(name));
  if (typeof got.port === 'string' && typeof w === 'number') return named(got.port).includes(w);
  if (typeof got.port === 'number' && typeof w === 'string') return named(w).includes(got.port);
  return false;
}

const enabled = (x: { when?: (env: Env) => boolean }, env: Env) => !x.when || x.when(env);
const describe = (rp: RPeer) => rp.t === 'pod' ? `${rp.zone ? `${rp.zone}/` : ''}${rp.name}` : rp.t === 'labels' ? `pods ${JSON.stringify(rp.labels)}`
  : rp.t === 'vendor' ? `${rp.ns} ${JSON.stringify(rp.labels)}` : rp.t === 'ip' ? `ipBlock ${rp.cidr}${rp.except.length ? ' except …' : ''}` : rp.why;
const targetsOf = (entry: Policy, pair: Pair, dir: Dir) => dir === 'ingress' ? [entry.name] : 'pods' in pair.peer ? pair.peer.pods : [];

/** Ports nommés des conteneurs de chaque charge du rendu de la cellule. */
function portsOf(renders: Render[]): Map<string, Map<string, number>> {
  const map = new Map<string, Map<string, number>>();
  for (const o of renders.flatMap((r) => r.objects)) {
    for (const t of podTemplates(o) as { metadata?: { labels?: Labels }; spec?: { containers?: { ports?: { name?: string; containerPort: number }[] }[] } }[]) {
      const name = t.metadata?.labels?.[NAME] ?? o.metadata.name;
      const ports = map.get(name) ?? new Map<string, number>();
      for (const p of (t.spec?.containers ?? []).flatMap((c) => c.ports ?? [])) if (p.name) ports.set(p.name, p.containerPort);
      map.set(name, ports);
    }
  }
  return map;
}

/** Charges du rendu soumises aux politiques (B.4.1 point 3) : espaces `aziz-*`, hors réseau de l'hôte (point 8). */
function workloads(r: Render): { name: string; ns: string }[] {
  return r.objects.filter((o) => WORKLOADS.has(o.kind) && o.metadata.namespace?.startsWith('aziz-')).flatMap((o) => {
    const tpl = podTemplates(o) as { metadata?: { labels?: Labels }; spec?: { hostNetwork?: boolean } }[];
    if (tpl.some((t) => t.spec?.hostNetwork) || (o.kind === 'Pod' && (o.spec as { hostNetwork?: boolean }).hostNetwork)) return [];
    return [{ name: tpl[0]?.metadata?.labels?.[NAME] ?? o.metadata.name, ns: o.metadata.namespace ?? '' }];
  });
}

/** Test 2 : tout pair et tout port du rendu ont leur ligne dans `POLICIES`. */
function outOfTable(r: Render, ctx: Ctx): string[] {
  const errors: string[] = [];
  for (const np of r.objects.filter(isPolicy)) {
    const where = `${r.dir} : ${np.metadata.namespace}/${np.metadata.name}`;
    const entry = POLICIES.find((e) => e.name === np.metadata.name);
    if (!entry) { errors.push(`${where} : politique hors table`); continue; }
    const zone = zoneOf(r, np.metadata.namespace);
    if (entry.zone !== 'any' && entry.zone !== zone) errors.push(`${where} : zone ${zone}, attendue ${entry.zone}`);
    if (!enabled(entry, ctx.env)) errors.push(`${where} : politique interdite par cell.env`);
    const sel = np.spec.podSelector ?? {};
    const selOk = entry.podSelector ? isDeepStrictEqual(sel, entry.podSelector) : isDeepStrictEqual(selectorNames(sel), [entry.name]);
    if (!selOk) errors.push(`${where} : podSelector ${JSON.stringify(sel)}`);
    for (const dir of ['ingress', 'egress'] as const) {
      for (const rule of np.spec[dir] ?? []) {
        const peers = (dir === 'ingress' ? rule.from : rule.to) ?? [];
        if (peers.length === 0) errors.push(`${where} : ${dir} sans pair (tout pair admis)`);
        if (!rule.ports?.length) errors.push(`${where} : ${dir} sans port (tout port admis)`);
        if (rule.ports?.some((x) => x.endPort !== undefined)) errors.push(`${where} : ${dir} avec endPort`);
        for (const rp of peers.flatMap((x) => readPeer(x, ctx.cell))) {
          for (const port of rule.ports ?? []) {
            const ok = entry[dir].some((pair) => enabled(pair, ctx.env) && peerMatches(pair.peer, rp, ctx.env)
              && pair.ports.some((want) => portMatches(want, port, targetsOf(entry, pair, dir), ctx)));
            if (!ok) errors.push(`${where} : ${dir} ${describe(rp)}:${String(port.port)}/${port.protocol ?? 'TCP'} hors table`);
          }
        }
      }
    }
  }
  return errors;
}

/** Test 3 : chaque pair exigé de la ligne d'une politique rendue est porté (la présence de la politique : test 1). */
function missing(r: Render, ctx: Ctx): string[] {
  const errors: string[] = [];
  const policies = r.objects.filter(isPolicy);
  for (const entry of POLICIES) {
    for (const np of policies.filter((x) => x.metadata.name === entry.name)) {
      for (const dir of ['ingress', 'egress'] as const) {
        const rendered = (np.spec[dir] ?? []).flatMap((rule) => ((dir === 'ingress' ? rule.from : rule.to) ?? [])
          .flatMap((x) => readPeer(x, ctx.cell)).flatMap((rp) => (rule.ports ?? []).map((port) => ({ rp, port }))));
        for (const pair of entry[dir].filter((x) => !x.optional && enabled(x, ctx.env))) {
          const peers: Peer[] = 'pods' in pair.peer ? pair.peer.pods.map((name) => ({ ...pair.peer, pods: [name] })) : [pair.peer];
          for (const peer of peers) {
            for (const want of pair.ports) {
              const ok = rendered.some(({ rp, port }) => peerMatches(peer, rp, ctx.env) && portMatches(want, port, targetsOf(entry, { ...pair, peer }, dir), ctx));
              if (!ok) errors.push(`${r.dir} : ${np.metadata.namespace}/${entry.name} : ${dir} ${JSON.stringify(peer)}:${want} (${pair.flow}) absent`);
            }
          }
        }
      }
    }
  }
  return errors;
}

function ctxOf(cell: string, renders: Render[]): Ctx {
  return { cell, env: envOf(cell), ports: portsOf(renders) };
}
const cellRenders = () => {
  const all = renderAll();
  return [...new Set(all.map((r) => r.cell))].map((cell) => ({ ctx: ctxOf(cell, all.filter((r) => r.cell === cell)), renders: all.filter((r) => r.cell === cell) }));
};

/** Cas négatif (étape 2) : une charge, une règle hors table (`aziz-api-parser` → `aziz-egress`:3128, refusé par s04). */
const fakeNetpol = (): Render => ({ cell: 'e1', overlay: 'app', ...render('test/fakes/netpol') });

test('politiques: une par charge', () => {
  for (const { renders } of cellRenders()) {
    for (const r of renders) {
      assert.equal(r.status, 0, `${r.dir} : ${r.stderr}`);
      for (const w of workloads(r)) {
        assert.ok(r.objects.some((o) => isPolicy(o) && o.metadata.name === w.name && o.metadata.namespace === w.ns),
          `${r.dir} : ${w.ns}/${w.name} sans NetworkPolicy de son nom (B.4.1 point 3)`);
      }
    }
  }
});

test('politiques: aucune règle hors table', () => {
  for (const { ctx, renders } of cellRenders()) for (const r of renders) assert.deepEqual(outOfTable(r, ctx), [], r.dir);
  // Cas négatif gardé : le faux composant se rend, sa seule règle hors table est relevée, ses règles admises passent.
  const fake = fakeNetpol();
  assert.equal(fake.status, 0, fake.stderr);
  const errors = outOfTable(fake, ctxOf('e1', [fake]));
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0] ?? '', /aziz-e1\/aziz-api-parser : egress aziz-egress:3128\/TCP hors table/);
});

test('politiques: chaque ligne portée', () => {
  // Chaque flux F01 à F33 est porté par au moins une ligne (B.4.2) ; chaque ligne cite un flux connu.
  const flows = new Set(POLICIES.flatMap((e) => [...e.ingress, ...e.egress].map((x) => x.flow)));
  for (let n = 1; n <= 33; n++) assert.ok(flows.has(`F${String(n).padStart(2, '0')}` as FlowId), `F${n} sans ligne`);
  for (const { ctx, renders } of cellRenders()) {
    for (const r of renders) {
      // Une charge présente sans politique est relevée par le test 1 ; ici, les pairs de chaque politique rendue.
      assert.deepEqual(missing(r, ctx), [], r.dir);
      for (const w of workloads(r)) {
        assert.ok(POLICIES.some((e) => e.name === w.name), `${r.dir} : charge ${w.name} sans ligne dans POLICIES`);
      }
    }
    // Politique conditionnelle sans charge : présente seulement si sa condition vaut vrai (aziz-acme-solver, TLS_MODE).
    for (const entry of POLICIES.filter((e) => e.when)) {
      if (enabled(entry, ctx.env)) continue;
      for (const r of renders) assert.ok(!r.objects.some((o) => isPolicy(o) && o.metadata.name === entry.name), `${r.dir} : ${entry.name} présente`);
    }
  }
  const fake = fakeNetpol();
  assert.deepEqual(missing(fake, ctxOf('e1', [fake])), [], 'faux composant : pairs exigés de aziz-api-parser');
  // En mémoire : la règle vers aziz-pgbouncer retirée, le pair manquant est relevé.
  const cut = { ...fake, objects: fake.objects.map((o) => isPolicy(o) ? { ...o, spec: { ...o.spec, egress: o.spec.egress?.slice(1) } } : o) };
  assert.match(missing(cut, ctxOf('e1', [cut])).join('\n'), /aziz-api-parser : egress .*aziz-pgbouncer.*:5432 \(F10\) absent/);
});

test('politiques: ipBlock borné', () => {
  for (const e of POLICIES) {
    for (const pair of [...e.ingress, ...e.egress].filter((x) => 'ip' in x.peer)) {
      assert.ok(IPBLOCK_FLOWS.includes(pair.flow), `${e.name} : ipBlock pour ${pair.flow}`);
    }
  }
  for (const { ctx, renders } of cellRenders()) {
    for (const r of renders) {
      for (const np of r.objects.filter(isPolicy)) {
        const entry = POLICIES.find((x) => x.name === np.metadata.name);
        for (const dir of ['ingress', 'egress'] as const) {
          for (const rule of np.spec[dir] ?? []) {
            for (const rp of ((dir === 'ingress' ? rule.from : rule.to) ?? []).flatMap((x) => readPeer(x, ctx.cell)).filter((x) => x.t === 'ip')) {
              const kinds = ipKinds(rp as { cidr: string; except: string[] }, ctx.env);
              const allowed = (entry?.[dir] ?? []).some((pair) => 'ip' in pair.peer && enabled(pair, ctx.env) && kinds.includes(pair.peer.ip));
              assert.ok(allowed, `${r.dir} : ${np.metadata.name} : ${describe(rp)} hors de F01, F20, F21, modèle, API, F27, F28`);
            }
          }
        }
      }
    }
  }
  // En mémoire : une sortie 0.0.0.0/0 sans exclusion du privé n'est jamais admise ; l'exclusion exacte l'est.
  const env = envOf('e1');
  assert.deepEqual(ipKinds({ cidr: '0.0.0.0/0', except: ['10.0.0.0/8'] }, env), []);
  assert.deepEqual(ipKinds({ cidr: '0.0.0.0/0', except: PRIVATE }, env), ['public']);
  assert.deepEqual(ipKinds({ cidr: '10.0.0.0/8', except: [] }, env), []);
});

test('politiques: tika muet', () => {
  const tika = POLICIES.find((e) => e.name === 'aziz-tika');
  assert.deepEqual(tika?.egress, [], 'aziz-tika : aucune sortie dans la table');
  for (const { ctx, renders } of cellRenders()) {
    for (const r of renders.filter((x) => x.overlay === 'app')) {
      const ns = `aziz-${ctx.cell}`;
      const labels = { [NAME]: 'aziz-tika', 'app.kubernetes.io/part-of': 'aziz', 'aziz.io/cell': ctx.cell, 'aziz.io/zone': 'app' };
      const dns = r.objects.find((o) => isPolicy(o) && o.metadata.name === 'aziz-common-dns' && o.metadata.namespace === ns) as NetPol | undefined;
      assert.ok(dns, `${r.dir} : aziz-common-dns absente`);
      assert.equal(matchSelector(dns.spec.podSelector ?? {}, labels), false, `${r.dir} : aziz-common-dns choisit aziz-tika`);
      assert.equal(matchSelector(dns.spec.podSelector ?? {}, { ...labels, [NAME]: 'aziz-api-web' }), true, `${r.dir} : aziz-common-dns`);
      for (const np of r.objects.filter(isPolicy).filter((o) => o.metadata.namespace === ns && (o.spec.egress ?? []).length > 0)) {
        assert.equal(matchSelector(np.spec.podSelector ?? {}, labels), false, `${r.dir} : ${np.metadata.name} donne une sortie à aziz-tika`);
      }
    }
  }
});

/** B.1.6 : hôtes de `aziz-api-ai-endpoints` hors de `EGRESS_ALLOWED_DOMAINS` et de `EGRESS_MODEL_ADDRESS`. */
function badModelHosts(data: Record<string, string>, env: Env): string[] {
  const urls: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string' && /^https?:\/\//.test(v)) urls.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const text of Object.values(data)) {
    try { walk(JSON.parse(text)); } catch { walk(text.match(/https?:\/\/[^\s"',]+/g) ?? []); }
  }
  const domains = (env.EGRESS_ALLOWED_DOMAINS ?? '').split(',').filter(Boolean);
  return urls.filter((raw) => {
    const u = new URL(raw);
    const port = u.port || (u.protocol === 'https:' ? '443' : '80');
    if (env.EGRESS_MODEL_ADDRESS && `${u.hostname}:${port}` === env.EGRESS_MODEL_ADDRESS) return false;
    return !domains.some((d) => (d.startsWith('.') ? u.hostname.endsWith(d) : u.hostname === d));
  });
}

test('politiques: adresses de modèle', () => {
  for (const { ctx, renders } of cellRenders()) {
    for (const r of renders) {
      for (const cm of r.objects.filter((o) => o.kind === 'ConfigMap' && o.metadata.name === 'aziz-api-ai-endpoints')) {
        assert.deepEqual(badModelHosts((cm.data ?? {}) as Record<string, string>, ctx.env), [], `${r.dir} : aziz-api-ai-endpoints`);
      }
    }
  }
  // En mémoire : le repli de B.1.6 passe, un hôte hors liste échoue, un point initial couvre les sous-domaines.
  const env = { ...envOf('e1'), EGRESS_MODEL_ADDRESS: '10.20.0.50:8000', EGRESS_ALLOWED_DOMAINS: '.mistral.ai,api.example.org' };
  const data = { 'endpoints.json': JSON.stringify([
    { endpointId: 'local', baseUrl: 'http://10.20.0.50:8000/v1' },
    { endpointId: 'a', baseUrl: 'https://api.mistral.ai/v1' }, { endpointId: 'b', baseUrl: 'https://api.example.org/v1' },
    { endpointId: 'c', baseUrl: 'https://evil.example.net/v1' }, { endpointId: 'd', baseUrl: 'http://10.20.0.50:9000/v1' },
  ]) };
  assert.deepEqual(badModelHosts(data, env), ['https://evil.example.net/v1', 'http://10.20.0.50:9000/v1']);
});
