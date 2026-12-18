# Projet Aziz — Plan du produit 1 : suite bureautique avec IA

> Version 1.0 — 17 décembre 2026. Ce plan détaille le premier des trois produits. Il complète le document d'ensemble (`00-ensemble.md`) sans le répéter : mêmes jalons, mêmes chiffres, mêmes mots.
> Il résume une simulation à blanc : aucun code n'a été écrit, aucun essai n'a encore été mené. Les charges sont des estimations de simulation, pas des mesures. « Non vérifié » signale un fait qui reste à établir par un essai.

## 1. En bref

- **Ce qu'il fait.** Un espace de travail dans le navigateur, en français, en arabe (écrit de droite à gauche) et en anglais : déposer et partager des fichiers, modifier à plusieurs des documents Word, Excel et PowerPoint, et disposer d'un assistant d'IA qui résume, rédige, traduit, propose des formules et répond à des questions sur les fichiers en citant ses sources.
- **Pour qui.** Les membres de l'organisation pilote (40 comptes, 300 fichiers), puis toute entreprise ou administration tunisienne. Il sert aussi les deux autres produits : c'est lui qui lit les classeurs pour le Data Studio, qui lit les factures et dépose les rapports pour les agents, et qui tient le seul chemin vers le modèle d'IA.
- **Ce que la simulation a changé.** Le service de fichiers assemblé n'est pas un simple disque : il décide des droits, des verrous et du dialogue avec l'éditeur. D'où cinq corrections : portail et fichiers sous une seule adresse web, droits jugés par le seul service de fichiers, copie à côté quand un agent veut écrire dans un fichier ouvert, factures scannées lues par un modèle de vision, modèle d'IA local par défaut.
- **Charge et durée.** 20 lots de travail, 121 jours-personne probables (73 dans le cas optimiste, 194 dans le cas pessimiste). Cela représente environ 9 mois de travail d'un développeur, soit, par hypothèse, deux développeurs pendant les 23 premières semaines (jalons M0 à M3, du 4 janvier à la mi-juin 2027). Les compléments livrés ensuite ne sont pas chiffrés à part.
- **Trois risques principaux.** Le service de fichiers n'offre pas d'identité à un agent qui travaille quand personne n'est connecté ; l'édition à plusieurs casse derrière le répartiteur de charge ; le portail et l'éditeur ne peuvent pas se parler. Les trois sont tranchés par le même essai éliminatoire de six jours, en ouverture du projet.

## 2. Ce que le pilote verra, jalon par jalon

Un **jalon** est une livraison que le pilote peut voir et essayer (M0 à M7) ; un **palier** rejoue le même usage sous une charge plus forte (E1 à E3). Les semaines sont comptées à partir du 4 janvier 2027 et seront recalées après les essais.

| Jalon | Semaines | Ce que le produit 1 livre |
|---|---|---|
| M0 Essais | 1 à 3 | Les 30 documents réels du pilote s'ouvrent, se modifient à deux et se rouvrent dans Microsoft Office. Quatre essais tranchés : fichiers et éditeur (S1), fidélité des documents (S2), modèle local (S3), extraction et recherche (S6). |
| M1 Fil rouge | 4 à 10 | Déposer un fichier, l'ouvrir dans l'éditeur, cliquer sur « Résumer ce fichier » (documents Office et PDF contenant du texte). Le modèle d'IA est local. En coulisse : le classeur est lu pour le Data Studio, l'agent lit trois factures et dépose un rapport Excel. |
| M2 Pilote réel | 11 à 15 | Les 300 fichiers du pilote sont en place. Le partage suit une politique réglée par l'organisation, et chaque dépôt, ouverture ou partage figure au journal d'audit. L'éditeur affiche les polices françaises et arabes du pilote. Un fichier infecté est bloqué avant lecture. |
| M3 IA au quotidien | 16 à 23 | Recherche dans les fichiers en français et en arabe. Assistant complet : rédiger, reformuler, traduire, proposer une formule, répondre à une question sur les fichiers ou sur les tables avec citations. Le texte produit s'insère dans le document ouvert, ou se copie. Lecture des factures scannées mesurée sur 30 factures du pilote. |
| M4 Agent autonome | 24 à 29 | Un agent peut mettre un fichier à la corbeille, toujours après accord humain. La lecture des factures scannées est en service. |
| M5 Apprendre une tâche | 30 à 35 | Rien de propre à ce produit. |
| M6 Offre | 36 à 40 | Un agent peut partager un fichier, toujours après accord humain. |
| E1 Palier 1 | 16 à 29 | 50 documents modifiés à plusieurs en même temps, sur plusieurs copies de l'éditeur. |
| E2 Palier 2 | 36 à 40 | Recherche et stockage des fichiers mesurés à 50 000 comptes. |
| E3 Palier 3 | 41 à 46 | Le scénario du pilote rejoué sous charge, sur deux cellules (deux ensembles de serveurs complets et identiques). |
| M7 Publication | 47 à 52 | Guide de l'administrateur en français et en arabe. |

