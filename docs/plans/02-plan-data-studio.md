# Projet Aziz — Plan du produit 2 : Data Studio

> Version 1.0 — 17 décembre 2026. Plan de décision du deuxième produit. Il complète le document d'ensemble (`00-ensemble.md`) sans le répéter : mêmes jalons, mêmes chiffres, mêmes mots.
> Il résume une simulation à blanc : aucun code n'a été écrit, et les charges en jours sont des estimations produites par cette simulation, pas des mesures.
> Les graphes sont écrits en Mermaid ; ils s'affichent dans GitHub, GitLab, VS Code, Obsidian et la plupart des lecteurs Markdown.

## 1. En bref

- **Ce qu'il fait.** Le Data Studio prend un classeur Excel tenu à la main et en fait des tables propres dans une vraie base de données (PostgreSQL), reliées entre elles et contrôlées. Un modèle d'IA propose le rangement, un programme le vérifie, un humain décide.
- **Ensuite.** Les tables se consultent et se corrigent dans une grille, s'interrogent par une question en français ou en arabe, et servent aux agents du produit 3, qui y lisent et y proposent des écritures soumises à approbation.
- **Pour qui.** Dans le scénario « Société Pilote » : la comptable qui dépose le classeur de factures, l'administratrice qui approuve la migration, puis les 40 membres selon les droits de chaque table.
- **Ce que la simulation a changé.** Le plan d'origine prévoyait environ 100 jours-personne ; la simulation en trouve 163. Le travail sous-estimé n'est pas l'IA : c'est lire un classeur « humain » (titres fusionnés, lignes de total, plusieurs blocs par feuille), dédoublonner des noms en français et en arabe, et prouver ce qu'est devenue chaque ligne.
- **Trois blocages levés.** Le format du plan de migration ne savait pas décrire le classeur du scénario ; il laissait le modèle écrire des commandes exécutées par la base ; aucun agent ne pouvait écrire une ligne. Les trois sont corrigés (section 5).
- **Charge.** 20 lots retenus : 163 jours-personne probables, entre 104 (optimiste) et 237 (pessimiste). C'est la deuxième partie la plus lourde de la version 1, après l'infrastructure.
- **Durée.** Environ 12 mois-personne, soit six mois pour deux développeurs avec la règle de calcul du document d'ensemble (18 jours productifs par mois, 75 % d'efficacité). Livraison en trois temps : une feuille à M1 (vers la semaine 10), le classeur complet à M3 (semaine 23), les écritures d'agents complètes à M4 (semaine 29).
- **Risque 1, le délai.** Probabilité 5 sur 5, impact 4 sur 5. Parade : connecteurs vers des bases externes reportés, trois classeurs réels du pilote obtenus avant de commencer.
- **Risque 2, le classeur réel et le modèle local.** Un classeur plus sale que celui de la simulation, ou un modèle local médiocre en français et en arabe (4 et 4 chacun). Parade : le produit fonctionne modèle coupé, le modèle ne fait qu'affiner.
- **Risque 3, la fuite entre organisations par une requête libre.** Probabilité 3, impact 5. Parade : un compte de lecture par organisation dans la base, tests d'isolation rejoués à chaque modification du code.

## 2. Ce que le pilote verra, jalon par jalon

Un jalon est une livraison que le pilote peut essayer. M0 à M7 sont les jalons du pilote ; E1 à E3 sont les paliers de montée en charge, menés en parallèle. Une **organisation** est un client isolé (une entreprise ou une administration) ; un **schéma** est le compartiment de la base de données réservé à une organisation ; une **cellule** est un ensemble complet de serveurs qui sert un nombre borné de comptes.

