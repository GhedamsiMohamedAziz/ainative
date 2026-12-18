import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireTaches, lireAvancement, lireLivraisons, prochaines, bloqueesPar } from './taches.mjs';
import { infractions, proprietaire } from './ci-depot.mjs';

const prompt = `# P2
### P2-T001 — Client fichiers
- Jalon : M0
- Prérequis : aucun
### P2-T002 — Outil files.list
- Jalon : M1
- Prérequis : P2-T001
- Attend d'autres parties : P1:\`withTenant\`
### P2-T003 — Indexation
- Jalon : M3
- Prérequis : P2-T002
`;
const taches = lireTaches(prompt);

test('lit les tâches et leurs prérequis, y compris ceux d\'une autre partie', () => {
  assert.deepEqual(taches.map((t) => t.id), ['P2-T001', 'P2-T002', 'P2-T003']);
  assert.deepEqual(taches[1].prerequis, ['P2-T001']);
  assert.deepEqual(taches[1].attend, ['P1:withTenant']);
  assert.equal(taches[0].jalon, 'M0');
});

test('une tâche attend que la tâche qui livre le symbole d\'une autre partie soit « fait »', () => {
  const livr = lireLivraisons('P1', '# P1 E\n## E.1 Livraisons\n| symbole | tâche |\n|---|---|\n| `withTenant` | P1-T004 |\n## E.2 Autre\n| `x` | P1-T999 |\n');
  assert.equal(livr.get('P1:withTenant'), 'P1-T004');
  assert.equal(livr.has('P1:x'), false);
  const etats = lireAvancement('| P2-T001 | fait | M0 | #3 | | |\n| P2-T002 | à faire | M1 | | | |\n| P1-T004 | en cours | M0 | | | |');
  assert.deepEqual(prochaines(taches, etats, livr).map((t) => t.id), []);
  assert.deepEqual(bloqueesPar(taches, etats, livr)[0], { id: 'P2-T002', manque: ['P1:withTenant via P1-T004'] });
  etats.set('P1-T004', 'fait');
  assert.deepEqual(prochaines(taches, etats, livr).map((t) => t.id), ['P2-T002']);
  assert.match(bloqueesPar(taches, etats)[0].manque[0], /livraison inconnue/);
});

test('une tâche absente du registre est « à faire »', () => {
  assert.deepEqual(prochaines(taches, new Map()).map((t) => t.id), ['P2-T001']);
});

test('une branche de nuit ne touche pas aux dossiers d\'une autre partie ni aux prompts', () => {
  assert.equal(proprietaire('services/api/migrations/cell/202701151030__p3_change_sets.sql'), 'P3');
  assert.equal(proprietaire('apps/portal/messages/fr.json'), null);
  assert.equal(proprietaire('.github/workflows/deploy.yml'), 'P5');
  assert.equal(proprietaire('.github/workflows/ci.yml'), 'P1');
  assert.equal(proprietaire('services/api/src/modules.ts'), null);
  assert.equal(proprietaire('services/api/src/platform/queue/queues.ts'), null);
  assert.equal(proprietaire('services/api/src/platform/queue/worker.ts'), 'P1');
  assert.equal(proprietaire('tests/load/bricks/mail.js'), 'P6');
  assert.deepEqual(infractions('p2/nuit-2027-01-04', ['services/api/src/files/tools/list.ts', 'apps/portal/messages/fr.json', 'docs/avancement/P2.md']), []);
  assert.equal(infractions('p2/nuit-2027-01-04', ['services/api/src/data/rows.ts', 'docs/prompts/P2-bureautique-ia.md', 'docs/avancement/P3.md']).length, 3);
  assert.deepEqual(infractions('maintenance/ci', ['services/api/src/data/rows.ts']), []);
  assert.deepEqual(infractions('p6/nuit-2027-03-01', ['infra/images/api/Dockerfile', 'scripts/check-licenses.ts']), []);
  assert.equal(infractions('p1/nuit-2027-01-04', ['scripts/ci-depot.mjs', '.github/workflows/ci.yml']).length, 1);
});
