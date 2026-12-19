// Fiches d'exploitation (docs/ops/) et serveur de modèle local (infra/model/) : P5-T026, chapitre D 3.0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');
const SECTIONS = ['But', 'Préalables', 'Étapes', 'Vérification', 'Retour arrière'];

test('fiches: sections', () => {
  const fiches = readdirSync(new URL('docs/ops/', root)).filter((f) => f.endsWith('.md'));
  for (const f of ['model-server.md', 'demo-environment.md', 'offsite-host.md']) assert.ok(fiches.includes(f), `${f} absente`);
  for (const fiche of fiches) {
    const lines = read(`docs/ops/${fiche}`).split('\n');
    const at = SECTIONS.map((s) => lines.indexOf(`## ${s}`));
    at.forEach((i, n) => assert.ok(i >= 0, `${fiche} : section « ## ${SECTIONS[n]} » absente`));
    assert.deepEqual(at, [...at].sort((a, b) => a - b), `${fiche} : sections hors de l'ordre ${SECTIONS.join(', ')}`);
  }
});

test('modèle: unité', () => {
  const unit = read('infra/model/vllm.service');
  const env = read('infra/model/vllm.env.example');
  const lock = JSON.parse(read('infra/k8s/images.lock.json')) as { images: { name: string; digest: string; usedBy: string[] }[] };
  const vllm = lock.images.find((i) => i.usedBy.includes('infra/model/vllm.service'));
  assert.ok(vllm, 'image vLLM absente du verrou');
  const exec = unit.replace(/\\\n\s*/g, ' ').split('\n').find((l) => l.startsWith('ExecStart='));
  assert.ok(exec, 'ExecStart absent');
  assert.ok(exec.includes(`${vllm.name}@${vllm.digest}`), 'image vLLM non désignée par son empreinte du verrou');
  assert.match(exec, /@sha256:[0-9a-f]{64}/);
  const host = /--host[= ](\S+)/.exec(exec)?.[1];
  assert.ok(host === '${VLLM_HOST}' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+(\.\d+)?$/.test(host ?? ''),
    `--host doit valoir une adresse privée ou \${VLLM_HOST} : ${host}`);
  // Aucun jeton en clair : ni option --api-key, ni valeur de VLLM_API_KEY, ni longue chaîne aléatoire.
  for (const [name, text] of [['vllm.service', unit], ['vllm.env.example', env]] as const) {
    assert.doesNotMatch(text, /--api-key|VLLM_API_KEY=\S/, `${name} : jeton en clair`);
    assert.doesNotMatch(text.replace(/sha256:[0-9a-f]{64}/g, ''), /[A-Za-z0-9]{32,}/, `${name} : chaîne secrète`);
  }
  assert.match(env, /^VLLM_HOST=/m);
  for (const key of ['VLLM_MODEL', 'VLLM_PORT', 'VLLM_API_TOKEN_FILE', 'VLLM_GPU_MEMORY_UTILIZATION']) {
    assert.match(env, new RegExp(`^${key}=`, 'm'), `vllm.env.example : ${key} absente`);
  }
});

test('démonstration: Compose de P1', (t) => {
  if (spawnSync('docker', ['compose', 'version']).status !== 0) return t.skip('Docker Compose absent');
  const compose = fileURLToPath(new URL('infra/compose/docker-compose.yml', root));
  const r = spawnSync('docker', ['compose', '-f', compose, 'config', '--quiet'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

// P5-T076 : procédure `api-allowed` (D 3.8) et registre des transferts autorisés (politique-transfert.md).
test('transfert: fiche', () => {
  const fiche = read('docs/ops/ai-transfer.md');
  for (const s of ['transferAuthorizationRef', 'EGRESS_ALLOWED_DOMAINS', 'aziz-api-ai-endpoints', 'allow_domain', 'deny_domain', 'ai_policy.changed']) {
    assert.ok(fiche.includes(s), `ai-transfer.md : ${s} absent`);
  }
});

test('transfert: registre', () => {
  const lines = read('docs/legal/politique-transfert.md').split('\n');
  const at = lines.indexOf('## Transferts autorisés');
  assert.ok(at >= 0, 'politique-transfert.md : section « ## Transferts autorisés » absente');
  const end = lines.findIndex((l, i) => i > at && l.startsWith('## '));
  const header = lines.slice(at + 1, end < 0 ? undefined : end).find((l) => l.startsWith('|'));
  assert.ok(header, 'registre : tableau absent');
  const cols = header.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, ''));
  assert.deepEqual(cols, ['date', 'tenantId', 'domaine', 'transferAuthorizationRef', 'date de retrait']);
  assert.ok(!cols.some((c) => /nom|organisation/i.test(c)), 'registre : colonne de nom d\'organisation');
});

test('transfert: aucun joker', () => {
  const fiche = read('docs/ops/ai-transfer.md');
  const blocks = [...fiche.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
  assert.ok(blocks.length > 0, 'ai-transfer.md : aucun bloc');
  for (const b of blocks) {
    for (const m of b.matchAll(/EGRESS_ALLOWED_DOMAINS=(\S*)/g)) {
      assert.ok(!(m[1] ?? '').split(',').some((d) => d.startsWith('*')), `joker : ${m[0]}`);
    }
    assert.doesNotMatch(b, /(^|[\s,="'])\*\.[a-z]/m, 'domaine commençant par *');
  }
});
