// Cible de la campagne de sécurité (P5-T016, A 7.5) : `target()`, pod sonde (B.4.3), lecture de Loki.
// Toute partie qui exige une grappe lève `cible absente` sans AZIZ_SECURITY_TARGET (C 0.5).
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

export type Target = 'k3d' | 'recette';
type Env = Record<string, string | undefined>;

/** `k3d`, `recette`, ou `null` si la variable est absente ou vide ; toute autre valeur est une erreur. */
export function target(env: Env = process.env): Target | null {
  const v = env['AZIZ_SECURITY_TARGET'];
  if (v === undefined || v === '') return null;
  if (v === 'k3d' || v === 'recette') return v;
  throw new Error(`AZIZ_SECURITY_TARGET invalide : ${JSON.stringify(v)} (k3d ou recette)`);
}

function requireTarget(env: Env): Target {
  const t = target(env);
  if (!t) throw new Error('cible absente');
  return t;
}

export type Run = { code: number; stdout: string; stderr: string };

/** `kubectl` du PATH sur la grappe de KUBECONFIG : code de sortie et sorties rendus, jamais écrits dans un journal. */
export function kube(args: string[], input = ''): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = execFile('kubectl', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err?.code === 'ENOENT') return reject(new Error('kubectl introuvable dans le PATH'));
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout, stderr });
    });
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(input);
  });
}

/** Comme `kube`, mais lève sur un code non nul (première ligne de la sortie d'erreur, 300 caractères au plus). */
export async function kubeOk(args: string[], input = ''): Promise<string> {
  const r = await kube(args, input);
  if (r.code !== 0) throw new Error(`kubectl ${args[0]} a échoué : ${(r.stderr.trim().split('\n')[0] ?? '').slice(0, 300)}`);
  return r.stdout;
}

// Image de la sonde : node, épinglée par empreinte dans le verrou des images (B.1.4).
function probeImage(): string {
  const lock = JSON.parse(readFileSync(new URL('../../../infra/k8s/images.lock.json', import.meta.url), 'utf8')) as
    { images: { name: string; digest: string }[] };
  const node = lock.images.find((i) => i.name === 'docker.io/library/node');
  if (!node) throw new Error('docker.io/library/node absent de images.lock.json');
  return `${node.name}@${node.digest}`;
}

const CONNECT = "const s=require('net').connect(+process.argv[2],process.argv[1]);"
  + "s.setTimeout(3000,()=>process.exit(1));s.on('connect',()=>process.exit(0));s.on('error',()=>process.exit(1));";

export type Probe = {
  pod: string;
  /** Connexion TCP de 3 s (B.4.3) : vrai si elle aboutit. */
  connect(host: string, port: number): Promise<boolean>;
  exec(command: string[]): Promise<Run>;
  remove(): Promise<void>;
};

/**
 * Pod sonde portant le nom et l'espace d'une source (B.4.3) : mêmes étiquettes, même compte de service, même montage
 * du jeton que le premier pod `app.kubernetes.io/name=<name>` de `ns` ; les politiques réseau le traitent comme la source.
 */
// piggy: un Service qui sélectionne la source peut router vers la sonde pendant sa courte vie ; voie de montée :
// étiquette de sonde exclue des sélecteurs de Service par P5-T030 si un test en souffre.
export async function probePod(ns: string, name: string, env: Env = process.env): Promise<Probe> {
  requireTarget(env);
  const pods = JSON.parse(await kubeOk(['get', 'pods', '-n', ns, '-l', `app.kubernetes.io/name=${name}`, '-o', 'json'])) as
    { items: { metadata: { labels?: Record<string, string> }; spec: { serviceAccountName?: string; automountServiceAccountToken?: boolean } }[] };
  const source = pods.items[0];
  if (!source) throw new Error(`aucun pod ${name} dans ${ns}`);
  const { 'pod-template-hash': _hash, ...labels } = source.metadata.labels ?? {};
  const pod = `${name}-sonde-${randomBytes(3).toString('hex')}`;
  const manifest = {
    apiVersion: 'v1', kind: 'Pod',
    metadata: { name: pod, namespace: ns, labels: { ...labels, 'aziz.io/probe': 'true' } },
    spec: {
      serviceAccountName: source.spec.serviceAccountName ?? 'default',
      automountServiceAccountToken: source.spec.automountServiceAccountToken ?? true,
      restartPolicy: 'Never', terminationGracePeriodSeconds: 0,
      securityContext: { runAsNonRoot: true, runAsUser: 1000, seccompProfile: { type: 'RuntimeDefault' } },
      containers: [{
        name: 'sonde', image: probeImage(), command: ['sleep', '900'],
        securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } },
        resources: { requests: { cpu: '10m', memory: '32Mi' }, limits: { memory: '64Mi' } },
      }],
    },
  };
  await kubeOk(['apply', '-f', '-'], JSON.stringify(manifest));
  const exec = (command: string[]) => kube(['exec', '-n', ns, pod, '--', ...command]);
  const remove = async () => void await kube(['delete', 'pod', '-n', ns, pod, '--wait=false', '--ignore-not-found']);
  try {
    await kubeOk(['wait', '--for=condition=Ready', `pod/${pod}`, '-n', ns, '--timeout=90s']);
  } catch (err) {
    await remove();
    throw err;
  }
  return { pod, exec, remove, connect: async (host, port) => (await exec(['node', '-e', CONNECT, host, String(port)])).code === 0 };
}

/**
 * Lignes de journal des espaces `aziz-*` contenant `query` depuis `since` (durée Loki : `15m`, `1h`…).
 * Sur une cible, Loki est joint par `kubectl port-forward -n aziz-monitoring svc/aziz-loki 3100` lancé par la CI.
 */
// piggy: adresse locale fixe du transfert de port ; voie de montée : transfert ouvert par lokiSearch elle-même.
export async function lokiSearch(query: string, since: string, opts: { url?: string; env?: Env } = {}): Promise<string[]> {
  const base = opts.url ?? (requireTarget(opts.env ?? process.env), 'http://127.0.0.1:3100');
  const params = new URLSearchParams({
    query: `{namespace=~"aziz-.*"} |= ${JSON.stringify(query)}`, since, limit: '5000', direction: 'forward',
  });
  const res = await fetch(`${base}/loki/api/v1/query_range?${params}`);
  if (!res.ok) throw new Error(`Loki : HTTP ${res.status}`);
  const body = await res.json() as { data: { result: { values: [string, string][] }[] } };
  return body.data.result.flatMap((s) => s.values).sort((a, b) => a[0].localeCompare(b[0])).map(([, line]) => line);
}