## 3. Comment il fonctionne

Le produit **assemble** trois logiciels libres existants et **écrit** ce qui les relie à l'IA.

- **Assemblé, sans modification.** OpenCloud tient les fichiers : dossiers, versions, corbeille, partages, droits. Collabora Online fournit les éditeurs de texte, de tableur et de présentation dans le navigateur. Apache Tika extrait le texte d'un document.
- **Écrit par nous.** Le **portail** est une coquille : menu, langues, panneau de l'assistant ; le navigateur de fichiers reste celui d'OpenCloud, intégré dans cette coquille. Le **service api** (notre unique service côté serveur) contient le seul point d'accès à OpenCloud, le lecteur et l'écrivain de classeurs Excel, l'index de recherche et la fonction `chat()`, par laquelle passe tout appel à un modèle d'IA, pour les trois produits.
- **Une seule adresse web.** Le portail, le service api et OpenCloud sont servis sous la même adresse. Sans cela, l'éditeur refuserait les messages du portail, et l'assistant ne pourrait ni faire enregistrer le document ni y insérer un texte (non vérifié : c'est un critère de l'essai S1).
- **Qui juge les droits.** OpenCloud, seul. Le service api l'interroge toujours avec l'identité de celui qui demande : le membre connecté, ou l'agent, qui y possède un compte ordinaire. Il n'existe pas de second système de partage, et l'index de recherche ne stocke aucun droit.
- **Le modèle d'IA.** Réglé par organisation, local par défaut : la loi tunisienne soumet à autorisation tout transfert de données personnelles à l'étranger. Le service api ne joint le modèle que par un point de sortie unique du réseau.
- **Les fichiers hostiles.** Un document piégé ou énorme est analysé dans une copie isolée du service, sans secret ni accès au réseau, avec des plafonds de taille et de durée.

```mermaid
flowchart TB
    U["Membre dans son navigateur"] --> LB["Répartiteur de charge<br/>une seule adresse web"]
    subgraph PORT["Portail"]
        COQ["Coquille<br/>menu, langues, droite à gauche"]
        NF["Navigateur de fichiers<br/>celui d'OpenCloud, intégré"]
        PA["Panneau assistant"]
        CAD["Éditeur affiché dans un cadre"]
    end
    subgraph API["Service api"]
        FIL["Module fichiers<br/>accès unique à OpenCloud, lecteur Excel, index, outils"]
        IA["Module IA<br/>chat() et assistant"]
        PARS["Analyseur isolé<br/>sans secret ni sortie réseau"]
    end
    LB --> PORT
    LB --> API
    LB --> OC["Fichiers : OpenCloud<br/>versions, partages, droits"]
    LB -- "affinité par document" --> COL["Éditeurs : Collabora"]
    NF -.-> OC
    PA -.-> IA
    CAD -. "formulaire puis messages" .-> COL
    COL -- "lit et enregistre" --> OC
    OC --> ST[("Stockage objet")]
    FIL -- "avec l'identité de l'appelant" --> OC
    FIL --> PG[("PostgreSQL<br/>index de recherche, usage, audit")]
    PARS --> TIKA["Extraction de texte<br/>Apache Tika"]
    IA --> PX["Point de sortie unique du réseau"]
    PX --> MOD["Modèle d'IA local"]
    AUT["Data Studio et agents"] --> FIL
    AUT --> IA
```

