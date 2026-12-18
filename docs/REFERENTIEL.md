# RÉFÉRENTIEL COMMUN — projet « Aziz »

Version 1.0 du 17 décembre 2026. Base unique des rédacteurs de prompts de construction. Sources : `0-arbitrages.md` (prime), `plan-v1.1.md`, rapports 1 à 8. Un nom défini ici (table, colonne, route, outil, portée, code, type) s'emploie tel quel ; tout nom absent d'ici est interdit dans un prompt tant qu'il n'a pas été ajouté à ce document. « À confirmer par l'essai Sx » signale un fait de brique externe non établi : le prompt concerné doit prévoir le repli indiqué en section 12.

## 1. Objet, parties et vocabulaire

### 1.1 Objet
Plateforme cloud open source et souveraine pour entreprises et administrations tunisiennes, en français, arabe (droite à gauche) et anglais. Trois produits sur un socle commun : suite bureautique web avec IA native ; Data Studio (SGBD natif IA sur PostgreSQL) ; agents IA à embaucher, avec skills et extension Chrome. S'y ajoutent l'infrastructure Kubernetes en cellules (cible : 500 000 comptes) et les briques d'« infra complète ».

### 1.2 Les six parties
| Partie | Périmètre exact | Hors périmètre (frontière) |
|---|---|---|
| **P1 — Socle commun** | Monorepo, CI, `packages/shared` ; accès base (`withTenant`, rôles SQL, RLS) ; identité (`verifyToken`, `resolveSubject`, session du portail) ; organisations, membres, invitations, réglages ; provisionnement ; `authorize()` ; audit ; file pg-boss ; exécutions, étapes, approbations, notifications, déclencheurs (le mécanisme d'attente externe) ; idempotence ; scellement des secrets ; comptage d'usage ; registre d'outils, `callTool()`, façade MCP, jetons d'exécution ; modèle d'erreur ; coquille du portail (navigation, session, i18n, boîte d'approbations, pages membres, réglages, audit) ; flux des changements de fichiers ; pile Compose de développement | Aucun outil métier ; aucun manifeste Kubernetes ; aucune règle de droits sur les fichiers |
| **P2 — Suite bureautique + IA** | Client OpenCloud unique ; intégration du navigateur de fichiers d'OpenCloud dans la coquille ; ouverture de l'éditeur Collabora ; extraction de texte (Tika) ; lecteur et écrivain xlsx ; `chat()` et politique IA ; recherche et index ; outils du serveur MCP `workspace` ; panneau assistant ; sélecteur de fichier ; image Collabora (polices) ; lecture des factures scannées par modèle de vision | Droits sur les fichiers (OpenCloud les juge) ; boucle d'agent ; tables de données |
| **P3 — Data Studio** | Sources, zone brute, détection de structure, profilage, plan de migration v2, catalogue fermé de transformations, résolution d'entités, compilateur, exécution à blanc, application, retrait, lignage ; grille ; API de lignes ; historique ; question en langage naturel ; lots de changements ; outils du serveur MCP `data` ; rôles SQL de données | Lecture des octets d'un fichier (P2) ; approbations (P1) ; boucle d'agent (P4) |
| **P4 — Agents + extension Chrome** | Définitions d'agent, embauches, octrois ; boucle `runAgent` ; budgets ; écran de trace ; skills ; catalogue de deux agents ; serveurs MCP `agents` et `browser` ; extension MV3 (connexion, sondage, tâches navigateur, enregistrement, compilation, rejeu) ; banc d'essai « faux portail fournisseur » ; publication sur le Chrome Web Store | Tables `runs`, `approvals` (P1) ; outils `files.*` (P2) et `data.*` (P3) |
| **P5 — Infrastructure, sécurité, exploitation** | Manifestes Kubernetes ; k3s, adresse virtuelle, entrée HAProxy ; opérateur PostgreSQL, PgBouncer ; Keycloak, OpenCloud, Collabora en grappe ; stockage objet ; sortie réseau unique ; politiques réseau ; secrets et clé maîtresse ; sauvegardes et exercices de restauration ; supervision ; déploiement continu ; chaîne d'approvisionnement ; modèle de menaces ; campagne des 21 scénarios ; tests de charge E1 à E3 ; cellules et routeur ; dossier légal ; fiches d'exploitation ; fin de contrat | Code applicatif des modules (il en fixe les règles et les teste) |
| **P6 — Infra complète** | Briques de R-46 et leur colle : provisionnement étendu, serveurs MCP par brique, console d'administration complète, fédération LDAP/AD, antivirus, synchronisation de poste, import de fichiers (rclone), connecteur de courrier existant, page d'état, abonnements, paiement local, facture électronique, inscription en libre-service, API publique, conservation légale | Tout ce qui précède ; P6 n'ajoute aucune exception aux règles des sections 5, 6, 9 et 13 |

### 1.3 Glossaire (un seul mot par notion)
| Terme | Définition | Nom de code |
|---|---|---|
| Organisation | Client isolé : une entreprise ou une administration. Seul mot admis en français ; « client » et « espace client » sont interdits pour cette notion | `tenant`, `TenantId` |
| Cellule | Ensemble Kubernetes complet (base, identité, fichiers, éditeur, `api`, portail) servant un nombre borné de comptes | `cell`, `CellId` |
| Annuaire | Seul état global : `organisation → cellule` | tables `cells`, `tenants` |
| Compte | Identité humaine dans le Keycloak d'une cellule | `UserId` |
| Membre | Compte rattaché à une organisation avec un rôle | `memberships` |
| Invitation | Demande de rattachement envoyée par courriel | `invitations` |
| Rôle | `owner`, `admin`, `member`, `guest` : droit d'un membre | `Role` |
| Exploitant | Personne de l'équipe plateforme ; rôle hors organisation | `operator` |
| Sujet | Qui agit : membre, agent, exploitant ou système | `Subject` |
| Portée | Droit d'un agent, de forme `domaine:verbe` | `Scope` |
| Référence de ressource | Désignation unique d'un objet (fichier, version, plage, table, ligne, page web…) | `ResourceRef` |
| Définition d'agent | Entrée du catalogue : manifeste versionné dans le dépôt | `agents/<nom>/agent.yaml` |
| Embauche | Acte par lequel un administrateur active une définition pour son organisation ; produit un agent | `agent_hires` |
| Agent | Principal né d'une embauche ; identifiant = identifiant de l'embauche | `AgentId` |
| Mandant | Humain au nom duquel l'agent agit (celui qui a embauché) | `onBehalfOf`, `hired_by` |
| Octroi | Ressource précise confiée à un agent (dossier, fichier, table, site) | `grants` |
| Exécution | Travail de fond suivi en base, quel qu'en soit le genre | `runs`, `RunId` |
| Étape | Unité d'une exécution : un appel de modèle, un appel d'outil ou une attente | `run_steps` |
| Attente externe | Suspension d'une exécution jusqu'à une approbation ou une tâche navigateur | `waitFor()` |
| Approbation | Accord humain, à usage unique, lié à l'empreinte exacte d'une action | `approvals` |
| Notification | Message adressé à un membre (pastille, courriel, extension) | `notifications` |
| Déclencheur | Règle qui démarre une exécution d'agent (horaire, nouveau fichier) | `triggers` |
| Outil | Fonction enregistrée, appelable par `callTool()` et par MCP | `registerTool()` |
| Serveur MCP | Groupe d'outils exposé sous `/mcp/{tenantId}/{server}` | `workspace`, `data`, `agents`, `browser`, `mail` |
| Puits externe | Outil dont l'effet sort de l'organisation | `sink: 'external'` |
| Skill | Instructions versionnées (texte, ou étapes déclaratives de navigateur), sans script | `skills` |
| Tâche navigateur | Demande de rejeu d'un skill de navigateur dans le Chrome d'un membre | `browser_tasks` |
| Enregistrement | Démonstration captée par « Apprendre une tâche » | `browser_recordings` |
| Source | Fichier du Drive, à version épinglée, chargé dans le Data Studio | `data_sources`, `SourceRef` |
| Zone brute | Schéma temporaire où une source est chargée cellule par cellule | `t_<hex>_raw` |
| Plan de migration | Description versionnée et vérifiable du passage source → tables | `migration_plans`, `MigrationPlan` |
| Migration | Application d'un plan approuvé | `migrations` |
| Retrait | Annulation d'une migration : ses tables partent en schéma d'archive (30 jours) | `retire` |
| Lot de changements | Ensemble d'écritures de lignes proposé en une fois et approuvé une fois | `change_sets` |
| Empreinte | SHA-256 hexadécimal d'un contenu canonique | suffixe `_digest`, `digest` |
| Usage | Quantité consommée (jetons, étapes, minutes) | `usage_events` |
| Essai | Vérification bornée de phase 0 | S1 à S7 |
| Jalon | Livraison verticale (M0 à M7) ou palier d'échelle (E1 à E3) | — |

Mots interdits car ambigus : « client » (dire organisation, ou « client MCP », « client OIDC »), « utilisateur » seul (dire compte, membre ou sujet), « job » (dire exécution, ou tâche de file pour pg-boss), « changeset » en français (dire lot de changements), « tâche » seul pour l'extension (dire tâche navigateur).

## 2. Décisions figées

**A. Commande**
- R-01. Trois produits, six parties P1 à P6, documentées séparément sur ce référentiel.
- R-02. Livraison par tranche verticale pour une organisation pilote : jalons M0 à M7 et E1 à E3 (section 11).
- R-03. Production sur Kubernetes derrière un répartiteur de charge. Docker Compose sert au développement local et à la démonstration M1, à rien d'autre.
- R-04. Cible finale : plus de 500 000 comptes, dizaines de milliers d'organisations, par ajout de machines, prouvé par test de charge, sans réécriture.
- R-05. Les fonctions manquantes des dix domaines de l'audit de complétude sont dans la cible ; le classement pilote / complet / plus tard n'est qu'un ordre.
- R-06. Règle piggy pour notre code : le minimum qui marche, ni abstraction ni échafaudage spéculatifs. Elle ne s'applique ni à la sécurité, ni à l'isolation, ni à R-03, R-04, R-05.

**B. Cible technique**
- R-07. Kubernetes : k3s, 3 nœuds pour le pilote ; adresse virtuelle par kube-vip ou MetalLB ; contrôleur d'entrée HAProxy avec affinité par document (`WOPISrc`) pour Collabora ; ingress-nginx interdit.
- R-08. Une cellule = un ensemble Kubernetes complet pour un nombre borné de comptes (repère 5 000, fixé par mesure à E2). Une seule cellule déployée jusqu'à E3.
- R-09. Règles d'échelle dès M1 : aucun état en mémoire dans `api` ; `tenantId` (UUID opaque) et `cell` sur chaque objet ; annuaire global ; tables globales et tables de cellule jamais jointes ; clés `(tenant_id, id)` ; organisation dans chaque adresse ; émetteur OIDC par cellule ; provisionnement paresseux ; adhésions en base, jamais en groupes Keycloak.
- R-10. Schéma de données d'une organisation : `t_<uuid sans tirets>`, jamais dérivé du slug.
- R-11. Audit : ajout seul par droits SQL, partitionné par mois, empreinte quotidienne exportée hors plateforme ; pas de chaînage par ligne.
- R-12. Secrets : secrets Kubernetes ; identifiants confiés par les organisations scellés en base avec `key_id` ; clé maîtresse séquestrée hors des sauvegardes ; pas de coffre dédié en version 1.
- R-13. Supervision minimale de grappe obligatoire : métriques, journaux, alertes.
- R-14. Le pilote de stockage d'OpenCloud est irréversible ; il est choisi dans l'essai S1 (stockage objet visé).

**C. Identité et droits**
- R-15. Humains : OIDC Keycloak ; MFA obligatoire pour `owner` et `admin` ; rôle exploitant distinct ; accès support soumis à approbation de l'organisation et audité.
- R-16. L'identité d'un agent est émise par `api`, pas par Keycloak. Un agent est un principal propre (`AgentId`), portées figées à l'embauche, mandant humain. Chaque exécution reçoit un jeton opaque, court, lié à l'exécution, révocable, vérifié par `api`.
- R-17. Auprès des fichiers, l'agent est un utilisateur ordinaire d'OpenCloud, avec partages ordinaires et jeton d'application ; voie validée ou éliminée par S1. Repli : `api` devient hôte WOPI et tient le stockage objet.
- R-18. OpenCloud est l'unique source de vérité des droits sur les fichiers ; aucune table de partages. `authorize()` juge nos objets et les portées des agents ; pour un fichier, `api` interroge OpenCloud avec l'identité de l'appelant. Les routes natives de partage sont encadrées par une politique, leur journal est importé dans l'audit.
- R-19. Base : porte unique `withTenant()` ; rôles SQL séparés (propriétaire des migrations, applicatif sous `FORCE ROW LEVEL SECURITY`, lecteur par organisation, migrateur par organisation) ; variable d'organisation locale à la transaction ; test d'isolation générique en CI.
- R-20. MCP : spécification 2026-07-28, sans état. `api` valide ses propres jetons d'agent ; l'autorisation OAuth de clients MCP tiers par Keycloak est reportée.

