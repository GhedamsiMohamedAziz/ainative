# Registre des traitements de l'exploitant

Tenu par l'exploitant de la plateforme. Le registre est une bonne pratique : la loi organique 2004-63 exige la déclaration préalable, pas le registre (D 1.5).
Aucune donnée personnelle réelle dans ce fichier. Les champs `<à compléter>` sont remplis par l'exploitant avant dépôt.

## Responsable et contact

| Champ | Valeur |
|---|---|
| Exploitant (raison sociale, identifiant unique) | `<à compléter>` |
| Adresse en Tunisie | `<à compléter>` |
| Personne chargée de la protection des données | `<à compléter>` |
| Hébergeur de la grappe (en Tunisie) | `<à compléter>` (choix de P5-T013) |
| Hébergeur de la machine hors site (autre site en Tunisie) | `<à compléter>` (choix de P5-T013) |

Qualification de l'exploitant (responsable du traitement ou sous-traitant au sens de l'art. 20), traitement par traitement : à confirmer par un juriste. Pour le contenu des organisations (fichiers, tables, exécutions d'agent), le contrat de sous-traitance type le place en sous-traitant de l'organisation cliente.

## Traitements

Lieu de tous les traitements : Tunisie (grappe et machine hors site). Aucun transfert à l'étranger par défaut (`politique-transfert.md`).
Base légale : `<à compléter>` par un juriste pour chaque ligne ; la colonne indique le fondement contractuel retenu par le projet.

| Traitement | Finalité | Base légale | Catégories de données | Durée | Lieu | Destinataires |
|---|---|---|---|---|---|---|
| Comptes | Authentifier les membres d'une organisation, gérer leurs rôles, invitations et facteurs d'authentification | Contrat de service avec l'organisation ; `<à compléter>` | Identité (nom, adresse électronique), rôle, appartenance, données d'authentification | Durée du contrat ; à l'effacement : site aussitôt, copies hors site 36 jours | Tunisie | Membres de l'organisation selon leurs rôles ; exploitant pour l'administration des comptes |
| Fichiers | Stocker, éditer, partager et versionner les documents de l'organisation | Contrat de sous-traitance ; `<à compléter>` | Contenu des documents, métadonnées (nom, taille, dates, versions, partages) | Durée du contrat ; fichiers supprimés gardés 35 jours hors site ; à l'effacement : site aussitôt, copies hors site 36 jours | Tunisie | Membres de l'organisation selon leurs droits ; exploitant seulement sous accès support accordé par l'`owner` (24 h au plus, audité) |
| Tables | Importer, structurer et interroger les données de l'organisation (Data Studio) | Contrat de sous-traitance ; `<à compléter>` | Lignes de table importées par l'organisation ; historique des lignes ; zone brute | Durée du contrat ; historique des lignes 30 jours ; zone brute 7 jours (réglages `settings.retention`) | Tunisie | Membres de l'organisation selon les droits par table ; exploitant seulement sous accès support |
| Exécutions d'agent | Exécuter les agents de l'organisation ; proposer des écritures soumises à approbation humaine | Contrat de sous-traitance ; `<à compléter>` | Étapes d'exécution, contenu lu ou produit par l'agent (`run_steps.payload`), approbations, enregistrements | Contenu des étapes 30 jours ; enregistrements 30 jours (réglages `settings.retention`) | Tunisie | Membres de l'organisation ; décideurs des approbations ; exploitant seulement sous accès support |
| Journaux techniques | Exploiter et sécuriser la plateforme ; tracer les actes d'exploitation | `<à compléter>` | Horodatage, adresse source, hôte, méthode, chemin sans chaîne de requête, statut, durées ; aucun contenu, aucun jeton | Journaux 30 jours ; métriques 15 jours ; audit de l'API Kubernetes 30 jours | Tunisie | Exploitant (comptes nominatifs) |
| Sauvegardes | Restaurer la plateforme après incident | Contrat de sous-traitance ; `<à compléter>` | Copie de la base et des fichiers des lignes ci-dessus ; ancres d'audit | Base : 35 jours sur site, 36 jours hors site ; ancres d'audit sans limite | Tunisie (grappe et machine hors site sur un autre site) | Exploitant, pour les exercices de restauration et les restaurations réelles |

Le journal d'audit applicatif (`audit_events`) ne contient aucun contenu de document ni de donnée. Sa durée de conservation est un point ouvert (référentiel 14.2, point 5). `<à compléter>`

## Dépôts

Déclarations déposées à l'INPDP (déclaration de l'exploitant, kit de l'organisation pilote), au moins un mois avant M2. Rempli par P5-T027.

| Date | Pièce déposée | Référence de l'accusé de dépôt |
|---|---|---|

## Incidents

Incidents de sécurité qui touchent des données d'organisation (fiche `cross-tenant-leak.md`, D 9.5) : date, nature, catégories de données concernées, mesures. Aucun contenu.

| Date | Nature | Catégories de données concernées | Mesures |
|---|---|---|---|
