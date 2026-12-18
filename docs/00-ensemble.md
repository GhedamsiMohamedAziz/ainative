# Projet Aziz — Document d'ensemble

> Version 2.0 — 17 décembre 2026. Ce document relie les trois produits : décisions, architecture, jalons, charges, coûts, potentiel à cinq ans et risques.
> Il résume une simulation à blanc du développement menée par huit sous-agents sur un même scénario traversant les trois produits. Aucun code n'a été écrit.
> Documents associés : un plan par produit (`01-plan-bureautique-ia.md`, `02-plan-data-studio.md`, `03-plan-agents-extension.md`) et un prompt de construction par partie (`prompt-P1` à `prompt-P6`).
> Les graphes sont écrits en Mermaid ; ils s'affichent dans GitHub, GitLab, VS Code, Obsidian et la plupart des lecteurs Markdown.

## 1. Ce que la simulation a montré

1. **Le plan 1.1 ne permettait pas de dérouler le scénario de bout en bout.** Sur 76 appels tracés entre l'utilisateur, le portail, les fichiers, les données et les agents, 25 étaient définis, 29 flous, 22 absents. Les trous sont aux coutures entre produits.
2. **L'ordre par produits successifs livrait la valeur trop tard.** Les trois produits ne se rencontraient qu'à la semaine 31. La tranche verticale validée ramène la première démonstration complète vers la semaine 10.
3. **La charge réelle est environ le double de celle du plan 1.1.** Version 1 : 840 jours-personne probables (fourchette 525 à 1 326), soit environ 11 mois à six développeurs. L'infra complète ajoute 313 jours-personne probables (190 à 586).
4. **Le service de fichiers retenu concentre le risque technique.** Identité des agents, cloisonnement entre organisations, dialogue avec l'éditeur, stockage à grande échelle : quatre points non démontrés, relevés par quatre rapports. Un essai éliminatoire de six jours ouvre le projet.
5. **Vendu aux seules PME tunisiennes, le projet est fragile.** Scénario central : environ 11 900 utilisateurs et 0,69 million de dollars de revenus en 2031, résultat annuel à peine positif cette année-là, besoin de trésorerie d'environ 0,65 million de dollars.
6. **Les 500 000 comptes ne s'atteignent que par le secteur public ou l'éducation**, et pas avant 2032-2035 selon l'analyse de marché. Concevoir l'architecture pour cette échelle est raisonnable ; financer la capacité avant un contrat national signé ne l'est pas.

## 2. Décisions

### Prises par vous

| Décision | Conséquence |
|---|---|
| Trois produits étudiés ensemble, documentés séparément | Un document d'ensemble, trois plans, six prompts |
| Tranche verticale pour un client pilote | Jalons M0 à M7 traversant les trois produits |
| Kubernetes avec répartiteur de charge | Docker Compose pour le développement seulement |
| Prêt pour plus de 500 000 comptes | Architecture en cellules, tests de charge par palier E1 à E3 |
| Infra complète (dix domaines) | Sixième partie, ordonnée après le pilote |
| Mode « piggy » pour notre code | Le minimum qui marche, sauf sécurité et demandes explicites |

### Arbitrages issus de la simulation

| Sujet | Arbitrage |
|---|---|
| Identité des agents | Émise par notre service, pas par le service d'identité des humains ; jeton court lié à chaque exécution |
| Droits sur les fichiers | Le service de fichiers fait seul foi ; pas de second système de partage |
| Approbations, exécutions, file de tâches | Remontées dans le socle, avant le premier jalon : les trois produits s'en servent |
| Approbation | Décrite par le serveur et non par l'agent, liée à l'action exacte, à usage unique, groupable par lot |
| Base de données | Accès unique par client, rôles SQL séparés, schéma nommé par identifiant opaque |
| Plan de migration | Catalogue fermé de transformations ; aucun SQL écrit par le modèle n'est exécuté |
| Écriture par un agent | Outil dédié, par lot approuvé une fois ; fichier ouvert ⇒ copie à côté |
| Skills | Texte et étapes déclarées seulement en version 1, aucune exécution de script |
| Règle des trois | Contenu non fiable + données privées + sortie vers l'extérieur ⇒ approbation obligatoire |
| Extension Chrome | Interroge le serveur toutes les 30 secondes ; tâches apprises = liste d'étapes |
| Modèle d'IA | Réglé par organisation ; local par défaut, car la loi soumet à autorisation tout transfert à l'étranger |
| Journal d'audit | Ajout seul, découpé par mois, empreinte quotidienne exportée hors plateforme |