**Les outils offerts aux agents.** Un agent n'agit sur les fichiers que par une liste fermée d'outils, exposés selon MCP (le protocole standard par lequel un programme d'IA appelle des fonctions). L'assistant du portail emploie les mêmes outils, mais ne reçoit jamais ceux qui écrivent, suppriment ou partagent.

| Ce que l'outil fait | Nom | Accord humain | Jalon |
|---|---|---|---|
| Lister un dossier, avec un filtre « modifié depuis » | `files.list` | Non | M1 |
| Lire le texte d'un fichier (20 000 caractères par appel) | `files.read` | Non | M1 |
| Remettre un fichier brut, version figée, à un autre produit | `files.read_binary` | Non | M1 |
| Créer un fichier ou une nouvelle version (texte, CSV, HTML, Word) | `files.write` | Selon le réglage | M1 |
| Créer un classeur Excel | `sheet.create` | Selon le réglage | M1 |
| Chercher dans les fichiers (20 résultats au plus) | `files.search` | Non | M3 |
| Donner le plan d'un document, les feuilles d'un classeur | `doc.outline` | Non | M3 |
| Lire une plage de cellules (5 000 cellules au plus) | `sheet.read_range` | Non | M3 |
| Écrire une plage dans un classeur créé par l'agent, sinon dans une copie | `sheet.write_range` | Selon le réglage | M3 |
| Mettre un fichier à la corbeille | `files.delete` | Toujours | M4 |
| Partager un fichier | `files.share` | Toujours | M6 |

« Selon le réglage » : l'administrateur décide, au moment où il met l'agent en service, si ces écritures demandent un accord. Par défaut elles n'en demandent pas, parce qu'elles créent un fichier ou une version et n'écrasent rien.

## 4. Le parcours type

Dans le scénario « Société Pilote », le parcours principal de ce produit couvre les deux premiers jours : déposer, modifier à plusieurs, puis se faire aider par l'assistant. La simulation y a tracé 30 échanges entre les composants ; le plan d'origine en définissait 10, en laissait 14 flous et en oubliait 6.

```mermaid
sequenceDiagram
    autonumber
    actor U as Membre
    participant P as Portail
    participant A as Service api
    participant F as Fichiers
    participant E as Éditeur
    participant X as Extraction
    participant M as Modèle local
    U->>F: Dépose un contrat depuis le navigateur de fichiers
    F-->>A: Nouvelle version détectée
    A->>X: Extrait le texte
    A->>A: Indexe en français et en arabe
    U->>P: Ouvre le contrat
    P->>A: Demande une ouverture en édition
    A->>F: Ouverture au nom du membre
    F-->>A: Adresse du service éditeur et jeton court
    A-->>P: Transmet au portail
    P->>E: Charge le document dans un cadre
    E->>F: Lit, puis enregistre chaque version
    U->>P: « Résumer ce document »
    P->>E: Enregistrer avant lecture
    P->>A: Demande de résumé
    A->>F: Lit la dernière version au nom du membre
    A->>X: Extrait le texte
    A->>M: Appel du modèle, politique locale
    A-->>P: Résumé affiché progressivement
    U->>P: Pose une question sur les fichiers
    P->>A: Question
    A->>A: Recherche par mots, en français et en arabe
    A->>F: Revérifie le droit du membre sur chaque résultat
    A->>M: Question et extraits autorisés
    A-->>P: Réponse avec citations des fichiers
    U->>P: « Insérer » ou « Copier »
    P->>E: Insère le texte dans le document ouvert
```

Trois points de ce parcours viennent de la simulation. L'éditeur ne permet pas de lire le passage sélectionné : l'assistant travaille sur un texte collé ou sur le document entier. Le serveur ne voit que la dernière version enregistrée : le portail fait enregistrer avant de lire. Si l'insertion échoue, le bouton « Copier » la remplace.

## 5. Ce que la simulation a trouvé

Le rapport de simulation relève 40 trous dans le plan d'origine. Voici ceux qui changent le produit, avec la correction retenue après arbitrage.

| | Trou du plan d'origine | Correction retenue |
|---|---|---|
| 1 | L'accès aux fichiers était prévu à trois endroits du code. | Un seul point d'accès à OpenCloud, dans le service api ; le portail passe par lui. |
| 2 | Ouvrir l'éditeur « par une simple adresse » ne fonctionne pas. | OpenCloud rend une adresse et un jeton de courte durée, envoyés par formulaire dans un cadre ; la session se rouvre à l'expiration. |
| 3 | Un portail servi sous une autre adresse web que les fichiers est « sourd et muet » face à l'éditeur (non vérifié). | Une seule adresse pour le portail, le service api et OpenCloud ; critère de l'essai S1. |
| 4 | Aucune identité pour lire un fichier quand personne n'est connecté (indexation, agent du matin). | L'agent devient un compte ordinaire du service de fichiers, avec des partages ordinaires ; voie validée ou éliminée par S1. |
| 5 | Deux vérités pour les droits : une table de partages à nous et celle d'OpenCloud. | OpenCloud fait seul foi. Pas de table de partages, pas de liste de droits dans l'index. |
| 6 | Un membre pouvait partager hors politique par l'interface d'origine d'OpenCloud. | La politique (partage externe, liens publics) est appliquée dans OpenCloud même ; son journal est importé dans l'audit commun. |
| 7 | Le cloisonnement de deux organisations dans une même instance d'OpenCloud n'était pas démontré. | Critère éliminatoire de S1 : un compte d'une organisation ne trouve ni compte ni fichier d'une autre. |
| 8 | L'écran de fichiers prévu savait lister, envoyer et ouvrir, pas davantage. | On garde le navigateur de fichiers d'OpenCloud pour la gestion courante (envoi multiple, dossiers, corbeille, versions). À confirmer par vous. |
| 9 | Les polices Windows françaises et arabes manquent dans l'éditeur : la mise en page change. | Image de l'éditeur avec des polices de mêmes dimensions et celles du pilote ; S2 teste l'aller-retour avec Microsoft Office. |
| 10 | Rien ne disait quoi faire quand un agent écrit dans un fichier ouvert. | Fichier verrouillé : copie voisine datée, jamais d'écrasement, jamais d'attente. |
| 11 | La lecture d'un classeur n'avait pas de format : une date et un texte « 03/04/26 » se confondaient. | Cellule typée (valeur, type, formule, format) ; une date n'est jamais convertie en silence ; le lecteur est partagé avec le Data Studio. |
| 12 | L'extraction de texte se faisait dans le service qui sert tout le monde. | Extraction par Apache Tika, hors du service, dans une copie isolée. |
| 13 | L'indexation n'avait ni déclencheur ni file de tâches. | Un flux des changements de fichiers alimente une file de tâches, remontée dans le socle commun. |
| 14 | La recherche en arabe n'était pas réglée. | Index français et arabe réunis, texte découpé en morceaux, question réécrite dans les deux langues ; S6 compare avec la recherche d'OpenCloud. |
| 15 | Aucune lecture des factures scannées, alors que l'agent facturation en dépend. | Lecture à la demande par un modèle de vision, résultat conservé, montants toujours soumis à accord. |
| 16 | « Reformuler la sélection » est impossible : l'éditeur ne livre pas la sélection. | Texte collé, ou document entier. |
| 17 | L'appel au modèle n'avait ni forme, ni unité de quota, ni définition de « local ». | Une seule fonction pour tout appel ; plafond mensuel de jetons par organisation ; liste d'adresses internes tenue par l'équipe qui exploite la plateforme, doublée d'un blocage réseau. |
| 18 | Un document piégé pouvait détourner l'assistant. | Liste d'outils fixée par fonction ; aucun outil d'écriture ; affichage des réponses sans ressource distante. |
| 19 | La suppression par un agent exigeait un accord humain livré bien plus tard. | Les accords (approbations) sont remontés dans le socle dès M1 ; la suppression arrive à M4. |
| 20 | Les essais étaient comptés six jours en tout pour S1 à S3. | S1 six jours, S2 quatre, S3 cinq, plus un essai S6 de trois jours. |

## 6. Ce qui le relie aux deux autres produits et au socle

Une **couture** est un point où deux parties du projet doivent s'entendre sur un contrat précis. C'est aux coutures que le plan d'origine avait ses trous. Le **socle** désigne ce que les trois produits partagent : identité, droits, journal d'audit, file de tâches, approbations.

| Couture | Avec | Ce que le produit 1 donne ou reçoit | Doit exister à |
|---|---|---|---|
| Identité unique | Socle | La même connexion vaut pour le portail, le service api et les fichiers. | M0 (S1), M1 |
| Identité d'un agent sans personne connectée | Agents, socle | Compte ordinaire de l'agent dans les fichiers, avec un jeton conservé chiffré. | M0 (S1), M1 |
| Journal commun | Socle | Les actes faits dans les fichiers sont importés dans l'audit commun. | M1, M2 |
| Nouveau fichier détecté | Socle, agents | Le flux des changements nourrit l'index et réveille l'agent qui surveille un dossier. | M0 (S6), M3 |
| Fichier du Drive lu comme source | Data Studio | Version figée du classeur, lecture brute, lecteur de cellules typées. | M1 |
| Table exportée en Excel | Data Studio | Écrivain de classeur et dépôt dans le Drive ; valeurs seules. | M1 |
| Lien fichier et table | Data Studio | Le portail affiche « migré vers la table… » à côté du classeur. | M3 |
| Questions sur fichiers et tables | Data Studio | L'assistant reçoit les outils de lecture des tables ; il cite un fichier ou une table. | M3 |
| Une seule boucle d'agent | Agents | L'assistant et les agents embauchés emploient la même boucle, avec des listes d'outils différentes. | M1 |
| Approbation commune | Socle | Suppression et partage par un agent passent par la boîte d'approbations commune. | M1, puis M4 et M6 |
| Politique IA partout | Toutes | Aucun autre chemin vers un modèle que `chat()` ; chaque appel compte ses jetons. | M1, comptage à M4 |
| Règle des trois | Sécurité, socle | Chaque outil déclare s'il rend des données privées ou un contenu qu'un tiers a pu écrire. Une exécution qui a lu les deux ne peut rien envoyer vers l'extérieur sans accord humain. | M1, M4 |
| Édition à plusieurs derrière le répartiteur | Infrastructure | Tous les participants d'un document atteignent la même copie de l'éditeur. | M0 (S1), M2 |
| Sortie réseau unique | Infrastructure | Le modèle n'est joint que par le point de sortie filtré. | M3 |
| Antivirus | Infra complète | Un fichier infecté est bloqué avant toute lecture. | M2 |
| Sauvegarde commune | Infrastructure | L'exercice de restauration couvre les fichiers avec la base. | M2 |

```mermaid
flowchart LR
    P1["Socle commun"]:::T
    P2["Produit 1<br/>bureautique + IA"]:::B
    P3["Produit 2<br/>Data Studio"]:::D
    P4["Produit 3<br/>agents et extension"]:::A
    P5["Infrastructure et sécurité"]:::T
    P6["Infra complète"]:::T
    P1 -- "identité, approbations, audit, file de tâches" --> P2
    P1 -- "flux des changements de fichiers" --> P2
    P2 -- "classeur du Drive lu comme source" --> P3
    P3 -- "table exportée en Excel dans le Drive" --> P2
    P2 -- "l'assistant interroge les tables" --> P3
    P2 -- "chat() et outils de fichiers" --> P4
    P4 -- "boucle d'agent, employée par l'assistant" --> P2
    P5 -- "affinité par document, sortie réseau, isolement" --> P2
    P6 -- "antivirus avant lecture" --> P2
    classDef T fill:#e8e8e8,stroke:#555,color:#111
    classDef B fill:#cfe3ff,stroke:#2b5fb3,color:#111
    classDef D fill:#d6f0d0,stroke:#3b7a2e,color:#111
    classDef A fill:#ffe1c2,stroke:#b3621b,color:#111
```

## 7. Lots de travail et charge

Les jours sont ceux d'un développeur senior assisté d'agents de code. La colonne « Jalon » indique où le lot livre ; quand deux jalons sont cités, le lot commence au premier et s'achève au second (cette affectation est une lecture du rédacteur, à partir du tableau des jalons du référentiel). Le risque est noté de 1 à 5.

| id | Titre | Phase d'origine | Jalon | Jours probables | Risque |
|---|---|---|---|---|---|
| OFF-02 | Essai S2 : fidélité de 30 documents français et arabes, polices, aller-retour | 0 | M0 | 4 | 3 |
| OFF-03 | Essai S3 : modèle local contre API, outils, vision, charge, matériel | 0 | M0 | 5 | 4 |
| OFF-04 | Essai S6 (noté S5 dans le rapport) : extraction et recherche en français et en arabe | 0 | M0 | 3 | 3 |
| OFF-06 | Portail : coquille, session, trois langues, droite à gauche | 1 | M1 | 5 | 2 |
| OFF-07 | Navigateur de fichiers : liste, envoi multiple, dossiers, renommer, déplacer, télécharger | 1 | M1, M2 | 8 | 3 |
| OFF-08 | Éditeur dans le portail : formulaire, jeton, en-têtes, adresse unique, pont de messages | 1 | M1, M3 | 7 | 4 |
| OFF-09 | Partage : politique, audit, liste et révocation | 1 | M2 | 6 | 3 |
| OFF-10 | Versions et corbeille : liste, aperçu, restauration | 1 | M2 | 4 | 2 |
| OFF-11 | Image de l'éditeur : polices, dictionnaires, dimensionnement, édition de production | 1 | M2 | 4 | 3 |
| OFF-12 | `chat()` : réglage par organisation, politique, plafonds, flux, panne | 2 | M1 | 6 | 2 |
| OFF-14 | Extraction de texte isolée : Office et PDF, plafonds, fichiers corrompus | 2 | M1, M3 | 5 | 3 |
| OFF-15 | Outils de fichiers : liste, lecture paginée, écriture, recherche, copie si verrou | 2 | M1, M3 | 8 | 3 |
| OFF-16 | Lecteur Excel typé partagé, lecture et écriture de plages, plan de document, recalcul | 2 | M1, M3 | 10 | 4 |
| OFF-17 | Indexation et recherche en français et en arabe, droits revérifiés | 2 | M3 | 10 | 4 |
| OFF-18 | Factures scannées lues par modèle de vision, mesure sur 30 factures | 2 | M3, M4 | 7 | 4 |
| OFF-19 | Assistant du portail : résumer, rédiger, reformuler, traduire, formules, documents longs | 2 | M1, M3 | 9 | 3 |
| OFF-20 | Questions sur le Drive avec citations vérifiées, tests de droits et d'injection | 2 | M3 | 6 | 3 |
| OFF-21 | Insertion dans le document ouvert, repli « Copier » | 2 | M3 | 4 | 4 |
| OFF-22 | Passerelles vers les autres produits : sélecteur de fichier, lecture brute, création de classeur | 2 | M1 | 5 | 2 |
| OFF-23 | Recette : délai de réponse sur le matériel du pilote, 40 comptes, modèle local, évaluation en deux langues | 2 | M3 | 5 | 3 |
| | **Total, 20 lots** | | | **121** | |

**Totaux calculés depuis le fichier des lots :** 73 jours dans le cas optimiste, **121 dans le cas probable**, 194 dans le cas pessimiste. Six lots notés 4 en risque pèsent 43 jours probables. Par phase d'origine : 12 jours d'essais, 34 jours de fichiers et d'éditeur, 75 jours d'IA.

**Durée.** Avec les hypothèses du document d'ensemble (18 jours productifs par mois, 75 % d'efficacité), 121 jours font 9,0 mois de travail d'un développeur (5,4 à 14,4). Deux développeurs affectés au produit le livrent en 4,5 mois dans le cas probable, ce qui tient dans les 23 semaines de M0 à M3 ; le cas pessimiste demande 7,2 mois à deux, ou un troisième développeur. L'affectation de deux développeurs est une hypothèse du rédacteur. Quatre compléments n'ont pas de lot propre dans le fichier des lots, et leur charge n'est donc pas chiffrée : la mise à la corbeille par un agent (M4), le partage par un agent (M6), la part du produit dans les paliers E1 à E3, et le guide de M7.