**D. Socle avant M1**
- R-21. Un seul mécanisme d'attente externe pour approbations, migrations et tâches navigateur : tables `runs`, `run_steps`, `approvals`, `notifications`, file pg-boss, déclencheurs planifiés.
- R-22. Approbation : action structurée décrite par le serveur (jamais par l'agent), liée à l'empreinte exacte des arguments, à usage unique, avec échéance, groupable par lot ; un agent ne peut jamais approuver ; la fatigue est mesurée (accords par personne et par jour).
- R-23. Invitations par courriel (SMTP), import d'adresses, retrait d'un membre : dans le socle, à M2.
- R-24. Tout outil d'écriture accepte une `idempotencyKey`.
- R-25. Flux des changements de fichiers d'OpenCloud vers la file (sondage ou événements, tranché par S6) : il alimente l'indexation et les déclencheurs d'agents.

**E. Suite bureautique + IA**
- R-26. Essai S1 éliminatoire, 6 jours, critères en section 12.
- R-27. On garde le navigateur de fichiers d'OpenCloud pour la gestion courante ; le portail est une coquille (navigation, assistant, données, agents, administration). À confirmer par le commanditaire.
- R-28. Écriture d'un agent dans un fichier verrouillé ⇒ copie voisine, jamais d'écrasement.
- R-29. `workspace` contient `files.list`, `files.read_binary` (version épinglée), `sheet.create`, et `files.search` filtre par dossier et par date. Le format de `sheet.read_range` est défini une seule fois (type `Cell`).
- R-30. `chat()` : configuration de modèle par organisation, sortie structurée conforme à un schéma JSON, appel d'outils. Politique par défaut `local-only` (loi 2004-63). À confirmer par le commanditaire.
- R-31. Factures scannées : lecture par modèle de vision, mesurée sur 30 factures du pilote avant engagement.
- R-32. Essais ajoutés : S5 (appel d'outils par le modèle local, FR/AR), S6 (extraction, recherche FR/AR, détection de changement), S7 (sondage depuis l'extension).

**F. Data Studio**
- R-33. `MigrationPlan` version 2 : fusion d'entités, tables de correspondance, clés générées, découpage d'une feuille, filtres de lignes, ordre de chargement. Catalogue FERMÉ de transformations ; aucun SQL écrit par le modèle n'est exécuté.
- R-34. Étapes obligatoires : détection de structure des feuilles ; résolution d'entités FR/AR avec validation humaine (aucune fusion automatique) ; lignage ligne à ligne (un statut par ligne source).
- R-35. « Retour arrière 30 jours » = retrait de la migration vers un schéma d'archive, avec la liste des écritures faites depuis.
- R-36. Écriture par un agent : `data.write_rows` par lot de changements approuvé une fois ; création de table sans source ; historique des lignes et annulation.
- R-37. Requête libre (langage naturel, `data.query`) : connexion par le rôle lecteur, une seule instruction, transaction en lecture seule, délai armé côté `api`, plafond de lignes.
- R-38. Grille d'édition maison. Connecteurs vers bases externes (PostgreSQL, MySQL, SQL Server) : après la version 1.
- R-39. La source d'une migration peut être un fichier du Drive (`SourceRef`, version épinglée).

**G. Agents + extension**
- R-40. Skills en version 1 : texte et étapes déclaratives ; aucune exécution de script ; édition réservée à `owner` et `admin` ; épinglage par empreinte.
- R-41. Règle des trois : une exécution qui a lu un contenu non fiable ET des données privées ne peut pas appeler un puits externe sans approbation. La portée `external:send` existe.
- R-42. Budget d'exécution en étapes, jetons et minutes ; jamais en monnaie.
- R-43. Extension : sondage du serveur toutes les 30 s ; outil `browser.run_skill` ; format `steps.json` ; client Keycloak `extension` (PKCE) ; permissions d'hôtes optionnelles demandées à l'usage ; délai de revue du Chrome Web Store inscrit au calendrier.
- R-44. Catalogue en version 1 : deux agents, `assistant-facturation` et `reporting-donnees`. Trois autres agents et les MCP externes : après M5 ; lu avec R-52, hors version 1.
- R-45. Comptage d'usage dès M4 ; paiement en ligne avec P6.

**H. Infra complète**
- R-46. Briques retenues : Stalwart + Bulwark (courrier, agenda, contacts), Synapse + Element (messagerie instantanée), La Suite Meet sur LiveKit (visio), La Suite Docs (notes), Vikunja (tâches), Lago (abonnements), ClamAV, OpenArchiver, Documenso + TunTrust, rclone, imapsync, vdirsyncer ; console d'administration maison.
- R-47. Au pilote : seulement un connecteur MCP vers le courrier existant et rclone pour l'import des fichiers.
- R-48. Avant d'adopter une brique : vérifier que ses fonctions multi-organisation et haute charge sont dans l'édition libre (alerte sur Stalwart, Synapse, OpenCloud).
- R-49. OpenCloud est sous Apache-2.0.

**I. Conformité**
- R-50. Déclaration à l'INPDP un mois avant le pilote ; autorisation préalable pour tout transfert à l'étranger (API de modèle, calcul loué, sauvegarde).
- R-51. Facturation électronique tunisienne (El Fatoora / TTN) : nous y sommes soumis comme prestataire ; intégrée par P6.

**J. Chiffrage**
- R-52. Lots retirés (doublons) : PLT-14, PLT-15, PLT-16, PLT-24, PLT-29, PLT-36, OFF-01, OFF-05, OFF-13, SEC-03, SEC-29. Reportés après la version 1 : DAT-20, DAT-21, AGT-12, AGT-14, et les lots CMP classés « plus tard ».

## 3. Architecture et déploiement

### 3.1 Ce qui est assemblé, ce qui est écrit
| Assemblé (non modifié) | Rôle | Écrit par nous | Rôle |
|---|---|---|---|
| PostgreSQL 18 | Base de cellule ; base globale (annuaire) | `services/api` | Un seul service, une image, quatre commandes : `web`, `worker`, `parser`, `migrate` |
| Keycloak | Identités humaines, MFA, realm `aziz` par cellule | `apps/portal` | Coquille Next.js : navigation, assistant, données, agents, approbations, administration |
| OpenCloud | Fichiers, versions, partages, navigateur de fichiers, hôte WOPI | `apps/extension` | Extension Chrome MV3 |
| Collabora Online | Éditeurs (WOPI) | `packages/shared` | Types, schémas JSON, `authorize()`, codes d'erreur |
| Apache Tika | Extraction de texte, hors du processus `api` | `infra/` | Compose, realm, manifestes Kubernetes (Kustomize), images, sauvegarde |
| pg-boss | File de tâches dans PostgreSQL | `agents/`, `skills/` | Définitions d'agent et skills livrés |
| Serveur de modèle compatible OpenAI (vLLM en local) | Modèle d'IA | | |
| HAProxy (entrée), kube-vip ou MetalLB, CloudNativePG, PgBouncer | Grappe | | |
| Prometheus, Loki, Grafana, Alertmanager | Supervision minimale (R-13) | | |
| Briques de R-46 | Infra complète (P6) | Colle P6 | Provisionnement, serveurs MCP, console |

### 3.2 Origines et adresses
- Trois hôtes par cellule : `{cellHost}` (portail, `api`, MCP, OpenCloud : **origine unique**), `office.{cellHost}` (Collabora), `id.{cellHost}` (Keycloak ; émetteur `https://id.{cellHost}/realms/aziz`). En développement : `aziz.localhost`, `office.aziz.localhost`, `id.aziz.localhost`, avec alias réseau entre conteneurs.
- Routage par chemin sur `{cellHost}` : `/api/*` et `/mcp/*` → `api web` ; préfixes d'OpenCloud (WebDAV, Graph, `/app/open`, interface web) → OpenCloud ; le reste → portail. Liste exacte des préfixes d'OpenCloud et intégration de son interface dans la coquille : à confirmer par l'essai S1.
- Aucune configuration CORS : tout appel du navigateur reste sur `{cellHost}`. La console d'administration de Keycloak et l'API Kubernetes ne sont pas exposées au public.
- L'organisation figure dans chaque adresse : `/api/v1/tenants/{tenantId}/…`, `/mcp/{tenantId}/{server}`, pages du portail `/{locale}/t/{tenantId}/…`. Le slug n'est qu'un alias résolu par l'annuaire.

### 3.3 Cellules, annuaire, répliques sans état
- État global : base `aziz_global` (tables `cells`, `tenants`), lue par la route d'annuaire, le provisionnement et l'exploitant ; jamais sur le chemin d'une requête courante. Jusqu'à E3, base globale et base de cellule sont sur le même serveur, par deux poignées distinctes (`globalDb`, `cellDb`).
- Tout le reste est de cellule. Aucune requête ne traverse deux cellules ; aucune clé étrangère ni jointure entre base globale et base de cellule.
- `api web`, `api worker`, `api parser`, portail : N répliques, aucune affinité, aucun état ni minuterie en mémoire, aucun disque local. Session du portail en cookie chiffré ; rafraîchissement de jeton sous verrou consultatif PostgreSQL ; quotas calculés depuis `usage_events` ; limitation de débit à l'entrée (P5).
- `api worker` consomme les files avec secrets ; `api parser` consomme les files `data.import` et `index.file` (analyse de fichiers hostiles) sans clé maîtresse ni sortie réseau hors PostgreSQL, OpenCloud et Tika.
- `api migrate` : tâche Kubernetes avant chaque déploiement, sous verrou consultatif ; tout changement de schéma reste compatible avec la version N-1 (ajouter, basculer, retirer).
- Collabora : nombre de pods fixe, affinité par `WOPISrc`, pas de mise à l'échelle automatique. OpenCloud : nombre de répliques et pilote de stockage à confirmer par l'essai S1.
- Sondes : `GET /healthz` (sans dépendance), `GET /readyz` (base joignable, version de schéma attendue, clés chargées). Arrêt sur `SIGTERM` : fin des requêtes, vidage de la file, délai de grâce.
- Sortie réseau : refus par défaut ; seul le proxy de sortie joint l'extérieur et refuse les plages privées. Modèle d'IA, connecteurs et MCP externes passent par lui.

### 3.4 Schéma
```
 Navigateur : portail (Next.js)  +  extension Chrome (MV3, sondage 30 s)
        │ HTTPS                                   │ HTTPS
        ▼                                         ▼
 [annuaire : slug → cellule]   (routeur multi-cellules à partir de E3)
        ▼
 ══ Cellule ══════════════════════════════════════════════════════════════
  Adresse virtuelle (kube-vip | MetalLB) → entrée HAProxy
   ├─ id.{cellHost} ─────────► Keycloak ×2 (realm aziz)
   ├─ office.{cellHost} ─────► Collabora ×k (affinité WOPISrc)
   └─ {cellHost}
        ├─ /api/*, /mcp/* ───► api web ×N ──┐
        ├─ préfixes OpenCloud ► OpenCloud ──┼──► stockage objet (S1)
        └─ le reste ─────────► portail ×N   │
                                            ▼
      api worker ×N ◄── pg-boss ──► PgBouncer ► PostgreSQL (CloudNativePG)
      api parser ×N ──► Tika             base de cellule + base globale
      api worker ──► proxy de sortie ──► modèle d'IA (local par défaut)
   Supervision : Prometheus, Loki, Grafana, Alertmanager · Sauvegarde hors site
 ═════════════════════════════════════════════════════════════════════════
```

### 3.5 Compose (développement, démonstration M1) et Kubernetes (production)
| Composant | Compose | Kubernetes |
|---|---|---|
| Entrée | Caddy, routage par chemin, TLS interne | HAProxy + adresse virtuelle, TLS 1.3 |
| `api` | 1 `web`, 1 `worker` (qui consomme aussi les files de `parser`) | Déploiements `aziz-api-web`, `aziz-api-worker`, `aziz-api-parser` ; tâche `aziz-api-migrate` |
| Portail | 1 | Déploiement `aziz-portal` |
| PostgreSQL | 1 conteneur, deux bases (`aziz_cell`, `aziz_global`) plus celle de Keycloak | CloudNativePG (1 primaire, 1 à 2 répliques), PgBouncer en mode transaction |
| Keycloak | 1, realm importé puis `infra/keycloak/apply-realm.ts` | 2 répliques, même script |
| OpenCloud | 1, service WOPI actif | Selon S1 ; stockage objet |
| Collabora | 1 | Pods fixes, image `infra/images/collabora` |
| Tika | 1 | Déploiement sans sortie réseau |
| Courriel | Faux serveur SMTP de test | Relais SMTP |
| Modèle | Adresse configurable (aucun modèle dans la pile) | Serveur local hors grappe applicative, joint par le proxy de sortie |
| Supervision, sauvegarde, politiques réseau | Absentes | Obligatoires (P5) |

Les tests de sécurité qui dépendent de l'entrée (en-têtes, filtres de journaux, affinité) tournent sur une recette en grappe, pas sur Compose.

## 4. Dépôt et conventions

### 4.1 Arborescence du monorepo
Un dossier est créé par la première tâche qui en a besoin (R-06) ; les chemins ci-dessous sont imposés.
```
aziz/
├── package.json  pnpm-workspace.yaml  tsconfig.base.json  .nvmrc
├── apps/
│   ├── portal/                         # P1 (coquille) ; pages par partie
│   │   ├── app/[locale]/t/[tenantId]/
│   │   │   ├── files/                  # P2 : navigateur OpenCloud intégré, éditeur, assistant
│   │   │   ├── data/                   # P3 : sources, plans, revue, grille, question
│   │   │   ├── agents/                 # P4 : catalogue, embauches, exécutions, skills
│   │   │   ├── inbox/                  # P1 : approbations, notifications
│   │   │   └── admin/                  # P1 : membres, réglages, audit ; P6 : console complète
│   │   ├── components/ui/              # P1 : composants maison, CSS à propriétés logiques
│   │   ├── components/{files,data,agents}/   # P2, P3, P4
│   │   ├── lib/                        # P1 : client `api`, session, i18n
│   │   ├── messages/{fr,ar,en}.json    # clés i18n du portail
│   │   └── e2e/*.spec.ts               # Playwright, par partie
│   └── extension/                      # P4
│       ├── manifest.json
│       ├── src/{background,sidepanel,content,lib}/
│       ├── public/_locales/{fr,ar,en}/messages.json
│       └── test/*.test.ts  e2e/*.spec.ts
├── services/api/
│   ├── src/
│   │   ├── main.ts  config.ts          # P1 : commandes web | worker | parser | migrate
│   │   ├── platform/                   # P1
│   │   │   ├── db/ auth/ tenants/ members/ settings/ provisioning/ audit/ secrets/
│   │   │   ├── queue/ runs/ approvals/ notifications/ triggers/ usage/ idempotency/
│   │   │   └── mcp/                    # registre, callTool, façade HTTP, jetons d'exécution
│   │   ├── files/                      # P2 : opencloud/ extraction/ xlsx/ index/ tools/
│   │   ├── ai/                         # P2 : chat, assistant
│   │   ├── data/                       # P3 : sources/ profile/ plan/ compile/ migrate/ rows/ ask/ tools/
│   │   ├── agents/                     # P4 : loop/ hires/ skills/ tools/
│   │   ├── browser/                    # P4 : tasks/ recordings/ compile/ tools/
│   │   └── connectors/                 # P6 : mail/ import/ et un dossier par brique
│   ├── migrations/global/              # YYYYMMDDHHMM__p1_<objet>.sql
│   ├── migrations/cell/                # YYYYMMDDHHMM__p<n>_<objet>.sql
│   └── test/                           # tests d'intégration transverses (isolation, routes)
├── packages/shared/src/                # P1 : ids, subject, scopes, resource-ref, errors, authz, schemas/
├── agents/<definition>/agent.yaml      # P4
├── skills/<name>/SKILL.md [steps.json] # P4 : skills livrés, chargés en base au provisionnement
├── infra/
│   ├── compose/                        # P1 : docker-compose.yml, Caddyfile, .env.example
│   ├── keycloak/                       # P1 : realm-aziz.json, apply-realm.ts
│   ├── images/{api,portal,collabora}/  # P1 (api, portal), P2 (collabora)
│   ├── k8s/base/<composant>/           # P5 : api, portal, keycloak, opencloud, collabora, tika,
│   │                                   #      postgres, pgbouncer, ingress, egress, monitoring, backup
│   ├── k8s/cells/<cellId>/             # P5 : surcouche Kustomize par cellule
│   ├── k8s/global/                     # P5 : annuaire, routeur (E2, E3)
│   ├── k8s/bricks/<brique>/            # P6
│   └── backup/                         # P5
├── tests/
│   ├── e2e/                            # scénario « fil rouge » J0 à J5, rejoué à chaque jalon
│   ├── load/                           # P5 : paliers E1 à E3
│   ├── security/                       # P5 : 21 scénarios
│   └── fixtures/                       # classeur, factures, supplier-portal/ (faux portail, P4)
├── docs/{adr,plans,security,ops,legal}/
├── scripts/                            # check-licenses.ts
└── .github/workflows/{ci,nightly}.yml
```
Tests unitaires : à côté du fichier testé, `*.test.ts`. Un test d'intégration propre à un module va dans `services/api/src/<module>/test/`.

### 4.2 Outils retenus
| Sujet | Choix | Statut |
|---|---|---|
| Langage | TypeScript strict partout (serveur, portail, extension) | Plan, ADR 0006 |
| Exécution | Node.js LTS, version figée dans `.nvmrc` ; `tsx` en développement | Rédacteur |
| Paquets | pnpm (espaces de travail), verrou gelé, scripts d'installation désactivés | Plan, rapport 5 |
| Service | Fastify ; validation d'entrée par schémas JSON (ajv intégré) | Plan, rapport 4 |
| Portail | Next.js ; i18n par `next-intl` ; CSS natif à propriétés logiques, composants maison, aucune bibliothèque de composants | Plan ; rédacteur |
| Base | PostgreSQL 18 (`uuidv7()` natif, à confirmer à l'installation) ; pilote `pg` ; migrations SQL brutes appliquées par `api migrate` (table `schema_migrations`) | Rapport 1 ; rédacteur |
| File | pg-boss (planification par `schedule`, clé d'unicité par tâche) | ADR 0007, R-21 |
| Tests | `node:test` + `tsx` (unitaires, intégration) ; Playwright (bout en bout, portail et extension) ; k6 (charge) | Rédacteur ; plan |
| Qualité | `tsc --noEmit`, ESLint, `pnpm audit`, garde-licences en liste blanche (paquets et images) | Rapport 1 |
| MCP | SDK officiel TypeScript, spécification 2026-07-28, Streamable HTTP sans état | R-20 |
| Tableur côté serveur | ExcelJS (lecture en flux, écriture) ; accès aux fusions en flux à confirmer par l'essai S4, repli SheetJS CE | Rapport 2 ; rédacteur |
| Extraction | Apache Tika en conteneur | Rapport 2 |
| Grille | AG Grid Community, modèle « Infinite » ; à confirmer par l'essai S4 | Rapport 3 |
| Manifestes d'agent | `yaml` + schéma JSON | Rapport 4 |
| Modèle local | vLLM, API compatible OpenAI, outils `strict` | Rapport 4, S5 |
| Déploiement | Kustomize, `kubectl apply -k` ; ni Helm maison, ni GitOps, ni maillage | Rapport 1 |
| Graphiques (P6) | Apache ECharts | Rapport 8 |
Toute autre dépendance exige une ligne dans ce tableau.

### 4.3 Conventions de nommage
| Objet | Règle | Exemple |
|---|---|---|
| Fichier source | `kebab-case.ts` ; test `*.test.ts` ; bout en bout `*.spec.ts` | `with-tenant.ts` |
| Type TypeScript | `PascalCase` ; champs `camelCase` ; identifiants typés par marque | `ResourceRef`, `tenantId` |
| Table | `snake_case`, pluriel ; clé primaire `(tenant_id, id)` ; `id uuid` en UUID v7 | `agent_hires` |
| Colonne | `snake_case` ; clé étrangère logique `<objet>_id` ; date `<verbe>_at timestamptz` (UTC) ; booléen `is_<adjectif>` ; empreinte `<objet>_digest` ; secret `<objet>_secret_id` ; JSON typé par un type de `packages/shared` | `plan_digest`, `expires_at` |
| Schéma et rôle SQL d'une organisation | `t_<32 hexa>` suivi d'un suffixe ; rôle lecteur d'agent `a_<32 hexa>_ro` | `t_018f…_raw` |
| Migration SQL | `YYYYMMDDHHMM__p<n>_<objet>.sql`, dans `global/` ou `cell/` | `202701151030__p3_change_sets.sql` |
| Route HTTP | `/api/v1/tenants/{tenantId}/<ressource-au-pluriel>/{id}[/<action>]`, `kebab-case` ; corps JSON en `camelCase` ; liste paginée `?cursor=&limit=` → `{ items, nextCursor }` ; traitement long → `202` avec `runId` | `/api/v1/tenants/{tenantId}/data/change-sets/{changeSetId}` |
| Outil MCP | **`<domaine>.<verbe>_<objet>`** : un point, puis `snake_case` ; minuscules | `files.read_binary`, `data.write_rows` |
| Portée | `<domaine>:<verbe>` | `data:write` |
| Action d'audit | `<objet>.<participe passé>`, `snake_case` | `change_set.applied` |
| Code d'erreur | `<domaine>.<raison>`, `snake_case` | `approval.digest_mismatch` |
| Type de notification | `<objet>.<événement>` | `approval.requested` |
| File pg-boss | `<module>.<verbe>` | `run.step`, `data.import` |
| Clé i18n | `<zone>.<écran>.<élément>` en `camelCase` ; erreurs `errors.<code>` ; notifications `notifications.<type>.title` et `.body` ; résumés d'approbation `approvals.summary.<outil>` | `data.review.applyButton` |
| Variable d'environnement | `AZIZ_<MODULE>_<NOM>` | `AZIZ_CELL_ID` |
| Ressource Kubernetes | `aziz-<composant>` ; espace de noms `aziz-<cellId>` | `aziz-api-web` |
| Commit | Conventional Commits, portée = module | `feat(data): dry-run report` |

**Style des noms d'outils MCP (choix unique).** Forme pointée, celle des arbitrages (`files.list`, `data.write_rows`, `browser.run_skill`). La forme soulignée (`files_read`) est interdite dans les textes, les schémas et l'audit. Si le serveur de modèle refuse le point dans un nom de fonction (à confirmer par l'essai S5), `chat()` remplace le point par un soulignement à l'envoi et rétablit le nom par consultation du registre au retour ; cette conversion ne sort jamais de `services/api/src/ai/`.

**Files pg-boss (liste fermée).** `provision.tenant`, `files.poll_changes`, `index.file`, `audit.import_opencloud`, `audit.anchor`, `data.import`, `data.plan`, `data.dry_run`, `data.apply`, `run.step`, `agent.trigger`, `approval.expire`, `notify.email`, `browser.compile_recording`, `purge.daily`, `import.files` (P6). Toute charge utile est de type `QueuePayload` (section 5.1).

### 4.4 Règles de test et de commit
1. Test d'abord : le test est écrit, il échoue, puis le code est écrit. Un commit par tâche ; pas de fusion si la CI échoue ; chaque fusion est relue par un humain.
2. Un test par comportement qui compte (isolation, droits, argent, perte de données, idempotence) ; pas de seuil de couverture.
3. Tests obligatoires pour toute partie : (a) le test générique d'isolation, qui lit le catalogue PostgreSQL et échoue si une table de cellule portant `tenant_id` n'a pas `FORCE ROW LEVEL SECURITY` et la politique `tenant_isolation` ; (b) le test générique des routes, qui rejoue chaque route du catalogue avec un jeton d'une autre organisation et attend `404` ; (c) pour chaque outil, refus sans portée, refus hors octroi, événement d'audit émis, rejeu de la même `idempotencyKey` sans second effet.
4. CI à trois étages : (1) `tsc`, ESLint, tests unitaires, garde-licences ; (2) intégration avec PostgreSQL et la pile Compose ; (3) scénario « fil rouge » de `tests/e2e/`. Nocturne : exercice de restauration, fumée sur grappe éphémère.
5. Le scénario « fil rouge » (J0 à J5) est rejoué à chaque jalon ; un jalon élargit un jour sans changer les contrats de M1.
6. Images et dépendances épinglées par empreinte ; relecteur obligatoire sur le fichier de verrouillage.

### 4.5 Règles piggy
Échelle à descendre pour toute tâche de code, arrêt au premier barreau qui tient : (1) cela doit-il exister maintenant ? (2) déjà dans le dépôt ? (3) la bibliothèque standard ? (4) une fonction native de la plateforme (contrainte SQL, RLS, HTML/CSS) ? (5) une dépendance déjà installée ? (6) une ligne ? (7) sinon, le minimum qui marche.
- Pas d'interface à une seule implémentation, pas de configuration pour une valeur fixe, pas de dossier « pour plus tard ».
- Toute simplification volontaire porte un commentaire `// piggy: <limite> ; <voie de montée>`.
- Jamais simplifié : validation aux frontières de confiance, isolation entre organisations, autorisations, approbations, audit, sauvegardes, politique IA, accessibilité de base, R-03, R-04, R-05.
- Coupes actées : pas de Redis, pas de coffre de secrets, pas de passerelle de modèles, pas de bus d'événements, pas de WebSocket, pas de table de partages, pas de portées `docs:*`, pas de boucle HTTP de `api` vers elle-même (appel direct de `callTool()`), pas d'historique de conversation de l'assistant, pas de capture d'écran dans les enregistrements.

## 5. Modèle commun

Règles valables pour tout objet : `id` en UUID v7 généré sans coordination ; `tenantId` obligatoire et en tête de toute clé ; aucun objet ne référence une autre organisation ; aucun état hors base ou OpenCloud ; dates en UTC (ISO 8601 dans le JSON) ; toute écriture porte une `idempotencyKey`. Les types TypeScript vivent dans `packages/shared/src/` (déclarations ci-dessous) ; les tables dans `services/api/migrations/`.

### 5.1 Types partagés (déclarations)
```ts
// ---- Identifiants --------------------------------------------------------
type Brand<T, B extends string> = T & { readonly __brand: B };
type TenantId = Brand<string, 'TenantId'>;          // UUID v7, opaque
type CellId = Brand<string, 'CellId'>;              // ex. 'c1'
type UserId = Brand<string, 'UserId'>;              // `sub` du realm aziz de la cellule
type AgentId = Brand<string, 'AgentId'>;            // = agent_hires.id
type RunId = Brand<string, 'RunId'>;                type ApprovalId = Brand<string, 'ApprovalId'>;
type NotificationId = Brand<string, 'NotificationId'>; type TriggerId = Brand<string, 'TriggerId'>;
type InvitationId = Brand<string, 'InvitationId'>;  type SecretId = Brand<string, 'SecretId'>;
type SkillId = Brand<string, 'SkillId'>;            type BrowserTaskId = Brand<string, 'BrowserTaskId'>;
type RecordingId = Brand<string, 'RecordingId'>;    type SourceId = Brand<string, 'SourceId'>;
type PlanId = Brand<string, 'PlanId'>;              type MigrationId = Brand<string, 'MigrationId'>;
type ChangeSetId = Brand<string, 'ChangeSetId'>;
type FileId = Brand<string, 'FileId'>;              // identifiant opaque d'OpenCloud (à encoder dans une URL)
type Digest = string;                               // SHA-256 hexadécimal
type Locale = 'fr' | 'ar' | 'en';

// ---- Sujets, rôles, portées ---------------------------------------------
type Role = 'owner' | 'admin' | 'member' | 'guest';
type Scope =
  | 'files:read' | 'files:write' | 'files:delete'
  | 'data:read' | 'data:write' | 'data:delete'
  | 'web:read' | 'web:write'
  | 'mail:read' | 'mail:write'
  | 'external:send';
type Via = 'portal' | 'api' | 'mcp' | 'extension' | 'system' | 'opencloud';
type Grant = { resourceType: 'folder' | 'file' | 'table' | 'site'; resourceId: string; actions: ('read' | 'write' | 'delete')[] };
type Subject =
  | { kind: 'user'; id: UserId; tenantId: TenantId; cell: CellId; role: Role; mfa: boolean }
  | { kind: 'agent'; id: AgentId; tenantId: TenantId; cell: CellId; scopes: Scope[]; approvalScopes: Scope[];
      grants: Grant[]; onBehalfOf: UserId; runId: RunId }
  | { kind: 'operator'; id: UserId; cell: CellId; support?: { tenantId: TenantId; approvalId: ApprovalId; expiresAt: string } }
  | { kind: 'system'; cell: CellId; reason: string; tenantId?: TenantId };
type Principal =                                     // ce que rend verifyToken, avant résolution
  | { kind: 'user'; userId: UserId; email: string; mfa: boolean; isOperator: boolean }
  | { kind: 'run'; runId: RunId; tenantId: TenantId };
type ActorRef = { kind: Subject['kind']; id: string; onBehalfOf?: UserId };

// ---- Référence de ressource ---------------------------------------------
type ResourceType =
  | 'tenant' | 'member' | 'invitation' | 'settings' | 'space' | 'folder' | 'file' | 'table' | 'row'
  | 'source' | 'plan' | 'migration' | 'change_set' | 'agent' | 'run' | 'approval' | 'trigger'
  | 'skill' | 'browser_task' | 'recording' | 'web' | 'mail' | 'notification';
type ResourceSub =
  | { kind: 'sheet_range'; sheet: string; range?: string }          // fichier tableur : feuille, plage A1
  | { kind: 'page'; page: number }                                   // PDF, diapositive
  | { kind: 'text_span'; start: number; end: number }                // texte extrait
  | { kind: 'row'; pk: Record<string, string | number> }             // type 'row' : id = nom de table
  | { kind: 'web'; url: string; selector?: string };                 // type 'web' : id = origine ; url sans chaîne de requête
type ResourceRef = { tenantId: TenantId; type: ResourceType; id: string; version?: string; sub?: ResourceSub };
// file : id = FileId, version = identifiant de version OpenCloud. Sert aux citations, sources, cibles d'approbation, audit.

// ---- Autorisation --------------------------------------------------------
type Action = 'read' | 'write' | 'delete' | 'share' | 'admin' | 'approve' | 'run' | 'send' | 'migrate';
type AuthzContext = { approvalId?: ApprovalId; tableAccess?: 'members' | 'admins';
  sink?: 'none' | 'internal' | 'external'; taint?: { private: boolean; untrusted: boolean }; alwaysApprove?: boolean };
type Decision = { allow: boolean; reason: 'ok' | ErrorCode; needsApproval: boolean };

// ---- Erreur et résultat d'outil -----------------------------------------
type ErrorCode = string;                             // liste fermée, section 9.1
type ApiError = { code: ErrorCode; messageKey: string; retryable: boolean; resource?: ResourceRef;
  runId?: RunId; approvalId?: ApprovalId; details?: Record<string, string | number | boolean> };
type ToolResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'pending_approval'; approvalId: ApprovalId; expiresAt: string; preview?: ResourceRef }
  | { status: 'error'; error: ApiError };
type ToolCallContext = { runId?: RunId; approvalId?: ApprovalId; idempotencyKey?: string; via: Via };
type ToolSpec = { name: string; server: 'workspace' | 'data' | 'agents' | 'browser' | 'mail'; scopes: Scope[];
  approval: 'never' | 'by_scope' | 'always'; taints: ('private' | 'untrusted')[]; sink: 'none' | 'internal' | 'external';
  writes: boolean; inputSchema: object; outputSchema: object };

// ---- Audit ---------------------------------------------------------------
type AuditOutcome = 'allowed' | 'denied' | 'approved' | 'rejected' | 'failed' | 'pending';
type AuditEvent = { tenantId: TenantId | null; cell: CellId; actor: ActorRef; via: Via; action: string;
  resource: ResourceRef | null; outcome: AuditOutcome; runId?: RunId; approvalId?: ApprovalId; requestId?: string;
  detail: Record<string, string | number | boolean | null> };       // clés autorisées par action (9.2), 2 Ko au plus, jamais de contenu

// ---- Exécution, étape, attente ------------------------------------------
type RunKind = 'provision' | 'index' | 'import' | 'plan' | 'dry_run' | 'migration' | 'assistant' | 'agent' | 'recording' | 'file_import';
type RunStatus = 'queued' | 'running' | 'waiting_approval' | 'waiting_browser' | 'done' | 'failed'
  | 'stopped_budget' | 'stopped_expired' | 'cancelled';
type RunTrigger = 'user' | 'schedule' | 'file_change' | 'agent' | 'system';
type Budget = { maxSteps: number; maxTokens: number; maxMinutes: number; maxRunsPerDay?: number };
type RunCost = { steps: number; tokensIn: number; tokensOut: number; minutes: number };
type StepKind = 'model' | 'tool' | 'wait';
type StepOutcome = 'ok' | 'error' | 'pending_approval' | 'uncertain' | 'skipped';
type WaitSpec = { kind: 'approval'; refId: ApprovalId; expiresAt: string } | { kind: 'browser_task'; refId: BrowserTaskId; expiresAt: string };
type QueuePayload = { tenantId: TenantId | null; cell: CellId; runId?: RunId } & Record<string, unknown>;

// ---- Approbation, notification, déclencheur, usage ----------------------
type ApprovalKind = 'tool_call' | 'change_set' | 'migration' | 'browser_task' | 'support_access';
type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';
type ApprovalRequest = { kind: ApprovalKind; requestedBy: ActorRef; runId?: RunId; stepKey?: string; tool?: string;
  args: unknown; resource: ResourceRef; summaryKey: string; summaryParams: Record<string, string | number>;
  preview?: ResourceRef; approvers: { userIds: UserId[] } | { role: 'owner' | 'admin' }; sensitive: boolean;
  batchId?: string; expiresAt: string; idempotencyKey: string };    // args_digest est calculé par le serveur
type ApprovalDecision = { decision: 'approve' | 'reject'; selectedItems?: string[]; reason?: string };
type NotificationType = 'approval.requested' | 'approval.decided' | 'run.done' | 'run.failed' | 'run.stopped_budget'
  | 'browser_task.assigned' | 'browser_task.needs_help' | 'migration.review_ready' | 'migration.applied'
  | 'member.joined' | 'agent.suspended' | 'quota.reached' | 'support_access.requested';
type NotificationChannel = 'portal' | 'email' | 'extension';
type TriggerKind = 'schedule' | 'file_change';
type UsageKind = 'tokens_in' | 'tokens_out' | 'agent_step' | 'agent_minute';

// ---- Réglages d'une organisation ----------------------------------------
type AiPolicy = 'local-only' | 'api-allowed';
type TenantSettings = {
  ai: { endpointId: string; model: string; contextWindow: number; supportsTools: boolean; supportsVision: boolean;
        apiKeySecretId?: SecretId; monthlyTokenCap: number; transferAuthorizationRef?: string };   // endpointId : liste tenue par l'exploitant
  sharing: { external: 'forbidden' | 'allowed'; publicLinks: 'forbidden' | 'allowed' };
  extension: { allowedOrigins: string[]; pollSeconds: number };                                    // pollSeconds = 30
  approvals: { expiryHours: number; browserTaskExpiryHours: number };                              // 72 et 48
  quotas: { storageBytes: number; monthlyAgentSteps: number };
  retention: { stepPayloadDays: number; rowHistoryDays: number; recordingDays: number; rawZoneDays: number }; // 30, 30, 30, 7
};

// ---- Fichiers et tableur (P2) -------------------------------------------
type FileEntry = { id: FileId; spaceId: string; parentId: FileId; name: string; isFolder: boolean; size: number;
  mime: string; modifiedAt: string; etag: string; versionId: string; locked: boolean };
type Cell = { v: string | number | boolean | null; t: 's' | 'n' | 'd' | 'b' | 'e' | null; f?: string; z?: string };
// t : texte, nombre, date, booléen, erreur ; f : formule ; z : format. Une date = nombre + format, jamais convertie en silence.
type CellInput = string | number | boolean | null | { f: string };
type WriteStatus = 'created' | 'new_version' | 'locked_copy';

// ---- Modèle d'IA (P2) -----------------------------------------------------
type ChatPurpose = 'assistant' | 'agent' | 'plan' | 'ask_sql' | 'vision_ocr' | 'compile_skill';
type ChatMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; toolCallId?: string };
type ToolCall = { id: string; name: string; args: unknown };
type ChatRequest = { subject: Subject; purpose: ChatPurpose; messages: ChatMessage[]; tools?: ToolSpec[];
  responseSchema?: object; images?: ResourceRef[]; maxTokens?: number; stream?: boolean; runId?: RunId };
type ChatResult = { message: ChatMessage; toolCalls: ToolCall[]; usage: { tokensIn: number; tokensOut: number }; model: string };
type ModelInfo = { policy: AiPolicy; model: string; contextWindow: number; supportsTools: boolean; supportsVision: boolean; available: boolean };

// ---- Data Studio (P3) : références seulement -----------------------------
type SourceRef = ResourceRef & { type: 'file'; version: string; sha256: Digest; sheets?: string[] };
type MigrationPlanRef = { planId: PlanId; version: number; digest: Digest };
type RowOp = { op: 'insert' | 'update' | 'delete'; pk?: Record<string, string | number>;
  values?: Record<string, string | number | boolean | null>; expectedVersion?: string };
type RowError = { index: number; code: ErrorCode; column?: string; messageKey: string };
// MigrationPlan (version 2) et le catalogue fermé de transformations sont définis par P3 dans packages/shared/src/schemas/migration-plan.ts.

// ---- Agents, skills, navigateur (P4) -------------------------------------
type AgentManifest = { name: string; version: string; title: Record<Locale, string>; description: Record<Locale, string>;
  servers: ToolSpec['server'][]; scopes: Scope[]; approvalScopes: Scope[]; skills: string[];
  grantsNeeded: { resourceType: Grant['resourceType']; purposeKey: string; actions: Grant['actions'] }[];
  triggers?: { cron: string; tz: string }[]; budget: Budget };       // règle : approvalScopes ⊆ scopes, vérifiée au chargement
type SkillPin = { skillId: SkillId; version: number; digest: Digest };
type SkillKind = 'instructions' | 'browser';
type Locator = { by: 'name' | 'label' | 'role_text' | 'css'; value: string };
type BrowserStep = { id: string; action: 'navigate' | 'click' | 'fill' | 'select' | 'wait' | 'manual' | 'assert' | 'extract';
  target?: Locator[]; url?: string; param?: string; output?: string; submits?: boolean; labelKey?: string };
type StepsFile = { version: 1; origins: string[]; params: object; steps: BrowserStep[] };   // contenu de steps.json
type BrowserTaskStatus = 'queued' | 'claimed' | 'running' | 'done' | 'failed' | 'needs_help' | 'rejected' | 'expired' | 'uncertain';
type BrowserTaskResult = { status: 'done' | 'failed' | 'needs_help' | 'uncertain'; failedStepId?: string; reason?: ErrorCode;
  extracted?: Record<string, string>; stepLog: { stepId: string; outcome: 'ok' | 'error' | 'skipped'; ms: number }[] };
```
Règles de `steps.json` : un paramètre ne remplit qu'une étape `fill` ou `select`, jamais une URL ; `url` est une constante sans chaîne de requête, dans `origins` ; une étape `submits` n'est jamais rejouée automatiquement ; mot de passe, code à usage unique, captcha, pièce jointe ⇒ étape `manual` ; aucun JavaScript.

### 5.2 Signatures partagées (propriétaire entre parenthèses)
```ts
// Base (P1) — seules portes d'accès
declare function withTenant<T>(subject: Subject, fn: (tx: Tx) => Promise<T>): Promise<T>;              // rôle aziz_app, RLS
declare function withTenantData<T>(subject: Subject, mode: 'read' | 'write' | 'ddl', fn: (tx: Tx) => Promise<T>): Promise<T>; // schéma t_<hex>, instructions construites par api
declare function withFreeSql(subject: Subject, sql: string, opts: { maxRows: number; timeoutMs: number }): Promise<{ columns: string[]; rows: unknown[][]; truncated: boolean }>;
declare function withSystem<T>(reason: string, fn: (tx: Tx) => Promise<T>): Promise<T>;                 // audité ; provisionnement, purge
declare const globalDb: Db; declare function cellDb(): Db; declare function newId(): string;
// Identité et droits (P1)
declare function verifyToken(bearer: string, audience: 'api' | 'mcp'): Promise<Principal>;
declare function resolveSubject(p: Principal, tenantId: TenantId): Promise<Subject>;
declare function subjectForRun(runId: RunId): Promise<Subject>;
declare function mintRunToken(runId: RunId, ttlSeconds?: number): Promise<string>;                      // 900 s par défaut
declare function authorize(subject: Subject, action: Action, resource: ResourceRef, ctx?: AuthzContext): Decision;
// Audit, réglages, secrets, usage (P1)
declare function append(tx: Tx, event: AuditEvent): Promise<{ id: string }>;
declare function getSettings(tx: Tx): Promise<TenantSettings>;
declare function seal(tx: Tx, purpose: string, plain: string): Promise<SecretId>; declare function open(tx: Tx, id: SecretId): Promise<string>;
declare function recordUsage(tx: Tx, u: { kind: UsageKind; quantity: number; model?: string; runId?: RunId }): Promise<void>;
// File, exécutions, attente externe (P1)
declare function enqueue(tx: Tx, queue: string, payload: QueuePayload, opts?: { key?: string; runAt?: Date }): Promise<void>;
declare function handle(queue: string, fn: (subject: Subject, payload: QueuePayload) => Promise<void>): void;
declare function schedule(queue: string, cron: string, tz: string, payload: QueuePayload, key: string): Promise<void>;
declare function startRun(tx: Tx, r: { kind: RunKind; actor: ActorRef; trigger: RunTrigger; agentId?: AgentId; parentRunId?: RunId;
  dedupeKey?: string; input: { refs: ResourceRef[]; params?: Record<string, string | number | boolean> }; budget?: Budget }): Promise<RunId>;
declare function waitFor(tx: Tx, runId: RunId, wait: WaitSpec): Promise<void>;
declare function resumeRun(tx: Tx, runId: RunId, result: unknown): Promise<void>;
declare function requestApproval(tx: Tx, req: ApprovalRequest): Promise<{ approvalId: ApprovalId }>;
declare function notify(tx: Tx, n: { to: UserId; type: NotificationType; resource: ResourceRef; params?: Record<string, string | number>; channels: NotificationChannel[] }): Promise<void>;
// Outils (P1)
declare function registerTool<I, O>(spec: ToolSpec, handler: (subject: Subject, input: I, ctx: ToolCallContext) => Promise<O>): void;
declare function callTool(subject: Subject, name: string, args: unknown, ctx: ToolCallContext): Promise<ToolResult<unknown>>;
// Provisionnement (P1 ; ensureDataSchema appelle P3)
declare function provisionTenant(input: { name: string; slug: string; ownerEmail: string; locale: Locale }): Promise<{ tenantId: TenantId; runId: RunId }>;
declare function ensureMember(tenantId: TenantId, userId: UserId): Promise<void>;
declare function ensureDataSchema(tenantId: TenantId): Promise<{ schema: string }>;                     // paresseux : premier usage du Data Studio
declare function deprovisionTenant(tenantId: TenantId): Promise<RunId>;
// Fichiers (P2) — toujours avec l'identité de l'appelant auprès d'OpenCloud
declare function listFolder(subject: Subject, q: { folderId: FileId; modifiedSince?: string; cursor?: string; limit?: number }): Promise<{ items: FileEntry[]; nextCursor?: string }>;
declare function openStream(subject: Subject, file: ResourceRef): Promise<{ stream: ReadableStream; name: string; mime: string; size: number; etag: string; versionId: string }>;
declare function pinVersion(subject: Subject, file: ResourceRef, days: number): Promise<SourceRef>;
declare function putFile(subject: Subject, f: { parentId: FileId; name: string; body: ReadableStream | Uint8Array; ifMatch?: string }): Promise<{ file: ResourceRef; etag: string; status: WriteStatus }>;
declare function extractText(subject: Subject, file: ResourceRef, o?: { cursor?: string; maxChars?: number; ocr?: boolean }): Promise<{ text: string; source: 'text' | 'ocr' | 'none'; truncated: boolean; nextCursor?: string; etag: string }>;
declare function xlsxListSheets(stream: ReadableStream): Promise<{ name: string; rows: number; cols: number; hidden: boolean }[]>;
declare function xlsxReadRows(stream: ReadableStream, sheet: string, o?: { from?: number; to?: number }): AsyncIterable<Cell[]>;
declare function xlsxCreate(sheets: { name: string; rows: CellInput[][] }[]): Promise<Uint8Array>;      // neutralise = + - @ en tête de valeur
// Modèle (P2) — seul chemin vers un modèle, pour toutes les parties
declare function chat(req: ChatRequest): Promise<ChatResult>; declare function getModelInfo(tenantId: TenantId): Promise<ModelInfo>;
// Boucle d'agent (P4) — une seule boucle : assistant, structuration, agents embauchés
declare function runAgent(a: { runId: RunId; subject: Subject; tools: string[]; instructions: string; input: unknown; budget: Budget }): Promise<void>;
```
Une tâche `run.step` = une étape ; tout l'état d'une exécution est en base, donc reprise par n'importe quelle réplique. La réponse du modèle est enregistrée avant l'exécution de l'outil. Clé d'idempotence d'un appel d'outil par la boucle : `<runId>:<seq>:<n° d'appel>`.

### 5.3 Rôles SQL
| Rôle | Nature | Droits |
|---|---|---|
| `aziz_owner` | Propriétaire des objets ; utilisé par `api migrate` seulement | DDL sur les tables de plateforme |
| `aziz_app` | Rôle de connexion unique de `api` (un seul pool PgBouncer) ; non propriétaire | DML sous RLS forcée ; `INSERT` et `SELECT` seulement sur `audit_events` ; membre de chaque `t_<hex>_mig` |
| `aziz_prov` | Pris par `withSystem` | Crée schémas et rôles ; lit hors RLS pour purge, export, sauvegarde logique |
| `t_<hex>_mig` | Par organisation, sans connexion ; pris par `SET LOCAL ROLE` dans `withTenantData` | Propriétaire des objets des schémas `t_<hex>`, `t_<hex>_raw`, `t_<hex>_try`, `t_<hex>_arch` |
| `t_<hex>_ro` | Par organisation, **avec connexion** ; requête libre des `member` | `SELECT` sur les tables d'accès `members` |
| `t_<hex>_ro_admin` | Par organisation, avec connexion ; requête libre des `owner` et `admin` | `SELECT` sur toutes les tables de `t_<hex>` |
| `a_<hex>_ro` | Par agent, avec connexion ; requête libre de l'agent | `SELECT` sur les tables de ses octrois |
`<hex>` = UUID sans tirets (de l'organisation, ou de l'agent pour `a_`). Une requête libre s'exécute sur une connexion **authentifiée** par le rôle lecteur (mot de passe scellé dans `secrets`), ouverte à la demande, hors pool : une instruction, par curseur, en transaction en lecture seule, délai armé aussi côté `api`, `CONNECTION LIMIT`, pas de tables temporaires, `search_path` fixé. Les schémas de données ne sont pas sous RLS : leur isolation relève des privilèges.

### 5.4 Tables
Modèle appliqué à **toute** table de cellule portant `tenant_id` (non répété ci-dessous) :
```sql
ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;  ALTER TABLE <t> FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON <t>
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
-- app.tenant_id et app.user_id sont posés par withTenant() via set_config(…, true) : locaux à la transaction.
```
```sql
-- ============ GLOBALES (base aziz_global) — propriétaire P1 ============
CREATE TABLE cells (
  id text PRIMARY KEY, host text NOT NULL UNIQUE, oidc_issuer text NOT NULL,
  status text NOT NULL CHECK (status IN ('active','full','draining')), max_accounts int NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE tenants (                                   -- annuaire organisation → cellule
  id uuid PRIMARY KEY, slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'), name text NOT NULL,
  cell_id text NOT NULL REFERENCES cells(id), region text NOT NULL DEFAULT 'tn',
  status text NOT NULL CHECK (status IN ('provisioning','active','suspended','deleting','deleted')), created_at timestamptz NOT NULL DEFAULT now());

-- ============ CELLULE, SANS ORGANISATION — propriétaire P1 (accès par withSystem seulement) ============
CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE operators (user_id uuid PRIMARY KEY, email text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), disabled_at timestamptz);
CREATE TABLE audit_anchors (day date PRIMARY KEY, row_count bigint NOT NULL, digest text NOT NULL, exported_at timestamptz);  -- empreinte quotidienne, exportée hors plateforme

-- ============ CELLULE, PAR ORGANISATION — propriétaire P1 ============
CREATE TABLE tenant_settings (                           -- une ligne par organisation de la cellule ; copie locale de slug, name, status
  tenant_id uuid PRIMARY KEY, slug text NOT NULL, name text NOT NULL, status text NOT NULL, locale text NOT NULL CHECK (locale IN ('fr','ar','en')),
  ai_policy text NOT NULL DEFAULT 'local-only' CHECK (ai_policy IN ('local-only','api-allowed')),
  settings jsonb NOT NULL, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now());            -- settings : TenantSettings
CREATE TABLE tenant_resources (                          -- état du provisionnement, paresseux compris
  tenant_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('opencloud_space','data_schema','data_roles','builtin_skills')),
  external_id text, status text NOT NULL CHECK (status IN ('pending','ready','failed','deleted')), updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, kind));
CREATE TABLE memberships (
  tenant_id uuid NOT NULL, user_id uuid NOT NULL, role text NOT NULL CHECK (role IN ('owner','admin','member','guest')),
  email text NOT NULL, display_name text, oc_user_id text, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
  created_at timestamptz NOT NULL DEFAULT now(), removed_at timestamptz, PRIMARY KEY (tenant_id, user_id));
CREATE INDEX memberships_user ON memberships (user_id) WHERE status = 'active';
CREATE POLICY self_read ON memberships FOR SELECT USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);  -- pour GET /api/v1/me
CREATE TABLE invitations (
  tenant_id uuid NOT NULL, id uuid NOT NULL, email text NOT NULL, role text NOT NULL CHECK (role IN ('owner','admin','member','guest')),   -- 'owner' : par provisionTenant seulement
  kc_user_id uuid, token_digest text NOT NULL, status text NOT NULL CHECK (status IN ('pending','accepted','revoked','expired')),
  invited_by uuid NOT NULL, expires_at timestamptz NOT NULL, accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id));
CREATE UNIQUE INDEX invitations_pending ON invitations (tenant_id, lower(email)) WHERE status = 'pending';
CREATE TABLE grants (                                    -- octrois d'un agent ; pour folder et file, la vérité des droits reste OpenCloud (external_id = partage)
  tenant_id uuid NOT NULL, id uuid NOT NULL, agent_id uuid NOT NULL, resource_type text NOT NULL CHECK (resource_type IN ('folder','file','table','site')),
  resource_id text NOT NULL, actions text[] NOT NULL, external_id text, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, agent_id, resource_type, resource_id));
CREATE TABLE secrets (                                   -- identifiants confiés, scellés (chiffrement authentifié lié à tenant_id et purpose)
  tenant_id uuid NOT NULL, id uuid NOT NULL, purpose text NOT NULL CHECK (purpose IN ('ai_api_key','agent_oc_token','data_role_password','mail_connection','import_source')),
  sealed bytea NOT NULL, key_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), rotated_at timestamptz, PRIMARY KEY (tenant_id, id));
CREATE TABLE audit_events (                              -- ajout seul ; partition mensuelle ; 24 partitions précréées
  id uuid NOT NULL, at timestamptz NOT NULL DEFAULT now(), cell_id text NOT NULL, tenant_id uuid,
  actor_kind text NOT NULL CHECK (actor_kind IN ('user','agent','operator','system')), actor_id text NOT NULL, on_behalf_of uuid,
  via text NOT NULL CHECK (via IN ('portal','api','mcp','extension','system','opencloud')), action text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('allowed','denied','approved','rejected','failed','pending')),
  resource jsonb, run_id uuid, approval_id uuid, request_id text,
  detail jsonb NOT NULL DEFAULT '{}' CHECK (pg_column_size(detail) <= 2048), PRIMARY KEY (at, id)) PARTITION BY RANGE (at);
CREATE INDEX audit_tenant_at ON audit_events (tenant_id, at DESC);  CREATE INDEX audit_tenant_action ON audit_events (tenant_id, action, at DESC);
-- GRANT INSERT, SELECT ON audit_events TO aziz_app ; rien d'autre. Lignes à tenant_id NULL : visibles par withSystem seulement.
CREATE TABLE runs (
  tenant_id uuid NOT NULL, id uuid NOT NULL, kind text NOT NULL, status text NOT NULL,                  -- RunKind, RunStatus
  actor_kind text NOT NULL, actor_id text NOT NULL, on_behalf_of uuid, trigger text NOT NULL, trigger_id uuid, agent_id uuid, parent_run_id uuid,
  dedupe_key text, input jsonb NOT NULL, result jsonb, budget jsonb, error_code text,
  cost_steps int NOT NULL DEFAULT 0, cost_tokens_in bigint NOT NULL DEFAULT 0, cost_tokens_out bigint NOT NULL DEFAULT 0,
  taint_private boolean NOT NULL DEFAULT false, taint_untrusted boolean NOT NULL DEFAULT false,
  waiting_kind text CHECK (waiting_kind IN ('approval','browser_task')), waiting_ref uuid, waiting_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz, finished_at timestamptz, PRIMARY KEY (tenant_id, id));
CREATE UNIQUE INDEX runs_dedupe ON runs (tenant_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX runs_agent ON runs (tenant_id, agent_id, created_at DESC);  CREATE INDEX runs_status ON runs (tenant_id, status, created_at DESC);
CREATE TABLE run_steps (                                 -- trace ; payload = contenu (réponse du modèle, arguments, résultat), purgé à 30 jours
  tenant_id uuid NOT NULL, run_id uuid NOT NULL, seq int NOT NULL, kind text NOT NULL CHECK (kind IN ('model','tool','wait')),
  key text NOT NULL, tool text, resource jsonb, outcome text NOT NULL, error_code text, approval_id uuid,
  duration_ms int, tokens_in int, tokens_out int, payload jsonb, started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  PRIMARY KEY (tenant_id, run_id, seq), UNIQUE (tenant_id, key));
CREATE TABLE run_tokens (                                -- jeton opaque d'exécution ; seule l'empreinte est stockée
  tenant_id uuid NOT NULL, token_digest text NOT NULL, run_id uuid NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, token_digest));
CREATE TABLE approvals (
  tenant_id uuid NOT NULL, id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('tool_call','change_set','migration','browser_task','support_access')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  requested_by_kind text NOT NULL, requested_by_id text NOT NULL, run_id uuid, step_key text, tool text,
  args jsonb NOT NULL, args_digest text NOT NULL, resource jsonb NOT NULL, summary_key text NOT NULL, summary_params jsonb NOT NULL DEFAULT '{}',
  preview jsonb, is_sensitive boolean NOT NULL DEFAULT false, batch_id text, approver_user_ids uuid[] NOT NULL DEFAULT '{}', approver_role text CHECK (approver_role IN ('owner','admin')),
  viewed_at timestamptz, decided_by uuid, decided_at timestamptz, selected_items jsonb, reason text, expires_at timestamptz NOT NULL, consumed_at timestamptz,
  idempotency_key text NOT NULL, result jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, idempotency_key),
  CHECK (status IN ('pending','expired') OR decided_by IS NOT NULL));                                   -- decided_by est toujours un UserId humain
CREATE INDEX approvals_pending ON approvals (tenant_id, status, expires_at) WHERE status = 'pending';
CREATE TABLE notifications (
  tenant_id uuid NOT NULL, id uuid NOT NULL, user_id uuid NOT NULL, type text NOT NULL, resource jsonb NOT NULL, params jsonb NOT NULL DEFAULT '{}',
  channels text[] NOT NULL, read_at timestamptz, emailed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, id));
CREATE INDEX notifications_unread ON notifications (tenant_id, user_id, created_at DESC) WHERE read_at IS NULL;
CREATE TABLE triggers (
  tenant_id uuid NOT NULL, id uuid NOT NULL, agent_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('schedule','file_change')),
  cron text, tz text DEFAULT 'Africa/Tunis', folder jsonb, is_enabled boolean NOT NULL DEFAULT true, last_fired_at timestamptz, last_run_id uuid,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, id));
CREATE TABLE usage_events (
  tenant_id uuid NOT NULL, id uuid NOT NULL, at timestamptz NOT NULL DEFAULT now(), subject_kind text NOT NULL, subject_id text NOT NULL, run_id uuid,
  kind text NOT NULL CHECK (kind IN ('tokens_in','tokens_out','agent_step','agent_minute')), quantity bigint NOT NULL, model text, PRIMARY KEY (tenant_id, id));
CREATE INDEX usage_month ON usage_events (tenant_id, at);
CREATE TABLE idempotency_keys (                          -- consulté par callTool() pour tout outil d'écriture
  tenant_id uuid NOT NULL, key text NOT NULL, tool text NOT NULL, args_digest text NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress','done','uncertain')), result jsonb, run_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key));
CREATE TABLE file_watch_state (tenant_id uuid NOT NULL, space_id text NOT NULL, cursor text, checked_at timestamptz, PRIMARY KEY (tenant_id, space_id));  -- forme du curseur : essai S6

-- ============ P2 ============
CREATE TABLE file_index (                                -- existence et forme à confirmer par l'essai S6 (repli : recherche d'OpenCloud)
  tenant_id uuid NOT NULL, id uuid NOT NULL, file_id text NOT NULL, space_id text NOT NULL, file_name text NOT NULL, etag text NOT NULL, chunk_no int NOT NULL,
  body text NOT NULL, tsv tsvector NOT NULL, source text NOT NULL CHECK (source IN ('text','ocr')), indexed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, file_id, chunk_no));
CREATE INDEX file_index_tsv ON file_index USING gin (tsv);   -- tsv = lexèmes french (sans accents) ∪ arabic ; aucune liste de droits stockée

-- ============ P3 ============
CREATE TABLE data_sources (
  tenant_id uuid NOT NULL, id uuid NOT NULL, file_id text NOT NULL, version_id text NOT NULL, etag text NOT NULL, sha256 text NOT NULL, name text NOT NULL,
  status text NOT NULL CHECK (status IN ('loading','loaded','profiled','failed','purged')), sheets jsonb, profile jsonb, run_id uuid,
  pinned_until timestamptz NOT NULL, raw_purge_at timestamptz NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, file_id, version_id));
CREATE TABLE migration_plans (                           -- une ligne par version ; body : MigrationPlan v2
  tenant_id uuid NOT NULL, id uuid NOT NULL, version int NOT NULL, status text NOT NULL CHECK (status IN ('draft','dry_run_ok','dry_run_failed','approved','applied','superseded')),
  digest text NOT NULL, body jsonb NOT NULL, source_ids uuid[] NOT NULL DEFAULT '{}', open_questions int NOT NULL DEFAULT 0, report jsonb,
  created_by_kind text NOT NULL, created_by_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, id, version));
CREATE TABLE migrations (
  tenant_id uuid NOT NULL, id uuid NOT NULL, plan_id uuid NOT NULL, plan_version int NOT NULL, plan_digest text NOT NULL,
  status text NOT NULL CHECK (status IN ('applying','applied','failed','retired')), approval_id uuid NOT NULL, run_id uuid, table_names text[] NOT NULL,
  applied_by uuid, applied_at timestamptz, retire_until timestamptz, retired_by uuid, retired_at timestamptz, PRIMARY KEY (tenant_id, id));
CREATE TABLE migration_lineage (                         -- un statut par ligne source
  tenant_id uuid NOT NULL, migration_id uuid NOT NULL, source_id uuid NOT NULL, sheet text NOT NULL, row_no int NOT NULL,
  status text NOT NULL CHECK (status IN ('written','merged','rejected','ignored')), target_table text, target_pk text, reason_code text,
  PRIMARY KEY (tenant_id, migration_id, source_id, sheet, row_no));
CREATE TABLE data_tables (                               -- registre des tables du schéma t_<hex> et droit humain à deux niveaux
  tenant_id uuid NOT NULL, name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]{0,62}$'), label_fr text, label_ar text,
  access text NOT NULL DEFAULT 'admins' CHECK (access IN ('members','admins')), display_column text, migration_id uuid, source_file jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, name));
CREATE TABLE change_sets (
  tenant_id uuid NOT NULL, id uuid NOT NULL, table_name text NOT NULL, ops jsonb NOT NULL, op_count int NOT NULL,
  status text NOT NULL CHECK (status IN ('pending_approval','applied','rejected','reverted','failed')), requested_by_kind text NOT NULL, requested_by_id text NOT NULL,
  run_id uuid, approval_id uuid, idempotency_key text NOT NULL, row_errors jsonb, applied_at timestamptz, reverted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, idempotency_key));
CREATE TABLE row_history (                               -- alimentée par un déclencheur générique sur chaque table de t_<hex> ; purge à 30 jours
  tenant_id uuid NOT NULL, id uuid NOT NULL, table_name text NOT NULL, pk jsonb NOT NULL, op text NOT NULL CHECK (op IN ('insert','update','delete')),
  old_row jsonb, actor_kind text NOT NULL, actor_id text NOT NULL, run_id uuid, change_set_id uuid, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, id));
CREATE INDEX row_history_pk ON row_history (tenant_id, table_name, pk, at DESC);

-- ============ P4 ============
CREATE TABLE agent_hires (                               -- id = AgentId
  tenant_id uuid NOT NULL, id uuid NOT NULL, definition text NOT NULL, definition_version text NOT NULL, definition_digest text NOT NULL, title text NOT NULL,
  status text NOT NULL CHECK (status IN ('active','suspended','ended')), hired_by uuid NOT NULL, approver_user_ids uuid[] NOT NULL,
  scopes text[] NOT NULL, approval_scopes text[] NOT NULL, skills jsonb NOT NULL DEFAULT '[]', budget jsonb NOT NULL,   -- skills : SkillPin[] ; budget : Budget
  oc_user_id text, oc_token_secret_id uuid, created_at timestamptz NOT NULL DEFAULT now(), suspended_at timestamptz, ended_at timestamptz,
  PRIMARY KEY (tenant_id, id), CHECK (approval_scopes <@ scopes));
CREATE TABLE skills (                                    -- versions immuables ; body = SKILL.md ; steps = StepsFile si kind = 'browser'
  tenant_id uuid NOT NULL, id uuid NOT NULL, name text NOT NULL, version int NOT NULL, kind text NOT NULL CHECK (kind IN ('instructions','browser')),
  status text NOT NULL CHECK (status IN ('draft','published')), digest text NOT NULL, body text NOT NULL, steps jsonb, params_schema jsonb,
  required_scopes text[] NOT NULL DEFAULT '{}', allowed_origins text[] NOT NULL DEFAULT '{}', recording_id uuid,
  created_by uuid NOT NULL, published_by uuid, published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, name, version));
CREATE TABLE browser_tasks (
  tenant_id uuid NOT NULL, id uuid NOT NULL, run_id uuid NOT NULL, step_key text NOT NULL, approval_id uuid NOT NULL, skill_id uuid NOT NULL, skill_version int NOT NULL, skill_digest text NOT NULL,
  params jsonb NOT NULL, assignee_user_id uuid NOT NULL, status text NOT NULL, claimed_at timestamptz, result jsonb, idempotency_key text NOT NULL,   -- BrowserTaskStatus, BrowserTaskResult
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, idempotency_key));
CREATE INDEX browser_tasks_assignee ON browser_tasks (tenant_id, assignee_user_id, status);
CREATE TABLE browser_recordings (                        -- sélecteurs et événements, valeurs remplacées par des paramètres ; aucune capture ; purge à 30 jours
  tenant_id uuid NOT NULL, id uuid NOT NULL, user_id uuid NOT NULL, origin text NOT NULL, events jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('uploaded','compiled','failed')), draft_skill_id uuid, run_id uuid, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, id));

-- ============ P6 (pilote) ============
CREATE TABLE mail_connections (
  tenant_id uuid NOT NULL, id uuid NOT NULL, user_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('imap','graph','gmail')), host text, username text NOT NULL,
  secret_id uuid NOT NULL, status text NOT NULL CHECK (status IN ('active','failed','revoked')), created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id), UNIQUE (tenant_id, user_id));
```
Récapitulatif : 2 tables globales (`cells`, `tenants`) ; 3 tables de cellule sans organisation (`schema_migrations`, `operators`, `audit_anchors`) ; 29 tables de cellule par organisation (P1 : 16, P2 : 1, P3 : 7, P4 : 4, P6 : 1). Aucune table de plateforme dans un schéma `t_<hex>`. Les tables de pg-boss (schéma `pgboss`) ne sont pas à nous. Toute table ajoutée par une partie suit le modèle RLS ci-dessus et entre dans ce récapitulatif.

## 6. Identité, portées et autorisation

### 6.1 Parcours
| Qui | Preuve d'identité | Parcours | Sujet obtenu |
|---|---|---|---|
| Humain (portail) | Jeton d'accès OIDC du realm `aziz` de la cellule, client `portal` | Connexion Keycloak (code + PKCE) → session du portail en cookie chiffré → appel de `api` avec le jeton → `verifyToken(bearer, 'api')` contrôle émetteur de la cellule, audience, algorithme, expiration → `resolveSubject(principal, tenantId de l'adresse)` lit `memberships` | `kind: 'user'` |
| Première connexion d'un invité | Idem | `GET /api/v1/me` → `ensureMember` : l'invitation `pending` dont `kc_user_id` vaut le `sub` passe à `accepted`, la ligne `memberships` est créée, le compte est ajouté à l'espace OpenCloud | `kind: 'user'` |
| Humain auprès d'OpenCloud | Même jeton, ou jeton échangé | Audience acceptée par OpenCloud : à confirmer par l'essai S1 (repli : échange de jeton standard de Keycloak, l'humain étant présent) | — |
| Agent, dans le processus | Aucune : état en base | À chaque étape, `subjectForRun(runId)` reconstruit le sujet : embauche `active`, mandant encore membre `active`, portées de l'embauche, octrois non révoqués ; sinon l'exécution s'arrête (`forbidden.agent_inactive`) | `kind: 'agent'` |
| Agent, hors processus (façade MCP) | Jeton d'exécution opaque `azr_<43 caractères>` | `mintRunToken(runId)` : 900 s, renouvelé par la boucle seule, révoqué à la fin de l'exécution ; vérifié par empreinte dans `run_tokens` ; jamais transmis à un MCP externe, jamais écrit dans une trace ou un journal | `kind: 'agent'` |
| Agent auprès d'OpenCloud | Jeton d'application OpenCloud de l'agent, scellé (`agent_hires.oc_token_secret_id`) | L'agent est un utilisateur ordinaire d'OpenCloud, destinataire de partages ordinaires créés à partir de ses octrois ; création de ce compte et durée du jeton : à confirmer par l'essai S1 ; jeton supprimé à la fin de l'embauche | — |
| Exploitant | Jeton OIDC d'un compte listé dans `operators`, MFA exigé | Routes hors organisation. Lire le contenu d'une organisation exige une approbation `support_access` accordée par son `owner`, de 24 h au plus, visible de lui et auditée | `kind: 'operator'` |
| Extension | Jeton OIDC, client public `extension` (PKCE, `chrome.identity.launchWebAuthFlow`, identifiant d'extension figé), audience `api` | Jetons en `chrome.storage.session` ; hôte de la cellule saisi à l'installation ; `GET /api/v1/me` puis choix de l'organisation ; une tâche navigateur n'est remise qu'à son destinataire | `kind: 'user'`, `via: 'extension'` |
| Tâche de fond | Aucune | `handle()` reconstruit le sujet depuis la charge utile ; `withSystem(reason)` pour les travaux hors organisation | `kind: 'system'` ou sujet de l'exécution |

Clients du realm `aziz` : `portal` (confidentiel), `extension` (public, PKCE), `api` (audience ; compte de service limité à la création de comptes), `opencloud` (à confirmer par l'essai S1). Le realm évolue par `infra/keycloak/apply-realm.ts`, rejouable. MFA : `mfa` vient de la revendication `acr` ; toute action marquée « MFA » ci-dessous sans `mfa` rend `auth.mfa_required`.

### 6.2 Portées (liste complète)
| Portée | Ce qu'elle permet à un agent | Dans `approvalScopes` par défaut | Retirable de `approvalScopes` |
|---|---|---|---|
| `files:read` | Lister, chercher, lire les fichiers de ses octrois | non | — |
| `files:write` | Créer un fichier ou une nouvelle version (jamais d'écrasement) | non | — |
| `files:delete` | Mettre à la corbeille | oui | non |
| `data:read` | Lire les tables de ses octrois, requête libre par `a_<hex>_ro` | non | — |
| `data:write` | Proposer des insertions et mises à jour par lot de changements ; proposer et demander l'application d'un plan | oui | oui, par l'`owner` |
| `data:delete` | Inclure des suppressions dans un lot de changements | oui | non |
| `web:read` | Lister les skills de navigateur, lire l'état d'une tâche navigateur | non | — |
| `web:write` | Créer une tâche navigateur | oui | non |
| `mail:read` | Chercher et lire le courrier connecté du mandant (P6) | non | — |
| `mail:write` | Créer un brouillon (P6) | non | — |
| `external:send` | Appeler un puits externe : envoi de courrier, partage hors organisation, étape `submits` d'un skill de navigateur, MCP externe | oui | non |
Familles réservées à P6, même forme, verbes `read` et `write` : `calendar`, `contacts`, `chat`, `tasks`, `notes`, `forms`, `sign`, `dashboard`. Elles n'entrent dans le type `Scope` qu'avec la brique correspondante.
Règles : une embauche ne reçoit que des portées déclarées par sa définition ; `approvalScopes ⊆ scopes` ; les portées sont figées à l'embauche (les changer = terminer puis réembaucher) ; les droits effectifs d'un agent = ses portées ∩ ses octrois ∩ ce qu'OpenCloud accorde à son compte.
Équivalence pour un humain qui appelle un outil (assistant, routes) : `owner` et `admin` → toutes les portées ; `member` → `files:read`, `files:write`, `data:read`, `data:write`, `web:read`, `web:write`, `mail:read`, `mail:write` ; `guest` → `files:read`. L'assistant du portail ne reçoit jamais d'outil d'écriture, de suppression ou d'envoi.

### 6.3 Matrice rôle × action
✔ autorisé · ✖ refusé · A approbation obligatoire · MFA exigée où indiqué. « OC » : OpenCloud décide.
| Action | `owner` | `admin` | `member` | `guest` | Agent | Exploitant |
|---|---|---|---|---|---|---|
| Lire, écrire, partager un fichier | OC | OC | OC | OC (ce qui lui est partagé) | portée `files:*` puis OC | ✖ sauf `support_access` |
| Inviter, retirer un membre, changer un rôle (jamais au-dessus du sien) | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Lire et modifier les réglages | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Changer la politique IA | ✔ MFA | ✖ | ✖ | ✖ | ✖ | ✖ |
| Lire l'audit, l'usage | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ sauf `support_access` |
| Décider une approbation | ✔ | ✔ | ✔ si désigné | ✖ | ✖ jamais | ✖ jamais |
| Utiliser l'assistant | ✔ | ✔ | ✔ | ✖ | — | ✖ |
| Créer une source, un plan, lancer une exécution à blanc | ✔ | ✔ | ✔ | ✖ | `data:write` (plan) | ✖ |
| Appliquer une migration | ✔ A | ✔ A | ✖ | ✖ | `data:write`, A décidée par `owner` ou `admin` | ✖ |
| Retirer une migration, changer l'accès d'une table | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Lire une table, requête libre | ✔ | ✔ | ✔ tables `members` | ✖ | `data:read` + octroi | ✖ |
| Écrire des lignes | ✔ | ✔ | ✔ tables `members` | ✖ | `data:write` + octroi, par lot, A | ✖ |
| Supprimer des lignes | ✔ | ✔ | ✖ | ✖ | `data:delete` + octroi, A | ✖ |
| Annuler un lot de changements, une ligne | ✔ | ✔ | ✖ | ✖ | `data:write`, A | ✖ |
| Embaucher, modifier, terminer un agent ; gérer ses déclencheurs | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Lancer, annuler une exécution d'agent | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ |
| Voir une exécution et sa trace | ✔ | ✔ | les siennes (assistant, import) | ✖ | ✖ | ✖ sauf `support_access` |
| Créer, publier un skill | ✔ | ✔ | brouillon issu d'un enregistrement | ✖ | ✖ | ✖ |
| Accepter et exécuter une tâche navigateur | destinataire | destinataire | destinataire | ✖ | ✖ | ✖ |
| Connecter sa boîte aux lettres (P6) | ✔ | ✔ | ✔ | ✖ | ✖ | ✖ |
| Créer, suspendre, supprimer une organisation | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ MFA |
| Demander l'export de l'organisation | ✔ MFA | ✖ | ✖ | ✖ | ✖ | ✖ |
| Accorder un accès support | ✔ | ✖ | ✖ | ✖ | ✖ | le demande |

### 6.4 Règle des trois
- Chaque outil déclare `taints` (`private` : il rend des données de l'organisation ; `untrusted` : il rend un contenu qu'un tiers a pu écrire) et `sink` (`none`, `internal`, `external`). Valeurs en section 8.
- `callTool()` lève `runs.taint_private` et `runs.taint_untrusted` dès qu'un outil ainsi marqué a rendu un résultat à l'exécution ; ces drapeaux ne redescendent jamais ; une exécution enfant hérite de ceux de son parent.
- Un appel d'outil `sink: 'external'` exige une approbation si l'exécution porte les deux drapeaux, quelles que soient ses `approvalScopes`. L'approbation affiche la charge utile entière, plafonnée, calculée par le serveur.
- Un contenu lu (document, page, table, courrier) n'élargit jamais les portées ni la liste d'outils : elles sont fixées avant le premier appel au modèle.

### 6.5 Qui juge quoi
| Question | Juge |
|---|---|
| Ce sujet appartient-il à cette organisation ? A-t-il le rôle ou la portée ? La ressource est-elle dans ses octrois ? Le niveau d'accès de la table le permet-il ? Une approbation est-elle requise et valide ? | `authorize()` — fonction pure de `packages/shared`, table de règles = matrice 6.3 |
| Ce compte peut-il lire, écrire ou partager ce fichier, ce dossier, cet espace ? | OpenCloud, interrogé avec l'identité de l'appelant (jeton de l'humain ; jeton d'application de l'agent) |
| Le partage hors organisation et les liens publics sont-ils permis ? | Politique `settings.sharing`, appliquée dans la configuration d'OpenCloud (à confirmer par l'essai S1) ; journal importé dans l'audit |
| Cette requête libre peut-elle lire cette table ? | Les privilèges du rôle SQL lecteur (5.3) |
| Cette ligne de table de plateforme est-elle visible ? | RLS forcée |

Ordre imposé dans `callTool()` : (1) outil connu ; (2) entrée validée par schéma ; (3) `authorize()` ; (4) `idempotency_keys` : même clé et même empreinte ⇒ résultat enregistré, même clé et autre empreinte ⇒ `conflict.idempotency_mismatch` ; (5) approbation requise si `approval: 'always'`, ou `by_scope` avec portée dans `approvalScopes`, ou règle des trois ⇒ `requestApproval()` puis résultat `pending_approval` ; avec `ctx.approvalId` : statut `approved`, `args_digest` identique, non consommée, non expirée, puis `consumed_at` posé ; (6) exécution ; (7) drapeaux de teinte ; (8) `append()` de `tool.called` dans la même transaction que l'effet en base ; pour un effet externe (OpenCloud, courrier), événement `pending` avant, issue après, et `idempotency_keys.status = 'uncertain'` si l'issue est inconnue.

## 7. Catalogue des routes HTTP

`{T}` abrège `/api/v1/tenants/{tenantId}`. Toute route écrite avec `{T}` exige un jeton valide et une adhésion `active` (sinon `404`) ; les routes de l'exploitant sont écrites en entier et n'exigent pas d'adhésion. Colonne « Droit » : rôle minimal (`member+` = `member`, `admin`, `owner` ; `guest+` = tout membre ; `admin` = `admin` ou `owner`). Erreurs : `ApiError` (section 9.1). Listes : `?cursor=&limit=` → `{ items, nextCursor }`.

### 7.1 Plateforme et annuaire — P1
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `/healthz` | Sonde | — | `200` | aucun | — |
| GET | `/readyz` | Sonde | — | `200` ou `503` | aucun | — |
| GET | `/api/v1/directory/{slug}` | Portail, extension | — | `{ tenantId, cellHost }` | public, débit limité | — |
| GET | `/api/v1/me` | Portail, extension | — | `{ user: { id, email, displayName, mfa, isOperator }, memberships: { tenantId, slug, name, role }[] }` | compte authentifié | `member.joined` si une invitation est acceptée |
| POST | `/api/v1/tenants` | Exploitant | `{ name, slug, ownerEmail, locale }` | `202 { tenantId, runId }` | exploitant, MFA | `tenant.created` |
| GET | `/api/v1/tenants` | Exploitant | `?status` | `{ tenantId, slug, name, status, cellId }[]` | exploitant | — |
| GET | `/api/v1/tenants/{tenantId}/status` | Exploitant, portail | — | `{ status, resources: { kind, status }[] }` | exploitant ou `owner` | — |
| POST | `/api/v1/tenants/{tenantId}/suspend` | Exploitant | `{ reason }` | `204` | exploitant, MFA | `tenant.suspended` |
| DELETE | `/api/v1/tenants/{tenantId}` | Exploitant | `{ confirmSlug }` | `202 { runId }` | exploitant, MFA | `tenant.deleted` |
| POST | `{T}/export` | Portail | — | `202 { runId }` | `owner`, MFA | `tenant.exported` |
| POST | `/api/v1/tenants/{tenantId}/support-access` | Exploitant | `{ reason, hours }` (24 au plus) | `202 { approvalId }` | exploitant | `support_access.requested` |
| POST | `/mcp/{tenantId}/{server}` | Client MCP | JSON-RPC MCP 2026-07-28 : `server/discover`, `tools/list`, `tools/call` | Résultat MCP portant un `ToolResult` | jeton d'exécution ou jeton humain ; portées de l'outil | `tool.called` ou `tool.denied` |

### 7.2 Membres, réglages, audit, usage — P1
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `{T}/members` | Portail | — | `{ userId, email, displayName, role, status }[]` | `admin` | — |
| PATCH | `{T}/members/{userId}` | Portail | `{ role }` | `200` | `admin`, MFA | `member.role_changed` |
| DELETE | `{T}/members/{userId}` | Portail | — | `204` (retiré de l'espace OpenCloud ; ses embauches passent à `suspended`) | `admin`, MFA | `member.removed` |
| POST | `{T}/invitations` | Portail | `{ emails: string[], role }` (500 adresses au plus) | `202 { invitationId, email, status }[]` | `admin`, MFA | `member.invited` |
| GET | `{T}/invitations` | Portail | `?status` | `{ invitationId, email, role, status, expiresAt }[]` | `admin` | — |
| DELETE | `{T}/invitations/{invitationId}` | Portail | — | `204` | `admin` | `invitation.revoked` |
| GET | `{T}/settings` | Portail | — | `{ locale, aiPolicy, settings }` | `admin` | — |
| PATCH | `{T}/settings` | Portail | `{ locale?, settings? }` (partiel) | `200` | `admin`, MFA | `settings.updated` |
| PUT | `{T}/settings/ai-policy` | Portail | `{ aiPolicy, transferAuthorizationRef? }` | `200` | `owner`, MFA | `ai_policy.changed` |
| GET | `{T}/audit` | Portail | `?from&to&actor&action` ; `Accept: text/csv` pour l'export | `AuditEvent[]` | `admin` | — |
| GET | `{T}/usage` | Portail, P6 | `?month=YYYY-MM` | `{ kind, quantity, model? }[]` et plafonds | `admin` | — |

### 7.3 Exécutions, approbations, notifications — P1
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `{T}/runs` | Portail | `?kind&agentId&status` | Exécutions sans contenu | `admin` ; `member+` pour les siennes | — |
| GET | `{T}/runs/{runId}` | Portail | — | `{ run, steps[] }` sans `payload` | idem | — |
| GET | `{T}/runs/{runId}/steps/{seq}` | Portail | — | Étape avec `payload` | idem | — |
| POST | `{T}/runs/{runId}/cancel` | Portail | — | `204` | idem | `run.cancelled` |
| GET | `{T}/approvals` | Portail, extension | `?status&mine` | Approbations visibles du sujet | `member+` | — |
| GET | `{T}/approvals/{approvalId}` | Portail, extension | — | `{ approval, preview }` ; pose `viewed_at` | approbateur désigné | — |
| POST | `{T}/approvals/{approvalId}/decision` | Portail, extension | `ApprovalDecision` | `{ status }` | approbateur désigné ; humain seulement | `approval.decided` |
| POST | `{T}/approval-batches/{batchId}/decision` | Portail | `{ decision, reason? }` | `{ decided }` ; refus si une ligne `is_sensitive` | approbateur de toutes les lignes | `approval.decided` par ligne |
| GET | `{T}/notifications` | Portail, extension | `?unread` | `{ items, unreadCount }` | `member+` (les siennes) | — |
| POST | `{T}/notifications/{notificationId}/read` | Portail, extension | — | `204` | destinataire | — |

### 7.4 Fichiers et IA — P2
La gestion courante (dépôt, dossier, renommer, déplacer, corbeille, versions, partages) passe par les routes natives d'OpenCloud sur la même origine ; elles ne figurent pas ici.
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `{T}/files` | Portail (sélecteur de fichier) | `?folderId&modifiedSince` | `FileEntry[]` | `guest+` ; OC | — |
| POST | `{T}/files/{fileId}/open` | Portail | `{ mode: 'view' \| 'edit', lang }` | `{ appUrl, method: 'POST', formParameters, ttl }` | OC | `file.opened` |
| GET | `{T}/search` | Portail | `?q&folderId&since&limit` | `{ file: ResourceRef, name, path, snippet, modifiedAt }[]` | `member+` ; OC revérifie chaque résultat | — |
| POST | `{T}/assistant/stream` | Portail | `{ action: 'summarize' \| 'draft' \| 'rewrite' \| 'translate' \| 'formula' \| 'ask_drive' \| 'ask_data', file?: ResourceRef, text?, question?, lang }` | Flux SSE : `delta`, `citation` (`ResourceRef`), `done`, `error` (`ApiError`) | `member+` | `ai.chat_completed` ou `ai.chat_blocked` |
| GET | `{T}/ai/status` | Portail | — | `ModelInfo` et `{ monthTokens, monthlyTokenCap }` | `member+` | — |

### 7.5 Data Studio — P3
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| POST | `{T}/data/sources` | Portail | `{ file: ResourceRef }` | `202 { sourceId, runId }` | `member+` ; OC | `source.loaded` |
| GET | `{T}/data/sources` | Portail | — | Sources | `member+` | — |
| GET | `{T}/data/sources/{sourceId}` | Portail | — | `{ status, sheets, profile }` | `member+` | — |
| POST | `{T}/data/plans` | Portail | `{ sourceIds, description? }` | `202 { planId, runId }` | `member+` | `plan.created` |
| GET | `{T}/data/plans/{planId}` | Portail | `?version` | `{ version, status, digest, body, questions }` | `member+` | — |
| PATCH | `{T}/data/plans/{planId}` | Portail | `{ baseVersion, changes, answers }` | `{ version, digest }` | `member+` | `plan.revised` |
| POST | `{T}/data/plans/{planId}/dry-run` | Portail | `{ version }` | `202 { runId }` | `member+` | `plan.dry_run` |
| GET | `{T}/data/plans/{planId}/report` | Portail | `?version` | `{ countsByStatus, controlTotals, rejectsFile?: ResourceRef }` | `member+` | — |
| POST | `{T}/data/plans/{planId}/apply` | Portail | `{ version, digest }` | `202 { migrationId, approvalId }` | `admin` | `approval.requested`, puis `migration.applied` |
| GET | `{T}/data/migrations` | Portail | — | Migrations | `member+` | — |
| GET | `{T}/data/migrations/{migrationId}` | Portail | — | `{ status, planRef: MigrationPlanRef, tableNames, retireUntil }` | `member+` | — |
| POST | `{T}/data/migrations/{migrationId}/retire` | Portail | `{ confirmDigest? }` | Sans `confirmDigest` : `{ writesSince, dependents, confirmDigest }` ; avec : `202 { runId }` | `admin`, MFA | `migration.retired` |
| GET | `{T}/data/lineage` | Portail | `?fileId` | `{ migrationId, tableNames }[]` (« migré vers… ») | `member+` | — |
| GET | `{T}/data/tables` | Portail | — | `{ name, labelFr, labelAr, access, rowCount, displayColumn }[]` | `member+` (selon `access`) | — |
| POST | `{T}/data/tables` | Portail | `{ name, columns, primaryKey? }` (table sans source) | `202 { planId }` puis parcours normal du plan | `admin` | `plan.created` |
| GET | `{T}/data/tables/{table}` | Portail | — | Colonnes, types, libellés, clés | selon `access` | — |
| PATCH | `{T}/data/tables/{table}` | Portail | `{ access?, labelFr?, labelAr?, displayColumn? }` | `200` | `admin`, MFA | `table.access_changed` |
| GET | `{T}/data/tables/{table}/rows` | Portail | `?after&limit&sort&filter` (structurés, jamais de SQL) | `{ items, nextCursor, total }` | selon `access` | — |
| POST | `{T}/data/tables/{table}/rows` | Portail | `{ values }` | `201 { pk, version }` | selon `access` | `rows.written` |
| PATCH | `{T}/data/tables/{table}/rows/{pk}` | Portail | `{ values, expectedVersion }` | `{ version }` ou `409 conflict.version` avec la ligne courante | selon `access` | `rows.written` |
| DELETE | `{T}/data/tables/{table}/rows/{pk}` | Portail | `?expectedVersion` | `204` | `admin` | `rows.written` |
| GET | `{T}/data/tables/{table}/history` | Portail | `?pk` | Historique de la ligne | selon `access` | — |
| POST | `{T}/data/tables/{table}/rows/{pk}/revert` | Portail | `{ historyId }` | `{ version }` | `admin` | `row.reverted` |
| POST | `{T}/data/tables/{table}/export` | Portail | `{ format: 'xlsx' \| 'csv', parentId, name }` | `{ file: ResourceRef }` | selon `access` ; OC | `data.exported` |
| POST | `{T}/data/ask` | Portail | `{ question, lang }` | `{ sql, columns, rows, truncated }` (10 s, 10 000 lignes au plus) | `member+` | `data.queried` |
| GET | `{T}/data/change-sets` | Portail | `?status` | Lots de changements | `admin` | — |
| GET | `{T}/data/change-sets/{changeSetId}` | Portail | — | `{ status, tableName, ops, rowErrors, diff }` | `admin` ou approbateur | — |
| POST | `{T}/data/change-sets/{changeSetId}/revert` | Portail | — | `200` | `admin` | `change_set.reverted` |
Approuver ou refuser un lot de changements ou une migration se fait par les routes d'approbation de 7.3, jamais par une route propre.

### 7.6 Agents et skills — P4
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `{T}/agents/catalog` | Portail | — | `AgentManifest[]` | `admin` | — |
| POST | `{T}/agents/hires` | Portail | `{ definition, title?, approverUserIds, scopes, approvalScopes, grants: Grant[], skills: SkillPin[], budget }` | `201 { agentId }` | `admin`, MFA | `agent.hired` |
| GET | `{T}/agents/hires` | Portail | `?status` | Embauches | `admin` | — |
| GET | `{T}/agents/hires/{agentId}` | Portail | — | Embauche, octrois, déclencheurs | `admin` | — |
| PATCH | `{T}/agents/hires/{agentId}` | Portail | `{ status?: 'active' \| 'suspended', approverUserIds?, approvalScopes?, grants?, skills?, budget? }` (portées immuables) | `200` | `admin`, MFA | `agent.updated` |
| DELETE | `{T}/agents/hires/{agentId}` | Portail | — | `204` (jeton OpenCloud, partages et rôle SQL supprimés) | `admin`, MFA | `agent.ended` |
| POST | `{T}/agents/hires/{agentId}/runs` | Portail | `{ input? }` | `202 { runId }` | `admin` | `run.started` |
| GET | `{T}/agents/hires/{agentId}/triggers` | Portail | — | Déclencheurs | `admin` | — |
| POST | `{T}/agents/hires/{agentId}/triggers` | Portail | `{ kind, cron?, tz?, folder?: ResourceRef }` | `201 { triggerId }` | `admin`, MFA | `trigger.created` |
| PATCH | `{T}/triggers/{triggerId}` | Portail | `{ isEnabled?, cron?, tz? }` | `200` | `admin`, MFA | `trigger.updated` |
| DELETE | `{T}/triggers/{triggerId}` | Portail | — | `204` | `admin`, MFA | `trigger.deleted` |
| GET | `{T}/skills` | Portail | `?kind&status` | Skills (dernière version) | `admin` | — |
| POST | `{T}/skills` | Portail | `{ name, kind, body, steps?: StepsFile, paramsSchema?, requiredScopes, allowedOrigins }` | `201 { skillId, version, digest }` (brouillon ou nouvelle version) | `admin` | `skill.created` |
| GET | `{T}/skills/{skillId}` | Portail, extension | `?version` | Skill | `admin` ; auteur du brouillon | — |
| POST | `{T}/skills/{skillId}/publish` | Portail | `{ version }` | `200` | `admin`, MFA | `skill.published` |

### 7.7 Extension — P4
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| GET | `{T}/extension/config` | Extension | — | `{ allowedOrigins, pollSeconds, minExtensionVersion }` | `member+` | — |
| GET | `{T}/extension/tasks` | Extension (sondage 30 s et à l'ouverture du panneau) | `?status` | `{ taskId, approvalId, status, skill: SkillPin & { name }, steps: StepsFile, params, expiresAt }[]` du destinataire | `member+` | — |
| POST | `{T}/extension/tasks/{taskId}/claim` | Extension | — | `200`, ou `409 conflict.duplicate` ; exige l'approbation `approved` | destinataire | `browser_task.claimed` |
| POST | `{T}/extension/tasks/{taskId}/result` | Extension | `BrowserTaskResult` | `204` ; reprend l'exécution | destinataire | `browser_task.completed` ou `browser_task.failed` |
| POST | `{T}/extension/recordings` | Extension | `{ origin, events }` (sans capture ni valeur sensible) | `202 { recordingId, runId }` | `member+` ; origine dans `allowedOrigins` | `recording.uploaded` |
| GET | `{T}/extension/recordings/{recordingId}` | Extension | — | `{ status, draftSkillId? }` | auteur | — |
Accepter ou refuser une tâche navigateur = décider son approbation (`kind: 'browser_task'`) par 7.3.

### 7.8 Infra complète, lot pilote — P6
| Méthode | Chemin | Appelant | Entrée | Sortie | Droit | Audit |
|---|---|---|---|---|---|---|
| POST | `{T}/mail/connections` | Portail | `{ kind, host?, username, secret }` | `201 { connectionId }` | `member+` (sa boîte) | `mail_connection.created` |
| GET | `{T}/mail/connections` | Portail | — | Connexion du sujet | `member+` | — |
| DELETE | `{T}/mail/connections/{connectionId}` | Portail | — | `204` | propriétaire de la connexion | `mail_connection.deleted` |
| POST | `{T}/imports` | Portail | `{ kind: 'smb' \| 'webdav' \| 'onedrive' \| 'sharepoint' \| 'gdrive', config, targetFolderId }` | `202 { runId }` ; rapport d'empreintes en fin d'exécution | `admin`, MFA | `import.started`, `import.finished` |
Les routes des autres briques P6 suivent 4.3 et entrent dans ce catalogue avant d'être écrites.

## 8. Catalogue des outils MCP

Un seul registre (`registerTool`) ; la boucle et l'assistant appellent `callTool()` en processus ; la façade `POST /mcp/{tenantId}/{server}` expose les mêmes outils aux clients hors processus. Tout résultat est un `ToolResult`. Colonne « Appro. » : `jamais`, `portée` (requise si la portée est dans `approvalScopes`), `toujours`. Colonne « Idem. » : `oui` = le champ `idempotencyKey: string` est obligatoire. Colonne « Teintes ; puits » : `P` = `private`, `N` = `untrusted` (section 6.4). Erreurs communes à tous les outils, non répétées : `auth.unauthenticated`, `forbidden.cross_tenant`, `forbidden.scope`, `forbidden.grant`, `forbidden.agent_inactive`, `validation.invalid`, `not_found`, `budget.exceeded`, `approval.rejected`, `approval.expired`, `approval.digest_mismatch`, `approval.consumed`, `conflict.idempotency_mismatch`, `upstream.unavailable`, `internal`.

### 8.1 Serveur `workspace` — P2
| Outil | Entrée | Sortie (`data`) | Portée | Appro. | Idem. | Teintes ; puits | Erreurs propres | Jalon |
|---|---|---|---|---|---|---|---|---|
| `files.list` | `{ folderId: FileId, modifiedSince?: string, mime?: string, limit?: number, cursor?: string }` (200 au plus) | `{ items: FileEntry[], nextCursor?: string }` | `files:read` | jamais | — | P ; aucun | — | M1 |
| `files.search` | `{ query: string, folderId?: FileId, since?: string, limit?: number }` (20 au plus) | `{ items: { file: ResourceRef, name: string, path: string, snippet: string, modifiedAt: string }[] }` | `files:read` | jamais | — | P, N ; aucun | — | M3 |
| `files.read` | `{ fileId: FileId, cursor?: string, maxChars?: number, ocr?: boolean }` (20 000 caractères au plus) | `{ text: string, source: 'text' \| 'ocr' \| 'none', truncated: boolean, nextCursor?: string, etag: string, versionId: string }` | `files:read` | jamais | — | P, N ; aucun | `source.too_large`, `source.unsupported`, `source.corrupt`, `source.no_text_layer`, `file.infected`, `model.policy_blocked` | M1 |
| `files.read_binary` | `{ fileId: FileId, versionId?: string }` | `SourceRef & { name: string, mime: string, size: number, pinnedUntil: string }` ; aucun octet dans le résultat : la version est épinglée 30 jours et lue côté serveur par `openStream` | `files:read` | jamais | — | P ; aucun | `source.too_large`, `file.infected` | M1 |
| `files.write` | `{ parentId: FileId, name: string, content: string, format: 'txt' \| 'md' \| 'csv' \| 'html' \| 'docx', ifMatch?: string, idempotencyKey }` | `{ file: ResourceRef, etag: string, status: WriteStatus }` | `files:write` | portée | oui | — ; interne | `conflict.version`, `quota.exceeded`, `step.uncertain` | M1 |
| `files.delete` | `{ fileId: FileId, idempotencyKey }` | `{ trashed: true }` (corbeille) | `files:delete` | toujours | oui | — ; interne | `step.uncertain` | M4 |
| `files.share` | `{ fileId: FileId, grantee: { userId: UserId } \| { email: string }, permission: 'read' \| 'write', expiresAt?: string, idempotencyKey }` | `{ shareId: string }` | `files:write` ; plus `external:send` si le destinataire est hors organisation | toujours | oui | — ; externe si hors organisation, sinon interne | `forbidden.policy`, `step.uncertain` | M6 |
| `doc.outline` | `{ fileId: FileId }` | `{ kind: 'text' \| 'sheet' \| 'slides', headings?: { level: number, text: string }[], sheets?: { name: string, rows: number, cols: number, headers: string[] }[], slides?: string[] }` | `files:read` | jamais | — | P, N ; aucun | `source.unsupported`, `source.corrupt` | M3 |
| `sheet.read_range` | `{ fileId: FileId, sheet: string, range: string, cursor?: string }` (5 000 cellules au plus) | `{ cells: Cell[][], truncated: boolean, nextCursor?: string, etag: string }` | `files:read` | jamais | — | P, N ; aucun | `source.unsupported`, `source.corrupt`, `source.too_large` | M3 |
| `sheet.write_range` | `{ fileId: FileId, sheet: string, range: string, values: CellInput[][], ifMatch?: string, idempotencyKey }` | `{ file: ResourceRef, etag: string, status: 'new_version' \| 'locked_copy' }` ; en version 1, écrit dans un classeur créé par l'agent, sinon dans une copie voisine | `files:write` | portée | oui | — ; interne | `conflict.version`, `source.unsupported`, `step.uncertain` | M3 |
| `sheet.create` | `{ parentId: FileId, name: string, sheets: { name: string, rows: CellInput[][] }[], idempotencyKey }` | `{ file: ResourceRef, etag: string, status: WriteStatus }` | `files:write` | portée | oui | — ; interne | `quota.exceeded`, `step.uncertain` | M1 |

### 8.2 Serveur `data` — P3
| Outil | Entrée | Sortie (`data`) | Portée | Appro. | Idem. | Teintes ; puits | Erreurs propres | Jalon |
|---|---|---|---|---|---|---|---|---|
| `data.list_tables` | `{}` | `{ tables: { name: string, labelFr?: string, labelAr?: string, rowCount: number }[] }` (tables lisibles par l'appelant) | `data:read` | jamais | — | P ; aucun | — | M1 |
| `data.describe` | `{ table: string }` | `{ columns: { name: string, type: string, nullable: boolean, labelFr?: string, labelAr?: string }[], primaryKey: string[], foreignKeys: { columns: string[], references: string }[], rowCount: number }` | `data:read` | jamais | — | P, N ; aucun | — | M1 |
| `data.query` | `{ sql: string, limit?: number }` (200 lignes ou 20 Ko au plus) | `{ columns: string[], rows: unknown[][], truncated: boolean }` | `data:read` | jamais | — | P, N ; aucun | `data.query_rejected`, `data.query_timeout` | M1 |
| `data.export_to_file` | `{ sql: string, parentId: FileId, name: string, format: 'xlsx' \| 'csv', idempotencyKey }` | `{ file: ResourceRef, rowCount: number }` | `data:read` et `files:write` | portée | oui | P ; interne | `data.query_rejected`, `data.query_timeout`, `data.row_limit`, `step.uncertain` | M1 |
| `data.write_rows` | `{ table: string, ops: RowOp[], idempotencyKey }` (1 000 opérations au plus) | Premier appel : `pending_approval` avec `preview` = lot de changements. Après approbation, même appel : `{ changeSetId: ChangeSetId, status: 'applied', appliedCount: number, rowErrors: RowError[] }` | `data:write` ; plus `data:delete` si une opération supprime | portée | oui | — ; interne | `data.constraint`, `conflict.version` | M1 |
| `data.get_changeset` | `{ changeSetId: ChangeSetId }` | `{ status: string, tableName: string, opCount: number, rowErrors: RowError[] }` | `data:read` | jamais | — | P ; aucun | — | M1 |
| `data.revert_changeset` | `{ changeSetId: ChangeSetId, idempotencyKey }` | `{ status: 'reverted' }` | `data:write` | toujours | oui | — ; interne | `conflict.version` | M4 |
| `data.propose_migration` | `{ sources: ResourceRef[], description?: string, idempotencyKey }` (`sources` vide = table sans source) | `{ planId: PlanId, runId: RunId, status: 'queued' }` | `data:write` ; plus `files:read` si `sources` n'est pas vide | jamais | oui | — ; interne | `source.too_large`, `source.unsupported`, `source.corrupt` | M3 |
| `data.get_migration` | `{ planId: PlanId }` | `{ status: string, version: number, digest: Digest, openQuestions: number, migrationId?: MigrationId }` | `data:read` | jamais | — | P ; aucun | — | M3 |
| `data.apply_migration` | `{ planId: PlanId, version: number, digest: Digest, idempotencyKey }` | `{ migrationId: MigrationId, status: 'applied' }` | `data:write` | toujours | oui | — ; interne | `plan.invalid`, `plan.digest_mismatch` | M3 |

### 8.3 Serveurs `agents` et `browser` — P4
| Outil | Entrée | Sortie (`data`) | Portée | Appro. | Idem. | Teintes ; puits | Erreurs propres | Jalon |
|---|---|---|---|---|---|---|---|---|
| `skills.list` | `{}` | `{ skills: { skillId: SkillId, name: string, version: number, kind: SkillKind }[] }` (skills épinglés à l'embauche) | aucune (agent seulement) | jamais | — | — ; aucun | — | M2 |
| `skills.read` | `{ skillId: SkillId, version: number }` | `{ body: string, paramsSchema?: object }` ; l'empreinte est comparée à l'épingle | aucune (agent seulement) | jamais | — | — ; aucun | `forbidden.grant` si non épinglé | M2 |
| `browser.list_skills` | `{}` | `{ skills: { skillId: SkillId, name: string, version: number, paramsSchema: object, origins: string[] }[] }` | `web:read` | jamais | — | — ; aucun | — | M2 |
| `browser.run_skill` | `{ skillId: SkillId, version: number, params: Record<string, string \| number>, assignee?: UserId, idempotencyKey }` (`assignee` par défaut : le mandant) | Premier appel : `pending_approval` avec `preview` = tâche navigateur ; l'exécution passe à `waiting_browser`. Après résultat : `BrowserTaskResult & { taskId: BrowserTaskId }` | `web:write` ; plus `external:send` si le skill contient une étape `submits` | toujours (décidée par le destinataire, dans l'extension) | oui | N ; externe | `site.not_allowed`, `task.expired`, `page.changed`, `step.uncertain` | M2 |
| `browser.get_task` | `{ taskId: BrowserTaskId }` | `{ status: BrowserTaskStatus, result?: BrowserTaskResult }` | `web:read` | jamais | — | N ; aucun | — | M2 |
Réservés au serveur `agents`, hors version 1 (R-44) : `external.list_tools`, `external.call_tool` (portée `external:send`, puits externe, liste d'outils épinglée par empreinte).

### 8.4 Serveur `mail` — P6 (connecteur vers le courrier existant du mandant)
| Outil | Entrée | Sortie (`data`) | Portée | Appro. | Idem. | Teintes ; puits | Erreurs propres | Jalon |
|---|---|---|---|---|---|---|---|---|
| `mail.search` | `{ query: string, folder?: string, since?: string, limit?: number }` (50 au plus) | `{ items: { messageId: string, from: string, subject: string, date: string, snippet: string }[] }` | `mail:read` | jamais | — | P, N ; aucun | — | M4 |
| `mail.read` | `{ messageId: string }` | `{ from: string, to: string[], cc: string[], subject: string, date: string, text: string, attachments: { name: string, mime: string, size: number }[] }` | `mail:read` | jamais | — | P, N ; aucun | `source.too_large` | M4 |
| `mail.create_draft` | `{ to: string[], cc?: string[], subject: string, body: string, inReplyTo?: string, idempotencyKey }` | `{ draftId: string }` | `mail:write` | jamais | oui | — ; interne | `step.uncertain` | M4 |
| `mail.send` | `{ draftId: string, idempotencyKey }` | `{ messageId: string }` | `mail:write` et `external:send` | toujours | oui | — ; externe | `step.uncertain` | M4 |
Serveurs réservés à P6 (briques de R-46), contrats à écrire selon 4.3 et à ajouter ici avant tout code : `calendar`, `contacts`, `chat`, `tasks`, `notes`, `forms`, `sign`, `dashboard`. Tout outil d'envoi ou de publication y est `toujours` et `externe`.

### 8.5 Jeux d'outils fixés
| Usage | Outils donnés à la boucle |
|---|---|
| Assistant `summarize`, `draft`, `rewrite`, `translate` | aucun (le texte est fourni à `chat()`) |
| Assistant `formula` | `sheet.read_range` |
| Assistant `ask_drive` | `files.search`, `files.read` |
| Assistant `ask_data` | `data.list_tables`, `data.describe`, `data.query` |
| Structuration (P3) | aucun : `chat()` avec `responseSchema`, sur profil et échantillons |
| `assistant-facturation` | `files.list`, `files.read`, `files.read_binary`, `data.list_tables`, `data.describe`, `data.query`, `data.write_rows`, `data.get_changeset`, `data.export_to_file`, `sheet.create`, `skills.list`, `skills.read`, `browser.list_skills`, `browser.run_skill`, `browser.get_task` |
| `reporting-donnees` | `data.list_tables`, `data.describe`, `data.query`, `data.export_to_file`, `sheet.create`, `files.write`, `skills.list`, `skills.read` |

## 9. Erreurs, événements d'audit, notifications

### 9.1 Codes d'erreur (liste fermée)
Même forme `ApiError` en HTTP, en résultat d'outil et dans l'extension ; `messageKey = errors.<code>`, traduit FR/AR/EN. Une ressource d'une autre organisation répond toujours `404`.
| Code | HTTP | Rejouable | Sens |
|---|---|---|---|
| `auth.unauthenticated` | 401 | non | Jeton absent, invalide, mauvais émetteur ou mauvaise audience |
| `auth.token_expired` | 401 | oui | Jeton expiré ; rafraîchir puis rejouer |
| `auth.mfa_required` | 403 | non | Action réservée à une session avec MFA |
| `forbidden.cross_tenant` | 404 | non | Ressource d'une autre organisation |
| `forbidden.role` | 403 | non | Rôle insuffisant |
| `forbidden.scope` | 403 | non | Portée absente |
| `forbidden.grant` | 403 | non | Ressource hors des octrois de l'agent, ou table d'accès supérieur |
| `forbidden.policy` | 403 | non | Refus par un réglage de l'organisation (partage externe, lien public) |
| `forbidden.agent_inactive` | 403 | non | Embauche suspendue ou terminée, ou mandant parti |
| `forbidden.agent_cannot_approve` | 403 | non | Décision d'approbation tentée par un sujet non humain |
| `not_found` | 404 | non | Ressource inexistante, ou invisible pour l'appelant (cas d'OpenCloud) |
| `validation.invalid` | 400 | non | Entrée non conforme au schéma ; `details.path` |
| `conflict.version` | 409 | non | `ifMatch` ou `expectedVersion` périmé |
| `conflict.duplicate` | 409 | non | Valeur unique déjà prise, ou tâche navigateur déjà prise |
| `conflict.idempotency_mismatch` | 409 | non | Même `idempotencyKey`, arguments différents |
| `approval.required` | 403 | non | Action soumise à approbation, appelée hors d'une exécution capable d'attendre |
| `approval.rejected` | 403 | non | Approbation refusée |
| `approval.expired` | 410 | non | Échéance dépassée |
| `approval.digest_mismatch` | 409 | non | Arguments différents de ceux approuvés |
| `approval.consumed` | 409 | non | Approbation déjà utilisée |
| `approval.sensitive_in_batch` | 409 | non | Ligne sensible dans une décision par lot |
| `budget.exceeded` | 429 | non | Budget de l'exécution atteint (`stopped_budget`) |
| `quota.exceeded` | 429 | non | Plafond de l'organisation atteint (jetons du mois, étapes, stockage) |
| `rate.limited` | 429 | oui | Débit dépassé |
| `model.unavailable` | 503 | oui | Modèle injoignable ; le reste du portail fonctionne |
| `model.policy_blocked` | 403 | non | Appel interdit par `local-only` |
| `model.invalid_output` | 502 | oui | Sortie non conforme après deux réparations |
| `source.too_large` | 413 | non | Fichier ou résultat au-delà du plafond (50 Mo ou 2 millions de cellules pour une source) |
| `source.unsupported` | 415 | non | Format non géré |
| `source.corrupt` | 422 | non | Fichier illisible, bombe de décompression, formule sans valeur en cache |
| `source.no_text_layer` | 422 | non | PDF scanné lu sans `ocr` |
| `file.infected` | 422 | non | Fichier bloqué par l'antivirus (P6) |
| `data.query_rejected` | 400 | non | Requête libre refusée : plusieurs instructions, écriture, objet interdit |
| `data.query_timeout` | 408 | oui | Délai de 10 s dépassé |
| `data.row_limit` | 413 | non | Résultat au-delà du plafond de lignes (10 000 en question, 100 000 en export) |
| `data.constraint` | 422 | non | Contrainte violée ; détail par ligne dans `RowError` |
| `plan.invalid` | 422 | non | Plan non conforme, non compilable, ou questions ouvertes restantes |
| `plan.digest_mismatch` | 409 | non | Empreinte fournie ≠ empreinte de la version relue |
| `migration.has_dependents` | 409 | non | Retrait refusé : une table créée plus tard en dépend |
| `run.not_cancellable` | 409 | non | Exécution déjà terminée |
| `step.uncertain` | 409 | non | Effet externe à l'issue inconnue ; décision humaine, pas de rejeu automatique |
| `page.changed` | 409 | non | Repère introuvable ou ambigu pendant un rejeu |
| `site.not_allowed` | 403 | non | Origine hors `allowedOrigins` ou hors des origines du skill |
| `task.expired` | 410 | non | Tâche navigateur non prise à temps |
| `upstream.unavailable` | 502 | oui | OpenCloud, Keycloak, Collabora, Tika ou serveur de courrier injoignable |
| `internal` | 500 | oui | Défaut non prévu ; `details.requestId` |

### 9.2 Actions d'audit (liste fermée)
Forme : `AuditEvent` (5.1). `detail` ne contient que les clés listées (nombres, booléens, chaînes courtes), jamais de contenu de document, de ligne, de courrier ni de valeur saisie. Un refus s'audite avec la même action et `outcome: 'denied'`. Effet externe : un événement `pending`, puis l'issue.
| Actions | Émetteur | Ressource | Clés de `detail` |
|---|---|---|---|
| `auth.token_rejected` | P1 | aucune (`tenantId` nul possible) | `reason` |
| `tenant.created`, `tenant.provisioned`, `tenant.suspended`, `tenant.deleted`, `tenant.exported` | P1 | `tenant` | `slug`, `cellId`, `reason` |
| `member.invited`, `member.joined`, `member.role_changed`, `member.removed`, `invitation.revoked` | P1 | `member`, `invitation` | `role`, `previousRole`, `invitationId` |
| `settings.updated`, `ai_policy.changed`, `secret.rotated` | P1 | `settings` | `keys`, `aiPolicy`, `transferAuthorizationRef`, `purpose`, `keyId` |
| `support_access.requested`, `support_access.granted`, `support_access.used` | P1 | `tenant` | `hours`, `reason`, `route` |
| `approval.requested`, `approval.decided`, `approval.expired` | P1 | `approval` | `kind`, `tool`, `argsDigest`, `decision`, `latencyMs`, `batchId`, `selectedCount` |
| `run.started`, `run.finished`, `run.cancelled` | P1 | `run` | `kind`, `trigger`, `status`, `steps`, `tokensIn`, `tokensOut`, `errorCode` |
| `tool.called`, `tool.denied` | P1 (`callTool`) | celle de l'appel | `tool`, `server`, `status`, `errorCode`, `idempotencyKey` |
| `trigger.created`, `trigger.updated`, `trigger.deleted`, `trigger.fired` | P1 (mécanisme), P4 (routes) | `trigger` | `kind`, `cron`, `tz` |
| `file.opened`, `file.read`, `file.written`, `file.deleted` | P2 | `file` | `versionId`, `status`, `format`, `size`, `source` |
| `file.uploaded`, `file.downloaded`, `file.moved`, `file.restored`, `file.shared`, `file.unshared`, `file.link_created` | P2, import du journal d'OpenCloud (`via: 'opencloud'`) ; correspondance des événements à confirmer par l'essai S1 | `file`, `folder` | `permission`, `granteeKind`, `expiresAt` |
| `ai.chat_completed`, `ai.chat_blocked` | P2 (`chat()`) | fichier ou table concernés, sinon aucune | `purpose`, `model`, `tokensIn`, `tokensOut`, `policy` |
| `source.loaded` | P3 | `source` | `sheets`, `cells`, `sha256` |
| `plan.created`, `plan.revised`, `plan.dry_run` | P3 | `plan` | `version`, `digest`, `tableCount`, `openQuestions` |
| `migration.applied`, `migration.retired` | P3 | `migration` | `planDigest`, `tableCount`, `rowsWritten`, `rowsRejected`, `writesSince` |
| `table.access_changed` | P3 | `table` | `access` |
| `rows.written`, `row.reverted`, `data.queried`, `data.exported` | P3 | `table`, `row` | `op`, `rowCount`, `truncated`, `format` |
| `change_set.proposed`, `change_set.applied`, `change_set.reverted` | P3 | `change_set` | `table`, `opCount`, `inserted`, `updated`, `deleted` |
| `agent.hired`, `agent.updated`, `agent.suspended`, `agent.ended` | P4 | `agent` | `definition`, `definitionDigest`, `scopes`, `reason` |
| `skill.created`, `skill.published` | P4 | `skill` | `name`, `version`, `digest`, `kind` |
| `browser_task.created`, `browser_task.claimed`, `browser_task.completed`, `browser_task.failed` | P4 | `browser_task` | `skillDigest`, `origin`, `ms`, `failedStepId`, `reason` |
| `recording.uploaded` | P4 | `recording` | `origin`, `eventCount` |
| `mail_connection.created`, `mail_connection.deleted`, `mail.opened`, `mail.draft_created`, `mail.sent` | P6 | `mail` | `kind`, `recipientCount`, `hasAttachment` |
| `import.started`, `import.finished` | P6 | `folder` | `kind`, `fileCount`, `bytes`, `mismatches` |

### 9.3 Types de notification
Une notification ne porte que des références et des paramètres sans contenu ; son texte vient des clés `notifications.<type>.title` et `.body`. Canal `email` à partir de M4 ; canal `extension` = pastille sur l'icône.
| Type | Destinataire | Canaux | Ressource | Émis par |
|---|---|---|---|---|
| `approval.requested` | Approbateurs désignés | `portal`, `email` ; `extension` si `kind = 'browser_task'` | `approval` | P1 |
| `approval.decided` | Mandant de l'exécution | `portal` | `approval` | P1 |
| `run.done` | Mandant (exécutions d'agent) ; auteur (import, plan) | `portal` | `run` | P1 |
| `run.failed` | Mandant ou auteur | `portal`, `email` | `run` | P1 |
| `run.stopped_budget` | Mandant | `portal`, `email` | `run` | P1 |
| `browser_task.assigned` | Destinataire | `extension`, `portal` | `browser_task` | P4 |
| `browser_task.needs_help` | Destinataire | `extension`, `portal` | `browser_task` | P4 |
| `migration.review_ready` | Auteur du plan | `portal` | `plan` | P3 |
| `migration.applied` | Auteur du plan, approbateur | `portal` | `migration` | P3 |
| `member.joined` | `owner` et `admin` | `portal` | `member` | P1 |
| `agent.suspended` | `owner` et `admin` | `portal`, `email` | `agent` | P4 |
| `quota.reached` | `owner` et `admin` | `portal`, `email` | `settings` | P1 |
| `support_access.requested` | `owner` | `portal`, `email` | `approval` | P1 |

## 10. Coutures entre produits

Deux contrats de couture s'ajoutent aux signatures de 5.2 : `createDataSchema(tenantId: TenantId): Promise<{ schema: string }>` et `syncAgentDataRole(tx: Tx, agentId: AgentId): Promise<void>`, tous deux à P3.
| n° | Couture | Appelant → appelé | Contrat | Doit exister en | Responsable appelant / appelé |
|---|---|---|---|---|---|
| 1 | Identité humaine unique | Portail → `api`, OpenCloud | `verifyToken`, `resolveSubject` ; organisation active = `{tenantId}` de l'adresse, vérifié contre `memberships` ; audience côté OpenCloud selon S1 | M0 (S1), M1 | P1 / P1, P2 |
| 2 | Identité de l'agent hors session | Boucle → `callTool`, OpenCloud | `subjectForRun` ; jeton d'application OpenCloud scellé ; `mintRunToken` pour la façade | M0 (S1), M1 | P4 / P1, P2 |
| 3 | Droits communs | Toutes → `authorize()` | Section 6.5 ; `grants` ; `data_tables.access` | M1 (tables), M4 (agents) | Toutes / P1 |
| 4 | Journal commun | Toutes → `append()` | `AuditEvent` unique ; actes natifs de fichiers importés par la file `audit.import_opencloud` | M1, M2 (import) | Toutes / P1 ; P2 (import) |
| 5 | Nouvelle version de fichier → index, déclencheurs | OpenCloud → file | `files.poll_changes` tient `file_watch_state` et met en file `index.file` et `agent.trigger` avec `{ file: ResourceRef, change: 'created' \| 'updated' \| 'deleted' }` ; sondage ou événements selon S6 | M0 (S6), M3 | P1 / P2, P4 |
| 6 | Fichier du Drive → source | P3 → P2 | `pinVersion`, `openStream`, `xlsxListSheets`, `xlsxReadRows` ; `SourceRef` | M1 | P3 / P2 |
| 7 | Table → fichier Excel du Drive | P3 → P2 | `data.export_to_file` appelle `xlsxCreate` puis `putFile` ; valeurs seules | M1 | P3 / P2 |
| 8 | Lignage fichier ↔ table | Portail (P2) → P3 | `GET {T}/data/lineage` ; `data_tables.source_file` ; `migration_lineage` | M3 | P2 / P3 |
| 9 | Questions communes fichiers + données | Assistant (P2) → outils P3 | Jeu `ask_data` ; citations en `ResourceRef` de type `file` ou `table` | M3 | P2 / P3 |
| 10 | Une seule boucle | Assistant (P2), agents (P4) → `runAgent` | Les usages ne diffèrent que par la liste d'outils ; la structuration (P3) appelle `chat()` sous une exécution `plan`, sans boucle | M1 | P2 / P4 |
| 11 | Approbation commune | P2, P3, P4, P6 → P1 | `requestApproval` ; routes 7.3 ; reprise par `ctx.approvalId` | M1 | Appelants / P1 |
| 12 | Exécution commune | Toutes → P1 | `startRun`, `run_steps`, `waitFor`, `resumeRun`, file `run.step` | M1 | Appelants / P1 |
| 13 | Écriture de lignes par un agent | P4 → P3 | `data.write_rows` ; `change_sets` ; `row_history` | M1 | P4 / P3 |
| 14 | Demande d'approbation visible | P1 → portail, courriel | `notifications` ; pastille = `GET {T}/notifications` ; courriel par la file `notify.email` | M1 (pastille), M4 (courriel) | P1 / P1 |
| 15 | Agent → extension | Boucle → extension | `browser.run_skill` crée `browser_tasks` et une approbation `browser_task` ; sondage de `GET {T}/extension/tasks` ; aucune connexion collée à une réplique | M2 | P4 / P4 ; P1 (attente) |
| 16 | Retour de l'extension | Extension → boucle, P3 | `BrowserTaskResult` ; `resumeRun` ; clé d'idempotence par (skill, ligne) posée avant l'envoi ; la ligne est ensuite marquée par `data.write_rows` | M2 | P4 / P1, P3 |
| 17 | Skill appris → catalogue → agent | Extension → P4 | `browser_recordings` → brouillon `skills` → publication par `admin` → `SkillPin` dans l'embauche | M5 | P4 / P4 |
| 18 | Paramètres d'un skill ↔ colonnes | P4 ↔ P3 | `skills.params_schema` rempli depuis `data.query` ; valeurs affichées en entier au destinataire avant l'envoi | M2 (écrit à la main), M5 (appris) | P4 / P3 |
| 19 | Usage commun | `chat()`, boucle → P1 | `recordUsage` ; `usage_events` ; `GET {T}/usage` | M1 (table), M4 (comptage) | P2, P4 / P1 |
| 20 | Politique IA partout | Toutes → `chat()` | Aucun autre chemin vers un modèle ; test de blocage de sortie par partie | M1 | Toutes / P2 |
| 21 | Référence de ressource commune | Toutes | `ResourceRef` | M1 | P1 |
| 22 | Déclencheurs d'agent | P1 → P4 | `triggers` ; `schedule()` sur la file `agent.trigger` ; « nouveau » = modifié depuis le début de la dernière exécution réussie ; `dedupeKey = <agentId>:<fileId>:<versionId>` ; un enfant par fichier | M4 | P1 / P4 |
| 23 | Sauvegarde commune | P5 → toutes | Exercice de restauration couvrant fichiers, base, une table migrée, une approbation, un skill | M2 | P5 / toutes |
| 24 | Routage par organisation | Entrée → cellule | `tenants.cell_id` ; `GET /api/v1/directory/{slug}` | Règle M1 ; annuaire E2 ; routeur E3 | P5 / P1 |
| 25 | Coédition derrière le répartiteur | Navigateur → Collabora | Affinité `WOPISrc` dans HAProxy, testée à deux pods | M0 (S1), M2 | P5 / P2 |
| 26 | Règle des trois | `callTool` | `ToolSpec.taints`, `ToolSpec.sink` ; `runs.taint_private`, `runs.taint_untrusted` | M1 (mécanisme), M4 (tests de bout en bout) | P5 (règle, tests) ; P2, P3, P4, P6 (déclaration) / P1 |
| 27 | Rôle SQL de l'agent | P4 → P3 | `syncAgentDataRole` à l'embauche, à tout changement d'octroi `table`, à la fin de l'embauche | M4 | P4 / P3 |
| 28 | Schéma de données paresseux | P1 → P3 | `ensureDataSchema` appelle `createDataSchema` (schémas, rôles de 5.3, déclencheur d'historique) et note `tenant_resources` | M1 | P1 / P3 |
| 29 | Accès support | Exploitant → organisation | Approbation `support_access` ; champ `Subject.support` | M2 | P5 (règle) / P1 |
| 30 | Sortie réseau unique | `chat()`, connecteurs → proxy | `AZIZ_EGRESS_PROXY_URL` ; plages privées refusées ; `settings.ai.endpointId` pris dans la liste de l'exploitant | M3 | P2, P6 / P5 |
| 31 | Journaux et sondes | Toutes → supervision | Journaux JSON sur la sortie standard avec `requestId`, `tenantId`, `runId`, sans contenu ; `/healthz`, `/readyz` | M2 | Toutes / P5 |
| 32 | Provisionnement étendu aux briques | P1 → P6 | Une étape idempotente par brique, avec suppression symétrique, suivie dans `tenant_resources` (un `kind` ajouté par brique) | M6 | P6 / P1 |
| 33 | Antivirus | OpenCloud → P2 | Fichier infecté bloqué avant lecture ; `file.infected` | M2 | P6 / P2 |
| 34 | Courrier existant → agents | Boucle → P6 | Serveur `mail` ; identifiants dans `secrets` ; `mail.send` puits externe | M4 | P4 / P6 |
| 35 | Usage → abonnements | P6 → P1 | Lago lit `GET {T}/usage` ; plafonds écrits dans `settings.quotas` | M6 | P6 / P1 |
| 36 | Éditeur ↔ assistant | Portail → Collabora | Pont postMessage sous origine unique (enregistrer avant lecture, insérer) ; repli : bouton « Copier » | M0 (S1), M3 | P2 / P2 |

## 11. Jalons et répartition

Semaines indicatives (rapport 6), à recaler après M0. E1 à E3 sont menés en parallèle et ne sont jamais sur le chemin de M1 à M5. Conséquence de R-03 : le pilote réel (M2) tourne déjà sur la grappe k3s ; E1 en est la preuve sous charge.
| Jalon | P1 Socle | P2 Bureautique + IA | P3 Data Studio | P4 Agents + extension | P5 Infra, sécurité, exploitation | P6 Infra complète |
|---|---|---|---|---|---|---|
| **M0** Essais (sem. 1–3) | Monorepo, CI à trois étages, pile Compose, realm ; appui à S1 | S1, S2, S3, S6 | S4 | S5, S7 | Modèle de menaces aux coutures ; déclaration INPDP préparée ; empreintes d'images ; choix de l'hébergeur et du matériel d'IA | Vérification R-48 sur Stalwart, Synapse, OpenCloud |
| **M1** Fil rouge (sem. 4–10), sur Compose | Base (rôles, `withTenant`, test d'isolation), `verifyToken`, `provisionTenant` lancé par l'exploitant, `authorize`, audit partitionné, file, exécutions, approbations (lister, décider), pastille, idempotence, secrets, `usage_events`, registre et `callTool`, coquille FR/AR/EN | Client OpenCloud (humain, agent), ouverture de l'éditeur, Tika (PDF textuels), lecteur et écrivain xlsx, `chat()` en `local-only`, bouton « Résumer ce fichier », `files.list`, `files.read`, `files.read_binary`, `files.write`, `sheet.create` | Une feuille de 5 000 lignes : source, zone brute, profil, plan d'une ou deux tables, revue simple, approbation, application en une transaction, retrait ; vue de 100 lignes ; `data.list_tables`, `data.describe`, `data.query`, `data.write_rows`, `data.get_changeset`, `data.export_to_file` | `runAgent` ; `assistant-facturation` embauché par formulaire minimal, lancé par bouton : 3 PDF, lignes proposées, une approbation par lot, export Excel ; trace = liste d'étapes ; squelette d'extension soumis au Chrome Web Store | Environnement de démonstration ; déclaration INPDP déposée (un mois avant M2) | — |
| **M2** Pilote réel (sem. 11–15), sur k3s | Invitations par courriel, import d'adresses, retrait, rôles, MFA, réglages, lecture de l'audit, rôle exploitant et accès support, répliques sans état, sondes, provisionnement en `202` | 300 fichiers ; politique de partage et import du journal d'OpenCloud ; image Collabora avec polices | Droits par table à deux niveaux ; mise à jour idempotente d'une ligne « saisie » | Skills (table, écrits à la main), `skills.list`, `skills.read` ; extension : connexion, configuration, sondage 30 s, `browser.run_skill`, rejeu d'un skill de 5 étapes sur le faux portail, pause avant envoi, résultat | Grappe k3s 3 nœuds, entrée HAProxy et affinité, PostgreSQL par opérateur, PgBouncer, secrets, sauvegarde et restauration prouvées, supervision minimale, durcissement WOPI et en-têtes, contrat de sous-traitance | Import rclone, antivirus ClamAV, console d'administration (membres, quotas de fichiers), fédération LDAP/AD, synchronisation de poste, page d'état |
| **M3** IA au quotidien, classeur complet (sem. 16–23) | Flux des changements de fichiers | Recherche FR/AR, assistant complet (rédiger, reformuler, traduire, formules, questions sur le Drive et les tables avec citations), insertion ou « Copier », `files.search`, `doc.outline`, `sheet.read_range`, `sheet.write_range`, lecture des factures scannées mesurée | Classeur de 6 feuilles et 80 000 lignes : détection de structure, résolution d'entités, compilateur complet, lignage, rapport, retrait 30 jours, grille, historique, question en langage naturel, `data.propose_migration`, `data.get_migration`, `data.apply_migration` | Harnais d'évaluation des agents | Sortie réseau unique ; isolement des analyseurs ; tests d'évasion SQL ; revue externe légère | — |
| **M4** Agent autonome (sem. 24–29) | Déclencheurs planifiés et sur nouveau fichier, courriel, lots d'approbation, mesure de fatigue, comptage d'usage, jetons d'exécution pour la façade MCP | `files.delete` ; lecture des factures scannées en service | Lots groupés, `data.revert_changeset`, rôle SQL par agent | Embauche dans le portail, octrois, budgets, écran de trace, `assistant-facturation` chaque matin, `reporting-donnees`, rapport mensuel | Tests d'injection de bout en bout (règle des trois), plafonds par jour, étalement des déclenchements | Connecteur de courrier existant (serveur `mail`) |
| **M5** Apprendre une tâche (sem. 30–35) | — | — | Schéma de paramètres ↔ colonnes | Enregistreur, compilation en `steps.json`, relecture, publication, rattachement à l'embauche, rejeu sur le vrai portail fournisseur, banc 9 sur 10, publication sur le Chrome Web Store | Revue de sécurité de l'extension (interprète fermé, permissions par site, mots de passe) | — |
| **M6** Offre (sem. 36–40) | Lecture d'usage pour la facturation ; export et suppression d'une organisation | `files.share` | — | — | Fin de contrat : export, effacement, attestation | Abonnements (Lago), paiement local, nos factures par El Fatoora, inscription en libre-service, quotas unifiés, liens publics et invités, API publique et webhooks |
| **E1** Kubernetes, palier 1 (sem. 16–29) | Réplique tuée pendant une exécution : reprise ; migrations compatibles N-1 | 50 coéditions sur plusieurs pods Collabora | — | 100 exécutions d'agent par heure, reprise sans action en double | 500 simultanés ; déploiement continu ; mise à jour sans coupure | — |
| **E2** Mille organisations (sem. 36–40) | Annuaire et route d'annuaire ; provisionnement en masse à débit limité | Recherche et stockage objet à 50 000 comptes | Nombre de schémas et de rôles par base mesuré | Pic du matin étalé | 1 000 organisations et 50 000 comptes de synthèse dans une cellule ; taille de cellule fixée | — |
| **E3** 500 000 comptes (sem. 41–46) | Affectation d'une organisation à une cellule à la création ; procédure de déplacement | Scénario rejoué sous charge | Scénario rejoué sous charge | Scénario rejoué sous charge | Deuxième cellule en moins d'un jour ; routeur à 75 000 connexions simulées ; isolation rejouée à 2 500 schémas | Charge des briques adoptées vérifiée (R-48) |
| **M7** Publication (sem. 47–52) | Documentation d'installation et de contribution | Guide de l'administrateur FR/AR | Documentation du Data Studio | Format ouvert des skills et de `steps.json` publié | Audit externe passé ; campagne des 21 scénarios ; guide d'exploitation Kubernetes | Briques de communication : courrier, agenda et contacts hébergés, messagerie instantanée, visio, notes, tâches, signature, migration de boîtes, leurs serveurs MCP |

## 12. Essais de phase 0

Chaque essai produit `docs/adr/spikes/S<n>-resultat.md` (mesure, décision, repli retenu). Les critères marqués ‡ sont des seuils posés par le rédacteur (section 14).
| Essai | Question | Critère chiffré | Durée | Repli si le critère n'est pas atteint |
|---|---|---|---|---|
| **S1** (éliminatoire ; P2 avec P1 et P5) | OpenCloud, Collabora et Keycloak tiennent-ils l'architecture retenue ? | 6 critères sur 6 : (1) identité de service : `api` crée un espace et lit un fichier sans humain connecté, et un compte d'agent à jeton d'application lit son dossier partagé et rien d'autre ; (2) cloisonnement : un compte de l'organisation A ne trouve ni compte ni fichier de B dans la même instance (recherche, partage, annuaire) ; (3) origine unique : une page du portail pilote l'éditeur (enregistrer, insérer un texte) ; (4) coédition : 2 personnes, 2 pods Collabora derrière HAProxy, 0 modification perdue en 10 minutes ; (5) versions : la version précédente se restaure par API ; (6) stockage : (1) à (5) passent sur le pilote de stockage objet. Sont relevés sans seuil : audience des jetons, écriture sur fichier verrouillé, création des comptes à l'invitation, politique de partage configurable, journal d'audit exportable, plafonds de l'édition de Collabora | 6 jours | Chiffrer et adopter le repli de R-17 : `api` hôte WOPI et détenteur du stockage objet |
| **S2** (P2) | Fidélité de 30 documents réels FR/AR du pilote | Au moins 27 sur 30 font l'aller-retour (ouvrir, modifier, enregistrer, rouvrir dans Microsoft Office) sans défaut bloquant, droite à gauche comprise, avec le jeu de polices fourni | 4 jours | Réévaluer ONLYOFFICE ou Euro-Office |
| **S3** (P2) | Modèle local contre API | Note humaine moyenne d'au moins 4 sur 5 sur 40 tâches FR/AR ; premier jeton en 2 s au plus et réponse courte en 8 s au plus à 4 requêtes simultanées, sur le matériel retenu | 5 jours | Proposer au commanditaire `api-allowed` avec autorisation de transfert (R-50), le local restant en option |
| **S4** (P3) | Lecture d'un classeur de 80 000 lignes, grille, bac à sable SQL | Lecture en 60 s au plus et 1,5 Go de mémoire au plus ‡ ; grille de 100 000 lignes, page en 300 ms au plus au 95e centile ‡ ; 10 tentatives d'évasion SQL sur 10 échouent | 4 jours | Plafond de source abaissé ou conversion CSV préalable ; autre composant de grille |
| **S5** (P4) | Appel d'outils par le modèle local, FR/AR ; point accepté ou non dans un nom d'outil | Au moins 18 tâches outillées sur 20 réussies avec 2 réparations au plus par étape ‡ | 4 jours | Agents servis par un modèle en API si la politique de l'organisation le permet ; sinon agents limités à un outil par étape |
| **S6** (P2 avec P1) | Extraction, recherche FR/AR, détection de changement | Texte extrait de 30 documents sur 30 ; bon fichier dans les 5 premiers résultats pour 24 questions FR/AR sur 30 ‡ ; nouvelle version détectée en 60 s au plus ; décision : index PostgreSQL ou recherche d'OpenCloud, sondage ou événements | 3 jours | Sondage par date de modification ; pgvector seulement si la recherche par mots échoue |
| **S7** (P4) | Sondage depuis l'extension MV3 | 20 tâches sur 20 reçues en 60 s au plus après création, service de fond suspendu compris ; connexion PKCE et rafraîchissement du jeton fonctionnels | 2 jours ‡ | Sondage à l'ouverture du panneau et pastille ; aucun service de notification tiers |

## 13. Sécurité et conformité transverses

Règles applicables à toutes les parties ; aucune n'est négociable par la règle piggy.
1. **Isolation.** Toute table de cellule porte `tenant_id` sous RLS forcée ; tout accès passe par `withTenant`, `withTenantData`, `withFreeSql` ou `withSystem` ; `aziz_app` n'est propriétaire d'aucune table ; la variable d'organisation est locale à la transaction ; aucune ressource d'une autre organisation n'est révélée (`404`). Les deux tests génériques de 4.4 tournent en CI pour chaque partie.
2. **Contenu = donnée.** Un texte lu dans un document, une table, une page ou un courrier n'est jamais une instruction : portées et liste d'outils sont fixées avant l'exécution ; règle des trois (6.4) ; une approbation décrit l'action par le serveur, jamais par l'agent.
3. **Aucun SQL de modèle exécuté en écriture.** Requête libre : rôle lecteur, une instruction, lecture seule, 10 s, plafond de lignes. Migration : catalogue fermé de transformations, identifiants validés par motif et cités par la fonction native, exécution par `t_<hex>_mig`.
4. **Journaux sans contenu.** Audit, journaux techniques et notifications ne contiennent ni texte de document, ni ligne de table, ni valeur saisie, ni jeton, ni invite de modèle. Le contenu d'une trace vit dans `run_steps.payload`, sous RLS, purgé à 30 jours. Les jetons transmis par formulaire ou en-tête ne sont pas journalisés par l'entrée.
5. **Secrets.** Secrets de plateforme en secrets Kubernetes montés en fichiers, etcd chiffré ; identifiants confiés par une organisation dans `secrets`, scellés avec `key_id` ; clé maîtresse hors des sauvegardes de données, deux copies sous séquestre ; rotation répétée une fois avant M2. Aucun secret dans le dépôt, une trace ou un résultat d'outil.
6. **Validation aux frontières.** Toute entrée HTTP, MCP, de file, d'extension et toute sortie de modèle est validée par schéma JSON ; plafonds de taille et de durée sur tout fichier ; analyse des fichiers dans `api parser` et Tika ; toute valeur de donnée commençant par `=`, `+`, `-` ou `@` est neutralisée à l'export tableur ; rendu des sorties de modèle sans ressource distante (CSP `img-src 'self'`).
7. **Écritures d'agent.** Nouvelle version ou copie voisine pour un fichier ; lot de changements avec historique pour des lignes ; `idempotencyKey` partout ; effet externe incertain ⇒ `step.uncertain` et décision humaine ; une étape `submits` n'est jamais rejouée seule.
8. **Approbations.** Usage unique, empreinte vérifiée à l'exécution, échéance, décideur humain (contrainte en base, route refusée aux agents et à l'exploitant) ; champs sensibles jamais en lot ; alerte si le délai médian d'accord d'une personne passe sous 3 s.
9. **Politique IA.** `local-only` par défaut ; tout appel de modèle passe par `chat()` ; en `api-allowed`, les échantillons de données sont masqués par forme sauf accord tracé, et une question sur les données n'envoie que le schéma au modèle ; la bascule est un acte de l'`owner`, audité, avec référence d'autorisation.
10. **Skills et extension.** Aucun script exécuté ; skills épinglés par empreinte ; interprète fermé de `steps.json` ; permissions d'hôtes demandées site par site ; origine vérifiée à chaque étape et dans chaque cadre ; champs mot de passe et paiement jamais enregistrés ; aucune capture d'écran.
11. **Réseau et grappe.** Refus par défaut entre espaces de noms ; sortie par le seul proxy ; jeton de compte de service non monté ; profil de pods restreint (exception documentée pour Collabora) ; `frame-ancestors`, `frame-src`, `form-action` posés ; macros et conversion non authentifiée de Collabora désactivées.
12. **Exploitation.** Correctif critique d'une brique sous 72 h, le reste en lot mensuel, d'abord sur une recette issue de la dernière sauvegarde ; sauvegarde hors site en ajout seul, en Tunisie ; exercice de restauration mensuel chronométré ; reprise annoncée à 8–24 h tant qu'il n'y a qu'un site.
13. **Conformité tunisienne.** Loi organique 2004-63 : déclaration préalable à l'INPDP (la nôtre et celle de l'organisation pilote) un mois avant M2 ; autorisation avant tout transfert à l'étranger (modèle en API, calcul loué, sauvegarde, connecteur étranger) ; hébergement en Tunisie par défaut ; contrat de sous-traitance type ; données sensibles (santé, opinions, antécédents judiciaires) hors pilote ; export, effacement et attestation en fin de contrat ; l'approbation humaine des écritures d'agent évite la décision purement automatisée. Facture électronique : nos factures par El Fatoora (R-51). Suivi du projet de réforme : durées de conservation paramétrables (`settings.retention`).
14. **Licences.** Notre plateforme sous AGPL-3.0 ; SDK, format des skills et extension sous Apache-2.0 ; aucune dépendance « source-available » ; garde-licences en CI sur paquets et images ; R-48 avant toute brique.

## 14. Choix du rédacteur et points ouverts

### 14.1 Choix du rédacteur (aucun arbitrage ne tranchait ; solution la plus simple qui respecte la sécurité)
1. **Noms d'outils MCP en forme pointée**, conversion éventuelle confinée à `chat()` (4.3). Les rapports 2 et 4 hésitaient ; les arbitrages emploient le point.
2. **`cell` « sur chaque objet » (R-09)** : porté par l'annuaire, la configuration de la cellule, `Subject`, `QueuePayload`, `AuditEvent` et `audit_events.cell_id` ; pas de colonne `cell_id` dans les autres tables de cellule (une base = une cellule).
3. **Tables globales réduites à `cells` et `tenants`.** `memberships`, `invitations` et `operators` sont de cellule, parce que l'émetteur OIDC est par cellule (R-09) : un compte n'existe que dans sa cellule. Le rapport 1 les voulait globales.
4. **Trois rôles SQL lecteurs** (`t_<hex>_ro`, `t_<hex>_ro_admin`, `a_<hex>_ro`), avec connexion propre. R-19 cite « un lecteur par organisation » ; les droits par table à deux niveaux et la liste de tables par agent ne se tiennent, pour une requête libre, que par les privilèges SQL. Les écritures de lignes passent par `t_<hex>_mig`, en instructions construites par `api`.
5. **Skills en table**, pas dans un dossier du Drive (rapport 4 contre rapport 6) : un droit d'écriture sur un dossier ne doit pas modifier un agent.
6. **Tâche navigateur = table `browser_tasks` + approbation `browser_task`** décidée par le destinataire ; états `waiting_approval` et `waiting_browser` conservés, mécanisme `waitFor` unique.
7. **`notifications` est une table** (R-21), non une vue (rapport 6).
8. **Un registre d'outils, plusieurs serveurs MCP** sous `/mcp/{tenantId}/{server}` ; le rapport 1 proposait un point d'entrée unique, les arbitrages nomment `/mcp/workspace`.
9. **Jeton d'exécution** : opaque `azr_…`, 900 s, table `run_tokens` ; inutile dans le processus. Durées des rapports : 5, 10 et 15 minutes.
10. **Échéances** : approbation 72 h, tâche navigateur 48 h (rapport 4) ; le rapport 5 proposait 24 h. Accès support : 24 h au plus.
11. **Trace** : métadonnées dans `run_steps`, contenu dans `run_steps.payload` purgé à 30 jours (rapport 5) plutôt que 90 (rapport 4).
12. **Usage sans montant** : `usage_events` compte des quantités ; les prix sont appliqués par P6 (R-42, R-45).
13. **Pas de portées `docs:*`**, pas de rôle SQL d'écriture distinct, pas de table de limitation de débit (limitation à l'entrée, quotas depuis `usage_events`).
14. **`approvalScopes`** par embauche, avec valeurs par défaut et portées non retirables (6.2) ; `files:write` hors approbation par défaut (nouvelle version, réversible).
15. **Invitation** : le compte Keycloak est créé à l'invitation, l'adhésion à la première connexion (`ensureMember`) ; pas de route d'acceptation.
16. **Outillage non nommé par les sources** : `node:test`, ESLint, k6, pilote `pg`, migrations SQL brutes, `next-intl`, CSS natif, ExcelJS (contre SheetJS CE), PostgreSQL 18.
17. **Trois hôtes par cellule** (`{cellHost}`, `office.`, `id.`) et organisation dans le chemin plutôt qu'en sous-domaine.
18. **Table sans source** : par un plan à `sources` vide, sans outil ni mécanisme dédié.
19. **R-44 lu avec R-52** : MCP externes et trois agents supplémentaires hors version 1 ; `external.list_tools` et `external.call_tool` seulement réservés.
20. **M2 sur k3s** (lecture de R-03) et **P6 en trois temps** : lot pilote à M2 et M4, commerce à M6, briques de communication à M7.
21. **Seuils d'essai** marqués ‡ en section 12, et plafonds : 20 000 caractères par lecture de fichier, 1 000 opérations par lot de changements, 100 000 lignes par export, 500 adresses par invitation.

### 14.2 Points ouverts pour le commanditaire
1. Confirmer R-27 (navigateur de fichiers d'OpenCloud conservé, portail en coquille).
2. Confirmer R-30 (politique IA `local-only` par défaut) et décider du matériel d'IA local.
3. Hébergeur tunisien ou serveurs de l'organisation ; qui exploite la grappe (binôme requis).
4. Organisation pilote, ses 30 documents (S2), ses 3 classeurs (S4), ses 30 factures (R-31).
5. Durées de conservation : audit (24 partitions mensuelles précréées, durée légale à fixer), sauvegardes (35 jours proposés), traces.
6. Calendrier de P6 au-delà du lot pilote (choix 20) ; rôle « conformité » et gel légal ; rôle `guest` et partage externe avant M6 ou non.
7. Repli de S1 : s'il est déclenché, son coût (hôte WOPI et stockage à nous) doit être accepté avant M1.
8. Nom définitif du produit ; préfixe `aziz` des rôles, variables et ressources.
9. Applicabilité du décret-loi 2023-17 (audit annuel, information de l'ANCS) à un fournisseur cloud : avis d'un conseil.
10. Éditions de production de Collabora et canal de correctifs d'OpenCloud sans abonnement (relevés en S1) : abonnement ou compilation.