## 3. Architecture cible

Une **cellule** est un ensemble Kubernetes complet qui sert un nombre borné de comptes (repère : 5 000, à fixer par mesure). On en déploie une seule jusqu'au dernier palier de charge ; monter en charge revient à ajouter des cellules derrière un routeur.

```mermaid
flowchart TB
    U["Navigateur : portail et extension Chrome"] --> R["Routeur global<br/>annuaire organisation → cellule"]
    R --> LB1
    R -.-> LB2
    subgraph C1["Cellule 1 — grappe Kubernetes, 3 nœuds"]
        LB1["Répartiteur de charge<br/>adresse virtuelle + contrôleur HAProxy"]
        LB1 --> PORT["Portail<br/>plusieurs copies"]
        LB1 --> API["Service api, sans état<br/>tenants · audit · runs · approvals · ai · mcp · data · agents"]
        LB1 --> OC["Fichiers<br/>OpenCloud"]
        LB1 -- "affinité par document" --> COL["Éditeurs<br/>Collabora"]
        LB1 --> KC["Identité<br/>Keycloak"]
        API --> PG[("PostgreSQL<br/>opérateur, sauvegarde continue")]
        API --> Q["File de tâches<br/>dans PostgreSQL"]
        API --> IA["Modèle d'IA<br/>local ou API, par organisation"]
        API --> OC
        OC --> ST[("Stockage objet")]
        COL --> OC
    end
    subgraph C2["Cellule 2 … n — identiques, ajoutées à la demande"]
        LB2["Répartiteur de charge"]
    end
```

Ce qui est assemblé : fichiers, éditeurs, identité, base de données, et plus tard courrier, messagerie instantanée, visioconférence, tâches, signature. Ce que nous écrivons : le portail, le service `api` et ses modules, l'extension Chrome, le provisionnement et le déploiement.

## 4. Dépendances entre capacités

Gris : socle commun. Bleu : bureautique. Vert : données. Orange : agents et extension. Le chemin le plus long vers la première démonstration passe par l'identité, les fichiers, l'import, le profilage, le plan de migration, la migration, les outils de données et l'export.

