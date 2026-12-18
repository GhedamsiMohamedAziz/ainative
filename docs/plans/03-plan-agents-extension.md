# Projet Aziz — Plan du produit 3 : agents et extension Chrome

> Version 1.0 — 17 décembre 2026. Plan de décision du troisième produit : les agents d'IA qu'une organisation « embauche », et l'extension Chrome qui leur permet d'agir sur des sites web.
> Ce plan complète le document d'ensemble (`00-ensemble.md`) sans le répéter : mêmes jalons, mêmes chiffres, mêmes mots. Aucun code n'a été écrit.
> Toutes les charges et durées ci-dessous sont des estimations issues d'une simulation à blanc, pas des mesures. Ce qui n'a pas pu être contrôlé est marqué « non vérifié ».

## 1. En bref

- **Ce que fait le produit.** Un administrateur choisit un agent dans un catalogue et l'embauche pour son organisation : il lui confie un dossier, une table, un horaire et des approbateurs. L'agent travaille seul (lire les factures du matin, proposer des lignes, préparer un rapport) et s'arrête devant toute écriture jusqu'à l'accord d'un humain. L'extension Chrome apprend une saisie montrée une fois sur un site web, puis la rejoue avec les données de la base, sous les yeux de l'utilisateur.
- **Pour qui.** Les équipes administratives et comptables d'une organisation de quelques dizaines de personnes ; dans le scénario « Société Pilote », Amira (administratrice) embauche l'agent de facturation et Sami (comptable) saisit sur le portail d'un fournisseur.
- **Ce que la simulation a changé.** Le plan d'origine ne permettait de dérouler ni la journée de l'agent ni celle de l'extension : 40 trous relevés. Corrections majeures : l'agent reçoit une identité propre, émise par notre service ; les écritures passent par un lot approuvé une fois ; le catalogue de la version 1 compte deux agents au lieu de cinq ; les tâches apprises sont des listes d'étapes sans aucun script ; l'extension interroge le serveur toutes les 30 secondes. L'agent est visible dès le jalon M1 (au lieu de la semaine 31) et l'extension dès M2 (au lieu de la semaine 39).
- **Charge.** 24 lots, 148 jours-personne probables (100 dans le cas optimiste, 230 dans le cas pessimiste) : 78 pour les agents, 70 pour l'extension. Deux lots sont reportés après la version 1 (17 jours probables).
- **Durée.** Le produit se construit du jalon M0 au jalon M5, soit du 4 janvier au 6 septembre 2027 dans le calendrier du document d'ensemble, puis il est publié avec la version 1.0 fin décembre 2027. Cela représente environ 11 mois de travail d'un développeur, avec deux pointes (M2, puis M4 et M5).
- **Trois risques principaux.** (1) Le modèle d'IA local appelle mal les outils en français et en arabe. (2) Le rejeu d'une tâche apprise échoue sur les vrais portails. (3) Les factures scannées ou en arabe sont illisibles. Chacun a un essai ou une mesure avant engagement (sections 8 et 9).

## 2. Ce que le pilote verra, jalon par jalon

| Jalon | Ce que ce produit livre | Ce que le pilote voit |
|---|---|---|
| M0 | Deux essais : le modèle local sait-il appeler des outils en français et en arabe ; l'extension reçoit-elle une tâche | Rien pour ce produit ; les essais sont tranchés |
| M1 | Boucle d'agent unique ; agent de facturation embauché par un formulaire minimal et lancé par un bouton ; trace sous forme de liste d'étapes ; squelette d'extension soumis à la boutique Chrome | Un agent lit trois factures PDF, propose des lignes, les écrit après une seule approbation et dépose un Excel |
| M2 | Tâches écrites à la main, rangées en base ; extension : connexion, réglages, interrogation toutes les 30 secondes, rejeu d'une tâche de cinq étapes, pause avant l'envoi, retour du résultat | L'extension rejoue une tâche écrite à la main sur un faux portail fournisseur, avec une ligne de la base |
| M3 | Banc d'évaluation des agents : des cas d'essai rejoués à chaque changement | Rien de nouveau à l'écran pour ce produit |
| M4 | Embauche dans le portail, ressources confiées, budgets, écran de trace, déclenchement chaque matin, second agent (rapports de données), rapport mensuel | L'agent de facturation travaille chaque matin ; approbations par lot ; trace et budget visibles |
| M5 | Enregistreur, compilation en liste d'étapes, relecture, publication, rattachement à l'agent, banc « 9 rejeux réussis sur 10 », publication sur la boutique Chrome | Une tâche montrée une fois est rejouée sur le vrai portail du fournisseur |
| M6 | Aucun lot propre : le catalogue de deux agents et le comptage de l'usage (livré à M4) servent de base à l'offre commerciale | Catalogue d'agents, comptage de l'usage |
| M7 | Format ouvert des tâches apprises publié ; audit de sécurité externe | Version 1.0 |
| E1 | 100 exécutions d'agent par heure ; une copie du service arrêtée en pleine exécution, reprise sans action en double | Rien ne change pour lui |
| E2 | Pic du matin étalé : tous les agents ne partent pas à la même minute | Rien ne change pour lui |
| E3 | Scénario complet rejoué sous charge, sur deux cellules (une cellule = un ensemble complet de serveurs pour un nombre borné de comptes) | Rien ne change pour lui |

