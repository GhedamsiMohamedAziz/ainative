// P5-T030 : flux autorisés (A 5.13, F29 à F33 de C 0.6) et texte des politiques (B.4.2), en données.
// network-policy.test.ts compare le rendu à ces tables ; une tâche de composant ou une brique n'ajoute que des données.

export type FlowId = `F${number}`;
export type Zone = 'app' | 'office' | 'edge' | 'ops' | 'global';

/** A 5.13 et C 0.6 : un flux par ligne, texte de la table. */
export const FLOWS: Record<FlowId, { source: string; destination: string; port: string }> = {
  F01: { source: 'Internet', destination: 'aziz-ingress-controller', port: '80, 443' },
  F02: { source: 'aziz-ingress-controller', destination: 'aziz-api-web, aziz-portal, aziz-opencloud', port: 'http' },
  F03: { source: 'aziz-ingress-controller', destination: 'aziz-keycloak', port: '8080' },
  F04: { source: 'aziz-ingress-controller', destination: 'aziz-collabora', port: '9980' },
  F05: { source: 'aziz-ingress-controller', destination: 'aziz-objectstore', port: '3900' },
  F06: { source: 'aziz-portal', destination: 'aziz-api-web ; aziz-keycloak', port: 'http ; 8080' },
  F07: { source: 'aziz-api-web, aziz-api-worker', destination: 'aziz-pgbouncer, aziz-postgres (primaire)', port: '5432' },
  F08: { source: 'aziz-api-web, aziz-api-worker', destination: 'aziz-keycloak ; aziz-opencloud ; aziz-egress', port: '8080 ; http ; 3128' },
  F09: { source: 'aziz-api-worker', destination: 'aziz-egress-smtp', port: '25' },
  F10: { source: 'aziz-api-parser', destination: 'aziz-pgbouncer ; aziz-opencloud ; aziz-tika', port: '5432 ; http ; 9998' },
  F11: { source: 'aziz-api-migrate', destination: 'aziz-postgres (primaire)', port: '5432' },
  F12: { source: 'aziz-keycloak', destination: 'aziz-postgres (primaire) ; aziz-egress-smtp ; aziz-keycloak', port: '5432 ; 25 ; 7800' },
  F13: { source: 'aziz-keycloak-realm', destination: 'aziz-keycloak', port: '8080' },
  F14: { source: 'aziz-opencloud', destination: "aziz-objectstore ; service interne de l'entrée", port: '3900 ; 443' },
  F15: { source: 'aziz-collabora', destination: "service interne de l'entrée", port: '443' },
  F16: { source: 'aziz-pgbouncer', destination: 'aziz-postgres', port: '5432' },
  F17: { source: 'aziz-postgres', destination: 'aziz-postgres ; aziz-objectstore ; API Kubernetes', port: '5432, 8000 ; 3900 ; 6443' },
  F18: { source: 'opérateur CloudNativePG (cnpg-system)', destination: 'aziz-postgres', port: '8000' },
  F19: { source: 'aziz-objectstore', destination: 'aziz-objectstore', port: '3901' },
  F20: { source: 'aziz-egress', destination: 'Internet (EGRESS_ALLOWED_DOMAINS) ; EGRESS_MODEL_ADDRESS', port: '443 ; port du modèle' },
  F21: { source: 'aziz-egress-smtp', destination: 'SMTP_RELAY_HOST', port: '587' },
  F22: { source: 'aziz-backup-export', destination: 'aziz-postgres (primaire) ; aziz-objectstore', port: '5432 ; 3900' },
  F23: { source: 'aziz-loki', destination: 'aziz-objectstore', port: '3900' },
  F24: { source: 'aziz-prometheus', destination: 'ports de métriques', port: '9187, 9127, 9000, 3903, entrée, egress, 9100, 8080' },
  F25: { source: 'aziz-alloy ; aziz-grafana ; aziz-alertmanager', destination: 'aziz-loki ; aziz-prometheus, aziz-loki ; aziz-egress-smtp', port: '3100 ; 9090, 3100 ; 25' },
  F26: { source: 'tout pod sauf aziz-tika', destination: 'DNS de la grappe', port: '53' },
  F27: { source: 'aziz-router (E3)', destination: 'entrée de chaque cellule', port: '80, 443' },
  F28: { source: 'aziz-api-web, aziz-api-worker (E3)', destination: 'aziz-global-pgbouncer-private', port: '5432' },
  F29: { source: 'aziz-ingress-controller', destination: 'pods de validation ACME', port: '8089' },
  F30: { source: 'aziz-objectstore-buckets', destination: 'aziz-objectstore', port: '3900, 3903' },
  F31: { source: 'aziz-backup-export', destination: 'API Kubernetes (Cluster aziz-postgres, lecture)', port: '6443' },
  F32: { source: 'aziz-opencloud-meta-archive (cas b)', destination: 'aziz-objectstore', port: '3900' },
  F33: { source: 'aziz-loki', destination: 'aziz-alertmanager', port: '9093' },
};

