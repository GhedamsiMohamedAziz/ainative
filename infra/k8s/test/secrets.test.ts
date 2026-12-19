// P5-T035 : secrets du rendu (A 5.11, B.1.5 tests 1 à 5, B.3.2 colonne « Absents ») ; règle G7 : nos images ne
// reçoivent aucun secret par variable. Contrôle par objet rendu : une tâche de composant n'ajoute qu'une ligne de données.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { KubeObject } from '../lib/kubectl.js';
import { podTemplates, renderAll } from './renders.js';

type Ref = { name?: string; key?: string };
type Env = { name: string; valueFrom?: { secretKeyRef?: Ref; configMapKeyRef?: Ref } };
type Container = { image?: string; env?: Env[]; envFrom?: { secretRef?: Ref; configMapRef?: Ref }[] };
type Items = { items?: { key: string }[] };
type Volume = {
  secret?: { secretName?: string } & Items; configMap?: Ref & Items;
  projected?: { sources?: { secret?: Ref & Items; configMap?: Ref & Items }[] };
};
type Spec = { containers?: Container[]; initContainers?: Container[]; volumes?: Volume[] };
/** Ce qu'une charge reçoit : `var:NOM`, `secret:NOM`, `file:SECRET/FICHIER` (`*` : tous), `configmap:NOM`, `ref:SECRET`. */
type Uses = Map<string, Set<string>>;

const NAME = 'app.kubernetes.io/name';
/** Les cinq images de `Release` (B.1.4), citées `REGISTRY/<nom>@sha256:…`. */
const RELEASE_IMAGE = /\/(api|portal|collabora|egress|ops)@sha256:/;
/** A 5.11 : briques tierces qui ne savent pas lire un secret dans un fichier (`secretKeyRef` admis). */
// Keycloak lit sa base et son compte d'amorçage dans des variables (KC_DB_*, KC_BOOTSTRAP_ADMIN_*), jamais dans un fichier.
// Loki (P5-T045) lit ses clés S3 dans sa configuration, développée depuis des variables (-config.expand-env).
const SECRET_KEY_REF_EXCEPTIONS: string[] = ['aziz-keycloak', 'aziz-loki'];
/** Charges livrées : absentes du rendu de `e1`, le test échoue. */
const REQUIRED = ['aziz-api-web', 'aziz-api-worker', 'aziz-api-parser', 'aziz-api-migrate', 'aziz-portal', 'aziz-keycloak',
  'aziz-keycloak-realm'];
/** B.3.2, colonne « Absents » (et « fichier X seul ») : motifs interdits dans ce que reçoit chaque charge. */
const ABSENT: Record<string, RegExp[]> = {
  'aziz-api-web': [/^secret:aziz-postgres-owner$/, /^var:AZIZ_TIKA_URL$/, /^var:AZIZ_SMTP_URL$/, /^file:aziz-keycloak-clients\/(?!api$)/],
  'aziz-api-worker': [/^secret:aziz-postgres-owner$/, /^var:AZIZ_TIKA_URL$/, /^file:aziz-keycloak-clients\/(?!api$)/],
  'aziz-api-parser': [/^var:AZIZ_EGRESS_PROXY_URL$/, /^secret:aziz-api-master-key$/, /^secret:aziz-postgres-prov$/,
    /^secret:aziz-postgres-owner$/, /^var:AZIZ_DB_GLOBAL_URL_FILE$/, /^var:AZIZ_AUTH_/, /^var:AZIZ_SMTP_URL$/,
    /^configmap:aziz-api-ai-endpoints$/, /^var:AZIZ_AI_ENDPOINTS_FILE$/, /^file:aziz-postgres-app\/(?!uri-cell$)/],
  'aziz-api-migrate': [/^secret:(?!aziz-postgres-owner$)/],
  'aziz-portal': [/^secret:aziz-postgres-/, /^secret:aziz-api-master-key$/, /^var:AZIZ_EGRESS_PROXY_URL$/,
    /^secret:(?!aziz-portal-session$|aziz-keycloak-clients$)/, /^file:aziz-keycloak-clients\/(?!portal$)/],
  'aziz-keycloak-realm': [/^secret:aziz-postgres-/, /^secret:aziz-objectstore-/],
  'aziz-backup-export': [/^secret:aziz-api-master-key$/, /^secret:aziz-objectstore-(?!anchors$)/],
  'aziz-egress': [/^secret:/],
  'aziz-egress-smtp': [/^secret:(?!aziz-egress-smtp$)/],
};