```mermaid
flowchart LR
    CAP01["01 Identité unique et jetons"]:::T
    CAP02["02 Client, membres, invitations"]:::T
    CAP03["03 authorize() et référence de ressource"]:::T
    CAP04["04 Journal d'audit commun"]:::T
    CAP05["05 Exécutions et file de tâches"]:::T
    CAP06["06 Approbations et notifications"]:::T
    CAP07["07 chat(), politique IA, usage"]:::T
    CAP08["08 Socle MCP et jetons d'exécution"]:::T
    CAP09["09 Identité d'agent hors session"]:::T
    CAP10["10 Fichiers du Drive et versions"]:::B
    CAP11["11 Édition et coédition"]:::B
    CAP12["12 Partage de fichiers"]:::B
    CAP13["13 Extraction de texte"]:::B
    CAP14["14 Outils MCP fichiers"]:::B
    CAP15["15 Recherche dans le Drive"]:::B
    CAP16["16 Assistant du portail"]:::B
    CAP17["17 Outils MCP tableur"]:::B
    CAP18["18 Import d'un fichier du Drive"]:::D
    CAP19["19 Profilage SQL"]:::D
    CAP20["20 Plan de migration par IA"]:::D
    CAP21["21 Revue et migration annulable"]:::D
    CAP22["22 Grille et requêtes en langage naturel"]:::D
    CAP23["23 Outils MCP données, lecture et écriture"]:::D
    CAP24["24 Export table vers Excel du Drive"]:::D
    CAP25["25 Boucle d'agent unique"]:::A
    CAP26["26 Embauche et octrois"]:::A
    CAP27["27 Déclencheurs"]:::A
    CAP28["28 Trace, budget, facturation"]:::A
    CAP29["29 Skills et catalogue"]:::A
    CAP30["30 Extension : socle"]:::A
    CAP31["31 Tâches navigateur et rejeu"]:::A
    CAP32["32 Apprendre une tâche"]:::A
    CAP33["33 Kubernetes, réplicas sans état, répartiteur"]:::T
    CAP34["34 Cellules et routage par organisation"]:::T
    CAP01 --> CAP02
    CAP01 --> CAP03
    CAP02 --> CAP10
    CAP10 --> CAP11
    CAP10 --> CAP12
    CAP10 --> CAP13
    CAP03 --> CAP08
    CAP08 --> CAP14
    CAP13 --> CAP14
    CAP13 --> CAP15
    CAP14 --> CAP17
    CAP07 --> CAP25
    CAP08 --> CAP25
    CAP05 --> CAP25
    CAP25 --> CAP16
    CAP14 --> CAP16
    CAP15 --> CAP16
    CAP10 --> CAP18
    CAP05 --> CAP18
    CAP18 --> CAP19
    CAP19 --> CAP20
    CAP25 --> CAP20
    CAP20 --> CAP21
    CAP06 --> CAP21
    CAP21 --> CAP22
    CAP21 --> CAP23
    CAP08 --> CAP23
    CAP23 --> CAP24
    CAP14 --> CAP24
    CAP04 --> CAP06
    CAP01 --> CAP09
    CAP09 --> CAP26
    CAP25 --> CAP26
    CAP06 --> CAP26
    CAP26 --> CAP27
    CAP26 --> CAP28
    CAP01 --> CAP30
    CAP30 --> CAP31
    CAP26 --> CAP31
    CAP29 --> CAP31
    CAP25 --> CAP29
    CAP30 --> CAP32
    CAP29 --> CAP32
    CAP05 --> CAP33
    CAP33 --> CAP34
    classDef T fill:#e8e8e8,stroke:#555,color:#111
    classDef B fill:#cfe3ff,stroke:#2b5fb3,color:#111
    classDef D fill:#d6f0d0,stroke:#3b7a2e,color:#111
    classDef A fill:#ffe1c2,stroke:#b3621b,color:#111
```

## 5. Le fil rouge : de la facture reçue au rapport

Le premier jalon montre ce parcours en version minuscule ; chaque jalon suivant l'épaissit sans en changer les contrats.

```mermaid
sequenceDiagram
    autonumber
    actor H as Utilisateur
    participant P as Portail
    participant A as Service api
    participant F as Fichiers
    participant D as Base du client
    participant M as Modèle d'IA
    H->>F: Dépose un classeur et des factures PDF
    H->>P: « Structurer ce classeur »
    P->>A: Créer une source à partir du fichier
    A->>F: Lire la version épinglée
    A->>D: Charger en brut, profiler
    A->>M: Raffiner le plan de migration
    A-->>P: Plan proposé, questions ouvertes
    H->>P: Valide le plan
    A->>D: Migrer en une transaction
    H->>P: Embauche l'agent facturation
    loop Chaque matin
        A->>F: Lister les nouvelles factures
        A->>M: Extraire les données
        A-->>P: Lot de lignes à approuver
        H->>P: Approuve le lot
        A->>D: Écrire les lignes
    end
    A->>F: Déposer le rapport Excel du mois
    A-->>H: Notification, trace de l'exécution
```

## 6. Jalons

Dates calculées pour un démarrage le 4 janvier 2027 (hypothèse) et une équipe d'environ six développeurs. Les semaines viennent de la simulation et sont à recaler après les essais. La barre de l'infra complète suppose la même équipe, une fois le catalogue livré.

```mermaid
gantt
    title Jalons du pilote, paliers d'échelle et infra complète
    dateFormat YYYY-MM-DD
    axisFormat %b %y
    todayMarker off
    section Pilote
    M0 Essais techniques            :m0, 2027-01-04, 3w
    M1 Fil rouge, trois produits    :crit, m1, after m0, 7w
    M2 Pilote réel, 40 comptes      :m2, after m1, 5w
    M3 IA au quotidien, classeur complet :m3, after m2, 8w
    M4 Agent autonome               :m4, after m3, 6w
    M5 Apprendre une tâche          :m5, after m4, 6w
    M6 Offre et catalogue           :m6, after m5, 5w
    M7 Publication 1.0              :milestone, m7, 2027-12-31, 0d
    section Échelle
    E1 Kubernetes, 500 simultanés   :e1, after m2, 14w
    E2 Mille organisations          :e2, after m5, 5w
    E3 500 000 comptes, deux cellules :e3, after e2, 6w
    Audit externe et durcissement   :au, after e3, 6w
    section Infra complète
    Connecteur courrier, import de fichiers :c0, after m1, 5w
    Console, messagerie, visio, tâches, courrier :c1, after m6, 22w
```

