#!/usr/bin/env node
// Garde du dépôt : une branche de nuit p<n>/… ne modifie ni les dossiers réservés à une autre partie, ni les prompts.
import { execFileSync } from 'node:child_process';

const RESERVE = {
  P1: ['services/api/src/platform/', 'services/api/src/main.ts', 'services/api/src/config.ts', 'services/api/migrations/global/', 'packages/shared/', 'infra/compose/', 'infra/keycloak/', 'apps/portal/lib/', 'apps/portal/components/ui/', 'apps/portal/app/[locale]/t/[tenantId]/inbox/', '.github/'],
  P2: ['services/api/src/files/', 'services/api/src/ai/', 'infra/images/collabora/', 'apps/portal/components/files/', 'apps/portal/app/[locale]/t/[tenantId]/files/'],
  P3: ['services/api/src/data/', 'apps/portal/components/data/', 'apps/portal/app/[locale]/t/[tenantId]/data/'],
  P4: ['services/api/src/agents/', 'services/api/src/browser/', 'apps/extension/', 'agents/', 'skills/', 'apps/portal/components/agents/', 'apps/portal/app/[locale]/t/[tenantId]/agents/'],
  P5: ['infra/k8s/base/', 'infra/k8s/cells/', 'infra/k8s/global/', 'infra/backup/', 'tests/load/', 'tests/security/', '.github/workflows/deploy.yml'],
  P6: ['services/api/src/connectors/', 'infra/k8s/bricks/', 'tests/load/bricks/', 'docs/ops/bricks/'],
};
// Fichiers d'assemblage du socle : chaque partie y ajoute ses propres entrées (ajout seul, jamais de réécriture).
const PARTAGE = [
  'services/api/src/config.ts', 'services/api/src/modules.ts',
  'services/api/src/platform/provisioning/steps.ts', 'services/api/src/platform/queue/queues.ts',
  'packages/shared/src/schemas/audit-detail.ts', 'packages/shared/src/errors.ts',
  'packages/shared/src/scopes.ts', 'packages/shared/src/resource-ref.ts',
];
const GELE = ['docs/prompts/', 'docs/REFERENTIEL.md', 'docs/nuit/PROTOCOLE.md', 'CLAUDE.md', 'scripts/ci-depot.mjs', 'scripts/taches.mjs', 'scripts/depot.test.mjs'];

export function proprietaire(fichier) {
  if (PARTAGE.includes(fichier)) return null;
  const m = fichier.match(/^services\/api\/migrations\/cell\/\d{12}__p([1-6])_/);
  if (m) return `P${m[1]}`;
  const a = fichier.match(/^docs\/avancement\/(P[1-6])\.md$/);
  if (a) return a[1];
  // le préfixe le plus long l'emporte (ex. .github/workflows/deploy.yml à P5, le reste de .github/ à P1)
  let meilleur = null, longueur = -1;
  for (const [p, prefixes] of Object.entries(RESERVE))
    for (const x of prefixes)
      if ((fichier === x || (x.endsWith('/') && fichier.startsWith(x))) && x.length > longueur) { meilleur = p; longueur = x.length; }
  return meilleur; // null : fichier partagé
}

export function infractions(branche, fichiers) {
  const m = branche.match(/^p([1-6])\//i);
  if (!m) return [];
  const moi = `P${m[1]}`;
  return fichiers.flatMap((f) => {
    if (GELE.some((g) => f === g || (g.endsWith('/') && f.startsWith(g)))) return [`${f} : fichier gelé, modifiable seulement hors des branches de nuit`];
    const p = proprietaire(f);
    return p && p !== moi ? [`${f} : réservé à ${p}, branche de ${moi}`] : [];
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const branche = process.env.GITHUB_HEAD_REF || process.env.BRANCHE || '';
  const base = process.env.BASE || 'origin/main';
  const fichiers = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const pb = infractions(branche, fichiers);
  pb.forEach((x) => console.error(x));
  console.log(pb.length ? `${pb.length} infraction(s) aux dossiers réservés` : `Dossiers réservés respectés (${fichiers.length} fichier(s), branche « ${branche || 'hors nuit'} »)`);
  process.exit(pb.length ? 1 : 0);
}
