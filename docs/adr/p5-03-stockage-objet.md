# ADR p5-03 — Stockage objet : Garage par défaut derrière un contrat S3

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 3.1, A 5.10, A 8 (Garage), A 9.1 point 7 ; B.1.3, B.5.3, B.2.8.

## Contexte
OpenCloud, l'archivage de PostgreSQL, Loki et `aziz-backup-export` écrivent dans un stockage objet ; la machine hors site le lit (A 5.10, A 5.12). Le pilote a trois nœuds de 32 Go (A 5.1). R-48 exige de vérifier qu'une brique garde ses fonctions dans son édition libre.

## Décision
- Le stockage objet est un contrat : une adresse S3 (`OBJECTSTORE_ENDPOINT`), quatre seaux par cellule (`aziz-<cellId>-files`, `-pg`, `-anchors`, `-logs`) et une clé par écrivain limitée à son seau ; la clé `offsite-ro` n'existe que sur la machine hors site (A 5.10, B.5.3).
- Mise en œuvre par défaut : Garage (AGPL-3.0), 3 pods, 3 copies de chaque objet, disques locaux en classe `local-path` (A 5.10, A 8).
- Écartés : Ceph, trop lourd pour trois nœuds de 32 Go ; MinIO, tant que la vérification R-48 de son édition libre n'est pas faite (A 8).

## Conséquences
- Composant `infra/k8s/base/objectstore/` et tâche `aziz-objectstore-buckets` (B.12.1 point 23).
- Si `OBJECTSTORE_ENDPOINT` ne vaut pas `http://aziz-objectstore:3900`, le composant `objectstore` est absent du rendu et l'hôte `backup.{cellHost}` n'existe pas (B.1.3, B.2.8).
- La réplication est faite par Garage, pas par le volume : un nœud perdu laisse deux copies (A 5.10).

## Repli
Une offre S3 d'un hébergeur tunisien (ADR p5-01) ou une grappe Ceph remplace Garage sans autre changement que `cell.env` et le retrait de `base/objectstore` de la surcouche (A 5.10). La machine hors site lit alors l'offre directement avec une clé en lecture seule ; les jeux et la disposition de B.6 ne changent pas (B.2.8).

## À confirmer
- Garage accepté par le pilote de stockage d'OpenCloud et par le greffon Barman Cloud : essai S1, critère 6 (A 9.2).
- Granularité des droits des clés, import de clés, sonde `/health` : essai S1, critère 6 (B.12.3).