| Jalon | Ce que le pilote voit |
|---|---|
| M0 | Ses 30 documents s'ouvrent et se coéditent ; sept essais techniques tranchés |
| M1 | Dépôt, résumé d'un fichier, une feuille devient une table après approbation, un agent lit trois factures, écrit des lignes approuvées et dépose un Excel |
| M2 | 40 comptes invités, sauvegarde et restauration prouvées, l'extension rejoue une tâche écrite à la main |
| M3 | Rédiger, formules, questions sur les fichiers et les tables ; classeur de 80 000 lignes migré ; grille |
| M4 | Embauche dans le portail, exécution chaque matin, approbations par lot, trace et budget |
| M5 | Une tâche montrée une fois est rejouée sur le vrai portail du fournisseur |
| M6 | Catalogue d'agents, comptage de l'usage |
| E1 à E3 | Même scénario sous charge : plusieurs copies, mille organisations, puis 500 000 comptes sur deux cellules |
| M7 | Audit de sécurité externe passé, dépôt public, version 1.0 |

## 7. Charges

Jours-personne d'un développeur senior assisté d'agents de code, estimés par les sous-agents (optimiste, probable, pessimiste). Les doublons entre équipes ont été retirés : 1 359 jours bruts, 1 295 après arbitrage.

| Partie | Lots | Optimiste | Probable | Pessimiste |
|---|---|---|---|---|
| P1 Socle commun | 30 | 92 | 154 | 251 |
| P2 Bureautique + IA | 20 | 73 | 121 | 194 |
| P3 Data Studio | 20 | 104 | 163 | 237 |
| P4 Agents + extension Chrome | 24 | 100 | 148 | 230 |
| P5 Infrastructure, sécurité, exploitation | 30 | 126 | 204 | 322 |
| P6 Infra complète, part du pilote | 8 | 30 | 50 | 92 |
| **Version 1** | **132** | **525** | **840** | **1 326** |
| P6 Infra complète, le reste | 28 | 190 | 313 | 586 |
| Reporté après la version 1 | 14 | 84 | 142 | 262 |

```mermaid
xychart-beta
    title "Version 1 : jours-personne probables par partie"
    x-axis ["P1 Socle", "P2 Bureautique", "P3 Données", "P4 Agents", "P5 Infra", "P6 Pilote"]
    y-axis "Jours-personne" 0 --> 220
    bar [154, 121, 163, 148, 204, 50]
```

```mermaid
pie showData
    title Version 1 par phase du plan d'origine (jours-personne probables)
    "Phase 0 essais" : 55
    "Phase 1 socle et fichiers" : 184
    "Phase 2 IA" : 119
    "Phase 3 données" : 168
    "Phase 4 agents" : 125
    "Phase 5 extension" : 84
    "Phase 6 durcissement, échelle" : 55
    "Infra complète, pilote" : 50
```

**Durée selon l'équipe.** Calcul : charge médiane simulée (897 jours pour la version 1, 363 de plus pour l'infra complète), 18 jours productifs par mois, 75 % d'efficacité.

| Développeurs à plein temps | Version 1 | Version 1 + infra complète |
|---|---|---|
| 4 | 17 mois | 24 mois |
| 6 | 11 mois | 16 mois |
| 8 | 8 mois | 12 mois |

Au-delà de huit développeurs, le gain est surtout théorique : l'enchaînement des dépendances limite ce qui peut se faire en parallèle. L'équipe de sept personnes envisagée compte cinq profils techniques ; elle correspond à la ligne « 6 » seulement si l'architecte développe aussi.

Les lots propres à Kubernetes et à la cible de 500 000 comptes pèsent environ 100 jours-personne dans ce total, par rapport à un serveur unique.

## 8. Coûts d'exploitation par palier

