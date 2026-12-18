# ADR p5-05 — Espaces de noms et profils de sécurité de pod

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 5.2, A 5.3, A 9.1 point 3 ; B.4.1, B.3.5.

## Contexte
Collabora exige des capacités Linux que le profil `restricted` refuse (A 5.8). La supervision lit les journaux et mesures de l'hôte. Les politiques réseau doivent isoler chaque zone.

## Décision
| Espace de noms | Contenu | Profil (`enforce`) |
|---|---|---|
| `aziz-<cellId>` | `api`, portail, Keycloak, OpenCloud, Tika, PostgreSQL, PgBouncer, stockage objet, `egress`, tâches de sauvegarde | `restricted` |
| `aziz-<cellId>-office` | Collabora seul | `baseline`, capacités listées dans `pod-security-exceptions.md` |
| `aziz-ingress` | Contrôleur d'entrée | `baseline` |
| `aziz-monitoring` | Prometheus, Alertmanager, Loki, Grafana, Alloy, node-exporter, kube-state-metrics | `privileged`, limité à Alloy et node-exporter |
| `aziz-global` (E3) | Base d'annuaire, regroupeur, routeur | `restricted` ; `baseline` pour le routeur |

Les opérateurs restent dans l'espace de leur éditeur (`cnpg-system`, `cert-manager`, `kube-system`). Chaque espace `aziz-*` porte les étiquettes `aziz.io/cell` et `aziz.io/zone` ; les politiques réseau sélectionnent par ces étiquettes, jamais par le nom (A 5.2). Refus par défaut de toute entrée et sortie, DNS compris, sauf les flux de A 5.13.

## Conséquences
- Collabora est isolé de PostgreSQL, du stockage objet et des secrets de la cellule : une évasion du pod éditeur ne voit que l'entrée et le DNS (scénario s21).
- `pod-security.test.ts` vérifie que seuls Alloy et node-exporter sont privilégiés.
- Deux cellules peuvent cohabiter dans une grappe de test grâce au suffixe `<cellId>` (ADR p5-08).

## Repli
Si Collabora tient le profil `restricted` (essai S1, critère 4), il rejoint ce profil dans son espace dédié ; l'espace séparé reste.

## À confirmer
- Capacités Linux et paramètres de durcissement exigés par Collabora : essai S1, critère 4 (A 9.2).
- Politiques réseau réellement appliquées par k3s : `cluster/netpol.test.ts` à l'installation (A 9.2).