Le graphe regroupe les 20 lots ainsi : essais (3 lots), fichiers et éditeur (6), modèle, lecture et outils (5), recherche et factures scannées (2), assistant (3), recette (1).

```mermaid
xychart-beta
    title "Produit 1 : jours-personne probables par groupe de lots"
    x-axis ["Essais", "Fichiers", "Outils", "Recherche", "Assistant", "Recette"]
    y-axis "Jours-personne" 0 --> 40
    bar [12, 34, 34, 17, 19, 5]
```

**Lots retirés comme doublons.** Trois lots du rapport de simulation ont été retirés de ce produit, parce que le même travail est compté dans le socle commun. Le rapport brut annonçait 23 lots et 138 jours probables.

| id retiré | Titre | Jours probables | Où le travail est compté |
|---|---|---|---|
| OFF-01 | Essai S1 : fichiers, éditeur, identité | 5 | Socle, lot PLT-03 (6 jours) |
| OFF-05 | Accès unique à OpenCloud | 6 | Socle, lot PLT-11 (6 jours) |
| OFF-13 | Base des outils pour agents | 6 | Socle, lot PLT-21 (8 jours) |

**Travaux voisins comptés ailleurs.** Mettre ce produit en service suppose aussi des lots portés par d'autres parties. Le choix de ces 13 lots est celui du rédacteur ; ils pèsent 80 jours probables (46 à 138), déjà inclus dans les totaux du document d'ensemble.

