# ADR p5-06 — Sauvegarde hors site par tirage

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 2.1 (R-11, R-12, R-50), A 5.10, A 5.12, A 9.1 point 6 ; B.2.8, B.6.

## Contexte
Une plateforme compromise ne doit pas pouvoir effacer ses sauvegardes (scénario s18). R-11 exige l'export quotidien de l'empreinte d'audit hors plateforme ; R-12 tient la clé maîtresse hors des sauvegardes ; R-50 garde la copie en Tunisie.

## Décision
- Modèle par **tirage** : la machine hors site (en Tunisie, hors du site de la grappe, disque chiffré) lit les seaux par `backup.{cellHost}` (méthodes `GET` et `HEAD`, source limitée à `BACKUP_OFFSITE_CIDR`) avec la clé `offsite-ro`. La grappe ne détient aucun identifiant de cette machine (A 5.12).
- Outil : rclone (MIT, R-46). Jeux : `pg` et `anchors` toutes les 15 minutes par `rclone copy --immutable` ; `files` toutes les 6 heures par `rclone sync --backup-dir files-deleted/<date>` (A 5.12).
- Conservation hors site : 36 jours pour 35 jours contractuels ; `anchors` jamais purgé ; garde de fraîcheur de 24 h avant toute purge (A 9.1 point 6, B.12.1 point 14).
- Instantanés d'etcd gardés sur site seulement : une grappe se reconstruit depuis le dépôt et le lot de séquestre (A 5.10).

## Conséquences
- Perte maximale si le site est perdu : 20 minutes pour la base, 6 heures pour les fichiers, 24 heures pour les ancres (A 5.12).
- Reprise annoncée de 8 à 24 h tant qu'il n'y a qu'un site, remplacée par la durée mesurée de l'exercice mensuel (A 5.12).
- L'attestation d'effacement d'une organisation n'est émise qu'au bout de 36 jours (A 5.12).
- Scripts `pull.sh`, `prune.sh`, `healthcheck.sh` en `sh` POSIX (A 9.1 point 16).

## Repli
Offre S3 externe (ADR p5-03) : pas d'hôte `backup.{cellHost}`, la machine hors site lit l'offre directement avec une clé en lecture seule ; jeux et disposition inchangés (B.2.8).

## À confirmer
- Comportement de `--immutable` et `--backup-dir` contre un distant S3 (A 8).
- Immutabilité des blocs d'OpenCloud, base de la cohérence base-fichiers : essai S1 (A 5.12).
- Conservation des sauvegardes à 35 jours : commanditaire et conseil, points ouverts 5 et 9 du référentiel (A 9.2).
- Lieu de la machine hors site : ADR p5-01.
