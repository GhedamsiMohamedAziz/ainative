# Durées de conservation

Document de l'exploitant. Sources : prompt P5, A 2.5, A 5.12, B.6.5, D 1.5 ; référentiel 4 (`settings.retention`) et 13 (point 13).
Un chiffre de ce document ne change qu'avec un avenant au contrat de sous-traitance.

## Données techniques de la grappe

| Donnée | Lieu | Durée | Effacement |
|---|---|---|---|
| Journaux techniques (Loki) | Grappe, Tunisie | 30 jours | Purge par âge |
| Métriques (Prometheus) | Grappe, Tunisie | 15 jours | Purge par âge |
| Journal d'audit de l'API Kubernetes | Grappe, Tunisie | 30 jours | Purge par âge |

Ces journaux ne contiennent aucun contenu de document, aucune ligne de table, aucun jeton (A 2.5).
Les métriques et les journaux techniques ne sont pas sauvegardés (A 5.12).

## Données des organisations (réglages `settings.retention`)

| Donnée | Réglage | Durée par défaut |
|---|---|---|
| Contenu des étapes d'exécution d'agent (`run_steps.payload`) | `stepPayloadDays` | 30 jours |
| Historique des lignes de table | `rowHistoryDays` | 30 jours |
| Enregistrements | `recordingDays` | 30 jours |
| Zone brute du Data Studio | `rawZoneDays` | 7 jours |

Le projet de réforme de la loi prévoit des durées paramétrables : ces durées sont des réglages, pas des constantes (référentiel 13, point 13).
Durée de conservation du journal d'audit applicatif (`audit_events`) : point ouvert du référentiel (14.2, point 5), à fixer avec un juriste. `<à compléter>`

## Sauvegardes

| Jeu | Lieu | Durée |
|---|---|---|
| Base de données, sur site (seau `-pg`) | Grappe, Tunisie | 35 jours |
| Fenêtre de restauration de la base à un instant donné | Grappe, Tunisie | 34 jours |
| Base de données, hors site (`pg/`) | Machine hors site, autre site en Tunisie | 36 jours, purge par âge |
| Fichiers, hors site (`files/`) | Machine hors site, autre site en Tunisie | Copie courante ; fichiers supprimés gardés 35 jours (`files-deleted/`) |
| Ancres d'audit (`anchors/` : jour, nombre de lignes, empreinte) | Machine hors site, autre site en Tunisie | Sans limite |

La clé maîtresse n'est pas dans les sauvegardes : elle est sous séquestre, en deux copies.

## Perte de données et reprise (B.6.5)

Chiffres contractuels recopiés tels quels dans le contrat de sous-traitance.
La durée de reprise mesurée par le dernier exercice mensuel remplace l'annonce.

<!-- B.6.5 -->
| Événement | Perte maximale de données | Reprise annoncée |
|---|---|---|
| Pod perdu | 0 | Moins d'une minute |
| Nœud perdu | 0 pour une écriture acquittée | 1 à 5 minutes ; sessions d'éditeur du nœud coupées |
| Erreur humaine ou corruption, site intact | 5 minutes (restauration à un instant depuis le seau `-pg`) | 1 à 4 heures |
| Perte du site | Base : 20 minutes ; fichiers : 6 heures | 8 à 24 heures |
| Organisation supprimée par erreur | Celle du point de restauration | 1 jour : restauration de la cellule sur la recette, puis export de l'organisation ; pas de restauration sélective en version 1 |
| Donnée effacée à la demande | — | Disparue du site aussitôt, des copies hors site en 36 jours au plus |

## Rectification et effacement

- Rectification (art. 21 de la loi organique 2004-63) : la donnée se corrige dans l'application ; l'ancienne valeur disparaît des copies hors site en 36 jours au plus.
- Effacement d'une organisation : la base et les fichiers sur site sont effacés aussitôt ; les copies hors site expirent au bout de 36 jours.
- L'attestation d'effacement n'est émise qu'à l'expiration des copies hors site (36 jours après l'effacement).
- Les lignes du journal d'audit restent, pour l'obligation de traçabilité ; elles ne contiennent aucun contenu de document ni de donnée.
- Destruction (art. 45) : constat d'huissier en présence d'un expert désigné par l'INPDP, organisé si l'organisation le demande.