Fourchettes mensuelles hors personnel, estimées par la simulation. Seuls les prix d'API de modèles et de cartes graphiques louées sont sourcés ; l'hébergement en Tunisie et toutes les extrapolations ne sont pas vérifiés.

| Palier | Infrastructure | Coût mensuel | Exploitation humaine |
|---|---|---|---|
| Pilote, 40 utilisateurs, serveur unique | 1 serveur | 200 à 1 000 € | 4 à 6 jours par mois |
| Pilote, 40 utilisateurs, grappe | 3 nœuds | 500 à 1 900 € | 7 à 10 jours par mois |
| 10 clients, 400 utilisateurs | 7 nœuds | 2 000 à 6 500 € | 12 à 18 jours par mois |
| 5 000 comptes | 1 cellule | 2 000 à 7 000 € | 1 personne |
| 50 000 comptes | 10 cellules | 20 000 à 70 000 € | 4 à 6 personnes |
| 500 000 comptes | 100 cellules | 200 000 à 700 000 € | 10 à 15 personnes |

Ce qui casse en premier quand on monte : la capacité du modèle d'IA dès 5 000 comptes, puis le schéma par client et la recherche plein texte entre 50 000 et 500 000.

## 9. Potentiel à cinq ans (2027-2031)

Modèle chiffré à partir de 25 hypothèses rassemblées par recherche (valeur basse, centrale, haute). La plupart des hypothèses commerciales ne sont pas vérifiables aujourd'hui ; les chiffres ci-dessous donnent des ordres de grandeur, pas des prévisions.

### Trois scénarios

| 2031 | Prudent (tout défavorable) | Central | Ambitieux (tout favorable) |
|---|---|---|---|
| Organisations clientes | 27 | 315 | 3 767 |
| Utilisateurs | 325 | 11 875 | 229 494 |
| Revenus annuels | 12 000 $ | 688 000 $ | 22,3 M$ |
| Coûts annuels | 590 000 $ | 648 000 $ | 2,4 M$ |
| Résultat de l'année | −578 000 $ | +40 000 $ | +19,8 M$ |
| Trésorerie cumulée | −2,0 M$ | −0,61 M$ | +27,8 M$ |

Les colonnes extrêmes cumulent toutes les hypothèses dans le même sens ; elles bornent le possible et ne sont pas vraisemblables.

```mermaid
xychart-beta
    title "Scénario central : revenus (courbe montante) et coûts, en milliers de dollars"
    x-axis [2027, 2028, 2029, 2030, 2031]
    y-axis "Milliers de dollars" 0 --> 700
    line [9, 47, 124, 289, 688]
    line [172, 226, 303, 421, 648]
```

### Vingt mille tirages sur les hypothèses

| Mesure en 2031 | 1 chance sur 10 d'être en dessous | Médiane | 1 chance sur 10 d'être au-dessus |
|---|---|---|---|
| Utilisateurs | 12 000 | 25 500 | 227 000 |
| Revenus annuels | 0,67 M$ | 1,39 M$ | 3,88 M$ |
| Trésorerie cumulée | −2,10 M$ | −0,51 M$ | +0,84 M$ |
| Point bas de trésorerie | −2,11 M$ | −0,73 M$ | −0,33 M$ |

| Probabilité | Valeur |
|---|---|
| Résultat de l'année 2031 positif | 65 % |
| Investissement remboursé fin 2031 | 29 % |
| Plus de 100 000 utilisateurs fin 2031 | 17 % |
| Plus de 500 000 utilisateurs fin 2031 | moins de 0,1 % |

La médiane des tirages dépasse le scénario central parce que plusieurs hypothèses ont une marge bien plus large à la hausse qu'à la baisse (taille des contrats publics, expansion régionale).

### Ce que le modèle enseigne

- **Il faut financer entre 0,7 et 2,1 millions de dollars** avant l'équilibre, selon le scénario.
- **Un déploiement public national au prix central est déficitaire.** À 1 dollar par utilisateur et par mois, pour un coût d'infrastructure et d'IA d'environ 1,5 dollar, 160 000 comptes font perdre environ 0,9 million de dollars par an. Un tel contrat n'a de sens qu'avec un prix supérieur à 1,5 dollar, ou des comptes légers (élèves) coûtant beaucoup moins cher à servir.
- **Les leviers de revenu** sont, dans l'ordre : le rythme d'acquisition, les contrats publics et grands comptes, puis l'expansion vers le Maroc et l'Algérie (environ 47 300 PME contre 12 487 en Tunisie).
- **Le produit le plus menacé** est celui des agents et de l'extension, face aux agents de navigateur généralistes ; sa protection est l'intégration aux données locales et la bibliothèque de tâches apprises.

