# ainative

Plateforme de travail souveraine et open source : suite bureautique web avec IA native, Data Studio (SGBD natif IA sur PostgreSQL), agents IA « à embaucher » avec extension Chrome, sur un socle commun, déployée sur Kubernetes en cellules.

## Par où commencer
| Document | Contenu |
|---|---|
| `docs/00-ensemble.md` | Décisions, architecture, jalons, charges, coûts, potentiel, risques |
| `docs/plans/` | Un plan par produit |
| `docs/REFERENTIEL.md` | Noms, modèle commun, routes, outils MCP, règles : la référence |
| `docs/prompts/` | Un prompt de construction par partie (P1 à P6) |
| `docs/avancement/` | État de chaque tâche, par partie |
| `docs/nuit/PROTOCOLE.md` | Déroulé d'une session du soir |
| `CLAUDE.md` | Règles de travail pour les agents |

## Fonctionnement
Chaque soir, une tâche programmée par partie lance quatre agents qui prennent les prochaines tâches prêtes du prompt, travaillent test d'abord, ouvrent une demande de fusion, attendent l'intégration continue et fusionnent dans `main`.

```
node scripts/taches.mjs prochaines P1     # tâches prêtes pour le socle
node scripts/taches.mjs verifier          # cohérence du registre
node --test scripts/*.test.mjs            # tests des scripts du dépôt
```