/**
 * Pair d'une règle. `pods` : charges du même espace (`zone` absente) ou d'un autre espace `aziz-*` choisi par sa zone
 * (et sa cellule pour `app` et `office`). `labels` : pods choisis par étiquettes (validation ACME). `vendor` : espace
 * d'éditeur. `ip` : les seuls `ipBlock` admis (B.4.1 point 6).
 */
export type Peer =
  | { pods: string[]; zone?: Zone }
  | { labels: Record<string, string>; zone?: Zone }
  | { vendor: 'kube-system' | 'cnpg-system' | 'cert-manager'; labels?: Record<string, string> }
  | { ip: IpKind };
/** `internet` : 0.0.0.0/0 sans exclusion (entrée) ; `public` : 0.0.0.0/0 sauf `PRIVATE` (sortie) ; `model` :
 *  adresse de `EGRESS_MODEL_ADDRESS` en /32 ; les autres : adresses de nœuds ou d'adresses virtuelles. */
export type IpKind = 'internet' | 'public' | 'model' | 'kubeApi' | 'cellVips' | 'cellNodes' | 'globalPgbouncer';
/** Port du pod : nom (`http`) ou numéro, TCP ; `53/UDP` pour un autre protocole ; `$model` : port de `EGRESS_MODEL_ADDRESS`. */
export type Port = number | string;
export type Pair = {
  peer: Peer; ports: Port[]; flow: FlowId;
  /** Pair admis et exigé seulement si la condition vaut vrai ; sinon interdit (adresse du modèle vide, avant E3). */
  when?: (env: Record<string, string>) => boolean;
  /** Raison pour laquelle le pair est admis mais pas exigé par le test 3. */
  optional?: string;
};
export type Policy = {
  name: string;
  /** `any` : posée dans chaque espace `aziz-*` (B.4.1 conventions 1 et 2). */
  zone: Zone | 'any';
  /** Sélecteur exact de la politique ; par défaut `app.kubernetes.io/name: <name>` (ou un alias d'opérateur). */
  podSelector?: Record<string, unknown>;
  /** Politique sans charge du même nom : présente seulement si la condition vaut vrai. */
  when?: (env: Record<string, string>) => boolean;
  ingress: Pair[];
  egress: Pair[];
};

/** B.4.1 point 7 : plages privées exclues de toute sortie vers Internet. */
export const PRIVATE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', '169.254.0.0/16', '127.0.0.0/8'];
/** B.4.1 point 6 : flux qui seuls admettent un `ipBlock` (avec l'adresse du modèle et l'API Kubernetes). */
export const IPBLOCK_FLOWS: FlowId[] = ['F01', 'F17', 'F20', 'F21', 'F24', 'F25', 'F27', 'F28', 'F31'];
/** B.3.1 : repli si l'opérateur ne recopie pas `app.kubernetes.io/name` sur ses pods. */
export const ALIASES: Record<string, Record<string, string>> = {
  'aziz-postgres': { 'cnpg.io/cluster': 'aziz-postgres' },
  'aziz-pgbouncer': { 'cnpg.io/poolerName': 'aziz-pgbouncer' },
};
export const ACME_SOLVER = { 'acme.cert-manager.io/http01-solver': 'true' };

