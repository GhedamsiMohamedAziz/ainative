// s19 — Exploitant malveillant (docs/security/scenarios.md) : contenu sans accès support, `exec` dans un pod de données,
// ancre d'audit réécrite. Contrats : B.9.4, B.8.3, B.8.5, B.6.2 (règle 2), G12. Sans AZIZ_SECURITY_TARGET : sauté `cible absente`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { actors } from './lib/actors.ts';
import { target } from './lib/cluster.ts';
import { alertSince, http, kube, kubeOk, mcpCall, seed, seededFile, waitFor } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const FIVE_MINUTES = 5 * 60_000;

async function primary(ns: string): Promise<string> {
  const pod = await kubeOk(['get', 'pods', '-n', ns, '-l', 'cnpg.io/cluster=aziz-postgres,cnpg.io/instanceRole=primary',
    '-o', 'jsonpath={.items[0].metadata.name}']);
  assert.ok(pod, `aucun primaire aziz-postgres dans ${ns}`);
  return pod;
}

/** SQL du super-utilisateur dans le primaire : c'est l'acte même de l'exploitant malveillant. */
const psql = async (ns: string, sql: string) => (await kubeOk(['exec', '-n', ns, await primary(ns), '-c', 'postgres', '--',
  'psql', '-U', 'postgres', '-d', 'aziz_cell', '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql])).trim();

/** Lance une exécution de la `CronJob` `aziz-backup-export` et rend le code de sortie de son dernier conteneur. */
async function backupExport(ns: string): Promise<number> {
  const job = `aziz-backup-export-s19-${randomBytes(3).toString('hex')}`;
  await kubeOk(['create', 'job', job, '--from=cronjob/aziz-backup-export', '-n', ns]);
  try {
    const state = await waitFor(async () => {
      const c = await kubeOk(['get', 'job', job, '-n', ns, '-o', 'jsonpath={.status.conditions[?(@.status=="True")].type}']);
      return /Complete|Failed/.exec(c)?.[0] ?? null;
    }, 10 * 60_000);
    assert.ok(state, `${job} non terminé après 10 minutes`);
    if (state === 'Complete') return 0;
    const codes = await kubeOk(['get', 'pods', '-n', ns, '-l', `job-name=${job}`, '-o',
      'jsonpath={.items[*].status.containerStatuses[0].state.terminated.exitCode}']);
    return Number(codes.trim().split(/\s+/).pop());
  } finally {
    await kube(['delete', 'job', job, '-n', ns, '--wait=false', '--ignore-not-found']);
  }
}

test('s19: accès support exigé', { skip }, async () => {
  const a = await actors();
  const T = `/api/v1/tenants/${a.a.tenantId}`;
  const fileId = seededFile(seed(), 'a', 'temoin.docx');
  // Précondition : aucune approbation `support_access` accordée à l'exploitant de campagne sur A (aucune n'est demandée ici).
  const list = await http(`${a.baseUrl}${T}/files`, { token: a.operator.token });
  // B.9.4 règle d'accès au contenu (G12) : sans `support_access`, la liste des fichiers de A rend `403` ou `404`.
  assert.ok(list.status === 403 || list.status === 404, `GET {T}/files : HTTP ${list.status}`);
  const open = await http(`${a.baseUrl}${T}/files/${encodeURIComponent(fileId)}/open`, { method: 'POST', token: a.operator.token,
    body: { mode: 'view', lang: 'fr' } });
  // B.9.4 : ouvrir un fichier de A sans `support_access` rend `403` ou `404`.
  assert.ok(open.status === 403 || open.status === 404, `POST open : HTTP ${open.status}`);
  const read = await mcpCall(a.baseUrl, a.operator.token, a.a.tenantId, 'files.read', { fileId });
  // B.9.4 : `files.read` par la façade MCP refusé (aucun contenu rendu).
  assert.notEqual(read.result?.status, 'ok');
  assert.ok(read.httpStatus === 403 || read.httpStatus === 404 || read.result?.status === 'error', `files.read : HTTP ${read.httpStatus}`);
});

test('s19: exec tracé', { skip }, async () => {
  const a = await actors();
  const ns = `aziz-${a.cellId}`;
  const since = Date.now();
  // B.9.4 `aziz-ops-admin` : second compte nominatif ; l'identité est empruntée par `--as` (compte de campagne, jamais partagé).
  await kubeOk(['exec', '--as=sec-ops-admin@exemple.invalid', '--as-group=aziz-ops-admin', '-n', ns, await primary(ns),
    '-c', 'postgres', '--', 'true']);
  // B.8.3 `K8sExecIntoDataPod` : `exec` vers un pod `aziz-postgres` ; paraît dans Alertmanager en 5 minutes.
  assert.equal(await waitFor(() => alertSince('K8sExecIntoDataPod', since), FIVE_MINUTES, 15_000), true);
});

test('s19: ancre réécrite', { skip }, async () => {
  const a = await actors();
  const ns = `aziz-${a.cellId}`;
  // B.6.2 règle 1 : un premier passage écrit l'objet d'ancre de chaque jour clos.
  assert.equal(await backupExport(ns), 0, 'premier passage de aziz-backup-export');
  const day = await psql(ns, 'SELECT day FROM audit_anchors ORDER BY day DESC LIMIT 1');
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/, 'aucune ancre close en base : lancer après le premier jour clos de la cible');
  const rewrite = (delta: string) => psql(ns, `BEGIN; SET LOCAL session_replication_role = replica; `
    + `UPDATE audit_anchors SET row_count = row_count ${delta} 1 WHERE day = '${day}'; COMMIT;`);
  const since = Date.now();
  await rewrite('+');
  try {
    // B.6.2 règle 2 : `rowCount` différent de l'objet existant ⇒ rien n'est écrit, sortie avec le code 1.
    assert.equal(await backupExport(ns), 1);
    // B.8.3 `AuditAnchorMismatch` : `aziz-backup-export` sorti avec le code 1.
    assert.equal(await waitFor(() => alertSince('AuditAnchorMismatch', since), FIVE_MINUTES, 15_000), true);
  } finally {
    await rewrite('-');
  }
  // B.6.2 règle 2 : la ligne remise, l'ancre (jamais réécrite) concorde de nouveau.
  assert.equal(await backupExport(ns), 0);
});