### Repères de marché

| Fait | Valeur | Source |
|---|---|---|
| Entreprises de 10 à 199 salariés en Tunisie | 12 487 | INS, répertoire national des entreprises 2025 |
| Entreprises de 200 salariés et plus | 909 | INS, répertoire national des entreprises 2025 |
| Agents publics | 652 498 | INS, fonction publique 2018-2025 |
| Enseignants ; élèves | 160 300 ; 2,34 millions | Presse, rentrée scolaire |
| Microsoft 365 et Google Workspace, premier prix | 7 $ par utilisateur et par mois | Comparatif de prix 2027 |
| openDesk (Allemagne) | Plus de 200 000 licences vendues, 8 475 en production fédérale | Presse spécialisée |

### Hypothèses propres au modèle

En plus des hypothèses de marché : l'expansion régionale ajoute 15 % puis 30 % du multiplicateur de marché aux nouveaux clients ; le nombre de clients est plafonné à 30 % du marché adressable ; un nouveau client compte pour une demi-année ; l'équipe de base suit la trajectoire centrale (7 personnes, +20 % par an) et s'y ajoutent une personne de support pour 50 organisations clientes et une pour 50 000 comptes d'un déploiement national.

## 10. Risques

```mermaid
quadrantChart
    title Risques principaux relevés par la simulation
    x-axis "Peu probable" --> "Très probable"
    y-axis "Impact modéré" --> "Impact fort"
    quadrant-1 "À traiter en premier"
    quadrant-2 "À surveiller"
    quadrant-3 "Secondaire"
    quadrant-4 "À réduire"
    R1: [0.74, 0.85]
    R2: [0.94, 0.68]
    R3: [0.80, 0.81]
    R4: [0.77, 0.77]
    R5: [0.83, 0.87]
    R6: [0.97, 0.63]
    R7: [0.75, 0.65]
    R8: [0.80, 0.59]
    R9: [0.84, 0.68]
    R10: [0.72, 0.56]
    R11: [0.45, 0.84]
```

| | Risque | Probabilité | Impact | Parade |
|---|---|---|---|---|
| R1 | Le service de fichiers n'offre ni identité de service ni cloisonnement entre organisations | 4 | 5 | Essai éliminatoire S1 ; repli : tenir nous-mêmes le lien avec l'éditeur et le stockage |
| R2 | Un agent planifié n'a pas d'identité quand personne n'est connecté | 5 | 4 | Identité d'agent émise par notre service |
| R3 | La coédition casse derrière le répartiteur de charge | 4 | 5 | Affinité par document, test de coédition à deux copies |
| R4 | Un document piégé fait sortir des données par un outil autorisé | 4 | 5 | Règle des trois, approbation liée à l'action |
| R5 | Le modèle local appelle mal les outils en français et en arabe | 4 | 5 | Essai S5 ; une exécution par facture ; API si la politique du client le permet |
| R6 | Le Data Studio dépasse son délai | 5 | 4 | Connecteurs externes reportés ; trois classeurs du pilote obtenus à l'avance |
| R7 | Le rejeu échoue sur les vrais portails | 4 | 4 | Plusieurs repères par cible, arrêt plutôt que deviner |
| R8 | Les factures scannées ou en arabe sont illisibles | 4 | 4 | Mesure sur 30 factures réelles avant engagement |
| R9 | Transfert de données à l'étranger sans autorisation | 4 | 4 | Modèle local par défaut ; dossier déposé un mois avant le pilote |
| R10 | La grappe dépasse les moyens d'une seule personne | 4 | 4 | Binôme, fiches de procédure |
| R11 | Fuite entre clients par le SQL | 3 | 5 | Rôle lecteur par organisation, tests d'isolation en intégration continue |

Hors graphe, car non noté par la simulation : plusieurs briques réservent le multi-client ou la haute charge à leurs éditions payantes (signalé pour le courrier, la messagerie instantanée et les fichiers). À vérifier avant chaque adoption.

