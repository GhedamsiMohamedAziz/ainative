# ADR p5-01 — Hébergeur des cellules et de la machine hors site

Statut : proposé
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 2.1 (R-07, R-50), A 5.1, A 5.10, A 5.12, A 9.2 ; référentiel R-07, R-50, jalon M0.

## Contexte
Le pilote (`c1`) tourne sur trois nœuds k3s de 12 cœurs et 32 Go avec 500 Go NVMe chacun, la recette `r1` sur un nœud de 12 cœurs et 48 Go (A 5.1). Les trois nœuds d'une grappe partagent un segment de couche 2 : l'adresse virtuelle de l'API et de l'entrée est annoncée par kube-vip (A 5.1, A 9.1 point 8). R-50 impose l'hébergement et la sauvegarde hors site en Tunisie, sauf autorisation de l'INPDP (A 2.1). Les disques de données des nœuds et de la machine hors site sont chiffrés au repos (A 5.10). La machine hors site tire les seaux par `backup.{cellHost}` (A 5.12) ; une restauration complète transfère environ 300 Go (A 5.12 : 7 h à 100 Mbit/s). Le choix de l'hébergeur est un livrable du jalon M0 du référentiel ; il est fait par l'exploitant et le commanditaire (P5-T013, action humaine).

## Décision
Aucun hébergeur n'est encore retenu. Le choix se fait sur la grille suivante ; le poids de chaque critère n'est pas tranché par le prompt et revient à l'exploitant et au commanditaire (P5-T013).

| Critère | Exigence | Source |
|---|---|---|
| Lieu des nœuds | Centre de données en Tunisie | R-50, A 2.2 point 7 |
| Couche 2 tolérée | Annonce ARP gratuite d'une adresse virtuelle entre les trois nœuds d'une grappe, confirmée par écrit | A 5.1, R-07 |
| Chiffrement des disques | Disques de données chiffrés au repos ; mode de déverrouillage au démarrage consigné ici | A 5.10 |
| Offre S3 locale | Présence ou non d'une offre S3 en Tunisie, utilisable par `OBJECTSTORE_ENDPOINT` (ADR p5-03) | A 5.10 |
| Machine hors site | Louée dans un autre site, en Tunisie, disque chiffré | A 5.12, R-50 |
| Bande passante | Débit soutenu entre le site et la machine hors site ; la durée annoncée de 8 à 24 h est calculée sur 100 Mbit/s | A 5.12 |
| Gabarit des machines | 12 cœurs, 32 Go, 500 Go NVMe (pilote) ; 12 cœurs, 48 Go (recette) | A 5.1 |
| Réseau d'administration | Accès à `6443` limité à un réseau d'administration | A 5.1 |

## Conséquences
- `cell.env` de `c1` et `r1` reçoit `VIP_PUBLIC`, `VIP_API`, `CELL_HOST`, `BACKUP_OFFSITE_CIDR` de l'offre retenue (B.1.1).
- La durée de reprise annoncée (8 à 24 h) dépend de la bande passante retenue ; elle est remplacée par la durée mesurée au premier exercice (A 5.12).
- Le registre des traitements cite l'hébergeur comme sous-traitant (dossier `docs/legal/`).

## Repli
- kube-vip indisponible : MetalLB, repli nommé par R-07 (A 8).
- Couche 2 refusée : annonce en BGP, voie de montée nommée par A 5.6 ; les compteurs de débit de l'entrée passent alors à une table partagée entre pods d'entrée. Un hébergeur qui n'offre ni couche 2 ni BGP n'a pas de repli dans le prompt : point ouvert.
- Aucune offre S3 locale : Garage dans la grappe (ADR p5-03, choix par défaut).

## À confirmer
- Hébergeur retenu, sites de la grappe et de la machine hors site, contrat : P5-T013.
- Tolérance de l'annonce en couche 2, chiffrement des disques, offre S3 locale, lieu de la machine hors site : hébergeur retenu (A 9.2).
- Mode de déverrouillage des disques au démarrage (saisie manuelle, clé réseau) : non tranché, à décider avec l'hébergeur.
- Chiffrement WireGuard du trafic de pods entre nœuds : à l'installation (A 5.1, A 8).