Les paliers E1 à E3 sont menés par la partie infrastructure ; ce produit n'y a pas de lot, mais il doit y passer.

## 3. Comment il fonctionne

**Du catalogue à l'embauche.** Le catalogue contient des définitions d'agent (version 1 : « assistant facturation » et « reporting de données »). Embaucher, c'est activer une définition pour son organisation en fixant quatre choses : les droits de l'agent, figés ce jour-là ; les ressources précises qu'on lui confie (un dossier, une table, un site) ; les personnes qui approuvent ; un budget. L'agent agit au nom de la personne qui l'a embauché, son mandant : si elle quitte l'organisation, l'agent est suspendu.

**Une exécution est une suite d'étapes.** Chaque étape est un appel au modèle d'IA, un appel d'outil ou une attente. Tout l'état est en base : n'importe quelle copie du service peut reprendre une exécution interrompue. La même boucle (le va-et-vient entre le modèle et ses outils) sert l'assistant du portail et les agents embauchés ; seule la liste d'outils change. Exécutions, approbations et déclencheurs appartiennent au socle commun aux trois produits ; ce produit s'en sert.

**Les garde-fous.**
- *Approbation.* Toute écriture d'un agent s'arrête jusqu'à l'accord d'un humain. La demande est rédigée par le serveur et non par l'agent, liée à l'action exacte, à usage unique, valable 72 heures, et groupée par lot avec aperçu. Un agent ne peut jamais approuver.
- *Règle des trois.* Une exécution qui a lu un contenu non fiable (une facture reçue) et des données privées ne peut rien envoyer vers l'extérieur sans approbation.
- *Budget.* Exprimé en étapes, en jetons (l'unité de texte que consomme le modèle) et en minutes ; jamais en monnaie. À l'épuisement, l'exécution s'arrête proprement.
- *Trace.* Chaque étape est consultable. Son contenu reste une donnée de l'organisation, purgée après 30 jours ; le journal d'audit, lui, ne contient jamais de contenu.

**Les tâches apprises (« skills »).** Un skill est une fiche d'instructions versionnée. Pour le navigateur, c'est une liste d'étapes déclarées (aller à une page, cliquer, remplir, choisir, attendre, vérifier, relever une valeur). Aucun script n'est exécuté. Seul un administrateur publie un skill, et l'agent est épinglé sur une version précise : modifier le skill ne change pas l'agent à son insu.

**L'extension Chrome.** Elle connecte l'utilisateur, interroge le serveur toutes les 30 secondes, signale une tâche par une pastille, affiche les valeurs en entier et demande l'accord. Elle rejoue ensuite les étapes dans la session que l'utilisateur a déjà ouverte sur le site, et s'arrête avant chaque envoi de formulaire. En mode « Apprendre », elle enregistre clics et saisies, sans capture d'écran ni mot de passe. Mot de passe, code à usage unique, captcha et pièce jointe restent des gestes de l'utilisateur.

```mermaid
flowchart TB
    subgraph POSTE["Poste de l'utilisateur"]
        PORT["Portail<br/>catalogue, embauche, approbations, trace"]
        subgraph EXT["Extension Chrome"]
            PAN["Panneau latéral<br/>tâches, accord, « Apprendre »"]
            FOND["Service de fond<br/>interroge le serveur toutes les 30 s"]
            PAGE["Script de page<br/>enregistre et rejoue les étapes"]
        end
        SITE["Portail du fournisseur<br/>session déjà ouverte par l'utilisateur"]
    end
    subgraph API["Service api — plusieurs copies, sans état"]
        AG["Module agents<br/>catalogue, embauches, boucle, skills"]
        BR["Module navigateur<br/>tâches, enregistrements, compilation"]
        SOC["Socle commun<br/>exécutions, approbations, déclencheurs, audit, usage"]
        OUT["Registre d'outils<br/>droits, approbation, règle des trois"]
    end
    FIC["Outils fichiers<br/>produit bureautique"]
    DON["Outils données<br/>Data Studio"]
    IA["Modèle d'IA<br/>local par défaut"]
    BD[("Base de la cellule")]
    ID["Service d'identité"]
    PORT --> AG
    PORT --> SOC
    PAN --> FOND
    PAN --> PAGE
    PAGE --> SITE
    FOND -- "tâches, résultats, enregistrements" --> BR
    PAN -. "connexion" .-> ID
    SOC -- "démarre une exécution" --> AG
    AG -- "une étape, un appel" --> IA
    AG --> OUT
    OUT --> FIC
    OUT --> DON
    OUT --> BR
    AG --> SOC
    BR --> SOC
    SOC --> BD
```

## 4. Le parcours type

Scénario « Société Pilote », deux journées enchaînées : l'agent de facturation du matin, puis la saisie sur le portail du fournisseur. La tâche a été montrée une seule fois par Sami, puis publiée par Amira.

```mermaid
sequenceDiagram
    autonumber
    actor AM as Amira, administratrice
    actor SA as Sami, comptable
    participant P as Portail
    participant A as Service api, agent
    participant F as Fichiers
    participant D as Base de l'organisation
    participant M as Modèle d'IA
    participant X as Extension de Sami
    participant S as Portail du fournisseur
    SA->>X: Montre une fois la saisie d'une facture avec « Apprendre »
    X->>A: Envoie l'enregistrement, sans capture ni mot de passe
    A->>M: Fait nommer et nettoyer les étapes
    AM->>P: Relit et publie la tâche apprise
    AM->>P: Embauche l'agent avec dossier, table, horaire et approbateurs
    P->>A: Crée l'embauche et son déclencheur
    Note over A: 7 h, personne n'est connecté
    A->>F: Liste les factures nouvelles du dossier
    loop Une exécution par facture
        A->>F: Lit le texte de la facture
        A->>M: Extrait fournisseur, numéro, date et montant
        A->>D: Vérifie le fournisseur et les doublons
    end
    A->>D: Propose un lot de lignes, rien n'est encore écrit
    A-->>AM: Pastille et courriel « 10 factures à écrire, 2 rejetées »
    AM->>P: Relit l'aperçu, décoche une ligne, approuve
    P->>A: Décision d'approbation
    A->>D: Écrit le lot en une transaction annulable
    A->>A: Crée une tâche navigateur pour Sami et se met en attente
    X->>A: Interroge le serveur et reçoit la tâche
    X-->>SA: Pastille, valeurs affichées en entier
    SA->>X: Accepte la tâche
    X->>S: Rejoue les étapes dans la session de Sami
    X-->>SA: Pause avant « Valider »
    SA->>X: Confirme l'envoi
    S-->>X: Message de confirmation et référence
    X->>A: Résultat et référence relevée
    A->>D: Marque la facture « saisie chez le fournisseur », après approbation
    A-->>AM: Notification et trace de l'exécution
```

Trois points à retenir. L'agent ne garde aucune connexion ouverte vers l'extension : c'est elle qui vient chercher sa tâche, ce qui fonctionne avec plusieurs copies du service. Une tâche non prise expire au bout de 48 heures. Une étape d'envoi n'est jamais rejouée automatiquement : en cas de doute après une panne, la question est posée à l'utilisateur.

## 5. Ce que la simulation a trouvé

La simulation a relevé 40 trous dans le plan d'origine pour ce produit. Les principaux, regroupés :

| Trou du plan d'origine | Correction retenue |
|---|---|
| Aucun déclencheur : l'agent ne peut pas partir seul le matin | Horaire par embauche et bouton « Lancer maintenant » ; « nouveau fichier » = modifié depuis la dernière exécution réussie ; une exécution par fichier, jamais deux fois le même |
| L'agent n'a pas d'identité quand personne n'est connecté | Identité émise par notre service, jeton d'accès court lié à chaque exécution ; auprès des fichiers, l'agent est un utilisateur ordinaire avec des partages ordinaires (à valider par l'essai S1) |
| Aucun outil pour écrire des lignes dans une table | Écriture par lot de changements, approuvé une fois et annulable, fournie par le Data Studio |
| Catalogue et embauche confondus ; exemple d'agent incohérent | Une embauche porte ses droits figés, ses ressources, ses approbateurs et son mandant ; ce qui est soumis à approbation doit d'abord être un droit possédé |
| Approbation sans approbateur, sans échéance, sans notification ; une demande par écriture, soit 40 chaque matin | Approbateurs = la personne qui embauche et les administrateurs ; 72 heures ; pastille et courriel ; un lot avec aperçu et lignes décochables ; l'action exécutée est exactement celle approuvée |
| Trois boucles d'agent prévues, et l'approbation livrée trop tard | Une seule boucle et un seul mécanisme d'attente, placés dans le socle avant M1 |
| Appel d'outils par le modèle ni fixé ni mesuré ; un modèle décrit par une simple adresse | Essai S5 ; réglage du modèle par organisation ; réponse validée et deux réparations au plus par étape |
| Budget « 0,50 » sans unité | Étapes, jetons, minutes ; l'usage est compté en quantités, les prix viennent plus tard |
| Mémoire du modèle saturée par les gros fichiers et les gros résultats | Résultats d'outil plafonnés et paginés ; une exécution par facture ; export direct de la table vers Excel sans passer par le modèle |
| Après une panne, un outil peut être rejoué | Clé d'unicité sur toute écriture ; réponse du modèle enregistrée avant l'action ; effet extérieur incertain soumis à l'humain |
| La trace contient du contenu, les journaux n'en veulent pas | Trace = donnée de l'organisation, isolée, purgée à 30 jours ; journal d'audit sans contenu |
| Factures scannées ou en arabe non prévues | PDF contenant du texte d'abord ; lecture des factures scannées par un modèle de vision, mesurée sur 30 factures du pilote |
| Scripts dans les skills : lieu d'exécution non décidé, modification ouverte à tous | Aucun script en version 1 ; skills rangés en base, modifiables par les seuls administrateurs ; l'agent est épinglé sur une version précise |
| Aucune règle contre un document piégé qui fait sortir des données | Règle des trois ; droits et outils fixés avant l'exécution |
| Extension : connexion, canal, destinataire et retour absents | Connexion dédiée ; interrogation toutes les 30 secondes ; tâche adressée à une personne, prise une seule fois, expirée à 48 heures |
| Sites autorisés inconnus à la publication ; panneau impossible à ouvrir à distance | Permission demandée site par site au moment de l'usage, contrôlée aussi côté serveur ; pastille puis clic |
| Format d'une tâche apprise indéfini ; captures d'écran chargées de données personnelles | Liste d'étapes déclarées ; aucune capture ; les gestes sensibles restent manuels |
| Double envoi d'un formulaire après une interruption | Étape d'envoi jamais rejouée seule ; clé d'unicité posée avant l'envoi |
| Délai de revue de la boutique Chrome hors calendrier ; critère « 9 sur 10 » sans banc | Squelette soumis dès M1 ; faux portail fournisseur dans le dépôt |
| Un seul développeur d'interface pour huit écrans puis l'extension | Écrans minimaux ; renfort d'interface pour l'extension |

## 6. Ce qui le relie aux deux autres produits et au socle

| Couture | Avec | Ce qui passe | Doit exister à |
|---|---|---|---|
| Identité de l'agent hors session | Socle, bureautique | L'agent agit sans humain connecté, avec ses propres droits | M0 (essai S1), M1 |
| Boucle d'agent unique | Bureautique | L'assistant du portail réutilise la boucle de ce produit | M1 |
| Exécutions et attente | Socle | Démarrer, suspendre, reprendre une exécution | M1 |
| Approbation et notification | Socle | Demande, décision, pastille puis courriel | M1 (pastille), M4 (courriel) |
| Fichiers | Bureautique | Lister, lire, écrire un fichier ; fichier ouvert ailleurs ⇒ copie à côté | M1 |
| Modèle d'IA | Bureautique | Un seul chemin vers le modèle, politique de l'organisation appliquée | M1 |
| Écriture de lignes | Data Studio | Lot de changements approuvé une fois, annulable | M1 |
| Export vers Excel | Data Studio, bureautique | Une table devient un fichier du Drive | M1 |
| Usage | Socle | Jetons, étapes et minutes comptés | M1 (table), M4 (comptage) |
| Règle des trois | Socle, sécurité | Chaque outil déclare ce qu'il lit et où il envoie | M1 (mécanisme), M4 (tests) |
| Agent vers extension, et retour | Socle, Data Studio | Tâche navigateur, résultat, ligne marquée « saisie » | M2 |
| Paramètres d'une tâche ↔ colonnes | Data Studio | Les valeurs viennent de la base et sont montrées avant l'envoi | M2 (écrit à la main), M5 (appris) |
| Sauvegarde | Infrastructure | Une approbation et un skill dans l'exercice de restauration | M2 |
| Factures scannées | Bureautique | Lecture par modèle de vision | M3 (mesurée), M4 (en service) |
| Déclencheurs | Socle, bureautique | Horaire ; nouveau fichier détecté | M4 |
| Lecture en base propre à chaque agent | Data Studio | L'agent ne lit que les tables confiées | M4 |
| Courrier existant | Infra complète | L'agent lit le courrier de son mandant et prépare un brouillon | M4 |
| Tâche apprise → catalogue → agent | Interne au produit | Enregistrement, brouillon, publication, rattachement | M5 |

```mermaid
flowchart LR
    AGT["Produit 3<br/>agents et extension"]
    SOC["Socle commun"]
    BUR["Produit 1<br/>bureautique et IA"]
    DAT["Produit 2<br/>Data Studio"]
    INF["Infrastructure,<br/>sécurité, exploitation"]
    CMP["Infra complète"]
    SOC -- "identité de l'agent, droits, audit" --> AGT
    AGT -- "exécutions, approbations, déclencheurs, usage" --> SOC
    AGT -- "lire et écrire des fichiers, appeler le modèle" --> BUR
    BUR -- "l'assistant réutilise la boucle" --> AGT
    AGT -- "lire, écrire par lot, exporter" --> DAT
    DAT -- "colonnes qui remplissent une tâche apprise" --> AGT
    INF -- "règle des trois, revue de l'extension, tests de charge" --> AGT
    AGT -- "lire le courrier existant" --> CMP
```

## 7. Lots de travail et charge

Titres simplifiés ; « phase » est celle du plan d'origine (4 = agents, 5 = extension). Le « jalon principal » est une répartition proposée par ce plan : la simulation a chiffré les lots par phase, pas par jalon. Risque noté de 1 à 5.

| Id | Titre | Phase | Jalon principal | Jours probables | Risque |
|---|---|---|---|---|---|
| AGT-01 | Essai S5 : appel d'outils par le modèle local, 20 tâches en français et en arabe | 4 | M0 | 4 | 4 |
| AGT-02 | Définition d'agent, catalogue, table des embauches, écran « Embaucher » | 4 | M1 (écran complet à M4) | 6 | 2 |
| AGT-03 | Moteur d'exécution : file de tâches, exécutions et étapes, boucle, appel d'outils, budgets | 4 | M1 | 10 | 4 |
| AGT-04 | Reprise après panne, clés d'unicité, tests d'arrêt brutal | 4 | M4 (prouvé à E1) | 6 | 4 |
| AGT-05 | Gestion de la mémoire du modèle, réparation des appels d'outils, comptage des jetons | 4 | M4 | 5 | 3 |
| AGT-06 | Déclencheurs : horaires, lancement manuel, une exécution par fichier, fichiers déjà traités | 4 | M4 | 4 | 2 |
| AGT-07 | Attente externe et boîte d'approbations : lots, approbateurs, échéance, notification | 4 | M1 (courriel à M4) | 9 | 3 |
| AGT-08 | Trace d'exécution, écran des exécutions, durée de conservation | 4 | M4 (liste d'étapes dès M1) | 5 | 2 |
| AGT-09 | Skills : versions, publication, épinglage, éditeur minimal | 4 | M2 | 6 | 2 |
| AGT-10 | Agent « assistant facturation » de bout en bout sur 30 factures réelles | 4 | M4 (trois factures dès M1) | 9 | 4 |
| AGT-11 | Agent « reporting de données » et banc d'évaluation minimal | 4 | M3 (agent à M4) | 6 | 3 |
| AGT-13 | Comptage de l'usage, plafonds, export | 4 | M4 | 4 | 2 |
| AGT-15 | Tests d'acceptation des agents : document piégé, droits, budget, reprise | 4 | M4 | 4 | 3 |
| AGT-16 | Socle de l'extension : connexion, panneau latéral en français, arabe et anglais | 5 | M2 (squelette à M1) | 7 | 3 |
| AGT-17 | Sites autorisés : réglage, permissions demandées à l'usage, contrôle côté serveur | 5 | M2 | 3 | 2 |
| AGT-18 | Tâches navigateur côté serveur : table, outil de l'agent, routes, audit | 5 | M2 | 6 | 3 |
| AGT-19 | Réception dans l'extension : interrogation, pastille, prise, accord, résultats en attente | 5 | M2 | 4 | 2 |
| AGT-20 | Enregistreur : clics, saisies, navigations, exclusion des champs sensibles | 5 | M5 | 7 | 3 |
| AGT-21 | Repères robustes dans la page, cadres imbriqués, composants de saisie | 5 | M5 | 8 | 4 |
| AGT-22 | Compilation en skill : liste d'étapes, appel au modèle, écran de relecture | 5 | M5 | 8 | 3 |
| AGT-23 | Moteur de rejeu : reprise après navigation, pause avant envoi, arrêt si la page a changé | 5 | M2 (durci à M5) | 10 | 4 |
| AGT-24 | Banc d'essai : faux portail fournisseur, 10 rejeux paramétrés, test des mots de passe | 5 | M2 (10 rejeux à M5) | 6 | 3 |
| AGT-25 | Publication : fiche de la boutique, politique de confidentialité, paquet d'entreprise, guide | 5 | M5 (squelette soumis à M1) | 5 | 3 |
| AGT-26 | Saisie de bout en bout chez le pilote, sur le portail réel, corrections | 5 | M5 | 6 | 4 |

| Total | Lots | Optimiste | Probable | Pessimiste |
|---|---|---|---|---|
| Agents (phase 4) | 13 | 53 | 78 | 119 |
| Extension (phase 5) | 11 | 47 | 70 | 111 |
| **Produit 3, version 1** | **24** | **100** | **148** | **230** |
| Reporté après la version 1 | 2 | 11 | 17 | 27 |

Sept lots notés 4 sur 5 en risque pèsent 53 des 148 jours probables. Hors de ces 148 jours, six lots de sécurité propres aux agents et à l'extension (43 jours probables, fourchette 26 à 67) sont comptés dans la partie infrastructure et sécurité ; c'est pourquoi le document d'ensemble affiche 125 et 84 jours pour les phases 4 et 5, toutes parties confondues.

```mermaid
xychart-beta
    title "Produit 3 : jours-personne probables par jalon principal"
    x-axis ["M0", "M1", "M2", "M3", "M4", "M5"]
    y-axis "Jours-personne" 0 --> 50
    bar [4, 25, 42, 6, 37, 34]
```

| Jalon | Lots | Jours probables | Durée du jalon | Développeurs équivalents |
|---|---|---|---|---|
| M0 | 1 | 4 | 3 semaines | 0,4 |
| M1 | 3 | 25 | 7 semaines | 1,1 |
| M2 | 7 | 42 | 5 semaines | 2,7 |
| M3 | 1 | 6 | 8 semaines | 0,2 |
| M4 | 7 | 37 | 6 semaines | 2,0 |
| M5 | 5 | 34 | 6 semaines | 1,8 |

Calcul de ce plan, avec la règle du document d'ensemble (18 jours productifs par mois, 75 % d'efficacité) : 148 jours font environ 11 mois de développeur. M2 est la pointe : près de trois développeurs pendant cinq semaines. Si l'équipe ne les a pas, le durcissement du moteur de rejeu et les dix rejeux du banc peuvent glisser vers M5 sans changer la démonstration de M2 (proposition de ce plan, non simulée).