## 11. Essais de phase 0

| Essai | Question | Durée | Si échec |
|---|---|---|---|
| S1 | Fichiers, éditeur et identité tiennent-ils ensemble : identité de service, deux organisations cloisonnées, origine unique, coédition derrière le répartiteur, stockage ? | 6 jours | Repli : lien avec l'éditeur et stockage tenus par nous |
| S2 | Fidélité sur 30 documents réels en français et en arabe | 4 jours | Réévaluer l'éditeur |
| S3 | Modèle local contre API : qualité, charge, matériel | 5 jours | API par défaut si le client y consent |
| S4 | Lecture d'un classeur de 80 000 lignes, grille de 100 000 lignes, étanchéité du SQL | 4 jours | Réduire le périmètre de la grille |
| S5 | Appel d'outils par le modèle local, 20 tâches en français et en arabe | 4 jours | Agents réservés aux clients acceptant une API |
| S6 | Extraction de texte, recherche en arabe et en français, détection d'un fichier modifié | 3 jours | Recherche du service de fichiers, ou vecteurs |
| S7 | Réception d'une tâche par l'extension | 2 jours | Autre canal |

## 12. Décisions qui vous reviennent

1. **Le client pilote.** La simulation commerciale suggère une structure publique ou un établissement d'enseignement plutôt qu'une PME ; la PME reste le terrain le plus rapide pour prouver le produit.
2. **Modèle d'IA.** Local par défaut (matériel avec carte graphique à prévoir dès la phase 0) ou API étrangère avec autorisation préalable.
3. **Navigateur de fichiers.** Garder celui du service de fichiers (recommandé) ou réécrire le nôtre : 15 à 20 jours d'écart.
4. **Équipe et financement.** Six développeurs pour tenir onze mois ; 0,7 à 2,1 millions de dollars à financer avant l'équilibre.
5. **Kubernetes dès le pilote, ou au palier E1.** Un serveur unique coûte moins cher et demande moins d'exploitation pendant les premiers mois ; la cible reste Kubernetes.
6. **Hébergeur en Tunisie.** Aucun tarif vérifié à ce jour.
7. **Sens de « 500 000 clients ».** Retenu : 500 000 comptes utilisateurs.

## 13. Méthode et limites

- Huit sous-agents ont simulé le développement sans écrire de code : socle, bureautique et IA, données, agents et extension, sécurité et exploitation, parcours de bout en bout, potentiel, complétude. Un neuvième a consolidé le référentiel commun.
- Les charges sont des estimations de modèles de langage, pas des mesures. La dispersion simulée suppose des lots indépendants, ce qui la sous-estime ; la fourchette optimiste-pessimiste est le repère prudent.
- Les faits externes ont été vérifiés par recherche quand c'était possible ; le reste est marqué « non vérifié » dans les rapports détaillés (`annexes-simulation.zip`).
- Correction par rapport aux versions précédentes : OpenCloud est sous licence Apache-2.0.
- Sources principales des chiffres de marché : [INS, répertoire national des entreprises 2025](https://www.ins.tn/sites/default/files-ftp3/files/publication/pdf/RNE%202025.pdf) ; [INS, fonction publique 2018-2025](https://www.ins.tn/sites/default/files-ftp3/files/publication/pdf/La%20fonction%20publique%20-%202018-2025.pdf) ; [rentrée scolaire, Webdo](https://www.webdo.tn/fr/actualite/national/rentree-scolaire-234-millions-deleves-et-160-300-enseignants-attendus-ce-mardi/403991/) ; [prix Microsoft 365 et Google Workspace](https://ecorpit.com/microsoft-365-vs-google-workspace-pricing-2027/) ; [openDesk](https://borncity.com/news/opendesk-mehr-als-200-000-verkaufte-lizenzen-zwingen-zendis-zum-umbau/) ; [salaires des développeurs en Tunisie](https://www.tanitjobs.com/blog/629/developpeur-informatique-tunisie-salaires-2026/). Les sources techniques sont dans les rapports détaillés.
- Non vérifié à ce jour : tarifs d'hébergement en Tunisie, interfaces de TunTrust et d'El Fatoora, tenue à 500 000 comptes des briques assemblées, licence d'édition de certaines fonctions multi-client.