const files = (secret: string, it: Items) => (it.items?.length ? it.items.map((i) => `file:${secret}/${i.key}`) : [`file:${secret}/*`]);

/** Ce que reçoit un gabarit de pod (variables, montages, références). */
function usesOf(spec: Spec): Set<string> {
  const out = new Set<string>();
  for (const c of [...(spec.containers ?? []), ...(spec.initContainers ?? [])]) {
    for (const e of c.env ?? []) {
      out.add(`var:${e.name}`);
      const s = e.valueFrom?.secretKeyRef?.name;
      if (s) [`secret:${s}`, `ref:${s}`, `file:${s}/${e.valueFrom?.secretKeyRef?.key ?? '*'}`].forEach((x) => out.add(x));
      const m = e.valueFrom?.configMapKeyRef?.name;
      if (m) out.add(`configmap:${m}`);
    }
    for (const e of c.envFrom ?? []) {
      if (e.secretRef?.name) [`secret:${e.secretRef.name}`, `ref:${e.secretRef.name}`, `file:${e.secretRef.name}/*`].forEach((x) => out.add(x));
      if (e.configMapRef?.name) out.add(`configmap:${e.configMapRef.name}`);
    }
  }
  for (const v of spec.volumes ?? []) {
    const secrets = [v.secret ? { name: v.secret.secretName, ...v.secret } : undefined, ...(v.projected?.sources ?? []).map((s) => s.secret)];
    for (const s of secrets) if (s?.name) [`secret:${s.name}`, ...files(s.name, s)].forEach((x) => out.add(x));
    for (const m of [v.configMap, ...(v.projected?.sources ?? []).map((s) => s.configMap)]) if (m?.name) out.add(`configmap:${m.name}`);
  }
  return out;
}

function collect(objects: KubeObject[]): Uses {
  const uses: Uses = new Map();
  for (const o of objects) {
    for (const t of podTemplates(o) as { metadata?: { labels?: Record<string, string> }; spec?: Spec }[]) {
      const name = t.metadata?.labels?.[NAME] ?? o.metadata.name;
      const set = uses.get(name) ?? new Set<string>();
      usesOf(t.spec ?? {}).forEach((x) => set.add(x));
      uses.set(name, set);
    }
  }
  return uses;
}

/** Test 6 : chaque charge rendue de la table n'a aucun élément de sa colonne « Absents ». */
function absentErrors(uses: Uses): string[] {
  return [...uses].flatMap(([name, set]) => (ABSENT[name] ?? []).flatMap((re) =>
    [...set].filter((u) => re.test(u)).map((u) => `${name} : ${u} (colonne Absents de B.3.2)`)));
}

const renders = () => renderAll().map((r) => {
  assert.equal(r.status, 0, `${r.dir} : ${r.stderr}`);
  return { r, uses: collect(r.objects) };
});
const app = (cell: string) => renders().find(({ r }) => r.cell === cell && r.overlay === 'app');

test('secrets: charges présentes', () => {
  const e1 = app('e1');
  assert.ok(e1, 'cells/e1/app absent');
  for (const name of REQUIRED) assert.ok(e1.uses.has(name), `${name}: charge absente`);
});

test('secrets: aucune valeur', () => {
  for (const { r } of renders()) {
    for (const o of r.objects.filter((x) => x.kind === 'Secret')) {
      const filled = ['data', 'stringData'].filter((k) => Object.keys((o[k] as object | undefined) ?? {}).length > 0);
      assert.deepEqual(filled, [], `${r.dir} : Secret/${o.metadata.name} porte une valeur`);
    }
  }
});

