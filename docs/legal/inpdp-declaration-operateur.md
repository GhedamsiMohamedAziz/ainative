# Déclaration préalable de l'exploitant à l'INPDP

Déclaration de l'exploitant de la plateforme au titre de la loi organique n° 2004-63 du 27 juillet 2004.
Les champs `<à compléter>` sont remplis par l'exploitant. Le texte est relu par un juriste avant dépôt. `<à compléter : nom du juriste, date de relecture>`

## Calendrier

- Dépôt au moins un mois avant M2 (premier pilote réel sur `c1`).
- Le prompt P5 retient (D 1.5) : déclaration préalable (art. 7) ; accord tacite après un mois de silence ; traiter sans déclaration expose aux sanctions de l'art. 90. À confirmer par un juriste.
- Aucune donnée réelle sur la cellule `c1` avant l'échéance de ce délai.
- La date de dépôt et la référence de l'accusé vont dans la section `## Dépôts` de `registre-traitements.md`.

## Déclarant

| Champ | Valeur |
|---|---|
| Raison sociale | `<à compléter>` |
| Identifiant unique | `<à compléter>` |
| Adresse du siège en Tunisie | `<à compléter>` |
| Représentant légal | `<à compléter>` |
| Contact pour la protection des données | `<à compléter>` |

## Traitements déclarés

Les six traitements du registre (`registre-traitements.md`) : comptes, fichiers, tables, exécutions d'agent, journaux techniques, sauvegardes.
Pour chacun : finalité, catégories de données, durée, lieu et destinataires, tels qu'écrits dans le registre.

## Personnes concernées

- Membres des organisations clientes (comptes).
- Personnes citées dans les documents et tables que les organisations confient à la plateforme : l'organisation cliente déclare ces traitements elle-même (`inpdp-kit-organisation.md`).

## Données sensibles

Aucune pendant le pilote. Les données de santé, les opinions, l'origine, l'appartenance syndicale et les antécédents judiciaires (art. 13 à 15) sont exclues du pilote. L'agent « RH » et toute table de ces catégories sont hors pilote.

## Lieu et transferts

- Hébergement en Tunisie : grappe chez `<à compléter>` ; machine hors site chez `<à compléter>`, sur un autre site en Tunisie.
- Aucun transfert à l'étranger par défaut ; politique d'IA `local-only` par défaut.
- Tout transfert éventuel suit `politique-transfert.md` : autorisation avant le transfert.

## Mesures de sécurité

- Chiffrement en transit : TLS 1.3 à l'entrée ; WireGuard entre les nœuds.
- Disques chiffrés ; secrets de plateforme chiffrés dans etcd ; clé maîtresse hors des sauvegardes, en deux copies sous séquestre.
- Isolation entre organisations dans la base ; refus par défaut du réseau ; sortie par un seul proxy.
- Contrôle d'accès : MFA pour `owner` et `admin` ; comptes d'exploitation nominatifs ; aucun contenu lu par l'exploitant sans accès support accordé par l'`owner` (24 h au plus, audité).
- Traçabilité : journal d'audit applicatif et journal d'audit de l'API Kubernetes ; journaux sans contenu.
- Sauvegarde hors site par tirage, en ajout seul, en Tunisie ; exercice de restauration mensuel chronométré.

## Conservation

Durées de `conservation.md`.

## Droits des personnes

- Accès et rectification : par l'organisation cliente, dans l'application.
- Contact de l'exploitant : `<à compléter>`.

## Pièces jointes

- `registre-traitements.md`
- `conservation.md`
- `politique-transfert.md`
- `analyse-impact-agents.md`
- Formulaire officiel de l'INPDP, rempli : `<à compléter>`