// piggy: forme « zone/nom » lue par une seule fonction ; un pair plus riche s'écrit en objet `Peer`.
const peer = (spec: string | string[]): Peer => {
  const list = Array.isArray(spec) ? spec : [spec];
  const zone = list[0]?.includes('/') ? (list[0].split('/')[0] as Zone) : undefined;
  const pods = list.map((s) => s.replace(/^[a-z]+\//, ''));
  return zone ? { pods, zone } : { pods };
};
const p = (spec: string | string[] | Peer, ports: Port[], flow: FlowId, extra: Partial<Pair> = {}): Pair =>
  ({ peer: typeof spec === 'object' && !Array.isArray(spec) ? spec : peer(spec), ports, flow, ...extra });

const API = { ip: 'kubeApi' } as const;
const KUBE_API_OPTIONAL = "adresses des nœuds serveurs posées par la surcouche, forme à confirmer à l'installation (B.4.2)";
const E3 = (env: Record<string, string>) => env.GLOBAL_DB_HOST !== '';
const apiOut = [
  p('aziz-pgbouncer', [5432], 'F07'), p('aziz-postgres', [5432], 'F07'), p('aziz-keycloak', [8080], 'F08'),
  p('aziz-opencloud', ['http'], 'F08'), p('aziz-egress', [3128], 'F08'),
  p({ ip: 'globalPgbouncer' }, [5432], 'F28', { when: E3 }),
];

/** B.4.2, une entrée par ligne, plus F29 à F33 (C 0.6) et les politiques communes de B.4.1. */
export const POLICIES: Policy[] = [
  { name: 'aziz-common-default-deny', zone: 'any', podSelector: {}, ingress: [], egress: [] },
  {
    name: 'aziz-common-dns', zone: 'any',
    podSelector: { matchExpressions: [{ key: 'app.kubernetes.io/name', operator: 'NotIn', values: ['aziz-tika'] }] },
    ingress: [],
    egress: [p({ vendor: 'kube-system', labels: { 'k8s-app': 'kube-dns' } }, ['53/UDP', 53], 'F26')],
  },
  // Zone app (<ns>).
  {
    name: 'aziz-api-web', zone: 'app',
    ingress: [p('edge/aziz-ingress-controller', ['http'], 'F02'), p('aziz-portal', ['http'], 'F06')],
    egress: apiOut,
  },
  { name: 'aziz-api-worker', zone: 'app', ingress: [], egress: [...apiOut, p('aziz-egress-smtp', [2525], 'F09')] },
  {
    name: 'aziz-api-parser', zone: 'app', ingress: [],
    egress: [p('aziz-pgbouncer', [5432], 'F10'), p('aziz-opencloud', ['http'], 'F10'), p('aziz-tika', [9998], 'F10')],
  },
  { name: 'aziz-api-migrate', zone: 'app', ingress: [], egress: [p('aziz-postgres', [5432], 'F11')] },
  {
    name: 'aziz-portal', zone: 'app',
    ingress: [p('edge/aziz-ingress-controller', ['http'], 'F02')],
    egress: [p('aziz-api-web', ['http'], 'F06'), p('aziz-keycloak', [8080], 'F06')],
  },
  {
    name: 'aziz-keycloak', zone: 'app',
    ingress: [
      p('edge/aziz-ingress-controller', [8080], 'F03'), p(['aziz-api-web', 'aziz-api-worker'], [8080], 'F08'),
      p('aziz-portal', [8080], 'F06'), p('aziz-keycloak-realm', [8080], 'F13'), p('aziz-keycloak', [7800], 'F12'),
      p('ops/aziz-prometheus', [9000], 'F24'),
    ],
    egress: [p('aziz-postgres', [5432], 'F12'), p('aziz-egress-smtp', [2525], 'F12'), p('aziz-keycloak', [7800], 'F12')],
  },
  { name: 'aziz-keycloak-realm', zone: 'app', ingress: [], egress: [p('aziz-keycloak', [8080], 'F13')] },
  {
    name: 'aziz-opencloud', zone: 'app',
    ingress: [
      p('edge/aziz-ingress-controller', ['http'], 'F02'), p(['aziz-api-web', 'aziz-api-worker'], ['http'], 'F08'),
      p('aziz-api-parser', ['http'], 'F10'),
    ],
    egress: [p('aziz-objectstore', [3900], 'F14'), p('edge/aziz-ingress-controller', ['https'], 'F14')],
  },
  // Aucune sortie, DNS compris (F26) : aziz-common-dns l'exclut.
  { name: 'aziz-tika', zone: 'app', ingress: [p('aziz-api-parser', [9998], 'F10')], egress: [] },
  {
    name: 'aziz-postgres', zone: 'app',
    ingress: [
      p('aziz-pgbouncer', [5432], 'F16'), p(['aziz-api-web', 'aziz-api-worker'], [5432], 'F07'),
      p('aziz-api-migrate', [5432], 'F11'), p('aziz-keycloak', [5432], 'F12'), p('aziz-backup-export', [5432], 'F22'),
      p('aziz-postgres', [5432, 8000], 'F17'), p({ vendor: 'cnpg-system' }, [8000], 'F18'),
      p('ops/aziz-prometheus', [9187], 'F24'),
    ],
    egress: [
      p('aziz-postgres', [5432, 8000], 'F17'), p('aziz-objectstore', [3900], 'F17'),
      p(API, [6443], 'F17', { optional: KUBE_API_OPTIONAL }),
    ],
  },
  {
    name: 'aziz-pgbouncer', zone: 'app',
    ingress: [p(['aziz-api-web', 'aziz-api-worker'], [5432], 'F07'), p('aziz-api-parser', [5432], 'F10'), p('ops/aziz-prometheus', [9127], 'F24')],
    egress: [p('aziz-postgres', [5432], 'F16')],
  },
  {
    name: 'aziz-objectstore', zone: 'app',
    ingress: [
      p('aziz-opencloud', [3900], 'F14'), p('aziz-postgres', [3900], 'F17'), p('aziz-backup-export', [3900], 'F22'),
      p('aziz-objectstore-buckets', [3900, 3903], 'F30'), p('ops/aziz-loki', [3900], 'F23'),
      p('edge/aziz-ingress-controller', [3900], 'F05'), p('aziz-objectstore', [3901], 'F19'),
      p('aziz-opencloud-meta-archive', [3900], 'F32', { optional: "cas (b) d'OpenCloud seulement (A 5.7)" }),
      p('ops/aziz-prometheus', [3903], 'F24'),
    ],
    egress: [p('aziz-objectstore', [3901], 'F19')],
  },
  { name: 'aziz-objectstore-buckets', zone: 'app', ingress: [], egress: [p('aziz-objectstore', [3900, 3903], 'F30')] },
  {
    name: 'aziz-egress', zone: 'app',
    ingress: [p(['aziz-api-web', 'aziz-api-worker'], [3128], 'F08'), p('ops/aziz-prometheus', ['metrics'], 'F24')],
    egress: [
      p({ ip: 'public' }, [443], 'F20'),
      p({ ip: 'model' }, ['$model'], 'F20', { when: (env) => env.EGRESS_MODEL_ADDRESS !== '' }),
    ],
  },
  {
    name: 'aziz-egress-smtp', zone: 'app',
    ingress: [p('aziz-api-worker', [2525], 'F09'), p('aziz-keycloak', [2525], 'F12'), p('ops/aziz-alertmanager', [2525], 'F25')],
    egress: [p({ ip: 'public' }, [587], 'F21')],
  },
  {
    name: 'aziz-backup-export', zone: 'app', ingress: [],
    egress: [p('aziz-postgres', [5432], 'F22'), p('aziz-objectstore', [3900], 'F22'), p(API, [6443], 'F31', { optional: KUBE_API_OPTIONAL })],
  },
  {
    name: 'aziz-acme-solver', zone: 'app', podSelector: { matchLabels: ACME_SOLVER },
    when: (env) => env.TLS_MODE === 'acme',
    ingress: [p('edge/aziz-ingress-controller', [8089], 'F29')], egress: [],
  },
  { name: 'aziz-opencloud-meta-archive', zone: 'app', ingress: [], egress: [p('aziz-objectstore', [3900], 'F32')] },
  // Zone office (<office>).
  {
    name: 'aziz-collabora', zone: 'office',
    ingress: [p('edge/aziz-ingress-controller', [9980], 'F04')],
    egress: [p('edge/aziz-ingress-controller', ['https'], 'F15')],
  },
  // Zone edge (aziz-ingress).
  {
    name: 'aziz-ingress-controller', zone: 'edge',
    ingress: [
      p({ ip: 'internet' }, [80, 443], 'F01'), p('app/aziz-opencloud', ['https'], 'F14'),
      p('office/aziz-collabora', ['https'], 'F15'), p('ops/aziz-prometheus', ['metrics'], 'F24'),
    ],
    egress: [
      p(['app/aziz-api-web', 'app/aziz-portal', 'app/aziz-opencloud'], ['http'], 'F02'), p('app/aziz-keycloak', [8080], 'F03'),
      p('app/aziz-objectstore', [3900], 'F05'), p('office/aziz-collabora', [9980], 'F04'),
      p({ labels: ACME_SOLVER, zone: 'app' }, [8089], 'F29'),
      p(API, [6443], 'F01', { optional: KUBE_API_OPTIONAL }),
    ],
  },
  // Zone ops (aziz-monitoring).
  {
    name: 'aziz-prometheus', zone: 'ops',
    ingress: [p('aziz-grafana', [9090], 'F25')],
    egress: [
      p('app/aziz-postgres', [9187], 'F24'), p('app/aziz-pgbouncer', [9127], 'F24'), p('app/aziz-keycloak', [9000], 'F24'),
      p('app/aziz-objectstore', [3903], 'F24'), p('edge/aziz-ingress-controller', ['metrics'], 'F24'),
      p('app/aziz-egress', ['metrics'], 'F24'), p('aziz-node-exporter', [9100], 'F24'),
      p('aziz-kube-state-metrics', [8080], 'F24'), p('aziz-alertmanager', [9093], 'F24'),
      p(API, [6443], 'F24', { optional: KUBE_API_OPTIONAL }),
    ],
  },
  {
    name: 'aziz-alertmanager', zone: 'ops',
    ingress: [p('aziz-prometheus', [9093], 'F24'), p('aziz-alertmanager', [9094], 'F25'), p('aziz-loki', [9093], 'F33')],
    egress: [p('aziz-alertmanager', [9094], 'F25'), p('app/aziz-egress-smtp', [2525], 'F25')],
  },
  {
    name: 'aziz-loki', zone: 'ops',
    ingress: [p(['aziz-alloy', 'aziz-grafana'], [3100], 'F25')],
    egress: [p('app/aziz-objectstore', [3900], 'F23'), p('aziz-alertmanager', [9093], 'F33')],
  },
  { name: 'aziz-alloy', zone: 'ops', ingress: [], egress: [p('aziz-loki', [3100], 'F25'), p(API, [6443], 'F25', { optional: KUBE_API_OPTIONAL })] },
  { name: 'aziz-grafana', zone: 'ops', ingress: [], egress: [p('aziz-prometheus', [9090], 'F25'), p('aziz-loki', [3100], 'F25')] },
  {
    name: 'aziz-kube-state-metrics', zone: 'ops',
    ingress: [p('aziz-prometheus', [8080], 'F24')], egress: [p(API, [6443], 'F24', { optional: KUBE_API_OPTIONAL })],
  },
  // Zone global (aziz-global, E3).
  {
    name: 'aziz-router', zone: 'global',
    ingress: [p({ ip: 'internet' }, [80, 443], 'F27')], egress: [p({ ip: 'cellVips' }, [80, 443], 'F27')],
  },
  {
    name: 'aziz-global-pgbouncer', zone: 'global',
    ingress: [p({ ip: 'cellNodes' }, [5432], 'F28')], egress: [p('aziz-global-postgres', [5432], 'F28')],
  },
];
