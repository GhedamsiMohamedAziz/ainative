# Contrat type de sous-traitance de données personnelles

Entre l'organisation cliente (responsable du traitement) et l'exploitant de la plateforme (sous-traitant). Version arabe : `contrat-sous-traitance.ar.md`.
Contrat type à relire par un juriste avant signature. Les champs `<à compléter>` sont remplis à la signature.
Un chiffre de ce contrat ne change qu'avec un avenant.

## Parties

| Partie | Raison sociale | Identifiant unique | Adresse | Représentant |
|---|---|---|---|---|
| Responsable du traitement (l'organisation) | `<à compléter>` | `<à compléter>` | `<à compléter>` | `<à compléter>` |
| Sous-traitant (l'exploitant) | `<à compléter>` | `<à compléter>` | `<à compléter>` | `<à compléter>` |

## Objet

- L'exploitant héberge et exploite pour l'organisation une plateforme de travail : documents, tables de données, agents d'IA.
- Il traite les données de l'organisation pour son compte, dans les limites qu'elle fixe (art. 20 de la loi organique n° 2004-63).
- Il n'utilise pas ces données à d'autres fins.

## Hébergement en Tunisie

- La grappe est hébergée en Tunisie.
- La sauvegarde hors site est conservée sur un autre site, en Tunisie.
- Le modèle d'IA tourne sur un serveur local, en Tunisie : politique `local-only` par défaut.
- Aucun transfert à l'étranger sans autorisation préalable. La bascule vers `api-allowed` est un acte de l'`owner`, avec MFA, audité, avec une référence d'autorisation.

## Sous-traitants

| Sous-traitant ultérieur | Rôle | Lieu |
|---|---|---|
| `<à compléter>` | Hébergement de la grappe | Tunisie |
| `<à compléter>` | Hébergement de la machine de sauvegarde hors site | Tunisie, autre site |

Conditions d'ajout d'un sous-traitant ultérieur : `<à compléter par un juriste>`.

## Accès de l'exploitant

- L'exploitant ne lit aucun contenu de l'organisation sans un accès support accordé par son `owner`.
- Un accès support dure 24 heures au plus et il est audité.
- Les comptes d'exploitation sont nominatifs.

## Sécurité

- Chiffrement en transit (TLS 1.3 ; WireGuard entre les nœuds) ; disques chiffrés.
- Isolation des données de chaque organisation dans la base ; refus par défaut du réseau.
- MFA pour les rôles `owner` et `admin`.
- Journal d'audit ; journaux techniques sans contenu de document ni de donnée.
- Sauvegarde hors site par tirage, en Tunisie ; exercice de restauration mensuel chronométré.
- Information écrite de l'`owner` après un incident de sécurité qui touche les données de l'organisation : date, nature, catégories de données concernées, mesures prises.
- Information écrite de l'`owner` après une restauration réelle : instant restauré, durée, perte de données.

## Perte de données et reprise

Chiffres de B.6.5, recopiés tels quels. La durée de reprise mesurée par le dernier exercice mensuel remplace l'annonce.

<!-- B.6.5 -->
| Événement | Perte maximale de données | Reprise annoncée |
|---|---|---|
| Pod perdu | 0 | Moins d'une minute |
| Nœud perdu | 0 pour une écriture acquittée | 1 à 5 minutes ; sessions d'éditeur du nœud coupées |
| Erreur humaine ou corruption, site intact | 5 minutes (restauration à un instant depuis le seau `-pg`) | 1 à 4 heures |
| Perte du site | Base : 20 minutes ; fichiers : 6 heures | 8 à 24 heures |
| Organisation supprimée par erreur | Celle du point de restauration | 1 jour : restauration de la cellule sur la recette, puis export de l'organisation ; pas de restauration sélective en version 1 |
| Donnée effacée à la demande | — | Disparue du site aussitôt, des copies hors site en 36 jours au plus |

Durées de conservation des journaux et des sauvegardes : annexe `conservation.md`.

## Données sensibles

- Exclues du pilote : données de santé, opinions, origine, appartenance syndicale, antécédents judiciaires (art. 13 à 15 de la loi organique n° 2004-63).
- L'agent « RH » et toute table de ces catégories sont hors pilote.
- L'organisation n'importe aucune donnée de ces catégories pendant le pilote.

## Export

- L'`owner` demande l'export des données de l'organisation, avec MFA.
- L'exploitant remet l'archive et son empreinte.

## Effacement et attestation

1. Après l'export, l'organisation est suspendue, puis supprimée par l'exploitant, avec MFA.
2. Les données disparaissent du site aussitôt : base, fichiers, index, traces, enregistrements.
3. Les copies hors site expirent au bout de 36 jours.
4. L'attestation d'effacement est remise à ce moment, en français et en arabe. Elle n'est jamais émise avant l'expiration des copies hors site.
5. Les lignes du journal d'audit restent, pour l'obligation de traçabilité ; elles ne contiennent aucun contenu de document ni de donnée.
6. Si l'organisation le demande, la destruction est constatée par huissier en présence d'un expert désigné par l'INPDP (art. 45).

## Durée et modification

- Durée : celle du contrat de service `<à compléter>`.
- Toute modification d'un chiffre de ce contrat passe par un avenant signé.
- Droit applicable et juridiction compétente : `<à compléter par un juriste>`.

## Signatures

| Partie | Nom du signataire | Date | Signature |
|---|---|---|---|
| L'organisation | `<à compléter>` | `<à compléter>` | |
| L'exploitant | `<à compléter>` | `<à compléter>` | |