```mermaid
gantt
    title Produit 3 aligné sur les jalons du document d'ensemble
    dateFormat YYYY-MM-DD
    axisFormat %b %y
    todayMarker off
    section Jalons
    M0 Essais techniques                 :m0, 2027-01-04, 3w
    M1 Fil rouge, trois produits         :crit, m1, after m0, 7w
    M2 Pilote réel, 40 comptes           :m2, after m1, 5w
    M3 IA au quotidien, classeur complet :m3, after m2, 8w
    M4 Agent autonome                    :m4, after m3, 6w
    M5 Apprendre une tâche               :m5, after m4, 6w
    M6 Offre et catalogue                :m6, after m5, 5w
    M7 Publication 1.0                   :milestone, m7, 2027-12-31, 0d
    section Agents
    Essai S5, appel d'outils             :a0, 2027-01-04, 3w
    Boucle, embauche minimale, approbation par lot :crit, a1, after m0, 7w
    Skills écrits à la main              :a2, after m1, 5w
    Banc d'évaluation                    :a3, after m2, 8w
    Embauche complète, déclencheurs, trace, deux agents :crit, a4, after m3, 6w
    section Extension
    Essai S7, réception d'une tâche      :x0, 2027-01-04, 3w
    Squelette soumis à la boutique Chrome :x1, after m0, 7w
    Connexion, interrogation, rejeu sur faux portail :crit, x2, after m1, 5w
    Enregistreur, compilation, vrai portail, publication :crit, x5, after m4, 6w
    section Sous charge
    E1 100 exécutions par heure, reprise sans doublon :e1, after m2, 14w
    E2 Pic du matin étalé                :e2, after m5, 5w
    E3 Scénario rejoué sur deux cellules :e3, after e2, 6w
    Format ouvert des skills publié      :milestone, f7, 2027-12-31, 0d
```

