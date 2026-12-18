# ADR p5-08 — Une cellule de production = une grappe k3s

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 2.1 (R-04, R-08, R-09), A 3.3, A 5.1, A 5.15, A 9.1 points 2 et 12.

## Contexte
R-08 définit la cellule comme un ensemble Kubernetes complet pour un nombre borné de comptes (repère 5 000, fixé à E2) ; R-04 vise plus de 500 000 comptes par ajout de machines ; R-09 met `cell` partout et un émetteur OIDC par cellule.

## Décision
- Une cellule de production est une grappe k3s : ses nœuds, son etcd, ses adresses virtuelles (A 5.1, A 9.1 point 2).
- L'espace de noms `aziz-<cellId>` permet seulement à deux cellules de cohabiter dans une grappe de test (k3d) (A 5.1).
- `cells.max_accounts = 5000` jusqu'à la mesure E2 ; une seule cellule jusqu'à E3 ; `infra/k8s/global/` n'est appliqué qu'à E3 (A 2.1).
- À E3, un routeur multi-cellules aiguille par nom d'hôte TLS sans déchiffrer, table rendue depuis `cells` (A 9.1 point 12).

## Conséquences
- Une panne de plan de contrôle, une saturation d'etcd ou une erreur d'exploitation ne touche qu'une cellule.
- Une cellule se crée par une commande et un fichier `cell.env` (A 2.1, R-04) ; durée mesurée à E3.
- Chaque cellule paie trois nœuds serveurs de quorum.

## Repli
La taille de cellule est fixée par la mesure E2 (ADR `p5-09-taille-cellule.md`, P5-T065) ; le prompt ne prévoit pas de repli à plusieurs cellules par grappe en production : le point reste ouvert si E2 le demande.

## À confirmer
- Repère de 5 000 comptes : mesure E2 (ADR p5-09).
- Deuxième cellule en moins d'un jour : E3.