test('secrets: pas de secretKeyRef', () => {
  for (const { r } of renders()) {
    for (const o of r.objects) {
      for (const t of podTemplates(o) as { spec?: Spec }[]) {
        for (const c of [...(t.spec?.containers ?? []), ...(t.spec?.initContainers ?? [])].filter((x) => RELEASE_IMAGE.test(x.image ?? ''))) {
          const refs = [...usesOf({ containers: [c] })].filter((u) => u.startsWith('ref:'));
          assert.deepEqual(refs, [], `${r.dir} : ${o.kind}/${o.metadata.name} : secret par variable (G7)`);
        }
      }
    }
  }
  // En mémoire : une variable tirée d'un Secret ou un envFrom de Secret sont relevés.
  const c = { image: 'REGISTRY/api@sha256:0', env: [{ name: 'X', valueFrom: { secretKeyRef: { name: 's', key: 'k' } } }], envFrom: [{ secretRef: { name: 't' } }] };
  assert.deepEqual([...usesOf({ containers: [c] })].filter((u) => u.startsWith('ref:')), ['ref:s', 'ref:t']);
});

const mounting = (secret: string) => [...new Set(renders().flatMap(({ uses }) =>
  [...uses].filter(([, set]) => set.has(`secret:${secret}`)).map(([name]) => name)))].sort();

test('secrets: clé maîtresse', () => {
  const found = mounting('aziz-api-master-key');
  for (const name of ['aziz-api-parser', 'aziz-api-migrate', 'aziz-portal']) assert.ok(!found.includes(name), `${name} monte aziz-api-master-key`);
  assert.deepEqual(found, ['aziz-api-web', 'aziz-api-worker']);
});

test('secrets: propriétaire', () => {
  assert.deepEqual(mounting('aziz-postgres-owner'), ['aziz-api-migrate']);
});

test('secrets: parser sans sortie', () => {
  for (const { r, uses } of renders()) {
    const parser = uses.get('aziz-api-parser');
    if (!parser) continue;
    for (const u of ['var:AZIZ_EGRESS_PROXY_URL', 'configmap:aziz-api-ai-endpoints', 'var:AZIZ_AI_ENDPOINTS_FILE']) {
      assert.ok(!parser.has(u), `${r.dir} : aziz-api-parser reçoit ${u}`);
    }
  }
});

test('secrets: colonne Absents', () => {
  for (const { r, uses } of renders()) assert.deepEqual(absentErrors(uses), [], r.dir);
  // En mémoire : un fichier de trop, une variable interdite, un autre secret pour la migration sont relevés.
  const bad: Uses = new Map([
    ['aziz-api-parser', new Set(['file:aziz-postgres-app/uri-cell', 'file:aziz-postgres-app/password', 'var:AZIZ_AUTH_ISSUER'])],
    ['aziz-api-migrate', new Set(['secret:aziz-postgres-owner', 'secret:aziz-postgres-app'])],
    ['aziz-portal', new Set(['secret:aziz-portal-session', 'file:aziz-keycloak-clients/portal'])],
  ]);
  assert.deepEqual(absentErrors(bad).map((e) => e.split(' (')[0]), [
    'aziz-api-parser : var:AZIZ_AUTH_ISSUER', 'aziz-api-parser : file:aziz-postgres-app/password',
    'aziz-api-migrate : secret:aziz-postgres-app',
  ]);
  // Un volume de Secret sans `items` monte tous ses fichiers.
  assert.deepEqual([...usesOf({ volumes: [{ secret: { secretName: 'aziz-keycloak-clients' } }] })],
    ['secret:aziz-keycloak-clients', 'file:aziz-keycloak-clients/*']);
});

test('secrets: exceptions de briques', () => {
  for (const { r, uses } of renders()) {
    for (const [name, set] of uses) {
      if ([...set].some((u) => u.startsWith('ref:'))) assert.ok(SECRET_KEY_REF_EXCEPTIONS.includes(name), `${r.dir} : ${name} : secretKeyRef hors exceptions (A 5.11)`);
    }
  }
});