| Partie | Lots | Objet | Jours probables |
|---|---|---|---|
| Socle commun | PLT-03, PLT-11, PLT-21, PLT-23, PLT-30 | Essai S1, accès aux fichiers, base des outils, flux des changements, fichiers et éditeur sur la grappe | 35 |
| Sécurité | SEC-05, SEC-11, SEC-12, SEC-26 | Durcissement de l'éditeur, de l'assistant, des analyseurs de fichiers et de l'entrée | 24 |
| Infra complète | CMP-03, CMP-04, CMP-05, CMP-06 | Liens publics, antivirus, synchronisation de poste, import de fichiers | 21 |

```mermaid
gantt
    title Produit 1 dans le calendrier du projet
    dateFormat YYYY-MM-DD
    axisFormat %b %y
    todayMarker off
    section Jalons du projet
    M0 Essais techniques                 :m0, 2027-01-04, 3w
    M1 Fil rouge, trois produits         :crit, m1, after m0, 7w
    M2 Pilote réel, 40 comptes           :m2, after m1, 5w
    M3 IA au quotidien, classeur complet :m3, after m2, 8w
    M4 Agent autonome                    :m4, after m3, 6w
    M5 Apprendre une tâche               :m5, after m4, 6w
    M6 Offre et catalogue                :m6, after m5, 5w
    M7 Publication 1.0                   :milestone, m7, 2027-12-31, 0d
    section Produit 1, fonctions
    Essais S1, S2, S3, S6                :crit, p0, 2027-01-04, 3w
    Fichiers, éditeur, résumé, outils de base :p1, after p0, 7w
    300 fichiers, partage, polices       :p2, after p1, 5w
    Recherche, assistant complet, tableur, factures scannées :p3, after p2, 8w
    Corbeille sous accord, factures scannées en service :p4, after p3, 6w
    Partage par un agent                 :p6, after m5, 5w
    section Produit 1, échelle et publication
    E1 Cinquante coéditions sur plusieurs copies :e1, after m2, 14w
    E2 Recherche et stockage à 50 000 comptes :e2, after m5, 5w
    E3 Scénario rejoué sous charge       :e3, after e2, 6w
    Guide administrateur, français et arabe :g7, after e3, 6w
```