Une barre couvre toute la durée de son jalon ; elle ne signifie pas un travail à plein temps (voir le tableau par jalon).

## 8. Risques

Probabilité et impact notés de 1 à 5 par la simulation ; les notes sont celles du document d'ensemble quand le risque y figure.

| | Risque | Probabilité | Impact | Parade |
|---|---|---|---|---|
| R1 | Le modèle local appelle mal les outils en français et en arabe | 4 | 5 | Essai S5 ; une exécution par facture ; modèle par API si la politique de l'organisation le permet |
| R2 | Le rejeu échoue sur les vrais portails (pages dynamiques, vieux formulaires) | 4 | 4 | Plusieurs repères par cible, arrêt plutôt que deviner, étapes manuelles, portail réel du pilote testé tôt |
| R3 | Les factures scannées ou en arabe sont illisibles | 4 | 4 | Mesure sur 30 factures réelles avant engagement ; rejet motivé plutôt que saisie fausse |
| R4 | Un document ou une page piégés déclenchent une écriture, une saisie web ou une sortie de données | 4 | 5 | Règle des trois ; droits fixés avant l'exécution ; approbation liée à l'action ; une valeur ne peut jamais devenir une adresse web |
| R5 | Un agent planifié n'a pas d'identité quand personne n'est connecté | 5 | 4 | Identité d'agent émise par notre service ; voie auprès des fichiers validée par l'essai S1 |
| R6 | La revue de la boutique Chrome est longue, ou l'extension est refusée | 3 | 4 | Squelette soumis dès M1 ; permissions justifiées ; installation manuelle pour cinq personnes du pilote en secours |
| R7 | Fatigue d'approbation : accords donnés sans lire | 3 | 4 | Lots avec aperçu, lignes décochables, aucune approbation automatique, alerte si l'accord médian d'une personne tombe sous 3 secondes |
| R8 | Action en double après une panne (fichier, formulaire web) | 2 | 5 | Clés d'unicité, état « incertain » soumis à l'humain, étape d'envoi jamais rejouée seule |
| R9 | Les contrats des deux autres produits arrivent tard ; un seul développeur d'interface | 4 | 3 | Signatures figées avant M1, écrans minimaux, renfort d'interface pour l'extension |

