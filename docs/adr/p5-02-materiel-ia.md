# ADR p5-02 — Matériel du serveur de modèle local

Statut : proposé
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 3.1, A 5.1, A 8 (vLLM), A 9.1 point 19, A 9.2 ; référentiel essai S3, R-50, jalon M0.

## Contexte
Le modèle local est servi par vLLM (API compatible OpenAI) sur une machine à carte graphique, hors grappe, décrite par `infra/model/` (A 3.1, A 9.1 point 19). Le mode `local-only` est le défaut : le projet ne dépend d'aucune autorisation de transfert (A 2.2 point 7). L'essai S3 de P2 fixe le modèle et la classe de carte : note moyenne d'au moins 4 sur 5 sur 40 tâches FR/AR, premier jeton en 2 s au plus, réponse courte en 8 s au plus à 4 requêtes simultanées, sur le matériel retenu (référentiel, S3). Le choix du matériel d'IA est un livrable du jalon M0.

## Décision
Pour le pilote : une machine hors grappe portant une carte de 96 Go de mémoire (A 5.1). La classe de 24 à 32 Go reste ouverte : elle est retenue si l'essai S3 montre qu'un modèle qui tient dans cette mémoire passe ses seuils.

| Critère | Exigence | Source |
|---|---|---|
| Mémoire de la carte | 96 Go pour le pilote ; 24 à 32 Go si S3 le permet | A 5.1 |
| Lieu | En Tunisie, chez l'hébergeur de p5-01 ou dans le même pays | R-50 |
| Réseau | Adresse privée joignable depuis le seul composant `egress` de la cellule | A 5.13, B.4.4 |
| Logiciel | vLLM par empreinte, unité systemd `vllm.service` | A 4, A 8 |
| Performance | Seuils de l'essai S3 tenus sur cette machine | Référentiel S3 |

## Conséquences
- `vllm.env.example` porte le modèle et la mémoire de carte retenus par S3 ; tant que S3 n'a pas conclu, `VLLM_MODEL=<à fixer par l'essai S3>` (P5-T026).
- L'adresse du modèle (`EGRESS_MODEL_ADDRESS`, B.1.1) est la seule sortie directe admise par le proxy de sortie (B.12.1 point 10).
- La machine n'est pas une charge Kubernetes et ne compte pas dans le palier d'une cellule (A 5.1).

## Repli
- S3 échoue : proposer au commanditaire `api-allowed` avec autorisation de transfert (R-50), le modèle local restant en option (référentiel, repli de S3).
- Carte de 96 Go indisponible : classe de 24 à 32 Go avec le modèle le plus grand qui passe S3.

## À confirmer
- Modèle et classe de carte : essai S3 (`docs/adr/spikes/S3-resultat.md`, A 9.2).
- Fournisseur, achat ou location de la machine : P5-T013.
- Nombre de machines au-delà du pilote (E1 à E3) : non tranché par le prompt.