| Jalon | Semaines | Ce que le Data Studio livre | Ce que le pilote voit |
|---|---|---|---|
| M0 | 1 à 3 | Essai S4 : lecture du classeur, grille de 100 000 lignes, étanchéité des requêtes | Rien encore ; ses classeurs réels servent à l'essai |
| M1 | 4 à 10 | Une feuille de 5 000 lignes : chargement, profil, plan d'une ou deux tables, revue simple, approbation, application en une seule opération, retrait ; vue de 100 lignes ; outils de lecture, d'export Excel et d'écriture par lot de changements (un ensemble de lignes proposé et approuvé en une fois) pour l'agent | Une feuille de son vrai classeur devient une table après son accord ; l'agent y écrit des lignes approuvées et dépose un Excel |
| M2 | 11 à 15 | Droits par table à deux niveaux ; mise à jour d'une ligne « saisie » qui ne peut pas se produire deux fois | Les factures ne sont visibles que de ceux qui doivent les voir ; une facture saisie chez le fournisseur est marquée une seule fois |
| M3 | 16 à 23 | Classeur de 6 feuilles et 80 000 lignes : détection de structure, dédoublonnage, compilateur complet, suivi ligne à ligne, rapport, retrait pendant 30 jours, grille, historique, question en langage naturel, migration proposable par un agent | Son classeur entier est migré ; il corrige dans une grille et pose ses questions en français ou en arabe |
| M4 | 24 à 29 | Approbations groupées, annulation d'un lot de changements, compte de lecture propre à chaque agent | Un seul accord par matin pour les lignes de l'agent ; un lot de changements se défait d'un geste |
| M5 | 30 à 35 | Lien entre les colonnes d'une table et les paramètres d'une tâche apprise par l'extension | Les factures de la base alimentent la tâche rejouée sur le portail du fournisseur |
| M6 | 36 à 40 | Rien de propre au Data Studio | — |
| E1 | 16 à 29 | Rien de propre au Data Studio | Le même scénario tourne sur plusieurs copies du service |
| E2 | 36 à 40 | Mesure du nombre de schémas et de comptes de base qu'une cellule supporte | Rien ne change pour lui |
| E3 | 41 à 46 | Scénario rejoué sous charge ; isolation rejouée à 2 500 schémas par l'équipe d'infrastructure | Rien ne change pour lui |
| M7 | 47 à 52 | Documentation du Data Studio | Version 1.0 publiée |

## 3. Comment il fonctionne

Le principe tient en une phrase : **le modèle propose, un programme vérifie, un humain décide**. Aucune commande écrite par le modèle n'est exécutée en écriture par la base.