```mermaid
quadrantChart
    title Risques du produit 3
    x-axis "Peu probable" --> "Très probable"
    y-axis "Impact modéré" --> "Impact fort"
    quadrant-1 "À traiter en premier"
    quadrant-2 "À surveiller"
    quadrant-3 "Secondaire"
    quadrant-4 "À réduire"
    R1: [0.72, 0.86]
    R2: [0.70, 0.67]
    R3: [0.80, 0.60]
    R4: [0.82, 0.79]
    R5: [0.94, 0.68]
    R6: [0.42, 0.66]
    R7: [0.47, 0.57]
    R8: [0.24, 0.84]
    R9: [0.76, 0.40]
```

Hors graphe, car non noté sur cette échelle : c'est le produit le plus menacé par les agents de navigateur généralistes. Sa protection est l'intégration aux données et aux droits de l'organisation, et la bibliothèque de tâches apprises.

## 9. Essais à faire avant de s'engager

| Essai | Question pour ce produit | Critère | Durée | Si échec |
|---|---|---|---|---|
| S5 | Le modèle local appelle-t-il correctement les outils, en français et en arabe ? | Au moins 18 tâches réussies sur 20, avec deux réparations au plus par étape (seuil posé par les rédacteurs) | 4 jours | Agents réservés aux organisations acceptant un modèle par API ; sinon agents limités à un outil par étape |
| S7 | L'extension reçoit-elle une tâche, même quand son service de fond est endormi ? | 20 tâches sur 20 reçues en 60 secondes au plus ; connexion et renouvellement de la connexion fonctionnels | 2 jours | Autre canal : interrogation à l'ouverture du panneau et pastille, sans service de notification tiers |
| S1 (part) | Un agent peut-il lire son dossier partagé, et rien d'autre, sans humain connecté ? | Un des six critères de l'essai éliminatoire | 6 jours pour l'essai entier | Repli : lien avec l'éditeur et stockage tenus par nous |
| S3 (part) | Le matériel retenu sert-il à la fois l'assistant et les agents ? | Réponse courte en 8 secondes au plus à quatre requêtes simultanées | 5 jours pour l'essai entier | Modèle par API par défaut si l'organisation y consent |
| S6 (part) | Un fichier nouveau ou modifié est-il détecté ? | Nouvelle version détectée en 60 secondes au plus | 3 jours pour l'essai entier | Détection par date de modification |

