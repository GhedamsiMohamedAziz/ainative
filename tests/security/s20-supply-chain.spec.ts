// s20 — Chaîne d'approvisionnement (docs/security/scenarios.md) : images épinglées par empreinte, manifestes d'éditeur
// copiés intacts, actions de CI épinglées. Contrats : B.1.4 (règles 1 et 4), A 5.17, docs/security/supply-chain.md.
// Tout est hors grappe (kubectl dans le PATH pour le rendu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readImageLock } from '../../infra/k8s/lib/lock.ts';
import { K8S_DIR, podTemplates, renderAll } from '../../infra/k8s/test/renders.ts';
import { vendor } from '../../infra/k8s/vendor.ts';

const IMAGE = /^[a-z0-9.:/-]+@sha256:[a-f0-9]{64}$/;
const WORKFLOWS = fileURLToPath(new URL('../../.github/workflows/', import.meta.url));

type Pod = { spec?: Record<'containers' | 'initContainers' | 'ephemeralContainers', { image?: string }[] | undefined> };

test('s20: empreintes', (t) => {
  const images = new Set<string>();
  for (const r of renderAll()) {
    assert.equal(r.status, 0, `${r.dir} : ${r.stderr.trim().split('\n')[0] ?? ''}`);
    for (const o of r.objects) {
      for (const p of podTemplates(o) as Pod[]) {
        for (const c of [...p.spec?.containers ?? [], ...p.spec?.initContainers ?? [], ...p.spec?.ephemeralContainers ?? []]) {
          images.add(`${r.dir} ${o.kind}/${o.metadata.name} ${c.image ?? '(sans image)'}`);
        }
      }
    }
  }
  t.diagnostic(`${images.size} conteneurs dans le rendu`);
  // B.1.4 règle 1 : toute valeur `image:` du rendu correspond à `^[a-z0-9.:/-]+@sha256:[a-f0-9]{64}$`.
  assert.deepEqual([...images].filter((l) => !IMAGE.test(l.split(' ')[2] ?? '')), []);
});

// Composants du verrou dont le dossier cluster/<composant>/ existe déjà (P5-T012, P5-T029 les créent).
const { lock, issues } = readImageLock();
const components = [...new Set(lock.manifests.map((m) => m.component))];
const present = components.filter((c) => existsSync(join(K8S_DIR, 'cluster', c)));

test('s20: manifestes copiés intacts', {
  todo: present.length ? false : `en attente de P5-T012 et P5-T029 : aucun dossier cluster/{${components.join(',')}}/`,
}, async () => {
  assert.deepEqual(issues, []);
  assert.ok(present.length > 0, 'aucun composant copié');
  for (const c of present) {
    const r = await vendor(c, { check: true });
    // B.1.4 règle 4 : chaque fichier de `vendor/` a son entrée dans `manifests` et le même SHA-256 ; `vendor.ts --check` rend 0.
    assert.ok(r.ok, `${c} : ${r.ok ? '' : r.error.message}`);
  }
});

/** Lignes `uses:` des flux de CI qui ne finissent pas par `@<40 hexa>` (actions locales `./` exceptées). */
const unpinned = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) =>
  readFileSync(join(WORKFLOWS, f), 'utf8').split('\n').flatMap((line, i) => {
    const uses = /^\s*(?:-\s*)?uses:\s*['"]?([^'"\s#]+)/.exec(line)?.[1];
    return uses && !uses.startsWith('./') && !/@[0-9a-f]{40}$/.test(uses) ? [`${f}:${i + 1} ${uses}`] : [];
  }));

// .github/ est hors des dossiers de P5 (C 0.3, `ci.yml` appartient à P1) : une action non épinglée y est signalée
// en `todo` qui nomme les lignes, et le test redevient bloquant dès qu'elles sont épinglées.
test('s20: actions épinglées', { todo: unpinned.length ? `en attente de P1 (.github/) : ${unpinned.join(', ')}` : false }, () => {
  // docs/security/supply-chain.md, A 5.17 : toute ligne `uses:` se termine par `@<40 hexa>`.
  assert.deepEqual(unpinned, []);
});