1. **Lire sans rien perdre.** Le fichier vient du Drive (l'espace de fichiers de l'organisation). Sa version est épinglée 30 jours : c'est exactement elle qui est lue, même si quelqu'un modifie le classeur entre-temps. La lecture se fait dans un processus isolé, cellule par cellule, en gardant la valeur, son type (une vraie date n'est pas un texte « 03/04/26 »), le texte affiché, la présence d'une formule et les cellules fusionnées. Ce dépôt temporaire s'appelle la **zone brute** ; il est effacé après 7 jours. Plafond : 50 Mo ou 2 millions de cellules par source.
2. **Comprendre la feuille.** La détection de structure trouve, pour chaque feuille, les lignes d'en-tête, le début et la fin des données, les lignes de total, les blocs posés côte à côte, les colonnes à recopier vers le bas.
3. **Profiler.** Pour chaque colonne : vides, valeurs distinctes, formats de date et de montant, part d'écriture arabe, chiffres arabes, clés possibles, liens probables entre feuilles. Quand une ambiguïté ne peut pas être levée par les données (jour ou mois en premier, « 1.234 » en dinars ou en millimes), le Data Studio pose une **question ouverte** ; il ne choisit jamais en silence.
4. **Proposer un plan de migration.** Un plan de base est calculé sans modèle (une table par bloc, types tirés du profil). Le modèle d'IA l'affine : noms, relations, découpages. Il reçoit un résumé de chaque feuille avec quelques échantillons, jamais le classeur entier, et répond dans un format imposé. Il ne peut choisir ses transformations que dans un **catalogue fermé** d'une quinzaine d'opérations nommées (date, montant en dinars à trois décimales, chiffres arabes, téléphone tunisien, matricule fiscal…).
5. **Dédoublonner avec l'humain.** Les variantes d'un même client (« STE EL AMEN », « Sté El Amen SARL », « شركة الأمان ») sont regroupées en grappes. Aucune fusion n'est automatique : chaque grappe est validée, et une table de correspondance garde la trace des fusions.
6. **Essayer à blanc.** Le compilateur (le programme qui traduit le plan en opérations de base) exécute le plan dans un schéma d'essai. Le rapport donne un statut à chaque ligne du classeur (écrite, fusionnée, rejetée, ignorée) et compare les totaux de contrôle, par exemple les lignes « TOTAL 2019 » du classeur. Les lignes rejetées sont exportées dans un classeur du Drive.
7. **Faire relire, puis appliquer.** Chaque correction crée une nouvelle version du plan et relance l'essai. L'application demande une approbation liée à l'empreinte du plan relu (une signature calculée sur son contenu exact) : ce qui a été relu est ce qui est appliqué, en une seule opération, tout ou rien. Pendant 30 jours, la migration peut être **retirée** : ses tables partent dans une archive, avec la liste des écritures faites depuis.
8. **Utiliser.** Grille d'édition, question en langage naturel (exécutée en lecture seule, 10 secondes et 10 000 lignes au plus, requête affichée), outils pour l'assistant et les agents. Toute écriture est gardée 30 jours dans un historique et peut être annulée.

```mermaid
flowchart TB
    subgraph DRIVE["Fichiers de l'organisation (produit 1)"]
        F["Classeur Excel ou CSV<br/>version épinglée 30 jours"]
        X["Classeurs produits<br/>rejets, exports, rapports"]
    end
    subgraph DS["Data Studio, dans le service api"]
        L["1. Lecture isolée<br/>cellule par cellule"]
        S["2. Détection de structure<br/>en-têtes, totaux, blocs"]
        P["3. Profilage<br/>formats, doublons, clés"]
        PL["4. Plan de migration<br/>catalogue fermé de transformations"]
        C["6. Compilateur et essai à blanc<br/>un statut par ligne du classeur"]
        R["5 et 7. Revue humaine<br/>questions, doublons, avant et après"]
        A["7. Application<br/>après approbation"]
    end
    IA["Modèle d'IA<br/>local par défaut"]
    subgraph BASE["Base de l'organisation (PostgreSQL)"]
        RAW[("Zone brute<br/>effacée à 7 jours")]
        TRY[("Schéma d'essai")]
        T[("Tables de l'organisation")]
        H[("Historique des lignes<br/>30 jours")]
        ARC[("Archive des migrations retirées<br/>30 jours")]
    end
    subgraph USAGE["8. Usages"]
        G["Grille d'édition"]
        Q["Question en langage naturel<br/>lecture seule, 10 secondes"]
        O["Outils pour l'assistant et les agents<br/>lecture, export, lots de changements"]
    end
    F --> L --> RAW
    RAW --> S --> P --> PL
    PL -. "résumé par feuille" .-> IA
    IA -. "noms, relations, questions" .-> PL
    PL --> C --> TRY
    C --> R
    R -- "correction = nouvelle version" --> PL
    R --> A
    TRY --> A --> T
    C -- "rejets" --> X
    T --> G
    T --> Q
    T --> O
    Q -. "description des tables" .-> IA
    G --> H
    O --> H
    O -- "export" --> X
    T -. "retrait" .-> ARC
```

## 4. Le parcours type

Scénario « Société Pilote », troisième jour : le classeur `Clients_Factures_2019-2026.xlsx` (6 feuilles, environ 80 000 lignes, dont 3 200 clients avec environ 700 doublons). La comptable prépare ; l'administratrice applique. La boucle du bas montre le quatrième jour, quand l'agent de facturation écrit dans les tables.

```mermaid
sequenceDiagram
    autonumber
    actor C as Comptable
    actor AD as Administratrice
    participant P as Portail
    participant D as Data Studio
    participant F as Fichiers
    participant B as Base de l'organisation
    participant M as Modèle d'IA
    participant AG as Agent facturation
    C->>F: Dépose le classeur de 80 000 lignes
    C->>P: « Ouvrir dans le Data Studio »
    P->>D: Créer une source à partir du fichier
    D->>F: Épingler la version et la lire
    D->>B: Charger en zone brute, détecter la structure, profiler
    D->>M: Résumé par feuille
    M-->>D: Noms, relations, questions ouvertes
    D->>B: Compiler le plan et l'essayer à blanc
    D-->>P: Rapport, statut de chaque ligne, totaux de contrôle
    C->>P: Répond aux questions, valide les grappes de doublons
    P->>D: Nouvelle version du plan
    D->>B: Nouvel essai à blanc
    AD->>P: Demande l'application du plan relu
    D-->>AD: Approbation liée à l'empreinte du plan
    AD->>P: Approuve
    D->>B: Déplacer les tables essayées, en une seule opération
    D-->>P: Classeur marqué « migré vers clients, factures, paiements »
    C->>P: Corrige dans la grille, pose une question
    D->>B: Requête en lecture seule, 10 secondes au plus
    loop Chaque matin à partir de M4
        AG->>D: Propose un lot de lignes de factures
        D-->>AD: Un seul accord demandé, différences affichées
        AD->>P: Approuve le lot
        D->>B: Écrire les lignes, garder l'historique
        AG->>D: Demande le rapport du mois
        D->>F: Dépose le classeur Excel du rapport
    end
```

## 5. Ce que la simulation a trouvé

La simulation a relevé 32 trous dans le plan d'origine pour ce produit. Les 17 ci-dessous changent ce qui est construit ; les autres sont des précisions reprises dans le référentiel commun.

| n° | Trou du plan d'origine | Correction retenue |
|---|---|---|
| 1 | Le format du plan de migration ne savait pas dire « fusionner les clients en double », « garder une table de correspondance », « créer une clé », « découper une feuille », « éclater une cellule à plusieurs valeurs » | Plan de migration en version 2, qui exprime ces cas, porte un numéro de version et une empreinte |
| 2 | Le plan laissait le modèle écrire une transformation libre, exécutée avec le droit de créer et de supprimer des tables : un classeur piégé pouvait la détourner | Catalogue fermé de transformations nommées ; aucune commande écrite par le modèle n'est exécutée en écriture |
| 3 | Aucune étape pour comprendre la forme d'une feuille avant d'en profiler les colonnes | Détection de structure ajoutée entre la lecture et le profilage |
| 4 | Charger le classeur « tout en texte » effaçait l'information qui lève les ambiguïtés (vraie date ou texte) | Zone brute qui garde valeur, type, texte affiché, formule et fusions |
| 5 | Dédoublonnage français et arabe sans règle ni écran, alors que 700 grappes sont à valider | Validation humaine en masse, aucune fusion automatique ; un nom arabe et un nom latin ne se rapprochent que par matricule fiscal ou téléphone, sinon question ouverte |
| 6 | Le critère de réussite « lignes écrites + rejetées = lignes lues » est faux dès qu'on fusionne des doublons ou qu'on ignore des totaux | Chaque ligne du classeur reçoit exactement un statut, prouvé par un suivi ligne à ligne |
| 7 | « Retour arrière 30 jours » n'était pas défini | C'est le retrait de la migration vers une archive, avec la liste des écritures faites depuis ; refusé si une table plus récente en dépend. Ce n'est pas un voyage dans le temps |
| 8 | L'isolation reposait sur un schéma nommé d'après le nom de l'organisation et un « rôle en lecture seule » unique | Schéma à nom opaque ; connexion sous un compte de lecture propre à chaque organisation ; une seule instruction, lecture seule, délai de 10 secondes imposé aussi par notre service, plafond de lignes |
| 9 | Un fichier du Drive ne pouvait pas servir de source, et aucune fonction ne rendait le contenu exact d'une version | Source = fichier du Drive à version épinglée 30 jours, fourni par le produit 1 |
| 10 | Aucun outil ne permettait à un agent d'écrire une ligne ; la table des factures fournisseurs ne pouvait pas être créée sans classeur | Écriture par lot de changements, approuvé une fois, avec historique et annulation ; création d'une table sans source |
| 11 | Les approbations arrivaient après le Data Studio, qui en dépend pour appliquer une migration | Approbations remontées dans le socle commun, avant M1 |
| 12 | Aucun droit par table : après migration, les 40 membres auraient lu les factures | Deux niveaux par table (tous les membres, ou administrateurs seulement, ce dernier par défaut) ; liste de tables fixée pour chaque agent |
| 13 | Rien ne réglait l'envoi de données personnelles au modèle | Modèle local : échantillons réels. Modèle en API (servi par un fournisseur extérieur) : échantillons masqués par forme sauf accord tracé ; pour une question, le modèle ne reçoit que la description des tables |
| 14 | Un agent pouvait recevoir 10 000 lignes en réponse, et une migration de plusieurs minutes n'avait pas d'outil de suivi | 200 lignes ou 20 Ko au plus en réponse directe, export vers le Drive au-delà ; outil de suivi de la migration |
| 15 | Le sort des lignes rejetées n'était pas dit | Export des rejets en classeur dans le Drive, correction à la source, nouvel essai |
| 16 | L'essai S4 comparait trois options de grille, dont une seule tenait sur le papier : les deux outils tout faits ne travaillent pas sur des tables créées par notre migration | Grille maison confirmée ; l'essai mesure la lecture du classeur, la grille et l'étanchéité des requêtes |
| 17 | Les connecteurs vers des bases externes ne traitaient ni le chemin réseau, ni le risque de rebond vers nos propres services, ni les sources très volumineuses | Reportés après la version 1 (section 10) |

## 6. Ce qui le relie aux deux autres produits et au socle

Une couture est un point où un produit appelle l'autre. Les numéros sont ceux du référentiel commun. Un **skill** est une suite d'instructions versionnée donnée à un agent ; une **tâche navigateur** est le rejeu d'un skill dans le Chrome d'un membre.

| n° | Couture | Avec | Ce que le Data Studio reçoit ou fournit | Jalon |
|---|---|---|---|---|
| 6 | Fichier du Drive → source | Bureautique | Reçoit la version épinglée et la lecture du classeur | M1 |
| 7 | Table → fichier Excel du Drive | Bureautique | Fournit l'export ; valeurs seules, formules neutralisées | M1 |
| 8 | Lien fichier ↔ table | Bureautique | Fournit la mention « migré vers… » affichée sur le fichier | M3 |
| 9 | Questions communes fichiers et données | Bureautique | Fournit à l'assistant ses outils de lecture ; la réponse cite la table | M3 |
| 10, 20 | Une seule porte vers le modèle d'IA | Bureautique | Reçoit l'appel au modèle, qui applique la politique IA de l'organisation | M1 |
| 11 | Approbation commune | Socle | Reçoit la boîte d'approbations pour les migrations et les lots | M1 |
| 12 | Exécution commune | Socle | Reçoit le suivi des travaux longs (import, plan, essai, migration) | M1 |
| 28 | Schéma créé au premier usage | Socle | Fournit la création du schéma et des comptes de base de l'organisation | M1 |
| 3, 4 | Droits et journal communs | Socle | Fournit le niveau d'accès de chaque table ; écrit ses événements dans le journal d'audit, sans contenu | M1, puis M4 |
| 26 | Règle des trois | Socle | Déclare, pour chaque outil, s'il rend des données privées ou un contenu qu'un tiers a pu écrire | M1, puis M4 |
| 13 | Écriture de lignes par un agent | Agents | Fournit le lot de changements, l'historique et l'annulation | M1 |
| 16 | Retour de l'extension | Agents | Fournit la mise à jour unique de la ligne « saisie » | M2 |
| 18 | Paramètres d'un skill ↔ colonnes | Agents | Fournit les valeurs lues dans les tables, montrées en entier avant l'envoi | M2, puis M5 |
| 27 | Compte de lecture de l'agent | Agents | Fournit un compte de base limité aux tables confiées à l'agent | M4 |
| 23 | Sauvegarde commune | Infrastructure | L'exercice de restauration inclut une table migrée | M2 |

```mermaid
flowchart LR
    subgraph B["Produit 1 — Bureautique et IA"]
        DRV["Fichiers du Drive"]
        CHAT["Porte unique vers le modèle d'IA"]
        ASS["Assistant du portail"]
    end
    subgraph D["Produit 2 — Data Studio"]
        SRC["Sources et migration"]
        TAB["Tables, grille, historique"]
        OUT["Outils de données"]
    end
    subgraph A["Produit 3 — Agents et extension Chrome"]
        AG["Agents embauchés"]
        EXT["Extension Chrome"]
    end
    subgraph T["Socle commun"]
        APP["Approbations et notifications"]
        RUN["Exécutions et file de tâches"]
        AUT["Droits et journal d'audit"]
        PROV["Création des organisations"]
    end
    DRV -- "6 : version épinglée" --> SRC
    OUT -- "7 : export Excel" --> DRV
    TAB -. "8 : « migré vers… »" .-> DRV
    SRC -- "10, 20 : résumé par feuille" --> CHAT
    ASS -- "9 : questions sur les tables" --> OUT
    SRC --> TAB --> OUT
    AG -- "13 : lots de lignes" --> OUT
    EXT -- "16 : ligne marquée « saisie »" --> OUT
    OUT -- "18 : valeurs des tâches navigateur" --> AG
    TAB -- "27 : compte de lecture par agent" --> AG
    SRC -- "11 : migration à approuver" --> APP
    OUT -- "11 : lot à approuver" --> APP
    SRC -- "12 : travaux longs" --> RUN
    PROV -- "28 : schéma au premier usage" --> TAB
    TAB -- "3, 4 : accès par table, événements" --> AUT
```

## 7. Lots de travail et charge

Les jours sont des jours-personne d'un développeur senior assisté d'agents de code. La colonne « Jalon » indique où le lot commence et où il se termine ; la simulation n'a pas découpé les jours d'un lot entre jalons. Risque : de 1 (faible) à 5 (fort).

| Lot | Titre | Jalon | Optimiste | Probable | Pessimiste | Risque |
|---|---|---|---|---|---|---|
| DAT-01 | Essai S4 : lecture du classeur de 80 000 lignes, grille de 100 000 lignes, étanchéité des requêtes | M0 | 3 | 4 | 6 | 2 |
| DAT-02 | Comptes de base par organisation, schéma à nom opaque, requête libre encadrée, tests d'isolation | M1 | 5 | 8 | 13 | 4 |
| DAT-03 | Source fichier : ouverture depuis le Drive, version épinglée, lecture Excel et CSV, zone brute, plafonds | M1, complété à M3 | 5 | 8 | 12 | 3 |
| DAT-04 | Détection de structure : en-têtes sur plusieurs lignes, cellules fusionnées, totaux, blocs multiples | M3 | 4 | 7 | 12 | 4 |
| DAT-05 | Profilage : formats, écritures arabe et latine, clés candidates, liens entre feuilles | M1, complété à M3 | 5 | 8 | 12 | 3 |
| DAT-06 | Catalogue de transformations sûres : dates, dinar à 3 décimales, chiffres arabes, téléphone, matricule fiscal | M1, complété à M3 | 4 | 6 | 9 | 2 |
| DAT-07 | Dédoublonnage français et arabe : normalisation, grappes de doublons, table de correspondance | M3 | 5 | 9 | 15 | 4 |
| DAT-08 | Plan de migration version 2 : format, vérificateur, versions, empreinte | M1, complété à M3 | 3 | 5 | 8 | 3 |
| DAT-09 | Compilateur du plan : ordre de chargement, clés générées, découpage, liens entre tables, suivi ligne à ligne | M1, complété à M3 | 7 | 11 | 15 | 4 |
| DAT-10 | Essai à blanc et rapport : statut par ligne, totaux de contrôle, export des rejets | M1, complété à M3 | 4 | 7 | 10 | 3 |
| DAT-11 | Proposition du plan par l'IA : plan de base sans modèle, appels au modèle, masquage, réponse contrainte, jeu d'évaluation | M1, complété à M3 | 8 | 12 | 15 | 5 |
| DAT-12 | Écran de revue : schéma, correspondances, avant et après, questions, doublons en masse, français et arabe | M1 (simple), M3 | 8 | 12 | 15 | 3 |
| DAT-13 | Application en une transaction, retrait pendant 30 jours, empreintes | M1, complété à M3 | 5 | 8 | 12 | 4 |
| DAT-14 | Lecture et écriture de lignes, historique : pagination, filtres, détection de conflit, annulation | M1 (vue), M3 | 6 | 9 | 13 | 3 |
| DAT-15 | Grille d'édition du portail : saisie par type, relations, droite à gauche, collage, export | M3 | 8 | 12 | 15 | 3 |
| DAT-16 | Droits par table : humains à deux niveaux, compte de lecture par agent | M2, puis M4 | 3 | 5 | 8 | 3 |
| DAT-17 | Question en langage naturel : description des tables au modèle, exécution bornée, requête affichée, 30 questions d'évaluation | M3 | 5 | 8 | 12 | 3 |
| DAT-18 | Outils de données pour l'assistant et les agents : lecture, export vers le Drive, migration suivie | M1, complété à M3 | 5 | 7 | 10 | 3 |
| DAT-19 | Écritures de lignes par un agent : lots de changements, approbation groupée, rejeu sans double effet, table sans source | M1, complété à M4 | 6 | 9 | 13 | 4 |
| DAT-22 | Recette sur le classeur réel du pilote, corrections, test d'acceptation | M3 | 5 | 8 | 12 | 4 |
| **Total** | **20 lots** | | **104** | **163** | **237** | |

Les numéros 20 et 21 manquent : ce sont les deux lots reportés (section 10). Avec eux, le total serait de 114, 179 et 262 jours.

| Groupe de lots | Lots | Optimiste | Probable | Pessimiste |
|---|---|---|---|---|
| Essai S4 | 1 | 3 | 4 | 6 |
| Isolation et droits | 2 | 8 | 13 | 21 |
| Lire et comprendre le classeur | 4 | 19 | 32 | 51 |
| Plan et migration | 6 | 31 | 49 | 69 |
| Revue, lignes et grille | 3 | 22 | 33 | 43 |
| Question et outils pour les agents | 3 | 16 | 24 | 35 |
| Recette (essai d'acceptation chez le pilote) | 1 | 5 | 8 | 12 |

```mermaid
xychart-beta
    title "Data Studio : jours-personne probables par groupe de lots"
    x-axis ["Essai S4", "Isolation", "Lecture", "Migration", "Revue, grille", "Outils", "Recette"]
    y-axis "Jours-personne" 0 --> 60
    bar [4, 13, 32, 49, 33, 24, 8]
```

**Chemin le plus long.** Source, détection de structure, profilage, dédoublonnage, compilateur, essai à blanc, écran de revue, recette : 70 jours probables qui ne peuvent se faire que l'un après l'autre, soit 14 semaines pour une personne. Le second développeur mène en parallèle l'isolation, le catalogue de transformations, les lignes, la grille et la question en langage naturel. Huit lots sur vingt sont notés 4 ou 5 en risque ; le plus risqué est la proposition du plan par l'IA.

Le calendrier ci-dessous reprend les dates du document d'ensemble (démarrage le 4 janvier 2027, hypothèse). Chaque barre couvre la durée du jalon entier, pas la seule charge du Data Studio.

```mermaid
gantt
    title Data Studio dans le calendrier du projet
    dateFormat YYYY-MM-DD
    axisFormat %b %y
    todayMarker off
    section Pilote
    M0 Essai S4 sur les classeurs du pilote    :m0, 2027-01-04, 3w
    M1 Une feuille devient une table           :crit, m1, after m0, 7w
    M2 Droits par table, ligne saisie une fois :m2, after m1, 5w
    M3 Classeur complet, grille, questions     :crit, m3, after m2, 8w
    M4 Lots groupés et annulation              :m4, after m3, 6w
    M5 Colonnes reliées aux tâches apprises    :m5, after m4, 6w
    M6 Rien de propre au Data Studio           :done, m6, after m5, 5w
    M7 Documentation et version 1.0            :milestone, m7, 2027-12-31, 0d
    section Échelle
    E1 Rien de propre au Data Studio           :done, e1, after m2, 14w
    E2 Schémas par cellule mesurés             :e2, after m5, 5w
    E3 Scénario et isolation sous charge       :e3, after e2, 6w
```

## 8. Risques

Notes de 1 à 5, issues de la simulation. Pour R1 et R4, la note est celle du document d'ensemble (ses risques R6 et R11) ; le rapport détaillé du Data Studio notait la probabilité de R4 à 2.

| | Risque | Probabilité | Impact | Parade |
|---|---|---|---|---|
| R1 | Le Data Studio dépasse son délai : 163 jours probables contre environ 100 prévus | 5 | 4 | Connecteurs externes reportés ; commencer par les lots qui n'ont pas besoin du modèle ; trois classeurs du pilote obtenus à l'avance |
| R2 | Le classeur réel est plus sale que celui de la simulation (feuilles par année, blocs multiples, saisie libre) | 4 | 4 | Une feuille d'abord (M1), six ensuite (M3) ; plan de base sans modèle ; correction manuelle toujours possible |
| R3 | Le modèle local produit des plans invalides ou médiocres en français et en arabe | 4 | 4 | Le modèle ne fait qu'affiner ; réponse dans un format imposé puis compilée à l'essai ; jeu d'évaluation sur cinq classeurs |
| R4 | Fuite entre organisations par une requête libre (question en langage naturel, requête d'un agent) | 3 | 5 | Compte de lecture par organisation, droits de lecture seuls, noms opaques, tests d'isolation à chaque modification du code, dix tentatives d'évasion dans l'essai S4 |
| R5 | Dédoublonnage faux : deux clients distincts fusionnés | 3 | 5 | Aucune fusion sans validation ; seuil de ressemblance élevé ; table de correspondance conservée ; retrait de la migration |
| R6 | « Retour arrière » compris comme un voyage dans le temps | 4 | 3 | Définition écrite ; écran qui liste ce qui sera perdu avant de confirmer ; historique des lignes pour les erreurs ponctuelles |
| R7 | Lecture du classeur : mémoire, fichiers géants | 3 | 3 | Mesure dans l'essai S4 ; lecture dans un processus isolé ; plafond de taille ; repli sur une conversion préalable en CSV |
| R8 | Fatigue d'approbation sur les écritures quotidiennes de l'agent | 4 | 3 | Un lot de changements approuvé une fois ; alerte si le délai médian d'accord d'une personne passe sous 3 secondes ; approbation des écritures levée pour un agent, sur décision du propriétaire, une fois la confiance établie |

```mermaid
quadrantChart
    title Risques du Data Studio
    x-axis "Peu probable" --> "Très probable"
    y-axis "Impact modéré" --> "Impact fort"
    quadrant-1 "À traiter en premier"
    quadrant-2 "À surveiller"
    quadrant-3 "Secondaire"
    quadrant-4 "À réduire"
    R1: [0.93, 0.66]
    R2: [0.70, 0.72]
    R3: [0.78, 0.62]
    R4: [0.45, 0.84]
    R5: [0.38, 0.78]
    R6: [0.68, 0.44]
    R7: [0.42, 0.40]
    R8: [0.80, 0.36]
```

Hors graphe, car non notés pour ce produit : un classeur piégé dont les noms de feuilles ou de colonnes contiennent des commandes (paré par le catalogue fermé et la vérification des noms) ; le principe « un schéma par organisation », que le document d'ensemble donne comme l'un des premiers points de rupture entre 50 000 et 500 000 comptes (mesuré au palier E2).

## 9. Essais à faire avant de s'engager

Les essais de phase 0 durent trois semaines au total (jalon M0). Un seul appartient au Data Studio ; deux autres le conditionnent.

| Essai | Question pour le Data Studio | Critère | Durée | Si le critère n'est pas atteint |
|---|---|---|---|---|
| S4 (le sien) | Lit-on un classeur de 80 000 lignes ? La grille tient-elle 100 000 lignes ? Les requêtes libres sont-elles étanches ? | Lecture en 60 secondes et 1,5 Go de mémoire au plus ; une page de grille en 300 millisecondes au plus dans 95 % des cas ; 10 tentatives d'évasion sur 10 échouent | 4 jours | Plafond de taille abaissé ou conversion préalable en CSV ; autre composant de grille ou périmètre de grille réduit |
| S1 (bureautique) | Notre service peut-il lire une version précise d'un fichier sans qu'un humain soit connecté ? | Les six critères de l'essai, dont l'identité de service et les versions | 6 jours | Repli du document d'ensemble : lien avec l'éditeur et stockage tenus par nous |
| S3 (bureautique) | Le modèle local est-il assez bon en français et en arabe pour affiner un plan ? | Notamment une note moyenne d'au moins 4 sur 5 sur 40 tâches | 5 jours | Proposer un modèle en API, avec autorisation de transfert ; le Data Studio reste utilisable sans modèle |

Les seuils chiffrés de S4 sur la lecture et la grille ont été posés par le rédacteur du référentiel, pas par une mesure. La simulation propose d'ajouter à S3 un jeu de cinq classeurs pour noter la proposition de plan ; cet ajout ne figure pas encore dans les critères de S3.

**À réunir avant M0 :** trois classeurs réels du pilote. Sans eux, l'essai S4 et la recette de M3 se font sur un classeur inventé.

## 10. Ce qui est reporté

Les signaux marqués « proposé » ne viennent pas de la simulation ; ils restent à valider.

| Ce qui est reporté | Raison | Signal qui le fera revenir |
|---|---|---|
| Connecteurs vers des bases externes (PostgreSQL, puis MySQL et SQL Server) | Deux lots, 16 jours probables (10 à 25) ; inutiles au scénario du pilote ; chemin réseau et protections non spécifiés | Une organisation qui a une base existante à reprendre |
| Rechargement périodique d'un classeur dans des tables déjà migrées (le classeur de 2027) | La version 1 crée des tables ; elle ne les synchronise pas | Le pilote veut recharger un classeur dans les mêmes tables (proposé) |
| Éditeur de lignes rejetées | Les rejets sont exportés dans le Drive et corrigés à la source | Trop de rejets à la recette pour une correction à la source (proposé) |
| Rapprochement automatique d'un nom arabe et d'un nom latin | Risque de fusionner deux clients distincts ; question ouverte et clé (matricule, téléphone) à la place | Trop de questions ouvertes à la recette (proposé) |
| Diagramme des relations, présence en temps réel dans la grille, changement du type d'une colonne depuis la grille | Confort, hors du scénario | Demande répétée du pilote (proposé) |
| Requêtes enregistrées, tableaux de bord, formulaires | Prévus dans l'infra complète, après le pilote ; hors de la charge de ce plan | Calendrier de l'infra complète |
| Une base séparée par organisation | Le schéma par organisation suffit au pilote | Exigence d'un auditeur ; mesure défavorable au palier E2 (proposé) |

À ne pas couper, selon la simulation : le suivi ligne à ligne, l'historique des lignes, les tests d'isolation, la validation humaine des fusions.

## 11. Décisions qui vous reviennent

1. **Fournir trois classeurs réels du pilote avant le démarrage.** C'est la parade la moins chère aux risques R1 et R2.
2. **Confirmer le report des connecteurs vers des bases externes.** Il retire 16 jours probables ; il suppose que le pilote n'a que des classeurs à reprendre.
3. **Confirmer le modèle local par défaut.** Avec un modèle local, le Data Studio lui montre des échantillons réels. Avec un modèle en API à l'étranger, il faut une autorisation préalable, et les échantillons sont masqués sauf accord écrit de l'organisation.
4. **Accepter la définition du « retour arrière 30 jours ».** C'est un retrait de la migration, avec la liste de ce qui sera perdu ; les erreurs ponctuelles se réparent par l'historique des lignes, la perte totale par la sauvegarde.
5. **Accepter que les nouvelles tables soient réservées aux administrateurs par défaut.** L'administratrice ouvre ensuite chaque table à tous les membres si elle le veut.
6. **Accepter une fuite résiduelle, ou demander une base par organisation.** Avec un schéma par organisation dans une base commune, une requête libre ne lit aucune donnée d'autrui, mais la simulation indique que les noms de tables d'autres organisations restent visibles dans le catalogue de la base (sa liste interne d'objets). Vérification à ajouter à l'essai S4 (proposé).
7. **Fixer les durées de conservation.** Proposées : zone brute 7 jours, version épinglée du fichier 30 jours, historique des lignes 30 jours, archive d'une migration retirée 30 jours.
8. **Exclure du pilote les tables de données sensibles** (santé, opinions, antécédents judiciaires), comme le prévoit le référentiel commun au titre de la loi tunisienne sur les données personnelles.

## 12. Limites

- Le classeur de la simulation est inventé. Aucun classeur réel du pilote n'a été lu.
- Durée et mémoire de lecture d'un classeur d'environ un million de cellules (10 à 30 secondes, 0,5 à 1 Go estimés) : non vérifié, à mesurer dans l'essai S4.
- Composants : licence libre du composant de grille retenu, et accès aux cellules fusionnées par le lecteur Excel retenu : non vérifié. Repli par conversion en CSV : non vérifié.
- Étanchéité des requêtes libres : le comportement exact de la base face à un changement de rôle ou de délai depuis la requête est connu mais non prouvé ; c'est l'objet des dix tentatives d'évasion de S4.
- Qualité du modèle local pour proposer un plan en français et en arabe : non vérifié avant l'essai S3.
- Nombre de schémas et de comptes de base qu'une cellule supporte : non vérifié avant le palier E2.
- La répartition des lots par jalon (section 7) et les signaux de retour marqués « proposé » (section 10) sont une lecture du rédacteur de ce plan, pas un résultat de la simulation.
- La dispersion des charges suppose des lots indépendants ; la fourchette de 104 à 237 jours est le repère prudent.