S'y ajoute une mesure, hors phase 0 : la lecture des factures scannées sur 30 factures réelles du pilote, faite à M3 avant la mise en service à M4. Son seuil d'acceptation n'est pas fixé.

## 10. Ce qui est reporté

| Reporté | Jours probables | Signal de retour |
|---|---|---|
| Trois autres agents du catalogue (administratif, ressources humaines, support) | 9 (6 à 14) | Le pilote demande un troisième agent. L'agent de ressources humaines attend en plus une autorisation légale : il touche des données sensibles |
| Connexion à des outils externes : autorisation, secrets, liste d'outils épinglée | 8 (5 à 13) | Premier connecteur externe demandé par une organisation |
| Scripts dans les skills, avec leur bac à sable | non chiffré | Premier script demandé par une organisation ; il s'exécutera alors dans un conteneur jetable, sans réseau ni secret |
| Paiement en ligne et factures d'abonnement | chiffré avec l'infra complète | Jalon M6 ; d'ici là l'usage est compté, plafonné, exporté |
| Canal instantané vers l'extension (connexion permanente ou notification) | non chiffré | Très grande échelle : réveil de l'extension par une notification sans contenu |
| Captures d'écran dans les enregistrements | non chiffré | Besoin démontré, avec un modèle local capable de lire les images * |
| Navigation libre pilotée par le modèle ; branches conditionnelles dans une tâche apprise | non chiffré | Tâche du pilote impossible à décrire par une liste d'étapes * |
| Edge et second navigateur | non chiffré | Organisation équipée d'un autre navigateur ; prise en charge non vérifiée * |
| Éditeur de skills riche, comparaison de versions | non chiffré | Plus d'une dizaine de skills à maintenir dans une organisation * |