## 8. Risques

Probabilité et impact sont notés de 1 à 5 par la simulation. Les risques R2, R5 et R6 reprennent les notes du document d'ensemble (le rapport du produit notait l'impact de R5 à 3) ; le document d'ensemble réunit R1 et R7 en un seul risque.

| | Risque | Probabilité | Impact | Parade |
|---|---|---|---|---|
| R1 | Aucune identité valable pour le service api et les agents auprès des fichiers quand personne n'est connecté | 4 | 5 | Tranché par l'essai S1 ; repli : tenir nous-mêmes le lien avec l'éditeur et le stockage |
| R2 | L'édition à plusieurs casse derrière le répartiteur de charge | 4 | 5 | Affinité par document ; test à deux copies de l'éditeur dès S1 |
| R3 | Le portail et l'éditeur ne se parlent pas, l'adresse autorisée étant fixée par le service de fichiers | 4 | 4 | Adresse unique testée en S1 ; repli : bouton « Copier » |
| R4 | L'écriture d'un classeur par le serveur abîme la mise en forme, laisse des formules périmées ou bute sur un verrou | 4 | 4 | Copie si verrou ou contenu non géré ; l'agent n'écrit que dans ses propres classeurs ; test d'aller-retour automatique |
| R5 | Les factures scannées ou en arabe sont illisibles | 4 | 4 | Modèle de vision, français d'abord ; accord humain sur les montants ; mesure sur 30 factures réelles avant engagement |
| R6 | Transfert de données à l'étranger sans autorisation, par un modèle en API | 4 | 4 | Modèle local par défaut ; la bascule est un acte du propriétaire de l'organisation, tracé, avec référence d'autorisation |
| R7 | Fuite entre organisations par le service de fichiers partagé (annuaire, partages, interface d'origine) | 3 | 5 | Cloisonnement, critère éliminatoire de S1 ; test d'isolation à deux organisations |
| R8 | Carte graphique indisponible ou tardive en Tunisie ; délai de réponse non tenu à 40 comptes | 3 | 4 | Commande dès la phase 0 ; critère sur le premier mot affiché ; API si l'organisation y consent |
| R9 | Fidélité des documents arabes et des polices ; plafonds de l'édition de développement de l'éditeur | 3 | 4 | Jeu de polices ; aller-retour en S2 ; abonnement ou compilation décidé avant M1 |
| R10 | Recherche par mots trop faible en arabe (racines, noms translittérés) | 3 | 3 | Essai S6 sur 30 questions ; question réécrite en deux langues ; recherche par vecteurs seulement si l'essai échoue |

```mermaid
quadrantChart
    title Risques du produit 1
    x-axis "Peu probable" --> "Très probable"
    y-axis "Impact modéré" --> "Impact fort"
    quadrant-1 "À traiter en premier"
    quadrant-2 "À surveiller"
    quadrant-3 "Secondaire"
    quadrant-4 "À réduire"
    R1: [0.74, 0.86]
    R2: [0.82, 0.80]
    R3: [0.70, 0.70]
    R4: [0.76, 0.60]
    R5: [0.83, 0.66]
    R6: [0.89, 0.73]
    R7: [0.50, 0.85]
    R8: [0.46, 0.68]
    R9: [0.56, 0.61]
    R10: [0.50, 0.42]
```

## 9. Essais à faire avant de s'engager

Un **essai** est une vérification bornée, menée pendant les trois premières semaines (M0), qui se termine par une mesure et une décision écrite. Quatre essais relèvent de ce produit.

| Essai | Question | Critère de réussite | Durée | Si le critère n'est pas atteint |
|---|---|---|---|---|
| S1, éliminatoire | Fichiers, éditeur et service d'identité tiennent-ils l'architecture retenue ? | Six critères sur six : identité de service et compte d'agent ; cloisonnement de deux organisations ; portail qui pilote l'éditeur sous une adresse unique ; deux personnes sur deux copies de l'éditeur sans modification perdue en 10 minutes ; restauration d'une version ; le tout sur stockage objet | 6 jours | Chiffrer puis adopter le repli : notre service tient lui-même le lien avec l'éditeur et le stockage |
| S2 | Les documents réels du pilote survivent-ils à un aller-retour ? | Au moins 27 documents sur 30 ouverts, modifiés, enregistrés puis rouverts dans Microsoft Office sans défaut bloquant, arabe compris | 4 jours | Réévaluer un autre éditeur |
| S3 | Le modèle local suffit-il ? | Note humaine moyenne d'au moins 4 sur 5 sur 40 tâches en français et en arabe ; premier mot en 2 secondes au plus et réponse courte en 8 secondes au plus, à quatre demandes simultanées, sur le matériel retenu | 5 jours | Vous proposer un modèle en API, avec autorisation de transfert ; le local reste en option |
| S6 | Extraction, recherche et détection d'un fichier modifié | Texte extrait de 30 documents sur 30 ; bon fichier dans les cinq premiers résultats pour 24 questions sur 30 ; nouvelle version détectée en 60 secondes au plus | 3 jours | Détection par date de modification ; recherche par vecteurs seulement si la recherche par mots échoue |

- **S1 relève aussi, sans seuil :** l'écriture sur un fichier verrouillé, la création des comptes à l'invitation, la politique de partage réglable, le journal exportable et les plafonds de l'édition de l'éditeur. Sa charge est comptée dans le socle.
- **Deux essais menés par d'autres parties touchent ce produit.** S4 (Data Studio) confirme la bibliothèque de lecture des classeurs sur 80 000 lignes ; S5 (agents) dit si le modèle local appelle correctement les outils, et s'il accepte leurs noms.
- **À fournir par le pilote :** avant M0, 30 documents réels en français et en arabe, un évaluateur arabophone, et le choix entre arabe standard et dialecte tunisien pour l'évaluation ; avant la mesure de M3, 30 factures dont des scannées.
- **À décider avant S3 :** le matériel. Sans carte graphique, l'essai ne peut pas avoir lieu.

## 10. Ce qui est reporté

| Reporté | Ce que la version 1 fait à la place | Signal qui le fera revenir |
|---|---|---|
| Écrire notre propre navigateur de fichiers | Celui d'OpenCloud, intégré au portail | S1 montre que l'intégration échoue, ou le pilote juge l'écran insuffisant |
| Partage hors organisation, liens publics, invités | Refusés d'office ; prévus avec l'infra complète, à M6 | Demande d'une organisation cliente |
| Écriture d'un agent dans le classeur d'un membre | Classeur créé par l'agent, sinon copie voisine | Demande du pilote, et test d'aller-retour réussi |
| Lecture des scans au moment de l'indexation | Lecture à la demande seulement | Le pilote veut retrouver des documents scannés par la recherche |
| Recherche par vecteurs | Recherche par mots, en deux langues | Échec du critère de S6 |
| Moteur de recherche séparé | Index dans PostgreSQL | Mesure du palier E2 : l'index ne tient plus entre 50 000 et 500 000 comptes |
| Reformuler le passage sélectionné | Texte collé ou document entier | L'éditeur publie une fonction de lecture de la sélection |
| Historique des conversations de l'assistant | Aucun historique | Demande répétée des membres du pilote |
| Traduction qui garde la mise en page | Traduction du texte seul | Demande d'une organisation cliente |
| Quotas fins par personne, coût par appel | Un plafond mensuel de jetons par organisation | Facturation à l'usage, avec l'infra complète |
| Connexion de programmes d'IA tiers par le service d'identité | Seuls nos propres jetons sont acceptés | Demande d'une organisation cliente, la norme étant stabilisée |
| Répartition automatique des documents entre copies de l'éditeur | Nombre de copies fixe | Mesure du palier E1 |

## 11. Décisions qui vous reviennent

1. **Navigateur de fichiers.** Garder celui d'OpenCloud (recommandé, appliqué par défaut) ou écrire le nôtre : 15 à 20 jours d'écart. Les 121 jours ci-dessus n'ont pas été réduits de cet écart ; confirmer la recommandation peut alléger trois lots (navigateur, versions, dialogue de partage), d'un montant qui reste à chiffrer.
2. **Modèle d'IA et matériel.** Confirmer le modèle local par défaut, et commander le matériel dès la phase 0. Les deux rapports de simulation divergent : l'un estime 48 Go de mémoire graphique pour 40 comptes, l'autre juge sûre une carte de 96 Go et limite la classe de 24 à 32 Go. L'essai S3 tranche.
3. **Organisation pilote et ses documents.** Sans les 30 documents et les 30 factures, les essais S2 et S6 et la mesure des factures scannées ne peuvent pas se tenir.
4. **Repli de l'essai S1.** S'il est déclenché, son coût doit être accepté avant M1. Le rapport estime à 10 à 15 jours la seule reprise du lien avec l'éditeur (non vérifié) ; la tenue du stockage n'est pas chiffrée.
5. **Édition de l'éditeur et correctifs des fichiers.** Abonnement ou compilation des sources pour Collabora ; canal de correctifs de sécurité d'OpenCloud sans abonnement. Les deux sont relevés pendant S1.
6. **Partage externe et rôle d'invité.** Avant M6, ou pas avant.

## 12. Limites

- **Rien n'a été exécuté.** L'affectation des lots aux jalons est une lecture du rédacteur ; les semaines seront recalées après M0.
- **Charge incomplète après M3.** Les compléments de M4, de M6, des paliers et de M7 n'ont pas de lot propre à ce produit.
- **Comportements d'OpenCloud non vérifiés :** l'adresse qu'il autorise pour dialoguer avec l'éditeur ; le refus ou non d'une écriture sur un fichier ouvert ; la recherche de comptes entre organisations d'une même instance ; la création d'un compte pour un invité jamais connecté ; l'export de son journal ; ses limites à grande échelle.
- **Comportements de Collabora non vérifiés :** les plafonds de son édition de développement ; l'insertion de texte dans un tableur ; la conversion d'un texte en document Word.
- **Recherche en arabe :** la qualité annoncée (« correcte en français, passable en arabe ») vient d'un article de blog, pas d'une mesure sur les documents du pilote.
- **Factures scannées :** les taux d'erreur cités par la simulation (jusqu'à 0,37 par caractère en arabe) viennent d'une étude publiée, sur d'autres documents.
- **Modèle local :** aucun débit n'a été mesuré sur le matériel du pilote ; le dimensionnement est une déduction, et la qualité en arabe est inconnue.
- **Noms des outils :** l'acceptation d'un point dans un nom d'outil par le serveur de modèle reste à confirmer par l'essai S5.
- **Seuils d'essai :** ceux de S6 ont été posés par le rédacteur du référentiel, sans source externe.
- **Périmètre des lots :** la coquille du portail est comptée ici (5 jours) alors que le référentiel la range dans le socle ; le total du projet n'en est pas changé.
