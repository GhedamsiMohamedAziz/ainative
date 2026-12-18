# Règles de travail du dépôt ainative

Projet : plateforme de travail souveraine (suite bureautique avec IA, Data Studio, agents et extension Chrome) sur un socle commun, déployée sur Kubernetes en cellules. Ce fichier s'applique à tout agent qui travaille ici.

## Où est la vérité
1. `docs/REFERENTIEL.md` : noms, tables, routes, outils MCP, portées, erreurs, jalons, règles R-xx. Il prime sur tout prompt.
2. `docs/prompts/P<n>-*.md` : le prompt de construction de chaque partie (chapitres A cadre et modèle, B contrats, C tâches, D sécurité et recette).
3. `docs/avancement/P<n>.md` : l'état de chaque tâche. `node scripts/taches.mjs prochaines P<n>` donne les tâches prêtes.
4. `docs/nuit/PROTOCOLE.md` : la procédure d'une session du soir.

## Les six parties et leurs dossiers
| Partie | Sujet | Dossiers réservés |
|---|---|---|
| P1 | Socle commun | `services/api/src/platform/`, `packages/shared/`, `infra/compose/`, `infra/keycloak/`, `apps/portal/lib/`, `apps/portal/components/ui/`, `.github/` |
| P2 | Bureautique + IA | `services/api/src/files/`, `services/api/src/ai/`, pages et composants `files` du portail |
| P3 | Data Studio | `services/api/src/data/`, pages et composants `data` du portail |
| P4 | Agents + extension | `services/api/src/agents/`, `services/api/src/browser/`, `apps/extension/`, `agents/`, `skills/` |
| P5 | Infrastructure, sécurité, exploitation | `infra/k8s/base/`, `infra/k8s/cells/`, `infra/k8s/global/`, `infra/backup/`, `tests/load/`, `tests/security/`, `.github/workflows/deploy.yml` |
| P6 | Infra complète | `services/api/src/connectors/`, `infra/k8s/bricks/`, `tests/load/bricks/`, `docs/ops/bricks/` |

Une branche `p<n>/…` ne modifie jamais un dossier réservé à une autre partie : l'intégration continue le refuse (`scripts/ci-depot.mjs`). Les fichiers partagés se modifient par ajout de ses propres entrées, jamais par réécriture : verrou des paquets, `apps/portal/messages/*.json`, `tests/e2e/`, `tests/fixtures/`, `infra/images/`, et les fichiers d'assemblage du socle (`services/api/src/config.ts`, `services/api/src/modules.ts`, `services/api/src/platform/provisioning/steps.ts`, `services/api/src/platform/queue/queues.ts`, `packages/shared/src/schemas/audit-detail.ts`, `packages/shared/src/errors.ts`, `packages/shared/src/scopes.ts`, `packages/shared/src/resource-ref.ts`).
Fichiers gelés pour les branches de nuit : `docs/prompts/`, `docs/REFERENTIEL.md`, `docs/nuit/PROTOCOLE.md`, `CLAUDE.md`, `scripts/ci-depot.mjs`, `scripts/taches.mjs`, `scripts/depot.test.mjs`.

## Façon de coder
- Test d'abord : écrire le test, le voir échouer, écrire le code, le voir passer. Un commit par tâche, message au format Conventional Commits.
- Règle « piggy » : (1) cela doit-il exister maintenant ? (2) déjà dans le dépôt ? (3) bibliothèque standard ? (4) fonction native de la plateforme ? (5) dépendance déjà installée ? (6) une ligne ? (7) sinon le minimum qui marche. Toute simplification volontaire porte `// piggy: <limite> ; <voie de montée>`.
- Jamais simplifié : validation aux frontières de confiance, isolation entre organisations, autorisations, approbations, audit, sauvegardes.
- Aucun secret dans le dépôt. Aucun contenu de document ni donnée personnelle dans les journaux.
- Interface en français, arabe (droite-à-gauche) et anglais.
- Une dépendance nouvelle exige une ligne au tableau 4.2 du référentiel : si elle n'y est pas, ne pas l'ajouter et le noter dans l'avancement.

## Fusion
Décision du commanditaire (17 décembre 2026) : une demande de fusion est fusionnée automatiquement dans `main` dès que l'intégration continue est verte. Cette règle remplace la mention « chaque fusion est relue par un humain » du référentiel. On ne fusionne jamais avec une intégration continue rouge, et on ne désactive jamais un test pour la faire passer.