\* Signal proposé par ce plan ; la simulation n'en donnait pas.

## 11. Décisions qui vous reviennent

1. **Modèle d'IA : local par défaut, ou API étrangère avec autorisation préalable.** Ce produit est le plus sensible à ce choix : si l'essai S5 échoue et que le modèle reste local, les agents sont limités à un outil par étape.
2. **Ce que le pilote doit fournir, et quand.** 30 factures réelles avant M3 ; un accès au vrai portail d'un fournisseur et une personne disponible pour montrer la saisie avant M5 ; les noms des approbateurs avant M4.
3. **Approbation des écritures.** Par défaut, toute écriture d'un agent est approuvée par un humain ; seul le propriétaire de l'organisation peut lever cette règle pour les écritures de lignes. Nous recommandons de ne pas la lever pendant le pilote : elle évite la décision purement automatisée.
4. **Durée de conservation des traces.** 30 jours proposés ; une durée plus longue aide à expliquer une erreur ancienne, mais garde plus longtemps du contenu de documents.
5. **Renfort d'interface.** Un second développeur d'interface pour la pointe de M2 et pour M5, ou un glissement assumé d'une partie de l'extension.
6. **Nom définitif du produit.** La fiche publique de l'extension sur la boutique Chrome le portera ; mieux vaut le fixer avant la publication de M5.
7. **Catalogue de la version 1.** Confirmer deux agents ; un troisième se décide sur demande du pilote.

## 12. Limites

- Les charges sont des estimations de modèles de langage. Les dépendances entre lots ont été écrites pour l'ordre par phases du plan d'origine ; la répartition par jalon et le nombre de développeurs équivalents sont des calculs de ce plan, non simulés.
- L'essai S7 (2 jours) n'est porté par aucun lot de ce produit dans le fichier des lots ; il n'est donc pas dans les 148 jours.
- Non vérifié côté modèle : fenêtre de contexte par défaut et troncature de certains serveurs de modèles ; acceptation d'un point dans un nom d'outil ; qualité de l'appel d'outils en arabe (objet de l'essai S5).
- Non vérifié côté extension : dépôt d'une pièce jointe par l'extension ; reconnexion silencieuse ; accès à certains composants fermés des pages ; prise en charge par Edge ; test automatisé de l'extension ; frais du compte développeur de la boutique Chrome. Le délai de revue de la boutique varie de quelques jours à quelques semaines.
- Non vérifié côté fichiers : création du compte de l'agent et durée de son jeton d'accès auprès du service de fichiers (essai S1).
- Non vérifié côté commerce : passerelles de paiement et règles de facturation en Tunisie.
- Le seuil d'acceptation de la lecture des factures scannées et les 30 factures elles-mêmes n'existent pas encore.
- Le vrai portail fournisseur du pilote n'a pas été examiné : le risque R2 ne sera réellement mesuré qu'à M5.
