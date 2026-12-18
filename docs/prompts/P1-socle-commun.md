# P1 — Chapitre A — Cadre, architecture et modèle

Ce chapitre dit ce que la partie P1 (socle commun) construit, où chaque fichier se pose, et quelles données elle possède. Le chapitre B fixe les contrats (routes, outils, files), le chapitre C les tâches, le chapitre D la sécurité et la recette. Un nom écrit ici (table, colonne, fichier, type, variable) s'emploie tel quel dans les trois autres chapitres. Repères de règle : `N-xx` (A.2) ; repères de décision : `DR-xx` (A.9).

## A.1 Mission, livrables, frontières

### A.1.1 Mission
Tu construis le socle sur lequel les cinq autres parties posent leur code : le dépôt et sa CI, l'accès à la base avec l'isolation entre organisations, l'identité, les organisations et leurs membres, les droits, le journal d'audit, la file de tâches, les exécutions avec attente externe, les approbations, les notifications, les déclencheurs, l'idempotence, le scellement des secrets, le comptage d'usage, le registre d'outils avec `callTool()` et la façade MCP, le modèle d'erreur, la coquille du portail et la pile Compose de développement. Tu n'écris aucun outil métier : tu fournis les portes par lesquelles les autres passent, et les tests génériques qui échouent si l'une d'elles est contournée.

Trois faits cadrent chaque décision de code :
1. La production tourne sur Kubernetes, en cellules, avec N répliques de chaque processus (R-03, R-08). Rien de ce que tu écris ne garde d'état en mémoire entre deux requêtes.
2. La cible est de 500 000 comptes par ajout de machines (R-04). Les règles d'échelle de R-09 s'appliquent dès la première table.
3. Les parties P2, P3, P4 et P6 consomment tes signatures dès M1. Une signature livrée ne change plus ; on ajoute, on ne modifie pas.

### A.1.2 Ce que P1 livre, par jalon
| Jalon | Livré par P1 | Preuve |
|---|---|---|
| M0 | Monorepo pnpm, `tsconfig.base.json`, ESLint, garde-licences, CI à trois étages, pile Compose (Caddy, PostgreSQL, Keycloak, OpenCloud, Collabora, Tika, faux SMTP), realm `aziz` et `apply-realm.ts`, `packages/shared` (types de A.5.4) ; appui à l'essai S1 | `pnpm ci:1` vert ; `docker compose up` : les trois hôtes répondent en TLS |
| M1 | Rôles SQL et migrations ; `withTenant`, `withTenantData`, `withFreeSql`, `withSystem` ; test générique d'isolation ; `verifyToken`, `resolveSubject` ; `provisionTenant` lancé par le script d'exploitation ; `authorize()` ; audit partitionné ; file pg-boss ; exécutions, étapes, attente ; approbations (lister, décider) ; notifications et pastille ; idempotence ; secrets ; table `usage_events` ; registre et `callTool()` ; coquille du portail FR/AR/EN avec boîte d'approbations | Fil rouge J0 à J4 sur Compose ; test générique des routes vert |
| M2 | Invitations par courriel, import d'adresses (500 au plus), retrait, changement de rôle, MFA, réglages, lecture et export CSV de l'audit, table `operators` et routes de l'exploitant, accès support, sondes, arrêt sur `SIGTERM`, provisionnement en `202`, images `api` et `portal`, page de l'exploitant | 40 comptes invités ; deux répliques `web` et deux `worker` sans double effet |
| M3 | Flux des changements de fichiers : file `files.poll_changes`, table `file_watch_state` | Nouvelle version détectée en 60 s au plus (seuil de S6) |
| M4 | Déclencheurs planifiés et sur nouveau fichier ; courriel de notification ; lots d'approbation ; mesure de fatigue ; comptage d'usage et quotas ; jetons d'exécution et façade MCP | Agent lancé à 6 h sans humain connecté ; alerte si délai médian d'accord inférieur à 3 s |
| M5 | Rien | — |
| M6 | Lecture d'usage pour la facturation (`GET {T}/usage` lu par P6) ; export et suppression d'une organisation | Organisation exportée puis effacée, audit conservé |
| E1 | Reprise d'une exécution après la mort d'une réplique ; migrations compatibles N-1 | Réplique tuée pendant `run.step` : aucune action en double |
| E2 | Annuaire servi par `GET /api/v1/directory/{slug}` ; provisionnement en masse à débit limité | 1 000 organisations provisionnées par la file |
| E3 | Affectation d'une organisation à une cellule à la création ; procédure de déplacement (document) | Création dans la cellule `active` la moins remplie |
| M7 | Documentation d'installation de développement et de contribution | Un tiers installe la pile Compose avec le seul document |

### A.1.3 Ce que P1 ne livre pas
- Aucun outil MCP métier : `files.*`, `sheet.*`, `doc.*` (P2), `data.*` (P3), `skills.*`, `browser.*` (P4), `mail.*` (P6). P1 livre le registre, pas d'entrée dans le registre hors tests.
- Aucun appel à OpenCloud, à Collabora, à Tika ni à un modèle d'IA écrit par P1 : le client OpenCloud unique, `chat()` et l'extraction sont à P2.
- Aucune règle de droits sur les fichiers : OpenCloud les juge (R-18). `authorize()` ne juge que nos objets et les portées des agents.
- Aucun manifeste Kubernetes, aucune politique réseau, aucune limitation de débit, aucune sauvegarde : P5. P1 livre les deux images et ce que les manifestes attendent d'elles (sondes, journaux, arrêt propre, configuration validée).
- Aucune boucle d'agent : `runAgent` est à P4. P1 livre `runs`, `run_steps`, la file `run.step` et l'attente externe.
- Aucun schéma de données d'organisation : `createDataSchema` est à P3 ; P1 l'appelle depuis `ensureDataSchema` et note le résultat.
- Aucune console d'administration complète, aucun abonnement, aucun paiement : P6.

### A.1.4 Frontières avec les cinq autres parties
| Avec | P1 fournit | L'autre partie fournit | Règle de frontière |
|---|---|---|---|
| P2 | Portes de base, `append()`, `registerTool`, `callTool`, `startRun`, `requestApproval`, `recordUsage`, `getSettings`, `seal`/`open`, coquille du portail, file `files.poll_changes` et table `file_watch_state` | Client OpenCloud unique, étape de provisionnement `opencloud_space`, lecture des changements d'un espace, gestionnaires `index.file` et `audit.import_opencloud`, pages `files/`, `chat()`, format du fichier `AZIZ_AI_ENDPOINTS_FILE` | P1 n'importe jamais `services/api/src/files/` ni `src/ai/` hors de `src/modules.ts` et de `platform/provisioning/steps.ts` |
| P3 | `withTenantData`, `withFreeSql`, `ensureDataSchema`, approbations de genre `migration` et `change_set`, exécutions de genre `import`, `plan`, `dry_run`, `migration` | `createDataSchema`, `dropDataSchema`, `dataReaderLogin`, `syncAgentDataRole`, rôles `t_<hex>_mig`, `t_<hex>_ro`, `t_<hex>_ro_admin`, `a_<hex>_ro` et leurs mots de passe scellés, pages `data/` | P1 ne crée ni schéma `t_<hex>` ni rôle de données ; P3 n'ouvre aucune connexion hors des portes de P1 |
| P4 | Tables `grants` et `triggers` (DDL, RLS), `subjectForRun`, `mintRunToken`, file `run.step`, `waitFor`, `resumeRun`, planification de `agent.trigger`, routes d'approbation et de notification lues par l'extension | `runAgent`, tables `agent_hires`, `skills`, `browser_tasks`, `browser_recordings`, gestionnaires `run.step` et `agent.trigger`, routes des embauches et des déclencheurs, extension, pages `agents/` | P4 écrit les lignes de `grants` et de `triggers` par `withTenant` ; P1 lit `agent_hires` (colonnes en A.5.6) et n'y écrit jamais : au retrait d'un membre, la suspension de ses embauches est faite par le crochet `memberRemoved` de l'étape de P4 |
| P5 | Images, sondes `/healthz` et `/readyz`, journaux JSON, arrêt sur `SIGTERM`, liste des variables (A.7), commande `migrate` | Manifestes, entrée HAProxy, limitation de débit, PgBouncer, création des rôles `aziz_owner`, `aziz_app`, `aziz_prov` en grappe, montage des secrets, sauvegarde, supervision, export hors site de l'ancre d'audit | Un test de sécurité qui dépend de l'entrée ne tourne pas sur Compose |
| P6 | Mécanisme d'étapes de provisionnement, `GET {T}/usage`, champ `settings.quotas`, pages `admin/` de base | Un `kind` de `tenant_resources` par brique, les familles de portées réservées, la console complète sous `admin/` | P6 n'ajoute aucune exception aux règles N-01 à N-22 |

Dossiers réservés à P1 (nul autre n'y écrit, sauf mention) : `services/api/src/platform/`, `services/api/src/{main,web,worker,migrate}.ts`, `services/api/test/`, `packages/shared/src/` (exception : chaque partie y possède le fichier de ses propres types, A.4.2), `apps/portal/{app/auth,app/bff,lib,components/ui,components/shell}`, `apps/portal/app/[locale]/t/[tenantId]/{inbox,admin}` (P6 ajoute des pages sous `admin/` à partir de M2), `apps/portal/app/[locale]/operator/`, `infra/compose/`, `infra/keycloak/`, `infra/images/{api,portal}/`, `scripts/`, `.github/workflows/ci.yml`. Fichiers partagés, où chaque partie n'ajoute que ses propres lignes : `services/api/src/modules.ts` (son module), `services/api/src/config.ts` (ses variables), `apps/portal/messages/{fr,ar,en}.json` (ses clés), `scripts/licenses-allowlist.json` (ses exceptions).

### A.1.5 Vocabulaire imposé
| Terme | Sens | Nom de code |
|---|---|---|
| Organisation | Client isolé : une entreprise ou une administration | `tenant`, `TenantId` |
| Cellule | Ensemble complet (base, identité, fichiers, éditeur, `api`, portail) pour un nombre borné de comptes | `cell`, `CellId` |
| Annuaire | Seul état global : organisation → cellule | tables `cells`, `tenants` |
| Compte | Identité humaine dans le Keycloak d'une cellule | `UserId` |
| Membre | Compte rattaché à une organisation avec un rôle | `memberships` |
| Invitation | Demande de rattachement envoyée par courriel | `invitations` |
| Rôle | `owner`, `admin`, `member`, `guest` | `Role` |
| Exploitant | Personne de l'équipe plateforme, hors organisation | `operator` |
| Sujet | Qui agit : membre, agent, exploitant ou système | `Subject` |
| Portée | Droit d'un agent, de forme `domaine:verbe` | `Scope` |
| Référence de ressource | Désignation unique d'un objet | `ResourceRef` |
| Octroi | Ressource précise confiée à un agent | `grants` |
| Exécution | Travail de fond suivi en base | `runs`, `RunId` |
| Étape | Unité d'une exécution : appel de modèle, appel d'outil ou attente | `run_steps` |
| Attente externe | Suspension d'une exécution jusqu'à une approbation ou une tâche navigateur | `waitFor()` |
| Approbation | Accord humain, à usage unique, lié à l'empreinte exacte d'une action | `approvals` |
| Notification | Message adressé à un membre | `notifications` |
| Déclencheur | Règle qui démarre une exécution d'agent | `triggers` |
| Outil | Fonction enregistrée, appelable par `callTool()` et par MCP | `registerTool()` |
| Serveur MCP | Groupe d'outils sous `/mcp/{tenantId}/{server}` | `workspace`, `data`, `agents`, `browser`, `mail` |
| Puits externe | Outil dont l'effet sort de l'organisation | `sink: 'external'` |
| Empreinte | SHA-256 hexadécimal d'un contenu canonique | suffixe `_digest` |
| Usage | Quantité consommée (jetons, étapes, minutes) | `usage_events` |

Mots interdits dans le code, les commentaires, les messages et les textes d'interface : « client » pour une organisation (dire organisation ; « client OIDC » et « client MCP » restent permis), « utilisateur » seul (dire compte, membre ou sujet), « job » (dire exécution, ou tâche de file pour pg-boss), « changeset » en français (dire lot de changements), « tâche » seul pour l'extension (dire tâche navigateur).

## A.2 Règles non négociables, rendues concrètes pour P1

Aucune de ces règles ne se simplifie au nom de la règle piggy. Chacune a un test qui échoue si elle est enfreinte (chapitre D).

**Isolation**
- **N-01.** Toute table de cellule liée à une organisation porte `tenant_id uuid NOT NULL` en tête de clé primaire, `ENABLE` et `FORCE ROW LEVEL SECURITY`, et la politique `tenant_isolation` (A.5.3). Une table sans ces trois éléments fait échouer `services/api/test/isolation.test.ts`, qui lit le catalogue PostgreSQL et non une liste écrite à la main.
- **N-02.** `aziz_app` n'est propriétaire d'aucune table, n'a ni `BYPASSRLS` ni `SUPERUSER`. Le propriétaire est `aziz_owner`, utilisé par la seule commande `migrate`.
- **N-03.** Quatre portes d'accès à la base, et elles seules : `withTenant`, `withTenantData`, `withFreeSql`, `withSystem`. Tout import de `pg` ou de `platform/db/tx.ts` hors de `services/api/src/platform/db/` et de `platform/auth/` est refusé par ESLint (`no-restricted-imports`).
- **N-04.** Les variables `app.tenant_id` et `app.user_id` sont posées par `set_config(nom, valeur, true)` : locales à la transaction. `SET` de session, `LISTEN`, verrou consultatif de session et instruction préparée nommée sont interdits (PgBouncer en mode transaction). Un verrou consultatif se prend par `pg_advisory_xact_lock`.
- **N-05.** L'organisation d'une requête vient du `{tenantId}` de l'adresse, jamais du jeton ni du corps. Elle est confrontée à `memberships`. Une ressource d'une autre organisation répond `404` (`forbidden.cross_tenant`), jamais `403`. `services/api/test/routes-cross-tenant.test.ts` rejoue chaque route enregistrée avec un jeton d'une autre organisation.
- **N-06.** Base globale et base de cellule ne sont jamais jointes ni liées par clé étrangère. `globalDb` n'est lue que par la route d'annuaire, le provisionnement et les routes de l'exploitant.
- **N-07.** Aucun état en mémoire entre deux requêtes ou deux tâches : ni session, ni compteur, ni quota, ni verrou, ni minuterie (`setInterval` interdit hors arrêt propre). Sont permis en mémoire, car reconstruits au démarrage : la configuration, les clés publiques de l'émetteur OIDC, les clés maîtresses, le registre d'outils, le résultat de `/readyz` pendant 5 s.

**Identité et droits**
- **N-08.** `verifyToken` contrôle la signature, l'algorithme (`RS256` ou `ES256`, jamais `none` ni `HS*`), l'émetteur de la cellule (`https://id.{cellHost}/realms/aziz`), l'audience (`api`) et l'expiration. Un rejet produit `auth.token_rejected` dans l'audit, sans le jeton.
- **N-09.** Rôles et adhésions vivent dans `memberships`, jamais dans un groupe ni une revendication Keycloak. `mfa` vient de la revendication `acr` ; une route marquée MFA appelée sans `mfa` rend `auth.mfa_required`.
- **N-10.** `authorize()` est une fonction pure et synchrone de `packages/shared` : aucune lecture de base, aucun appel réseau. Sa table de règles est la matrice A.3.7. Toute route et tout outil l'appellent avant l'effet.
- **N-11.** Un rôle ne s'accorde jamais au-dessus de celui de l'appelant (`admin` ne nomme pas un `owner`) ; le dernier `owner` d'une organisation ne peut être ni retiré ni rétrogradé.
- **N-12.** Une approbation est décidée par un humain désigné : contrainte en base (`decided_by` non nul hors `pending` et `expired`), route refusée à tout sujet `agent`, `operator` ou `system` (`forbidden.agent_cannot_approve`). Elle est liée à `args_digest`, à usage unique (`consumed_at`), à échéance.

**Traces**
- **N-13.** `append(tx, event)` s'exécute dans la transaction de l'effet. Pour un effet hors base (Keycloak, OpenCloud, courriel) : un événement `pending` validé avant l'appel, puis l'issue. `audit_events` n'accepte de `aziz_app` que `INSERT` et `SELECT`.
- **N-14.** `detail` d'un événement d'audit ne porte que les clés autorisées pour son action (chapitre B), en nombres, booléens ou chaînes de 200 caractères au plus, 2 048 octets au total. `append()` refuse toute autre clé avec `validation.invalid`.
- **N-15.** Journaux techniques en JSON sur la sortie standard, avec `requestId`, `tenantId`, `runId`. Jamais de corps de requête, de valeur de paramètre, d'en-tête `Authorization` ou `Cookie`, de jeton, d'adresse de courriel, de texte de document, de ligne de table, d'invite de modèle. Le contenu d'une trace vit dans `run_steps.payload`, sous RLS, purgé selon `settings.retention.stepPayloadDays`.
- **N-16.** Un secret confié par une organisation n'existe en clair que dans la mémoire du processus qui l'utilise : scellé par `seal()` dans `secrets`, jamais dans un journal, une trace, un résultat d'outil, une réponse HTTP. Le processus `parser` n'a pas les clés maîtresses.

**Frontières de confiance**
- **N-17.** Toute entrée HTTP, MCP, de file et toute charge utile lue en base de type JSON est validée par schéma JSON avant usage ; tout schéma d'objet porte `additionalProperties: false`. Corps HTTP de 1 Mo au plus.
- **N-18.** Tout outil d'écriture exige `idempotencyKey` ; `callTool()` suit l'ordre en huit temps de A.3.5 sans en sauter un.
- **N-19.** Tout changement de schéma reste compatible avec la version N-1 du code : ajouter une colonne nullable ou à valeur par défaut, basculer le code, retirer plus tard. Jamais de renommage ni de suppression dans la même livraison que le code qui cesse de s'en servir.

**Méthode**
- **N-20.** Test d'abord : le test est écrit, lancé, il échoue avec le message prévu, puis le code est écrit. Un commit par tâche. Un test par comportement qui compte (isolation, droits, argent, perte de données, idempotence) ; aucun seuil de couverture.
- **N-21.** Règle piggy pour tout le reste. Échelle à descendre, arrêt au premier barreau qui tient : (1) cela doit-il exister maintenant ? (2) déjà dans le dépôt ? (3) la bibliothèque standard de Node ? (4) une fonction native de PostgreSQL, de HTML ou de CSS (contrainte, RLS, `<dialog>`, propriétés logiques) ? (5) une dépendance déjà installée ? (6) une ligne ? (7) sinon le minimum qui marche. Pas d'interface à une seule implémentation, pas de variable de configuration pour une valeur fixe, pas de dossier créé avant la tâche qui s'en sert. Toute simplification volontaire porte `// piggy: <limite> ; <voie de montée>`. Coupes actées pour P1 : pas de Redis, pas de coffre de secrets, pas de bus d'événements, pas de WebSocket, pas de table de partages, pas de table de limitation de débit, pas de boucle HTTP de `api` vers elle-même, pas d'ORM, pas de bibliothèque de composants.
- **N-22.** FR, AR, EN partout. Aucune chaîne visible en dur : tout texte du portail est une clé de `messages/{fr,ar,en}.json`, présente dans les trois fichiers (un test compare les jeux de clés). `api` ne traduit rien : elle rend `messageKey`. La langue est le premier segment de l'adresse du portail (`/{locale}/…`) ; `<html lang dir>` vaut `rtl` pour `ar`. CSS à propriétés logiques seulement (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start`) : `left`, `right`, `margin-left`, `padding-right` sont refusés par un contrôle de la CI sur les fichiers `.css`. Dates et nombres par `Intl`, chiffres latins dans les trois langues (identifiants, montants et dates restent comparables aux documents sources).

## A.3 Architecture de P1

### A.3.1 Assemblé et écrit
| Assemblé, non modifié | Usage par P1 | Écrit par P1 | Rôle |
|---|---|---|---|
| PostgreSQL 18 | Base de cellule `aziz_cell`, base globale `aziz_global`, schéma `pgboss` | `services/api` (socle) | Une image, quatre commandes : `web`, `worker`, `parser`, `migrate` |
| Keycloak | Realm `aziz` : comptes, MFA, clés publiques, envoi du courriel d'invitation | `packages/shared` | Types, schémas JSON, `authorize()`, codes d'erreur |
| pg-boss | File dans PostgreSQL, planification, clé d'unicité | `apps/portal` (coquille) | Session, relais vers `api`, navigation, langue, boîte d'approbations, pages membres, réglages, audit, exploitant |
| Caddy | Entrée de la pile Compose : TLS interne, routage par chemin | `infra/compose`, `infra/keycloak`, `infra/images/{api,portal}` | Pile de développement, realm rejouable, images |
| Serveur SMTP (faux serveur en développement) | Courriels d'invitation (par Keycloak) et de notification (par `api worker`) | `scripts/`, `.github/workflows/ci.yml` | Garde-licences, script d'exploitation, CI |
| OpenCloud, Collabora, Tika | Présents dans la pile Compose ; jamais appelés par le code de P1 | | |

### A.3.2 Schéma
```
 Navigateur ──cookie __Host-aziz_session──► portail Next.js ×N
   │                                          ├─ /auth/*  : code + PKCE avec Keycloak, session en cookie chiffré
   │                                          ├─ /bff/*   : relais vers api, ajoute Authorization: Bearer
   │                                          └─ /{locale}/t/{tenantId}/… : coquille, inbox, admin
   │  extension Chrome (P4) ──Bearer──┐
   ▼                                  ▼
 entrée (Caddy | HAProxy) ── /api/*, /mcp/* ──► api web ×N (Fastify)
                                                  │ garde : verifyToken → resolveSubject → authorize
                                                  │ withTenant : effet + append() + enqueue() en UNE transaction
                                                  ▼
        PostgreSQL ─ aziz_cell (RLS forcée) ─ aziz_global (annuaire) ─ schéma pgboss
                                                  ▲
 api worker ×N ── handle() : sujet reconstruit depuis la charge utile ── files avec secrets
 api parser ×N ── data.import, index.file ── sans clé maîtresse
 api migrate (tâche unique) ── rôle aziz_owner, verrou consultatif, partitions d'audit
 Keycloak ◄── clés publiques (web) ; création de comptes par le compte de service du client api (worker)
 SMTP ◄── notify.email (worker)        OpenCloud ◄── par le seul client de P2
```

### A.3.3 Les quatre commandes de `api`
`node dist/main.js <commande>` ; une image, `infra/images/api/Dockerfile`. La commande est le premier argument, pas une variable.
| Commande | Rôle | Files consommées | Clés maîtresses | Réseau sortant |
|---|---|---|---|---|
| `web` | Routes `/api/*`, `/mcp/*`, sondes | aucune (elle met en file, ne consomme pas) | oui | PostgreSQL, Keycloak ; OpenCloud par le code de P2 |
| `worker` | Tâches de fond avec secrets, planification | `provision.tenant`, `files.poll_changes`, `audit.import_opencloud`, `audit.anchor`, `data.plan`, `data.dry_run`, `data.apply`, `run.step`, `agent.trigger`, `approval.expire`, `notify.email`, `browser.compile_recording`, `purge.daily`, `import.files` | oui | PostgreSQL, Keycloak, SMTP, OpenCloud, proxy de sortie |
| `parser` | Analyse de fichiers hostiles | `data.import`, `index.file` | non | PostgreSQL, OpenCloud, Tika |
| `migrate` | Applique les migrations des deux bases, puis s'arrête | aucune | non | PostgreSQL (connexion directe, rôle `aziz_owner`) |

`worker` et `parser` écoutent aussi sur `AZIZ_HTTP_PORT`, pour les seules sondes. Sur Compose, `worker` consomme en plus les files de `parser` (`AZIZ_QUEUE_WORKER_TAKES_PARSER=true`). Files dont P1 écrit le gestionnaire : `provision.tenant`, `files.poll_changes`, `audit.anchor`, `approval.expire`, `notify.email`, `purge.daily` ; P1 planifie et met en file `agent.trigger` et `run.step`, dont les gestionnaires sont à P4. Les autres files sont déclarées par P1 (liste fermée, `platform/queue/queues.ts`) et servies par leur partie.

Arrêt : à `SIGTERM`, `/readyz` passe à `503`, `web` cesse d'accepter des connexions et finit les requêtes en cours, `worker` et `parser` cessent de prendre des tâches et finissent celles en cours ; au bout de `AZIZ_API_SHUTDOWN_GRACE_SECONDS`, sortie avec le code 0. Une tâche interrompue est rendue à la file par pg-boss à l'échéance de son délai et reprise par une autre réplique.

### A.3.4 Chaîne d'une requête HTTP
1. `web.ts` pose `requestId` (en-tête `X-Request-Id` repris s'il a la forme d'un UUID, sinon `newId()`) et ouvre le contexte de requête (`platform/auth/context.ts`, `AsyncLocalStorage`) : `{ requestId, tenantId?, runId?, via }`. Le journal et `subjectForRun` le lisent.
2. Garde (`platform/auth/guard.ts`), d'après la configuration déclarée par la route (`config: { right, mfa, operator }`) : `verifyToken(bearer, 'api')` → `resolveSubject(principal, tenantId)` → état de l'organisation → rôle minimal par `authorize()` → MFA.
3. Validation du chemin, de la requête et du corps par le schéma JSON de la route.
4. Gestionnaire : contrôles propres à la ressource, puis `withTenant(subject, tx => …)` : l'effet, `append(tx, event)` et les `enqueue(tx, …)` dans la même transaction.
5. Erreur : toute exception devient un `ApiError` (`packages/shared/src/errors.ts`) ; une exception inconnue devient `internal` avec `details.requestId`, sa pile va au journal, jamais dans la réponse.

Une route s'enregistre par un greffon Fastify exporté par son module et listé dans `src/modules.ts`. Le crochet `onRoute` de `web.ts` tient le catalogue des routes dont se sert le test générique : une route sans `config.right` fait échouer le démarrage.

### A.3.5 Ordre imposé dans `callTool()`
`callTool(subject, name, args, ctx)` est le seul chemin vers un outil, pour la boucle (appel direct, en processus) comme pour la façade `POST /mcp/{tenantId}/{server}`.
1. Outil connu du registre, et servi par le serveur demandé ; sinon `not_found`.
2. `args` validé par `inputSchema` ; sinon `validation.invalid`.
3. `authorize(subject, action, resource, ctx)` : portée, octroi, rôle ; un refus écrit `tool.denied`.
4. `idempotency_keys` (outil d'écriture) : même clé et même empreinte d'arguments ⇒ résultat enregistré ; même clé et autre empreinte ⇒ `conflict.idempotency_mismatch`.
5. Approbation : requise si `approval: 'always'`, ou `by_scope` avec une portée de l'outil dans `approvalScopes`, ou règle des trois (étape 7). Sans `ctx.approvalId` : `requestApproval()` puis résultat `pending_approval`. Avec `ctx.approvalId` : statut `approved`, `args_digest` identique, non consommée, non échue ; puis `consumed_at` est posé.
6. Exécution du gestionnaire de l'outil.
7. Teintes : si l'outil déclare `private` ou `untrusted`, `runs.taint_private` ou `runs.taint_untrusted` passe à vrai et n'en redescend jamais ; une exécution enfant hérite de son parent. Un outil `sink: 'external'` appelé par une exécution qui porte les deux drapeaux exige une approbation, quelles que soient ses `approvalScopes`.
8. `append()` de `tool.called` dans la transaction de l'effet en base. Effet externe : événement `pending` avant, issue après ; issue inconnue ⇒ `idempotency_keys.status = 'uncertain'` et erreur `step.uncertain`.

### A.3.6 Exécution, attente, reprise
```
 startRun(tx, …)  ──►  runs: queued  ──►  enqueue(tx, <file du genre>, { tenantId, cell, runId, … })
        worker : handle(file, fn) → sujet system de la tâche → runs: running (posé par handle) → fn(subject, payload) ; fn appelle subjectForRun(runId)
        étape : une ligne run_steps par appel de modèle, d'outil ou attente (unicité tenant_id + key)
        outil soumis à approbation → requestApproval(tx, …) + waitFor(tx, runId, { kind: 'approval', … })
                                    → runs: waiting_approval ; la tâche de file se termine ; rien ne reste en mémoire
        humain : décision sur l'approbation → resumeRun(tx, runId, résultat) → runs: queued → remise en file
        worker (n'importe quelle réplique) : relit runs et run_steps, rejoue l'appel avec ctx.approvalId
        fin : runs: done | failed | stopped_budget | stopped_expired | cancelled ; jeton d'exécution révoqué ; notification
```
Chaque genre d'exécution a sa file : `provision` → `provision.tenant` ; `index` → `index.file` ; `import` → `data.import` ; `plan` → `data.plan` ; `dry_run` → `data.dry_run` ; `migration` → `data.apply` ; `assistant` et `agent` → `run.step` ; `recording` → `browser.compile_recording` ; `file_import` → `import.files`. `startRun` n'écrit que la ligne `runs` et l'événement `run.started` ; l'appelant met lui-même sa tâche en file, dans la même transaction. `resumeRun` remet en file sur la file du genre, avec la charge utile minimale `{ tenantId, cell, runId }` : le gestionnaire relit tout l'état en base.

### A.3.7 Matrice de `authorize()` (lignes jugées par P1)
✔ autorisé · ✖ refusé · A approbation obligatoire · MFA exigée où indiqué. Les lignes sur les données, les agents et les skills sont dans la même table de règles et décrites par P3 et P4 ; P1 écrit la fonction et toutes les lignes de la matrice du référentiel (6.3).
| Action | `owner` | `admin` | `member` | `guest` | Agent | Exploitant |
|---|---|---|---|---|---|---|
| Inviter, retirer un membre, changer un rôle (jamais au-dessus du sien) | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Lire et modifier les réglages | ✔ MFA | ✔ MFA | ✖ | ✖ | ✖ | ✖ |
| Changer la politique IA | ✔ MFA | ✖ | ✖ | ✖ | ✖ | ✖ |
| Lire l'audit, l'usage | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ sauf `support_access` |
| Décider une approbation | ✔ | ✔ | ✔ si désigné | ✖ | ✖ jamais | ✖ jamais |
| Voir une exécution et sa trace | ✔ | ✔ | les siennes | ✖ | ✖ | ✖ sauf `support_access` |
| Lancer, annuler une exécution d'agent | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ |
| Lire et marquer ses notifications | ✔ | ✔ | ✔ | ✖ | ✖ | ✖ |
| Créer, suspendre, supprimer une organisation | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ MFA |
| Demander l'export de l'organisation | ✔ MFA | ✖ | ✖ | ✖ | ✖ | ✖ |
| Accorder un accès support | ✔ | ✖ | ✖ | ✖ | ✖ | le demande |

Équivalence rôle → portées, pour un humain qui appelle un outil : `owner` et `admin` → toutes les portées ; `member` → `files:read`, `files:write`, `data:read`, `data:write`, `web:read`, `web:write`, `mail:read`, `mail:write` ; `guest` → `files:read`. Droits effectifs d'un agent = ses portées ∩ ses octrois ∩ ce qu'OpenCloud accorde à son compte. `authorize()` rend `Decision` : `allow`, `reason` (`'ok'` ou un code de la liste fermée : `forbidden.cross_tenant`, `forbidden.role`, `forbidden.scope`, `forbidden.grant`, `forbidden.policy`, `forbidden.agent_inactive`, `forbidden.agent_cannot_approve`, `auth.mfa_required`, `approval.required`) et `needsApproval`.

### A.3.8 Provisionnement d'une organisation
1. Demande. À M1 : `scripts/provision-tenant.ts` appelle `provisionTenant()` en processus. À partir de M2 : `POST /api/v1/tenants` par un exploitant.
2. `provisionTenant` écrit `tenants` dans la base globale (`status = 'provisioning'`, `cell_id` = `AZIZ_CELL_ID` jusqu'à E3), puis, dans la base de cellule et en une transaction `withSystem('provision')` : la ligne `tenant_settings` (réglages par défaut de A.7.3, `status = 'provisioning'`), l'événement `tenant.created`, une exécution de genre `provision` (`input.params.op = 'create'`, `dedupeKey = 'provision:<tenantId>:create'`), la tâche `provision.tenant` à clé d'unicité `<tenantId>:create`. Réponse immédiate : `{ tenantId, runId }`. Aucun appel externe à ce stade.
3. La tâche de file déroule les étapes dans l'ordre de `platform/provisioning/steps.ts`. Chaque étape est idempotente, cherche avant de créer, et tient sa ligne `tenant_resources (tenant_id, kind)` : `pending` → `ready` ou `failed`. Étapes de la version 1 : `opencloud_space` (écrite par P2 : espace portant l'identifiant de l'organisation), invitation de l'`owner` (invitation `pending` de rôle `owner`, traitée comme en A.3.9, sans ligne `tenant_resources`), `builtin_skills` (écrite par P4, à partir de M2). Une étape est un `ProvisionStep` (type et règles au chapitre B, B.6.2) : `ensure`, `remove`, et quatre crochets facultatifs, `memberAdded` et `memberRemoved` (arrivée, changement de rôle, retrait d'un membre), `settingsChanged` (réglages modifiés) et `changes` (changements de fichiers d'un espace). Étapes paresseuses, hors de la tâche : `data_schema` et `data_roles`, créées au premier usage du Data Studio par `ensureDataSchema(tenantId)`, qui appelle `createDataSchema` (P3) sous verrou consultatif de transaction.
4. Toutes les étapes non paresseuses `ready` : `tenants.status` et `tenant_settings.status` passent à `active`, l'événement `tenant.provisioned` est écrit, l'exécution passe à `done`.
5. Échec d'une étape : la tâche est rejouée par pg-boss (3 fois, délai croissant) ; au-delà, l'exécution passe à `failed`, l'organisation reste `provisioning`, et la même demande rejouée remet la tâche en file sans rien dupliquer.
6. La même file sert la suppression (`op = 'delete'`, `deprovisionTenant`) et l'export (`op = 'export'`), à M6. La suppression déroule les étapes en ordre inverse, puis efface les lignes de l'organisation dans toutes les tables de cellule, sauf `audit_events`, la ligne `tenant_settings` (statut `deleted`) et l'exécution de suppression.

### A.3.9 Invitation et première connexion
1. `POST {T}/invitations` écrit une ligne `invitations` par adresse (`pending`, échéance à 7 jours), dans une transaction, et met en file une tâche `notify.email` par invitation, à clé d'unicité `invite:<invitationId>`. La route n'appelle pas Keycloak.
2. La tâche crée le compte Keycloak s'il n'existe pas (compte de service du client `api`, droit limité à la gestion des comptes), note `kc_user_id`, puis demande à Keycloak d'envoyer le courriel d'actions requises : mot de passe, vérification de l'adresse, et second facteur pour `owner` et `admin`. Paramètres exacts de cet appel d'administration (durée de validité de 7 jours, adresse de retour `https://{cellHost}/{locale}`) : à confirmer à l'installation du realm, à M0 ; repli : durée par défaut de Keycloak et bouton « Renvoyer l'invitation ».
3. Première connexion : le portail appelle `GET /api/v1/me`. Pour chaque invitation `pending` non échue dont `kc_user_id` vaut le `sub` du jeton, `ensureMember(tenantId, userId)` passe l'invitation à `accepted`, crée la ligne `memberships` avec le rôle de l'invitation, écrit `member.joined`, notifie `owner` et `admin`, puis appelle le crochet `memberAdded` de chaque étape : P2 ajoute le compte à l'espace OpenCloud (échec toléré : `memberships.oc_user_id` reste nul, l'appel suivant de `GET /api/v1/me` réessaie). Il n'y a pas de route d'acceptation.
4. Retrait (`DELETE {T}/members/{userId}`), dans cet ordre, pour que l'accès aux fichiers tombe avant la réponse : événement `member.removed` d'issue `pending` ; crochet `memberRemoved` de chaque étape (P2 retire le compte de l'espace OpenCloud, P4 passe à `suspended` les embauches dont il est le mandant) ; puis `memberships.status = 'removed'` et l'issue. Les exécutions en cours s'arrêtent à leur prochaine étape par `subjectForRun` (`forbidden.agent_inactive`). Le compte Keycloak reste : il peut appartenir à une autre organisation de la cellule.

### A.3.10 Session du portail et relais vers `api`
- `api` n'accepte aucun cookie : une seule preuve d'identité, `Authorization: Bearer`. Elle n'a donc aucune défense CSRF à écrire.
- Le portail est le client OIDC confidentiel `portal`. `/auth/login` lance le parcours code + PKCE (`acr_values=mfa` quand une montée en MFA est demandée) ; `/auth/callback` échange le code, pose le cookie ; `/auth/logout` l'efface et ferme la session Keycloak.
- Cookie `__Host-aziz_session` : `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, sans `Domain` (il n'est donc envoyé ni à `office.{cellHost}` ni à `id.{cellHost}`). Contenu : `{ accessToken, refreshToken, expiresAt, sub }`, chiffré en JWE (`dir`, `A256GCM`) avec la clé de `AZIZ_PORTAL_SESSION_KEY_FILE`, la même sur toutes les répliques. `HttpOnly` est indispensable : l'interface d'OpenCloud partage l'origine. Taille à mesurer à M0 avec un jeton du realm ; au-delà de 3 800 octets : jetons allégés dans le realm (aucune revendication de rôle ni de groupe), puis découpage en deux cookies.
- Rafraîchissement : fait par le portail, côté serveur, 60 s avant l'échéance du jeton d'accès. Le realm garde `revokeRefreshToken = false` : deux répliques qui rafraîchissent en même temps réussissent toutes deux (DR-07).
- Le code serveur du portail (composants serveur, actions serveur) appelle `api` par `lib/api.ts`, à l'adresse interne `AZIZ_PORTAL_API_URL`. Le code du navigateur passe par `/bff/<chemin>` : le relais vérifie que l'en-tête `Origin` d'une requête autre que `GET` vaut `https://{cellHost}`, ajoute le jeton, transmet le corps et la réponse en flux (SSE compris), sans les lire. Seuls les chemins `/api/v1/…` sont relayés.
- Réponse `auth.mfa_required` : le portail renvoie vers `/auth/login?stepUp=1&returnTo=…`. Réponse `auth.token_expired` : un rafraîchissement, un rejeu, puis retour à la connexion.

### A.3.11 Flux des changements de fichiers et déclencheurs (M3, M4)
- `files.poll_changes` est une tâche planifiée par organisation `active` et par espace. Elle demande les changements de l'espace depuis `file_watch_state.cursor` au crochet `changes` de l'étape `opencloud_space` (P2), puis, dans une seule transaction : met en file `index.file` (P2) pour chaque fichier créé, modifié ou supprimé, avec `{ file: ResourceRef, change: 'created' | 'updated' | 'deleted' }` ; met en file `agent.trigger` (P4) pour chaque fichier créé ou modifié et chaque déclencheur `file_change` actif dont le dossier le contient, avec en plus `triggerId` ; avance le curseur. Sondage ou événements, et forme du curseur : à confirmer par l'essai S6 ; repli : sondage par date de modification, `cursor` = date ISO du dernier changement vu.
- Un déclencheur `schedule` est planifié par `schedule('agent.trigger', cron, tz, payload, key)` avec `key = <triggerId>`. Création, modification et suppression d'un déclencheur resynchronisent la planification dans la transaction de l'écriture, par `syncTriggerSchedule` (`platform/triggers/triggers.ts`), que les routes de P4 appellent ; `purge.daily` rapproche chaque nuit les planifications de la table. Aucune minuterie dans un processus.
- Clé d'unicité d'un déclenchement sur fichier : `<agentId>:<fileId>:<versionId>` (elle devient le `dedupeKey` de l'exécution, posé par P4).

### A.3.12 Dépendances entre modules de `platform/`
```
 db ◄─ auth ◄─ tenants, members, settings
 db ◄─ audit ◄─ (tous)            db ◄─ secrets ◄─ settings, db/with-free-sql
 db ◄─ queue ◄─ runs ◄─ approvals ◄─ mcp          queue ◄─ notifications, triggers, provisioning
 db ◄─ usage ◄─ mcp               db ◄─ idempotency ◄─ mcp
 packages/shared ◄─ (tous) ; packages/shared n'importe rien de services/api ni de Node (il tourne aussi dans le portail et l'extension)
```
Un module n'importe un autre module que par son fichier `index.ts`. Aucun cycle : `audit` et `db` n'importent aucun autre module de `platform/`.

## A.4 Arborescence exacte

Un dossier ou un fichier est créé par la première tâche qui en a besoin (N-21) ; le jalon est indiqué quand ce n'est pas M0 ou M1. Chaque fichier `x.ts` de `services/api/src/platform/` et de `packages/shared/src/` a son test unitaire `x.test.ts` à côté de lui, sauf les fichiers `index.ts`, `rows.ts` et `routes.ts` ; un test qui a besoin de PostgreSQL va dans `<module>/test/<objet>.int.test.ts`. Les tests ne sont pas relistés ci-dessous, sauf les tests transverses. Chaque dossier de module de `platform/` a un `index.ts`, seul fichier que les autres modules importent ; il n'est relisté que s'il porte autre chose.

### A.4.1 Racine, CI, scripts
```
aziz/
├── package.json                  # scripts : lint, typecheck, test, licenses, ci:1, ci:2, ci:3
├── pnpm-workspace.yaml           # apps/*, services/*, packages/*
├── pnpm-lock.yaml                # verrou gelé en CI ; relecteur obligatoire sur ce fichier
├── .npmrc                        # ignore-scripts=true, engine-strict=true
├── .nvmrc                        # version LTS de Node, figée à M0
├── tsconfig.base.json            # strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, module NodeNext, cible ES2023
├── eslint.config.js              # no-restricted-imports (N-03), setInterval et console.log interdits dans services/api/src
├── .gitignore                    # node_modules, dist, .next, infra/compose/secrets/, .env
├── CONTRIBUTING.md               # M7 : règles de test, de commit, de revue
├── .github/workflows/ci.yml      # trois étages : (1) typecheck, lint, tests unitaires, licences ; (2) intégration ; (3) fil rouge
├── scripts/
│   ├── check-licenses.ts         # paquets (pnpm licenses list --json) et images (étiquettes) contre la liste blanche ; code 1 si inconnu
│   ├── licenses-allowlist.json   # licences admises et exceptions nommées (paquet, version, motif)
│   ├── check-css-logical.ts      # refuse left, right, margin-left, padding-right… dans apps/portal/**/*.css (N-22)
│   └── provision-tenant.ts       # script d'exploitation de M1 : appelle provisionTenant() en processus, affiche tenantId et runId
├── tests/e2e/
│   ├── playwright.config.ts      # base https://aziz.localhost, autorité TLS locale de Caddy, un projet par langue (fr, ar)
│   ├── helpers.ts                # connexion par Keycloak, lecture du faux serveur SMTP, attente d'une exécution
│   └── j0-organisation.spec.ts   # jour J0 du fil rouge : organisation provisionnée, trois comptes connectés, coquille en FR et en AR
└── docs/ops/
    ├── installation-dev.md       # M7 : installer la pile Compose depuis zéro
    └── deplacement-organisation.md   # E3 : procédure de déplacement d'une organisation entre cellules
```
Les jours J1 à J5 du fil rouge sont ajoutés dans `tests/e2e/` par P2 (`j1`, `j2`), P3 (`j3`) et P4 (`j4`, `j5`), sur le même fichier de configuration.

### A.4.2 `packages/shared` (paquet `@aziz/shared`)
Aucun import de Node, aucun accès réseau : le paquet tourne dans `api`, dans le portail et dans l'extension.
```
packages/shared/
├── package.json  tsconfig.json
└── src/
    ├── index.ts                  # seul point d'import ; réexporte tout
    ├── ids.ts                    # Brand, identifiants typés, Digest, Locale ; isUuid(), hexOf() (UUID sans tirets, 32 hexa)
    ├── subject.ts                # Role, Via, Grant, Subject, Principal, ActorRef ; actorOf(subject): ActorRef
    ├── scopes.ts                 # Scope (liste fermée), scopesForRole(role): Scope[]
    ├── resource-ref.ts           # ResourceType, ResourceSub, ResourceRef
    ├── errors.ts                 # table code → { statut HTTP, rejouable } (liste fermée), ApiError, classe AzizError, toApiError()
    ├── authz.ts                  # Action, AuthzContext, Decision, authorize() et sa table de règles
    ├── tools.ts                  # ToolResult, ToolCallContext, ToolSpec
    ├── audit.ts                  # AuditOutcome, AuditEvent
    ├── runs.ts                   # RunKind, RunStatus, RunTrigger, Budget, RunCost, StepKind, StepOutcome, WaitSpec, QueuePayload
    ├── approvals.ts              # ApprovalKind, ApprovalStatus, ApprovalRequest, ApprovalDecision
    ├── notifications.ts          # NotificationType, NotificationChannel, TriggerKind, UsageKind
    ├── settings.ts               # AiPolicy, TenantSettings
    ├── canonical-json.ts         # canonicalJson(value): string — clés triées, sans espace, nombres normalisés ; base de toute empreinte
    └── schemas/
        ├── defs.ts               # définitions communes : uuid, slug, email, locale, role, isoDate, cursor, limit, actorRef, resourceRef, apiError
        ├── tenant-settings.ts    # TenantSettings complet (lecture) et forme de la mise à jour partielle
        ├── approval.ts           # ApprovalRequest, ApprovalDecision
        ├── queue.ts              # QueuePayload et charges utiles des files servies par P1
        └── audit-detail.ts       # par action d'audit : clés de detail autorisées
```
Exception à la réserve de dossier : P2 y crée `files.ts` et `ai.ts`, P3 `data.ts` et `schemas/migration-plan.ts`, P4 `agents.ts`, chacun avec les déclarations de sa partie ; ils ajoutent une ligne à `index.ts` et ne touchent à aucun autre fichier.

### A.4.3 `services/api` : commandes et socle
```
services/api/
├── package.json  tsconfig.json
├── src/
│   ├── main.ts                   # premier argument ∈ web | worker | parser | migrate ; loadConfig() ; lance la commande ; code de sortie
│   ├── config.ts                 # loadConfig(): Config — schéma des variables (A.7.1), lecture des fichiers de secrets ; arrêt si incomplet
│   ├── modules.ts                # liste des modules (ApiModule, A.5.4) ; chaque partie y ajoute une ligne
│   ├── web.ts                    # Fastify : requestId, contexte, garde, validateur, gestionnaire d'erreurs, journal, sondes, greffons, catalogue des routes
│   ├── worker.ts                 # démarre pg-boss ; branche les gestionnaires selon la commande ; planifie les tâches système ; arrêt sur SIGTERM
│   ├── migrate.ts                # verrou consultatif ; migrations/global puis migrations/cell ; partitions d'audit ; amorce du premier exploitant
│   └── platform/
│       ├── index.ts              # le module « platform » : greffon des routes de P1, gestionnaires des files de P1
│       ├── db/
│       │   ├── index.ts          # exporte les quatre portes, globalDb, cellDb, newId, Tx, Db
│       │   ├── pool.ts           # globalDb et cellDb() : deux Pool du pilote pg, taille AZIZ_DB_POOL_MAX
│       │   ├── tx.ts             # interne : BEGIN, set_config('app.*', …, true), COMMIT ou ROLLBACK ; transaction courante du contexte ; import restreint (N-03)
│       │   ├── with-tenant.ts    # withTenant : rôle aziz_app, variables app.* du sujet, RLS
│       │   ├── with-tenant-data.ts   # withTenantData : SET LOCAL ROLE t_<hex>_mig, search_path, délais par mode
│       │   ├── with-free-sql.ts  # withFreeSql : rôle et secret par dataReaderLogin (P3), connexion hors pool, une instruction, lecture seule
│       │   ├── with-system.ts    # withSystem : SET LOCAL ROLE aziz_prov, motif pris dans une liste fermée, ligne de journal
│       │   ├── ids.ts            # newId() : UUID v7 (RFC 9562) avec node:crypto
│       │   └── rows.ts           # types des lignes (A.5.5) ; conversion snake_case → camelCase en un seul point
│       ├── auth/
│       │   ├── context.ts        # contexte de requête ou de tâche (AsyncLocalStorage) : requestId, tenantId, runId, via
│       │   ├── jwks.ts           # clés publiques de l'émetteur : chargement au démarrage, rechargement sur kid inconnu (une fois par minute au plus)
│       │   ├── verify-token.ts   # verifyToken : 'api' → jeton OIDC seulement ; 'mcp' → jeton d'exécution azr_… ou jeton OIDC
│       │   ├── resolve-subject.ts    # resolveSubject : adhésion active → sujet user ; exploitant ; accès support
│       │   ├── subject-for-run.ts    # subjectForRun : sujet d'une exécution relu en base à chaque étape
│       │   ├── guard.ts          # crochet Fastify : jeton → sujet → état de l'organisation → rôle minimal → MFA
│       │   └── keycloak-admin.ts # compte de service du client api : chercher un compte par adresse, le créer, envoyer le courriel d'actions requises
│       ├── tenants/
│       │   ├── directory.ts      # lectures et écritures de la base globale (cells, tenants) ; écritures sous aziz_prov
│       │   ├── me.ts             # GET /api/v1/me : invitations en attente, adhésions par la politique self_read
│       │   └── routes.ts         # annuaire, /me, routes de l'exploitant (M2), export (M6)
│       ├── members/
│       │   ├── ensure-member.ts  # ensureMember
│       │   ├── members.ts        # M2 : liste, changement de rôle, retrait, plafond de rôle, dernier owner
│       │   ├── invitations.ts    # M2 : création par lot de 500, liste, révocation, expiration
│       │   └── routes.ts         # M2
│       ├── settings/
│       │   ├── settings.ts       # getSettings, setQuotas ; fusion partielle ; champs modifiables par rôle (A.7.3)
│       │   ├── defaults.ts       # réglages par défaut d'une organisation neuve
│       │   ├── endpoints.ts      # lit AZIZ_AI_ENDPOINTS_FILE (format de P2) : champs id, kind, models ; sert à valider settings.ai et à poser les défauts
│       │   └── routes.ts         # M2
│       ├── provisioning/
│       │   ├── provision-tenant.ts   # provisionTenant
│       │   ├── steps.ts          # liste ordonnée des étapes et de leurs crochets ; P2, P4, P6 y inscrivent la leur
│       │   ├── handler.ts        # file provision.tenant : op create | delete | export
│       │   ├── ensure-data-schema.ts # ensureDataSchema : verrou, appel de createDataSchema (P3), tenant_resources
│       │   ├── deprovision-tenant.ts # M6 : deprovisionTenant
│       │   └── export-tenant.ts  # M6 : assemble l'export selon le contrat de P5
│       ├── audit/
│       │   ├── append.ts         # append : clés de detail contrôlées, 2 048 octets, ligne sans organisation sous withSystem
│       │   ├── partitions.ts     # noms et bornes des partitions mensuelles ; appelé par migrate.ts
│       │   ├── anchor.ts         # file audit.anchor : empreinte du jour, ligne audit_anchors, ligne de journal ; envoi hors plateforme selon le contrat de P5
│       │   └── routes.ts         # M2 : lecture paginée et export CSV
│       ├── secrets/
│       │   ├── keys.ts           # charge les clés maîtresses de AZIZ_SECRETS_KEY_DIR ; absent sous la commande parser
│       │   ├── seal.ts           # seal, open : AES-256-GCM, données associées = tenant_id et purpose
│       │   └── rotate.ts         # M2 : rescelle avec la clé active, écrit secret.rotated
│       ├── queue/
│       │   ├── queues.ts         # liste fermée des 16 files : commande qui la sert, tentatives, délai d'expiration
│       │   ├── boss.ts           # instance pg-boss sur aziz_cell, schéma pgboss ; démarrage et arrêt
│       │   ├── enqueue.ts        # enqueue : dans la transaction de l'appelant, charge utile validée
│       │   ├── handle.ts         # handle : contexte, sujet reconstruit, organisation suspendue ignorée, journal
│       │   ├── schedule.ts       # schedule : planification à clé d'unicité
│       │   └── purge.ts          # file purge.daily : purges de P1, puis purge de chaque module, contrôle des partitions d'audit
│       ├── runs/
│       │   ├── start-run.ts      # startRun : ligne runs, dedupe_key, événement run.started
│       │   ├── steps.ts          # recordStep : unicité (tenant_id, key), coûts cumulés sur runs
│       │   ├── wait.ts           # waitFor, resumeRun
│       │   ├── finish.ts         # finishRun : statut final, révocation des jetons, notification, run.finished ou run.cancelled
│       │   └── routes.ts         # liste, détail, étape avec payload, annulation
│       ├── approvals/
│       │   ├── request-approval.ts   # requestApproval : args_digest calculé ici, notification approval.requested, tâche approval.expire
│       │   ├── decide.ts         # décision d'un humain désigné ; reprise de l'exécution
│       │   ├── expire.ts         # file approval.expire
│       │   ├── support-access.ts # M2 : demande et lecture d'un accès support en cours
│       │   ├── batch.ts          # M4 : décision par lot, refus si une ligne est sensible
│       │   ├── fatigue.ts        # M4 : accords par membre et par jour, délai médian ; calculés sur audit_events
│       │   └── routes.ts
│       ├── notifications/
│       │   ├── notify.ts         # notify : ligne notifications ; tâche notify.email si le canal email est demandé (M4)
│       │   ├── email.ts          # file notify.email : invitation (M2), notification (M4)
│       │   ├── email-texts.ts    # M4 : objet et corps FR, AR, EN des notifications à canal email
│       │   └── routes.ts         # liste avec unreadCount, marquage lu
│       ├── triggers/
│       │   ├── file-changes.ts   # M3 : file files.poll_changes, table file_watch_state
│       │   └── triggers.ts       # M4 : syncTriggerSchedule — planification de agent.trigger alignée sur la table triggers
│       ├── usage/
│       │   ├── record-usage.ts   # recordUsage
│       │   ├── quota.ts          # M4 : cumul du mois lu dans usage_events, quota.exceeded, notification quota.reached
│       │   └── routes.ts         # M4
│       ├── idempotency/
│       │   ├── digest.ts         # digestOf(value): Digest = SHA-256 de canonicalJson(value)
│       │   └── idempotency.ts    # ouverture, clôture, issue incertaine d'une clé
│       └── mcp/
│           ├── registry.ts       # registerTool ; refus d'un nom en double ou hors convention <domaine>.<verbe>_<objet>
│           ├── call-tool.ts      # callTool : les huit temps de A.3.5
│           ├── run-token.ts      # M4 : mintRunToken, vérification par empreinte, révocation
│           └── facade.ts         # M4 : POST /mcp/{tenantId}/{server}, sans état
├── migrations/
│   ├── global/
│   │   └── 202701040900__p1_directory.sql            # cells, tenants
│   └── cell/
│       ├── 202701040910__p1_tenants_members.sql      # tenant_settings, tenant_resources, memberships, invitations
│       ├── 202701040920__p1_audit.sql                # audit_events (partitionnée), audit_anchors
│       ├── 202701040930__p1_secrets_grants.sql       # secrets, grants
│       ├── 202701040940__p1_runs.sql                 # runs, run_steps
│       ├── 202701040950__p1_approvals_notifications.sql  # approvals, notifications
│       ├── 202701041000__p1_usage_idempotency.sql    # usage_events, idempotency_keys
│       ├── 202702150900__p1_operators.sql            # M2 : operators
│       ├── 202704190900__p1_file_watch_state.sql     # M3 : file_watch_state
│       ├── 202706140900__p1_triggers.sql             # M4 : triggers
│       └── 202706140910__p1_run_tokens.sql           # M4 : run_tokens
└── test/
    ├── helpers/
    │   ├── db.ts                 # base de test migrée, remise à zéro entre les fichiers de test
    │   ├── tenants.ts            # deux organisations A et B, un membre de chaque rôle dans chacune
    │   ├── tokens.ts             # jetons signés par une clé de test servie comme émetteur de la cellule
    │   └── app.ts                # instance Fastify complète, sans écoute réseau
    ├── isolation.test.ts         # générique : toute table portant tenant_id a FORCE RLS et tenant_isolation ; aziz_app n'est propriétaire de rien
    ├── routes-cross-tenant.test.ts   # générique : chaque route du catalogue, jeton d'une autre organisation → 404
    ├── two-replicas.test.ts      # M2 : deux web et deux worker sur la même base, aucune tâche exécutée deux fois
    └── resume-after-kill.test.ts # E1 : worker tué pendant une étape, reprise sans second effet
```
L'horodatage d'un fichier de migration ne sert qu'à l'ordre ; les noms ci-dessus sont imposés. `schema_migrations` n'a pas de fichier : `migrate.ts` la crée dans chacune des deux bases avant de lire les dossiers.

### A.4.4 `apps/portal` : coquille
Le nom du fichier d'interception des requêtes dépend de la version de Next.js figée à M0 : `middleware.ts`, ou `proxy.ts` si la version l'exige. Il est écrit ci-dessous `middleware.ts`.
```
apps/portal/
├── package.json  tsconfig.json  next.config.ts   # en-têtes de sécurité de développement ; ceux de production sont posés par l'entrée (P5)
├── middleware.ts                 # ajoute la langue manquante à l'adresse ; exige une session hors /auth ; rafraîchit le jeton
├── app/
│   ├── auth/
│   │   ├── login/route.ts        # lance code + PKCE ; paramètres stepUp et returnTo (chemin local seulement)
│   │   ├── callback/route.ts     # échange le code, vérifie state et nonce, pose le cookie
│   │   └── logout/route.ts       # efface le cookie, ferme la session Keycloak
│   ├── bff/[...path]/route.ts    # relais vers api pour le code du navigateur (A.3.10)
│   └── [locale]/
│       ├── layout.tsx            # <html lang dir>, fournisseur de messages, feuilles de style
│       ├── page.tsx              # choix de l'organisation d'après GET /api/v1/me ; redirection directe s'il n'y en a qu'une
│       ├── error.tsx             # état d'erreur : messageKey traduit, requestId affiché
│       ├── not-found.tsx
│       ├── operator/
│       │   ├── page.tsx          # M2 : organisations, formulaire de création, état du provisionnement, suspension, demande d'accès support
│       │   └── actions.ts        # M2 : actions serveur vers les routes de l'exploitant
│       └── t/[tenantId]/
│           ├── layout.tsx        # coquille : navigation selon le rôle, pastille, sélecteurs d'organisation et de langue
│           ├── page.tsx          # accueil : approbations en attente du membre, liens vers les cinq zones
│           ├── inbox/
│           │   ├── page.tsx      # deux listes : approbations à décider, notifications
│           │   ├── approvals/[approvalId]/page.tsx   # détail : résumé du serveur, arguments exacts, aperçu, décision
│           │   └── actions.ts    # décider, décider un lot (M4), marquer lu
│           └── admin/
│               ├── layout.tsx    # sous-navigation ; réservé à owner et admin
│               ├── members/page.tsx  members/actions.ts   # M2 : membres, invitations, import d'adresses, rôles, retrait
│               ├── settings/page.tsx settings/actions.ts  # M2 : langue, partage, origines de l'extension, échéances, conservation, politique IA
│               └── audit/page.tsx    # M2 : filtres, pagination, export CSV
├── components/
│   ├── ui/                       # composants maison, sans bibliothèque
│   │   ├── button.tsx  field.tsx  select.tsx  dialog.tsx  table.tsx  badge.tsx
│   │   ├── alert.tsx  spinner.tsx  empty-state.tsx  load-more.tsx
│   │   └── styles/tokens.css  styles/base.css    # variables de couleur et d'espace ; propriétés logiques seulement
│   └── shell/
│       ├── nav.tsx               # cinq entrées : files, data, agents, inbox, admin
│       ├── tenant-switcher.tsx  locale-switcher.tsx
│       ├── inbox-badge.tsx       # pastille : unreadCount, relu à chaque navigation et toutes les 60 s
│       └── error-message.tsx     # rend un ApiError : errors.<code>, action proposée (réessayer, se reconnecter, monter en MFA)
├── lib/
│   ├── config.ts                 # variables du portail (A.7.2), validées au démarrage
│   ├── oidc.ts                   # découverte, adresse d'autorisation, échange du code, rafraîchissement
│   ├── session.ts                # lecture et écriture du cookie chiffré
│   ├── api.ts                    # appel de api côté serveur : jeton, requestId, ApiError typé
│   ├── api-client.ts             # appel de /bff côté navigateur
│   └── i18n.ts                   # langues fr, ar, en ; langue par défaut fr ; sens d'écriture ; formats Intl
├── messages/fr.json  ar.json  en.json   # clés de P1 : shell.*, inbox.*, admin.*, operator.*, errors.*, notifications.*, approvals.summary.support_access
├── messages/messages.test.ts     # les trois fichiers ont exactement le même jeu de clés
└── e2e/
    ├── shell.spec.ts             # connexion, choix d'organisation, changement de langue, sens rtl en arabe
    ├── inbox.spec.ts             # approbation vue, décidée ; pastille mise à jour
    ├── members.spec.ts           # M2 : inviter, changer un rôle, retirer
    ├── settings.spec.ts          # M2 : modifier un réglage, montée en MFA
    └── audit.spec.ts             # M2 : filtrer, exporter
```
Les pages `files/`, `data/`, `agents/` et les dossiers `components/{files,data,agents}/` sont créés par P2, P3 et P4. La navigation de P1 pointe vers leurs adresses dès M1.

### A.4.5 `infra` (développement et images)
```
infra/
├── compose/
│   ├── docker-compose.yml        # caddy, postgres, keycloak, opencloud, collabora, tika, smtp, api-migrate, api-web, api-worker, portal
│   ├── Caddyfile                 # trois hôtes ; sur aziz.localhost : /api/*, /mcp/* → api-web ; préfixes d'OpenCloud → opencloud ; le reste → portal
│   ├── .env.example              # toutes les variables de A.7, valeurs de développement, aucun secret
│   ├── init-dev.sh               # crée infra/compose/secrets/ (mots de passe, clé de session, clé maîtresse), jamais commité
│   └── postgres/init.sql         # rôles aziz_owner, aziz_app, aziz_prov (A.5.1), bases aziz_cell, aziz_global, keycloak
├── keycloak/
│   ├── realm-aziz.json           # realm de départ : clients portal, extension, api, opencloud ; parcours de connexion avec second facteur
│   └── apply-realm.ts            # rejouable : clients, audiences, valeur acr, SMTP, durées de jeton, revokeRefreshToken, premier exploitant
└── images/
    ├── api/Dockerfile            # deux étapes ; base épinglée par empreinte ; compte non privilégié ; entrée node dist/main.js
    └── portal/Dockerfile         # sortie autonome de Next.js ; base épinglée ; compte non privilégié
```
Les préfixes d'OpenCloud écrits dans le `Caddyfile`, et l'absence de collision avec `/auth`, `/bff` et `/{locale}` : à confirmer par l'essai S1 ; en cas de collision, les deux chemins du portail prennent le préfixe `/_aziz/` (`/_aziz/auth`, `/_aziz/bff`).

Dans la pile Compose, les trois hôtes `aziz.localhost`, `office.aziz.localhost` et `id.aziz.localhost` sont des alias réseau du conteneur `caddy` : un conteneur qui appelle `https://id.aziz.localhost` atteint Caddy, pas sa propre boucle locale. L'autorité TLS locale de Caddy est montée dans `api-*`, `portal` et le lanceur Playwright (`NODE_EXTRA_CA_CERTS`).

### A.4.6 Format d'un module de `api`
Un module est un dossier de `services/api/src/` qui exporte un `ApiModule` (A.5.4) par son `index.ts`. `src/modules.ts` les liste ; `web.ts` enregistre leurs routes, `worker.ts` branche leurs gestionnaires de file selon la commande, les deux appellent `registerTools()` une fois au démarrage ; `purge.daily` appelle leur `purge` ; `withFreeSql` appelle le `dataReaderLogin` du module `data`. Ordre de la liste : `platform`, `files`, `ai`, `data`, `agents`, `browser`, `connectors`. C'est le seul point de `services/api/src/` où P1 importe le code d'une autre partie, avec `platform/provisioning/steps.ts`.

## A.5 Modèle de données

P1 possède 21 tables : 2 globales (`cells`, `tenants`), 3 de cellule sans organisation (`schema_migrations`, `operators`, `audit_anchors`), 16 de cellule par organisation. Aucune table de plateforme ne vit dans un schéma `t_<hex>`. Les tables du schéma `pgboss` appartiennent à pg-boss. Règles communes : `id uuid` en UUID v7 produit par `newId()` (aucune séquence, aucune valeur par défaut en base) ; dates en `timestamptz`, UTC ; JSON typé par un type de `@aziz/shared` et validé par schéma à l'écriture comme à la lecture ; aucune clé étrangère vers une autre organisation, ni entre les deux bases.

### A.5.1 Bases, rôles SQL, portes d'accès
| Rôle | Attributs | Créé par | Usage |
|---|---|---|---|
| `aziz_owner` | `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB` ; propriétaire des bases `aziz_cell` et `aziz_global` et de leurs objets | `infra/compose/postgres/init.sql` ; P5 en grappe | Commande `migrate` seulement |
| `aziz_app` | `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT` | idem | Rôle de connexion unique de `web`, `worker`, `parser` ; un seul pool PgBouncer |
| `aziz_prov` | `NOLOGIN NOSUPERUSER BYPASSRLS CREATEROLE NOCREATEDB` ; `CREATE` sur la base `aziz_cell` | idem | Pris par `SET LOCAL ROLE` dans `withSystem` et pour écrire l'annuaire |
| `t_<hex>_mig` | Sans connexion ; propriétaire des schémas `t_<hex>`, `t_<hex>_raw`, `t_<hex>_try`, `t_<hex>_arch` | P3 (`createDataSchema`, sous `withSystem`) | Pris par `SET LOCAL ROLE` dans `withTenantData` |
| `t_<hex>_ro`, `t_<hex>_ro_admin`, `a_<hex>_ro` | Avec connexion, `CONNECTION LIMIT` ; `SELECT` selon le référentiel (5.3) | P3 (`createDataSchema`, `syncAgentDataRole`) | Rôle de connexion de `withFreeSql` |

```sql
-- infra/compose/postgres/init.sql (P5 pose l'équivalent en grappe) ; les mots de passe viennent de fichiers, jamais du dépôt
CREATE ROLE aziz_owner LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;
CREATE ROLE aziz_prov  NOLOGIN NOSUPERUSER BYPASSRLS CREATEROLE NOCREATEDB;
CREATE ROLE aziz_app   LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT;
GRANT aziz_prov TO aziz_app WITH INHERIT FALSE, SET TRUE;      -- aziz_app n'hérite de rien ; il prend le rôle le temps d'une transaction
CREATE DATABASE aziz_cell OWNER aziz_owner;   CREATE DATABASE aziz_global OWNER aziz_owner;   CREATE DATABASE keycloak;
-- dans aziz_cell :
REVOKE ALL ON SCHEMA public FROM PUBLIC;   GRANT USAGE ON SCHEMA public TO aziz_app, aziz_prov;   GRANT CREATE ON DATABASE aziz_cell TO aziz_prov;
-- dans aziz_global :
REVOKE ALL ON SCHEMA public FROM PUBLIC;   GRANT USAGE ON SCHEMA public TO aziz_app, aziz_prov;
```
`<hex>` = UUID sans tirets de l'organisation (ou de l'agent pour `a_`), rendu par `hexOf()`. Un nom de schéma ou de rôle n'est jamais dérivé du slug ni d'une valeur saisie.

| Porte | Rôle SQL de la transaction | Variables et réglages posés (tous locaux à la transaction) | Refuse |
|---|---|---|---|
| `withTenant(subject, fn)` | `aziz_app` | `app.tenant_id` = organisation du sujet ; `app.user_id` = identifiant du membre, ou mandant de l'agent, sinon vide ; `app.actor_kind`, `app.actor_id`, `app.run_id` ; `statement_timeout` 15 s, `lock_timeout` 5 s | Un sujet sans organisation (`internal`) ; toute écriture sous accès support (transaction `READ ONLY`) |
| `withTenantData(subject, mode, fn)` | `t_<hex>_mig` | Les mêmes variables `app.*` ; `search_path = t_<hex>, pg_catalog` ; `read` : `READ ONLY`, 10 s ; `write` : 30 s ; `ddl` : pas de délai d'instruction (la tâche de file borne la durée) ; `lock_timeout` 5 s | Organisation sans schéma de données (`not_found`) |
| `withFreeSql(subject, sql, opts)` | Rôle lecteur, sur une connexion propre | `search_path = t_<hex>, pg_catalog` ; `READ ONLY` ; `statement_timeout = opts.timeoutMs` (10 000 au plus), doublé d'une minuterie côté `api` qui ferme la connexion | Plusieurs instructions ou écriture (`data.query_rejected`) ; délai (`data.query_timeout`) |
| `withSystem(reason, fn)` | `aziz_prov` | Aucune variable d'organisation ; `statement_timeout` 60 s | Un motif hors de la forme `^[a-z][a-z_.]{2,39}$` (nom de file ou mot court) ; tout emboîtement |

- `fn` reçoit un `Tx` (A.5.4). La transaction est validée si `fn` rend une valeur, annulée si elle lève. Aucun appel réseau (Keycloak, OpenCloud, SMTP, modèle) dans une transaction ouverte.
- Emboîtement. Une porte appelée alors qu'une transaction `withTenant` est déjà ouverte pour la même organisation la rejoint (la transaction courante est tenue dans le contexte `AsyncLocalStorage`) : `withTenant` rend la même transaction ; `withTenantData` prend `t_<hex>_mig` par `SET LOCAL ROLE` le temps de `fn`, puis revient à `aziz_app`, sans poser `READ ONLY`. C'est ainsi qu'une clé d'idempotence, une écriture de données et leur `append()` sont validés ensemble (N-13), et que le gestionnaire d'un outil rejoint la transaction de `callTool()`. Organisation différente, `withSystem` ou `withFreeSql` dans une transaction ouverte : erreur `internal`.
- Les variables `app.actor_kind`, `app.actor_id` et `app.run_id` servent au déclencheur d'historique des lignes de P3 ; P1 ne fait que les poser.
- `withSystem` écrit une ligne de journal technique `{ event: 'system_tx', reason, ms, ok }`. L'événement d'audit métier (`tenant.provisioned`, `secret.rotated`…) est ajouté par la fonction appelée, avec `actor = { kind: 'system', id: reason }`.
- `withFreeSql` ne choisit pas le rôle : elle demande à P3, par `dataReaderLogin(tx, subject)` (fournie par le module `data`, A.5.4), le rôle lecteur du sujet, l'identifiant du secret de son mot de passe et le schéma ; puis elle descelle le mot de passe par `open()`, ouvre une connexion à `AZIZ_DB_DIRECT_HOST` (hors PgBouncer) au nom de ce rôle, envoie `sql` par le protocole étendu, qui n'accepte qu'une instruction, lit par curseur et s'arrête à `opts.maxRows` (`truncated: true`). La connexion est fermée après chaque appel. Module `data` absent, ou organisation sans schéma de données : `not_found`. Le mot de passe n'existe en clair que le temps de l'ouverture de la connexion (DR-05).

Droits accordés par les fichiers de migration (toute absence vaut refus) :
| Table | `aziz_app` | `aziz_prov` |
|---|---|---|
| `cells`, `tenants` | `SELECT` | `SELECT, INSERT, UPDATE` |
| `schema_migrations` | `SELECT` | `SELECT` |
| `operators` | `SELECT (user_id, disabled_at)` | `SELECT, INSERT, UPDATE` |
| `audit_anchors` | aucun | `SELECT, INSERT, UPDATE (exported_at)` |
| `audit_events` | `INSERT, SELECT` | `INSERT, SELECT` |
| `tenant_settings` | `SELECT, UPDATE` | `SELECT, INSERT, UPDATE` |
| `memberships`, `invitations`, `grants`, `runs`, `run_steps`, `run_tokens`, `approvals`, `notifications`, `idempotency_keys` | `SELECT, INSERT, UPDATE` | `SELECT, INSERT, UPDATE, DELETE` |
| `tenant_resources`, `secrets`, `triggers`, `file_watch_state` | `SELECT, INSERT, UPDATE, DELETE` | `SELECT, INSERT, UPDATE, DELETE` |
| `usage_events` | `SELECT, INSERT` | `SELECT, INSERT, DELETE` |
| Schéma `pgboss` | `USAGE` et DML sur ses tables | `USAGE` et DML sur ses tables (mise en file sous `withSystem`) |

Personne n'a `UPDATE`, `DELETE` ni `TRUNCATE` sur `audit_events` : la conservation se fait par détachement de partition, sous `aziz_owner`. Aucun droit n'est accordé sur une partition : tout passe par la table mère, donc par sa politique. Les `DELETE` de `aziz_prov` servent à la purge quotidienne et à la suppression d'une organisation.

### A.5.2 Tables globales (base `aziz_global`)
```sql
-- migrations/global/202701040900__p1_directory.sql
CREATE TABLE cells (
  id           text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9]{0,15}$'),          -- CellId, ex. 'c1' ; sert aussi d'espace de noms aziz-<cellId>
  host         text NOT NULL UNIQUE,                                           -- {cellHost}
  oidc_issuer  text NOT NULL,                                                  -- https://id.{cellHost}/realms/aziz
  status       text NOT NULL CHECK (status IN ('active','full','draining')),
  max_accounts int  NOT NULL CHECK (max_accounts > 0),                         -- repère 5 000, fixé par mesure à E2
  created_at   timestamptz NOT NULL DEFAULT now());
CREATE TABLE tenants (                                                         -- annuaire organisation → cellule
  id         uuid PRIMARY KEY,                                                 -- TenantId, produit par newId()
  slug       text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),   -- alias ; jamais une clé
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  cell_id    text NOT NULL REFERENCES cells(id),
  region     text NOT NULL DEFAULT 'tn',
  status     text NOT NULL CHECK (status IN ('provisioning','active','suspended','deleting','deleted')),
  created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON cells, tenants TO aziz_app;
GRANT SELECT, INSERT, UPDATE ON cells, tenants TO aziz_prov;
```
La ligne `cells` de la cellule courante est posée par `migrate.ts` d'après `AZIZ_CELL_ID` et `AZIZ_CELL_HOST` (`status = 'active'`, `max_accounts = 5000`), sans effet si elle existe. Ces deux tables n'ont pas de RLS : elles ne portent pas `tenant_id` et ne contiennent que l'annuaire. Une ligne `tenants` n'est jamais supprimée : à la fin d'une suppression elle garde le statut `deleted`, et son slug n'est pas réutilisable.

### A.5.3 Tables de cellule (base `aziz_cell`)
Modèle appliqué par chaque fichier de migration à chacune de ses tables portant `tenant_id` (les seize de P1, et celles des autres parties) :
```sql
ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <t> FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON <t>
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
```
Hors de toute porte, `app.tenant_id` est vide : la comparaison vaut `NULL`, aucune ligne n'est lue ni écrite. Quatre politiques de lecture seule s'ajoutent, pour les deux moments où l'organisation n'est pas encore connue. Pour `GET /api/v1/me` : `self_read` sur `memberships` (référentiel), `self_read` sur `invitations` et `member_read` sur `tenant_settings` (DR-03). Pour la vérification d'un jeton d'exécution : `token_lookup` sur `run_tokens` (DR-04). Conséquence imposée : toute requête sur ces quatre tables écrit `tenant_id = $1` dans sa clause `WHERE`, même sous `withTenant`.

```sql
-- ============ Sans organisation ============
CREATE TABLE schema_migrations (                         -- créée par migrate.ts dans chaque base, avant la première migration
  name       text PRIMARY KEY,                           -- nom du fichier, ex. 202701040910__p1_tenants_members.sql
  applied_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON schema_migrations TO aziz_app, aziz_prov;     -- lue par /readyz

-- migrations/cell/202702150900__p1_operators.sql (M2)
CREATE TABLE operators (
  user_id     uuid PRIMARY KEY,                          -- sub du realm aziz de la cellule
  email       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz);                              -- non nul : le compte n'est plus exploitant
GRANT SELECT (user_id, disabled_at) ON operators TO aziz_app;   -- verifyToken calcule isOperator sans lire l'adresse
GRANT SELECT, INSERT, UPDATE ON operators TO aziz_prov;

-- ============ Par organisation — migrations/cell/202701040910__p1_tenants_members.sql ============
CREATE TABLE tenant_settings (                           -- une ligne par organisation de la cellule
  tenant_id  uuid PRIMARY KEY,
  slug       text NOT NULL,                              -- copie locale de tenants.slug
  name       text NOT NULL,                              -- copie locale de tenants.name
  status     text NOT NULL CHECK (status IN ('provisioning','active','suspended','deleting','deleted')),   -- copie locale ; lue par la garde
  locale     text NOT NULL CHECK (locale IN ('fr','ar','en')),      -- langue des courriels et langue proposée aux nouveaux membres
  ai_policy  text NOT NULL DEFAULT 'local-only' CHECK (ai_policy IN ('local-only','api-allowed')),
  settings   jsonb NOT NULL,                             -- TenantSettings (A.7.3)
  updated_by uuid,                                       -- UserId ; nul tant que seul le provisionnement a écrit
  updated_at timestamptz NOT NULL DEFAULT now());
CREATE POLICY member_read ON tenant_settings FOR SELECT USING (EXISTS (
  SELECT 1 FROM memberships m WHERE m.tenant_id = tenant_settings.tenant_id AND m.status = 'active'
    AND m.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid));

CREATE TABLE tenant_resources (                          -- état du provisionnement, étapes paresseuses comprises
  tenant_id   uuid NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('opencloud_space','data_schema','data_roles','builtin_skills')),   -- P6 ajoute un kind par brique, par migration
  external_id text,                                      -- identifiant chez la brique (espace OpenCloud, nom du schéma)
  status      text NOT NULL CHECK (status IN ('pending','ready','failed','deleted')),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, kind));

CREATE TABLE memberships (
  tenant_id    uuid NOT NULL,
  user_id      uuid NOT NULL,                            -- sub Keycloak
  role         text NOT NULL CHECK (role IN ('owner','admin','member','guest')),
  email        text NOT NULL,                            -- en minuscules ; jamais dans l'audit ni dans un journal
  display_name text,                                     -- revendication name, rafraîchie par GET /api/v1/me
  oc_user_id   text,                                     -- identifiant du compte dans OpenCloud ; nul tant que memberAdded n'a pas réussi
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  removed_at   timestamptz,
  PRIMARY KEY (tenant_id, user_id));
CREATE INDEX memberships_user ON memberships (user_id) WHERE status = 'active';
CREATE POLICY self_read ON memberships FOR SELECT
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

CREATE TABLE invitations (
  tenant_id    uuid NOT NULL,
  id           uuid NOT NULL,
  email        text NOT NULL,                            -- en minuscules
  role         text NOT NULL CHECK (role IN ('owner','admin','member','guest')),   -- 'owner' : par provisionTenant seulement
  kc_user_id   uuid,                                     -- compte Keycloak créé ou retrouvé par la tâche notify.email ; nul avant
  token_digest text NOT NULL CHECK (token_digest ~ '^[0-9a-f]{64}$'),   -- empreinte d'un jeton aléatoire de 32 octets ; le jeton en clair n'est jamais stocké
  status       text NOT NULL CHECK (status IN ('pending','accepted','revoked','expired')),
  invited_by   uuid NOT NULL,                            -- UserId ; pour l'invitation de l'owner : identifiant de l'exploitant
  expires_at   timestamptz NOT NULL,                     -- création + 7 jours
  accepted_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id));
CREATE UNIQUE INDEX invitations_pending ON invitations (tenant_id, lower(email)) WHERE status = 'pending';
CREATE INDEX invitations_kc_user ON invitations (kc_user_id) WHERE status = 'pending';
CREATE POLICY self_read ON invitations FOR SELECT
  USING (status = 'pending' AND kc_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- ============ migrations/cell/202701040920__p1_audit.sql ============
CREATE TABLE audit_events (                              -- ajout seul
  id           uuid NOT NULL,
  at           timestamptz NOT NULL DEFAULT now(),
  cell_id      text NOT NULL,
  tenant_id    uuid,                                     -- nul : événement sans organisation (jeton rejeté, acte de l'exploitant)
  actor_kind   text NOT NULL CHECK (actor_kind IN ('user','agent','operator','system')),
  actor_id     text NOT NULL,                            -- UserId, AgentId, ou motif du sujet système
  on_behalf_of uuid,                                     -- mandant, quand l'acteur est un agent
  via          text NOT NULL CHECK (via IN ('portal','api','mcp','extension','system','opencloud')),
  action       text NOT NULL CHECK (action ~ '^[a-z_]+\.[a-z_]+$'),
  outcome      text NOT NULL CHECK (outcome IN ('allowed','denied','approved','rejected','failed','pending')),
  resource     jsonb,                                    -- ResourceRef
  run_id       uuid,
  approval_id  uuid,
  request_id   text,
  detail       jsonb NOT NULL DEFAULT '{}' CHECK (pg_column_size(detail) <= 2048),
  PRIMARY KEY (at, id)) PARTITION BY RANGE (at);
CREATE INDEX audit_tenant_at     ON audit_events (tenant_id, at DESC);
CREATE INDEX audit_tenant_action ON audit_events (tenant_id, action, at DESC);
CREATE TABLE audit_events_2027_01 PARTITION OF audit_events FOR VALUES FROM ('2027-01-01 00:00+00') TO ('2027-02-01 00:00+00');
-- … une partition par mois, nommée audit_events_AAAA_MM : 24 à la création ; migrate.ts en garantit ensuite 24 d'avance à chaque exécution
GRANT INSERT, SELECT ON audit_events TO aziz_app, aziz_prov;

CREATE TABLE audit_anchors (                             -- empreinte quotidienne, exportée hors plateforme
  day         date PRIMARY KEY,                          -- jour UTC clos
  row_count   bigint NOT NULL,
  digest      text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
  exported_at timestamptz);                              -- nul tant que l'envoi n'a pas réussi
GRANT SELECT, INSERT ON audit_anchors TO aziz_prov;   GRANT UPDATE (exported_at) ON audit_anchors TO aziz_prov;
```
Une ligne d'audit sans organisation ne passe pas la politique : `append()` l'écrit sous `withSystem` (motif `token_rejected` pour un jeton rejeté), et seule `withSystem` la relit. Il n'y a pas de partition par défaut : une ligne hors de toute partition est une erreur, et l'action échoue avec elle.

L'empreinte du jour (`audit_anchors.digest`) couvre toutes les lignes du jour UTC, toutes organisations et lignes sans organisation comprises, dans l'ordre `(at, id)` ; sa formule exacte est celle de la tâche `audit.anchor` (chapitre B, B.3.4). Une ligne `audit_anchors` n'est jamais réécrite : un recalcul qui diffère est une alerte, pas une correction.

```sql
-- ============ migrations/cell/202701040930__p1_secrets_grants.sql ============
CREATE TABLE secrets (                                   -- identifiants confiés par une organisation, scellés
  tenant_id  uuid NOT NULL,
  id         uuid NOT NULL,                              -- SecretId
  purpose    text NOT NULL CHECK (purpose IN ('ai_api_key','agent_oc_token','data_role_password','mail_connection','import_source')),
  sealed     bytea NOT NULL,                             -- 0x01 ‖ nonce (12 octets) ‖ chiffré ‖ étiquette (16 octets) ; AES-256-GCM
  key_id     text NOT NULL CHECK (key_id ~ '^[a-z0-9-]{1,32}$'),   -- nom de la clé maîtresse ; données associées du chiffrement : tenant_id ‖ purpose
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz,
  PRIMARY KEY (tenant_id, id));

CREATE TABLE grants (                                    -- octrois d'un agent ; lignes écrites par P4 ; pour folder et file la vérité reste OpenCloud
  tenant_id     uuid NOT NULL,
  id            uuid NOT NULL,
  agent_id      uuid NOT NULL,                           -- AgentId = agent_hires.id
  resource_type text NOT NULL CHECK (resource_type IN ('folder','file','table','site')),
  resource_id   text NOT NULL,                           -- FileId, nom de table, ou origine https
  actions       text[] NOT NULL CHECK (actions <@ ARRAY['read','write','delete'] AND cardinality(actions) > 0),
  external_id   text,                                    -- identifiant du partage OpenCloud créé pour l'octroi
  created_by    uuid NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,                             -- non nul : l'octroi ne compte plus ; subjectForRun l'ignore
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, agent_id, resource_type, resource_id));

-- ============ migrations/cell/202701040940__p1_runs.sql ============
CREATE TABLE runs (
  tenant_id       uuid NOT NULL,
  id              uuid NOT NULL,                         -- RunId
  kind            text NOT NULL CHECK (kind IN ('provision','index','import','plan','dry_run','migration','assistant','agent','recording','file_import')),
  status          text NOT NULL CHECK (status IN ('queued','running','waiting_approval','waiting_browser','done','failed','stopped_budget','stopped_expired','cancelled')),
  actor_kind      text NOT NULL CHECK (actor_kind IN ('user','agent','operator','system')),
  actor_id        text NOT NULL,
  on_behalf_of    uuid,
  trigger         text NOT NULL CHECK (trigger IN ('user','schedule','file_change','agent','system')),
  trigger_id      uuid,                                  -- triggers.id quand trigger vaut schedule ou file_change
  agent_id        uuid,
  parent_run_id   uuid,                                  -- exécution mère : l'enfant hérite de ses teintes
  dedupe_key      text,                                  -- deux startRun de même clé rendent la même exécution
  input           jsonb NOT NULL,                        -- { refs: ResourceRef[], params? } ; jamais de contenu
  result          jsonb,                                 -- références, compteurs, codes ; jamais de contenu
  budget          jsonb,                                 -- Budget
  error_code      text,
  cost_steps      int    NOT NULL DEFAULT 0,
  cost_tokens_in  bigint NOT NULL DEFAULT 0,
  cost_tokens_out bigint NOT NULL DEFAULT 0,
  taint_private   boolean NOT NULL DEFAULT false,        -- ne repasse jamais à false
  taint_untrusted boolean NOT NULL DEFAULT false,        -- ne repasse jamais à false
  waiting_kind    text CHECK (waiting_kind IN ('approval','browser_task')),
  waiting_ref     uuid,                                  -- ApprovalId ou BrowserTaskId attendu
  waiting_until   timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  started_at      timestamptz,
  finished_at     timestamptz,
  PRIMARY KEY (tenant_id, id),
  CHECK ((status IN ('waiting_approval','waiting_browser')) = (waiting_kind IS NOT NULL)));
CREATE UNIQUE INDEX runs_dedupe ON runs (tenant_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX runs_agent  ON runs (tenant_id, agent_id, created_at DESC);
CREATE INDEX runs_status ON runs (tenant_id, status, created_at DESC);

CREATE TABLE run_steps (                                 -- trace ; payload est le seul champ de contenu
  tenant_id   uuid NOT NULL,
  run_id      uuid NOT NULL,
  seq         int  NOT NULL CHECK (seq >= 1),            -- ordre dans l'exécution
  kind        text NOT NULL CHECK (kind IN ('model','tool','wait')),
  key         text NOT NULL,                             -- clé d'idempotence de l'étape : <runId>:<seq>:<n° d'appel>
  tool        text,
  resource    jsonb,                                     -- ResourceRef
  outcome     text NOT NULL CHECK (outcome IN ('ok','error','pending_approval','uncertain','skipped')),
  error_code  text,
  approval_id uuid,
  duration_ms int,
  tokens_in   int,
  tokens_out  int,
  payload     jsonb,                                     -- réponse du modèle, arguments, résultat ; mis à NULL par la purge
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  PRIMARY KEY (tenant_id, run_id, seq),
  UNIQUE (tenant_id, key));
CREATE INDEX run_steps_purge ON run_steps (started_at) WHERE payload IS NOT NULL;

-- ============ migrations/cell/202701040950__p1_approvals_notifications.sql ============
CREATE TABLE approvals (
  tenant_id         uuid NOT NULL,
  id                uuid NOT NULL,                       -- ApprovalId
  kind              text NOT NULL CHECK (kind IN ('tool_call','change_set','migration','browser_task','support_access')),
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  requested_by_kind text NOT NULL CHECK (requested_by_kind IN ('user','agent','operator','system')),
  requested_by_id   text NOT NULL,
  run_id            uuid,                                -- exécution qui attend ; nul si la demande vient d'un humain
  step_key          text,
  tool              text,
  args              jsonb NOT NULL,                      -- arguments exacts de l'action ; rendus au seul approbateur désigné
  args_digest       text NOT NULL CHECK (args_digest ~ '^[0-9a-f]{64}$'),   -- digestOf(args), calculé par le serveur
  resource          jsonb NOT NULL,                      -- ResourceRef visée
  summary_key       text NOT NULL,                       -- clé i18n approvals.summary.<outil>
  summary_params    jsonb NOT NULL DEFAULT '{}',
  preview           jsonb,                               -- ResourceRef de l'aperçu (lot de changements, plan, tâche navigateur)
  is_sensitive      boolean NOT NULL DEFAULT false,      -- vrai : jamais décidable en lot
  batch_id          text,
  approver_user_ids uuid[] NOT NULL DEFAULT '{}',
  approver_role     text CHECK (approver_role IN ('owner','admin')),
  viewed_at         timestamptz,                         -- première ouverture par un approbateur ; base de latencyMs
  decided_by        uuid,                                -- toujours un UserId humain
  decided_at        timestamptz,
  selected_items    jsonb,
  reason            text CHECK (length(reason) <= 500),
  expires_at        timestamptz NOT NULL,
  consumed_at       timestamptz,                         -- posé par callTool() à l'exécution ; une seule fois
  idempotency_key   text NOT NULL,
  result            jsonb,                               -- ex. { grantedUntil } pour support_access
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  CHECK (status IN ('pending','expired') OR decided_by IS NOT NULL),
  CHECK (consumed_at IS NULL OR status = 'approved'),
  CHECK (approver_role IS NOT NULL OR cardinality(approver_user_ids) > 0));
CREATE INDEX approvals_pending ON approvals (tenant_id, status, expires_at) WHERE status = 'pending';

CREATE TABLE notifications (
  tenant_id  uuid NOT NULL,
  id         uuid NOT NULL,
  user_id    uuid NOT NULL,                              -- destinataire
  type       text NOT NULL,                              -- NotificationType ; liste tenue dans @aziz/shared, étendue par les autres parties
  resource   jsonb NOT NULL,                             -- ResourceRef
  params     jsonb NOT NULL DEFAULT '{}',                -- chaînes courtes et nombres ; jamais de contenu
  channels   text[] NOT NULL CHECK (channels <@ ARRAY['portal','email','extension']),
  read_at    timestamptz,
  emailed_at timestamptz,                                -- posé par la tâche notify.email
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id));
CREATE INDEX notifications_unread ON notifications (tenant_id, user_id, created_at DESC) WHERE read_at IS NULL;

-- ============ migrations/cell/202701041000__p1_usage_idempotency.sql ============
CREATE TABLE usage_events (                              -- ajout seul pour aziz_app ; des quantités, jamais de montant
  tenant_id    uuid NOT NULL,
  id           uuid NOT NULL,
  at           timestamptz NOT NULL DEFAULT now(),
  subject_kind text NOT NULL CHECK (subject_kind IN ('user','agent','operator','system')),
  subject_id   text NOT NULL,
  run_id       uuid,
  kind         text NOT NULL CHECK (kind IN ('tokens_in','tokens_out','agent_step','agent_minute')),
  quantity     bigint NOT NULL CHECK (quantity >= 0),
  model        text,
  PRIMARY KEY (tenant_id, id));
CREATE INDEX usage_month ON usage_events (tenant_id, at);

CREATE TABLE idempotency_keys (                          -- consultée par callTool() pour tout outil d'écriture
  tenant_id   uuid NOT NULL,
  key         text NOT NULL CHECK (length(key) BETWEEN 1 AND 200),
  tool        text NOT NULL,
  args_digest text NOT NULL CHECK (args_digest ~ '^[0-9a-f]{64}$'),
  status      text NOT NULL CHECK (status IN ('in_progress','done','uncertain')),
  result      jsonb,                                     -- ToolResult enregistré ; rendu tel quel au rejeu
  run_id      uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key));
CREATE INDEX idempotency_keys_created ON idempotency_keys (created_at);

-- ============ migrations/cell/202704190900__p1_file_watch_state.sql (M3) ============
CREATE TABLE file_watch_state (
  tenant_id  uuid NOT NULL,
  space_id   text NOT NULL,                              -- espace OpenCloud suivi
  cursor     text,                                       -- forme fixée par l'essai S6 ; repli : date ISO du dernier changement vu
  checked_at timestamptz,
  PRIMARY KEY (tenant_id, space_id));

-- ============ migrations/cell/202706140900__p1_triggers.sql (M4) ============
CREATE TABLE triggers (                                  -- lignes écrites par les routes de P4 ; planification tenue par P1
  tenant_id     uuid NOT NULL,
  id            uuid NOT NULL,                           -- TriggerId ; clé d'unicité de la planification
  agent_id      uuid NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('schedule','file_change')),
  cron          text,                                    -- cinq champs ; requis si kind = 'schedule'
  tz            text DEFAULT 'Africa/Tunis',
  folder        jsonb,                                   -- ResourceRef de type folder ; requis si kind = 'file_change'
  is_enabled    boolean NOT NULL DEFAULT true,
  last_fired_at timestamptz,
  last_run_id   uuid,
  created_by    uuid NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK ((kind = 'schedule' AND cron IS NOT NULL) OR (kind = 'file_change' AND folder IS NOT NULL)));
CREATE INDEX triggers_agent ON triggers (tenant_id, agent_id);

-- ============ migrations/cell/202706140910__p1_run_tokens.sql (M4) ============
CREATE TABLE run_tokens (                                -- jeton opaque d'exécution azr_<43 caractères> ; seule l'empreinte est stockée
  tenant_id    uuid NOT NULL,
  token_digest text NOT NULL CHECK (token_digest ~ '^[0-9a-f]{64}$'),   -- SHA-256 du jeton entier
  run_id       uuid NOT NULL,
  expires_at   timestamptz NOT NULL,                     -- émission + 900 s par défaut
  revoked_at   timestamptz,                              -- posé à la fin de l'exécution
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, token_digest));
CREATE INDEX run_tokens_run    ON run_tokens (tenant_id, run_id);          -- révocation de tous les jetons d'une exécution
CREATE INDEX run_tokens_digest ON run_tokens (token_digest);               -- vérification d'un jeton présenté
CREATE POLICY token_lookup ON run_tokens FOR SELECT
  USING (token_digest = NULLIF(current_setting('app.token_digest', true), ''));
CREATE INDEX approvals_batch ON approvals (tenant_id, batch_id) WHERE batch_id IS NOT NULL;   -- décision par lot, même jalon
```
Vérification d'un jeton d'exécution : `verifyToken` pose `app.token_digest` (empreinte du jeton présenté) dans une transaction sans organisation ; la politique `token_lookup` ne rend que la ligne de ce jeton, d'où l'on tire `tenantId` et `runId`. Un jeton d'une autre organisation que celle de l'adresse est donc reconnu, et refusé par `404 forbidden.cross_tenant` (DR-04).

### A.5.4 Types partagés (`@aziz/shared`) et types du socle
Déclarations à poser telles quelles dans les fichiers de A.4.2. Elles sont le contrat de toutes les parties.
```ts
// ---- ids.ts ---------------------------------------------------------------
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

// ---- subject.ts, scopes.ts ------------------------------------------------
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

// ---- resource-ref.ts ------------------------------------------------------
type ResourceType =
  | 'tenant' | 'member' | 'invitation' | 'settings' | 'space' | 'folder' | 'file' | 'table' | 'row'
  | 'source' | 'plan' | 'migration' | 'change_set' | 'agent' | 'run' | 'approval' | 'trigger'
  | 'skill' | 'browser_task' | 'recording' | 'web' | 'mail' | 'notification';
type ResourceSub =
  | { kind: 'sheet_range'; sheet: string; range?: string }
  | { kind: 'page'; page: number }
  | { kind: 'text_span'; start: number; end: number }
  | { kind: 'row'; pk: Record<string, string | number> }
  | { kind: 'web'; url: string; selector?: string };
type ResourceRef = { tenantId: TenantId; type: ResourceType; id: string; version?: string; sub?: ResourceSub };

// ---- authz.ts -------------------------------------------------------------
type Action = 'read' | 'write' | 'delete' | 'share' | 'admin' | 'approve' | 'run' | 'send' | 'migrate';
type AuthzContext = { approvalId?: ApprovalId; tableAccess?: 'members' | 'admins';
  sink?: 'none' | 'internal' | 'external'; taint?: { private: boolean; untrusted: boolean }; alwaysApprove?: boolean };
type Decision = { allow: boolean; reason: 'ok' | ErrorCode; needsApproval: boolean };

// ---- errors.ts, tools.ts --------------------------------------------------
type ErrorCode = string;                             // liste fermée du référentiel (9.1), tenue dans errors.ts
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

// ---- audit.ts -------------------------------------------------------------
type AuditOutcome = 'allowed' | 'denied' | 'approved' | 'rejected' | 'failed' | 'pending';
type AuditEvent = { tenantId: TenantId | null; cell: CellId; actor: ActorRef; via: Via; action: string;
  resource: ResourceRef | null; outcome: AuditOutcome; runId?: RunId; approvalId?: ApprovalId; requestId?: string;
  detail: Record<string, string | number | boolean | null> };

// ---- runs.ts --------------------------------------------------------------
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

// ---- approvals.ts, notifications.ts ---------------------------------------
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

// ---- settings.ts ----------------------------------------------------------
type AiPolicy = 'local-only' | 'api-allowed';
type TenantSettings = {
  ai: { endpointId: string; model: string; contextWindow: number; supportsTools: boolean; supportsVision: boolean;
        apiKeySecretId?: SecretId; monthlyTokenCap: number; transferAuthorizationRef?: string };
  sharing: { external: 'forbidden' | 'allowed'; publicLinks: 'forbidden' | 'allowed' };
  extension: { allowedOrigins: string[]; pollSeconds: number };
  approvals: { expiryHours: number; browserTaskExpiryHours: number };
  quotas: { storageBytes: number; monthlyAgentSteps: number };
  retention: { stepPayloadDays: number; rowHistoryDays: number; recordingDays: number; rawZoneDays: number };
};
```
Types propres au code de `services/api`, déclarés par P1 :
```ts
// platform/db/index.ts
type QueryResult<R> = { rows: R[]; rowCount: number };
type Tx = { query<R = unknown>(sql: string, params?: readonly unknown[]): Promise<QueryResult<R>> };  // toujours paramétrée : aucune valeur dans le texte SQL
type Db = { query<R = unknown>(sql: string, params?: readonly unknown[]): Promise<QueryResult<R>> };  // hors transaction : lectures de la base globale
// platform/auth/context.ts
type RequestContext = { requestId: string; tenantId?: TenantId; runId?: RunId; via: Via };
// modules.ts
type ApiModule = { name: string; routes?: FastifyPluginAsync; registerTools?: () => void;
                   registerHandlers?: (command: 'worker' | 'parser') => void;
                   purge?: (now: Date) => Promise<void>;                                             // appelée par purge.daily (chapitre B, B.6.2)
                   dataReaderLogin?: (tx: Tx, subject: Subject) => Promise<{ role: string; secretId: SecretId; schema: string }> };   // module data seulement (P3)
// platform/settings/endpoints.ts — ce que P1 lit d'une entrée de AZIZ_AI_ENDPOINTS_FILE ; le format complet (ModelEndpoint) est à P2
type EndpointRef = { id: string; kind: 'local' | 'api'; models: string[] };
```
Les types du contrat d'enregistrement d'un outil (B.2.2), le type `ProvisionStep` (B.6.2) et les trois fonctions que P1 ajoute à celles du référentiel (`recordStep`, `finishRun`, `setQuotas`, B.6.1) sont déclarés au chapitre B ; leurs fichiers sont ceux de A.4.3.

### A.5.5 Types des lignes (`services/api/src/platform/db/rows.ts`)
Une ligne lue en base est convertie en un point : colonnes en `camelCase`, `timestamptz` en `Date`, `bigint` en `number` (valeurs inférieures à 2^53 ; analyseur de type posé une fois dans `pool.ts`), `jsonb` typé. Les routes rendent les dates en ISO 8601.
```ts
type TenantStatus = 'provisioning' | 'active' | 'suspended' | 'deleting' | 'deleted';
type CellRow = { id: CellId; host: string; oidcIssuer: string; status: 'active' | 'full' | 'draining'; maxAccounts: number; createdAt: Date };
type TenantRow = { id: TenantId; slug: string; name: string; cellId: CellId; region: string; status: TenantStatus; createdAt: Date };
type SchemaMigrationRow = { name: string; appliedAt: Date };
type OperatorRow = { userId: UserId; email: string; createdAt: Date; disabledAt: Date | null };
type AuditAnchorRow = { day: string; rowCount: number; digest: Digest; exportedAt: Date | null };          // day : 'AAAA-MM-JJ'
type TenantSettingsRow = { tenantId: TenantId; slug: string; name: string; status: TenantStatus; locale: Locale; aiPolicy: AiPolicy;
  settings: TenantSettings; updatedBy: UserId | null; updatedAt: Date };
type ResourceKind = 'opencloud_space' | 'data_schema' | 'data_roles' | 'builtin_skills';
type TenantResourceRow = { tenantId: TenantId; kind: ResourceKind; externalId: string | null;
  status: 'pending' | 'ready' | 'failed' | 'deleted'; updatedAt: Date };
type MembershipRow = { tenantId: TenantId; userId: UserId; role: Role; email: string; displayName: string | null; ocUserId: string | null;
  status: 'active' | 'removed'; createdAt: Date; removedAt: Date | null };
type InvitationRow = { tenantId: TenantId; id: InvitationId; email: string; role: Role; kcUserId: UserId | null; tokenDigest: Digest;
  status: 'pending' | 'accepted' | 'revoked' | 'expired'; invitedBy: UserId; expiresAt: Date; acceptedAt: Date | null; createdAt: Date };
type GrantRow = { tenantId: TenantId; id: string; agentId: AgentId; resourceType: Grant['resourceType']; resourceId: string;
  actions: Grant['actions']; externalId: string | null; createdBy: UserId; createdAt: Date; revokedAt: Date | null };
type SecretRow = { tenantId: TenantId; id: SecretId; purpose: 'ai_api_key' | 'agent_oc_token' | 'data_role_password' | 'mail_connection' | 'import_source';
  sealed: Uint8Array; keyId: string; createdAt: Date; rotatedAt: Date | null };
type AuditEventRow = { id: string; at: Date; cellId: CellId; tenantId: TenantId | null; actorKind: Subject['kind']; actorId: string;
  onBehalfOf: UserId | null; via: Via; action: string; outcome: AuditOutcome; resource: ResourceRef | null; runId: RunId | null;
  approvalId: ApprovalId | null; requestId: string | null; detail: AuditEvent['detail'] };
type RunRow = { tenantId: TenantId; id: RunId; kind: RunKind; status: RunStatus; actorKind: Subject['kind']; actorId: string;
  onBehalfOf: UserId | null; trigger: RunTrigger; triggerId: TriggerId | null; agentId: AgentId | null; parentRunId: RunId | null;
  dedupeKey: string | null; input: { refs: ResourceRef[]; params?: Record<string, string | number | boolean> }; result: unknown | null;
  budget: Budget | null; errorCode: ErrorCode | null; costSteps: number; costTokensIn: number; costTokensOut: number;
  taintPrivate: boolean; taintUntrusted: boolean; waitingKind: WaitSpec['kind'] | null; waitingRef: string | null; waitingUntil: Date | null;
  createdAt: Date; startedAt: Date | null; finishedAt: Date | null };
type RunStepRow = { tenantId: TenantId; runId: RunId; seq: number; kind: StepKind; key: string; tool: string | null; resource: ResourceRef | null;
  outcome: StepOutcome; errorCode: ErrorCode | null; approvalId: ApprovalId | null; durationMs: number | null; tokensIn: number | null;
  tokensOut: number | null; payload: unknown | null; startedAt: Date; finishedAt: Date | null };
type RunTokenRow = { tenantId: TenantId; tokenDigest: Digest; runId: RunId; expiresAt: Date; revokedAt: Date | null; createdAt: Date };
type ApprovalRow = { tenantId: TenantId; id: ApprovalId; kind: ApprovalKind; status: ApprovalStatus; requestedByKind: Subject['kind'];
  requestedById: string; runId: RunId | null; stepKey: string | null; tool: string | null; args: unknown; argsDigest: Digest;
  resource: ResourceRef; summaryKey: string; summaryParams: Record<string, string | number>; preview: ResourceRef | null;
  isSensitive: boolean; batchId: string | null; approverUserIds: UserId[]; approverRole: 'owner' | 'admin' | null; viewedAt: Date | null;
  decidedBy: UserId | null; decidedAt: Date | null; selectedItems: string[] | null; reason: string | null; expiresAt: Date;
  consumedAt: Date | null; idempotencyKey: string; result: unknown | null; createdAt: Date };
type NotificationRow = { tenantId: TenantId; id: NotificationId; userId: UserId; type: NotificationType; resource: ResourceRef;
  params: Record<string, string | number>; channels: NotificationChannel[]; readAt: Date | null; emailedAt: Date | null; createdAt: Date };
type TriggerRow = { tenantId: TenantId; id: TriggerId; agentId: AgentId; kind: TriggerKind; cron: string | null; tz: string;
  folder: ResourceRef | null; isEnabled: boolean; lastFiredAt: Date | null; lastRunId: RunId | null; createdBy: UserId; createdAt: Date };
type UsageEventRow = { tenantId: TenantId; id: string; at: Date; subjectKind: Subject['kind']; subjectId: string; runId: RunId | null;
  kind: UsageKind; quantity: number; model: string | null };
type IdempotencyKeyRow = { tenantId: TenantId; key: string; tool: string; argsDigest: Digest; status: 'in_progress' | 'done' | 'uncertain';
  result: ToolResult<unknown> | null; runId: RunId | null; createdAt: Date };
type FileWatchStateRow = { tenantId: TenantId; spaceId: string; cursor: string | null; checkedAt: Date | null };
```

### A.5.6 Tables d'une autre partie lues par P1, tables de P1 écrites par une autre partie
| Table | Propriétaire | Ce que P1 en fait | Colonnes utilisées |
|---|---|---|---|
| `agent_hires` | P4 | `subjectForRun` la lit à chaque étape d'une exécution d'agent ; P1 n'y écrit jamais | `tenant_id`, `id`, `status` (doit valoir `active`), `hired_by` (mandant : adhésion `active` exigée), `scopes`, `approval_scopes` ; `approver_user_ids` (approbateurs par défaut d'un appel d'outil, lus par `callTool()`) |
| Tables du schéma `pgboss` | pg-boss | Jamais lues ni écrites en SQL par notre code : tout passe par l'interface de pg-boss | — |
| `grants` | P1 | Écrite par P4 (embauche, modification, fin) par `withTenant` ; lue par `subjectForRun` (lignes dont `revoked_at` est nul) | toutes |
| `triggers` | P1 | Écrite par les routes de P4 par `withTenant`, qui appellent `syncTriggerSchedule` dans la même transaction ; `last_fired_at` et `last_run_id` sont posés par le gestionnaire `agent.trigger` de P4 | toutes |

Toute autre table de P1 n'est écrite par une autre partie qu'au travers d'une fonction de P1 : `append`, `startRun`, `recordStep`, `finishRun`, `waitFor`, `resumeRun`, `requestApproval`, `notify`, `recordUsage`, `seal`, `setQuotas`, `callTool`, et le mécanisme d'étapes pour `tenant_resources` et `memberships.oc_user_id`. Tant que la migration de `agent_hires` n'existe pas (P4, M1), `subjectForRun` ne sert que les exécutions dont l'acteur est un membre ou le système.

## A.6 États et transitions

Une transition absente d'un tableau est interdite : le code la refuse et un test le prouve. Toute transition s'écrit par une instruction `UPDATE … WHERE status = <état attendu>` ; zéro ligne touchée signifie qu'une autre réplique est passée avant, et l'appelant relit.

### A.6.1 Organisation (`tenants.status`, copie dans `tenant_settings.status`)
| État | Événement | État suivant | Qui déclenche | Effets |
|---|---|---|---|---|
| — | `provisionTenant` | `provisioning` | Script d'exploitation (M1), exploitant (M2) | Lignes `tenants` et `tenant_settings`, exécution `provision`, tâche `provision.tenant`, `tenant.created` |
| `provisioning` | Toutes les étapes non paresseuses `ready` | `active` | Tâche `provision.tenant` | `tenant.provisioned`, exécution `done` |
| `provisioning` | Troisième tentative échouée | `provisioning` | Tâche `provision.tenant` | Exécution `failed` ; la même demande rejouée remet la tâche en file |
| `active` | Suspension | `suspended` | Exploitant, MFA | `tenant.suspended` ; routes `{T}` : `forbidden.policy` avec `details.reason = "tenant_suspended"` ; tâches de file acquittées sans effet |
| `active`, `suspended` | Suppression confirmée par le slug | `deleting` | Exploitant, MFA (M6) | `tenant.deleted` d'issue `pending`, exécution `provision` d'opération `delete` |
| `deleting` | Fin de la suppression | `deleted` | Tâche `provision.tenant` | Lignes de l'organisation effacées (A.3.8) ; `tenant.deleted` d'issue `allowed` |

Ordre d'écriture : base globale, puis copie locale ; chaque écriture est idempotente, la seconde est rejouée si elle a échoué. Une organisation `provisioning`, `deleting` ou `deleted` répond `404` sur toute route `{T}`. La levée d'une suspension n'a pas de route en version 1 (A.9.3).

### A.6.2 Ressource provisionnée (`tenant_resources.status`)
| État | Événement | État suivant | Qui déclenche | Effets |
|---|---|---|---|---|
| — | Début de l'étape | `pending` | Tâche `provision.tenant`, ou `ensureDataSchema` | Ligne créée |
| `pending` | L'étape réussit | `ready` | Idem | `external_id` écrit |
| `pending` | L'étape échoue | `failed` | Idem | Ligne de journal ; l'erreur remonte à la tâche |
| `failed` | Tâche rejouée | `pending` | pg-boss, ou demande rejouée | L'étape cherche avant de créer |
| `ready` | Suppression de l'organisation | `deleted` | Tâche `provision.tenant` | Ressource retirée chez la brique |

### A.6.3 Invitation et adhésion
| Objet | État | Événement | État suivant | Qui déclenche | Effets |
|---|---|---|---|---|---|
| Invitation | — | Création | `pending` | `admin` ou `owner` (MFA) ; `provisionTenant` pour l'`owner` | `member.invited`, tâche `notify.email` |
| Invitation | `pending` | Première connexion du compte invité | `accepted` | `GET /api/v1/me` → `ensureMember` | `accepted_at`, adhésion créée, `member.joined`, notification `member.joined` |
| Invitation | `pending` | Révocation | `revoked` | `admin` ou `owner` | `invitation.revoked` |
| Invitation | `pending` | Échéance dépassée | `expired` | Tâche `purge.daily` ; toute lecture la rend déjà `expired` | Aucun |
| Adhésion | — | `ensureMember` | `active` | Première connexion | Crochet `memberAdded` de chaque étape |
| Adhésion | `active` | Changement de rôle | `active` | `admin` ou `owner` (MFA), sous le plafond de rôle (N-11) | `member.role_changed` ; effet à la requête suivante du membre |
| Adhésion | `active` | Retrait | `removed` | `admin` ou `owner` (MFA) ; le membre lui-même | Ordre de A.3.9 ; `removed_at` |
| Adhésion | `removed` | Nouvelle invitation acceptée | `active` | `ensureMember` | Même ligne : rôle de la nouvelle invitation, `removed_at` remis à nul |

`accepted`, `revoked` et `expired` sont finaux ; une nouvelle invitation de la même adresse est une nouvelle ligne (l'index unique ne porte que sur `pending`).

### A.6.4 Exécution (`runs.status`)
| État | Événement | État suivant | Qui déclenche | Effets |
|---|---|---|---|---|
| — | `startRun` | `queued` | La partie appelante | `run.started` ; même `dedupe_key` : l'exécution existante est rendue, rien n'est créé |
| `queued` | Prise de la tâche par un `worker` | `running` | `handle()`, avant d'appeler le gestionnaire | `started_at`, posé une seule fois |
| `running` | `waitFor` d'une approbation | `waiting_approval` | Gestionnaire | `waiting_kind`, `waiting_ref`, `waiting_until` ; tâche `approval.expire` ; la tâche de file se termine |
| `running` | `waitFor` d'une tâche navigateur | `waiting_browser` | Gestionnaire (P4) | Idem |
| `waiting_approval`, `waiting_browser` | `resumeRun` | `queued` | Décision d'approbation ; résultat de l'extension | Champs `waiting_*` remis à nul ; tâche sur la file du genre |
| `waiting_approval`, `waiting_browser` | `waiting_until` dépassé | `stopped_expired` | Tâche `approval.expire` | `error_code` : `approval.expired` ou `task.expired` ; `run.finished` ; notification `run.failed` |
| `running` | Fin sans erreur | `done` | Gestionnaire, par `finishRun` | `run.finished`, notification `run.done` |
| `running` | Erreur non rejouable, tentatives épuisées, sujet devenu invalide | `failed` | Gestionnaire, par `finishRun` | `error_code`, `run.finished`, notification `run.failed` |
| `running` | Budget atteint | `stopped_budget` | Boucle (P4), par `finishRun` | `run.finished`, notification `run.stopped_budget` |
| `queued`, `running`, `waiting_approval`, `waiting_browser` | Annulation | `cancelled` | Membre autorisé (matrice A.3.7) | `run.cancelled` ; approbation attendue passée à `expired` ; aucun processus tué : la tâche suivante lit l'état et s'arrête |

États finaux : `done`, `failed`, `stopped_budget`, `stopped_expired`, `cancelled` ; ils posent `finished_at` et révoquent les jetons de l'exécution. Annuler un état final rend `run.not_cancellable`. Notifications : au mandant pour une exécution d'agent, à l'auteur sinon. Une réplique tuée ne change pas l'état : pg-boss rend la tâche, une autre réplique relit `runs` et `run_steps`.

### A.6.5 Étape (`run_steps.outcome`)
| Genre | Valeur à l'écriture | Valeurs suivantes, sur la même ligne (même `key`) |
|---|---|---|
| `model` | `ok` ou `error` | Aucune : la réponse du modèle est enregistrée avant l'exécution de l'outil |
| `tool`, effet en base | `ok` ou `error`, dans la transaction de l'effet | Aucune |
| `tool` soumis à approbation | `pending_approval`, avec `approval_id` | `ok` ou `error` au rappel après accord ; `skipped` après refus |
| `tool` à effet hors base | `uncertain`, validé avant l'appel externe | `ok` ou `error` après l'appel ; reste `uncertain` si l'issue est inconnue |
| `wait` | `pending_approval` (approbation) ou `uncertain` (tâche navigateur en cours) | `ok` à la reprise ; `error` à l'échéance ; `skipped` à l'annulation |

`seq` croît de 1 par étape de l'exécution ; l'unicité `(tenant_id, key)` fait qu'une étape rejouée met à jour sa ligne au lieu d'en créer une seconde. `cost_steps`, `cost_tokens_in` et `cost_tokens_out` de `runs` sont augmentés dans la transaction qui écrit l'étape.

### A.6.6 Approbation (`approvals.status`)
| État | Événement | État suivant | Qui déclenche | Effets |
|---|---|---|---|---|
| — | `requestApproval` | `pending` | `callTool()` ou une partie | `args_digest` calculé par le serveur ; `approval.requested` ; notification aux approbateurs ; tâche `approval.expire` à `expires_at` |
| `pending` | Première ouverture du détail par un approbateur | `pending` | Approbateur désigné | `viewed_at`, une seule fois |
| `pending` | Décision `approve` | `approved` | Humain désigné (N-12) | `decided_by`, `decided_at`, `selected_items` ; `approval.decided` ; notification au mandant ; reprise de l'exécution |
| `pending` | Décision `reject` | `rejected` | Humain désigné | Idem ; l'outil rappelé rend `approval.rejected` |
| `pending` | Échéance, ou annulation de l'exécution qui attend | `expired` | Tâche `approval.expire` ; annulation | `approval.expired` |
| `approved`, `consumed_at` nul | Rappel de l'outil avec `ctx.approvalId` et la même empreinte | `approved`, `consumed_at` posé | `callTool()`, temps 5 | Dans la transaction de l'effet ; tout rappel suivant rend `approval.consumed` |
| `approved`, `consumed_at` nul | `expires_at` dépassé | `approved`, inutilisable | — | Le rappel rend `approval.expired` |

Une approbation `support_access` accordée n'est jamais consommée : elle vaut jusqu'à `result.grantedUntil`. `rejected` et `expired` sont finaux.

### A.6.7 Clé d'idempotence et objets à deux états
| Objet | État | Événement | État suivant | Effets |
|---|---|---|---|---|
| `idempotency_keys` | — | Premier appel d'un outil d'écriture avec cette clé | `in_progress` | `args_digest` enregistré |
| `idempotency_keys` | `in_progress` | Effet terminé | `done` | `result` enregistré ; même transaction que l'effet quand il est en base |
| `idempotency_keys` | `in_progress` | Rejeu qui la trouve encore `in_progress` (panne entre les deux transactions d'un effet hors base) | `uncertain` | Erreur `step.uncertain` ; rien n'est rejoué sans décision humaine |
| `idempotency_keys` | `done` | Rejeu, même empreinte | `done` | Le résultat enregistré est rendu, sans effet ni événement |
| `run_tokens` | Valide | `expires_at` dépassé, ou fin de l'exécution (`revoked_at`) | Refusé | Supprimé par `purge.daily` un jour après l'échéance |
| `notifications` | Non lue | Marquage par le destinataire | Lue (`read_at`) | La pastille décroît ; `emailed_at` est indépendant |
| `secrets` | Scellé | Rotation de la clé maîtresse, ou nouvelle valeur | Rescellé (`key_id`, `rotated_at`) | `secret.rotated` ; supprimé avec l'objet qui le référence |
| `triggers` | `is_enabled` vrai | Désactivation, suppression | Faux, ou ligne supprimée | Planification retirée dans la même transaction |
| `operators` | Actif | Désactivation (`disabled_at`) | Refusé à la requête suivante | Écriture sous `withSystem` |
| `cells` | `active` | Seuil de comptes atteint ; retrait de service | `full` ; `draining` | Plus aucune organisation n'y est créée (E3) |

## A.7 Configuration

### A.7.1 Variables de `services/api`
Lues une fois par `loadConfig()`, validées par schéma ; une variable requise absente, une valeur hors forme ou une variable `AZIZ_*` inconnue arrête le processus avec le code 1 et la liste des noms fautifs, jamais des valeurs. Un secret n'est jamais dans une variable : la variable `…_FILE` donne le chemin d'un fichier monté.
| Variable | Type | Défaut | Commandes | Effet |
|---|---|---|---|---|
| `AZIZ_CELL_ID` | `^[a-z][a-z0-9]{0,15}$` | requis | toutes | Valeur de `cell` dans `Subject`, `QueuePayload`, `audit_events.cell_id` ; cellule des organisations créées |
| `AZIZ_CELL_HOST` | nom d'hôte | requis | toutes | `{cellHost}` : émetteur attendu `https://id.{cellHost}/realms/aziz`, liens des courriels, ligne `cells` |
| `AZIZ_HTTP_PORT` | entier | `8080` | `web`, `worker`, `parser` | Port d'écoute (routes pour `web`, sondes seules pour les deux autres) |
| `AZIZ_LOG_LEVEL` | `debug`, `info`, `warn`, `error` | `info` | toutes | Niveau du journal JSON |
| `AZIZ_API_SHUTDOWN_GRACE_SECONDS` | entier | `25` | `web`, `worker`, `parser` | Délai de grâce après `SIGTERM` ; inférieur au délai de terminaison du pod (P5) |
| `AZIZ_DB_CELL_URL_FILE` | chemin d'un fichier contenant `postgres://aziz_app:<mot de passe>@hôte:port/aziz_cell` | requis | `web`, `worker`, `parser` | Pool de la base de cellule (PgBouncer en grappe) |
| `AZIZ_DB_GLOBAL_URL_FILE` | chemin, même forme, base `aziz_global` | requis | `web`, `worker` | Pool de la base globale |
| `AZIZ_DB_POOL_MAX` | entier | `10` | `web`, `worker`, `parser` | Connexions par réplique et par base |
| `AZIZ_DB_DIRECT_HOST` | `hôte:port` du primaire PostgreSQL | requis | `web`, `worker` | Connexions de `withFreeSql` au nom d'un rôle lecteur, hors PgBouncer |
| `AZIZ_DB_OWNER_CELL_URL_FILE`, `AZIZ_DB_OWNER_GLOBAL_URL_FILE` | chemins ; adresses au nom de `aziz_owner`, connexion directe | requis | `migrate` | Bases migrées ; montés dans la seule tâche de migration |
| `AZIZ_KEYCLOAK_INTERNAL_URL` | adresse interne, ex. `http://keycloak:8080` | requis | `web`, `worker` | Clés publiques du realm (`web`) ; appels d'administration (`worker`) |
| `AZIZ_KEYCLOAK_CLIENT_SECRET_FILE` | chemin | requis | `worker` | Secret du client `api` (compte de service) |
| `AZIZ_AUTH_BOOTSTRAP_OPERATOR` | `<uuid>:<adresse>` | absent | `migrate` | M2 : insère ce compte dans `operators` s'il n'y est pas |
| `AZIZ_SECRETS_KEY_DIR` | dossier de fichiers `<keyId>.key` (32 octets en base64) | requis | `web`, `worker` | Clés maîtresses ; sa présence sous `parser` arrête le processus |
| `AZIZ_SECRETS_ACTIVE_KEY_ID` | `^[a-z0-9-]{1,32}$` | requis | `web`, `worker` | Clé utilisée par `seal()` ; les autres ne servent qu'à `open()` |
| `AZIZ_QUEUE_WORKER_TAKES_PARSER` | booléen | `false` | `worker` | `true` sur Compose : `worker` sert aussi `data.import` et `index.file` |
| `AZIZ_SMTP_URL` | `smtp://hôte:port` ou `smtps://…` | requis à M4 | `worker` | Relais des courriels de notification |
| `AZIZ_SMTP_PASSWORD_FILE` | chemin | absent | `worker` | Mot de passe du relais, s'il en exige un |
| `AZIZ_SMTP_FROM` | adresse | requis à M4 | `worker` | Expéditeur |
| `AZIZ_AI_ENDPOINTS_FILE` | chemin d'un JSON ; format fixé par P2 (`ModelEndpoint[]`) | requis | `web`, `worker` | Liste des points d'accès de modèle tenue par l'exploitant ; P1 y lit `id`, `kind`, `models` pour valider `settings.ai` ; `chat()` (P2) y lit le reste |
| `AZIZ_SETTINGS_DEFAULTS_FILE` | chemin d'un JSON partiel de `TenantSettings` | absent | `web`, `worker` | Valeurs de la cellule fusionnées sur les défauts de A.7.3 au provisionnement : modèle retenu et ses capacités (`ai.model`, `ai.contextWindow`, `ai.supportsTools`, `ai.supportsVision`), plafonds |
| `AZIZ_EGRESS_PROXY_URL` | adresse | absent sur Compose | `worker` | Proxy de sortie unique (P5) ; déclarée ici, utilisée par P2 et P6 |

Les autres parties ajoutent les variables de leur module dans `config.ts`, sous la même règle de nom `AZIZ_<MODULE>_<NOM>`.

### A.7.2 Variables de `apps/portal`
| Variable | Type | Défaut | Effet |
|---|---|---|---|
| `AZIZ_CELL_HOST` | nom d'hôte | requis | Origine attendue par le relais, adresse de retour OIDC, émetteur |
| `AZIZ_HTTP_PORT` | entier | `3000` | Port d'écoute |
| `AZIZ_PORTAL_API_URL` | adresse interne de `api web` | requis | Cible de `lib/api.ts` et du relais `/bff` |
| `AZIZ_KEYCLOAK_INTERNAL_URL` | adresse interne | requis | Échange du code et rafraîchissement, de serveur à serveur |
| `AZIZ_PORTAL_CLIENT_SECRET_FILE` | chemin | requis | Secret du client confidentiel `portal` |
| `AZIZ_PORTAL_SESSION_KEY_FILE` | chemin, 32 octets en base64 | requis | Clé de chiffrement du cookie ; identique sur toutes les répliques |

### A.7.3 Réglages par organisation (`tenant_settings`)
`getSettings(tx)` relit la ligne à chaque appel, sans cache : un changement vaut dès la requête suivante sur toutes les répliques. Un champ absent du JSON stocké prend sa valeur par défaut (compatibilité N-1 quand un champ est ajouté).
| Réglage | Type et bornes | Valeur par défaut | Modifiable par | Effet |
|---|---|---|---|---|
| `locale` (colonne) | `fr`, `ar`, `en` | Celle de la demande de provisionnement | `admin`, MFA | Langue des courriels ; langue proposée à un nouveau membre |
| `ai_policy` (colonne) | `local-only`, `api-allowed` | `local-only` | `owner`, MFA, route dédiée | Lue par `chat()` à chaque appel ; `api-allowed` exige `transferAuthorizationRef` |
| `ai.endpointId` | Identifiant présent dans `AZIZ_AI_ENDPOINTS_FILE` | Premier point d'accès de genre `local` | `admin`, MFA | Sous `local-only`, un point d'accès de genre `api` est refusé (`forbidden.policy`) |
| `ai.model` | Nom d'un modèle de ce point d'accès | Premier modèle du point d'accès | `admin`, MFA | Modèle appelé par `chat()` |
| `ai.contextWindow`, `ai.supportsTools`, `ai.supportsVision` | Entier ; booléens | `8192`, `false`, `false`, sauf valeurs de la cellule (`AZIZ_SETTINGS_DEFAULTS_FILE`, après les essais S3 et S5) | Personne par `PATCH {T}/settings` (chapitre B) | Lus par P2 et P4 |
| `ai.apiKeySecretId` | `SecretId` | Absent | `admin`, MFA, par le champ d'écriture seule `apiKey` | Clé scellée (`purpose = 'ai_api_key'`) |
| `ai.monthlyTokenCap` | Entier ≥ 0 | `200000000` | P6, par `setQuotas` | Plafond mensuel de jetons ; au-delà `quota.exceeded` (M4) |
| `ai.transferAuthorizationRef` | Chaîne de 120 caractères au plus | Absent | `owner`, MFA, avec `ai_policy` | Référence de l'autorisation de transfert (R-50) ; auditée |
| `sharing.external`, `sharing.publicLinks` | `forbidden`, `allowed` | `forbidden` | `admin`, MFA | Appliqués par P2 dans la configuration d'OpenCloud |
| `extension.allowedOrigins` | 50 origines `https` exactes au plus | `[]` | `admin`, MFA | Sites où l'extension peut agir (P4) |
| `extension.pollSeconds` | `30` | `30` | Personne | Période de sondage de l'extension |
| `approvals.expiryHours` | 1 à 168 | `72` | `admin`, MFA | Échéance d'une approbation |
| `approvals.browserTaskExpiryHours` | 1 à 168 | `48` | `admin`, MFA | Échéance d'une tâche navigateur |
| `quotas.storageBytes` | Entier ≥ 0 | `107374182400` (100 Gio) | P6, par `setQuotas` | Plafond de stockage, appliqué côté fichiers |
| `quotas.monthlyAgentSteps` | Entier ≥ 0 | `20000` | P6, par `setQuotas` | Plafond mensuel d'étapes d'agent ; au-delà `quota.exceeded` (M4) |
| `retention.stepPayloadDays` | 1 à 365 | `30` | `admin`, MFA | Âge auquel `run_steps.payload` est effacé |
| `retention.rowHistoryDays` | 1 à 365 | `30` | `admin`, MFA | Historique des lignes (P3) |
| `retention.recordingDays` | 1 à 365 | `30` | `admin`, MFA | Enregistrements de l'extension (P4) |
| `retention.rawZoneDays` | 1 à 30 | `7` | `admin`, MFA | Zone brute (P3) |

Plafonds par défaut : 200 millions de jetons, soit deux fois la consommation mensuelle estimée du pilote (40 comptes, environ 100 millions) ; 20 000 étapes, soit environ 35 fois celle d'un agent quotidien de 25 étapes. Aucune route de P1 ne les modifie : ils sont écrits par `setQuotas` (chapitre B, B.6.1), appelée par P6 (page de quotas à M2, offre à M6).

### A.7.4 Valeurs fixes (des constantes dans le code, jamais des variables)
| Valeur | Constante |
|---|---|
| Corps HTTP et entrée d'outil | 1 Mo |
| Durée d'un jeton d'exécution | 900 s |
| Validité d'une invitation ; adresses par demande | 7 jours ; 500 |
| Accès support | 24 h au plus |
| Valeur de `acr` qui vaut MFA | `mfa` (posée dans le realm par `apply-realm.ts`) |
| Rafraîchissement du jeton du portail | 60 s avant l'échéance |
| Résultat de `/readyz` gardé en mémoire | 5 s |
| Détail d'un événement d'audit | 2 048 octets ; chaîne de 200 caractères au plus |
| Partitions d'audit garanties d'avance | 24 mois |
| Purge des clés d'idempotence ; des notifications lues | 30 jours ; 90 jours |
| Relecture de la pastille | 60 s |
| Nom du cookie de session | `__Host-aziz_session` |

## A.8 Dépendances

Toute dépendance est épinglée par le verrou pnpm (paquets) ou par empreinte (images). Aucune autre n'entre sans une ligne ici et dans le tableau 4.2 du référentiel. Licences admises par `scripts/licenses-allowlist.json` : MIT, MIT-0, ISC, 0BSD, BSD-2-Clause, BSD-3-Clause, Apache-2.0, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0, CC-BY-4.0 (données seulement), MPL-2.0 (composant non modifié), PostgreSQL, et AGPL-3.0 pour nos propres paquets. Refusées : SSPL, BUSL, Elastic, toute clause « Commons Clause », licence absente ou inconnue.
| Bibliothèque ou brique | Licence | Usage dans P1 | Pourquoi elle, et pas une autre | Reste à confirmer |
|---|---|---|---|---|
| Node.js LTS | MIT | Tout le code serveur | TypeScript strict partout ; une seule exécution pour `api`, les scripts et les tests | Numéro de version : LTS active au jour de M0, écrite dans `.nvmrc` |
| TypeScript, `tsx` | Apache-2.0, MIT | Compilation ; exécution directe en développement et en test | `tsx` évite une étape de construction avant chaque test | — |
| pnpm | MIT | Espaces de travail, verrou gelé | Scripts d'installation désactivables par réglage | Délai minimal de publication d'un paquet : réglage à vérifier à M0 |
| `node:test`, `node:crypto`, `node:async_hooks` | Node | Tests ; AES-256-GCM, SHA-256, aléa ; contexte de requête | Bibliothèque standard (barreau 3) : ni Jest, ni Vitest, ni bibliothèque de chiffrement, ni paquet `uuid` | — |
| ESLint, typescript-eslint | MIT | Qualité ; règles N-03 et N-07 | Les deux interdictions s'expriment par des règles existantes | — |
| Fastify | MIT | Serveur HTTP de `web`, sondes | Validation par schéma JSON (ajv) et journal JSON (pino) intégrés ; Express demanderait d'ajouter les deux | Formats `email` et `date-time` chargés par défaut ou à activer |
| `pg` | MIT | Pilote PostgreSQL | SQL explicite sous RLS ; un ORM cacherait les transactions et les rôles | — |
| pg-boss | MIT | File, planification, clé d'unicité | File dans PostgreSQL : ni Redis ni courtier (coupe actée) | À l'installation : mise en file dans la transaction de l'appelant ; plusieurs planifications par file ; création du schéma `pgboss` par `migrate` sous `aziz_owner` et non au démarrage |
| `jose` | MIT | Vérification des jetons et des clés publiques (`api`) ; chiffrement du cookie (portail) | Couvre JWT, JWKS et JWE ; `jsonwebtoken` ne couvre ni JWKS ni JWE | — |
| `openid-client` | MIT | Parcours code + PKCE et rafraîchissement du portail | Parcours sensible, bibliothèque certifiée ; Auth.js imposerait sa propre session | Compatibilité avec l'exécution serveur de la version de Next.js figée ; repli : quatre appels écrits avec `fetch` et `jose` |
| SDK MCP officiel TypeScript | MIT | Façade (M4) | Imposé par R-20 | Prise en charge de la spécification 2026-07-28 ; repli au chapitre B |
| `nodemailer` | MIT-0 | Courriels de notification (M4) | Node n'a pas de client SMTP | Licence à faire confirmer par le garde-licences |
| Next.js, React | MIT | Coquille du portail | Imposé par le référentiel | Nom du fichier d'interception selon la version (A.4.4) |
| `next-intl` | MIT | Messages FR, AR, EN, langue dans l'adresse | Gère le segment de langue et les messages côté serveur | — |
| Playwright | Apache-2.0 | Tests de bout en bout du portail, fil rouge | Imposé par le référentiel | — |
| PostgreSQL 18 | PostgreSQL | Bases, RLS, partitions, rôles | Imposé ; `uuidv7()` natif non requis, `newId()` suffit | `GRANT … WITH INHERIT FALSE, SET TRUE` et `BYPASSRLS` après `SET LOCAL ROLE` : prouvés par un test dès la première tâche de base |
| Keycloak | Apache-2.0 | Realm `aziz` | Imposé ; appels d'administration par `fetch`, sans client d'administration | Appel d'envoi des actions requises ; valeur de `acr` ; taille des jetons |
| Caddy | Apache-2.0 | Entrée de la pile Compose | TLS interne et routage par chemin en un fichier | Préfixes d'OpenCloud (essai S1) |
| Mailpit | MIT | Faux serveur SMTP de la pile Compose et des tests | Expose les courriels reçus par HTTP : un test les relit | Licence de l'image à faire confirmer par le garde-licences |
| OpenCloud, Collabora Online, Apache Tika | Apache-2.0, MPL-2.0, Apache-2.0 | Présents dans la pile Compose, images épinglées ; aucun appel par P1 | Imposés (P2) | Essai S1 |

## A.9 Reports, décisions du rédacteur, points ouverts

### A.9.1 Reporté après la version 1
| Objet reporté | Signal qui le fait revenir |
|---|---|
| Coffre de secrets dédié | Deuxième cellule, plus de deux administrateurs de grappe, ou exigence d'une organisation |
| Chaînage par ligne du journal d'audit | Première organisation autre que le pilote en production payante |
| Autorisation OAuth de clients MCP tiers, audience `mcp` distincte | Premier client MCP tiers demandé (R-20) |
| Table de sessions du portail, rotation des jetons de rafraîchissement | Exigence de l'audit externe (M7) |
| Routeur multi-cellules, déplacement automatisé d'une organisation | Deuxième cellule en service (E3) |
| Archivage froid des partitions d'audit | Durée légale de conservation fixée par le commanditaire |
| Fédération d'identité par organisation, plusieurs régions | Première organisation qui l'exige |

### A.9.2 Décisions du rédacteur
Aucune source ne tranchait ; solution la plus simple qui respecte la sécurité. Les décisions marquées ⚑ touchent une autre partie ou s'écartent du référentiel : elles sont à valider par l'architecte.
- **DR-01.** Création d'une organisation à M1 par `scripts/provision-tenant.ts` ; écran de l'exploitant minimal sous `/{locale}/operator` à M2. Aucune source n'attribuait cet écran.
- **DR-02.** Le navigateur ne détient jamais de jeton : cookie `__Host-aziz_session` chiffré, relais `/bff` côté portail, `api` sans cookie.
- **DR-03.** ⚑ Deux politiques ajoutées au modèle du référentiel pour `GET /api/v1/me` : `self_read` sur `invitations`, `member_read` sur `tenant_settings`.
- **DR-04.** ⚑ Politique `token_lookup` et index `run_tokens_digest` : un jeton d'exécution est reconnu avant que son organisation soit connue, pour répondre `404` à un jeton d'une autre organisation.
- **DR-05.** ⚑ `withFreeSql` reçoit le rôle lecteur et l'identifiant de son secret de `dataReaderLogin` (P3), au travers du champ `dataReaderLogin` de `ApiModule` : P3 crée les rôles, pose et scelle leurs mots de passe ; P1 ouvre la connexion et descelle. Le chapitre B de P1 note ce point comme à rapprocher : cette décision le tranche du côté de P3.
- **DR-06.** Variables de transaction ajoutées à celles du référentiel : `app.actor_kind`, `app.actor_id`, `app.run_id` (pour l'historique des lignes de P3), `app.token_digest`.
- **DR-07.** ⚑ Écart au référentiel (3.3), qui cite un verrou consultatif PostgreSQL au rafraîchissement du jeton. Le portail n'a pas d'accès à la base, et la session est un cookie : un verrou ne transmettrait pas le nouveau jeton à la requête concurrente. Décision : aucun verrou ; le realm garde `revokeRefreshToken = false`, de sorte que deux rafraîchissements simultanés réussissent tous deux.
- **DR-08.** Emboîtement des portes par le contexte de requête (A.5.1), pour que le gestionnaire d'un outil rejoigne la transaction de `callTool()`.
- **DR-09.** Contraintes ajoutées au DDL du référentiel, sans renommage : listes fermées sur `runs.kind`, `runs.status`, `runs.actor_kind`, `runs.trigger`, `run_steps.outcome`, `approvals.requested_by_kind`, `usage_events.subject_kind` ; forme des empreintes ; cohérence de `runs.waiting_kind`, de `approvals.consumed_at`, des approbateurs, de `triggers`. Index ajoutés : `invitations_kc_user`, `run_steps_purge`, `idempotency_keys_created`, `triggers_agent`, `run_tokens_run`, `run_tokens_digest`, `approvals_batch`. `notifications.type` et `audit_events.action` restent sans liste en base : les autres parties les étendent à chaque jalon.
- **DR-10.** ⚑ `aziz_app` lit `schema_migrations` (pour `/readyz`) et deux colonnes de `operators` (pour `isOperator`) ; le référentiel réservait ces tables à `withSystem`.
- **DR-11.** Une table est créée au jalon de son premier usage : `operators` à M2, `file_watch_state` à M3, `triggers` et `run_tokens` à M4.
- **DR-12.** ⚑ Dans `packages/shared`, chaque partie possède le fichier de ses propres types ; P1 n'écrit que ceux de A.5.4.
- **DR-13.** Valeurs par défaut chiffrées des réglages (A.7.3) et délais des portes (A.5.1).
- **DR-14.** ⚑ Dépendances à ajouter au tableau 4.2 du référentiel : `jose`, `openid-client`, `nodemailer`, Mailpit.
- **DR-15.** ⚑ `services/api/src/modules.ts` et `config.ts` sont des fichiers partagés ; format `ApiModule` (A.5.4), avec les champs `purge` et `dataReaderLogin` ; une variable `AZIZ_*` inconnue arrête le processus. Noms de variables alignés sur ceux que P5 propose quand ils existent (`AZIZ_HTTP_PORT`, `AZIZ_LOG_LEVEL`, `AZIZ_DB_*_URL_FILE`, `AZIZ_DB_DIRECT_HOST`, `AZIZ_SECRETS_KEY_DIR`, `AZIZ_SMTP_URL`) ; écarts : l'émetteur est déduit de `AZIZ_CELL_HOST`, et `AZIZ_KEYCLOAK_INTERNAL_URL` remplace l'adresse des seules clés.
- **DR-16.** ⚑ Le format de `AZIZ_AI_ENDPOINTS_FILE` est celui de P2 ; P1 n'en lit que trois champs. Les capacités du modèle ne figurant pas dans ce fichier, leurs valeurs par défaut viennent de `AZIZ_SETTINGS_DEFAULTS_FILE` (ajout de ce chapitre).
- **DR-17.** Premier exploitant inscrit par `migrate` d'après `AZIZ_AUTH_BOOTSTRAP_OPERATOR` ; son compte Keycloak est créé par `apply-realm.ts`.
- **DR-18.** Chiffres latins dans les trois langues ; liste blanche de licences de A.8.
- **DR-19.** Une adhésion `removed` redevient `active` sur la même ligne quand une nouvelle invitation est acceptée.
- **DR-20.** Valeurs de `run_steps.outcome` pendant une attente (A.6.5) : `pending_approval` pour une approbation, `uncertain` pour une tâche navigateur en cours.

### A.9.3 Points ouverts et faits non confirmés
1. pg-boss : mise en file dans la transaction de l'appelant, planifications multiples par file, installation du schéma par `migrate`. À vérifier à l'installation de la version figée à M0 ; replis au chapitre B.
2. Keycloak : appel d'envoi du courriel d'actions requises (durée de validité, adresse de retour), valeur exacte de `acr` après un second facteur, taille des jetons face à la limite d'un cookie. À confirmer à l'installation du realm, à M0.
3. Préfixes d'adresse d'OpenCloud sur l'origine unique, et collision éventuelle avec `/auth`, `/bff`, `/{locale}` : à confirmer par l'essai S1.
4. Forme du curseur des changements de fichiers, sondage ou événements : à confirmer par l'essai S6.
5. SDK MCP et spécification 2026-07-28 : à confirmer à l'installation du SDK (M4).
6. `SET LOCAL ROLE aziz_prov` donnant bien le contournement de la RLS, et `GRANT … WITH INHERIT FALSE, SET TRUE` : à prouver par le premier test de `with-system`. Repli : seconde poignée de connexion au nom de `aziz_prov` (`AZIZ_DB_PROV_URL_FILE`, nom déjà proposé par P5), hors PgBouncer.
7. Aucune route ne lève une suspension ; `invitations.token_digest` n'a aucun lecteur en version 1 ; aucune route ne modifie `quotas.*` avant P6. Trois manques du catalogue, laissés tels quels.
8. Version de Node (LTS active à M0) et de Next.js (nom du fichier d'interception) : à figer à M0.
# P1 — Chapitre B — Contrats

Ce chapitre fixe ce que le socle expose et ce qu'il consomme : 33 routes HTTP, la façade MCP et le contrat de `callTool()`, 8 files de tâches, 8 types de notification, les actions d'audit du socle, les signatures offertes aux cinq autres parties. Un contrat livré à M1 ne change plus ensuite, sauf ajout de champ optionnel (B.6.3). Les noms sont ceux du référentiel ; les rares noms que ce chapitre ajoute sont regroupés en B.7.1. Identifiants de contrat : `P1-Hnn` (route), `P1-Qnn` (file), `P1-Nnn` (notification) ; les chapitres C et D les citent.

## B.1 Routes HTTP

### B.1.1 Règles communes

1. **Adresse.** Toutes les routes sont servies par `api web` sur `https://{cellHost}`. `{T}` abrège `/api/v1/tenants/{tenantId}`. Aucune configuration CORS : le navigateur ne parle qu'à `{cellHost}`.
2. **Preuve d'identité.** Un seul moyen : l'en-tête `Authorization: Bearer <jeton>`. `api` n'accepte aucun cookie (donc aucune défense CSRF à écrire côté `api`) ; le portail tient le jeton dans sa session chiffrée et l'ajoute côté serveur. Jeton attendu sur `/api/*` : jeton d'accès OIDC du realm `aziz` de la cellule, audience `api`. Un jeton d'exécution `azr_…` présenté sur `/api/*` rend `401 auth.unauthenticated`, sauf sur P1-H30 et P1-H31 où il rend `403 forbidden.agent_cannot_approve`.
3. **Ordre des contrôles d'une route `{T}`** (le premier qui échoue répond) :
   1. `verifyToken(bearer, 'api')` → `401 auth.unauthenticated` ou `401 auth.token_expired` ;
   2. `resolveSubject(principal, tenantId)` : pas d'adhésion `active` pour ce `tenantId`, `tenantId` mal formé ou organisation inconnue → `404 forbidden.cross_tenant` (même réponse dans les trois cas : rien n'est révélé) ;
   3. état de l'organisation (règle 4) ;
   4. rôle minimal de la route, lu dans la matrice 6.3 par `authorize()` → `403 forbidden.role` ;
   5. MFA si la route la demande → `403 auth.mfa_required` ;
   6. validation du chemin, de la requête et du corps par schéma JSON → `400 validation.invalid`, `details.path` = pointeur JSON du premier champ fautif (ex. `/emails/3`) ;
   7. contrôles propres à la ressource (existence → `404 not_found`, plafond de rôle, état) ;
   8. effet et `append()` de l'événement d'audit dans la même transaction `withTenant`.
4. **État de l'organisation** (`tenant_settings.status`, copie locale de l'annuaire) : `active` → service normal ; `suspended` → toute route `{T}` rend `403 forbidden.policy` avec `details.reason = "tenant_suspended"`, sauf P1-H10 (export) et P1-H25 (suivi de l'export) ; `provisioning`, `deleting`, `deleted` → `404 forbidden.cross_tenant`. P1-H07 est écrite en entier et échappe à cette règle.
5. **Routes de l'exploitant** (écrites en entier, sans `{T}`) : `verifyToken` puis `principal.isOperator` (ligne dans `operators`, `disabled_at` nul) ; sinon `403 forbidden.role`, rendu avant toute lecture de l'annuaire. MFA où indiqué.
6. **Entrées.** Corps `application/json`, UTF-8, champs en `camelCase`, 1 Mo au plus (au-delà : `413 source.too_large`, `details.limitBytes = 1048576`). Tout schéma d'objet porte `additionalProperties: false` : un champ inconnu est une erreur `400`. Les paramètres de requête sont convertis par le validateur (`"true"` → booléen, `"50"` → entier).
7. **Sorties.** Chaque route déclare son schéma de réponse ; une propriété non déclarée est retirée à la sérialisation. Dates en ISO 8601 UTC (`2027-03-02T07:15:00.000Z`). Identifiants en UUID minuscules. Champ optionnel absent plutôt que `null`, sauf mention contraire. En-têtes posés sur toute réponse de `/api/*` : `X-Request-Id` (repris de la requête s'il a la forme d'un UUID, sinon créé par `newId()`), `Cache-Control: no-store` (sauf P1-H03).
8. **Erreurs.** Le corps d'une réponse d'erreur est un `ApiError`, tel quel, sans enveloppe : `{ "code", "messageKey", "retryable", "resource"?, "runId"?, "approvalId"?, "details"? }`, avec `messageKey = "errors.<code>"`. `api` ne traduit rien. Le statut HTTP est celui de la liste fermée (référentiel 9.1). Route inconnue ou méthode non servie : `404 not_found`.
9. **Listes.** `?cursor=&limit=` → `{ "items": [...], "nextCursor": "..." }` ; `nextCursor` est absent à la dernière page. `limit` : 1 à 200, 50 par défaut. Le curseur est opaque (clé de tri de la dernière ligne, en base64url) ; curseur illisible → `400 validation.invalid`, `details.path = "/cursor"`. Dans le catalogue du référentiel, une sortie notée `X[]` se lit `{ items: X[], nextCursor? }`.
10. **Idempotence.** Pas d'en-tête `Idempotency-Key` en version 1 : chaque route d'écriture est idempotente par sa clé naturelle, donnée dans les tableaux ci-dessous. Un rejeu qui ne change rien ne produit ni second effet ni second événement d'audit. La table `idempotency_keys` reste réservée à `callTool()`.
11. **Audit.** Les lectures ne sont pas auditées, sauf sous accès support (règle 12). Un refus à l'étape 4, 5 ou 7 d'une route d'écriture produit le même événement avec `outcome: 'denied'`. `via` vaut `portal` ou `extension` selon le client OIDC du jeton (`azp`), `api` pour tout autre client.
12. **Accès support.** Un exploitant porteur d'une approbation `support_access` accordée et non échue (P1-H11) peut appeler les routes `GET` de `{T}` de cette organisation, et elles seules. Son sujet est `{ kind: 'operator', support: { tenantId, approvalId, expiresAt } }`. Chaque appel produit `support_access.used` avec `detail.route` = gabarit de la route (ex. `GET {T}/audit`). Toute autre méthode rend `403 forbidden.role`.
13. **Journal technique.** Une ligne JSON par requête sur la sortie standard : `requestId`, `tenantId`, `route` (gabarit, jamais l'adresse réelle), `method`, `status`, `ms`, `subjectKind`, `via`. Jamais de corps, de valeur de requête, d'en-tête `Authorization`, d'adresse de courriel.
14. **Débit.** La limitation de débit est faite à l'entrée par P5 ; `api` n'en tient aucune. Un appelant traite tout `429` sans corps comme `rate.limited` (rejouable).

Erreurs communes, non répétées route par route :

| Situation | Code | HTTP | Rejouable |
|---|---|---|---|
| En-tête absent, jeton illisible, signature, émetteur ou audience invalides | `auth.unauthenticated` (avec `WWW-Authenticate: Bearer`) | 401 | non |
| Jeton expiré | `auth.token_expired` | 401 | oui, après rafraîchissement |
| Pas d'adhésion `active` pour le `tenantId` de l'adresse | `forbidden.cross_tenant` | 404 | non |
| Rôle insuffisant, ou exploitant attendu | `forbidden.role` | 403 | non |
| Session sans MFA sur une route marquée MFA | `auth.mfa_required` | 403 | non |
| Organisation suspendue | `forbidden.policy` | 403 | non |
| Entrée non conforme | `validation.invalid` | 400 | non |
| Corps de plus de 1 Mo | `source.too_large` | 413 | non |
| Keycloak ou OpenCloud injoignable pendant l'effet | `upstream.unavailable` | 502 | oui |
| Défaut non prévu | `internal`, `details.requestId` | 500 | oui |

### B.1.2 Définitions de schéma partagées

Schémas JSON au format draft-07 (celui du validateur intégré à Fastify). Les schémas de ce chapitre référencent ces définitions par `#/$defs/<nom>` ; elles vivent dans `packages/shared/src/schemas/`.

```json
{ "$defs": {
  "uuid":        { "type": "string", "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" },
  "slug":        { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$" },
  "email":       { "type": "string", "format": "email", "maxLength": 254 },
  "locale":      { "enum": ["fr", "ar", "en"] },
  "role":        { "enum": ["owner", "admin", "member", "guest"] },
  "isoDate":     { "type": "string", "format": "date-time" },
  "cursor":      { "type": "string", "minLength": 1, "maxLength": 512 },
  "limit":       { "type": "integer", "minimum": 1, "maximum": 200, "default": 50 },
  "actorRef":    { "type": "object", "additionalProperties": false, "required": ["kind", "id"],
                   "properties": { "kind": { "enum": ["user", "agent", "operator", "system"] }, "id": { "type": "string", "maxLength": 64 },
                                   "onBehalfOf": { "$ref": "#/$defs/uuid" } } },
  "resourceRef": { "type": "object", "additionalProperties": false, "required": ["tenantId", "type", "id"],
                   "properties": { "tenantId": { "$ref": "#/$defs/uuid" },
                     "type": { "enum": ["tenant", "member", "invitation", "settings", "space", "folder", "file", "table", "row", "source", "plan",
                                        "migration", "change_set", "agent", "run", "approval", "trigger", "skill", "browser_task", "recording",
                                        "web", "mail", "notification"] },
                     "id": { "type": "string", "minLength": 1, "maxLength": 512 }, "version": { "type": "string", "maxLength": 128 },
                     "sub": { "type": "object" } } },
  "apiError":    { "type": "object", "required": ["code", "messageKey", "retryable"],
                   "properties": { "code": { "type": "string" }, "messageKey": { "type": "string" }, "retryable": { "type": "boolean" },
                     "resource": { "$ref": "#/$defs/resourceRef" }, "runId": { "$ref": "#/$defs/uuid" }, "approvalId": { "$ref": "#/$defs/uuid" },
                     "details": { "type": "object", "additionalProperties": { "type": ["string", "number", "boolean"] } } } }
} }
```
Le format `email` et le format `date-time` viennent des formats du validateur ; s'ils ne sont pas chargés par défaut à l'installation, la tâche qui pose le serveur les active une fois, pour toutes les routes.

Valeurs d'exemple réutilisées dans tout le chapitre : organisation `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11` (slug `societe-pilote`, cellule `c1`, hôte `c1.aziz.example`) ; Salma, `owner`, compte `5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f` ; Karim, `member`, compte `7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70` ; exploitant `9e1b3f50-5d67-4092-b1c3-4d5e6f708192`.

### B.1.3 Plateforme et annuaire (P1-H01 à P1-H12)

| Id | Méthode et chemin | Appelant | Jalon | Droit | Audit | Idempotence |
|---|---|---|---|---|---|---|
| P1-H01 | `GET /healthz` | Sonde de vie | M1 | aucun | — | lecture |
| P1-H02 | `GET /readyz` | Sonde de disponibilité | M2 | aucun | — | lecture |
| P1-H03 | `GET /api/v1/directory/{slug}` | Portail, extension | E2 | public, débit limité à l'entrée | — | lecture |
| P1-H04 | `GET /api/v1/me` | Portail, extension | M1 | compte authentifié | `member.joined` par invitation acceptée | rejouable : `ensureMember` ne crée qu'une adhésion |
| P1-H05 | `POST /api/v1/tenants` | Exploitant | M2 | exploitant, MFA | `tenant.created`, puis `tenant.provisioned` en fin d'exécution | clé = `slug` ; même corps → mêmes `tenantId` et `runId` |
| P1-H06 | `GET /api/v1/tenants` | Exploitant | M2 | exploitant | — | lecture |
| P1-H07 | `GET /api/v1/tenants/{tenantId}/status` | Exploitant, portail | M2 | exploitant, ou `owner` de l'organisation | — | lecture |
| P1-H08 | `POST /api/v1/tenants/{tenantId}/suspend` | Exploitant | M2 | exploitant, MFA | `tenant.suspended` | déjà `suspended` → `204` sans effet |
| P1-H09 | `DELETE /api/v1/tenants/{tenantId}` | Exploitant | M6 | exploitant, MFA | `tenant.deleted` (`pending`, puis issue) | déjà `deleting` → même `runId` |
| P1-H10 | `POST {T}/export` | Portail | M6 | `owner`, MFA | `tenant.exported` (`pending`, puis issue) | un export par jour : même `runId` le même jour UTC |
| P1-H11 | `POST /api/v1/tenants/{tenantId}/support-access` | Exploitant | M2 | exploitant | `support_access.requested` | une demande `pending` par exploitant et par organisation |
| P1-H12 | `POST /mcp/{tenantId}/{server}` | Client MCP | M4 | jeton d'exécution ou jeton humain ; portées de l'outil | `tool.called` ou `tool.denied` | celle de l'outil (B.2) |

À M1, aucune route ne crée d'organisation : `provisionTenant()` est appelée par le script d'exploitation décrit aux chapitres A et C. P1-H05 arrive à M2 avec la table `operators`.

#### P1-H01 — `GET /healthz`
Répond tant que le processus tourne ; ne touche ni la base ni un service tiers ; n'écrit aucune ligne de journal. Servie par les trois commandes longues (`web`, `worker`, `parser`), sur le port d'écoute du processus.
```jsonc
// P1-H01 sortie 200
{ "type": "object", "required": ["status"], "properties": { "status": { "const": "ok" } } }
// P1-H01 exemple
GET /healthz  →  200 { "status": "ok" }
```

#### P1-H02 — `GET /readyz`
`200` si les trois contrôles passent, `503` sinon ; `503` dès la réception de `SIGTERM`, jusqu'à l'arrêt. Contrôles : `db` = `SELECT 1` en 1 s au plus sur la base de cellule (et sur la base globale pour `web`) ; `schema` = le nom de la dernière migration embarquée dans l'image figure dans `schema_migrations` (un schéma plus récent que l'image est accepté : règle N-1) ; `keys` = clés publiques de l'émetteur OIDC chargées (`web`) et clé maîtresse lisible (`web`, `worker` ; `parser` n'en a pas et rend `ok`). Résultat gardé 5 s dans le processus pour ne pas charger la base. Servie par `web`, `worker`, `parser`.
```jsonc
// P1-H02 sortie 200 ou 503
{ "type": "object", "required": ["status", "checks"], "properties": { "status": { "enum": ["ready", "not_ready"] },
  "checks": { "type": "object", "required": ["db", "schema", "keys"],
              "properties": { "db": { "enum": ["ok", "fail"] }, "schema": { "enum": ["ok", "fail"] }, "keys": { "enum": ["ok", "fail"] } } } } }
// P1-H02 exemple
GET /readyz  →  503 { "status": "not_ready", "checks": { "db": "ok", "schema": "fail", "keys": "ok" } }
```

#### P1-H03 — `GET /api/v1/directory/{slug}`
Seule route publique. Lit la base globale (`tenants` joint à `cells`, deux tables globales). Rend l'organisation si son statut est `active` ou `suspended` ; tout autre cas, slug mal formé compris, rend `404 not_found` (même réponse : pas d'énumération par la forme). Ne rend ni le nom ni le statut. En-tête `Cache-Control: public, max-age=300`. Avant E3, `cellHost` est toujours celui de la cellule unique.
- Erreurs propres : `not_found`, `rate.limited` (posée par l'entrée).
```jsonc
// P1-H03 paramètre de chemin
{ "type": "object", "required": ["slug"], "properties": { "slug": { "type": "string", "maxLength": 64 } } }
// P1-H03 sortie 200
{ "type": "object", "required": ["tenantId", "cellHost"], "properties": { "tenantId": { "$ref": "#/$defs/uuid" }, "cellHost": { "type": "string" } } }
// P1-H03 exemple
GET /api/v1/directory/societe-pilote  →  200 { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "cellHost": "c1.aziz.example" }
```

#### P1-H04 — `GET /api/v1/me`
Première route appelée par le portail et par l'extension après la connexion. Effets, dans l'ordre :
1. `ensureMember` pour chaque invitation `pending`, non échue, dont `kc_user_id` vaut le `sub` du jeton : l'invitation passe à `accepted`, la ligne `memberships` est créée avec le rôle de l'invitation, un événement `member.joined` et une notification `member.joined` (P1-N06) sont écrits, dans une transaction par organisation.
2. Pour chaque adhésion `active` dont `oc_user_id` est nul : appel du crochet `memberAdded` des étapes de provisionnement (B.6.2). Un échec d'OpenCloud ne fait pas échouer la route : `oc_user_id` reste nul, l'appel suivant réessaie.
3. Lecture des adhésions `active` par la politique `self_read` (variable `app.user_id` posée, `app.tenant_id` vide), jointes à `tenant_settings` pour `slug` et `name` ; seules les organisations `active` ou `suspended` sont rendues.
`user.id` = `sub` ; `email` et `displayName` viennent des revendications `email` et `name` du jeton ; `mfa` de `acr` ; `isOperator` de la table `operators`. Un compte sans adhésion reçoit `memberships: []`, jamais une erreur.
```jsonc
// P1-H04 sortie 200
{ "type": "object", "required": ["user", "memberships"], "properties": {
  "user": { "type": "object", "required": ["id", "email", "mfa", "isOperator"], "properties": { "id": { "$ref": "#/$defs/uuid" },
            "email": { "$ref": "#/$defs/email" }, "displayName": { "type": "string" }, "mfa": { "type": "boolean" }, "isOperator": { "type": "boolean" } } },
  "memberships": { "type": "array", "items": { "type": "object", "required": ["tenantId", "slug", "name", "role"], "properties": {
            "tenantId": { "$ref": "#/$defs/uuid" }, "slug": { "$ref": "#/$defs/slug" }, "name": { "type": "string" }, "role": { "$ref": "#/$defs/role" } } } } } }
// P1-H04 exemple
GET /api/v1/me  →  200
{ "user": { "id": "5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f", "email": "salma@pilote.example", "displayName": "Salma B.", "mfa": true, "isOperator": false },
  "memberships": [ { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "slug": "societe-pilote", "name": "Société Pilote", "role": "owner" } ] }
```

#### P1-H05 — `POST /api/v1/tenants`
Dans une transaction sur la base globale : insertion de `tenants` (`id = newId()`, `status = 'provisioning'`, `cell_id` = cellule courante jusqu'à E3 ; à E3, cellule `active` la moins remplie). Puis, dans une transaction sur la base de cellule, sous `withSystem('provision')` : la ligne `tenant_settings` (réglages par défaut, `status = 'provisioning'`), `startRun({ kind: 'provision', trigger: 'user', dedupeKey: 'provision:<tenantId>:create', input: { refs: [{ type: 'tenant' }], params: { op: 'create' } } })`, `enqueue('provision.tenant', …)` (P1-Q01), `append()` de `tenant.created`. C'est le corps de `provisionTenant()` (chapitre A, A.3.8) ; la route n'y ajoute que les contrôles. Aucun appel à Keycloak ni à OpenCloud ici : tout le reste est fait par la tâche de file. `ownerEmail` voyage dans la charge utile de cette tâche et finit dans l'invitation `owner` ; il n'entre ni dans l'annuaire, ni dans `runs.input`, ni dans l'audit.
- Rejeu : un `slug` déjà pris avec les mêmes `name`, `ownerEmail` et `locale`, organisation `provisioning` ou `active` → `202` avec les mêmes identifiants, et la tâche est remise en file si l'exécution est `failed`.
- Erreurs propres : `conflict.duplicate` (`slug` pris par une autre demande ; `details.field = "slug"`).
```jsonc
// P1-H05 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["name", "slug", "ownerEmail", "locale"], "properties": {
  "name": { "type": "string", "minLength": 1, "maxLength": 120 }, "slug": { "$ref": "#/$defs/slug" },
  "ownerEmail": { "$ref": "#/$defs/email" }, "locale": { "$ref": "#/$defs/locale" } } }
// P1-H05 sortie 202
{ "type": "object", "required": ["tenantId", "runId"], "properties": { "tenantId": { "$ref": "#/$defs/uuid" }, "runId": { "$ref": "#/$defs/uuid" } } }
// P1-H05 exemple
POST /api/v1/tenants  { "name": "Société Pilote", "slug": "societe-pilote", "ownerEmail": "salma@pilote.example", "locale": "fr" }
→ 202 { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "runId": "0193f2a1-8d10-7c22-a1b3-5e6f7a8b9c0d" }
```

#### P1-H06 — `GET /api/v1/tenants`
Lit la base globale seulement. Tri par `created_at` décroissant. Filtre `status` facultatif.
```jsonc
// P1-H06 requête
{ "type": "object", "additionalProperties": false, "properties": { "status": { "enum": ["provisioning", "active", "suspended", "deleting", "deleted"] },
  "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H06 sortie 200
{ "type": "object", "required": ["items"], "properties": { "nextCursor": { "$ref": "#/$defs/cursor" }, "items": { "type": "array", "items": {
  "type": "object", "required": ["tenantId", "slug", "name", "status", "cellId"], "properties": { "tenantId": { "$ref": "#/$defs/uuid" },
    "slug": { "$ref": "#/$defs/slug" }, "name": { "type": "string" }, "status": { "type": "string" }, "cellId": { "type": "string" } } } } } }
// P1-H06 exemple
GET /api/v1/tenants?status=provisioning  →  200
{ "items": [ { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "slug": "societe-pilote", "name": "Société Pilote", "status": "provisioning", "cellId": "c1" } ] }
```

#### P1-H07 — `GET /api/v1/tenants/{tenantId}/status`
`status` vient de `tenants.status` (base globale) ; `resources` de `tenant_resources` (base de cellule), une entrée par ligne existante. Les ressources paresseuses (`data_schema`, `data_roles`) n'apparaissent qu'après leur premier usage. Appelant non exploitant : adhésion `active` de rôle `owner` exigée, sinon `404 forbidden.cross_tenant` (non membre) ou `403 forbidden.role` (membre d'un autre rôle). Le portail sonde cette route toutes les 5 s pendant le provisionnement.
- Erreurs propres : `not_found` (organisation inconnue, pour l'exploitant).
```jsonc
// P1-H07 sortie 200
{ "type": "object", "required": ["status", "resources"], "properties": { "status": { "enum": ["provisioning", "active", "suspended", "deleting", "deleted"] },
  "resources": { "type": "array", "items": { "type": "object", "required": ["kind", "status"], "properties": {
    "kind": { "type": "string" }, "status": { "enum": ["pending", "ready", "failed", "deleted"] } } } } } }
// P1-H07 exemple
GET /api/v1/tenants/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11/status  →  200
{ "status": "provisioning", "resources": [ { "kind": "opencloud_space", "status": "ready" }, { "kind": "builtin_skills", "status": "pending" } ] }
```

#### P1-H08 — `POST /api/v1/tenants/{tenantId}/suspend`
Autorisée depuis `active` seulement. Écrit `tenants.status = 'suspended'` (base globale) puis `tenant_settings.status = 'suspended'` et l'événement d'audit (base de cellule). Les deux écritures sont idempotentes ; si la seconde échoue, la route rend `500` et l'exploitant rejoue. Effets de la suspension : règle commune 4 ; les tâches de file de l'organisation sont ignorées (B.3.1, règle 6). La levée d'une suspension n'a pas de route en version 1 (B.7.3).
- Erreurs propres : `not_found` (organisation inconnue, `provisioning`, `deleting` ou `deleted`).
```jsonc
// P1-H08 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["reason"], "properties": { "reason": { "type": "string", "minLength": 1, "maxLength": 200 } } }
// P1-H08 exemple
POST /api/v1/tenants/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11/suspend  { "reason": "impayé, dossier 2027-014" }  →  204
```

#### P1-H09 — `DELETE /api/v1/tenants/{tenantId}`
Autorisée depuis `active` ou `suspended`. Écrit `tenants.status = 'deleting'` et la copie locale, puis appelle `deprovisionTenant(tenantId)` : exécution `provision` avec `params.op = 'delete'`, `dedupeKey = 'provision:<tenantId>:delete'`, tâche P1-Q01. L'événement `tenant.deleted` est écrit avec `outcome: 'pending'` à la demande, puis `allowed` ou `failed` à la fin. Les lignes d'audit de l'organisation restent (ajout seul) ; la ligne `tenants` reste avec le statut `deleted` et son slug n'est pas réutilisable. L'exploitant suit l'avancement par P1-H06 (`?status=deleting`).
- Erreurs propres : `not_found` (inconnue, `provisioning` ou `deleted`) ; `validation.invalid` avec `details.path = "/confirmSlug"` si `confirmSlug` diffère du slug.
```jsonc
// P1-H09 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["confirmSlug"], "properties": { "confirmSlug": { "$ref": "#/$defs/slug" } } }
// P1-H09 sortie 202
{ "type": "object", "required": ["runId"], "properties": { "runId": { "$ref": "#/$defs/uuid" } } }
// P1-H09 exemple
DELETE /api/v1/tenants/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11  { "confirmSlug": "societe-pilote" }  →  202 { "runId": "0193f2b7-11aa-7d3c-8e4f-6a7b8c9d0e1f" }
```

#### P1-H10 — `POST {T}/export`
Sans corps. Démarre une exécution `provision` avec `params.op = 'export'` et `dedupeKey = 'provision:<tenantId>:export:<AAAA-MM-JJ>'` (jour UTC), puis la tâche P1-Q01. Servie aussi quand l'organisation est `suspended`. Le contenu de l'archive et son lieu de dépôt sont le contrat de P5 (fin de contrat, M6) ; à la fin, `runs.result = { file: ResourceRef }` et une notification `run.done` part vers l'`owner`. Suivi par P1-H25.
```jsonc
// P1-H10 sortie 202
{ "type": "object", "required": ["runId"], "properties": { "runId": { "$ref": "#/$defs/uuid" } } }
// P1-H10 exemple
POST /api/v1/tenants/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11/export  →  202 { "runId": "0193f2c0-42bb-7e4d-9f50-7b8c9d0e1f2a" }
```

#### P1-H11 — `POST /api/v1/tenants/{tenantId}/support-access`
Crée par `requestApproval()` une approbation `kind: 'support_access'`, `approvers: { role: 'owner' }`, `sensitive: true`, `args = { operatorId, hours, reason }`, `resource = { type: 'tenant', id: tenantId }`, `summaryKey = 'approvals.summary.support_access'`, `summaryParams = { hours }`, échéance de décision = `settings.approvals.expiryHours`, `idempotencyKey = 'support:<tenantId>:<operatorId>:<AAAA-MM-JJ>'`. Émet la notification `support_access.requested` (P1-N08). À l'accord (P1-H30) : `approvals.result = { grantedUntil }` avec `grantedUntil = decided_at + hours`, et un événement `support_access.granted`. L'approbation n'est pas consommée par l'usage : elle vaut jusqu'à `grantedUntil` (règle commune 12). L'`owner` la retrouve dans P1-H28, même décidée.
- Erreurs propres : `not_found` (organisation inconnue ou non `active`).
```jsonc
// P1-H11 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["reason", "hours"], "properties": {
  "reason": { "type": "string", "minLength": 1, "maxLength": 200 }, "hours": { "type": "integer", "minimum": 1, "maximum": 24 } } }
// P1-H11 sortie 202
{ "type": "object", "required": ["approvalId"], "properties": { "approvalId": { "$ref": "#/$defs/uuid" } } }
// P1-H11 exemple
POST /api/v1/tenants/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11/support-access  { "reason": "ticket 482 : import bloqué", "hours": 4 }
→ 202 { "approvalId": "0193f2d4-90cc-7f5e-a061-8c9d0e1f2a3b" }
```

P1-H12 (façade MCP) est décrite en B.2.4.

### B.1.4 Membres, réglages, audit, usage (P1-H13 à P1-H23)

| Id | Méthode et chemin | Appelant | Jalon | Droit | Audit | Idempotence |
|---|---|---|---|---|---|---|
| P1-H13 | `GET {T}/members` | Portail | M2 | `admin` | — | lecture |
| P1-H14 | `PATCH {T}/members/{userId}` | Portail | M2 | `admin`, MFA ; jamais au-dessus de son propre rôle | `member.role_changed` | même rôle → `200` sans événement |
| P1-H15 | `DELETE {T}/members/{userId}` | Portail | M2 | `admin`, MFA ; jamais un membre de rôle supérieur | `member.removed` (`pending`, puis issue) | déjà `removed` → `204` sans événement |
| P1-H16 | `POST {T}/invitations` | Portail | M2 | `admin`, MFA | `member.invited` par invitation créée | clé = `(tenant_id, lower(email))` tant que l'invitation est `pending` |
| P1-H17 | `GET {T}/invitations` | Portail | M2 | `admin` | — | lecture |
| P1-H18 | `DELETE {T}/invitations/{invitationId}` | Portail | M2 | `admin` | `invitation.revoked` | déjà `revoked` → `204` sans événement |
| P1-H19 | `GET {T}/settings` | Portail | M2 | `admin` | — | lecture |
| P1-H20 | `PATCH {T}/settings` | Portail | M2 | `admin`, MFA | `settings.updated` ; `secret.rotated` si `apiKey` est fourni | corps sans changement réel → `200` sans événement |
| P1-H21 | `PUT {T}/settings/ai-policy` | Portail | M2 | `owner`, MFA | `ai_policy.changed` | même valeur → `200` sans événement |
| P1-H22 | `GET {T}/audit` | Portail | M2 | `admin` | — | lecture |
| P1-H23 | `GET {T}/usage` | Portail, P6 | M4 | `admin` | — | lecture |

Règle du plafond de rôle, valable pour P1-H14, P1-H15 et P1-H16. Ordre : `guest` < `member` < `admin` < `owner`. Un `admin` ne peut ni donner le rôle `owner`, ni modifier ou retirer un `owner`. Le dernier `owner` `active` d'une organisation ne peut être ni rétrogradé ni retiré. Les deux refus rendent `403 forbidden.role`, avec `details.reason` valant `"above_own_role"` ou `"last_owner"`.

#### P1-H13 — `GET {T}/members`
Rend les adhésions de l'organisation, `active` d'abord puis `removed`, triées par `email`. `displayName` est absent tant que le membre ne s'est jamais connecté.
```jsonc
// P1-H13 requête
{ "type": "object", "additionalProperties": false, "properties": { "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H13 sortie 200 — élément « member », repris par P1-H14
{ "type": "object", "required": ["items"], "properties": { "nextCursor": { "$ref": "#/$defs/cursor" }, "items": { "type": "array", "items": {
  "type": "object", "required": ["userId", "email", "role", "status"], "properties": {
    "userId": { "$ref": "#/$defs/uuid" }, "email": { "$ref": "#/$defs/email" }, "displayName": { "type": "string" },
    "role": { "$ref": "#/$defs/role" }, "status": { "enum": ["active", "removed"] } } } } } }
// P1-H13 exemple
GET {T}/members?limit=2  →  200
{ "items": [ { "userId": "7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70", "email": "karim@pilote.example", "displayName": "Karim T.", "role": "member", "status": "active" },
             { "userId": "5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f", "email": "salma@pilote.example", "displayName": "Salma B.", "role": "owner", "status": "active" } ],
  "nextCursor": "c2FsbWFAcGlsb3RlLmV4YW1wbGU" }
```

#### P1-H14 — `PATCH {T}/members/{userId}`
Change le rôle d'un membre `active`. Dans la même transaction : mise à jour de `memberships.role`, événement `member.role_changed` avec `detail = { role, previousRole }`. Après la transaction, appel du crochet `memberAdded` (B.6.2) avec le nouveau rôle, pour que P2 ajuste le rôle dans l'espace OpenCloud ; la correspondance entre nos rôles et ceux de l'espace est à confirmer par l'essai S1 et appartient à P2. Le changement prend effet à la requête suivante du membre : le rôle est relu en base à chaque `resolveSubject`.
- Erreurs propres : `not_found` (`userId` sans adhésion `active`) ; `forbidden.role` (plafond de rôle).
```jsonc
// P1-H14 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["role"], "properties": { "role": { "$ref": "#/$defs/role" } } }
// P1-H14 sortie 200 : l'élément « member » de P1-H13
// P1-H14 exemple
PATCH {T}/members/7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70  { "role": "admin" }
→ 200 { "userId": "7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70", "email": "karim@pilote.example", "displayName": "Karim T.", "role": "admin", "status": "active" }
```

#### P1-H15 — `DELETE {T}/members/{userId}`
Retire un membre. L'accès aux fichiers doit tomber avant que la route ne réponde ; l'ordre est donc imposé :
1. transaction 1 : `append()` de `member.removed` avec `outcome: 'pending'` ;
2. appel du crochet `memberRemoved` de chaque étape de provisionnement (B.6.2) : P2 retire le compte de l'espace OpenCloud, P4 passe les embauches dont il est le mandant à `suspended` ;
3. transaction 2 : `memberships.status = 'removed'`, `removed_at = now()`, `append()` de `member.removed` avec `outcome: 'allowed'`.
Si l'étape 2 échoue : `append()` avec `outcome: 'failed'`, réponse `502 upstream.unavailable`, adhésion inchangée ; le rejeu est sûr, chaque crochet étant idempotent. Le compte Keycloak n'est ni supprimé ni désactivé : il peut appartenir à d'autres organisations de la cellule. Le jeton encore valide du membre retiré reçoit `404 forbidden.cross_tenant` dès la requête suivante. Les exécutions d'agent dont il est le mandant s'arrêtent à l'étape suivante (`forbidden.agent_inactive`, par `subjectForRun`). Un membre peut se retirer lui-même, sauf s'il est le dernier `owner`.
- Erreurs propres : `not_found` (aucune adhésion pour ce `userId`) ; `forbidden.role` (plafond de rôle) ; `upstream.unavailable`.
```jsonc
// P1-H15 exemple
DELETE {T}/members/7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70  →  204
```

#### P1-H16 — `POST {T}/invitations`
Invite de 1 à 500 adresses (import d'adresses compris : le portail lit le fichier et envoie la liste). La route ne fait que des écritures en base, puis répond `202` ; les comptes et les courriels sont faits par la file.
1. Les adresses sont mises en minuscules et dédoublonnées.
2. Pour chaque adresse, dans une seule transaction : déjà membre `active` → élément `{ email, status: 'accepted' }`, rien n'est créé ; invitation `pending` existante → son `invitationId` est rendu, rien n'est créé ; sinon insertion d'une invitation `pending` (`expires_at = now() + 7 jours`, `invited_by` = sujet), événement `member.invited` avec `detail = { role, invitationId }`, et `enqueue('notify.email', { invitationId }, { key: 'invite:<invitationId>' })` (P1-Q07).
3. La tâche de file crée le compte Keycloak s'il n'existe pas, écrit `kc_user_id`, et fait partir le courriel d'invitation (B.3.8).
Le rôle `owner` n'est pas invitable par cette route (schéma) : seule `provisionTenant` crée l'invitation de l'`owner`. L'adresse n'entre jamais dans le détail d'audit.
- Erreurs propres : `forbidden.role` (un `admin` ne peut inviter au-dessus de son rôle : sans objet tant que `owner` est hors schéma ; la règle reste testée).
```jsonc
// P1-H16 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["emails", "role"], "properties": {
  "emails": { "type": "array", "minItems": 1, "maxItems": 500, "items": { "$ref": "#/$defs/email" } },
  "role": { "enum": ["admin", "member", "guest"] } } }
// P1-H16 sortie 202
{ "type": "object", "required": ["items"], "properties": { "items": { "type": "array", "items": {
  "type": "object", "required": ["email", "status"], "properties": { "invitationId": { "$ref": "#/$defs/uuid" },
    "email": { "$ref": "#/$defs/email" }, "status": { "enum": ["pending", "accepted"] } } } } } }
// P1-H16 exemple
POST {T}/invitations  { "emails": ["karim@pilote.example", "Leila@Pilote.example"], "role": "member" }
→ 202 { "items": [ { "email": "karim@pilote.example", "status": "accepted" },
                   { "invitationId": "0193f301-5a6b-7c7d-8e8f-9a0b1c2d3e4f", "email": "leila@pilote.example", "status": "pending" } ] }
```

#### P1-H17 — `GET {T}/invitations`
Tri par `created_at` décroissant. Une invitation `pending` dont l'échéance est passée est rendue `expired` même si la purge quotidienne ne l'a pas encore marquée.
```jsonc
// P1-H17 requête
{ "type": "object", "additionalProperties": false, "properties": { "status": { "enum": ["pending", "accepted", "revoked", "expired"] },
  "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H17 sortie 200
{ "type": "object", "required": ["items"], "properties": { "nextCursor": { "$ref": "#/$defs/cursor" }, "items": { "type": "array", "items": {
  "type": "object", "required": ["invitationId", "email", "role", "status", "expiresAt"], "properties": {
    "invitationId": { "$ref": "#/$defs/uuid" }, "email": { "$ref": "#/$defs/email" }, "role": { "$ref": "#/$defs/role" },
    "status": { "enum": ["pending", "accepted", "revoked", "expired"] }, "expiresAt": { "$ref": "#/$defs/isoDate" } } } } } }
// P1-H17 exemple
GET {T}/invitations?status=pending  →  200
{ "items": [ { "invitationId": "0193f301-5a6b-7c7d-8e8f-9a0b1c2d3e4f", "email": "leila@pilote.example", "role": "member", "status": "pending", "expiresAt": "2027-03-09T08:00:00.000Z" } ] }
```

#### P1-H18 — `DELETE {T}/invitations/{invitationId}`
Passe une invitation `pending` à `revoked`. Le compte Keycloak éventuellement créé reste : sans adhésion, il n'ouvre rien (`memberships: []`). Une invitation `accepted` ne se révoque pas : on retire le membre par P1-H15.
- Erreurs propres : `not_found` (identifiant inconnu, ou invitation `accepted` ou `expired`).
```jsonc
// P1-H18 exemple
DELETE {T}/invitations/0193f301-5a6b-7c7d-8e8f-9a0b1c2d3e4f  →  204
```

#### P1-H19 — `GET {T}/settings`
Rend la ligne `tenant_settings` de l'organisation. `settings` a la forme complète `TenantSettings` ; `apiKeySecretId` est un identifiant, jamais la clé.
```jsonc
// P1-H19 sortie 200 — forme complète de TenantSettings, reprise par P1-H20
{ "type": "object", "required": ["locale", "aiPolicy", "settings"], "properties": {
  "locale": { "$ref": "#/$defs/locale" }, "aiPolicy": { "enum": ["local-only", "api-allowed"] },
  "settings": { "type": "object", "required": ["ai", "sharing", "extension", "approvals", "quotas", "retention"], "properties": {
    "ai": { "type": "object", "required": ["endpointId", "model", "contextWindow", "supportsTools", "supportsVision", "monthlyTokenCap"], "properties": {
      "endpointId": { "type": "string" }, "model": { "type": "string" }, "contextWindow": { "type": "integer" },
      "supportsTools": { "type": "boolean" }, "supportsVision": { "type": "boolean" }, "apiKeySecretId": { "$ref": "#/$defs/uuid" },
      "monthlyTokenCap": { "type": "integer" }, "transferAuthorizationRef": { "type": "string" } } },
    "sharing": { "type": "object", "required": ["external", "publicLinks"], "properties": {
      "external": { "enum": ["forbidden", "allowed"] }, "publicLinks": { "enum": ["forbidden", "allowed"] } } },
    "extension": { "type": "object", "required": ["allowedOrigins", "pollSeconds"], "properties": {
      "allowedOrigins": { "type": "array", "items": { "type": "string" } }, "pollSeconds": { "const": 30 } } },
    "approvals": { "type": "object", "required": ["expiryHours", "browserTaskExpiryHours"], "properties": {
      "expiryHours": { "type": "integer" }, "browserTaskExpiryHours": { "type": "integer" } } },
    "quotas": { "type": "object", "required": ["storageBytes", "monthlyAgentSteps"], "properties": {
      "storageBytes": { "type": "integer" }, "monthlyAgentSteps": { "type": "integer" } } },
    "retention": { "type": "object", "required": ["stepPayloadDays", "rowHistoryDays", "recordingDays", "rawZoneDays"], "properties": {
      "stepPayloadDays": { "type": "integer" }, "rowHistoryDays": { "type": "integer" }, "recordingDays": { "type": "integer" }, "rawZoneDays": { "type": "integer" } } } } } } }
// P1-H19 exemple
GET {T}/settings  →  200
{ "locale": "fr", "aiPolicy": "local-only", "settings": {
    "ai": { "endpointId": "local-1", "model": "modele-local", "contextWindow": 32768, "supportsTools": true, "supportsVision": false, "monthlyTokenCap": 100000000 },
    "sharing": { "external": "forbidden", "publicLinks": "forbidden" }, "extension": { "allowedOrigins": [], "pollSeconds": 30 },
    "approvals": { "expiryHours": 72, "browserTaskExpiryHours": 48 }, "quotas": { "storageBytes": 107374182400, "monthlyAgentSteps": 20000 },
    "retention": { "stepPayloadDays": 30, "rowHistoryDays": 30, "recordingDays": 30, "rawZoneDays": 7 } } }
```
Les valeurs chiffrées de `quotas`, `monthlyTokenCap` et `contextWindow` de cet exemple sont illustratives ; les valeurs par défaut posées au provisionnement sont celles du chapitre A.

#### P1-H20 — `PATCH {T}/settings`
Mise à jour partielle. `settings` suit la sémantique « fusion » : un objet fourni est fusionné section par section, un tableau fourni remplace l'ancien, `null` est refusé. Seuls les champs du schéma ci-dessous sont modifiables par un `admin`. Hors de portée de cette route, donc refusés par le schéma : `aiPolicy` et `ai.transferAuthorizationRef` (P1-H21), `ai.monthlyTokenCap` et `quotas.*` (posés par l'exploitant puis par P6, couture 35), `ai.contextWindow`, `ai.supportsTools`, `ai.supportsVision` (recopiés de la liste de points d'accès de l'exploitant quand `endpointId` ou `model` change), `extension.pollSeconds` (valeur fixe).
- `ai.endpointId` doit figurer dans la liste tenue par l'exploitant, sinon `400` avec `details.path = "/settings/ai/endpointId"`. Si `ai_policy` vaut `local-only` et que le point d'accès n'est pas marqué local dans cette liste : `403 forbidden.policy`, `details.reason = "ai_policy"`.
- `ai.apiKey` est un champ d'écriture seule : la valeur est scellée par `seal(tx, 'ai_api_key', plain)`, son identifiant écrit dans `ai.apiKeySecretId`, un événement `secret.rotated` avec `detail = { purpose: 'ai_api_key', keyId }` est ajouté. La valeur n'est jamais rendue, ni journalisée.
- `extension.allowedOrigins` : origines `https` exactes, sans chemin ; 50 au plus.
- `sharing` : si une de ses deux valeurs change, la route appelle d'abord, hors transaction, le crochet `settingsChanged` des étapes de provisionnement (B.6.2 ; P2 y branche `applySharingPolicy`, M2), puis écrit les réglages. Échec d'OpenCloud : `502 upstream.unavailable`, rien n'est écrit ; le rejeu est sûr. Tant que P2 ne livre pas ce crochet, la valeur est enregistrée et sert seulement au contrôle de `files.share`.
- Événement `settings.updated` : `detail.keys` = chemins pointés des champs réellement changés, joints par des virgules (ex. `"sharing.external,approvals.expiryHours"`), sans aucune valeur. `updated_by` et `updated_at` sont écrits.
- Les autres parties lisent toujours les réglages par `getSettings(tx)` : aucun cache en mémoire, donc effet à la requête suivante sur toutes les répliques.
- Erreurs propres : `forbidden.policy`, `upstream.unavailable`.
```jsonc
// P1-H20 entrée (corps)
{ "type": "object", "additionalProperties": false, "minProperties": 1, "properties": {
  "locale": { "$ref": "#/$defs/locale" },
  "settings": { "type": "object", "additionalProperties": false, "minProperties": 1, "properties": {
    "ai": { "type": "object", "additionalProperties": false, "properties": {
      "endpointId": { "type": "string", "minLength": 1, "maxLength": 64 }, "model": { "type": "string", "minLength": 1, "maxLength": 120 },
      "apiKey": { "type": "string", "minLength": 8, "maxLength": 512 } } },
    "sharing": { "type": "object", "additionalProperties": false, "properties": {
      "external": { "enum": ["forbidden", "allowed"] }, "publicLinks": { "enum": ["forbidden", "allowed"] } } },
    "extension": { "type": "object", "additionalProperties": false, "properties": {
      "allowedOrigins": { "type": "array", "maxItems": 50, "uniqueItems": true,
                          "items": { "type": "string", "pattern": "^https://[a-z0-9.-]+(:[0-9]{1,5})?$", "maxLength": 255 } } } },
    "approvals": { "type": "object", "additionalProperties": false, "properties": {
      "expiryHours": { "type": "integer", "minimum": 1, "maximum": 168 }, "browserTaskExpiryHours": { "type": "integer", "minimum": 1, "maximum": 168 } } },
    "retention": { "type": "object", "additionalProperties": false, "properties": {
      "stepPayloadDays": { "type": "integer", "minimum": 1, "maximum": 365 }, "rowHistoryDays": { "type": "integer", "minimum": 1, "maximum": 365 },
      "recordingDays": { "type": "integer", "minimum": 1, "maximum": 365 }, "rawZoneDays": { "type": "integer", "minimum": 1, "maximum": 30 } } } } } } }
// P1-H20 sortie 200 : la forme de P1-H19, après mise à jour
// P1-H20 exemple
PATCH {T}/settings  { "settings": { "approvals": { "expiryHours": 48 }, "extension": { "allowedOrigins": ["https://portail.fournisseur.example"] } } }
→ 200 { "locale": "fr", "aiPolicy": "local-only", "settings": { "approvals": { "expiryHours": 48, "browserTaskExpiryHours": 48 }, "…": "…" } }
```

#### P1-H21 — `PUT {T}/settings/ai-policy`
Seul chemin pour changer `tenant_settings.ai_policy`. Passer à `api-allowed` exige `transferAuthorizationRef` (référence de l'autorisation de transfert, R-50) : absent → `400` avec `details.path = "/transferAuthorizationRef"`. La référence est écrite dans `settings.ai.transferAuthorizationRef`. Revenir à `local-only` n'exige rien et laisse la référence en place. Événement `ai_policy.changed` avec `detail = { aiPolicy, transferAuthorizationRef }`. L'effet est immédiat pour `chat()` (P2), qui relit la politique à chaque appel.
```jsonc
// P1-H21 entrée (corps)
{ "type": "object", "additionalProperties": false, "required": ["aiPolicy"], "properties": {
  "aiPolicy": { "enum": ["local-only", "api-allowed"] }, "transferAuthorizationRef": { "type": "string", "minLength": 1, "maxLength": 120 } } }
// P1-H21 sortie 200
{ "type": "object", "required": ["aiPolicy"], "properties": { "aiPolicy": { "enum": ["local-only", "api-allowed"] }, "transferAuthorizationRef": { "type": "string" } } }
// P1-H21 exemple
PUT {T}/settings/ai-policy  { "aiPolicy": "api-allowed", "transferAuthorizationRef": "INPDP-2027-0042" }
→ 200 { "aiPolicy": "api-allowed", "transferAuthorizationRef": "INPDP-2027-0042" }
```

#### P1-H22 — `GET {T}/audit`
Lit `audit_events` sous RLS : seules les lignes de l'organisation ; les lignes à `tenant_id` nul ne sortent jamais par cette route. Tri `at` décroissant puis `id`. Par défaut `from` = maintenant − 7 jours et `to` = maintenant ; l'intervalle ne dépasse pas 92 jours (sinon `400`, `details.path = "/from"`). `actor` filtre sur `actor_id` exact ; `action` sur le nom d'action exact.
Export : avec l'en-tête `Accept: text/csv`, la route rend tout l'intervalle en flux, sans pagination, en UTF-8 avec marque d'ordre d'octets, 100 000 lignes au plus (au-delà : `413 data.row_limit`, sans corps partiel). Colonnes, dans l'ordre : `id, at, actorKind, actorId, onBehalfOf, via, action, outcome, resourceType, resourceId, runId, approvalId, requestId, detail` (`detail` en JSON sur une cellule). Toute valeur commençant par `=`, `+`, `-` ou `@` est précédée d'une apostrophe.
- Erreurs propres : `data.row_limit` (export seulement).
```jsonc
// P1-H22 requête
{ "type": "object", "additionalProperties": false, "properties": { "from": { "$ref": "#/$defs/isoDate" }, "to": { "$ref": "#/$defs/isoDate" },
  "actor": { "type": "string", "maxLength": 64 }, "action": { "type": "string", "pattern": "^[a-z_]+\\.[a-z_]+$" },
  "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H22 sortie 200 (JSON) — AuditEvent, plus id et at
{ "type": "object", "required": ["items"], "properties": { "nextCursor": { "$ref": "#/$defs/cursor" }, "items": { "type": "array", "items": {
  "type": "object", "required": ["id", "at", "cell", "actor", "via", "action", "outcome", "detail"], "properties": {
    "id": { "$ref": "#/$defs/uuid" }, "at": { "$ref": "#/$defs/isoDate" }, "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" },
    "actor": { "$ref": "#/$defs/actorRef" }, "via": { "enum": ["portal", "api", "mcp", "extension", "system", "opencloud"] },
    "action": { "type": "string" }, "outcome": { "enum": ["allowed", "denied", "approved", "rejected", "failed", "pending"] },
    "resource": { "$ref": "#/$defs/resourceRef" }, "runId": { "$ref": "#/$defs/uuid" }, "approvalId": { "$ref": "#/$defs/uuid" },
    "requestId": { "type": "string" }, "detail": { "type": "object" } } } } } }
// P1-H22 exemple
GET {T}/audit?action=member.role_changed&limit=1  →  200
{ "items": [ { "id": "0193f310-0a1b-7c2d-8e3f-4a5b6c7d8e9f", "at": "2027-03-02T09:12:44.120Z", "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "cell": "c1",
    "actor": { "kind": "user", "id": "5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f" }, "via": "portal", "action": "member.role_changed", "outcome": "allowed",
    "resource": { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "type": "member", "id": "7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70" },
    "requestId": "0193f310-09ff-7aaa-9bbb-0c1d2e3f4a5b", "detail": { "role": "admin", "previousRole": "member" } } ] }
```

#### P1-H23 — `GET {T}/usage`
Agrège `usage_events` du mois demandé (bornes en UTC ; mois courant par défaut) par `(kind, model)`. `caps` reprend les plafonds de `settings` ; le volume de stockage consommé n'est pas rendu en version 1 (il vient d'OpenCloud ; quotas unifiés par P6 à M6). P6 (abonnements, couture 35) lit le même agrégat par appel de fonction en processus, sans jeton de service. Le comptage lui-même commence à M4 ; avant, la route n'existe pas.
```jsonc
// P1-H23 requête
{ "type": "object", "additionalProperties": false, "properties": { "month": { "type": "string", "pattern": "^[0-9]{4}-(0[1-9]|1[0-2])$" } } }
// P1-H23 sortie 200
{ "type": "object", "required": ["month", "items", "caps"], "properties": { "month": { "type": "string" },
  "items": { "type": "array", "items": { "type": "object", "required": ["kind", "quantity"], "properties": {
    "kind": { "enum": ["tokens_in", "tokens_out", "agent_step", "agent_minute"] }, "quantity": { "type": "integer" }, "model": { "type": "string" } } } },
  "caps": { "type": "object", "required": ["monthlyTokenCap", "monthlyAgentSteps", "storageBytes"], "properties": {
    "monthlyTokenCap": { "type": "integer" }, "monthlyAgentSteps": { "type": "integer" }, "storageBytes": { "type": "integer" } } } } }
// P1-H23 exemple
GET {T}/usage?month=2027-03  →  200
{ "month": "2027-03", "items": [ { "kind": "tokens_in", "quantity": 1840220, "model": "modele-local" }, { "kind": "tokens_out", "quantity": 212904, "model": "modele-local" },
    { "kind": "agent_step", "quantity": 412 } ], "caps": { "monthlyTokenCap": 100000000, "monthlyAgentSteps": 20000, "storageBytes": 107374182400 } }
```

### B.1.5 Exécutions, approbations, notifications (P1-H24 à P1-H33)

| Id | Méthode et chemin | Appelant | Jalon | Droit | Audit | Idempotence |
|---|---|---|---|---|---|---|
| P1-H24 | `GET {T}/runs` | Portail | M1 | `admin` : toutes ; `member` : les siennes ; `guest` : refus | — | lecture |
| P1-H25 | `GET {T}/runs/{runId}` | Portail | M1 | idem ; exécution d'autrui → `404` | — | lecture |
| P1-H26 | `GET {T}/runs/{runId}/steps/{seq}` | Portail | M1 | idem | — | lecture |
| P1-H27 | `POST {T}/runs/{runId}/cancel` | Portail | M1 | idem | `run.cancelled` | déjà `cancelled` → `204` sans événement |
| P1-H28 | `GET {T}/approvals` | Portail, extension | M1 | `member+` | — | lecture |
| P1-H29 | `GET {T}/approvals/{approvalId}` | Portail, extension | M1 | approbateur désigné | — | pose `viewed_at` une seule fois |
| P1-H30 | `POST {T}/approvals/{approvalId}/decision` | Portail, extension | M1 | approbateur désigné ; humain seulement | `approval.decided` | même décision du même membre → même réponse |
| P1-H31 | `POST {T}/approval-batches/{batchId}/decision` | Portail | M4 | approbateur de toutes les lignes ; humain seulement | `approval.decided` par ligne | ne touche que les lignes encore `pending` |
| P1-H32 | `GET {T}/notifications` | Portail, extension | M1 | `member+`, les siennes | — | lecture |
| P1-H33 | `POST {T}/notifications/{notificationId}/read` | Portail, extension | M1 | destinataire | — | déjà lue → `204` |

« Les siennes » : `runs.actor_kind = 'user'` et `runs.actor_id` = identifiant du sujet. Une exécution d'agent n'est visible que d'un `admin` ou d'un `owner`, mandant compris (matrice 6.3). `guest` reçoit `403 forbidden.role` sur P1-H24 à P1-H27.

Formes communes aux réponses de cette section :
```jsonc
// « runSummary » — jamais input.params, jamais result, jamais de contenu
{ "type": "object", "required": ["runId", "kind", "status", "actor", "trigger", "cost", "createdAt"], "properties": {
  "runId": { "$ref": "#/$defs/uuid" },
  "kind": { "enum": ["provision", "index", "import", "plan", "dry_run", "migration", "assistant", "agent", "recording", "file_import"] },
  "status": { "enum": ["queued", "running", "waiting_approval", "waiting_browser", "done", "failed", "stopped_budget", "stopped_expired", "cancelled"] },
  "actor": { "$ref": "#/$defs/actorRef" }, "trigger": { "enum": ["user", "schedule", "file_change", "agent", "system"] },
  "agentId": { "$ref": "#/$defs/uuid" }, "parentRunId": { "$ref": "#/$defs/uuid" }, "errorCode": { "type": "string" },
  "cost": { "type": "object", "required": ["steps", "tokensIn", "tokensOut", "minutes"], "properties": {
    "steps": { "type": "integer" }, "tokensIn": { "type": "integer" }, "tokensOut": { "type": "integer" }, "minutes": { "type": "integer" } } },
  "waiting": { "type": "object", "required": ["kind", "refId", "until"], "properties": {
    "kind": { "enum": ["approval", "browser_task"] }, "refId": { "$ref": "#/$defs/uuid" }, "until": { "$ref": "#/$defs/isoDate" } } },
  "createdAt": { "$ref": "#/$defs/isoDate" }, "startedAt": { "$ref": "#/$defs/isoDate" }, "finishedAt": { "$ref": "#/$defs/isoDate" } } }
// « stepSummary » — une ligne de run_steps sans payload
{ "type": "object", "required": ["seq", "kind", "key", "outcome", "startedAt"], "properties": {
  "seq": { "type": "integer" }, "kind": { "enum": ["model", "tool", "wait"] }, "key": { "type": "string" }, "tool": { "type": "string" },
  "resource": { "$ref": "#/$defs/resourceRef" }, "outcome": { "enum": ["ok", "error", "pending_approval", "uncertain", "skipped"] },
  "errorCode": { "type": "string" }, "approvalId": { "$ref": "#/$defs/uuid" }, "durationMs": { "type": "integer" },
  "tokensIn": { "type": "integer" }, "tokensOut": { "type": "integer" }, "startedAt": { "$ref": "#/$defs/isoDate" }, "finishedAt": { "$ref": "#/$defs/isoDate" } } }
// « approvalSummary » — jamais args
{ "type": "object", "required": ["approvalId", "kind", "status", "resource", "summaryKey", "summaryParams", "sensitive", "requestedBy", "expiresAt", "createdAt", "canDecide"],
  "properties": { "approvalId": { "$ref": "#/$defs/uuid" }, "kind": { "enum": ["tool_call", "change_set", "migration", "browser_task", "support_access"] },
  "status": { "enum": ["pending", "approved", "rejected", "expired"] }, "tool": { "type": "string" }, "resource": { "$ref": "#/$defs/resourceRef" },
  "summaryKey": { "type": "string" }, "summaryParams": { "type": "object", "additionalProperties": { "type": ["string", "number"] } },
  "sensitive": { "type": "boolean" }, "batchId": { "type": "string" }, "requestedBy": { "$ref": "#/$defs/actorRef" }, "runId": { "$ref": "#/$defs/uuid" },
  "expiresAt": { "$ref": "#/$defs/isoDate" }, "createdAt": { "$ref": "#/$defs/isoDate" }, "decidedBy": { "$ref": "#/$defs/uuid" },
  "decidedAt": { "$ref": "#/$defs/isoDate" }, "canDecide": { "type": "boolean" } } }
```
`cost.minutes` n'a pas de colonne : c'est l'arrondi supérieur de `finished_at` (ou maintenant) moins `started_at`, en minutes ; `0` tant que l'exécution n'a pas démarré. `waiting` n'est présent que dans les statuts `waiting_approval` et `waiting_browser`. `canDecide` est vrai si l'approbation est `pending`, non échue, et si le sujet en est un approbateur désigné.

#### P1-H24 — `GET {T}/runs`
Tri par `created_at` décroissant (index `runs_status` ou `runs_agent`). Filtres facultatifs `kind`, `agentId`, `status`. Pour un `member`, le filtre « les siennes » s'ajoute d'office.
```jsonc
// P1-H24 requête
{ "type": "object", "additionalProperties": false, "properties": { "kind": { "type": "string", "maxLength": 32 }, "agentId": { "$ref": "#/$defs/uuid" },
  "status": { "type": "string", "maxLength": 32 }, "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H24 sortie 200 : { items: runSummary[], nextCursor? }
// P1-H24 exemple
GET {T}/runs?kind=agent&status=waiting_approval  →  200
{ "items": [ { "runId": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a", "kind": "agent", "status": "waiting_approval",
    "actor": { "kind": "agent", "id": "0193f2e0-aaaa-7bbb-8ccc-0d1e2f3a4b5c", "onBehalfOf": "5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f" }, "trigger": "user",
    "agentId": "0193f2e0-aaaa-7bbb-8ccc-0d1e2f3a4b5c", "cost": { "steps": 7, "tokensIn": 41200, "tokensOut": 3100, "minutes": 3 },
    "waiting": { "kind": "approval", "refId": "0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b", "until": "2027-03-05T07:20:00.000Z" },
    "createdAt": "2027-03-02T07:15:00.000Z", "startedAt": "2027-03-02T07:15:01.000Z" } ] }
```

#### P1-H25 — `GET {T}/runs/{runId}`
Rend l'exécution, ses références d'entrée, son résultat et la liste de ses étapes sans `payload`, triées par `seq`, 1 000 au plus (`stepsTruncated` vrai au-delà). Règle imposée à toutes les parties : `runs.result` et `runs.input` ne portent jamais de contenu, seulement des références (`ResourceRef`), des compteurs et des codes ; le contenu d'une exécution vit dans `run_steps.payload`. C'est ce qui permet de rendre `result` ici. Servie aussi à l'`owner` d'une organisation `suspended` (suivi de l'export).
- Erreurs propres : `not_found` (exécution inconnue, ou invisible pour l'appelant).
```jsonc
// P1-H25 sortie 200
{ "type": "object", "required": ["run", "steps", "stepsTruncated"], "properties": {
  "run": { "description": "runSummary, plus les trois champs ci-dessous", "type": "object", "properties": {
    "input": { "type": "object", "required": ["refs"], "properties": { "refs": { "type": "array", "items": { "$ref": "#/$defs/resourceRef" } } } },
    "budget": { "type": "object", "properties": { "maxSteps": { "type": "integer" }, "maxTokens": { "type": "integer" }, "maxMinutes": { "type": "integer" }, "maxRunsPerDay": { "type": "integer" } } },
    "result": { "type": "object" } } },
  "steps": { "type": "array", "maxItems": 1000, "items": { "description": "stepSummary" } }, "stepsTruncated": { "type": "boolean" } } }
// P1-H25 exemple
GET {T}/runs/0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a  →  200
{ "run": { "runId": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a", "kind": "agent", "status": "waiting_approval", "…": "…",
           "input": { "refs": [ { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "type": "folder", "id": "oc-folder-factures" } ] },
           "budget": { "maxSteps": 40, "maxTokens": 400000, "maxMinutes": 20 } },
  "steps": [ { "seq": 1, "kind": "model", "key": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:1:0", "outcome": "ok", "durationMs": 2140, "tokensIn": 5200, "tokensOut": 310, "startedAt": "2027-03-02T07:15:01.000Z", "finishedAt": "2027-03-02T07:15:03.140Z" },
             { "seq": 2, "kind": "tool", "key": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:1:1", "tool": "files.list", "outcome": "ok", "durationMs": 180, "startedAt": "2027-03-02T07:15:03.200Z", "finishedAt": "2027-03-02T07:15:03.380Z" } ],
  "stepsTruncated": false }
```

#### P1-H26 — `GET {T}/runs/{runId}/steps/{seq}`
Rend une étape avec son `payload` : réponse du modèle, arguments d'outil, résultat d'outil. C'est la seule route du socle qui rend du contenu de trace ; elle est sous RLS et suit la visibilité de l'exécution. Après la purge (`settings.retention.stepPayloadDays`, 30 jours par défaut), `payload` vaut `null` et `payloadPurged` vaut vrai. Le `payload` ne contient jamais de jeton : `callTool()` retire tout champ d'en-tête d'autorisation avant d'écrire.
- Erreurs propres : `not_found` (exécution invisible, ou `seq` inconnu).
```jsonc
// P1-H26 chemin
{ "type": "object", "required": ["runId", "seq"], "properties": { "runId": { "$ref": "#/$defs/uuid" }, "seq": { "type": "integer", "minimum": 1 } } }
// P1-H26 sortie 200 : stepSummary, plus
{ "type": "object", "required": ["payload", "payloadPurged"], "properties": { "payload": { "type": ["object", "null"] }, "payloadPurged": { "type": "boolean" } } }
// P1-H26 exemple
GET {T}/runs/0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a/steps/2  →  200
{ "seq": 2, "kind": "tool", "key": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:1:1", "tool": "files.list", "outcome": "ok", "durationMs": 180,
  "startedAt": "2027-03-02T07:15:03.200Z", "finishedAt": "2027-03-02T07:15:03.380Z",
  "payload": { "args": { "folderId": "oc-folder-factures" }, "result": { "status": "ok", "data": { "items": [ "…" ] } } }, "payloadPurged": false }
```

#### P1-H27 — `POST {T}/runs/{runId}/cancel`
Annulable depuis `queued`, `running`, `waiting_approval`, `waiting_browser`. Dans une transaction : `finishRun(tx, runId, { status: 'cancelled' })` (B.6.1), qui révoque les jetons d'exécution (`run_tokens.revoked_at`), passe l'approbation attendue à `expired` avec un événement `approval.expired`, et écrit `run.cancelled` avec `detail = { kind, status }` où `status` est le statut d'avant. Aucun processus n'est tué : l'étape en cours se termine, puis la tâche `run.step` suivante lit `cancelled` et s'arrête. Un `member` ne peut annuler que ses propres exécutions ; une exécution d'agent, seulement un `admin` ou un `owner`.
- Erreurs propres : `not_found` ; `run.not_cancellable` (statut `done`, `failed`, `stopped_budget` ou `stopped_expired`).
```jsonc
// P1-H27 exemple
POST {T}/runs/0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a/cancel  →  204
POST {T}/runs/0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a/cancel  (exécution « done »)
→ 409 { "code": "run.not_cancellable", "messageKey": "errors.run.not_cancellable", "retryable": false, "runId": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a" }
```

#### P1-H28 — `GET {T}/approvals`
Approbations visibles du sujet : celles dont il est approbateur désigné (présent dans `approver_user_ids`, ou rôle au moins égal à `approver_role`), celles demandées par une exécution dont il est le mandant ou l'auteur, et toutes celles de l'organisation s'il est `admin` ou `owner`. `mine=true` ne garde que celles dont il est approbateur désigné : c'est le filtre de la boîte d'approbations et de l'extension. `status` vaut `pending` par défaut. Tri : `pending` par `expires_at` croissant, les autres par `decided_at` décroissant. Une approbation `pending` dont l'échéance est passée est rendue `expired`. La liste ne porte jamais `args`.
```jsonc
// P1-H28 requête
{ "type": "object", "additionalProperties": false, "properties": { "status": { "enum": ["pending", "approved", "rejected", "expired"], "default": "pending" },
  "mine": { "type": "boolean", "default": false }, "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "$ref": "#/$defs/limit" } } }
// P1-H28 sortie 200 : { items: approvalSummary[], nextCursor? }
// P1-H28 exemple
GET {T}/approvals?mine=true  →  200
{ "items": [ { "approvalId": "0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b", "kind": "tool_call", "status": "pending", "tool": "data.write_rows",
    "resource": { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "type": "table", "id": "factures" },
    "summaryKey": "approvals.summary.data.write_rows", "summaryParams": { "table": "factures", "opCount": 3 }, "sensitive": false,
    "requestedBy": { "kind": "agent", "id": "0193f2e0-aaaa-7bbb-8ccc-0d1e2f3a4b5c", "onBehalfOf": "5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f" },
    "runId": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a", "expiresAt": "2027-03-05T07:20:00.000Z", "createdAt": "2027-03-02T07:20:00.000Z", "canDecide": true } ] }
```

#### P1-H29 — `GET {T}/approvals/{approvalId}`
Rend l'approbation avec ses arguments exacts (`args`, tels que stockés, donc tels qu'ils seront exécutés), leur empreinte `argsDigest`, et `preview` (un `ResourceRef` vers l'aperçu : lot de changements, plan, tâche navigateur ; le portail va le chercher par la route de la partie concernée). Réservée aux approbateurs désignés parce que `args` peut contenir des valeurs de données : un `admin` non désigné reçoit `403 forbidden.role` ; tout autre membre `404 not_found`. Premier appel d'un approbateur : `viewed_at = now()` est écrit, une fois ; il sert à mesurer le délai d'accord (`latencyMs`). Le texte affiché à l'approbateur vient de `summaryKey` et `summaryParams`, calculés par le serveur à la demande ; aucun texte produit par un agent n'est rendu comme description.
- Erreurs propres : `not_found` ; `forbidden.role`.
```jsonc
// P1-H29 sortie 200
{ "type": "object", "required": ["approval"], "properties": {
  "approval": { "description": "approvalSummary, plus args et argsDigest", "type": "object", "required": ["args", "argsDigest"],
                "properties": { "args": {}, "argsDigest": { "type": "string", "pattern": "^[0-9a-f]{64}$" }, "viewedAt": { "$ref": "#/$defs/isoDate" } } },
  "preview": { "$ref": "#/$defs/resourceRef" } } }
// P1-H29 exemple
GET {T}/approvals/0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b  →  200
{ "approval": { "approvalId": "0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b", "kind": "tool_call", "status": "pending", "tool": "data.write_rows", "…": "…",
    "args": { "table": "factures", "ops": [ { "op": "insert", "values": { "numero": "F-2027-031", "montant_ttc": 1190.5 } } ] },
    "argsDigest": "9b2f6c1d0e3a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9001122334", "viewedAt": "2027-03-02T07:41:10.000Z" },
  "preview": { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "type": "change_set", "id": "0193f321-3d4e-7f50-b16c-7d8e9f0a1b2c" } }
```

#### P1-H30 — `POST {T}/approvals/{approvalId}/decision`
Contrôles, dans l'ordre, après les contrôles communs :
1. sujet humain : tout sujet autre que `kind: 'user'` (jeton d'exécution, exploitant sous accès support) → `403 forbidden.agent_cannot_approve`, avec un événement `approval.decided` d'issue `denied` ;
2. approbateur désigné, de rôle `member` au moins → sinon `403 forbidden.role` ;
3. statut : `pending` et non échue → décision ; échue ou `expired` → `410 approval.expired` ; déjà décidée par le même membre avec la même décision → `200` et la même réponse, sans effet ; déjà décidée autrement → `409 conflict.duplicate`.
Effets, dans une seule transaction : `status`, `decided_by` (toujours un `UserId` humain : contrainte en base), `decided_at`, `selected_items`, `reason` ; événement `approval.decided` avec `outcome` valant `approved` ou `rejected` et `detail = { kind, tool, argsDigest, decision, latencyMs, selectedCount }` (`latencyMs` = `decided_at − viewed_at`, `null` si l'approbation n'a jamais été ouverte) ; notification `approval.decided` (P1-N02) ; reprise de l'exécution selon le tableau ci-dessous. La décision n'exécute jamais l'action elle-même : c'est le rappel du même outil avec `ctx.approvalId` qui la consomme (B.2.3).

| `kind` | Accord | Refus |
|---|---|---|
| `tool_call`, `change_set`, `migration` | `resumeRun(tx, runId, { approvalId, decision: 'approve' })` si l'exécution attend cette approbation | `resumeRun(tx, runId, { approvalId, decision: 'reject' })` ; le rappel de l'outil rendra `approval.rejected` |
| `browser_task` | aucune reprise : l'exécution reste `waiting_browser` jusqu'au résultat de l'extension | `resumeRun` avec `decision: 'reject'` ; P4 passe la tâche navigateur à `rejected` |
| `support_access` | `approvals.result = { grantedUntil }`, événement `support_access.granted` | rien de plus |

Une approbation sans `run_id` (demandée par un humain, ex. application d'une migration depuis le portail) n'a pas d'exécution à reprendre : la partie qui l'a demandée lit le statut à son prochain appel. Un membre peut décider une approbation qu'il a lui-même demandée s'il en est approbateur désigné (pilote à un seul `admin`). `selectedItems` (sous-ensemble accepté d'un lot) est stocké tel quel ; la partie qui a demandé l'approbation l'interprète.
- Erreurs propres : `forbidden.agent_cannot_approve`, `approval.expired`, `conflict.duplicate`, `not_found`.
```jsonc
// P1-H30 entrée (corps) — ApprovalDecision
{ "type": "object", "additionalProperties": false, "required": ["decision"], "properties": { "decision": { "enum": ["approve", "reject"] },
  "selectedItems": { "type": "array", "maxItems": 1000, "items": { "type": "string", "maxLength": 100 } }, "reason": { "type": "string", "maxLength": 500 } } }
// P1-H30 sortie 200
{ "type": "object", "required": ["status"], "properties": { "status": { "enum": ["approved", "rejected"] } } }
// P1-H30 exemple
POST {T}/approvals/0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b/decision  { "decision": "approve" }  →  200 { "status": "approved" }
POST {T}/approvals/0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b/decision  (jeton azr_…)
→ 403 { "code": "forbidden.agent_cannot_approve", "messageKey": "errors.forbidden.agent_cannot_approve", "retryable": false, "approvalId": "0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b" }
```

#### P1-H31 — `POST {T}/approval-batches/{batchId}/decision`
Décide en une fois toutes les lignes encore `pending` et non échues portant ce `batch_id`. Tout ou rien, dans une transaction : si une seule ligne `pending` est `is_sensitive` → `409 approval.sensitive_in_batch`, rien n'est décidé ; si le sujet n'est pas approbateur désigné de chacune → `403 forbidden.role`, rien n'est décidé. Chaque ligne décidée reçoit les effets de P1-H30 (événement `approval.decided` avec `detail.batchId`, notification, reprise). `latencyMs` d'une ligne de lot : depuis le plus ancien `viewed_at` du lot, `null` si aucune ligne n'a été ouverte. Mesure de fatigue (M4) : les compteurs d'accords par membre et par jour et le délai médian se calculent sur ces événements ; aucun autre stockage.
- Erreurs propres : `approval.sensitive_in_batch`, `forbidden.agent_cannot_approve`, `not_found` (aucune approbation ne porte ce `batchId`).
```jsonc
// P1-H31 chemin et entrée (corps)
{ "type": "object", "required": ["batchId"], "properties": { "batchId": { "type": "string", "minLength": 1, "maxLength": 100 } } }
{ "type": "object", "additionalProperties": false, "required": ["decision"], "properties": { "decision": { "enum": ["approve", "reject"] }, "reason": { "type": "string", "maxLength": 500 } } }
// P1-H31 sortie 200
{ "type": "object", "required": ["decided"], "properties": { "decided": { "type": "integer", "minimum": 0 } } }
// P1-H31 exemple
POST {T}/approval-batches/0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:lot-1/decision  { "decision": "approve" }  →  200 { "decided": 12 }
```

#### P1-H32 — `GET {T}/notifications`
Notifications du sujet, tri par `created_at` décroissant. `unread=true` ne garde que celles dont `read_at` est nul (index `notifications_unread`). `unreadCount` compte toutes les non lues du sujet, quel que soit le filtre : c'est le chiffre de la pastille. Ici `limit` vaut 20 par défaut et 100 au plus. Une notification ne porte que `type`, `resource` et `params` ; le portail compose le texte avec les clés `notifications.<type>.title` et `.body`. Le portail sonde cette route ; l'extension aussi, pour sa pastille (canal `extension`).
```jsonc
// P1-H32 requête
{ "type": "object", "additionalProperties": false, "properties": { "unread": { "type": "boolean", "default": false },
  "cursor": { "$ref": "#/$defs/cursor" }, "limit": { "type": "integer", "minimum": 1, "maximum": 100, "default": 20 } } }
// P1-H32 sortie 200
{ "type": "object", "required": ["items", "unreadCount"], "properties": { "unreadCount": { "type": "integer" }, "nextCursor": { "$ref": "#/$defs/cursor" },
  "items": { "type": "array", "items": { "type": "object", "required": ["notificationId", "type", "resource", "params", "channels", "createdAt"], "properties": {
    "notificationId": { "$ref": "#/$defs/uuid" }, "type": { "type": "string" }, "resource": { "$ref": "#/$defs/resourceRef" },
    "params": { "type": "object", "additionalProperties": { "type": ["string", "number"] } },
    "channels": { "type": "array", "items": { "enum": ["portal", "email", "extension"] } },
    "readAt": { "$ref": "#/$defs/isoDate" }, "createdAt": { "$ref": "#/$defs/isoDate" } } } } } }
// P1-H32 exemple
GET {T}/notifications?unread=true&limit=1  →  200
{ "unreadCount": 3, "items": [ { "notificationId": "0193f322-4e5f-7061-c27d-8e9f0a1b2c3d", "type": "approval.requested",
    "resource": { "tenantId": "0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11", "type": "approval", "id": "0193f321-2c3d-7e4f-a05b-6c7d8e9f0a1b" },
    "params": { "kind": "tool_call", "tool": "data.write_rows" }, "channels": ["portal", "email"], "createdAt": "2027-03-02T07:20:00.000Z" } ],
  "nextCursor": "MDE5M2YzMjItNGU1Zg" }
```

#### P1-H33 — `POST {T}/notifications/{notificationId}/read`
Pose `read_at = now()` si nul. La notification d'un autre membre rend `404 not_found`.
```jsonc
// P1-H33 exemple
POST {T}/notifications/0193f322-4e5f-7061-c27d-8e9f0a1b2c3d/read  →  204
```

## B.2 Outils MCP : registre, `callTool()`, façade

### B.2.1 Ce que P1 livre
P1 ne possède aucun outil métier. Il livre ce par quoi passent tous les outils des autres parties : `registerTool()` (M1), `callTool()` (M1), la façade HTTP P1-H12 et `mintRunToken()` (M4), et trois outils d'essai qui n'existent que dans les tests (B.2.6). Ce que `callTool()` garantit à chaque outil, sans que son auteur l'écrive : entrée validée, portée et octroi jugés, clé d'idempotence tenue, approbation demandée puis vérifiée, teintes levées, événement d'audit écrit, étape de trace écrite.

### B.2.2 Contrat d'enregistrement

Signature du référentiel, complétée d'un troisième paramètre facultatif (B.7.1) :
```ts
declare function registerTool<I, O>(spec: ToolSpec, handler: (subject: Subject, input: I, ctx: ToolCallContext) => Promise<O>, hooks?: ToolHooks<I>): void;
type ToolCallPlan = { action: Action; resource: ResourceRef; extraScopes?: Scope[]; sink?: ToolSpec['sink'] };
type ApprovalDraft = Pick<ApprovalRequest, 'kind' | 'resource' | 'summaryKey' | 'summaryParams' | 'sensitive'>
  & Partial<Pick<ApprovalRequest, 'preview' | 'approvers' | 'batchId'>>;
type ToolHooks<I> = {
  describe?(subject: Subject, input: I): ToolCallPlan;            // pur, synchrone, sans accès à la base ; appelé au temps 3
  approval?(tx: Tx, subject: Subject, tool: string, input: I, ctx: ToolCallContext & { pendingApprovalId: ApprovalId }): Promise<ApprovalDraft>;
                                                              // appelé au temps 5, dans la transaction qui crée l'approbation
  outsideEffect?: boolean };                                  // vrai : l'effet sort de la base (OpenCloud, courrier, navigateur) ; deux transactions, jamais rejoué
```
Le crochet `approval` est le point d'accroche par lequel une partie décrit elle-même l'action à approuver (« action structurée décrite par le serveur », R-22). Il reçoit l'identifiant que portera l'approbation (`pendingApprovalId`) et peut écrire par `tx` les lignes d'aperçu qui s'y rattachent : le lot de changements de `data.write_rows` (P3 y branche `describeDataApproval`), la ligne `browser_tasks` de `browser.run_skill` (P4), les contrôles du destinataire externe de `files.share` (P2). Il lève une `AzizError` pour refuser l'action avant toute demande : la transaction est annulée avec tout ce qu'il y a écrit, aucune approbation n'est créée, l'erreur devient le résultat de l'outil. Il est idempotent sur la clé effective et ne fait aucun appel réseau.

Contrôles faits par `registerTool()` ; un échec lève une exception au démarrage du processus (donc en CI) :

| n° | Règle | Motif |
|---|---|---|
| 1 | `spec.name` suit `^[a-z]+\.[a-z]+(_[a-z]+)*$` et n'est pas déjà enregistré | Forme pointée unique (référentiel 4.3) |
| 2 | `spec.server` ∈ `workspace`, `data`, `agents`, `browser`, `mail` | Un registre, cinq serveurs |
| 3 | `spec.inputSchema` est de type `object`, porte `additionalProperties: false` et une `description` non vide de 1 024 caractères au plus | `ToolSpec` n'a pas de champ de description : la description donnée au modèle est `inputSchema.description` |
| 4 | `spec.writes` vrai ⇒ `inputSchema.required` contient `idempotencyKey`, déclaré `{ "type": "string", "minLength": 8, "maxLength": 200 }` | R-24 |
| 5 | `spec.sink = 'external'` ⇒ `spec.approval = 'always'` | Tout puits externe est soumis à approbation |
| 6 | `spec.writes` faux ⇒ `spec.approval = 'never'` et `spec.sink = 'none'` | Un outil de lecture n'a ni effet ni approbation |
| 7 | Chaque valeur de `spec.scopes` appartient au type `Scope` ; une liste vide rend l'outil appelable par un sujet `agent` seulement | Cas de `skills.list` et `skills.read` |
| 8 | `spec.outputSchema` est de type `object` | Le résultat est validé avant d'être rendu |

Sans `hooks.describe`, `callTool()` déduit l'action et la ressource par convention, sur les noms d'arguments du catalogue :

| Premier argument présent, dans cet ordre | Ressource |
|---|---|
| `fileId` | `{ type: 'file', id: fileId, version: versionId? }` |
| `parentId`, puis `folderId` | `{ type: 'folder', id }` |
| `table` | `{ type: 'table', id: table }` |
| `changeSetId` ; `planId` ; `skillId` ; `taskId` | `change_set` ; `plan` ; `skill` ; `browser_task` |
| `messageId`, puis `draftId` | `{ type: 'mail', id }` |
| aucun | selon le serveur : `workspace` → `space`, `data` → `table`, `agents` → `skill`, `browser` → `web`, `mail` → `mail`, avec `id: '*'` |

Action par convention : verbe du nom d'outil `delete` → `delete` ; `share` → `share` ; `send` → `send` ; `run` → `run` ; `apply` → `migrate` ; sinon `write` si `spec.writes`, `read` autrement. Un outil dont la portée ou le puits dépend des arguments fournit `describe` : `data.write_rows` rend `extraScopes: ['data:delete']` si une opération supprime ; `files.share` rend `extraScopes: ['external:send']` et `sink: 'external'` si le destinataire est hors organisation ; `browser.run_skill` rend `extraScopes: ['external:send']` si le skill a une étape `submits`. Un outil qui veut un genre d'approbation, des approbateurs ou un aperçu propres fournit `approval` : `browser.run_skill` rend `kind: 'browser_task'`, `approvers: { userIds: [destinataire] }` et `preview` = la tâche navigateur.

### B.2.3 Contrat d'appel

`callTool(subject, name, args, ctx)` ne lève jamais : tout échec revient en `{ status: 'error', error: ApiError }`. Les huit temps, avec le résultat exact de chaque refus :

| Temps | Contrôle | Résultat si le contrôle échoue | Audit |
|---|---|---|---|
| 1 | Outil enregistré ; par la façade, servi par le `server` de l'adresse | `not_found` | aucun |
| 2 | `args` conforme à `inputSchema` | `validation.invalid`, `details.path` | aucun |
| 3 | Plan (`describe` ou convention), puis `authorize(subject, plan.action, plan.resource, { sink, taint, approvalId, alwaysApprove })` sur `spec.scopes` ∪ `plan.extraScopes` ; le puits effectif est `plan.sink ?? spec.sink` | `forbidden.scope`, `forbidden.grant`, `forbidden.role`, `forbidden.agent_inactive`, `forbidden.cross_tenant` | `tool.denied` |
| 4 | Outil d'écriture : lecture de `idempotency_keys` pour la clé effective | même empreinte et `done` ⇒ le résultat enregistré est rendu tel quel, sans effet ni nouvel événement ; `in_progress` ou `uncertain` ⇒ `step.uncertain`, et la clé passe à `uncertain` ; autre empreinte ⇒ `conflict.idempotency_mismatch` | `tool.denied` pour les deux erreurs |
| 5 | Approbation requise ? (règle ci-dessous) | sans `ctx.approvalId` : `pending_approval` (exécution présente) ou `approval.required` (pas d'exécution) ; avec : `approval.rejected`, `approval.expired`, `approval.digest_mismatch`, `approval.consumed`, `not_found` | `approval.requested` à la création ; `tool.denied` pour les erreurs |
| 6 | Exécution du gestionnaire, 120 s au plus | `AzizError` levée ⇒ son `ApiError` ; autre exception ⇒ `internal` ; délai dépassé ⇒ `upstream.unavailable`, ou `step.uncertain` si `outsideEffect` | `tool.called`, `outcome: 'failed'` |
| 7 | Teintes : `spec.taints` levées sur l'exécution après un résultat `ok` | — | — |
| 8 | `append()` de `tool.called` | — | `tool.called`, `outcome: 'allowed'` |

Règles de détail :
1. **Clé effective.** `ctx.idempotencyKey` si présent, sinon `args.idempotencyKey`. La boucle impose toujours la sienne, `<runId>:<seq>:<n° d'appel>` : le modèle ne choisit pas la clé.
2. **Empreinte des arguments.** `args_digest = digestOf(args sans le champ idempotencyKey)`, c'est-à-dire le SHA-256 de `canonicalJson()` (chapitre A). La même fonction sert à `idempotency_keys.args_digest` et à `approvals.args_digest`.
3. **Approbation requise** si l'une des conditions est vraie : `spec.approval = 'always'` ; `spec.approval = 'by_scope'` et une portée de `spec.scopes` ∪ `plan.extraScopes` figure dans `subject.approvalScopes` ; règle des trois : puits effectif `external` et l'exécution porte `taint_private` et `taint_untrusted`. Pour un sujet humain, seul `always` joue.
4. **Création de l'approbation** (temps 5, première fois), dans une seule transaction : `pendingApprovalId = newId()` ; `draft` = retour de `hooks.approval`, ou à défaut `{ kind: 'tool_call', resource: plan.resource, summaryKey: 'approvals.summary.' + name, summaryParams: {}, sensitive: false }` ; puis insertion de l'approbation sous cet identifiant, par le code de `requestApproval()`, avec `requestedBy: actorOf(subject)`, `runId`, `stepKey` = clé effective, `tool: name`, `args`, les champs de `draft`, `expiresAt` et `idempotencyKey` = clé effective. `approvers` : `draft.approvers` ; sinon, pour un agent, `agent_hires.approver_user_ids` de son embauche ; sinon `{ role: 'admin' }`. `expiresAt` : maintenant + `settings.approvals.expiryHours`, ou `browserTaskExpiryHours` si `draft.kind = 'browser_task'`. Le texte montré à l'approbateur ne vient jamais du modèle : clé i18n et paramètres calculés par le serveur à partir d'`args`.
5. **Rejeu en attente.** Le même appel rejoué avant la décision retrouve la même approbation (`approvals.idempotency_key` unique) et rend le même `pending_approval`. `callTool()` ne suspend rien : c'est l'appelant (la boucle) qui appelle `waitFor()`.
6. **Appel après accord.** Même `name`, mêmes `args`, `ctx.approvalId`. Contrôles : approbation de la même organisation et du même outil ; `status = 'approved'` ; `args_digest` identique ; `consumed_at` nul ; non échue. `consumed_at = now()` est posé dans la transaction de l'effet (la transaction 1 d'un outil `outsideEffect`). Une approbation encore `pending` rend de nouveau `pending_approval`.
7. **Transactions.** Outil d'écriture sans `outsideEffect` : `callTool()` ouvre une transaction `withTenant` pour les temps 4 à 8. Les portes s'emboîtent (chapitre A, A.5.1) : un `withTenant` ou un `withTenantData` appelé par le gestionnaire rejoint cette transaction. Ligne `idempotency_keys` (`done`, `result`), `consumed_at`, effet, événement métier de l'outil, teintes, étape de trace et `tool.called` sont donc validés ensemble, ou pas du tout. Si le gestionnaire lève, tout est annulé (la clé n'existe pas, l'approbation reste utilisable) et `callTool()` écrit `tool.called` d'issue `failed` dans une transaction à part. Un tel gestionnaire ne fait aucun appel réseau ; `withSystem` et `withFreeSql` y sont refusés. Outil avec `outsideEffect` : transaction 1 = clé `in_progress`, `consumed_at`, `tool.called` d'issue `pending` ; gestionnaire exécuté hors transaction ; transaction 2 = clé `done` et `result` (succès ou erreur connue), teintes, étape, `tool.called` d'issue `allowed` ou `failed`. Une panne entre les deux, un délai dépassé ou une issue inconnue laissent la clé `in_progress` : le rejeu rend `step.uncertain`, la clé passe à `uncertain`, rien n'est rejoué sans décision humaine. Outil de lecture : gestionnaire hors transaction, puis un seul `tool.called`.
8. **Teintes.** Lecture de `runs.taint_private` et `taint_untrusted` au temps 3 ; écriture au temps 7, jamais remise à faux. Sans `ctx.runId`, pas de teinte (appel humain direct).
9. **Trace.** Avec `ctx.runId`, `callTool()` écrit lui-même l'étape de genre `tool` par `recordStep()` (B.6.1), dans la transaction de l'effet : `key` = clé effective, `tool`, `resource`, `outcome`, `error_code`, `approval_id` quand le résultat est `pending_approval`, `duration_ms`, `payload = { args, result }`. L'appelant peut réécrire cette étape avec la même `key` : c'est une mise à jour, sans double compte. Appel sans clé par la façade (outil de lecture) : `key = <runId>:mcp:<newId()>`. Aucun jeton n'entre dans `payload`.
10. **État de l'exécution.** Avec `ctx.runId`, l'exécution doit être `running` ; `stopped_budget` rend `budget.exceeded`. Le calcul du budget est à la boucle (P4).
11. **Limites par défaut.** Entrée : 1 Mo. Sortie `data` : 256 Ko sérialisés ; au-delà, `source.too_large` (défaut de l'outil, à corriger par son auteur). Durée : 120 s. Un outil peut être plus strict dans son gestionnaire, jamais plus large.
12. **Sujet humain.** Portées par équivalence de rôle (`scopesForRole`) ; pas d'octrois ; `via` = `portal`. L'assistant ne reçoit que des outils de lecture (référentiel 8.5).
13. **Détail d'audit.** `tool.called` et `tool.denied` : `{ tool, server, status, errorCode, idempotencyKey }`, `status` ∈ `ok`, `pending_approval`, `error` ; ressource = `plan.resource` ; `runId` et `approvalId` renseignés.

### B.2.4 P1-H12 — `POST /mcp/{tenantId}/{server}`

Façade sans état sur le registre, pour les appelants hors processus (M4). Une requête = un message JSON-RPC 2.0 ; réponse `application/json` unique ; ni session, ni flux, ni `GET`. Elle n'ajoute aucune règle : elle traduit vers `callTool()`.
- **Jeton.** `Authorization: Bearer azr_…` (jeton d'exécution, B.2.5 : sujet `agent` reconstruit par `subjectForRun`), ou jeton OIDC humain d'audience `api` (sujet `user`, `via: 'mcp'`). Pas d'audience `mcp` distincte dans le realm en version 1 : l'autorisation de clients MCP tiers est reportée (R-20). Jeton absent ou invalide : `401` avec un corps `ApiError` ; `tenantId` du jeton d'exécution différent de celui de l'adresse : `404 forbidden.cross_tenant` et événement `auth.token_rejected` (`reason: 'tenant_mismatch'`).
- **Serveur.** `server` ∈ `workspace`, `data`, `agents`, `browser`, `mail` ; autre valeur : `404 not_found`.
- **Méthodes servies.** `server/discover`, `tools/list`, `tools/call`. Toute autre méthode : erreur JSON-RPC `-32601`. Message mal formé : `-32600`.
- **`tools/list`.** Rend les outils du serveur que le sujet peut appeler (portées de `spec.scopes` toutes possédées) : `name`, `description` (= `inputSchema.description`), `inputSchema`, `outputSchema`. Un outil hors portée n'est pas listé.
- **`tools/call`.** `params = { name, arguments, _meta? }` → `callTool(subject, name, arguments, { runId, approvalId: _meta?.['aziz/approvalId'], via: 'mcp' })`. L'identifiant d'approbation voyage dans `_meta` et non dans les arguments, pour que l'empreinte des arguments reste celle qui a été approuvée.
- **Résultat.** Le `ToolResult` entier est rendu deux fois : en contenu structuré (`structuredContent`) et en bloc de texte JSON (`content[0].text`) ; `isError` vaut vrai pour `status: 'error'` seulement. `pending_approval` n'est pas une erreur.
- **Limites.** Corps de 1 Mo ; 120 s ; débit limité à l'entrée (P5).
- **À confirmer à l'installation du SDK officiel** (aucun essai de phase 0 ne couvre la façade) : forme exacte de `server/discover`, en-têtes `Mcp-Method` et `Mcp-Name`, champ `resultType`, champs `ttlMs` et `cacheScope` de `tools/list`, nom du champ de contenu structuré, règles de nommage de `_meta`. Ces points sont rapportés par la simulation 1 sur la spécification 2026-07-28 ; la tâche de la façade les lit dans le SDK et ne les réécrit pas à la main. Repli si le SDK n'est pas prêt pour cette version : façade repoussée, sans effet sur M1 à M3, puisque la boucle appelle `callTool()` en processus.
```jsonc
// P1-H12 corps (enveloppe JSON-RPC ; le détail de params est celui du SDK)
{ "type": "object", "required": ["jsonrpc", "method"], "properties": { "jsonrpc": { "const": "2.0" }, "id": { "type": ["string", "integer"] },
  "method": { "enum": ["server/discover", "tools/list", "tools/call"] }, "params": { "type": "object" } } }
// P1-H12 exemple : outil d'écriture soumis à approbation, premier appel
POST /mcp/0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11/workspace      Authorization: Bearer azr_…
{ "jsonrpc": "2.0", "id": 7, "method": "tools/call", "params": { "name": "files.delete",
  "arguments": { "fileId": "oc-file-8841", "idempotencyKey": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:4:1" } } }
→ 200 { "jsonrpc": "2.0", "id": 7, "result": { "isError": false,
    "structuredContent": { "status": "pending_approval", "approvalId": "0193f330-7a8b-7c9d-8e0f-1a2b3c4d5e6f", "expiresAt": "2027-06-18T06:02:00.000Z" },
    "content": [ { "type": "text", "text": "{\"status\":\"pending_approval\",\"approvalId\":\"0193f330-7a8b-7c9d-8e0f-1a2b3c4d5e6f\",\"expiresAt\":\"2027-06-18T06:02:00.000Z\"}" } ] } }
// P1-H12 exemple : même appel après accord
{ "jsonrpc": "2.0", "id": 8, "method": "tools/call", "params": { "name": "files.delete", "_meta": { "aziz/approvalId": "0193f330-7a8b-7c9d-8e0f-1a2b3c4d5e6f" },
  "arguments": { "fileId": "oc-file-8841", "idempotencyKey": "0193f320-1b2c-7d3e-9f4a-5b6c7d8e9f0a:4:1" } } }
→ 200 { "jsonrpc": "2.0", "id": 8, "result": { "isError": false, "structuredContent": { "status": "ok", "data": { "trashed": true } }, "content": [ "…" ] } }
```

### B.2.5 Jeton d'exécution (M4)

| Point | Contrat |
|---|---|
| Forme | `azr_` suivi de 43 caractères base64url (32 octets tirés par `node:crypto`) ; opaque, sans revendication |
| Émission | `mintRunToken(runId, ttlSeconds = 900)` : rend le jeton en clair une seule fois ; n'écrit que son empreinte SHA-256 dans `run_tokens` (`expires_at = now() + ttl`) |
| Qui l'émet | La boucle seule (P4), pour un client MCP hors processus ; inutile en processus |
| Vérification | Empreinte cherchée dans `run_tokens` : ligne présente, `expires_at` à venir, `revoked_at` nul, `tenant_id` égal à celui de l'adresse ; puis `subjectForRun(runId)` |
| Renouvellement | Nouveau `mintRunToken` par la boucle ; plusieurs jetons valides par exécution sont admis |
| Révocation | `finishRun()` pose `revoked_at` sur tous les jetons de l'exécution, quel que soit le statut final |
| Interdits | Jamais transmis à un MCP externe, jamais écrit dans `run_steps.payload`, un journal ou un événement d'audit ; refusé sur `/api/*` |
| Purge | Lignes échues depuis plus d'un jour supprimées par `purge.daily` |

### B.2.6 Outils d'essai du socle

Trois outils enregistrés par les tests de `platform/mcp/` et par eux seuls ; aucun n'entre dans le registre d'un processus de production. Ils couvrent les quatre contrôles obligatoires par outil (refus sans portée, refus hors octroi, événement d'audit, rejeu de la même clé sans second effet), l'approbation et la règle des trois. Leur « note » est une ligne d'une table temporaire du test, désignée comme une ressource `file`.

| Outil | Description donnée au modèle | Portée | Appro. | Idem. | Teintes ; puits |
|---|---|---|---|---|---|
| `test.read_note` | « Lit une note d'essai par son identifiant. » | `files:read` | jamais | — | `private`, `untrusted` ; aucun |
| `test.write_note` | « Écrit le texte d'une note d'essai. » | `files:write` | portée | oui | — ; interne |
| `test.send_note` | « Envoie une note d'essai hors de l'organisation. » | `external:send` | toujours | oui | — ; externe (`outsideEffect`) |

```jsonc
// test.read_note — entrée, sortie
{ "type": "object", "additionalProperties": false, "required": ["fileId"], "description": "Lit une note d'essai par son identifiant.",
  "properties": { "fileId": { "type": "string", "minLength": 1, "maxLength": 64 } } }
{ "type": "object", "required": ["text"], "properties": { "text": { "type": "string" } } }
// test.write_note — entrée, sortie
{ "type": "object", "additionalProperties": false, "required": ["fileId", "text", "idempotencyKey"], "description": "Écrit le texte d'une note d'essai.",
  "properties": { "fileId": { "type": "string", "minLength": 1, "maxLength": 64 }, "text": { "type": "string", "maxLength": 2000 },
                  "idempotencyKey": { "type": "string", "minLength": 8, "maxLength": 200 } } }
{ "type": "object", "required": ["written"], "properties": { "written": { "const": true } } }
// test.send_note — entrée, sortie
{ "type": "object", "additionalProperties": false, "required": ["fileId", "to", "idempotencyKey"], "description": "Envoie une note d'essai hors de l'organisation.",
  "properties": { "fileId": { "type": "string", "minLength": 1, "maxLength": 64 }, "to": { "type": "string", "format": "email" },
                  "idempotencyKey": { "type": "string", "minLength": 8, "maxLength": 200 } } }
{ "type": "object", "required": ["sent"], "properties": { "sent": { "const": true } } }
// Exemple en processus : écriture par un agent dont approvalScopes contient files:write
callTool(agent, 'test.write_note', { fileId: 'n1', text: 'bonjour', idempotencyKey: 'run-1:3:0-xx' }, { runId, via: 'system' })
→ { status: 'pending_approval', approvalId: '0193f340-…', expiresAt: '2027-03-05T07:20:00.000Z' }
// après accord humain : même appel, plus ctx.approvalId
→ { status: 'ok', data: { written: true } }
// rejeu de la même clé, mêmes arguments : même résultat, une seule écriture, un seul événement tool.called
// même clé, text différent
→ { status: 'error', error: { code: 'conflict.idempotency_mismatch', messageKey: 'errors.conflict.idempotency_mismatch', retryable: false } }
// test.send_note après test.read_note dans la même exécution (deux teintes levées) : pending_approval même si approvalScopes est vide
```

## B.3 Tâches de fond et messages de file

### B.3.1 Règles communes

1. **Liste fermée.** Seize files (référentiel 4.3), déclarées dans `platform/queue/queues.ts`. P1 écrit le gestionnaire de six d'entre elles et met en file ou planifie deux autres :

| Id | File | Gestionnaire | Commande | Jalon | Tentatives | Délai d'une tâche |
|---|---|---|---|---|---|---|
| P1-Q01 | `provision.tenant` | P1 | `worker` | M1 | 3, délai croissant depuis 30 s | 15 min |
| P1-Q02 | `files.poll_changes` | P1 | `worker` | M3 | 1 (la planification suivante reprend) | 2 min |
| P1-Q03 | `audit.anchor` | P1 | `worker` | M1 | 3 | 15 min |
| P1-Q04 | `run.step` | P4 ; contrat de file à P1 | `worker` | M1 | 3 | 15 min |
| P1-Q05 | `agent.trigger` | P4 ; planifiée et mise en file par P1 | `worker` | M4 | 3 | 2 min |
| P1-Q06 | `approval.expire` | P1 | `worker` | M1 | 3 | 2 min |
| P1-Q07 | `notify.email` | P1 | `worker` | M2 (invitation), M4 (notification) | 5, délai croissant depuis 60 s | 2 min |
| P1-Q08 | `purge.daily` | P1 | `worker` | M1 | 3 | 30 min |

   Les huit autres files sont servies par leur partie : `index.file`, `audit.import_opencloud` (P2) ; `data.import`, `data.plan`, `data.dry_run`, `data.apply` (P3) ; `browser.compile_recording` (P4) ; `import.files` (P6). `parser` ne sert que `data.import` et `index.file`.
2. **Charge utile.** Toujours un `QueuePayload` : `{ tenantId: TenantId | null, cell: CellId, runId?: RunId }` plus les champs de la file. Elle est validée par schéma à `enqueue()` et de nouveau à l'entrée de `handle()` ; une charge utile invalide fait échouer la tâche sans nouvelle tentative. Elle ne porte jamais de contenu, de jeton ni de secret ; seule exception : `ownerEmail` dans P1-Q01.
3. **Mise en file transactionnelle.** `enqueue(tx, …)` écrit la tâche dans la transaction de l'appelant : la tâche n'existe que si l'effet est validé. pg-boss doit pour cela accepter l'exécuteur SQL de l'appelant ; à vérifier à l'installation de la version figée à M0.
4. **Exécution unique.** `opts.key` devient la clé d'unicité de pg-boss : une seule tâche en attente ou active par file et par clé. La livraison reste « au moins une fois » : tout gestionnaire est idempotent et commence par relire l'état en base.
5. **Sujet.** `handle()` construit le sujet avant d'appeler le gestionnaire : `tenantId` nul → `{ kind: 'system', cell, reason: <file> }` ; `tenantId` présent → `{ kind: 'system', cell, reason: <file>, tenantId }` ; le gestionnaire d'une exécution appelle ensuite `subjectForRun(runId)`. Quand la charge utile porte `runId` et que l'exécution est `queued`, `handle()` la passe à `running` et pose `started_at` avant d'appeler le gestionnaire. `payload.cell` différent de la cellule du processus : échec sans nouvelle tentative.
6. **Organisation non active.** Une tâche dont l'organisation est `suspended`, `deleting` ou `deleted` est acquittée sans effet, avec une ligne de journal ; exceptions : P1-Q01 et P1-Q08. Rien n'est remis en file à la levée d'une suspension.
7. **Exécution terminée.** Un gestionnaire qui reçoit une tâche pour une exécution déjà `done`, `failed`, `stopped_budget`, `stopped_expired` ou `cancelled` range ses propres lignes et s'arrête sans erreur.
8. **Aucune minuterie.** Tout travail périodique passe par `schedule()` ; les planifications système sont posées au démarrage de `worker`, à clé fixe, donc une seule fois quel que soit le nombre de répliques.
9. **Arrêt.** À `SIGTERM`, `worker` cesse de prendre des tâches et finit celles en cours ; une tâche interrompue revient dans la file à l'échéance de son délai.
10. **Journal.** Une ligne JSON par tâche : `queue`, `jobId`, `tenantId`, `runId`, `ms`, `outcome`, `attempt`. Jamais la charge utile.
11. **Compatibilité.** Un gestionnaire de la version N accepte une charge utile écrite par la version N-1 : on n'ajoute que des champs optionnels.

### B.3.2 P1-Q01 — `provision.tenant`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell", "runId", "op"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" }, "runId": { "$ref": "#/$defs/uuid" },
  "op": { "enum": ["create", "delete", "export"] }, "ownerEmail": { "$ref": "#/$defs/email" } } }
```
- **Déclencheur.** `provisionTenant()` (`op: 'create'`, avec `ownerEmail`), `deprovisionTenant()` (`delete`), P1-H10 (`export`). Clé d'unicité : `<tenantId>:<op>`.
- **`create`**, dans l'ordre : (1) étapes non paresseuses de `platform/provisioning/steps.ts`, une par une : ligne `tenant_resources` à `pending`, `ensure()`, puis `ready` avec `external_id`, ou `failed` ; (2) invitation `owner` : insertion si aucune invitation `pending` ou `accepted` n'existe pour `ownerEmail`, puis tâche P1-Q07 ; (3) toutes les étapes `ready` : `tenants.status` puis `tenant_settings.status` à `active`, événement `tenant.provisioned`, `finishRun(…, { status: 'done' })`.
- **Reprise.** Chaque étape cherche avant de créer : rejouer la tâche entière est sûr. Aucun appel externe n'est fait sous verrou ni dans une transaction ouverte. Après la troisième tentative : `finishRun(…, { status: 'failed', errorCode: 'upstream.unavailable' })`, organisation laissée `provisioning` ; P1-H05 rejouée avec le même corps remet la tâche en file.
- **`delete`** (M6) : étapes en ordre inverse (`remove()`, ligne `tenant_resources` à `deleted`), puis effacement des lignes de l'organisation dans toutes les tables de cellule portant `tenant_id`, sauf `audit_events`, la ligne `tenant_settings` (statut `deleted`) et l'exécution en cours ; `tenants.status = 'deleted'` ; événement `tenant.deleted` d'issue `allowed`. Ordre des preuves et attestation : contrat de P5.
- **`export`** (M6) : assemble l'archive selon le contrat de P5, écrit `runs.result = { file }`, événement `tenant.exported` d'issue `allowed`.

### B.3.3 P1-Q02 — `files.poll_changes` (M3)
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell", "spaceId"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" }, "spaceId": { "type": "string", "maxLength": 255 } } }
```
- **Déclencheur.** Une planification par organisation et par espace, à la minute, clé `<tenantId>:<spaceId>`, posée quand la ressource `opencloud_space` passe à `ready` (et, à la livraison de M3, pour les organisations déjà actives). Elle est retirée à la suppression de l'organisation.
- **Travail.** Lit `file_watch_state (tenant_id, space_id)` ; appelle le crochet `changes` de l'étape `opencloud_space` (B.6.2 ; P2 y branche `spaceChanges(tenantId, cursor)`) ; puis, dans une seule transaction : une tâche `index.file` par changement (clé `<fileId>:<versionId>`) ; une tâche `agent.trigger` par changement `created` ou `updated` et par déclencheur `file_change` actif de l'organisation (clé `<agentId>:<fileId>:<versionId>`) ; `cursor` et `checked_at` avancés.
- **Filtre par dossier.** `spaceChanges` ne rend pas le dossier du fichier : P1 met en file pour chaque déclencheur `file_change` actif, et le gestionnaire de P4 ne garde que les fichiers situés dans `triggers.folder`. Si l'essai S6 montre que le dossier parent est disponible sans coût, P1 filtre avant la mise en file.
- **Charges utiles émises.** `index.file` : `{ tenantId, cell, file: ResourceRef, change }` ; `agent.trigger` : `{ tenantId, cell, triggerId, file: ResourceRef, change }` ; `file` porte `version` ; `change` ∈ `created`, `updated`, `deleted`.
- **Bornes.** 500 changements par passe ; s'il en reste, la planification suivante continue depuis le curseur.
- **Reprise.** Curseur et mises en file sont dans la même transaction : un changement n'est ni perdu ni remis deux fois ; les clés d'unicité couvrent le reste.
- **À confirmer par l'essai S6** : sondage ou événements, forme du curseur. Repli : sondage par date de modification, `cursor` = date ISO du dernier changement vu.

### B.3.4 P1-Q03 — `audit.anchor`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell"], "properties": {
  "tenantId": { "type": "null" }, "cell": { "type": "string" }, "day": { "type": "string", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" } } }
```
- **Déclencheur.** Planification quotidienne à 00:10 UTC, clé `anchor` ; `day` absent = la veille (UTC).
- **Travail**, sous `withSystem('audit_anchor')` : lit toutes les lignes `audit_events` du jour, toutes organisations et lignes sans organisation comprises, triées par `(at, id)` ; `digest` = SHA-256 de la suite des lignes canoniques `id|at|tenant_id|actor_kind|actor_id|action|outcome|digestOf({ resource, detail })`, séparées par un saut de ligne ; insère `audit_anchors (day, row_count, digest)`.
- **Reprise.** Si la ligne du jour existe : recalcul et comparaison ; égalité → rien ; différence → aucune réécriture, ligne de journal `audit_anchor_mismatch` au niveau erreur (alerte de P5). Le journal porte aussi, à chaque calcul, `{ event: 'audit_anchor', day, rowCount, digest }`.
- **Export hors plateforme.** L'envoi est le contrat de P5 (cible, identifiant sans droit de suppression) ; `exported_at` est écrit quand l'envoi a réussi. Tant qu'il est nul, la tâche du lendemain réessaie les jours en retard.

### B.3.5 P1-Q04 — `run.step`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell", "runId"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" }, "runId": { "$ref": "#/$defs/uuid" } } }
```
- **Déclencheur.** L'appelant de `startRun()` pour les genres `assistant` et `agent` (clé `<runId>:0`) ; `resumeRun()` (clé `<runId>:r<nombre d'étapes écrites>`) ; le gestionnaire lui-même, qui remet une tâche après chaque étape (clé `<runId>:<nombre d'étapes écrites>`).
- **Contrat du gestionnaire** (posé par P4, qui appelle `runAgent`) : une tâche = une étape ; relire `runs` et `run_steps` ; ne rien garder en mémoire ; écrire par `recordStep()` la réponse du modèle avant d'exécuter l'outil ; s'arrêter si le statut n'est pas `queued` ou `running` ; finir par `finishRun()`.
- **Reprise.** Une réplique tuée pendant une étape : pg-boss rend la tâche à l'échéance du délai ; l'étape rejouée retrouve ses clés (`run_steps.key`, `idempotency_keys`) et ne produit aucun second effet. P1 le prouve à E1 avec un gestionnaire d'essai, sans P4.

### B.3.6 P1-Q05 — `agent.trigger` (M4)
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell", "triggerId"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" }, "triggerId": { "$ref": "#/$defs/uuid" },
  "file": { "$ref": "#/$defs/resourceRef" }, "change": { "enum": ["created", "updated", "deleted"] } } }
```
- **Deux origines.** Horaire : `schedule('agent.trigger', cron, tz, { tenantId, cell, triggerId }, key = <triggerId>)` ; rappeler `schedule()` avec la même clé remplace la planification. Les routes de déclencheurs de P4 appellent, dans la transaction de leur écriture, `syncTriggerSchedule(tx, triggerId)` (B.6.1), qui pose, remplace ou retire la planification d'après la ligne `triggers` ; un appel direct de `schedule()` par P4 à la création reste valide (même clé). Nouveau fichier : P1-Q02, avec `file` et `change`.
- **Rapprochement.** Filet de sécurité : chaque nuit, dans `purge.daily`, P1 (`platform/triggers/triggers.ts`) compare les planifications de la file à la table `triggers`, retire celles dont le déclencheur n'existe plus ou n'est plus `is_enabled`, et repose celles qui manquent. Une planification orpheline est de toute façon sans effet : le gestionnaire ignore un déclencheur absent ou désactivé.
- **Contrat du gestionnaire** (P4) : relire le déclencheur (absent ou `is_enabled` faux → rien) et l'embauche (non `active` → rien) ; `startRun` avec `trigger: 'schedule'` ou `'file_change'` et une clé de déduplication (`<agentId>:<fileId>:<versionId>` pour un fichier) ; renseigner `triggers.last_fired_at` et `last_run_id` ; écrire l'événement `trigger.fired` avec `detail = { kind, cron, tz }` ; mettre `run.step` en file. Plafond par jour et étalement des démarrages : P4.
- **À vérifier à l'installation de pg-boss** : plusieurs planifications sur une même file, distinguées par clé. Repli : une seule planification par cellule, à la minute, dont le gestionnaire lit `triggers` et compare les expressions cron.

### B.3.7 P1-Q06 — `approval.expire`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" }, "approvalId": { "$ref": "#/$defs/uuid" },
  "runId": { "$ref": "#/$defs/uuid" }, "refId": { "$ref": "#/$defs/uuid" } } }
```
- **Déclencheur.** `requestApproval()` met une tâche `{ approvalId }` avec `runAt = expires_at` et la clé `<approvalId>` ; `waitFor()` met une tâche `{ runId, refId }` avec `runAt = wait.expiresAt` et la clé `<runId>:<refId>`.
- **Travail, forme `approvalId`.** Approbation encore `pending` et échue : `status = 'expired'`, événement `approval.expired` avec `detail = { kind, tool, argsDigest }`. Déjà décidée : rien.
- **Travail, forme `runId`.** Exécution encore en attente de `refId` et `waiting_until` dépassé : `finishRun(tx, runId, { status: 'stopped_expired', errorCode })` avec `errorCode = 'approval.expired'` pour une attente d'approbation, `'task.expired'` pour une tâche navigateur ; puis une tâche sur la file du genre, pour que la partie propriétaire range ses lignes (règle commune 7).
- **Reprise.** Chaque forme relit l'état et ne fait rien deux fois.

### B.3.8 P1-Q07 — `notify.email`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell"], "properties": {
  "tenantId": { "$ref": "#/$defs/uuid" }, "cell": { "type": "string" },
  "invitationId": { "$ref": "#/$defs/uuid" }, "notificationId": { "$ref": "#/$defs/uuid" } } }
```
Exactement un des deux identifiants est présent.
- **Forme `invitationId`** (M2 ; mise en file par P1-H16 et par P1-Q01, clé `invite:<invitationId>`). Invitation non `pending` ou échue → rien. Sinon : chercher le compte Keycloak par adresse, le créer s'il manque (compte de service du client `api`) ; demander à Keycloak l'envoi du courriel d'actions requises (mot de passe, vérification de l'adresse, second facteur pour `owner` et `admin`) ; écrire `kc_user_id` en dernier. Une tentative rejouée après un envoi réussi peut envoyer un second courriel : accepté. Renvoi d'une invitation : P1-H16 rappelée avec la même adresse remet une tâche de même clé. Appel d'administration exact (durée de validité de 7 jours, adresse de retour) : à confirmer à l'installation du realm à M0, comme le relève l'essai S1 (« création des comptes à l'invitation »). `invitations.token_digest` reçoit l'empreinte d'un jeton aléatoire de 32 octets qui n'est rendu par aucune route : il n'existe pas de route d'acceptation (référentiel 14.1, choix 15).
- **Forme `notificationId`** (M4 ; mise en file par `notify()` quand `channels` contient `email`, clé `email:<notificationId>`). `emailed_at` déjà posé, ou destinataire sans adhésion `active` → rien. Sinon : courriel par SMTP, objet et corps tirés des clés `notifications.<type>.title` et `.body` dans la langue de l'organisation (`tenant_settings.locale`), sens d'écriture de droite à gauche pour `ar`, un seul lien : `https://{cellHost}/{locale}/t/{tenantId}/inbox`. Aucun contenu, aucun paramètre autre que ceux de la notification. Puis `emailed_at = now()`.
- **Reprise.** 5 tentatives ; au-delà, la notification reste visible dans le portail, `emailed_at` nul, ligne de journal d'erreur.

### B.3.9 P1-Q08 — `purge.daily`
```jsonc
{ "type": "object", "additionalProperties": false, "required": ["tenantId", "cell"], "properties": { "tenantId": { "type": "null" }, "cell": { "type": "string" } } }
```
- **Déclencheur.** Planification quotidienne à 01:30 UTC, clé `purge`, charge utile `{ tenantId: null, cell }`. Une seule tâche par cellule.
- **Travail**, sous `withSystem('purge_daily')` (les suppressions sont un droit de `aziz_prov`), organisation par organisation pour lire `settings.retention`, chaque ligne étant une instruction SQL idempotente :

| Objet | Règle |
|---|---|
| `run_steps.payload` | mis à `NULL` quand `started_at` a plus de `settings.retention.stepPayloadDays` jours |
| `invitations` | `pending` et échues → `expired` |
| `run_tokens` | lignes échues depuis plus d'un jour supprimées |
| `idempotency_keys` | lignes de plus de 30 jours supprimées |
| `notifications` | lignes lues de plus de 90 jours supprimées |
| Planifications de `agent.trigger` | rapprochées de la table `triggers` (P1-Q05, M4) |
| Purges des autres parties | champ `purge` de chaque module (B.6.2), appelé à la suite, hors de la transaction de P1 : `purgeData(now)` (P3 : zones brutes, historique de lignes, schémas d'archive), celle de P4 (enregistrements) ; l'échec de l'une est journalisé et n'empêche pas les autres |

- **Contrôle des partitions**, en plus : compte les partitions mensuelles à venir de `audit_events` ; moins de 3 → ligne de journal `audit_partitions_low` au niveau erreur (les partitions sont créées par `migrate`, jamais par `worker`).

## B.4 Notifications et événements d'audit émis

### B.4.1 Notifications

Contrat de `notify(tx, n)` : une ligne `notifications` par destinataire, écrite dans la transaction de l'appelant. Pas de doublon : si une notification non lue de même `(user_id, type, resource.type, resource.id)` existe, rien n'est écrit (un gestionnaire rejoué ne notifie pas deux fois). Le destinataire doit avoir une adhésion `active`, sinon rien n'est écrit. `channels` est stocké tel quel ; le canal `email` met en file P1-Q07 à partir de M4 (avant, il est stocké et ignoré) ; le canal `extension` ne déclenche rien côté serveur : l'extension lit P1-H32 et affiche sa pastille. `params` ne porte que des chaînes de 200 caractères au plus et des nombres, jamais de contenu ni de nom de personne ; le texte vient des clés `notifications.<type>.title` et `.body`.

| Id | Type | Écrite par | Quand | Destinataires | Canaux | Ressource | `params` | Jalon |
|---|---|---|---|---|---|---|---|---|
| P1-N01 | `approval.requested` | `requestApproval()` | À la création, sauf genre `support_access` | `approvers.userIds` ; ou tous les membres `active` du rôle demandé (`admin` → `admin` et `owner` ; `owner` → `owner`) | `portal`, `email` ; plus `extension` si le genre est `browser_task` | `approval` | `{ kind, tool }` (`tool` absent si l'approbation n'en a pas) | M1 |
| P1-N02 | `approval.decided` | Décision (P1-H30, P1-H31) | Accord ou refus d'une approbation liée à une exécution | Mandant de l'exécution (`runs.on_behalf_of`), sinon son auteur humain ; personne si le décideur est ce destinataire | `portal` | `approval` | `{ decision }` | M1 |
| P1-N03 | `run.done` | `finishRun()` | Statut `done` | Règle ci-dessous | `portal` | `run` | `{ kind }` | M1 |
| P1-N04 | `run.failed` | `finishRun()` | Statut `failed` ou `stopped_expired` | Règle ci-dessous | `portal`, `email` | `run` | `{ kind, errorCode }` | M1 |
| P1-N05 | `run.stopped_budget` | `finishRun()` | Statut `stopped_budget` | Règle ci-dessous | `portal`, `email` | `run` | `{ kind }` | M1 |
| P1-N06 | `member.joined` | `ensureMember()` | Invitation acceptée | `owner` et `admin` `active`, sauf le nouveau membre | `portal` | `member` (`id` = `userId`) | `{ role }` | M1 |
| P1-N07 | `quota.reached` | `recordUsage()` | Le cumul du mois franchit un plafond pour la première fois du mois | `owner` et `admin` `active` | `portal`, `email` | `settings` | `{ quota, month }`, `quota` ∈ `monthlyTokenCap`, `monthlyAgentSteps` | M4 |
| P1-N08 | `support_access.requested` | P1-H11 | Demande d'accès support | `owner` `active` | `portal`, `email` | `approval` | `{ hours }` | M2 |

Destinataire d'une fin d'exécution (P1-N03 à P1-N05) : `runs.on_behalf_of` s'il est renseigné (exécution d'agent : le mandant) ; sinon `runs.actor_id` si `actor_kind = 'user'` ; sinon personne. Jamais de notification pour les genres `assistant` (réponse en direct) et `index` ; jamais pour le statut `cancelled`. Une exécution `provision` lancée par l'exploitant ne notifie personne : il n'est pas membre.

Types écrits par les autres parties à travers `notify()`, sans code de P1 : `browser_task.assigned`, `browser_task.needs_help`, `agent.suspended` (P4) ; `migration.review_ready`, `migration.applied` (P3). Le type doit appartenir à `NotificationType`, sinon `notify()` lève `validation.invalid`.

### B.4.2 Événements d'audit

Règles de `append(tx, event)` pour toutes les parties : `actor = actorOf(subject)` (sujet système : `{ kind: 'system', id: <motif> }`) ; `cell` = cellule du processus ; `requestId`, `runId` pris dans le contexte de requête ou de tâche ; `detail` ne porte que les clés listées pour l'action, chaque valeur étant un nombre, un booléen, `null` ou une chaîne de 200 caractères au plus, le tout en 2 048 octets ; une clé hors liste lève `validation.invalid` (défaut de programmation, attrapé par les tests). Une clé sans valeur est omise. Un refus s'écrit avec la même action et `outcome: 'denied'`.

Actions écrites par le code de P1, avec la forme exacte de `detail` :

| Action | Écrite quand | `outcome` | `resource` | `detail` |
|---|---|---|---|---|
| `auth.token_rejected` | `verifyToken` rejette un jeton présent et non échu ; jamais pour un en-tête absent ni pour une simple expiration | `denied` | `null` ; `tenantId` nul (ligne écrite sous `withSystem('token_rejected')`) | `{ reason: 'malformed' \| 'bad_signature' \| 'bad_algorithm' \| 'wrong_issuer' \| 'wrong_audience' \| 'unknown_run_token' \| 'revoked_run_token' \| 'tenant_mismatch' }` |
| `tenant.created` | `provisionTenant()` | `allowed` | `tenant` | `{ slug: string, cellId: string }` |
| `tenant.provisioned` | Fin de P1-Q01, `op: 'create'` | `allowed` ou `failed` | `tenant` | `{ slug, cellId }` |
| `tenant.suspended` | P1-H08 | `allowed` | `tenant` | `{ slug, cellId, reason: string }` |
| `tenant.deleted` | P1-H09, puis fin de la tâche | `pending`, puis `allowed` ou `failed` | `tenant` | `{ slug, cellId }` |
| `tenant.exported` | P1-H10, puis fin de la tâche | `pending`, puis `allowed` ou `failed` | `tenant` | `{ slug, cellId }` |
| `member.invited` | P1-H16, par invitation créée ; invitation `owner` de P1-Q01 | `allowed` | `invitation` | `{ role: Role, invitationId: string }` |
| `member.joined` | `ensureMember()` | `allowed` | `member` | `{ role, invitationId }` |
| `member.role_changed` | P1-H14 | `allowed`, `denied` | `member` | `{ role, previousRole: Role }` |
| `member.removed` | P1-H15 | `pending`, puis `allowed` ou `failed` ; `denied` | `member` | `{ role }` |
| `invitation.revoked` | P1-H18 | `allowed` | `invitation` | `{ invitationId, role }` |
| `settings.updated` | P1-H20 ; écriture des plafonds (`setQuotas`) | `allowed`, `denied` | `settings` (`id` = `tenantId`) | `{ keys: string }` (chemins pointés joints par des virgules) |
| `ai_policy.changed` | P1-H21 | `allowed`, `denied` | `settings` | `{ aiPolicy: 'local-only' \| 'api-allowed', transferAuthorizationRef?: string }` |
| `secret.rotated` | `apiKey` fourni à P1-H20 ; rotation de clé maîtresse (M2) | `allowed` | `settings` | `{ purpose: string, keyId: string }` |
| `support_access.requested` | P1-H11 | `pending` | `tenant` | `{ hours: number, reason: string }` |
| `support_access.granted` | Accord de l'`owner` (P1-H30) | `approved` | `tenant` | `{ hours }` |
| `support_access.used` | Chaque appel d'un exploitant sous accès support | `allowed` | `tenant` | `{ route: string }` |
| `approval.requested` | `requestApproval()` | `pending` | `approval` | `{ kind: ApprovalKind, tool?: string, argsDigest: string, batchId?: string }` |
| `approval.decided` | P1-H30, P1-H31 | `approved`, `rejected` ; `denied` (sujet non humain ou non désigné) | `approval` | `{ kind, tool?, argsDigest, decision: 'approve' \| 'reject', latencyMs: number \| null, batchId?, selectedCount?: number }` |
| `approval.expired` | P1-Q06 ; annulation d'une exécution en attente | `failed` | `approval` | `{ kind, tool?, argsDigest }` |
| `run.started` | `startRun()` | `allowed` | `run` | `{ kind: RunKind, trigger: RunTrigger }` |
| `run.finished` | `finishRun()`, tout statut final sauf `cancelled` | `allowed` (`done`) ; `failed` (autres) | `run` | `{ kind, trigger, status: RunStatus, steps: number, tokensIn: number, tokensOut: number, errorCode?: string }` |
| `run.cancelled` | P1-H27 | `allowed`, `denied` | `run` | `{ kind, status }` (statut d'avant) |
| `tool.called` | `callTool()` | `pending` (avant un effet), `allowed`, `failed` | celle du plan de l'appel | `{ tool: string, server: string, status: 'ok' \| 'pending_approval' \| 'error', errorCode?: string, idempotencyKey?: string }` |
| `tool.denied` | `callTool()`, refus aux temps 3 à 5 | `denied` | celle du plan de l'appel | `{ tool, server, status: 'error', errorCode, idempotencyKey? }` |

Forme fixée par P1, écrite par une autre partie : `trigger.fired` (gestionnaire `agent.trigger` de P4), `resource = { type: 'trigger', id }`, `detail = { kind: TriggerKind, cron?: string, tz?: string }` ; `trigger.created`, `trigger.updated`, `trigger.deleted` (routes de P4), même détail. La liste des clés par action vit dans `packages/shared/src/schemas/audit-detail.ts` ; chaque partie y ajoute les siennes (référentiel 9.2).

## B.5 Contrats consommés

P1 n'importe le code d'une autre partie qu'en deux points : `src/modules.ts` (routes, gestionnaires, outils, purge) et `platform/provisioning/steps.ts` (étapes et crochets, B.6.2). Les fonctions nommées ci-dessous sont donc appelées à travers une étape ou un module, jamais par un import direct depuis `platform/`. Tout le reste est l'inverse : les autres appellent P1.

| n° | Ce que P1 appelle | Chez | Jalon | Où P1 s'en sert | Si absent |
|---|---|---|---|---|---|
| 1 | `ensureSpace(tenantId, name, quotaBytes)`, `deleteSpace(tenantId)` | P2 | M1, M6 | Étape `opencloud_space` (B.6.2) | Étape non inscrite : le provisionnement aboutit sans espace ; les tests de P1 inscrivent une étape factice |
| 2 | `ensureAccount({ userId, email, displayName })`, `setSpaceMember(tenantId, ocUserId, role \| null)` | P2 | M1 | Crochets `memberAdded` et `memberRemoved` de l'étape `opencloud_space` | `memberships.oc_user_id` reste nul ; P1-H04 réessaie à chaque appel |
| 3 | `applySharingPolicy(tenantId, sharing)` | P2 | M2 | Crochet `settingsChanged`, appelé par P1-H20 quand `settings.sharing` change | La valeur est enregistrée sans être poussée dans OpenCloud |
| 4 | `spaceChanges(tenantId, cursor)` → `{ changes: { file: ResourceRef, change }[], cursor }` | P2 | M3 | Crochet `changes`, appelé par P1-Q02 | La planification n'est pas posée ; ni index ni déclencheur sur fichier |
| 5 | `createDataSchema(tenantId)` ; `dropDataSchema(tenantId)` | P3 | M1 ; M6 | `ensureDataSchema()` (étape paresseuse `data_schema`, qui note aussi `data_roles`) ; suppression | `ensureDataSchema` lève `upstream.unavailable` ; P1 ne crée jamais de schéma lui-même |
| 6 | `purgeData(now)` | P3 | M2 | P1-Q08 | Objets expirés laissés en place, sans fuite |
| 7 | `ensureBuiltinSkills(tx)` ; suspension des embauches d'un mandant retiré (crochet `memberRemoved`) | P4 | M2 | Étape `builtin_skills` | Étape non inscrite ; les exécutions du mandant retiré s'arrêtent quand même, par `subjectForRun` |
| 8 | Table `agent_hires` en lecture : `status`, `hired_by`, `scopes`, `approval_scopes`, `approver_user_ids` | P4 | M1 | `subjectForRun()` ; approbateurs par défaut dans `callTool()` | Tant que la table n'existe pas : `subjectForRun` ne sert que les exécutions d'un membre ou du système ; approbateurs par défaut `{ role: 'admin' }` |
| 9 | Gestionnaires des files `run.step` et `agent.trigger` | P4 | M1, M4 | P1 met en file et planifie | Les tâches restent en file ; les tests de P1 posent un gestionnaire d'essai |
| 10 | Purge des enregistrements | P4 | M5 | P1-Q08 | Rien à purger |
| 11 | Une étape par brique, avec suppression symétrique ; écriture des plafonds de l'offre par `setQuotas` | P6 | M6 | P1-Q01 ; `settings.quotas` | Briques non provisionnées ; plafonds par défaut |
| 12 | Limitation de débit, en-têtes de sécurité, TLS, propagation de `X-Request-Id`, création des rôles SQL en grappe, montage des secrets en fichiers, envoi hors site de l'ancre d'audit | P5 | M2 | Toutes les routes ; P1-Q03 | Sur Compose : pas de limite de débit, `exported_at` reste nul |
| 13 | Contrat de l'archive d'export et de l'effacement (contenu, dépôt, attestation) | P5 | M6 | P1-H09, P1-H10 | Routes non livrées |
| 14 | Clés i18n `errors.<code>`, `notifications.<type>.title` et `.body`, `approvals.summary.<outil>` de leurs propres codes, types et outils | P2, P3, P4, P6 | Avec chaque outil | Boîte d'approbations, pastille, messages d'erreur du portail | Le portail affiche la clé brute ; un test de chaque partie vérifie la présence de ses clés dans les trois langues |

Correspondance de rôle appliquée par l'étape `opencloud_space` : `owner` et `admin` → `manager` ; `member` → `editor` ; `guest` → retiré de l'espace (il ne voit que ce qui lui est partagé nommément). À confirmer par l'essai S1 (rôles d'espace réellement offerts).

Briques externes appelées par P1, sans code d'une autre partie :

| Brique | Appels | Erreur rendue | À confirmer |
|---|---|---|---|
| Keycloak, clés publiques | Document de découverte et clés de l'émetteur de la cellule ; rechargement sur `kid` inconnu, une fois par minute au plus | `upstream.unavailable` au démarrage (`/readyz` à `503`) ; ensuite les clés en mémoire servent | — |
| Keycloak, administration (compte de service du client `api`) | Chercher un compte par adresse ; créer un compte ; envoyer le courriel d'actions requises | `upstream.unavailable` ; la tâche P1-Q07 réessaie | Paramètres de l'envoi (validité, adresse de retour, actions) : à l'installation du realm, à M0 ; relevé de l'essai S1 |
| SMTP | Courriel de notification (M4) | Tâche rejouée 5 fois | — |
| pg-boss | Mise en file dans la transaction de l'appelant ; clé d'unicité ; planification à clé ; délai d'expiration d'une tâche | Démarrage refusé si la file est injoignable | Les trois premiers points, à l'installation de la version figée à M0 (B.3.1, B.3.6) |
| SDK MCP officiel | Encodage de la façade | — | B.2.4 |

Point à rapprocher entre chapitres : P3 annonce une fonction `dataReaderLogin` pour la connexion du rôle lecteur de `withFreeSql`, alors que le chapitre A de P1 fait poser le mot de passe par `withFreeSql` elle-même (A.5.1). Tant que ce n'est pas tranché, le chapitre A de P1 fait foi pour le code de P1.

## B.6 Contrats fournis aux autres parties

### B.6.1 Fonctions

Signatures du référentiel (5.2), inchangées. Deux fonctions manquaient pour qu'aucune partie n'écrive dans `runs` et `run_steps`, une pour l'écriture des plafonds, une pour retirer une planification. Ce chapitre les fixe :
```ts
declare function recordStep(tx: Tx, runId: RunId, step: { kind: StepKind; key: string; tool?: string; resource?: ResourceRef; outcome: StepOutcome;
  errorCode?: ErrorCode; approvalId?: ApprovalId; durationMs?: number; tokensIn?: number; tokensOut?: number; payload?: unknown }): Promise<{ seq: number }>;
declare function finishRun(tx: Tx, runId: RunId, end: { status: 'done' | 'failed' | 'stopped_budget' | 'stopped_expired' | 'cancelled';
  result?: unknown; errorCode?: ErrorCode }): Promise<void>;
declare function setQuotas(tx: Tx, quotas: { storageBytes?: number; monthlyAgentSteps?: number; monthlyTokenCap?: number }): Promise<void>;
declare function syncTriggerSchedule(tx: Tx, triggerId: TriggerId): Promise<void>;                     // M4
```

| Fonction | Garanties | Erreurs levées (`AzizError`) | Consommateurs ; jalon |
|---|---|---|---|
| `withTenant` | Une transaction, rôle `aziz_app`, variables `app.*` locales ; validée si `fn` rend, annulée si elle lève ; lecture seule sous accès support ; appelée dans une transaction déjà ouverte pour la même organisation, elle la rejoint | `internal` (sujet sans organisation, ou autre organisation que celle de la transaction ouverte) | Toutes ; M1 |
| `withTenantData` | Rôle `t_<hex>_mig`, `search_path` fixé, délais par mode ; `tx.platform()` pour écrire une table de plateforme dans la même transaction | `not_found` (pas de schéma de données) | P3, P4 ; M1 |
| `withFreeSql` | Connexion propre au nom du rôle lecteur, une instruction, lecture seule, délai armé des deux côtés, arrêt à `maxRows` avec `truncated` | `data.query_rejected`, `data.query_timeout`, `forbidden.role` | P3 ; M1 |
| `withSystem` | Rôle `aziz_prov`, motif de forme `^[a-z][a-z_.]{2,39}$`, ligne de journal par transaction ; jamais emboîtée | `internal` (motif invalide, ou appel dans une transaction ouverte) | P1, P3 (`createDataSchema`, `purgeData`) ; M1 |
| `globalDb`, `cellDb()`, `newId()` | Deux poignées jamais jointes ; `newId()` rend un UUID v7 | — | `globalDb` : P1 seulement ; `newId` : toutes ; M1 |
| `verifyToken` | Signature, algorithme, émetteur de la cellule, audience, expiration ; jeton `azr_…` par empreinte | `auth.unauthenticated`, `auth.token_expired` | P1 (garde), façade ; M1 |
| `resolveSubject` | Sujet `user` si adhésion `active` ; sujet `operator` avec `support` si un accès support court | `forbidden.cross_tenant` | P1 (garde) ; M1 |
| `subjectForRun` | Sujet relu en base à chaque appel : embauche `active`, mandant `active`, portées, octrois non révoqués ; pour une exécution d'un membre : son sujet `user` (MFA faux) | `forbidden.agent_inactive`, `forbidden.cross_tenant`, `not_found` | P4 (boucle), P2 (assistant), P3 (tâches) ; M1 |
| `mintRunToken` | B.2.5 | `not_found`, `run.not_cancellable` (exécution terminée) | P4 ; M4 |
| `authorize` | Pure, synchrone, sans base ni réseau ; même entrée, même sortie | aucune : rend une `Decision` | Toutes, `callTool` ; M1 |
| `append` | B.4.2 ; écrit dans la transaction reçue | `validation.invalid` | Toutes ; M1 |
| `getSettings` | Lit `tenant_settings.settings` de l'organisation de la transaction, validé par schéma ; aucun cache | `not_found` | Toutes ; M1 |
| `seal`, `open` | Chiffrement authentifié lié à `(tenant_id, purpose)` ; `open` d'un secret d'une autre organisation ou d'un autre usage échoue ; indisponibles sous `parser` | `not_found`, `internal` | P2 (clé d'API de modèle), P3, P4 (jeton OpenCloud d'agent), P6 ; M1 |
| `recordUsage` | Une ligne `usage_events` ; à partir de M4, compare le cumul du mois aux plafonds : dépassement ⇒ P1-N07 une fois, puis erreur | `quota.exceeded` (M4) | P2 (`chat()`), P4 (boucle) ; M1 (table), M4 (plafonds) |
| `enqueue`, `handle`, `schedule` | B.3.1 | `validation.invalid` (file hors liste, charge utile invalide) | Toutes ; M1 |
| `startRun` | Insère `runs` à `queued` ; `dedupeKey` déjà connu ⇒ rend l'exécution existante sans rien écrire ; `parentRunId` ⇒ teintes héritées ; écrit `run.started` ; ne met rien en file | `validation.invalid` (genre `agent` sans `agentId`) | P2, P3, P4, P6 ; M1 |
| `recordStep` | Insère une étape (`seq` suivant, sous verrou de la ligne `runs`) et cumule `cost_steps`, `cost_tokens_in`, `cost_tokens_out` ; même `key` ⇒ met à jour `outcome`, `error_code`, `approval_id`, `duration_ms`, `payload`, `finished_at` de l'étape existante et rend le même `seq`, sans recompter | `not_found`, `run.not_cancellable` (exécution terminée) | P4 (boucle), façade ; M1 |
| `waitFor` | Passe l'exécution à `waiting_approval` ou `waiting_browser`, écrit `waiting_kind`, `waiting_ref`, `waiting_until`, met en file P1-Q06 à l'échéance ; l'appelant termine ensuite sa tâche de file | `run.not_cancellable` | P3, P4 ; M1 |
| `resumeRun` | Si l'exécution attend : `queued`, champs d'attente vidés, tâche `{ tenantId, cell, runId }` sur la file de son genre (tableau ci-dessous) ; sinon sans effet ; `result` n'est pas stocké par P1 : la partie relit l'approbation ou sa propre table | — | P1 (décision), P4 (résultat de l'extension) ; M1 |
| `finishRun` | Depuis un statut non final seulement, sinon sans effet : statut, `finished_at`, `result`, `error_code` ; champs d'attente vidés ; jetons d'exécution révoqués ; approbations `pending` de l'exécution passées à `expired` ; `run.finished` ou `run.cancelled` ; notification selon B.4.1 | `validation.invalid` (`result` porteur de contenu : seuls références, compteurs et codes) | P2, P3, P4, P6 ; M1 |
| `requestApproval` | Calcule `args_digest` ; même `idempotencyKey` et même empreinte ⇒ rend l'approbation existante ; écrit `approval.requested`, P1-N01, la tâche P1-Q06 ; `args` de 256 Ko au plus ; échéance de 168 h au plus | `conflict.idempotency_mismatch`, `source.too_large`, `validation.invalid` (approbateur non membre, `guest`, ou liste vide) | P2, P3, P4, P6, `callTool` ; M1 |
| `notify` | B.4.1 | `validation.invalid` | Toutes ; M1 |
| `registerTool`, `callTool` | B.2.2, B.2.3 | `registerTool` : exception au démarrage ; `callTool` : aucune | P2, P3, P4, P6 ; M1 |
| `provisionTenant`, `deprovisionTenant` | P1-H05, P1-H09 ; rejouables | `conflict.duplicate` | Script d'exploitation (M1), routes de l'exploitant (M2), P6 (inscription en libre-service, M6) |
| `ensureMember` | Rejouable ; une adhésion par `(tenant_id, user_id)` | — | P1-H04 ; M1 |
| `ensureDataSchema` | Sous verrou consultatif de transaction ; appelle `createDataSchema` une fois ; note `data_schema` et `data_roles` dans `tenant_resources` ; rend le nom du schéma | `upstream.unavailable` | P3 (premier usage du Data Studio) ; M1 |
| `setQuotas` | Fusionne dans `settings.quotas` et `settings.ai.monthlyTokenCap`, écrit `settings.updated` ; l'appelant a déjà jugé le droit | `validation.invalid` (valeur négative) | P6 (page `admin/quotas` à M2, offre à M6) |
| `syncTriggerSchedule` | Lit la ligne `triggers` dans la transaction reçue : `schedule` et `is_enabled` vrai ⇒ planification posée ou remplacée (clé `<triggerId>`) ; ligne absente, désactivée ou de genre `file_change` ⇒ planification retirée ; prend effet à la validation de la transaction | `validation.invalid` (expression cron ou fuseau invalides) | P4 (routes de déclencheurs) ; M4 |

File de reprise par genre d'exécution, utilisée par `resumeRun` et par P1-Q06 :

| `RunKind` | File | Servie par |
|---|---|---|
| `provision` | `provision.tenant` | P1 |
| `index` | `index.file` | P2 |
| `import` ; `plan` ; `dry_run` ; `migration` | `data.import` ; `data.plan` ; `data.dry_run` ; `data.apply` | P3 |
| `assistant`, `agent` | `run.step` | P4 |
| `recording` | `browser.compile_recording` | P4 |
| `file_import` | `import.files` | P6 |

Cycle imposé à toute partie qui possède un genre d'exécution : `startRun` et `enqueue` dans la même transaction → `handle` passe à `running` → travail, avec `recordStep` si la partie veut une trace → `requestApproval` puis `waitFor` s'il faut un accord, et la tâche de file se termine → après `resumeRun`, le gestionnaire relit l'état et rappelle l'action avec l'identifiant de l'approbation → `finishRun`. Une partie n'écrit jamais directement dans `runs`, `run_steps`, `approvals`, `notifications`, `idempotency_keys`, `audit_events`.

### B.6.2 Étapes de provisionnement, crochets de membre, purge

`platform/provisioning/steps.ts` exporte la liste ordonnée des étapes. Chaque partie y inscrit la sienne ; P1 ne connaît que ce type :
```ts
type ProvisionStep = {
  kind: string;                                    // valeur de tenant_resources.kind
  lazy?: boolean;                                  // vrai : hors de la tâche de provisionnement, créée au premier usage
  ensure(tenantId: TenantId): Promise<{ externalId?: string }>;          // idempotente : cherche avant de créer
  remove(tenantId: TenantId): Promise<void>;                             // idempotente, symétrique de ensure
  memberAdded?(tenantId: TenantId, member: { userId: UserId; email: string; displayName?: string; role: Role }): Promise<{ ocUserId?: string } | void>;
  memberRemoved?(tenantId: TenantId, userId: UserId): Promise<void>;
  settingsChanged?(tenantId: TenantId, settings: TenantSettings, changedKeys: string[]): Promise<void>;   // avant l'écriture des réglages
  changes?(tenantId: TenantId, cursor: string | null): Promise<{ changes: { file: ResourceRef; change: 'created' | 'updated' | 'deleted' }[]; cursor: string }>;
};
```

| `kind` | Partie | `ensure` | `remove` | `memberAdded` | `memberRemoved` | Jalon |
|---|---|---|---|---|---|---|
| `opencloud_space` | P2 | `ensureSpace` ; `externalId` = identifiant de l'espace | `deleteSpace` | `ensureAccount` puis `setSpaceMember` avec le rôle d'espace ; rend `ocUserId`, que P1 écrit dans `memberships.oc_user_id` | `setSpaceMember(…, null)` | M1 ; `settingsChanged` = `applySharingPolicy` à M2 ; `changes` = `spaceChanges` à M3 |
| `builtin_skills` | P4 | `ensureBuiltinSkills` | rien (les lignes partent avec l'effacement général) | — | passe à `suspended` les embauches `active` dont `hired_by` est ce membre, écrit `agent.suspended` et la notification du même nom | M2 |
| `data_schema`, paresseuse | P3 | `createDataSchema`, par `ensureDataSchema` ; `externalId` = nom du schéma ; `data_roles` noté en même temps | `dropDataSchema` | — | — | M1 |
| Un `kind` par brique | P6 | Provisionnement de la brique pour l'organisation | Suppression symétrique | Compte du membre dans la brique, si elle en a | Retrait du compte | M6 |

Règles :
1. P1 tient seul la ligne `tenant_resources` : `pending` avant `ensure`, `ready` avec `external_id` après, `failed` si elle lève, `deleted` après `remove`. Une partie n'écrit pas cette table, sauf P4 qui la note depuis `ensureBuiltinSkills` (écriture identique, sans conflit).
2. `ensure`, `remove` et les crochets sont appelés hors de toute transaction ouverte : ils font des appels réseau. Chacun ouvre ses propres transactions.
3. Ordre : celui de la liste à la création ; l'inverse à la suppression. Une étape qui lève arrête la tâche, qui sera rejouée entière.
4. `memberAdded` est appelé à l'arrivée d'un membre (P1-H04), à chaque changement de rôle (P1-H14), et à chaque P1-H04 tant que `oc_user_id` est nul. Son échec ne bloque ni la connexion ni le changement de rôle : il est journalisé et réessayé.
5. `memberRemoved` est appelé par P1-H15 avant l'écriture de l'adhésion. Son échec bloque le retrait (`502 upstream.unavailable`) : un membre retiré ne garde jamais un accès aux fichiers.
6. `settingsChanged` est appelé par P1-H20 avant l'écriture, avec les réglages visés et la liste des chemins changés ; son échec bloque la mise à jour (`502`). `changes` n'est appelé que par P1-Q02, sur la seule étape `opencloud_space`.
7. Un nouveau `kind` exige une migration de la contrainte `CHECK` de `tenant_resources.kind`, écrite par la partie qui l'ajoute.

Purge : le type `ApiModule` (chapitre A, A.5.4) reçoit un champ facultatif `purge?: (now: Date) => Promise<void>` ; le gestionnaire de P1-Q08 appelle celui de chaque module, dans l'ordre de `src/modules.ts`. Une fonction de purge est idempotente, ne touche que les objets de sa partie, borne son travail à 10 minutes et reprend le lendemain là où elle s'est arrêtée.

### B.6.3 Garanties de compatibilité

1. Les contrats livrés à M1 ne changent pas aux jalons suivants : un jalon ajoute des routes, des champs optionnels, des valeurs ; il ne renomme ni ne retire rien (référentiel 4.4, règle 5).
2. Routes : tout changement incompatible passe par un nouveau préfixe `/api/v2` ; il n'y en a aucun de prévu. Un appelant ignore les champs de réponse qu'il ne connaît pas. Un champ ajouté à une entrée est toujours optionnel.
3. Listes fermées (codes d'erreur, actions d'audit, types de notification, files, genres d'exécution, portées) : une valeur s'ajoute d'abord au référentiel, puis à `@aziz/shared`, puis au code. Aucune valeur n'est réutilisée avec un autre sens.
4. Fonctions : une signature de B.6.1 ne change pas ; un besoin nouveau donne un paramètre facultatif en dernière position ou une nouvelle fonction.
5. Files : charge utile compatible N-1 (B.3.1, règle 11). Pendant une mise à jour progressive, les répliques des deux versions servent la même file.
6. Base : les colonnes lues par une autre partie (B.6.4) suivent la règle N-19 : ajouter, basculer, retirer plus tard.
7. Schémas JSON : publiés dans `@aziz/shared` ; le portail, l'extension et les tests de contrat des autres parties les importent, ils ne les recopient pas.
8. Test de contrat : `services/api/test/routes-cross-tenant.test.ts` et le test d'isolation tournent sur le catalogue complet à chaque fusion ; une route sans schéma de réponse ou sans droit déclaré fait échouer le démarrage.

### B.6.4 Qui consomme quoi

| Consommateur | Routes de P1 | Fonctions de P1 | Tables de P1 lues ou écrites directement | Premier jalon |
|---|---|---|---|---|
| Portail, pages de P2, P3, P4 | P1-H04, P1-H24 à P1-H26 (trace), P1-H28 à P1-H30 (aperçu d'approbation relié à leurs propres routes), P1-H32 | — | — | M1 |
| P2 | — | Portes de base, `append`, `getSettings`, `seal`, `open`, `recordUsage`, `enqueue`, `handle`, `startRun`, `finishRun`, `requestApproval`, `registerTool`, `callTool` | `tenant_resources` (lecture de `external_id` de `opencloud_space`), `file_watch_state` (aucune : tenue par P1) | M1 |
| P3 | — | Les mêmes, plus `withTenantData`, `withFreeSql`, `withSystem`, `waitFor`, `resumeRun`, `notify`, `ensureDataSchema` | `grants` (lecture, pour `syncAgentDataRole`), `memberships` (lecture) | M1 |
| P4, serveur | — | Les mêmes, plus `subjectForRun`, `recordStep`, `schedule`, `mintRunToken` (M4) | `grants` et `triggers` (écriture par `withTenant`) | M1 |
| P4, extension | P1-H04, P1-H28, P1-H29, P1-H30 (décision d'une tâche navigateur), P1-H32, P1-H33 ; P1-H03 à partir de E2 | — | — | M2 |
| P5 | P1-H01, P1-H02 ; journal JSON ; ligne de journal `audit_anchor` | Commande `migrate` | `audit_anchors` (`exported_at`) | M2 |
| P6 | P1-H23 (ou son agrégat en processus) | `setQuotas`, `provisionTenant`, étapes de B.6.2, `registerTool`, `callTool`, `seal`, `open` | `tenant_resources` (un `kind` par brique) | M2 (import, antivirus, console), M6 (offre) |

## B.7 Décisions du rédacteur et points ouverts

### B.7.1 Noms ajoutés par ce chapitre (absents du référentiel)

| Nom | Nature | Pourquoi | Où |
|---|---|---|---|
| `recordStep`, `finishRun` | Fonctions de P1 | Sans elles, P3 et P4 écrivent eux-mêmes dans `runs` et `run_steps` | B.6.1 |
| `syncTriggerSchedule` | Fonction de P1 | `schedule()` n'a pas d'inverse : il faut pouvoir retirer la planification d'un déclencheur désactivé ou supprimé | B.6.1, B.3.6 |
| `setQuotas` | Fonction de P1 | P6 doit écrire les plafonds sans passer par une route d'`admin` | B.6.1 |
| `ToolHooks`, `ToolCallPlan`, `ApprovalDraft` ; troisième paramètre facultatif de `registerTool` | Types | `ToolSpec` est statique : il faut un endroit pour la ressource d'un appel, une portée ou un puits qui dépendent des arguments, et la description d'une approbation avec son aperçu | B.2.2 |
| `ProvisionStep` et ses crochets | Type | Provisionnement par étapes, membres ajoutés et retirés dans les briques | B.6.2 |
| Champ `purge` de `ApiModule` | Champ | Une seule file `purge.daily`, plusieurs parties à purger | B.6.2 |
| `test.read_note`, `test.write_note`, `test.send_note` | Outils d'essai | Prouver `callTool()` sans outil métier | B.2.6 |
| `_meta['aziz/approvalId']` | Champ MCP | Porter l'identifiant d'approbation hors des arguments | B.2.4 |
| `details.reason` : `tenant_suspended`, `ai_policy`, `above_own_role`, `last_owner` | Valeurs de détail d'erreur | Préciser un code de la liste fermée sans en créer | B.1.1, B.1.4 |
| Identifiants `P1-Hnn`, `P1-Qnn`, `P1-Nnn` | Repères | Citer un contrat depuis les chapitres C et D | tout le chapitre |

### B.7.2 Décisions

1. Corps d'erreur HTTP = `ApiError` sans enveloppe ; listes toujours `{ items, nextCursor? }`, même quand le catalogue note un tableau.
2. Pas d'en-tête `Idempotency-Key` : idempotence naturelle de chaque route d'écriture.
3. Non-membre et organisation inconnue donnent la même réponse, `404 forbidden.cross_tenant`.
4. Organisation `suspended` : `403 forbidden.policy` sur `{T}`, sauf l'export et son suivi ; tâches de file ignorées.
5. Suppression et export d'une organisation sont des exécutions de genre `provision`, distinguées par `input.params.op` : la liste `RunKind` n'a pas d'autre valeur.
6. Accès support : fenêtre `approvals.result.grantedUntil`, non consommée par l'usage ; lecture seule ; chaque appel audité.
7. Invitation valable 7 jours ; rôle `owner` non invitable par route ; renvoi d'une invitation par la même route ; jeton d'invitation jamais rendu.
8. Retrait d'un membre : crochets externes d'abord, adhésion ensuite.
9. `PATCH {T}/settings` : champ d'écriture seule `ai.apiKey` ; plafonds, capacités du modèle et `pollSeconds` hors de portée d'un `admin`.
10. Un membre désigné peut décider une approbation qu'il a lui-même demandée.
11. Décision déjà prise autrement : `409 conflict.duplicate` ; `approval.consumed` reste réservé à l'exécution.
12. `callTool()` : une transaction pour un outil dont l'effet est en base (portes emboîtées), deux pour un effet hors base ; c'est le drapeau `outsideEffect` du crochet qui le dit, `ToolSpec` n'ayant pas de champ pour cela. Le crochet `approval` reprend la forme attendue par P3 (`describeDataApproval`).
13. `callTool()` écrit l'étape de genre `tool` quand il connaît l'exécution ; il ne suspend rien : `waitFor` est appelé par la boucle.
14. Description d'un outil pour le modèle = `inputSchema.description`.
15. Plafonds par défaut d'un outil : 1 Mo en entrée, 256 Ko en sortie, 120 s.
16. Façade MCP : jeton humain d'audience `api` ; pas d'audience `mcp` dans le realm en version 1.
17. Échéance d'une attente : une tâche P1-Q06 datée par approbation et par attente, plutôt qu'un balayage périodique.
18. `trigger.fired`, `last_fired_at` et `last_run_id` sont écrits par le gestionnaire de P4, P1 n'étant pas sur le chemin d'un déclenchement ; P1 fixe la forme, tient la planification (`syncTriggerSchedule`) et la rapproche chaque nuit.
19. Notifications : pas de doublon non lu ; fin d'exécution notifiée au mandant ou à l'auteur, jamais pour `assistant`, `index`, `cancelled`.
20. `auth.token_rejected` n'est écrit ni pour un en-tête absent ni pour une expiration, pour que le journal ne grossisse pas à chaque session échue.
21. Mois d'usage et jours d'ancre comptés en UTC ; purge à 01:30 UTC, ancre à 00:10 UTC.
22. Conservation : clés d'idempotence 30 jours, notifications lues 90 jours, jetons d'exécution échus 1 jour.

### B.7.3 Reporté après la version 1

| Sujet | État en version 1 | Signal qui le fait revenir |
|---|---|---|
| Levée d'une suspension par route | Procédure d'exploitation (P5) | Deuxième suspension réelle |
| Autorisation OAuth de clients MCP tiers, audience `mcp` | Reportée (R-20) | Premier client MCP tiers demandé par une organisation |
| Réutilisation du slug d'une organisation supprimée | Interdite | Demande d'une organisation |
| Purge des comptes Keycloak sans adhésion | Aucune | Plus de 5 % de comptes orphelins dans une cellule |
| Volume de stockage consommé dans `GET {T}/usage` | Absent | Quotas unifiés de P6 (M6) |
| Flux ou notifications poussées sur la façade MCP | Absents | Besoin mesuré d'un outil de plus de 120 s |

### B.7.4 Non confirmé, à lever avant le code

1. Encodage exact de la façade MCP 2026-07-28 : à lire dans le SDK officiel (B.2.4).
2. Appel d'administration de Keycloak pour le courriel d'actions requises, et cas d'un compte qui a déjà un mot de passe (B.3.8).
3. pg-boss : exécuteur SQL de l'appelant à la mise en file, clé d'unicité, plusieurs planifications par file (B.3.1, B.3.6).
4. Rôles d'espace d'OpenCloud et forme du curseur de `spaceChanges` : essais S1 et S6 (B.5, B.3.3).
5. Formats `email` et `date-time` du validateur intégré à Fastify (B.1.2).
6. À rapprocher avec les autres chapitres : lecture de `agent_hires.approver_user_ids` par P1 (A.5.6 ne la cite pas) ; champ `purge` de `ApiModule` ; crochets `memberRemoved` (P4), `settingsChanged` et `changes` (P2) à inscrire dans les étapes ; `dataReaderLogin` de P3 ; qui écrit `last_fired_at` (A.5.6 dit P1) ; appel de `syncTriggerSchedule` par P4, qui appelle aujourd'hui `schedule()` seul ; bascule de la boucle de P4 sur `recordStep` et `finishRun`.
# P1 — Chapitre C — Plan de construction, tâche par tâche

Ce chapitre est exécuté chaque soir par quatre agents de code. Il découpe le socle commun en 70 tâches de 45 à 90 minutes, dans l'ordre des jalons du référentiel (section 11). Tout nom cité (fichier, table, colonne, fonction, route, file, code d'erreur, action d'audit, clé i18n) est celui des chapitres A et B de P1 ; « A.x » et « B.x » renvoient à leurs sections, `P1-Hnn`, `P1-Qnn`, `P1-Nnn` aux contrats de B. L'addendum des coutures prime sur A et B ; ce qu'il change est appliqué ici sans être répété. Les décisions propres à ce chapitre sont numérotées `DC-nn` et listées en C.4.

## C.0 Mode d'emploi pour l'agent constructeur

### C.0.1 Choisir la prochaine tâche
1. Lire `docs/avancement/P1.md` : état de chaque tâche (à faire, en cours, faite, bloquée).
2. Une tâche est prenable si : elle n'est ni faite ni en cours ; chaque tâche de son champ « Prérequis » est faite et son commit est dans `main` ou déjà sur la branche du soir de P1 (récupérer la branche du soir dans l'arbre de travail avant de commencer) ; chaque symbole de son champ « Attend d'autres parties » existe dans `main` (contrôle de C.0.2).
3. Prendre la première tâche prenable de sa piste (C.2). Piste vide ou bloquée : prendre la première tâche prenable d'une autre piste, à condition qu'elle figure dans le champ « Parallélisable avec » de chaque tâche déjà en cours ce soir.
4. Marquer la tâche « en cours » dans `docs/avancement/P1.md` ; travailler dans son propre arbre de travail.
5. Suivre les étapes dans l'ordre. L'étape 1 est toujours : écrire les tests, les lancer, constater l'échec annoncé. Aucun code de production avant cet échec (N-20).
6. Lancer la commande du champ « Vérification ». Résultat différent : corriger le code, jamais affaiblir ni désactiver un test.
7. Un commit par tâche, message du champ « Commit ». Marquer la tâche « faite ». S'il reste au moins 45 minutes de travail, prendre la tâche prenable suivante ; chaque agent travaille au moins 45 minutes par soir.
8. Fin de soirée : une seule demande de fusion pour P1, qui réunit les commits des quatre agents. Avant de l'ouvrir, l'agent qui l'ouvre applique lui-même la liste de contrôle de revue du chapitre D : la fusion dans `main` est automatique dès que l'intégration continue est verte.
9. Tâche non finie : elle reste « en cours » avec une note de trois lignes au plus (fait, reste, test en échec) ; son code non fini n'entre pas dans la demande de fusion.

### C.0.2 Quand un symbole d'une autre partie manque
- Contrôle : pour chaque ``Pn:`symbole` ``, `git grep -n "<symbole>"` dans les dossiers de la partie Pn (pour un fichier : `test -f <chemin>`). Une déclaration sans corps, un `TODO` ou un test désactivé ne comptent pas.
- Absent : la tâche n'est pas prenable ; écrire `bloquée par Pn:`symbole`` sur sa ligne de `docs/avancement/P1.md` ; passer à la suivante.
- Interdit : écrire le symbole à la place de l'autre partie, créer un fichier dans ses dossiers, copier son code dans `platform/`.
- Permis : une doublure dans un fichier de test de P1 (étape de provisionnement factice, module `data` factice, table `agent_hires` créée par le test), seulement quand la tâche le dit. Une doublure ne sort jamais d'un fichier `*.test.ts`, `*.int.test.ts` ou de `services/api/test/helpers/`.
- Fait d'une brique externe « à confirmer par l'essai Sx » : lire `docs/adr/spikes/S<x>-resultat.md`. Absent ou muet sur le point : appliquer le repli écrit dans la tâche, avec un commentaire `// piggy: repli <Sx> ; <voie de montée>`.

### C.0.3 Dossiers réservés, fichiers partagés, fichiers gelés
- P1 écrit dans : `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.npmrc`, `.nvmrc`, `tsconfig.base.json`, `eslint.config.js`, `.gitignore`, `CONTRIBUTING.md`, `.github/workflows/ci.yml`, `scripts/` (hors fichiers gelés), `packages/shared/` (hors fichiers des autres parties : `files.ts`, `ai.ts`, `data.ts`, `agents.ts`, leurs schémas), `services/api/{package.json,tsconfig.json}`, `services/api/src/{main,config,modules,web,worker,migrate}.ts`, `services/api/src/platform/`, `services/api/migrations/{global,cell}/*__p1_*.sql`, `services/api/test/`, `apps/portal/` (racine, `middleware.ts`, `app/auth/`, `app/bff/`, `app/[locale]/{layout,page,error,not-found}.tsx`, `app/[locale]/operator/`, `app/[locale]/t/[tenantId]/{layout,page}.tsx`, `inbox/`, `admin/`, `components/ui/`, `components/shell/`, `lib/`, `messages/`, `e2e/{shell,inbox,members,settings,audit}.spec.ts`), `infra/compose/`, `infra/keycloak/`, `infra/images/{api,portal}/`, `tests/e2e/{playwright.config.ts,helpers.ts,j0-organisation.spec.ts}`, `docs/ops/`, `docs/avancement/P1.md`.
- Fichiers partagés, par ajout seulement : `package.json` des paquets et `pnpm-lock.yaml` ; `apps/portal/messages/{fr,ar,en}.json` ; `tests/e2e/` ; `tests/fixtures/` ; `infra/images/` ; `scripts/` ; `services/api/src/modules.ts` ; `services/api/src/config.ts` ; `services/api/src/platform/provisioning/steps.ts` ; `packages/shared/src/index.ts` ; `packages/shared/src/schemas/audit-detail.ts` ; `scripts/licenses-allowlist.json`.
- Fichiers gelés, jamais modifiés : `docs/prompts/`, `docs/REFERENTIEL.md`, `docs/nuit/PROTOCOLE.md`, `CLAUDE.md`, `scripts/ci-depot.mjs`, `scripts/taches.mjs`, `scripts/depot.test.mjs`.
- `.github/` appartient à P1 : une demande d'une autre partie sur l'intégration continue arrive dans la description de sa demande de fusion ; P1 la traite par une tâche, jamais en passant.

### C.0.4 Fichiers d'assemblage (règle d'ajout)
Ces fichiers reçoivent une ligne par tâche ; deux tâches du même soir peuvent y ajouter chacune la sienne. À la réunion des commits du soir, un conflit s'y résout en gardant les deux ajouts, dans l'ordre des numéros de tâche :
`packages/shared/src/index.ts` (une ligne `export * from './<fichier>.js'`), `packages/shared/src/schemas/audit-detail.ts` (une entrée par action), `services/api/src/platform/index.ts` (une ligne `routes` ou `handlers` par sous-module), `apps/portal/messages/{fr,ar,en}.json` (clés de la tâche), `pnpm-lock.yaml` (régénéré par `pnpm install`, jamais édité à la main).

### C.0.5 Commandes, environnement, conventions
- Racine du dépôt `GhedamsiMohamedAziz/ainative` = racine du monorepo (là où A écrit `aziz/`). Tous les chemins partent de cette racine.
- Paquets : `./packages/shared`, `./services/api`, `./apps/portal`. Test d'un fichier : `pnpm --filter <paquet> exec node --import tsx --test <chemin dans le paquet>`. Avant que P1-T001 soit sur la branche : `pnpm dlx tsx --test <chemin depuis la racine>` ; le fichier n'importe alors que des types.
- Base de test : `export TEST_PG_ADMIN_URL=postgres://postgres:$(cat infra/compose/secrets/postgres_password)@127.0.0.1:5432/postgres` (pile Compose de P1-T008 démarrée), ou le service PostgreSQL de l'étage 2 de l'intégration continue. Les tests `*.int.test.ts` et ceux de `services/api/test/` passent par `dbTest()` de `services/api/test/helpers/db.ts` : sans `TEST_PG_ADMIN_URL`, ils sont sautés ; avec `REQUIRE_DB=1`, un saut est un échec (DC-03).
- Champ « Vérification » : « local » = poste de l'agent, sans service ; « pile » = PostgreSQL ou pile Compose démarrée, en local et à l'étage 2 de l'intégration continue ; « fil rouge » = étage 3.
- Scripts communs à chaque paquet : `typecheck` (`tsc --noEmit`), `lint` (`eslint src`), `test` (`node --import tsx --test --test-concurrency=1 "src/**/*.test.ts"`, plus `"test/**/*.test.ts"` pour `services/api`). L'intégration continue appelle `pnpm -r --if-present run typecheck`, `lint`, `test`.
- TypeScript strict ; `node:test` et `node:assert/strict` ; Playwright pour le bout en bout. Pas de bibliothèque de test, de simulation ou d'assertion supplémentaire.
- Vocabulaire du code, des messages et des commits : organisation, compte, membre, sujet, exécution, tâche de file (A.1.5). Aucun texte d'interface en dur ; aucun contenu, jeton, adresse ni valeur saisie dans un journal ou un `detail` d'audit.
- Règle piggy (N-21) : rien de spéculatif ; toute simplification porte `// piggy: <limite> ; <voie de montée>`. Jamais simplifiés : isolation, droits, approbations, audit, idempotence, secrets.
- Commits : Conventional Commits, portée = module (`repo`, `shared`, `db`, `auth`, `audit`, `secrets`, `queue`, `runs`, `approvals`, `notifications`, `settings`, `usage`, `mcp`, `tenants`, `members`, `provisioning`, `triggers`, `portal`, `infra`, `e2e`, `ci`, `docs`).

## C.1 Tableau récapitulatif par jalon

| Jalon | Tâches | Nombre | N'attendent rien d'une autre partie | Preuve du jalon |
|---|---|---|---|---|
| M0 | P1-T001 à P1-T009 | 9 | les 9 | `pnpm run ci:1` vert ; `docker compose up` : `aziz.localhost`, `office.aziz.localhost`, `id.aziz.localhost` répondent en TLS ; `apply-realm.ts` rejoué sans changement |
| M1 | P1-T010 à P1-T048 | 39 | toutes sauf P1-T036 | `tests/e2e/j0-organisation.spec.ts` vert sur la pile ; `isolation.test.ts` et `routes-cross-tenant.test.ts` verts |
| M2 | P1-T049 à P1-T058 | 10 | toutes | Invitation de 40 adresses ; deux `web` et deux `worker` sans double effet ; images `api` et `portal` construites |
| M3 | P1-T059 | 1 | la seule | Nouvelle version détectée en 60 s au plus (étape factice ; seuil S6) |
| M4 | P1-T060 à P1-T065 | 6 | toutes | Déclencheur horaire mis en file sans humain connecté ; courriel reçu dans Mailpit ; alerte de fatigue calculée ; façade MCP testée |
| M6 | P1-T066 | 1 | la seule | Organisation supprimée, audit conservé ; export en attente du contrat de P5 (C.4, point ouvert 1) |
| E1 | P1-T067 | 1 | la seule | `resume-after-kill.test.ts` : aucune action en double |
| E2 | P1-T068 | 1 | la seule | 1 000 organisations provisionnées par la file |
| E3 | P1-T069 | 1 | la seule | Création dans la cellule `active` la moins remplie |
| M7 | P1-T070 | 1 | la seule | `docs/ops/installation-dev.md` suivi par un tiers sans autre aide |

Socle attendu par les autres parties, livré le plus tôt possible : `ApiModule`, `canonicalJson`, `AzizError`, `authorize` (P1-T004 à P1-T006, M0) ; `registerTool` (P1-T011) ; `withTenant` (P1-T015) ; `withSystem` (P1-T016) ; tables `runs`, `run_steps`, `approvals`, `notifications` (P1-T018) ; `append` (P1-T019) ; `seal`, `open` (P1-T020) ; `enqueue` (P1-T024) ; `handle`, `schedule` (P1-T025) ; `notify` (P1-T026) ; `startRun`, `recordStep` (P1-T027) ; `waitFor`, `resumeRun`, `finishRun` (P1-T028) ; `requestApproval` (P1-T029) ; `getSettings`, `recordUsage` (P1-T032) ; `callTool` (P1-T033, P1-T034) ; `subjectForRun` (P1-T035).

Correspondance contrat → tâche. Routes : P1-H01 (T012) ; P1-H02 (T055) ; P1-H03 (T068) ; P1-H04 (T039) ; P1-H05 à P1-H08 (T049) ; P1-H09 (T066) ; P1-H10 (point ouvert 1 de C.4) ; P1-H11 (T050) ; P1-H12 (T065) ; P1-H13 à P1-H15 (T052) ; P1-H16 à P1-H18 (T051) ; P1-H19 à P1-H21 (T053) ; P1-H22 (T054) ; P1-H23 (T063) ; P1-H24 à P1-H27 (T031) ; P1-H28 à P1-H30 (T030) ; P1-H31 (T062) ; P1-H32, P1-H33 (T031). Files : P1-Q01 (T037 création, T066 suppression ; export : point ouvert 1 de C.4) ; P1-Q02 (T059) ; P1-Q03 (T041) ; P1-Q04 (contrat T024, preuve T067) ; P1-Q05 (T060) ; P1-Q06 (T029) ; P1-Q07 (T038 invitation, T061 notification) ; P1-Q08 (T041, rapprochement T060). Notifications : P1-N01 (T029) ; P1-N02 (T030) ; P1-N03 à P1-N05 (T028) ; P1-N06 (T039) ; P1-N07 (T063) ; P1-N08 (T050).

## C.2 Parallélisme : quatre pistes

Une piste est une suite de tâches qui touchent les mêmes dossiers. Deux tâches de pistes différentes n'ont aucun fichier commun hors fichiers d'assemblage (C.0.4).

| Piste | Dossiers | Tâches, dans l'ordre |
|---|---|---|
| A — Contrats, dépôt, assemblage, outils | racine, `scripts/`, `.github/`, `packages/shared/`, `services/api/src/{main,config,modules,web}.ts`, `platform/mcp/` | T001, T002, T003, T004, T005, T006, T007, T010, T011, T012, T033, T034, T064, T065, T070 |
| B — Base, identité, audit, secrets | `platform/{db,auth,audit,secrets}/`, `migrations/`, `services/api/test/`, `migrate.ts` | T013, T014, T015, T016, T017, T018, T019, T020, T021, T022, T023, T035, T036, T041, T054, T055, T067 |
| C — File, exécutions, approbations, organisations | `platform/{queue,runs,approvals,notifications,settings,usage,idempotency,provisioning,tenants,members,triggers}/`, `worker.ts` | T024, T025, T026, T027, T028, T029, T030, T031, T032, T037, T038, T039, T040, T049, T050, T051, T052, T053, T059, T060, T061, T062, T063, T066, T068, T069 |
| D — Pile de développement et portail | `infra/`, `apps/portal/`, `tests/e2e/` | T008, T009, T042, T043, T044, T045, T046, T047, T048, T056, T057, T058 |

Vagues de départ (chaque ligne : quatre tâches prenables ensemble, sans fichier commun hors assemblage) :
| Soir | Agent 1 (A) | Agent 2 (B) | Agent 3 (C) | Agent 4 (D) |
|---|---|---|---|---|
| 1 | T001 | T004 | T003 | T008 |
| 2 | T002 puis T007 | T005 | T010 | T009 puis T042 |
| 3 | T006 puis T011 | T013 | T012 | T043 |
| 4 | T033 dès que prenable, sinon T044 | T014 puis T015 | T017 puis T018 | T044 |
| 5 | T045 | T016 puis T019 | T024 | T020 |
| 6 | T034 dès que prenable | T022 puis T023 | T025 puis T026 | T046 |
À partir du soir 7, chaque agent suit sa piste et C.0.1, règle 3. La piste C est la plus longue : les agents des pistes A et D la rejoignent dès que leur piste attend.

## C.3 Tâches

### P1-T001 — Racine du monorepo et paquet `@aziz/shared`
- Jalon : M0
- Prérequis : aucun
- Attend d'autres parties : rien
- Parallélisable avec : P1-T003, P1-T004, P1-T008
- Fichiers : créer : `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `tsconfig.base.json`, `.gitignore`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/ids.ts` ; test : `packages/shared/src/ids.test.ts`
- Consomme : rien
- Produit : `package.json` racine (scripts `typecheck`, `lint`, `test`, `licenses`, `ci:1`, `ci:2`, `ci:3`), `packages/shared/src/index.ts`, `packages/shared/package.json` (paquet `@aziz/shared`), types `Brand`, `TenantId`, `CellId`, `UserId`, `AgentId`, `RunId`, `ApprovalId`, `NotificationId`, `TriggerId`, `InvitationId`, `SecretId`, `SkillId`, `BrowserTaskId`, `RecordingId`, `SourceId`, `PlanId`, `MigrationId`, `ChangeSetId`, `FileId`, `Digest`, `Locale`, fonctions `isUuid`, `hexOf`
- Tests à écrire d'abord :
  1. `isUuid accepte un UUID minuscule` — `isUuid('0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11') === true`
  2. `isUuid refuse majuscules et formes voisines` — `'0193F2A1-7C3E-7B1A-9F0E-2D4C6A8B0C11'`, `'0193f2a17c3e7b1a9f0e2d4c6a8b0c11'`, `''` → `false`
  3. `hexOf retire les tirets` — `hexOf('0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11') === '0193f2a17c3e7b1a9f0e2d4c6a8b0c11'`
  4. `hexOf refuse une valeur non UUID` — `hexOf('societe-pilote')` lève `TypeError` (un nom de schéma n'est jamais dérivé du slug, R-10)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './ids.js'` (lancement par `pnpm dlx tsx --test packages/shared/src/ids.test.ts`).
  2. `pnpm-workspace.yaml` : `apps/*`, `services/*`, `packages/*`. `.npmrc` : `ignore-scripts=true`, `engine-strict=true`, `include-workspace-root=true` (DC-01). `.nvmrc` : LTS active de Node au jour de la tâche. `.gitignore` : `node_modules`, `dist`, `.next`, `infra/compose/secrets/`, `.env`, `test-results`, `playwright-report`.
  3. `tsconfig.base.json` : `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `module` et `moduleResolution` `NodeNext`, `target` `ES2023`, `noEmit` ; `include` : `scripts/**/*.ts`, `infra/keycloak/**/*.ts`, `tests/e2e/**/*.ts` (chaque paquet redéfinit `include`).
  4. `package.json` racine, `private: true`, `packageManager` figé, `engines.node` = `.nvmrc`. Scripts propres à la racine : `typecheck` = `tsc -p tsconfig.base.json`, `lint` = `eslint scripts infra/keycloak tests/e2e`, `test` = `node --import tsx --test "scripts/*.test.ts" "infra/keycloak/*.test.ts"`, `licenses` = `tsx scripts/check-licenses.ts`. Scripts d'ensemble : `ci:1` = `pnpm -r --if-present run typecheck && pnpm -r --if-present run lint && pnpm -r --if-present run test && pnpm run licenses` ; `ci:2` = `REQUIRE_DB=1 pnpm --filter ./services/api run test` ; `ci:3` = `playwright test -c tests/e2e/playwright.config.ts`. Dépendances de développement racine : `typescript`, `tsx`, `@types/node`.
  5. `packages/shared/package.json` : nom `@aziz/shared`, `type: module`, `exports` `./src/index.ts`, aucune dépendance d'exécution, scripts `typecheck`, `lint`, `test` de C.0.5. `tsconfig.json` étend la base, `include: ["src"]`, `lib: ["ES2023"]` sans types Node (rien de Node dans ce paquet).
  6. `ids.ts` : déclarations de A.5.4 (section `ids.ts`) ; `isUuid` par motif `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` ; `hexOf` = `isUuid` puis retrait des tirets. `index.ts` : `export * from './ids.js'`.
  7. `pnpm install` ; commiter `pnpm-lock.yaml`.
- Vérification : local — `pnpm install --frozen-lockfile && pnpm -r --if-present run typecheck && pnpm -r --if-present run test` → code 0, 4 tests passés.
- Terminé quand : l'intégration continue, qui voit désormais un `package.json`, passe les trois commandes `pnpm -r --if-present run …` en vert.
- Commit : `chore(repo): monorepo pnpm et paquet @aziz/shared`

### P1-T002 — Gardes de qualité : ESLint, CSS logique, licences
- Jalon : M0
- Prérequis : P1-T001
- Attend d'autres parties : rien
- Parallélisable avec : P1-T005, P1-T007, P1-T009, P1-T010
- Fichiers : créer : `eslint.config.js`, `scripts/check-css-logical.ts`, `scripts/check-licenses.ts`, `scripts/licenses-allowlist.json` ; modifier : `package.json` (dépendances `eslint`, `typescript-eslint`) ; test : `scripts/eslint-rules.test.ts`, `scripts/check-css-logical.test.ts`, `scripts/check-licenses.test.ts`
- Consomme : `pnpm licenses list --json`, `infra/compose/docker-compose.yml` (s'il existe)
- Produit : `eslint.config.js` (règles N-03 et N-07), `scripts/check-css-logical.ts`, `scripts/check-licenses.ts`, `scripts/licenses-allowlist.json`
- Tests à écrire d'abord :
  1. `pg interdit hors de platform/db et platform/auth` — `lintText("import pg from 'pg'", { filePath: 'services/api/src/files/x.ts' })` → 1 message `no-restricted-imports` ; même texte sous `services/api/src/platform/db/pool.ts` → 0
  2. `tx.ts interdit hors de platform/db` — `import { begin } from '../db/tx.js'` dans `services/api/src/platform/runs/x.ts` → 1 message
  3. `setInterval et console.log interdits dans services/api/src` — chacun → 1 message ; dans `apps/portal/lib/x.ts` → 0
  4. `CSS physique refusé` — `checkCss('.a{margin-left:4px}')` → `[{ line: 1, property: 'margin-left' }]` ; `left:`, `right:`, `padding-right`, `border-left`, `text-align: left` refusés ; `margin-inline-start`, `inset-inline-end`, `text-align: start` acceptés
  5. `licence inconnue refusée` — `checkLicenses([{ name: 'x', version: '1.0.0', license: 'SSPL-1.0' }], allowlist)` → `{ ok: false, offenders: ['x@1.0.0 SSPL-1.0'] }` ; `MIT` → `ok: true` ; exception nommée `{ name, version, reason }` → acceptée
  6. `image non épinglée refusée` — `checkImages('image: postgres:18')` → refus ; `image: postgres:18@sha256:<64 hexa>` listée dans `allowlist.images` → acceptée
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './check-css-logical.js'` (lancement par `pnpm test`).
  2. `eslint.config.js` (configuration plate, `typescript-eslint`) : `no-restricted-imports` pour `pg` et `**/platform/db/tx*` sur `services/api/src/**` sauf `platform/db/**` et `platform/auth/**` ; `no-restricted-globals` et `no-restricted-properties` pour `setInterval` et `console.log` sur `services/api/src/**` ; `.mjs` gelés de `scripts/` ignorés.
  3. `check-css-logical.ts` : parcourt `apps/portal/**/*.css`, ligne par ligne, refuse les propriétés et valeurs physiques listées au test 4 ; sort avec le code 1 et `fichier:ligne propriété`.
  4. `licenses-allowlist.json` : `{ "licenses": [ …liste de A.8… ], "exceptions": [], "images": [] }`. `check-licenses.ts` : lit `pnpm licenses list --json` et les lignes `image:` de `infra/compose/docker-compose.yml` ; code 1 avec la liste des fautifs. Licences refusées même si listées : SSPL, BUSL, Elastic, « Commons Clause ».
  5. Brancher les deux contrôles dans `ci:1` (après `licenses`, ajouter `tsx scripts/check-css-logical.ts`).
- Vérification : local — `pnpm run ci:1` → code 0 ; `echo '.x{left:0}' > /tmp/a.css && pnpm exec tsx scripts/check-css-logical.ts /tmp/a.css` → code 1.
- Terminé quand : les six tests passent et `ci:1` lance lint, CSS et licences.
- Commit : `chore(repo): ESLint N-03 N-07, CSS logique, garde-licences`

### P1-T003 — Types partagés du socle
- Jalon : M0
- Prérequis : aucun
- Attend d'autres parties : rien
- Parallélisable avec : P1-T001, P1-T004, P1-T008
- Fichiers : créer : `packages/shared/src/subject.ts`, `scopes.ts`, `resource-ref.ts`, `runs.ts`, `approvals.ts`, `notifications.ts`, `settings.ts`, `audit.ts`, `tools.ts` (tous sous `packages/shared/src/`) ; modifier : `packages/shared/src/index.ts` ; test : `packages/shared/src/subject.test.ts`, `packages/shared/src/scopes.test.ts`
- Consomme : types de `ids.ts`
- Produit : `Role`, `Scope`, `Via`, `Grant`, `Subject`, `Principal`, `ActorRef`, `actorOf`, `scopesForRole`, `ResourceType`, `ResourceSub`, `ResourceRef`, `RunKind`, `RunStatus`, `RunTrigger`, `Budget`, `RunCost`, `StepKind`, `StepOutcome`, `WaitSpec`, `QueuePayload`, `ApprovalKind`, `ApprovalStatus`, `ApprovalRequest`, `ApprovalDecision`, `NotificationType`, `NotificationChannel`, `TriggerKind`, `UsageKind`, `AiPolicy`, `TenantSettings`, `AuditOutcome`, `AuditEvent`, `ToolResult`, `ToolCallContext`, `ToolSpec`
- Tests à écrire d'abord :
  1. `scopesForRole owner et admin` — 11 portées chacun, `external:send` compris
  2. `scopesForRole member` — exactement `['files:read','files:write','data:read','data:write','web:read','web:write','mail:read','mail:write']`
  3. `scopesForRole guest` — `['files:read']`
  4. `actorOf agent porte le mandant` — `actorOf({ kind: 'agent', id: 'a1', onBehalfOf: 'u1', … })` → `{ kind: 'agent', id: 'a1', onBehalfOf: 'u1' }`
  5. `actorOf système et exploitant` — système de motif `purge_daily` → `{ kind: 'system', id: 'purge_daily' }` ; exploitant `o1` → `{ kind: 'operator', id: 'o1' }`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './scopes.js'`.
  2. Recopier les déclarations de A.5.4 sections `subject.ts, scopes.ts` à `settings.ts`, exportées, sans modification de nom ni de forme. `Scope` est une union fermée ; ajouter `ALL_SCOPES` (tableau constant des 11 valeurs) dans `scopes.ts`.
  3. Écrire `scopesForRole` (table constante) et `actorOf` (une ligne par genre de sujet).
  4. Ajouter une ligne d'export par fichier dans `index.ts`.
- Vérification : local — `pnpm --filter ./packages/shared run test && pnpm --filter ./packages/shared run typecheck` → 5 tests passés, code 0.
- Terminé quand : `@aziz/shared` exporte tous les types de A.5.4 (hors `authz.ts`, `errors.ts`) et compile en mode strict.
- Commit : `feat(shared): types du socle, scopesForRole, actorOf`

### P1-T004 — Erreurs, JSON canonique, définitions de schéma
- Jalon : M0
- Prérequis : aucun
- Attend d'autres parties : rien
- Parallélisable avec : P1-T001, P1-T003, P1-T008
- Fichiers : créer : `packages/shared/src/errors.ts`, `packages/shared/src/canonical-json.ts`, `packages/shared/src/schemas/defs.ts` ; modifier : `packages/shared/src/index.ts` ; test : `packages/shared/src/errors.test.ts`, `canonical-json.test.ts`, `schemas/defs.test.ts`
- Consomme : rien
- Produit : `ErrorCode`, `ApiError`, `ERRORS` (table code → `{ status, retryable }`), `AzizError`, `toApiError`, `canonicalJson`, `defs` (définitions `#/$defs/…` de B.1.2)
- Tests à écrire d'abord :
  1. `liste fermée de 46 codes` — `Object.keys(ERRORS).length === 46` ; `ERRORS['forbidden.cross_tenant']` = `{ status: 404, retryable: false }` ; `ERRORS['auth.token_expired']` = `{ status: 401, retryable: true }` ; `ERRORS['approval.expired'].status === 410`
  2. `AzizError refuse un code inconnu` — `new AzizError('foo.bar')` lève `TypeError`
  3. `toApiError d'une AzizError` — `toApiError(new AzizError('approval.expired', { approvalId: 'x' }))` → `{ code: 'approval.expired', messageKey: 'errors.approval.expired', retryable: false, approvalId: 'x' }`
  4. `toApiError d'une exception inconnue` — `toApiError(new Error('boom'), 'req-1')` → `code: 'internal'`, `retryable: true`, `details.requestId: 'req-1'`, aucun champ ne contient `boom`
  5. `canonicalJson trie les clés à toute profondeur` — `canonicalJson({ b: 1, a: { d: [2, 1], c: null } }) === '{"a":{"c":null,"d":[2,1]},"b":1}'`
  6. `canonicalJson normalise les nombres` — `canonicalJson({ x: 1.0, y: -0 }) === '{"x":1,"y":0}'`
  7. `canonicalJson refuse l'inexprimable` — `undefined`, `NaN`, `Infinity`, une fonction, un `bigint` → `AzizError` `validation.invalid`
  8. `defs.slug` — motif accepte `societe-pilote`, refuse `Ab`, `-ab`, `a` ; `defs.uuid` accepte l'exemple de B.1.2
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './errors.js'`.
  2. `errors.ts` : table `ERRORS` recopiée du référentiel 9.1 (46 codes, statut, rejouable) ; `ErrorCode = string` (A.5.4) ; `AzizError` (`code`, champs facultatifs `resource`, `runId`, `approvalId`, `details`) ; `toApiError(e, requestId?)`.
  3. `canonical-json.ts` : parcours récursif ; clés triées par ordre des points de code ; aucun espace ; nombres par `JSON.stringify` après normalisation de `-0`.
  4. `schemas/defs.ts` : objet `defs` = bloc `$defs` de B.1.2, exporté tel quel.
  5. Lignes d'export dans `index.ts`.
- Vérification : local — `pnpm --filter ./packages/shared run test` → 8 tests passés (si P1-T001 n'est pas encore là : `pnpm dlx tsx --test` sur chaque fichier).
- Terminé quand : toute erreur du socle peut être levée par `AzizError` et rendue par `toApiError`, et `canonicalJson` sert de base unique à toute empreinte.
- Commit : `feat(shared): erreurs fermées, JSON canonique, définitions de schéma`

### P1-T005 — `authorize()` : matrice des humains et de l'exploitant
- Jalon : M0
- Prérequis : P1-T003, P1-T004
- Attend d'autres parties : rien
- Parallélisable avec : P1-T002, P1-T007, P1-T009, P1-T010
- Fichiers : créer : `packages/shared/src/authz.ts` ; modifier : `packages/shared/src/index.ts` ; test : `packages/shared/src/authz.test.ts`
- Consomme : `Subject`, `ResourceRef`, `Role`
- Produit : `Action`, `AuthzContext`, `Decision`, `authorize` (sujets `user`, `operator`, `system`)
- Tests à écrire d'abord :
  Jeu d'essai : organisation A = `ta`, B = `tb` ; sujet `user` de A avec `mfa: true` sauf mention.
  1. `autre organisation` — toute action d'un sujet de A sur `{ tenantId: tb, … }` → `{ allow: false, reason: 'forbidden.cross_tenant' }`
  2. `inviter un membre` — `('admin', member)` : `owner`, `admin` → `allow` ; `member`, `guest` → `forbidden.role` ; `admin` avec `mfa: false` → `auth.mfa_required`
  3. `réglages` — `('read' | 'write', settings)` : `owner`, `admin` avec MFA → `allow` ; `member` → `forbidden.role`
  4. `politique IA` — `('admin', settings)` : `owner` → `allow` ; `admin` → `forbidden.role`
  5. `audit et usage` — `('read', tenant)` : `owner`, `admin` → `allow` ; `member` → `forbidden.role` ; exploitant sans `support` → `forbidden.role` ; exploitant avec `support.tenantId = ta` → `allow` ; même exploitant, action `write` → `forbidden.role`
  6. `décider une approbation` — `('approve', approval)` : `owner`, `admin`, `member` → `allow` ; `guest` → `forbidden.role` ; exploitant → `forbidden.agent_cannot_approve`
  7. `organisation` — `('admin', tenant)` : exploitant avec MFA → `allow` ; sans MFA → `auth.mfa_required` ; `owner` → `forbidden.role`
  8. `export` — `('share', tenant)` : `owner` avec MFA → `allow` ; `admin` → `forbidden.role`
  9. `pureté` — 1 000 appels identiques rendent des objets égaux ; le fichier n'importe rien hors de `packages/shared`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './authz.js'`.
  2. Table de règles `RULES` : clé `<action>:<ResourceType>`, valeur `{ roles, mfa, operator?, agentScope? }`. Correspondance imposée des lignes de la matrice 6.3 (DC-04) : membres et invitations `admin:member`, `admin:invitation` (MFA) ; réglages `read:settings`, `write:settings` (MFA) ; politique IA `admin:settings` (`owner`, MFA) ; audit et usage `read:tenant` ; approbations `read:approval` (`member+`), `approve:approval` ; exécutions `read:run` (`member+`), `write:run` (annulation, `member+`, filtre « les siennes » par la route), `run:agent` (`admin+`) ; agents et déclencheurs `admin:agent`, `write:trigger` (`admin+`, MFA) ; notifications `read:notification`, `write:notification` (`member+`) ; assistant `run:space` (`member+`) ; fichiers `read|write|share|delete` sur `file`, `folder`, `space` (tous rôles : OpenCloud juge) ; organisation `admin:tenant` (exploitant, MFA) ; export `share:tenant` (`owner`, MFA) ; demande d'accès support `write:approval` (exploitant seul) ; lignes du Data Studio de 6.3 sur `source`, `plan`, `migration`, `table`, `row`, `change_set` (`migrate:*` → `needsApproval: true` ; `read|write:table` pour `member` seulement si `ctx.tableAccess = 'members'`) ; skills et tâches navigateur `write:skill` (`admin+`), `run:browser_task` (`member+`) ; boîte aux lettres `write:mail` (`member+`).
  3. `authorize` : (a) `resource.tenantId` ≠ organisation du sujet → `forbidden.cross_tenant` ; (b) exploitant : `admin:tenant`, `write:approval`, ou lecture (`read`) sous `support` de la même organisation, sinon `forbidden.role` ; (c) humain : rôle ∉ `roles` → `forbidden.role`, puis `mfa` exigé et absent → `auth.mfa_required` ; (d) `approve` par un sujet non `user` → `forbidden.agent_cannot_approve`. Sujet `system` : `allow` sur sa propre organisation (tâches de fond), jamais `approve`.
  4. Ligne d'export dans `index.ts`.
- Vérification : local — `pnpm --filter ./packages/shared exec node --import tsx --test src/authz.test.ts` → 9 tests passés.
- Terminé quand : chaque ligne humaine et exploitant de la matrice A.3.7 a au moins un cas autorisé et un cas refusé dans le test.
- Commit : `feat(shared): authorize, matrice des humains et de l'exploitant`

### P1-T006 — `authorize()` : agents, portées, octrois, approbation, règle des trois
- Jalon : M0
- Prérequis : P1-T005
- Attend d'autres parties : rien
- Parallélisable avec : P1-T007, P1-T010, P1-T011, P1-T012
- Fichiers : modifier : `packages/shared/src/authz.ts` ; test : `packages/shared/src/authz-agent.test.ts`
- Consomme : `Subject` de genre `agent`, `Grant`, `AuthzContext`
- Produit : `authorize` complète (sujets `agent`), règle des trois dans `Decision.needsApproval`
- Tests à écrire d'abord :
  Jeu d'essai : agent de A, `scopes: ['files:read','data:read','data:write','external:send']`, `approvalScopes: ['data:write','external:send']`, octroi `table factures` `['read','write']`.
  1. `portée absente` — `('write', file)` → `forbidden.scope`
  2. `fichier : portée seule, OpenCloud juge le reste` — `('read', file 'oc-1')` sans octroi sur `oc-1` → `allow`
  3. `table hors octroi` — `('read', table 'clients')` → `forbidden.grant` ; `('read', table 'factures')` → `allow`, `needsApproval: false`
  4. `portée soumise à approbation` — `('write', table 'factures')` → `allow`, `needsApproval: true`
  5. `site hors octroi` — `('read', web)` avec `sub.url = 'https://x.example/p'` sans octroi `site` `https://x.example` → `forbidden.grant` (agent muni de `web:read`)
  6. `règle des trois` — agent sans `external:send` dans `approvalScopes`, `ctx = { sink: 'external', taint: { private: true, untrusted: true } }`, action `send` → `needsApproval: true` ; une seule teinte → `false`
  7. `approbation forcée` — `ctx.alwaysApprove: true` → `needsApproval: true`
  8. `un agent n'approuve jamais` — `('approve', approval)` → `forbidden.agent_cannot_approve`
  9. `action d'administration refusée` — `('admin', member)`, `('read', tenant)` → `forbidden.role`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 'forbidden.scope', got 'forbidden.role'` (agents encore refusés en bloc).
  2. Portée requise = `<domaine>:<verbe>` : domaine par type de ressource (`file`, `folder`, `space` → `files` ; `table`, `row`, `source`, `plan`, `migration`, `change_set` → `data` ; `web`, `browser_task`, `skill` → `web` ; `mail` → `mail`), verbe par action (`read` → `read` ; `write`, `migrate`, `run` → `write` ; `delete` → `delete` ; `send`, ou `ctx.sink = 'external'` → `external:send`). Portée absente → `forbidden.scope`.
  3. Octroi : exigé pour `table` (`resourceId` = `resource.id`) et `web` (`resourceType: 'site'`, origine de `sub.url` ou de `resource.id`), avec l'action demandée ; absent → `forbidden.grant`. `file` et `folder` : aucun contrôle d'octroi ici (R-18).
  4. `needsApproval` = portée dans `approvalScopes`, ou `ctx.alwaysApprove`, ou (`sink = 'external'` et les deux teintes).
- Vérification : local — `pnpm --filter ./packages/shared run test` → tests de `authz.test.ts` et `authz-agent.test.ts` passés.
- Terminé quand : `authorize` couvre les six colonnes de la matrice et rend `needsApproval` selon A.3.5, temps 5 et 7.
- Commit : `feat(shared): authorize pour les agents, octrois et règle des trois`

### P1-T007 — Schémas JSON du socle
- Jalon : M0
- Prérequis : P1-T003, P1-T004
- Attend d'autres parties : rien
- Parallélisable avec : P1-T002, P1-T005, P1-T009, P1-T010
- Fichiers : créer : `packages/shared/src/schemas/tenant-settings.ts`, `schemas/approval.ts`, `schemas/queue.ts`, `schemas/audit-detail.ts` ; modifier : `packages/shared/src/index.ts`, `packages/shared/package.json` (dépendance de développement `ajv`) ; test : `packages/shared/src/schemas/schemas.test.ts`
- Consomme : `defs`, types de `settings.ts`, `approvals.ts`, `runs.ts`
- Produit : `tenantSettingsSchema`, `tenantSettingsPatchSchema`, `approvalRequestSchema`, `approvalDecisionSchema`, `queuePayloadSchemas` (une entrée par file de P1-Q01 à P1-Q08), `AUDIT_DETAIL_KEYS` dans `packages/shared/src/schemas/audit-detail.ts`
- Tests à écrire d'abord :
  Jeu d'essai : compilation par `ajv` en mode strict, en test seulement.
  1. `réglages complets` — l'exemple de P1-H19 est valide ; `extension.pollSeconds: 60` → invalide ; champ inconnu `settings.foo` → invalide
  2. `mise à jour partielle` — le corps d'exemple de P1-H20 est valide ; `{}` → invalide (`minProperties`) ; `settings.quotas` → invalide ; `allowedOrigins: ['http://x.example']` → invalide
  3. `décision` — `{ decision: 'approve' }` valide ; `{ decision: 'ok' }` invalide ; `reason` de 501 caractères invalide
  4. `charges utiles` — `{ tenantId, cell: 'c1', runId, op: 'create' }` valide pour `provision.tenant` ; `{ tenantId: null, cell: 'c1' }` valide pour `purge.daily` ; `notify.email` avec `invitationId` et `notificationId` ensemble → invalide (`oneOf`)
  5. `clés d'audit` — `AUDIT_DETAIL_KEYS['member.role_changed']` deepEqual `['role','previousRole']` ; toutes les actions de B.4.2, plus `trigger.created`, `trigger.updated`, `trigger.deleted`, `trigger.fired` (`kind`, `cron`, `tz`), sont présentes
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './tenant-settings.js'`.
  2. Recopier en objets TypeScript `as const` : sortie de P1-H19 (lecture complète) et entrée de P1-H20 (mise à jour) ; schémas de `ApprovalRequest` et de l'entrée de P1-H30 ; charges utiles de B.3.2 à B.3.9, `additionalProperties: false` partout (N-17).
  3. `audit-detail.ts` : `AUDIT_DETAIL_KEYS: Record<string, readonly string[]>`, une entrée par action de B.4.2 ; en tête du fichier, commentaire : « chaque partie ajoute ses actions ici, une entrée par ligne (fichier d'assemblage) ».
- Vérification : local — `pnpm --filter ./packages/shared exec node --import tsx --test src/schemas/schemas.test.ts` → 5 tests passés.
- Terminé quand : `api`, le portail et les tests importent ces schémas sans les recopier (B.6.3, règle 7).
- Commit : `feat(shared): schémas JSON des réglages, approbations, files, détails d'audit`

### P1-T008 — Pile Compose de développement
- Jalon : M0
- Prérequis : aucun
- Attend d'autres parties : rien
- Parallélisable avec : P1-T001, P1-T003, P1-T004
- Fichiers : créer : `infra/compose/docker-compose.yml`, `infra/compose/Caddyfile`, `infra/compose/.env.example`, `infra/compose/init-dev.sh`, `infra/compose/postgres/init.sql`
- Consomme : `docs/adr/spikes/S1-resultat.md` (préfixes d'OpenCloud), s'il existe
- Produit : `infra/compose/docker-compose.yml` (services `caddy`, `postgres`, `keycloak`, `opencloud`, `collabora`, `tika`, `smtp`), `infra/compose/postgres/init.sql` (rôles `aziz_owner`, `aziz_app`, `aziz_prov`, bases `aziz_cell`, `aziz_global`, `keycloak`), `infra/compose/init-dev.sh`
- Tests à écrire d'abord :
  Jeu d'essai : contrôles en ligne de commande, consignés dans la description de la demande de fusion.
  1. `configuration valide` — `docker compose -f infra/compose/docker-compose.yml config -q` → code 0
  2. `trois hôtes en TLS` — `curl -s -o /dev/null -w '%{http_code}' --cacert <autorité Caddy> https://id.aziz.localhost/` → code HTTP 200 ou 302 ; idem `office.aziz.localhost` ; `https://aziz.localhost/` → réponse de Caddy (502 admis tant que le portail n'est pas dans la pile)
  3. `rôles SQL conformes` — `SELECT rolname, rolsuper, rolbypassrls, rolinherit FROM pg_roles WHERE rolname LIKE 'aziz_%'` → `aziz_app` : `f, f, f` ; `aziz_prov` : `f, t, …` ; `aziz_owner` : `f, f, …`
  4. `aziz_app peut prendre aziz_prov sans en hériter` — connecté en `aziz_app` : `SET ROLE aziz_prov` réussit ; `SELECT pg_has_role('aziz_app','aziz_prov','USAGE')` → `false`
  5. `aucun secret commité` — `git ls-files infra/compose/secrets` → vide
- Étapes :
  1. Écrire les contrôles ; les lancer ; échec attendu : `no such file or directory` (fichier Compose absent).
  2. `init-dev.sh` : crée `infra/compose/secrets/` (mode 700) et y écrit, s'ils manquent, `postgres_password`, `pg_owner_password`, `pg_app_password`, `keycloak_admin_password`, `portal_client_secret`, `api_client_secret`, `portal_session_key` (32 octets en base64), `master-1.key` (32 octets en base64) ; rejouable sans écraser.
  3. `postgres/init.sql` : bloc SQL de A.5.1, mots de passe lus par `\set owner_pw \`cat /run/secrets/pg_owner_password\`` puis `PASSWORD :'owner_pw'` ; droits de schéma de A.5.1 dans chaque base (`\connect`).
  4. `docker-compose.yml` : images épinglées par empreinte (`@sha256:`) ; `postgres` (18, port publié sur `127.0.0.1:5432`, `init.sql` dans `/docker-entrypoint-initdb.d/`) ; `keycloak` (base `keycloak`, derrière le mandataire, nom d'hôte `https://id.aziz.localhost`) ; `opencloud`, `collabora`, `tika` (épinglés, sans configuration métier : P2) ; `smtp` = Mailpit (SMTP 1025, API HTTP publiée sur `127.0.0.1:8025`) ; `caddy` portant les alias réseau `aziz.localhost`, `office.aziz.localhost`, `id.aziz.localhost` ; secrets montés en fichiers.
  5. `Caddyfile` : `tls internal` ; `id.aziz.localhost` → `keycloak:8080` ; `office.aziz.localhost` → `collabora:9980` ; `aziz.localhost` : `/api/*`, `/mcp/*` → `api-web:8080`, puis matcheur `@opencloud` → `opencloud:9200`, puis le reste → `portal:3000`. Préfixes de `@opencloud` : ceux de `S1-resultat.md` ; absents : repli `@opencloud` = tout chemin hors `/`, `/fr*`, `/ar*`, `/en*`, `/auth/*`, `/bff/*`, `/_next/*`, `/api/*`, `/mcp/*`, avec `# piggy: repli S1 ; liste exacte des préfixes après S1` (DC-05).
  6. `.env.example` : toutes les variables de A.7.1 et A.7.2 avec leur valeur de développement ; chemins `…_FILE` vers `/run/secrets/…` ; aucun secret.
  7. Ajouter les empreintes d'images à `scripts/licenses-allowlist.json` si P1-T002 est déjà sur la branche ; sinon P1-T002 le fera.
- Vérification : pile — `sh infra/compose/init-dev.sh && docker compose -f infra/compose/docker-compose.yml up -d --wait` puis les contrôles 2 à 5 → tous conformes.
- Terminé quand : la pile démarre depuis un clone propre avec deux commandes, et les rôles SQL ont exactement les attributs de A.5.1.
- Commit : `feat(infra): pile Compose de développement`

### P1-T009 — Realm Keycloak `aziz` rejouable
- Jalon : M0
- Prérequis : P1-T001, P1-T008
- Attend d'autres parties : rien
- Parallélisable avec : P1-T002, P1-T005, P1-T007, P1-T010
- Fichiers : créer : `infra/keycloak/realm-aziz.json`, `infra/keycloak/apply-realm.ts` ; modifier : `infra/compose/docker-compose.yml` (import du realm au démarrage de `keycloak`) ; test : `infra/keycloak/apply-realm.test.ts`
- Consomme : API d'administration REST de Keycloak (par `fetch`), secrets de `infra/compose/secrets/`
- Produit : realm `aziz` (clients `portal`, `extension`, `api`, `opencloud`), `infra/keycloak/apply-realm.ts`
- Tests à écrire d'abord :
  Jeu d'essai : faux `fetch` qui tient un état du realm en mémoire, dans le test.
  1. `premier passage crée` — realm vide → crée les quatre clients, le mappeur d'audience `api` sur `portal` et `extension`, la correspondance `acr` `mfa`, le SMTP vers `smtp:1025`
  2. `second passage n'écrit rien` — même état → zéro requête `POST` ni `PUT`
  3. `réglages imposés` — après passage : `revokeRefreshToken === false` ; client `portal` confidentiel, adresse de retour `https://aziz.localhost/auth/callback` ; client `extension` public avec PKCE `S256` ; compte de service du client `api` limité à `manage-users` et `view-users` du realm
  4. `aucun secret dans les journaux` — la sortie du script ne contient aucune valeur lue dans `secrets/`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './apply-realm.js'` (lancement par `pnpm test`).
  2. `realm-aziz.json` : realm minimal importé au premier démarrage (nom `aziz`, connexion avec second facteur OTP pour les comptes qui l'ont configuré, jetons sans revendication de rôle ni de groupe).
  3. `apply-realm.ts` : lit l'état par `GET`, compare, n'écrit que la différence ; clients, audiences, durées de jeton (accès 300 s), `revokeRefreshToken = false` (DR-07), SMTP, correspondance du niveau d'authentification `mfa` (pour que `acr` vaille `mfa` après un second facteur), premier exploitant d'après `AZIZ_AUTH_BOOTSTRAP_OPERATOR` (adresse seulement ; l'identifiant est relu et affiché pour `migrate`).
  4. Point à confirmer à l'installation (A.9.3, point 2) : nom exact du réglage qui fait porter `acr = mfa` dans la version figée ; consigner la valeur retenue en commentaire `// relevé M0 :` dans `apply-realm.ts`.
- Vérification : pile — `pnpm exec tsx infra/keycloak/apply-realm.ts` deux fois → second passage « 0 changement » ; `curl -s --cacert … https://id.aziz.localhost/realms/aziz/.well-known/openid-configuration` → champ `issuer` = `https://id.aziz.localhost/realms/aziz`.
- Terminé quand : le realm se reconstruit à l'identique depuis un Keycloak vide par une seule commande.
- Commit : `feat(infra): realm aziz et apply-realm rejouable`

### P1-T010 — Paquet `services/api` : commandes, configuration, modules
- Jalon : M1
- Prérequis : P1-T001, P1-T004
- Attend d'autres parties : rien
- Parallélisable avec : P1-T005, P1-T006, P1-T007, P1-T009, P1-T042
- Fichiers : créer : `services/api/package.json`, `services/api/tsconfig.json`, `services/api/src/main.ts`, `services/api/src/config.ts`, `services/api/src/modules.ts`, `services/api/src/platform/index.ts` ; test : `services/api/src/config.test.ts`, `services/api/src/main.test.ts`
- Consomme : `AzizError`, types de `@aziz/shared`
- Produit : `services/api/package.json`, `services/api/src/modules.ts`, `ApiModule`, `modules`, `loadConfig`, `Config`, `services/api/src/main.ts`, module `platform`
- Tests à écrire d'abord :
  1. `variable requise absente` — `loadConfig({ AZIZ_CELL_HOST: 'aziz.localhost' }, 'web')` lève une erreur dont le message liste `AZIZ_CELL_ID` et ne contient aucune valeur
  2. `variable AZIZ_ inconnue` — `AZIZ_FOO=1` en plus d'un jeu complet → erreur qui nomme `AZIZ_FOO`
  3. `forme fautive` — `AZIZ_CELL_ID=C1` → erreur qui nomme `AZIZ_CELL_ID`
  4. `parser sans clé maîtresse` — commande `parser` avec `AZIZ_SECRETS_KEY_DIR` présent → erreur ; sans → configuration rendue
  5. `fichiers de secrets lus` — `AZIZ_DB_CELL_URL_FILE` vers un fichier temporaire → `config.db.cellUrl` = contenu sans fin de ligne
  6. `défauts` — `httpPort === 8080`, `logLevel === 'info'`, `shutdownGraceSeconds === 25`, `dbPoolMax === 10`
  7. `commande inconnue` — `main(['node', 'main.js', 'serve'])` rend le code 1
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './config.js'`.
  2. `package.json` : `@aziz/shared` (`workspace:*`), et d'un coup les dépendances de M1 (DC-02) : `fastify`, `pg`, `pg-boss`, `jose` ; développement : `@types/pg`. Scripts de C.0.5 ; `start` = `node dist/main.js`, `build` = `tsc -p tsconfig.json --outDir dist --noEmit false`.
  3. `config.ts` : schéma de toutes les variables de A.7.1 (nom, forme, défaut, commandes qui l'exigent) ; `AZIZ_SMTP_URL` et `AZIZ_SMTP_FROM` facultatives jusqu'à P1-T061 ; lecture des `…_FILE` ; arrêt avec la liste des noms fautifs. En tête : « chaque partie ajoute ses variables `AZIZ_<MODULE>_<NOM>` ici ».
  4. `modules.ts` : type `ApiModule` de A.5.4 (champs `name`, `routes`, `registerTools`, `registerHandlers`, `purge`, `dataReaderLogin`) ; `export const modules: ApiModule[] = [platformModule]`, ordre imposé `platform`, `files`, `ai`, `data`, `agents`, `browser`, `connectors` (une ligne par partie).
  5. `platform/index.ts` : `platformModule` avec `routes` (greffon Fastify vide qui recevra une ligne par sous-module) et `registerHandlers` (vide).
  6. `main.ts` : premier argument ∈ `web`, `worker`, `parser`, `migrate` ; `loadConfig(process.env, commande)` ; import dynamique de `web.ts`, `worker.ts` ou `migrate.ts` (créés par P1-T012, P1-T024, P1-T013 ; absents : code 1 et message « commande non livrée ») ; code de sortie.
- Vérification : local — `pnpm install && pnpm --filter ./services/api run test && pnpm --filter ./services/api run typecheck` → 7 tests passés.
- Terminé quand : `node --import tsx services/api/src/main.ts serve` sort avec le code 1, et une autre partie peut ajouter son module par une ligne de `modules.ts`.
- Commit : `feat(api): commandes, loadConfig, ApiModule`

### P1-T011 — Registre d'outils : `registerTool()`
- Jalon : M1
- Prérequis : P1-T003, P1-T010
- Attend d'autres parties : rien
- Parallélisable avec : P1-T006, P1-T012, P1-T013, P1-T043
- Fichiers : créer : `services/api/src/platform/mcp/registry.ts`, `services/api/src/platform/mcp/index.ts` ; test : `services/api/src/platform/mcp/registry.test.ts`
- Consomme : `ToolSpec`, `Scope`, `ALL_SCOPES`, `ApprovalRequest`, `Action`
- Produit : `registerTool(spec, handler, hooks?)`, `ToolHooks`, `ToolCallPlan`, `ApprovalDraft`, `getTool`, `listTools`
- Tests à écrire d'abord :
  Jeu d'essai : spécimens `test.read_note`, `test.write_note`, `test.send_note` de B.2.6, déclarés dans le fichier de test.
  1. `les trois outils d'essai s'enregistrent` — `listTools('workspace').map(t => t.spec.name)` contient les trois noms
  2. `règle 1 : forme du nom` — `files_read`, `Files.read`, `files.Read` → exception ; même nom deux fois → exception `outil déjà enregistré`
  3. `règle 2 : serveur` — `server: 'drive'` → exception
  4. `règle 3 : description` — `inputSchema` sans `description`, ou de 1 025 caractères, ou sans `additionalProperties: false` → exception
  5. `règle 4 : idempotencyKey` — `writes: true` sans `idempotencyKey` dans `required` ou avec `minLength: 1` → exception
  6. `règles 5 et 6` — `sink: 'external'` avec `approval: 'by_scope'` → exception ; `writes: false` avec `approval: 'always'` → exception
  7. `règle 7 : portée inconnue` — `scopes: ['docs:read']` → exception ; `scopes: []` accepté
  8. `règle 8 : sortie` — `outputSchema: { type: 'array' }` → exception
  9. `crochets conservés` — `getTool('test.send_note').hooks.outsideEffect === true`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './registry.js'`.
  2. Déclarer `ToolCallPlan`, `ApprovalDraft`, `ToolHooks<I>` exactement comme B.2.2.
  3. `registerTool` : contrôles 1 à 8 de B.2.2 dans cet ordre, message d'exception qui nomme l'outil et la règle ; stockage dans une `Map` du module (état permis par N-07 : reconstruit au démarrage).
  4. `getTool(name)`, `listTools(server)` ; fonction réservée aux tests `resetRegistryForTests()` qui lève hors de `NODE_ENV=test`.
  5. `mcp/index.ts` réexporte `registerTool`, `getTool`, `listTools` et les types.
- Vérification : local — `pnpm --filter ./services/api exec node --import tsx --test src/platform/mcp/registry.test.ts` → 9 tests passés.
- Terminé quand : P2, P3, P4 et P6 peuvent enregistrer leurs outils, et tout outil mal déclaré fait échouer le démarrage (donc la CI).
- Commit : `feat(mcp): registerTool et contrôles d'enregistrement`

### P1-T012 — Serveur `web` : contexte, erreurs, journal, `/healthz`, catalogue des routes
- Jalon : M1
- Prérequis : P1-T010
- Attend d'autres parties : rien
- Parallélisable avec : P1-T011, P1-T013, P1-T043
- Fichiers : créer : `services/api/src/web.ts`, `services/api/src/platform/auth/context.ts`, `services/api/test/helpers/app.ts` ; test : `services/api/src/web.test.ts`, `services/api/src/platform/auth/context.test.ts`
- Consomme : `loadConfig`, `modules`, `toApiError`, `AzizError`, `defs`
- Produit : `buildApp`, `routeCatalog`, `GET /healthz` (P1-H01), `RequestContext`, `runInContext`, `currentContext`, `services/api/test/helpers/app.ts`
- Tests à écrire d'abord :
  Jeu d'essai : application construite par `buildTestApp()`, sans écoute réseau.
  1. `healthz` — `GET /healthz` → `200 { "status": "ok" }`, aucune ligne de journal
  2. `requestId repris ou créé` — en-tête `X-Request-Id` UUID → même valeur en réponse ; `abc` → nouvel UUID v7 ; `Cache-Control: no-store` présent
  3. `erreur typée` — route d'essai qui lève `AzizError('conflict.duplicate')` → `409 { code: 'conflict.duplicate', messageKey: 'errors.conflict.duplicate', retryable: false }`
  4. `erreur inconnue` — route qui lève `Error('secret-123')` → `500`, `code: 'internal'`, `details.requestId` présent ; ni la réponse ni le journal ne contiennent `secret-123` hors de la pile
  5. `corps trop gros` — 1 048 577 octets → `413 source.too_large`, `details.limitBytes: 1048576`
  6. `route inconnue` — `GET /api/v1/nope` → `404 not_found`
  7. `route sans droit déclaré` — enregistrer une route sans `config.right` → `buildApp` lève au démarrage
  8. `validation` — route d'essai à corps `{ email: defs.email }`, corps `{ "email": "x" }` → `400 validation.invalid`, `details.path: '/email'` ; formats `email` et `date-time` actifs
  9. `journal sans contenu` — ligne de journal d'une requête : clés `requestId`, `tenantId`, `route` (gabarit), `method`, `status`, `ms`, `subjectKind`, `via` seulement ; aucune valeur de `Authorization`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './web.js'`.
  2. `context.ts` : `AsyncLocalStorage<RequestContext>` ; `runInContext(ctx, fn)`, `currentContext()`.
  3. `web.ts` : `buildApp(config)` ; journal JSON de Fastify, niveau `AZIZ_LOG_LEVEL`, sérialiseurs réduits à la ligne du test 9 ; `bodyLimit` 1 048 576 ; crochet `onRequest` qui pose `requestId` et ouvre le contexte ; gestionnaire d'erreurs par `toApiError` (validation → `validation.invalid` avec le pointeur JSON du premier champ fautif) ; `onRoute` qui refuse une route sans `config.right` (valeurs : objet `{ action, type }`, `'none'`, `'authenticated'`, `'operator'`) et tient `routeCatalog` ; `/healthz` avec `config.right: 'none'` ; enregistrement du greffon `routes` de chaque module de `modules` ; `registerTools()` de chaque module.
  4. `listen` sur `AZIZ_HTTP_PORT` quand `main.ts` lance `web`.
  5. `test/helpers/app.ts` : `buildTestApp(overrides?)` avec une configuration de test complète.
- Vérification : local — `pnpm --filter ./services/api exec node --import tsx --test src/web.test.ts src/platform/auth/context.test.ts` → 11 tests passés.
- Terminé quand : toute route de toute partie passe par le même gestionnaire d'erreurs, le même journal et le même catalogue.
- Commit : `feat(api): serveur web, contexte de requête, healthz, catalogue des routes`

### P1-T013 — Migrations : commande `migrate`, poignées de base, annuaire, base de test, étage 2 de la CI
- Jalon : M1
- Prérequis : P1-T008, P1-T010
- Attend d'autres parties : rien
- Parallélisable avec : P1-T011, P1-T012, P1-T043
- Fichiers : créer : `services/api/src/migrate.ts`, `services/api/src/platform/db/pool.ts`, `services/api/src/platform/db/ids.ts`, `services/api/src/platform/db/index.ts`, `services/api/migrations/global/202701040900__p1_directory.sql`, `services/api/test/helpers/db.ts` ; modifier : `.github/workflows/ci.yml` ; test : `services/api/src/platform/db/ids.test.ts`, `services/api/src/platform/db/test/migrate.int.test.ts`
- Consomme : `infra/compose/postgres/init.sql` (forme des rôles), `AZIZ_DB_OWNER_CELL_URL_FILE`, `AZIZ_DB_OWNER_GLOBAL_URL_FILE`
- Produit : `services/api/src/migrate.ts`, `runMigrations`, `globalDb`, `cellDb`, `newId`, tables `schema_migrations`, `cells`, `tenants`, `services/api/test/helpers/db.ts` (`dbTest`, `resetDb`, `testConfig`), job `integration` de `.github/workflows/ci.yml`
- Tests à écrire d'abord :
  1. `newId rend un UUID v7` — 1 000 appels : tous `isUuid`, caractère 15 = `7`, triés par ordre de création
  2. `migrate applique puis ne refait rien` — premier `runMigrations` → `schema_migrations` contient `202701040900__p1_directory.sql` dans `aziz_global` ; second appel → 0 fichier appliqué
  3. `cellule courante posée une fois` — après deux passages, `SELECT count(*) FROM cells WHERE id = 'c1'` → 1, `status = 'active'`, `max_accounts = 5000`
  4. `fichier en échec annulé` — migration d'essai fautive dans un dossier temporaire → son nom absent de `schema_migrations`, aucune table partielle
  5. `deux migrate simultanés` — deux `runMigrations` lancés ensemble → chaque fichier appliqué une fois (verrou consultatif)
  6. `droits de l'annuaire` — connecté en `aziz_app` : `SELECT` sur `tenants` réussit, `INSERT` échoue `permission denied`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../migrate.js'` (lancement avec `TEST_PG_ADMIN_URL`).
  2. `ids.ts` : `newId()` = UUID v7 (RFC 9562 : 48 bits d'horodatage en millisecondes, version 7, variante, aléa de `node:crypto`).
  3. `pool.ts` : `globalDb` (pool `pg` sur `AZIZ_DB_GLOBAL_URL_FILE`) et `cellDb()` (pool sur `AZIZ_DB_CELL_URL_FILE`), taille `AZIZ_DB_POOL_MAX` ; analyseur `int8` → `number` posé une fois ; aucune instruction préparée nommée (N-04).
  4. `migrate.ts` : `runMigrations({ cellUrl, globalUrl, dirs? })` ; connexion directe au nom de `aziz_owner` ; `pg_advisory_lock` (connexion directe, hors PgBouncer) ; crée `schema_migrations` dans chaque base (DDL de A.5.3) ; applique `migrations/global` puis `migrations/cell` par ordre de nom, un fichier = une transaction ; insère la ligne `cells` d'après `AZIZ_CELL_ID` et `AZIZ_CELL_HOST` (`ON CONFLICT DO NOTHING`).
  5. Fichier `202701040900__p1_directory.sql` : DDL de A.5.2, tel quel.
  6. `test/helpers/db.ts` : par `TEST_PG_ADMIN_URL`, crée si besoin les trois rôles (mêmes attributs que `init.sql`, mots de passe de test fixes) et les bases `aziz_cell_test`, `aziz_global_test` (propriétaire `aziz_owner`, droits de schéma de A.5.1) ; lance `runMigrations` ; `testConfig` pointe sur ces bases ; `dbTest(nom, fn)` saute sans `TEST_PG_ADMIN_URL` et échoue si `REQUIRE_DB=1` ; `resetDb()` vide les tables de cellule par `aziz_owner` entre deux fichiers de test.
  7. `.github/workflows/ci.yml` : garder les étapes existantes (dont l'appel de `scripts/ci-depot.mjs`) ; ajouter le job `integration` (service `postgres:18` épinglé, `POSTGRES_PASSWORD=postgres`, `TEST_PG_ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres`, commande `pnpm run ci:2`), qui dépend du job existant.
- Vérification : pile et CI étage 2 — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/db/test/migrate.int.test.ts src/platform/db/ids.test.ts` → 6 tests passés ; job `integration` vert.
- Terminé quand : toute tâche suivante peut écrire un test d'intégration avec `dbTest` et la CI le joue contre PostgreSQL 18.
- Commit : `feat(db): commande migrate, poignées, annuaire, base de test`

### P1-T014 — Organisations et membres en base ; test générique d'isolation
- Jalon : M1
- Prérequis : P1-T013
- Attend d'autres parties : rien
- Parallélisable avec : P1-T011, P1-T012, P1-T043, P1-T044
- Fichiers : créer : `services/api/migrations/cell/202701040910__p1_tenants_members.sql`, `services/api/test/isolation.test.ts`
- Consomme : `runMigrations`, `dbTest`
- Produit : tables `tenant_settings`, `tenant_resources`, `memberships`, `invitations` (politiques `tenant_isolation`, `self_read`, `member_read`), `services/api/test/isolation.test.ts`, `findIsolationViolations`
- Tests à écrire d'abord :
  1. `toute table à tenant_id est isolée` — `findIsolationViolations()` (lecture de `pg_class`, `pg_attribute`, `pg_policy`, schéma `public`, partitions exclues) → `[]`
  2. `le test voit une table fautive` — dans une transaction annulée ensuite, `CREATE TABLE zz_probe (tenant_id uuid)` → la liste contient `zz_probe` avec les motifs `no_force_rls`, `no_tenant_isolation`
  3. `aziz_app n'est propriétaire de rien` — `SELECT count(*) FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = 'aziz_app'` → 0
  4. `aucun droit sur une partition` — `has_table_privilege('aziz_app', <partition>, 'SELECT')` → `false` pour toute table `relispartition`
  5. `self_read` — `app.user_id` = Karim, `app.tenant_id` vide : `SELECT … FROM memberships WHERE tenant_id = $1` rend sa ligne et aucune autre
  6. `invitation pending unique par adresse` — deux `INSERT` `pending` pour `Leila@x` et `leila@x` → le second viole `invitations_pending`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "memberships" does not exist`.
  2. Fichier de migration : DDL de A.5.3 pour `tenant_settings`, `tenant_resources`, `memberships`, `invitations`, avec leurs index, le modèle RLS (`ENABLE`, `FORCE`, `tenant_isolation`) sur chaque table, les politiques `self_read` et `member_read`, et les droits de A.5.1 (tableau des droits).
  3. `isolation.test.ts` : exporte `findIsolationViolations(client)` ; le test tourne sur la base migrée entière, donc sur les tables des autres parties à chaque fusion (B.6.3, règle 8).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test test/isolation.test.ts` → 6 tests passés.
- Terminé quand : une table de n'importe quelle partie sans RLS forcée fait échouer l'étage 2 de la CI.
- Commit : `feat(db): tables d'organisation et de membres, test générique d'isolation`

### P1-T015 — Transaction de base et porte `withTenant`
- Jalon : M1
- Prérequis : P1-T014
- Attend d'autres parties : rien
- Parallélisable avec : P1-T017, P1-T018, P1-T044
- Fichiers : créer : `services/api/src/platform/db/tx.ts`, `services/api/src/platform/db/with-tenant.ts` ; modifier : `services/api/src/platform/db/index.ts` ; test : `services/api/src/platform/db/test/with-tenant.int.test.ts`
- Consomme : `cellDb`, `currentContext`, `Subject`, tables de P1-T014
- Produit : `withTenant`, `Tx`, `Db`, `QueryResult`, transaction courante dans le contexte (emboîtement, DR-08)
- Tests à écrire d'abord :
  Jeu d'essai : organisations A et B, membres insérés par `aziz_owner`.
  1. `lecture limitée à l'organisation` — sous `withTenant(sujet de A)`, `SELECT count(*) FROM memberships` → nombre de lignes de A seulement
  2. `écriture d'une autre organisation refusée` — sous A, `INSERT INTO memberships (tenant_id, …) VALUES (B, …)` → erreur `new row violates row-level security policy`
  3. `variables locales à la transaction` — après `withTenant`, sur une nouvelle transaction du pool : `current_setting('app.tenant_id', true)` → `''` ou `NULL`
  4. `variables posées` — `app.user_id` = identifiant du membre ; pour un agent : `app.user_id` = mandant, `app.actor_kind = 'agent'`, `app.actor_id` = `AgentId`, `app.run_id` = `RunId`
  5. `emboîtement` — `withTenant(A, () => withTenant(A, …))` : même `txid_current()` ; `withTenant(A, () => withTenant(B, …))` → `AzizError('internal')`
  6. `annulation` — `fn` qui lève après un `INSERT` → aucune ligne écrite
  7. `accès support en lecture seule` — sujet `operator` avec `support.tenantId = A` : `SELECT` réussit, `UPDATE` → erreur `read-only transaction`
  8. `sujet sans organisation` — sujet `system` sans `tenantId` → `AzizError('internal')`
  9. `délais` — `SHOW statement_timeout` → `15s` ; `SHOW lock_timeout` → `5s`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../with-tenant.js'`.
  2. `tx.ts` : `runTx(pool, { setup, readOnly }, fn)` : `BEGIN`, `SET TRANSACTION READ ONLY` si demandé, `set_config(nom, valeur, true)` pour chaque variable, `fn(tx)`, `COMMIT` ou `ROLLBACK` ; la transaction ouverte est rangée dans le contexte (`AsyncLocalStorage` propre au module) avec son organisation et sa porte ; `Tx.query` exige des paramètres positionnels.
  3. `with-tenant.ts` : variables de A.5.1 ; `statement_timeout` 15 s, `lock_timeout` 5 s par `set_config` local ; emboîtement : même organisation → même `Tx`, sinon `internal`.
  4. `db/index.ts` exporte `withTenant`, `globalDb`, `cellDb`, `newId`, `Tx`, `Db`, et jamais `tx.ts`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/db/test/with-tenant.int.test.ts` → 9 tests passés.
- Terminé quand : `withTenant` est la porte par défaut de toutes les parties et l'isolation est prouvée par la base, pas par le code.
- Commit : `feat(db): withTenant et transaction emboîtable`

### P1-T016 — Porte `withSystem` et preuve du rôle `aziz_prov`
- Jalon : M1
- Prérequis : P1-T015
- Attend d'autres parties : rien
- Parallélisable avec : P1-T017, P1-T018, P1-T024, P1-T045
- Fichiers : créer : `services/api/src/platform/db/with-system.ts` ; modifier : `services/api/src/platform/db/index.ts` ; test : `services/api/src/platform/db/test/with-system.int.test.ts`
- Consomme : `runTx`, `cellDb`
- Produit : `withSystem`
- Tests à écrire d'abord :
  1. `contournement de la RLS par SET LOCAL ROLE` — `withSystem('purge_daily', tx => tx.query('SELECT count(*) FROM memberships'))` → lignes de A et de B (A.9.3, point 6)
  2. `rôle rendu après la transaction` — transaction suivante du pool : `current_user` → `aziz_app`
  3. `motif contrôlé` — `withSystem('Purge', …)`, `withSystem('ab', …)`, motif de 41 caractères → `AzizError('internal')` ; `provision`, `token_rejected`, `audit_anchor` acceptés
  4. `jamais emboîtée` — `withTenant(A, () => withSystem('provision', …))` → `internal` ; `withSystem` dans `withSystem` → `internal`
  5. `ligne de journal` — une ligne `{ event: 'system_tx', reason: 'purge_daily', ms, ok: true }`, rien d'autre
  6. `aucune variable d'organisation` — `current_setting('app.tenant_id', true)` → vide ; `statement_timeout` → `60s`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../with-system.js'`.
  2. `with-system.ts` : motif `^[a-z][a-z_.]{2,39}$` ; refus si une transaction est ouverte dans le contexte ; `SET LOCAL ROLE aziz_prov` ; `statement_timeout` 60 s ; ligne de journal à la fin, `ok: false` si `fn` lève.
  3. Si le test 1 échoue sur la version figée de PostgreSQL : appliquer le repli de A.9.3 (point 6) — seconde poignée au nom de `aziz_prov` par `AZIZ_DB_PROV_URL_FILE`, hors PgBouncer — en ajoutant cette variable à `config.ts`, `.env.example` et `init.sql` (rôle alors `LOGIN`), et le noter dans la demande de fusion pour P5.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/db/test/with-system.int.test.ts` → 6 tests passés.
- Terminé quand : les travaux hors organisation (provisionnement, purge, ancre, jeton rejeté) ont une porte unique, journalisée, non emboîtable.
- Commit : `feat(db): withSystem sous aziz_prov`

### P1-T017 — Journal d'audit partitionné, secrets, octrois en base
- Jalon : M1
- Prérequis : P1-T014
- Attend d'autres parties : rien
- Parallélisable avec : P1-T015, P1-T018, P1-T044
- Fichiers : créer : `services/api/migrations/cell/202701040920__p1_audit.sql`, `services/api/migrations/cell/202701040930__p1_secrets_grants.sql`, `services/api/src/platform/audit/partitions.ts` ; modifier : `services/api/src/migrate.ts` ; test : `services/api/src/platform/audit/partitions.test.ts`, `services/api/src/platform/audit/test/audit-table.int.test.ts`
- Consomme : `runMigrations`
- Produit : tables `audit_events` (partitionnée par mois), `audit_anchors`, `secrets`, `grants` ; `partitionsFor`, `ensureAuditPartitions`
- Tests à écrire d'abord :
  1. `noms et bornes` — `partitionsFor(new Date('2027-11-15T00:00:00Z'), 3)` → `audit_events_2027_11` [`2027-11-01`, `2027-12-01`), `audit_events_2027_12`, `audit_events_2028_01`
  2. `24 mois d'avance depuis le mois courant` — après `runMigrations`, la partition du mois courant (UTC) et les 23 suivantes existent
  3. `ajout seul` — connecté en `aziz_app` : `UPDATE audit_events SET action = 'x.y'` et `DELETE FROM audit_events` → `permission denied` ; `INSERT` puis `SELECT` réussissent
  4. `ligne hors partition refusée` — `INSERT` avec `at = '2099-01-01'` → erreur `no partition of relation "audit_events" found`
  5. `détail borné` — `detail` de plus de 2 048 octets → violation de contrainte
  6. `octrois` — `actions = '{}'` → violation ; `actions = '{read,admin}'` → violation ; doublon `(tenant_id, agent_id, resource_type, resource_id)` → violation
  7. `isolation toujours verte` — `findIsolationViolations()` → `[]`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './partitions.js'`.
  2. `202701040920__p1_audit.sql` : DDL de A.5.3 (`audit_events`, ses deux index, `audit_anchors`, droits) ; modèle RLS sur `audit_events` ; aucune partition dans le fichier (elles viennent de `migrate.ts`, donc du mois courant).
  3. `202701040930__p1_secrets_grants.sql` : DDL de A.5.3 pour `secrets` et `grants`, modèle RLS, droits.
  4. `partitions.ts` : `partitionsFor(from, count)` pure ; `ensureAuditPartitions(client, now)` : `CREATE TABLE IF NOT EXISTS … PARTITION OF audit_events FOR VALUES FROM … TO …` pour le mois courant et les 23 suivants. `migrate.ts` l'appelle après les fichiers de `migrations/cell`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/audit/partitions.test.ts src/platform/audit/test/audit-table.int.test.ts` → 7 tests passés.
- Terminé quand : le journal n'accepte que l'ajout, et toute exécution de `migrate` garantit 24 mois de partitions.
- Commit : `feat(audit): table partitionnée, secrets et octrois en base`

### P1-T018 — Exécutions, approbations, notifications, usage, idempotence en base
- Jalon : M1
- Prérequis : P1-T014
- Attend d'autres parties : rien
- Parallélisable avec : P1-T015, P1-T017, P1-T044
- Fichiers : créer : `services/api/migrations/cell/202701040940__p1_runs.sql`, `202701040950__p1_approvals_notifications.sql`, `202701041000__p1_usage_idempotency.sql` (sous `services/api/migrations/cell/`), `services/api/src/platform/db/rows.ts` ; test : `services/api/src/platform/db/test/run-tables.int.test.ts`, `services/api/src/platform/db/rows.test.ts`
- Consomme : `runMigrations`, `findIsolationViolations`
- Produit : tables `runs`, `run_steps`, `approvals`, `notifications`, `usage_events`, `idempotency_keys` ; types et convertisseurs de `rows.ts` (`RunRow`, `RunStepRow`, `ApprovalRow`, `NotificationRow`, `UsageEventRow`, `IdempotencyKeyRow` et les autres de A.5.5)
- Tests à écrire d'abord :
  1. `attente cohérente` — `runs` avec `status = 'waiting_approval'` et `waiting_kind` nul → violation ; `status = 'running'` avec `waiting_kind = 'approval'` → violation
  2. `déduplication` — deux `runs` de même `(tenant_id, dedupe_key)` → violation `runs_dedupe`
  3. `étape unique par clé` — deux `run_steps` de même `(tenant_id, key)` → violation
  4. `décideur humain obligatoire` — `approvals` `status = 'approved'` sans `decided_by` → violation ; `consumed_at` posé avec `status = 'rejected'` → violation ; ni `approver_role` ni `approver_user_ids` → violation
  5. `usage sans réécriture` — connecté en `aziz_app` : `UPDATE usage_events` → `permission denied`
  6. `isolation` — `findIsolationViolations()` → `[]`
  7. `conversion d'une ligne` — `toRunRow({ tenant_id, cost_tokens_in: '12', waiting_until: null, … })` → `costTokensIn === 12`, `waitingUntil === null`, clés en `camelCase`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "runs" does not exist`.
  2. Trois fichiers de migration : DDL de A.5.3 tel quel (contraintes, index, modèle RLS, droits de A.5.1). L'index `approvals_batch` reste dans la migration de M4 (`run_tokens`), comme en A.5.3.
  3. `rows.ts` : types de A.5.5 et une fonction de conversion par table utilisée ici (`toRunRow`, `toRunStepRow`, `toApprovalRow`, `toNotificationRow`, `toUsageEventRow`, `toIdempotencyKeyRow`, `toMembershipRow`, `toInvitationRow`, `toTenantSettingsRow`, `toTenantResourceRow`, `toGrantRow`, `toSecretRow`, `toAuditEventRow`) ; JSON validé à la lecture par les schémas de `@aziz/shared` quand il en existe un.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/db/test/run-tables.int.test.ts src/platform/db/rows.test.ts` → 7 tests passés.
- Terminé quand : les six tables du mécanisme d'attente externe existent avec toutes leurs contraintes, et P2, P3, P4 peuvent écrire leurs migrations après elles.
- Commit : `feat(db): tables runs, run_steps, approvals, notifications, usage, idempotence`

### P1-T019 — `append()` : écriture contrôlée du journal d'audit
- Jalon : M1
- Prérequis : P1-T007, P1-T016, P1-T017
- Attend d'autres parties : rien
- Parallélisable avec : P1-T018, P1-T020, P1-T024, P1-T045
- Fichiers : créer : `services/api/src/platform/audit/append.ts`, `services/api/src/platform/audit/index.ts` ; test : `services/api/src/platform/audit/append.test.ts`, `services/api/src/platform/audit/test/append.int.test.ts`
- Consomme : `AUDIT_DETAIL_KEYS`, `AuditEvent`, `withTenant`, `withSystem`, `currentContext`, `newId`
- Produit : `append(tx, event)`
- Tests à écrire d'abord :
  1. `clé hors liste refusée` — `detail: { role: 'admin', email: 'x@y' }` pour `member.role_changed` → `AzizError('validation.invalid')`
  2. `valeurs bornées` — chaîne de 201 caractères → `validation.invalid` ; objet ou tableau en valeur → `validation.invalid` ; `null` accepté ; clé sans valeur (`undefined`) omise
  3. `taille totale` — détail de 2 049 octets sérialisés → `validation.invalid`
  4. `même transaction que l'effet` — dans `withTenant(A)`, `INSERT` dans `memberships` puis `append`, puis exception → ni la ligne ni l'événement n'existent
  5. `contexte repris` — sous `runInContext({ requestId: 'r-1', runId, via: 'portal' })`, la ligne porte `request_id = 'r-1'`, `run_id`, `cell_id = 'c1'`
  6. `ligne sans organisation` — `append` d'un événement `tenantId: null` dans `withSystem('token_rejected')` → écrit ; dans `withTenant(A)` → erreur de politique
  7. `refus audité` — `outcome: 'denied'` accepté pour toute action listée
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './append.js'`.
  2. `append.ts` : validation de `detail` par `AUDIT_DETAIL_KEYS[action]` (action absente de la table → `validation.invalid`) ; `id = newId()` ; `actor_kind`, `actor_id`, `on_behalf_of` depuis `event.actor` ; `cell_id` de la configuration ; `request_id` et `run_id` du contexte si absents de l'événement ; `INSERT` paramétré ; rend `{ id }`.
  3. `audit/index.ts` exporte `append`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/audit/append.test.ts src/platform/audit/test/append.int.test.ts` → 7 tests passés.
- Terminé quand : toute partie trace ses effets par `append(tx, event)` dans la transaction de l'effet, et une clé de détail non déclarée est attrapée par les tests.
- Commit : `feat(audit): append avec clés de détail contrôlées`

### P1-T020 — Scellement des secrets : `seal()` et `open()`
- Jalon : M1
- Prérequis : P1-T015, P1-T017
- Attend d'autres parties : rien
- Parallélisable avec : P1-T019, P1-T022, P1-T024, P1-T045
- Fichiers : créer : `services/api/src/platform/secrets/keys.ts`, `services/api/src/platform/secrets/seal.ts`, `services/api/src/platform/secrets/index.ts` ; test : `services/api/src/platform/secrets/seal.test.ts`, `services/api/src/platform/secrets/test/seal.int.test.ts`
- Consomme : `withTenant`, `newId`, `AZIZ_SECRETS_KEY_DIR`, `AZIZ_SECRETS_ACTIVE_KEY_ID`
- Produit : `seal(tx, purpose, plain)`, `open(tx, id)`, `loadMasterKeys`
- Tests à écrire d'abord :
  1. `aller-retour` — `open(tx, await seal(tx, 'ai_api_key', 'sk-test-123'))` → `'sk-test-123'` ; la colonne `sealed` ne contient pas ces octets en clair
  2. `format` — `sealed[0] === 0x01`, longueur = 1 + 12 + longueur du clair + 16 ; `key_id` = clé active
  3. `lié à l'usage` — `UPDATE secrets SET purpose = 'import_source'` par `aziz_owner`, puis `open` → `AzizError('internal')` (données associées)
  4. `lié à l'organisation` — `open` sous `withTenant(B)` d'un secret de A → `AzizError('not_found')`
  5. `ancienne clé encore lisible` — scellé avec `old-1`, clé active passée à `new-2` (les deux fichiers présents) → `open` réussit
  6. `usage hors liste` — `seal(tx, 'password', …)` → `validation.invalid`
  7. `parser sans clé` — `loadMasterKeys` sous la commande `parser` → aucune clé ; `seal` lève `internal`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './seal.js'`.
  2. `keys.ts` : lit `<keyId>.key` (32 octets en base64) dans `AZIZ_SECRETS_KEY_DIR` au démarrage ; clé active absente → arrêt.
  3. `seal.ts` : AES-256-GCM par `node:crypto` ; nonce de 12 octets aléatoires ; données associées = `tenant_id ‖ purpose` en UTF-8 ; organisation lue par `current_setting('app.tenant_id')` dans la transaction ; aucune valeur claire dans une erreur ni un journal.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/secrets/seal.test.ts src/platform/secrets/test/seal.int.test.ts` → 7 tests passés.
- Terminé quand : P2, P3, P4, P6 peuvent confier un identifiant au socle sans jamais le stocker en clair.
- Commit : `feat(secrets): seal et open en AES-256-GCM liés à l'organisation et à l'usage`

### P1-T021 — Portes `withTenantData` et `withFreeSql`
- Jalon : M1
- Prérequis : P1-T016, P1-T020
- Attend d'autres parties : rien
- Parallélisable avec : P1-T022, P1-T025, P1-T026, P1-T046
- Fichiers : créer : `services/api/src/platform/db/with-tenant-data.ts`, `services/api/src/platform/db/with-free-sql.ts` ; modifier : `services/api/src/platform/db/index.ts` ; test : `services/api/src/platform/db/test/with-tenant-data.int.test.ts`, `services/api/src/platform/db/test/with-free-sql.int.test.ts`
- Consomme : `runTx`, `withTenant`, `open`, `hexOf`, `modules` (champ `dataReaderLogin`), `AZIZ_DB_DIRECT_HOST`
- Produit : `withTenantData(subject, mode, fn)`, `withFreeSql(subject, sql, opts)`
- Tests à écrire d'abord :
  Jeu d'essai : doublure : le test crée par `aziz_owner` le rôle `t_<hex>_mig`, le schéma `t_<hex>` avec une table `factures` de 10 lignes, un rôle lecteur `t_<hex>_ro` dont le mot de passe est scellé par `seal`, et un module `data` factice dont `dataReaderLogin` rend ce rôle.
  1. `rôle et chemin` — `withTenantData(A, 'read', tx => tx.query('SELECT current_user, current_setting(\'search_path\')'))` → `t_<hex>_mig`, `t_<hex>, pg_catalog`
  2. `lecture seule en mode read` — `INSERT INTO factures …` en mode `read` → erreur `read-only transaction` ; en mode `write` → réussit
  3. `emboîtée dans withTenant` — `withTenant(A, () => withTenantData(A, 'write', …))` : même `txid_current()`, `current_user` revient à `aziz_app` après `fn`
  4. `organisation sans schéma` — organisation B → `AzizError('not_found')`
  5. `une seule instruction` — `withFreeSql(A, 'SELECT 1; SELECT 2', { maxRows: 10, timeoutMs: 1000 })` → `data.query_rejected`
  6. `écriture refusée` — `DELETE FROM factures` → `data.query_rejected`
  7. `délai armé` — `SELECT pg_sleep(3)`, `timeoutMs: 500` → `data.query_timeout` en moins de 1,5 s
  8. `plafond de lignes` — `SELECT * FROM factures`, `maxRows: 3` → 3 lignes, `truncated: true`, `columns` renseigné
  9. `module data absent` — `modules` sans `dataReaderLogin` → `not_found`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../with-tenant-data.js'`.
  2. `with-tenant-data.ts` : schéma `t_<hexOf(tenantId)>` vérifié dans `pg_namespace`, sinon `not_found` ; `SET LOCAL ROLE t_<hex>_mig` ; `search_path` ; délais par mode de A.5.1 ; emboîtement : `SET LOCAL ROLE` le temps de `fn`, puis `SET LOCAL ROLE aziz_app`, sans `READ ONLY`.
  3. `with-free-sql.ts` : `dataReaderLogin` du module `data` dans une transaction `withTenant` ; `open` du mot de passe ; connexion `pg.Client` directe vers `AZIZ_DB_DIRECT_HOST`, base `aziz_cell` ; `BEGIN READ ONLY`, `search_path`, `statement_timeout = timeoutMs` (10 000 au plus) ; protocole étendu (requête paramétrée sans paramètre : refuse plusieurs instructions) ; curseur, arrêt à `maxRows` ; minuterie côté `api` qui ferme la connexion ; fermeture dans tous les cas ; mot de passe effacé de la variable après l'ouverture.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/db/test/with-tenant-data.int.test.ts src/platform/db/test/with-free-sql.int.test.ts` → 9 tests passés.
- Terminé quand : P3 dispose des deux portes de données sans ouvrir lui-même une connexion.
- Commit : `feat(db): withTenantData et withFreeSql`

### P1-T022 — Vérification des jetons OIDC : `verifyToken`
- Jalon : M1
- Prérequis : P1-T012, P1-T019
- Attend d'autres parties : rien
- Parallélisable avec : P1-T020, P1-T021, P1-T025, P1-T046
- Fichiers : créer : `services/api/src/platform/auth/jwks.ts`, `services/api/src/platform/auth/verify-token.ts`, `services/api/src/platform/auth/index.ts`, `services/api/test/helpers/tokens.ts` ; test : `services/api/src/platform/auth/test/verify-token.int.test.ts`
- Consomme : `jose`, `append`, `withSystem`, `AZIZ_KEYCLOAK_INTERNAL_URL`, `AZIZ_CELL_HOST`
- Produit : `verifyToken(bearer, 'api')`, `Principal` de genre `user`, `services/api/test/helpers/tokens.ts` (`startTestIssuer`, `signToken`)
- Tests à écrire d'abord :
  Jeu d'essai : émetteur de test : paire de clés `ES256`, serveur `node:http` local qui sert les clés publiques.
  1. `jeton valide` — `iss = https://id.aziz.localhost/realms/aziz`, `aud = api`, `acr = mfa` → `{ kind: 'user', userId: sub, email, mfa: true, isOperator: false }`
  2. `algorithmes refusés` — `alg: none`, `HS256` → `auth.unauthenticated` ; une ligne `auth.token_rejected`, `detail.reason = 'bad_algorithm'`, `tenant_id` nul
  3. `émetteur et audience` — `iss` d'une autre cellule → `reason: 'wrong_issuer'` ; `aud = account` → `reason: 'wrong_audience'`
  4. `signature` — signée par une autre clé de même `kid` → `reason: 'bad_signature'` ; texte illisible → `reason: 'malformed'`
  5. `expiration sans audit` — `exp` passé → `auth.token_expired`, aucune ligne d'audit
  6. `jeton d'exécution sur /api` — `azr_…` avec audience `api` → `auth.unauthenticated`
  7. `aucun jeton dans l'audit` — le `detail` et toutes les colonnes de la ligne écrite ne contiennent aucun fragment du jeton
  8. `clé tournée` — nouveau `kid` servi par l'émetteur → accepté après rechargement ; deux `kid` inconnus en moins de 60 s → un seul rechargement
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../verify-token.js'`.
  2. `jwks.ts` : jeu de clés distant de `jose` sur `${AZIZ_KEYCLOAK_INTERNAL_URL}/realms/aziz/protocol/openid-connect/certs`, rechargement sur `kid` inconnu limité à une fois par minute.
  3. `verify-token.ts` : `jwtVerify` avec `algorithms: ['RS256','ES256']`, émetteur `https://id.${AZIZ_CELL_HOST}/realms/aziz`, audience `api` ; correspondance des erreurs de `jose` vers les motifs de B.4.2 ; `auth.token_rejected` écrit par `append` dans `withSystem('token_rejected')` ; `mfa = (acr === 'mfa')` ; `isOperator = false` jusqu'à P1-T049 (table `operators`).
  4. `test/helpers/tokens.ts` : `startTestIssuer()` rend l'adresse à mettre dans `AZIZ_KEYCLOAK_INTERNAL_URL`, et `signToken(claims, opts?)`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/verify-token.int.test.ts` → 8 tests passés.
- Terminé quand : aucun jeton non conforme à N-08 n'atteint un gestionnaire, et chaque rejet est tracé sans le jeton.
- Commit : `feat(auth): verifyToken et émetteur de test`

### P1-T023 — Sujet, garde des routes, test générique inter-organisations
- Jalon : M1
- Prérequis : P1-T015, P1-T022
- Attend d'autres parties : rien
- Parallélisable avec : P1-T024, P1-T026, P1-T027, P1-T046
- Fichiers : créer : `services/api/src/platform/auth/resolve-subject.ts`, `services/api/src/platform/auth/guard.ts`, `services/api/test/helpers/tenants.ts`, `services/api/test/routes-cross-tenant.test.ts` ; modifier : `services/api/src/web.ts` (branchement de la garde) ; test : `services/api/src/platform/auth/test/guard.int.test.ts`
- Consomme : `verifyToken`, `authorize`, `runTx` (lecture par `self_read`), `routeCatalog`, `buildTestApp`, `signToken`
- Produit : `resolveSubject(principal, tenantId)`, garde Fastify, `services/api/test/helpers/tenants.ts` (`seedTenants` : organisations A et B, un membre de chaque rôle), `services/api/test/routes-cross-tenant.test.ts`
- Tests à écrire d'abord :
  Jeu d'essai : route d'essai `GET /api/v1/tenants/:tenantId/probe`, `config.right = { action: 'read', type: 'approval' }`, enregistrée par le test.
  1. `membre de B sur l'adresse de A` — `404 forbidden.cross_tenant`
  2. `identifiant mal formé ou inconnu` — `/tenants/abc/probe` et UUID inconnu → même réponse `404 forbidden.cross_tenant`
  3. `organisation suspendue` — `tenant_settings.status = 'suspended'` → `403 forbidden.policy`, `details.reason = 'tenant_suspended'` ; `provisioning` → `404 forbidden.cross_tenant`
  4. `rôle insuffisant` — `guest` → `403 forbidden.role`
  5. `MFA` — route marquée `mfa: true`, membre `admin` sans `acr = mfa` → `403 auth.mfa_required`
  6. `rôle relu à chaque requête` — rôle changé en base entre deux requêtes → la seconde voit le nouveau rôle
  7. `sujet construit` — le gestionnaire reçoit `{ kind: 'user', id, tenantId, cell: 'c1', role, mfa }` ; `via` vaut `portal` pour `azp = portal`, `extension` pour `azp = extension`, `api` sinon
  8. `test générique` — pour chaque route de `routeCatalog` dont le chemin porte `:tenantId`, appel avec un jeton de B sur l'organisation A → `404` ; une route d'essai qui oublie la garde fait échouer ce test
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../resolve-subject.js'`.
  2. `resolve-subject.ts` : transaction avec `app.user_id` posé et `app.tenant_id` vide ; lecture de `memberships` (politique `self_read`, `WHERE tenant_id = $1 AND user_id = $2 AND status = 'active'`) et de `tenant_settings.status` (politique `member_read`) ; absent → `forbidden.cross_tenant` ; rend le sujet `user` avec le rôle lu.
  3. `guard.ts` : crochet `preHandler` qui applique l'ordre de B.1.1 (règles 3 et 4) selon `config.right` et `config.mfa` ; pose `tenantId` et `via` dans le contexte ; attache `request.subject`.
  4. `helpers/tenants.ts` : insère par `aziz_owner` deux organisations actives (A = `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11`), quatre membres chacune, et rend leurs jetons signés.
  5. `routes-cross-tenant.test.ts` : construit l'application complète (`buildTestApp`) avec tous les modules, parcourt `routeCatalog`, remplace les autres paramètres de chemin par des UUID, envoie un corps minimal valide ; attend `404` pour chaque route.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/guard.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés.
- Terminé quand : toute route `{T}` de toute partie hérite des contrôles communs, et le test générique la rejoue à chaque fusion.
- Commit : `feat(auth): resolveSubject, garde, test générique inter-organisations`

### P1-T024 — File pg-boss : liste fermée, instance, mise en file transactionnelle
- Jalon : M1
- Prérequis : P1-T007, P1-T015
- Attend d'autres parties : rien
- Parallélisable avec : P1-T019, P1-T020, P1-T023, P1-T045
- Fichiers : créer : `services/api/src/platform/queue/queues.ts`, `services/api/src/platform/queue/boss.ts`, `services/api/src/platform/queue/enqueue.ts`, `services/api/src/platform/queue/index.ts` ; modifier : `services/api/src/migrate.ts` ; test : `services/api/src/platform/queue/queues.test.ts`, `services/api/src/platform/queue/test/enqueue.int.test.ts`
- Consomme : `pg-boss`, `queuePayloadSchemas`, `withTenant`, `Tx`
- Produit : `QUEUES` (16 files), `enqueue(tx, queue, payload, opts?)`, `startBoss`, `stopBoss`, schéma `pgboss` installé par `migrate`, contrat de la file `run.step` (P1-Q04)
- Tests à écrire d'abord :
  1. `liste fermée` — `Object.keys(QUEUES)` = les 16 noms du référentiel 4.3 ; `QUEUES['provision.tenant']` = `{ command: 'worker', retryLimit: 3, expireSeconds: 900 }` ; `QUEUES['index.file'].command === 'parser'` ; valeurs de B.3.1 pour les huit files de P1
  2. `mise en file liée à la transaction` — `withTenant(A, tx => enqueue(tx, 'approval.expire', …).then(() => { throw … }))` → aucune tâche ; même chose sans exception → une tâche
  3. `file inconnue` — `enqueue(tx, 'mail.send', …)` → `validation.invalid`
  4. `charge utile invalide` — `provision.tenant` sans `op` → `validation.invalid` ; champ en trop → `validation.invalid`
  5. `clé d'unicité` — deux `enqueue` de même file et même `key` → une seule tâche en attente
  6. `exécution différée` — `runAt` dans une heure → tâche non disponible avant
  7. `schéma par migrate` — après `runMigrations`, le schéma `pgboss` existe, appartient à `aziz_owner` ; `aziz_app` y a `USAGE` et le DML ; démarrer `startBoss` sous `aziz_app` ne crée aucun objet
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './queues.js'`.
  2. `queues.ts` : table des 16 files (commande, tentatives, délai croissant, délai d'expiration) d'après B.3.1 ; les huit files des autres parties avec une valeur par défaut `{ retryLimit: 3, expireSeconds: 900 }` que leur partie ajuste par une ligne.
  3. `migrate.ts` : installe le schéma `pgboss` par les instructions de construction fournies par pg-boss, sous `aziz_owner`, puis accorde `USAGE` et le DML à `aziz_app` et `aziz_prov`.
  4. `boss.ts` : instance unique sur `aziz_cell`, schéma `pgboss`, création d'objets désactivée au démarrage.
  5. `enqueue.ts` : validation par `queuePayloadSchemas[queue]` (les files sans schéma de P1 valident `QueuePayload`) ; `send` de pg-boss avec l'exécuteur SQL de la transaction de l'appelant (A.9.3, point 1 : à vérifier sur la version figée ; si elle ne l'accepte pas, épingler une version qui l'accepte et le noter ; ne jamais écrire en SQL dans `pgboss`) ; `key` → clé d'unicité ; `runAt` → date de départ.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/queue/queues.test.ts src/platform/queue/test/enqueue.int.test.ts` → 7 tests passés.
- Terminé quand : une tâche n'existe que si l'effet qui l'a demandée est validé.
- Commit : `feat(queue): liste fermée des files et enqueue transactionnel`

### P1-T025 — `handle()`, `schedule()` et commande `worker`
- Jalon : M1
- Prérequis : P1-T016, P1-T024
- Attend d'autres parties : rien
- Parallélisable avec : P1-T021, P1-T022, P1-T026, P1-T046
- Fichiers : créer : `services/api/src/platform/queue/handle.ts`, `services/api/src/platform/queue/schedule.ts`, `services/api/src/worker.ts` ; modifier : `services/api/src/platform/queue/index.ts` ; test : `services/api/src/platform/queue/test/handle.int.test.ts`
- Consomme : `startBoss`, `QUEUES`, `queuePayloadSchemas`, `runInContext`, `withSystem`, `modules` (`registerHandlers`)
- Produit : `handle(queue, fn)`, `schedule(queue, cron, tz, payload, key)`, `services/api/src/worker.ts`
- Tests à écrire d'abord :
  Jeu d'essai : gestionnaires d'essai sur `approval.expire` et `run.step`.
  1. `sujet système reconstruit` — charge `{ tenantId: A, cell: 'c1' }` → `fn` reçoit `{ kind: 'system', cell: 'c1', reason: 'approval.expire', tenantId: A }` ; `tenantId: null` → sujet sans `tenantId`
  2. `exécution passée à running` — `runs` de A à `queued`, charge `{ tenantId: A, cell, runId }` → avant l'appel de `fn` : `status = 'running'`, `started_at` posé ; second passage : `started_at` inchangé
  3. `organisation suspendue` — `tenant_settings.status = 'suspended'` → `fn` non appelée, tâche acquittée, ligne de journal `skipped_tenant_inactive` ; `provision.tenant` et `purge.daily` sont appelées malgré tout
  4. `charge utile invalide` — tâche échouée sans nouvelle tentative, `fn` non appelée
  5. `autre cellule` — `cell: 'c2'` → échec sans nouvelle tentative
  6. `contexte et journal` — pendant `fn`, `currentContext().runId` = `runId` ; une ligne `{ queue, jobId, tenantId, runId, ms, outcome, attempt }` sans la charge utile
  7. `planification à clé` — `schedule('purge.daily', '30 1 * * *', 'UTC', p, 'purge')` deux fois → une seule planification
  8. `commande et files` — `worker` ne branche que les files dont `QUEUES[q].command === 'worker'`, plus celles de `parser` si `AZIZ_QUEUE_WORKER_TAKES_PARSER=true`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../handle.js'`.
  2. `handle.ts` : enregistre `fn` ; à chaque tâche : validation, contrôle de cellule, contexte `{ requestId: jobId, tenantId, runId, via: 'system' }`, lecture de `tenant_settings.status` sous `withSystem('queue_handle')`, passage `queued → running` par `UPDATE … WHERE status = 'queued'`, appel de `fn`, journal.
  3. `schedule.ts` : planification pg-boss avec `key` (A.9.3, point 1 : plusieurs planifications par file à vérifier ; repli de B.3.6 si non).
  4. `worker.ts` : `startBoss` ; `registerHandlers(command)` de chaque module ; planifications système posées par les gestionnaires de P1 (P1-T041) ; arrêt sur `SIGTERM` complété par P1-T055.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/queue/test/handle.int.test.ts` → 8 tests passés.
- Terminé quand : toute partie sert sa file par `handle()` sans écrire de code de sujet, de contexte ni d'état d'exécution.
- Commit : `feat(queue): handle, schedule, commande worker`

### P1-T026 — `notify()` : notifications en base
- Jalon : M1
- Prérequis : P1-T015, P1-T018
- Attend d'autres parties : rien
- Parallélisable avec : P1-T021, P1-T023, P1-T025, P1-T046
- Fichiers : créer : `services/api/src/platform/notifications/notify.ts`, `services/api/src/platform/notifications/index.ts` ; test : `services/api/src/platform/notifications/test/notify.int.test.ts`
- Consomme : `withTenant`, `newId`, `NotificationType`, `memberships`
- Produit : `notify(tx, n)`
- Tests à écrire d'abord :
  1. `une ligne par appel` — `notify(tx, { to: Karim, type: 'run.done', resource: run, params: { kind: 'import' }, channels: ['portal'] })` → une ligne `notifications`, `read_at` nul
  2. `pas de doublon non lu` — même appel rejoué → toujours une ligne ; après marquage lu, un nouvel appel → deux lignes
  3. `destinataire actif exigé` — membre `removed` → aucune ligne, aucune erreur
  4. `type fermé` — `type: 'file.shared'` → `validation.invalid`
  5. `paramètres sans contenu` — valeur de 201 caractères ou objet → `validation.invalid`
  6. `canal email avant M4` — `channels: ['portal','email']` → ligne écrite avec les deux canaux, aucune tâche `notify.email`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../notify.js'`.
  2. `notify.ts` : contrôles de B.4.1 ; existence d'une non lue de même `(user_id, type, resource.type, resource.id)` ; adhésion `active` du destinataire ; `INSERT`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/notifications/test/notify.int.test.ts` → 6 tests passés.
- Terminé quand : toutes les parties notifient par `notify(tx, n)` dans la transaction de leur effet.
- Commit : `feat(notifications): notify sans doublon`

### P1-T027 — Exécutions : `startRun()` et `recordStep()`
- Jalon : M1
- Prérequis : P1-T018, P1-T019
- Attend d'autres parties : rien
- Parallélisable avec : P1-T023, P1-T025, P1-T026, P1-T046
- Fichiers : créer : `services/api/src/platform/runs/start-run.ts`, `services/api/src/platform/runs/steps.ts`, `services/api/src/platform/runs/index.ts` ; test : `services/api/src/platform/runs/test/start-run.int.test.ts`, `services/api/src/platform/runs/test/steps.int.test.ts`
- Consomme : `withTenant`, `append`, `newId`, `runs`, `run_steps`
- Produit : `startRun(tx, r)`, `recordStep(tx, runId, step)`
- Tests à écrire d'abord :
  1. `création` — `startRun(tx, { kind: 'import', actor: { kind: 'user', id: Karim }, trigger: 'user', input: { refs: [file] } })` → ligne `queued`, événement `run.started` avec `detail = { kind: 'import', trigger: 'user' }`, aucune tâche mise en file
  2. `déduplication` — deux appels de même `dedupeKey` → même `RunId`, une seule ligne, un seul `run.started`
  3. `teintes héritées` — parent avec `taint_private = true` → enfant créé avec `taint_private = true`, `parent_run_id` posé
  4. `agent sans agentId` — `kind: 'agent'` sans `agentId` → `validation.invalid`
  5. `entrée sans contenu` — `input.params` avec une valeur objet → `validation.invalid`
  6. `étapes numérotées` — trois `recordStep` → `seq` 1, 2, 3 ; `cost_steps = 3`, `cost_tokens_in` = somme des `tokensIn`
  7. `même clé, mise à jour` — `recordStep` avec la clé de l'étape 2 et `outcome: 'ok'` → `seq: 2`, ligne mise à jour, `cost_steps` toujours 3
  8. `exécution terminée` — exécution `done` → `recordStep` lève `run.not_cancellable`
  9. `concurrence` — deux `recordStep` simultanés de clés différentes → `seq` 4 et 5, aucun doublon (verrou de la ligne `runs`)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../start-run.js'`.
  2. `start-run.ts` : `INSERT … ON CONFLICT (tenant_id, dedupe_key) DO NOTHING`, puis relecture si conflit ; teintes du parent lues dans la même transaction ; `append` de `run.started`.
  3. `steps.ts` : `SELECT … FROM runs WHERE … FOR UPDATE` ; statut final → `run.not_cancellable` ; `INSERT … ON CONFLICT (tenant_id, key) DO UPDATE` des champs de B.6.1 ; coûts cumulés seulement à l'insertion.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/runs/test/start-run.int.test.ts src/platform/runs/test/steps.int.test.ts` → 9 tests passés.
- Terminé quand : P2, P3, P4, P6 créent et tracent leurs exécutions sans écrire dans `runs` ni `run_steps`.
- Commit : `feat(runs): startRun et recordStep`

### P1-T028 — Attente externe et fin d'exécution : `waitFor`, `resumeRun`, `finishRun`
- Jalon : M1
- Prérequis : P1-T024, P1-T026, P1-T027
- Attend d'autres parties : rien
- Parallélisable avec : P1-T032, P1-T035, P1-T043, P1-T044
- Fichiers : créer : `services/api/src/platform/runs/wait.ts`, `services/api/src/platform/runs/finish.ts` ; modifier : `services/api/src/platform/runs/index.ts` ; test : `services/api/src/platform/runs/test/wait.int.test.ts`, `services/api/src/platform/runs/test/finish.int.test.ts`
- Consomme : `enqueue`, `notify`, `append`, `runs`, `run_steps`, `approvals`
- Produit : `waitFor(tx, runId, wait)`, `resumeRun(tx, runId, result)`, `finishRun(tx, runId, end)`, `RUN_QUEUES` (genre d'exécution → file, tableau de B.6.1), notifications P1-N03, P1-N04, P1-N05
- Tests à écrire d'abord :
  1. `attente d'une approbation` — exécution `running` ; `waitFor(tx, runId, { kind: 'approval', refId, expiresAt })` → `waiting_approval`, `waiting_kind = 'approval'`, `waiting_ref = refId`, `waiting_until = expiresAt` ; une tâche `approval.expire` `{ runId, refId }`, clé `<runId>:<refId>`, départ à `expiresAt`
  2. `attente refusée hors running` — exécution `queued` → `run.not_cancellable`
  3. `reprise` — `resumeRun(tx, runId, { approvalId, decision: 'approve' })` → `queued`, champs `waiting_*` nuls ; tâche `run.step` `{ tenantId, cell, runId }` pour le genre `agent`, `data.import` pour `import` ; clé `<runId>:r<nombre d'étapes>`
  4. `reprise sans attente` — exécution `running` → aucun changement, aucune tâche
  5. `fin réussie` — `finishRun(tx, runId, { status: 'done', result: { rows: 12 } })` → `done`, `finished_at`, `result`, `run.finished` avec `detail = { kind, trigger, status: 'done', steps, tokensIn, tokensOut }` d'issue `allowed` ; notification `run.done` à l'auteur humain
  6. `destinataire d'une exécution d'agent` — `on_behalf_of` renseigné → `run.failed` au mandant, canaux `portal`, `email`
  7. `pas de notification` — genres `assistant` et `index` → aucune ; exécution `provision` lancée par le système → aucune
  8. `annulation` — `finishRun(… { status: 'cancelled' })` sur une exécution `waiting_approval` → `cancelled`, `run.cancelled` avec `detail.status = 'waiting_approval'`, approbation `pending` passée à `expired` avec `approval.expired`, aucune notification
  9. `état final immuable` — second `finishRun` → sans effet ; `result` portant une chaîne de 201 caractères → `validation.invalid`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../wait.js'`.
  2. `wait.ts` : `waitFor` par `UPDATE … WHERE status = 'running'` (zéro ligne → `run.not_cancellable`), puis `enqueue` ; `resumeRun` par `UPDATE … WHERE status IN ('waiting_approval','waiting_browser')`, puis `enqueue` sur `RUN_QUEUES[kind]` ; `result` n'est pas stocké.
  3. `finish.ts` : `UPDATE … WHERE status NOT IN (états finaux)` ; contrôle de `result` (feuilles : nombres, booléens, chaînes de 200 caractères au plus, `ResourceRef`) ; approbations `pending` de l'exécution passées à `expired` ; événement ; notification selon B.4.1. La révocation des jetons d'exécution est ajoutée par P1-T064 (table `run_tokens` à M4).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/runs/test/wait.int.test.ts src/platform/runs/test/finish.int.test.ts` → 9 tests passés.
- Terminé quand : le cycle imposé de B.6.1 (démarrer, attendre, reprendre, finir) tourne sans état en mémoire.
- Commit : `feat(runs): waitFor, resumeRun, finishRun`

### P1-T029 — Demande d'approbation et échéances : `requestApproval`, file `approval.expire`
- Jalon : M1
- Prérequis : P1-T028
- Attend d'autres parties : rien
- Parallélisable avec : P1-T031, P1-T032, P1-T035, P1-T044
- Fichiers : créer : `services/api/src/platform/idempotency/digest.ts`, `services/api/src/platform/idempotency/index.ts`, `services/api/src/platform/approvals/request-approval.ts`, `services/api/src/platform/approvals/expire.ts`, `services/api/src/platform/approvals/index.ts` ; modifier : `services/api/src/platform/index.ts` (gestionnaire `approval.expire`) ; test : `services/api/src/platform/idempotency/digest.test.ts`, `services/api/src/platform/approvals/test/request-approval.int.test.ts`, `services/api/src/platform/approvals/test/expire.int.test.ts`
- Consomme : `canonicalJson`, `approvalRequestSchema`, `notify`, `enqueue`, `handle`, `append`, `finishRun`, `RUN_QUEUES`
- Produit : `digestOf(value)`, `requestApproval(tx, req)`, gestionnaire de la file `approval.expire` (P1-Q06), notification `approval.requested` (P1-N01)
- Tests à écrire d'abord :
  1. `empreinte canonique` — `digestOf({ b: 1, a: 2 }) === digestOf({ a: 2, b: 1 })`, 64 caractères hexadécimaux ; `digestOf({ a: 1 })` = SHA-256 de `'{"a":1}'`
  2. `création` — `requestApproval(tx, { kind: 'tool_call', approvers: { role: 'admin' }, … })` → ligne `pending`, `args_digest = digestOf(args)` calculé par le serveur, événement `approval.requested` avec `detail = { kind, tool, argsDigest }`
  3. `notifications aux approbateurs` — `role: 'admin'` → une notification par `admin` et `owner` `active`, canaux `portal`, `email` ; genre `browser_task` → canal `extension` en plus ; genre `support_access` → aucune notification par cette fonction
  4. `rejeu` — même `idempotencyKey`, mêmes `args` → même `approvalId`, une ligne ; autres `args` → `conflict.idempotency_mismatch`
  5. `bornes` — `args` de plus de 256 Ko → `source.too_large` ; échéance à 169 h → `validation.invalid` ; `approvers.userIds` vide, ou contenant un `guest` ou un non-membre → `validation.invalid`
  6. `tâche d'échéance` — une tâche `approval.expire` `{ approvalId }`, clé `<approvalId>`, départ à `expires_at`
  7. `échéance d'une approbation` — gestionnaire, approbation `pending` échue → `expired`, `approval.expired` d'issue `failed` ; déjà `approved` → rien
  8. `échéance d'une attente` — forme `{ runId, refId }`, exécution `waiting_approval` sur `refId` et `waiting_until` passé → `stopped_expired`, `error_code = 'approval.expired'` ; attente `waiting_browser` → `task.expired` ; puis une tâche sur la file du genre ; exécution déjà reprise → rien
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../digest.js'`.
  2. `digest.ts` : `digestOf(value)` = SHA-256 hexadécimal de `canonicalJson(value)`.
  3. `request-approval.ts` : validation, empreinte, `INSERT … ON CONFLICT (tenant_id, idempotency_key)` puis comparaison de l'empreinte ; approbateurs vérifiés dans `memberships` ; événement, notifications (B.4.1, P1-N01), tâche d'échéance.
  4. `expire.ts` : `handle('approval.expire', …)` aux deux formes de B.3.7 ; transitions par `UPDATE … WHERE status = 'pending'` et `WHERE waiting_ref = $refId`.
  5. Une ligne dans `platform/index.ts` (`registerHandlers`) pour brancher `expire.ts`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/idempotency/digest.test.ts src/platform/approvals/test/request-approval.int.test.ts src/platform/approvals/test/expire.int.test.ts` → 8 tests passés.
- Terminé quand : P2, P3, P4, P6 demandent une approbation par une seule fonction, liée à l'empreinte calculée par le serveur, qui expire sans minuterie.
- Commit : `feat(approvals): requestApproval, digestOf, file approval.expire`

### P1-T030 — Décision d'approbation et routes P1-H28, P1-H29, P1-H30
- Jalon : M1
- Prérequis : P1-T023, P1-T029
- Attend d'autres parties : rien
- Parallélisable avec : P1-T031, P1-T032, P1-T035, P1-T046
- Fichiers : créer : `services/api/src/platform/approvals/decide.ts`, `services/api/src/platform/approvals/routes.ts` ; modifier : `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/approvals/test/routes.int.test.ts`
- Consomme : garde, `withTenant`, `resumeRun`, `notify`, `append`, `approvalDecisionSchema`, `seedTenants`
- Produit : `GET {T}/approvals` (P1-H28), `GET {T}/approvals/{approvalId}` (P1-H29), `POST {T}/approvals/{approvalId}/decision` (P1-H30), `decideApproval`, notification `approval.decided` (P1-N02)
- Tests à écrire d'abord :
  Jeu d'essai : approbation `tool_call` d'une exécution d'agent de A, approbateurs `{ userIds: [Karim] }`.
  1. `liste de l'approbateur` — Karim, `GET {T}/approvals?mine=true` → 1 élément, `canDecide: true`, aucun champ `args` ; `guest` → `403 forbidden.role`
  2. `détail réservé aux désignés` — Karim → `args`, `argsDigest`, `preview` ; premier appel pose `viewed_at`, second ne le change pas ; `admin` non désigné → `403 forbidden.role` ; autre `member` → `404 not_found`
  3. `accord` — Karim `{ decision: 'approve' }` → `200 { status: 'approved' }` ; `decided_by` = Karim ; `approval.decided` d'issue `approved` avec `detail.latencyMs` = `decided_at − viewed_at` ; exécution repassée à `queued` avec une tâche `run.step` ; notification `approval.decided` au mandant
  4. `rejeu identique` — même décision du même membre → `200`, même réponse, aucun second événement
  5. `décision contraire` — puis `{ decision: 'reject' }` → `409 conflict.duplicate`
  6. `échue` — `expires_at` passé → `410 approval.expired`
  7. `jamais un agent ni un exploitant` — sujet non humain (jeton `azr_` refusé en amont, sujet `operator` sous accès support) → `403 forbidden.agent_cannot_approve` et `approval.decided` d'issue `denied`
  8. `tâche navigateur` — genre `browser_task` approuvé → aucune reprise ; refusé → `resumeRun` avec `decision: 'reject'`
  9. `échue rendue expired en lecture` — `pending` dont l'échéance est passée apparaît `expired` dans P1-H28
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `GET {T}/approvals`.
  2. `routes.ts` : schémas d'entrée et de sortie de B.1.5 (`approvalSummary`) ; droits : P1-H28 `{ action: 'read', type: 'approval' }`, P1-H29 idem, P1-H30 `{ action: 'approve', type: 'approval' }`.
  3. `decide.ts` : contrôles 1 à 3 de P1-H30 dans l'ordre ; transaction unique : statut, décideur, événement, notification, reprise selon le tableau de P1-H30 ; `support_access` accordé : `result = { grantedUntil }` et `support_access.granted` (forme complète livrée par P1-T050).
  4. Visibilité de P1-H28 : approbateur désigné, mandant ou auteur de l'exécution, ou `admin` et `owner` ; tri de B.1.5.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/approvals/test/routes.int.test.ts test/routes-cross-tenant.test.ts` → 9 tests passés, test générique vert.
- Terminé quand : un humain désigné décide une approbation depuis le portail ou l'extension et l'exécution reprend sur n'importe quelle réplique.
- Commit : `feat(approvals): décision et routes de la boîte d'approbations`

### P1-T031 — Routes des exécutions (P1-H24 à P1-H27) et des notifications (P1-H32, P1-H33)
- Jalon : M1
- Prérequis : P1-T023, P1-T028
- Attend d'autres parties : rien
- Parallélisable avec : P1-T029, P1-T030, P1-T032, P1-T046
- Fichiers : créer : `services/api/src/platform/runs/routes.ts`, `services/api/src/platform/notifications/routes.ts` ; modifier : `services/api/src/platform/index.ts` (deux lignes `routes`) ; test : `services/api/src/platform/runs/test/routes.int.test.ts`, `services/api/src/platform/notifications/test/routes.int.test.ts`
- Consomme : garde, `withTenant`, `finishRun`, `rows.ts`
- Produit : `GET {T}/runs` (P1-H24), `GET {T}/runs/{runId}` (P1-H25), `GET {T}/runs/{runId}/steps/{seq}` (P1-H26), `POST {T}/runs/{runId}/cancel` (P1-H27), `GET {T}/notifications` (P1-H32), `POST {T}/notifications/{notificationId}/read` (P1-H33)
- Tests à écrire d'abord :
  1. `les siennes` — `member` Karim voit ses exécutions `import`, pas celles de Salma ni les exécutions d'agent ; `admin` voit tout ; `guest` → `403 forbidden.role`
  2. `résumé sans contenu` — élément de P1-H24 : aucun champ `input.params` ni `result` ; `cost.minutes` = arrondi supérieur de la durée ; `waiting` présent seulement en attente
  3. `détail` — P1-H25 rend `input.refs`, `result`, les étapes sans `payload` triées par `seq`, `stepsTruncated: false` ; exécution d'autrui pour un `member` → `404 not_found`
  4. `étape avec contenu` — P1-H26 rend `payload` ; après mise à `NULL` par la purge → `payload: null`, `payloadPurged: true`
  5. `annulation` — P1-H27 sur une exécution `running` de Karim par Karim → `204`, statut `cancelled` ; rejeu → `204` sans second événement ; exécution `done` → `409 run.not_cancellable` ; exécution d'agent par un `member` → `403 forbidden.role`
  6. `notifications et pastille` — trois non lues, une lue : `GET {T}/notifications?unread=true&limit=1` → 1 élément, `unreadCount: 3`, `nextCursor` présent ; `limit` absent → 20 au plus
  7. `marquage` — P1-H33 → `204`, `read_at` posé ; rejeu → `204` ; notification d'un autre membre → `404 not_found`
  8. `curseur illisible` — `?cursor=%%%` → `400 validation.invalid`, `details.path = '/cursor'`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `GET {T}/runs`.
  2. `runs/routes.ts` : schémas `runSummary`, `stepSummary` et ceux de P1-H24 à P1-H27 ; droits `read:run` et `write:run` ; filtre « les siennes » ajouté d'office pour un `member` ; P1-H25 servie aussi à l'`owner` d'une organisation `suspended` (exception de la garde déclarée par la route).
  3. `notifications/routes.ts` : droits `read:notification`, `write:notification` ; `unreadCount` par l'index `notifications_unread`.
  4. Curseur : clé de tri de la dernière ligne en base64url, décodée et validée ; illisible → `validation.invalid`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/runs/test/routes.int.test.ts src/platform/notifications/test/routes.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés, test générique vert.
- Terminé quand : le portail et l'extension lisent la trace, la pastille et les notifications par les routes de B.1.5.
- Commit : `feat(runs): routes des exécutions et des notifications`

### P1-T032 — Réglages et usage : `getSettings`, `setQuotas`, `recordUsage`
- Jalon : M1
- Prérequis : P1-T018, P1-T019
- Attend d'autres parties : rien
- Parallélisable avec : P1-T028, P1-T029, P1-T030, P1-T031
- Fichiers : créer : `services/api/src/platform/settings/settings.ts`, `services/api/src/platform/settings/defaults.ts`, `services/api/src/platform/settings/endpoints.ts`, `services/api/src/platform/settings/index.ts`, `services/api/src/platform/usage/record-usage.ts`, `services/api/src/platform/usage/index.ts` ; test : `services/api/src/platform/settings/defaults.test.ts`, `services/api/src/platform/settings/test/settings.int.test.ts`, `services/api/src/platform/usage/test/record-usage.int.test.ts`
- Consomme : `tenantSettingsSchema`, `append`, `withTenant`, `AZIZ_AI_ENDPOINTS_FILE`, `AZIZ_SETTINGS_DEFAULTS_FILE`
- Produit : `getSettings(tx)`, `setQuotas(tx, quotas)`, `defaultSettings(locale)`, `readEndpoints`, `EndpointRef`, `recordUsage(tx, u)`
- Tests à écrire d'abord :
  1. `défauts` — `defaultSettings('fr')` : `approvals.expiryHours = 72`, `browserTaskExpiryHours = 48`, `quotas.monthlyAgentSteps = 20000`, `quotas.storageBytes = 107374182400`, `ai.monthlyTokenCap = 200000000`, `retention.rawZoneDays = 7`, `extension.pollSeconds = 30`
  2. `point d'accès par défaut` — fichier de points d'accès `[{ id: 'api-1', kind: 'api', models: ['m-a'] }, { id: 'local-1', kind: 'local', models: ['m-l'] }]` → `ai.endpointId = 'local-1'`, `ai.model = 'm-l'`
  3. `valeurs de la cellule` — `AZIZ_SETTINGS_DEFAULTS_FILE` avec `{ ai: { contextWindow: 32768, supportsTools: true } }` → fusionnées sur les défauts
  4. `lecture sans cache` — `getSettings` après un `UPDATE` direct de la ligne → nouvelle valeur au prochain appel
  5. `champ ajouté plus tard` — JSON stocké sans `retention.recordingDays` → `getSettings` rend `30` (compatibilité N-1)
  6. `plafonds` — `setQuotas(tx, { monthlyAgentSteps: 50000 })` → `settings.quotas.monthlyAgentSteps = 50000`, `settings.updated` avec `detail.keys = 'quotas.monthlyAgentSteps'` ; valeur négative → `validation.invalid`
  7. `usage` — `recordUsage(tx, { kind: 'tokens_in', quantity: 5200, model: 'm-l', runId })` → une ligne `usage_events`, `subject_kind` et `subject_id` tirés des variables de la transaction ; `quantity: -1` → `validation.invalid`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './defaults.js'`.
  2. `defaults.ts` : valeurs de A.7.3, fusion de `AZIZ_SETTINGS_DEFAULTS_FILE`, choix du premier point d'accès `local`.
  3. `endpoints.ts` : lit `id`, `kind`, `models` de chaque entrée de `AZIZ_AI_ENDPOINTS_FILE` (format complet de P2, champs inconnus ignorés à la lecture) ; fichier lu au démarrage.
  4. `settings.ts` : `getSettings(tx)` = défauts fusionnés sous la valeur stockée, validés par `tenantSettingsSchema` ; `setQuotas` fusionne dans `settings.quotas` et `settings.ai.monthlyTokenCap`, écrit `updated_at` et l'événement.
  5. `record-usage.ts` : `INSERT` seul ; comparaison aux plafonds ajoutée par P1-T063.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/settings/defaults.test.ts src/platform/settings/test/settings.int.test.ts src/platform/usage/test/record-usage.int.test.ts` → 7 tests passés.
- Terminé quand : toute partie lit les réglages par `getSettings(tx)` et compte son usage par `recordUsage(tx, u)`.
- Commit : `feat(settings): getSettings, setQuotas, défauts ; feat(usage): recordUsage`

### P1-T033 — `callTool()`, temps 1 à 4 : registre, schéma, droits, idempotence
- Jalon : M1
- Prérequis : P1-T006, P1-T011, P1-T019, P1-T029
- Attend d'autres parties : rien
- Parallélisable avec : P1-T030, P1-T031, P1-T035, P1-T046
- Fichiers : créer : `services/api/src/platform/mcp/call-tool.ts`, `services/api/src/platform/idempotency/idempotency.ts` ; modifier : `services/api/src/platform/mcp/index.ts`, `services/api/src/platform/idempotency/index.ts` ; test : `services/api/src/platform/mcp/test/call-tool.int.test.ts`
- Consomme : `getTool`, `authorize`, `scopesForRole`, `digestOf`, `withTenant`, `append`, `toApiError`, outils d'essai `test.read_note`, `test.write_note` (table de notes créée par le test, sous RLS, supprimée à la fin)
- Produit : `callTool(subject, name, args, ctx)` (temps 1 à 4, 6 et 8 ; outils sans approbation), `openIdempotencyKey`, `closeIdempotencyKey`, `markUncertain`
- Tests à écrire d'abord :
  1. `outil inconnu` — `callTool(s, 'test.nope', {}, ctx)` → `{ status: 'error', error.code: 'not_found' }`, aucun événement
  2. `schéma` — `test.read_note` sans `fileId` → `validation.invalid`, `details.path = '/fileId'`
  3. `portée absente` — agent sans `files:read` → `forbidden.scope` et un événement `tool.denied` avec `detail = { tool, server: 'workspace', status: 'error', errorCode: 'forbidden.scope' }`
  4. `refus hors octroi` — outil d'essai sur une ressource `table` hors octrois de l'agent (plan fourni par `hooks.describe`) → `forbidden.grant`
  5. `lecture` — `member` → `{ status: 'ok', data: { text } }`, un seul `tool.called` d'issue `allowed`
  6. `écriture et rejeu` — `test.write_note` (sujet `member`, pas d'approbation pour un humain hors `always`) deux fois avec la même clé et les mêmes `args` → même résultat, une seule écriture, un seul `tool.called`
  7. `même clé, autres arguments` — `text` différent → `conflict.idempotency_mismatch`, `tool.denied`
  8. `clé restée en cours` — ligne `idempotency_keys` laissée `in_progress` → `step.uncertain`, clé passée à `uncertain`
  9. `ne lève jamais` — gestionnaire qui lève `Error('x')` → `{ status: 'error', error.code: 'internal' }`, transaction annulée, `tool.called` d'issue `failed` écrit à part ; sortie de 300 Ko → `source.too_large`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../call-tool.js'`.
  2. `idempotency.ts` : lecture de la clé effective (`ctx.idempotencyKey` sinon `args.idempotencyKey`), empreinte `digestOf(args sans idempotencyKey)`, ouverture `in_progress`, clôture `done` avec `result`, passage à `uncertain`.
  3. `call-tool.ts` : temps 1, 2 (validation par `inputSchema`), 3 (plan par `hooks.describe` ou convention de B.2.2, puis `authorize` sur `spec.scopes ∪ plan.extraScopes` ; humain : portées de `scopesForRole`), 4 ; outil d'écriture : une transaction `withTenant` pour les temps 4 à 8 (le gestionnaire la rejoint) ; outil de lecture : gestionnaire hors transaction ; validation de la sortie par `outputSchema` et plafond de 256 Ko ; constante `TOOL_TIMEOUT_MS = 120000`.
  4. Le temps 5 (approbation) et le temps 7 (teintes) sont des points d'insertion nommés `approvalStep` et `taintStep`, laissés à P1-T034 ; tant qu'ils manquent, un outil qui exige une approbation rend `approval.required`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/mcp/test/call-tool.int.test.ts` → 9 tests passés.
- Terminé quand : les quatre contrôles obligatoires par outil du référentiel (4.4, point c) sont prouvés sur les outils d'essai.
- Commit : `feat(mcp): callTool temps 1 à 4 et clés d'idempotence`

### P1-T034 — `callTool()`, temps 5 à 8 : approbation, effet hors base, teintes, trace
- Jalon : M1
- Prérequis : P1-T027, P1-T033
- Attend d'autres parties : rien
- Parallélisable avec : P1-T035, P1-T037, P1-T048
- Fichiers : modifier : `services/api/src/platform/mcp/call-tool.ts` ; test : `services/api/src/platform/mcp/test/call-tool-approval.int.test.ts`
- Consomme : `requestApproval`, `recordStep`, `getSettings`, `runs`, `approvals`, outils d'essai `test.write_note`, `test.send_note`, `test.read_note`
- Produit : `callTool` complète (huit temps de A.3.5), règle des trois appliquée
- Tests à écrire d'abord :
  Jeu d'essai : exécution d'agent `running`, agent à `approvalScopes: ['files:write']`.
  1. `demande d'approbation` — `test.write_note` → `{ status: 'pending_approval', approvalId, expiresAt }` ; approbation `tool_call`, `args` exacts, `summary_key = 'approvals.summary.test.write_note'`, approbateurs `{ role: 'admin' }` ; étape `tool` d'issue `pending_approval` avec `approval_id`
  2. `rejeu avant décision` — même appel → même `approvalId`, aucune seconde ligne
  3. `exécution après accord` — approbation passée à `approved`, même appel avec `ctx.approvalId` → `ok`, `consumed_at` posé, une écriture ; nouvel appel → `approval.consumed`
  4. `empreinte différente` — après accord, `text` changé → `approval.digest_mismatch`
  5. `refus et échéance` — `rejected` → `approval.rejected` ; `expires_at` passé → `approval.expired`
  6. `humain hors exécution` — outil `approval: 'always'` appelé par un `member` sans `runId` → `approval.required`
  7. `règle des trois` — agent sans `external:send` dans `approvalScopes` : `test.read_note` (teintes `private`, `untrusted`) puis `test.send_note` → `pending_approval` ; `runs.taint_private` et `taint_untrusted` vrais et jamais remis à faux
  8. `effet hors base incertain` — `test.send_note` approuvé, gestionnaire qui coupe le processus simulé entre les deux transactions (exception après l'envoi factice) → clé `in_progress`, `tool.called` d'issue `pending` ; rejeu → `step.uncertain`
  9. `crochet d'approbation` — `hooks.approval` qui rend `{ kind: 'browser_task', summaryKey: 'approvals.summary.x', … }` → approbation de ce genre, échéance `browserTaskExpiryHours` ; crochet qui lève `AzizError('forbidden.policy')` → aucune approbation créée, résultat `forbidden.policy`
  10. `trace et budget` — `payload = { args, result }` sans en-tête d'autorisation ; exécution `stopped_budget` → `budget.exceeded`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 'pending_approval', got 'error' (approval.required)`.
  2. `approvalStep` : règle 3 de B.2.3 ; création (règle 4) dans la transaction de l'appel, avec `pendingApprovalId = newId()` passé à `hooks.approval` ; vérifications de la règle 6 ; `consumed_at` posé dans la transaction de l'effet.
  3. Effet hors base (`hooks.outsideEffect`) : transaction 1 (clé `in_progress`, `consumed_at`, `tool.called` `pending`), gestionnaire hors transaction, transaction 2 (clé `done`, teintes, étape, `tool.called` final).
  4. `taintStep` : teintes lues au temps 3, levées au temps 7 par `UPDATE runs SET taint_x = true` ; `recordStep` de genre `tool` avec la clé effective (façade sans clé : `<runId>:mcp:<newId()>`).
  5. Exécution non `running` → refus ; `stopped_budget` → `budget.exceeded`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/mcp/test/call-tool.int.test.ts src/platform/mcp/test/call-tool-approval.int.test.ts` → 19 tests passés.
- Terminé quand : l'exemple de B.2.6 se rejoue à l'identique et toute partie obtient approbation, teintes et trace sans les écrire.
- Commit : `feat(mcp): callTool temps 5 à 8, approbation, règle des trois, trace`

### P1-T035 — `subjectForRun()` pour les exécutions de membres et du système
- Jalon : M1
- Prérequis : P1-T015, P1-T018
- Attend d'autres parties : rien
- Parallélisable avec : P1-T028, P1-T029, P1-T030, P1-T031, P1-T032
- Fichiers : créer : `services/api/src/platform/auth/subject-for-run.ts` ; modifier : `services/api/src/platform/auth/index.ts` ; test : `services/api/src/platform/auth/test/subject-for-run.int.test.ts`
- Consomme : `currentContext`, `withSystem`, `runs`, `memberships`
- Produit : `subjectForRun(runId)`
- Tests à écrire d'abord :
  Jeu d'essai : contexte de tâche `{ tenantId: A, runId }`.
  1. `exécution d'un membre` — `actor_kind = 'user'`, Karim `member` actif → `{ kind: 'user', id: Karim, tenantId: A, cell: 'c1', role: 'member', mfa: false }`
  2. `rôle relu à chaque appel` — rôle passé à `admin` entre deux appels → second sujet `role: 'admin'`
  3. `membre retiré` — adhésion `removed` → `forbidden.cross_tenant`
  4. `exécution système` — `actor_kind = 'system'`, `actor_id = 'provision'` → `{ kind: 'system', cell: 'c1', reason: 'provision', tenantId: A }`
  5. `exécution d'agent sans table d'embauches` — `actor_kind = 'agent'` et `agent_hires` absente → `forbidden.agent_inactive`
  6. `autre organisation` — `runId` de B avec un contexte de A → `not_found`
  7. `contexte absent` — appel hors `runInContext` → `internal`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../subject-for-run.js'`.
  2. `subject-for-run.ts` : organisation tirée du contexte ; lecture de `runs` et de l'adhésion dans une transaction sous RLS de cette organisation ; aucun cache ; `to_regclass('agent_hires')` nul → agent refusé.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/subject-for-run.int.test.ts` → 7 tests passés.
- Terminé quand : P2, P3 et P4 reconstruisent le sujet d'une exécution à chaque étape, sans rien garder en mémoire.
- Commit : `feat(auth): subjectForRun pour membres et système`

### P1-T036 — `subjectForRun()` pour les agents embauchés
- Jalon : M1
- Prérequis : P1-T034, P1-T035
- Attend d'autres parties : P4:`agent_hires`
- Parallélisable avec : P1-T037, P1-T038, P1-T039, P1-T048
- Fichiers : modifier : `services/api/src/platform/auth/subject-for-run.ts`, `services/api/src/platform/mcp/call-tool.ts` ; test : `services/api/src/platform/auth/test/subject-for-run-agent.int.test.ts`
- Consomme : table `agent_hires` (colonnes `tenant_id`, `id`, `status`, `hired_by`, `scopes`, `approval_scopes`, `approver_user_ids`), table `grants`
- Produit : `subjectForRun` pour les sujets `agent` ; approbateurs par défaut d'un appel d'outil d'agent lus dans `agent_hires.approver_user_ids`
- Tests à écrire d'abord :
  Jeu d'essai : lignes insérées par `aziz_owner` dans la table de P4 migrée.
  1. `agent actif` — embauche `active`, mandant Salma `active`, deux octrois dont un `revoked_at` posé → `{ kind: 'agent', id, tenantId: A, scopes, approvalScopes, grants: [un seul], onBehalfOf: Salma, runId }`
  2. `embauche suspendue` — `status = 'suspended'` → `forbidden.agent_inactive`
  3. `mandant parti` — adhésion de Salma `removed` → `forbidden.agent_inactive`
  4. `octroi révoqué pendant l'exécution` — révocation entre deux appels → second sujet sans cet octroi
  5. `approbateurs par défaut` — `approver_user_ids = [Karim]`, outil sans `hooks.approval` → approbation avec `approver_user_ids = [Karim]` ; liste vide → `{ role: 'admin' }`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `forbidden.agent_inactive` au test 1.
  2. Lecture de `agent_hires` et des `grants` non révoqués de l'agent dans la même transaction ; conversion vers `Grant`.
  3. Dans `call-tool.ts`, règle 4 de B.2.3 : `approvers` = `draft.approvers`, sinon `approver_user_ids` de l'embauche s'il est non vide, sinon `{ role: 'admin' }`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/subject-for-run-agent.int.test.ts src/platform/mcp/test/call-tool-approval.int.test.ts` → tous passés.
- Terminé quand : la boucle de P4 obtient à chaque étape un sujet d'agent à jour, et un agent suspendu s'arrête à l'étape suivante.
- Commit : `feat(auth): subjectForRun pour les agents embauchés`

### P1-T037 — Provisionnement d'une organisation : étapes, `provisionTenant`, file `provision.tenant`
- Jalon : M1
- Prérequis : P1-T025, P1-T028, P1-T032
- Attend d'autres parties : rien
- Parallélisable avec : P1-T034, P1-T035, P1-T036, P1-T046
- Fichiers : créer : `services/api/src/platform/provisioning/steps.ts`, `services/api/src/platform/provisioning/provision-tenant.ts`, `services/api/src/platform/provisioning/handler.ts`, `services/api/src/platform/provisioning/index.ts`, `services/api/src/platform/tenants/directory.ts`, `scripts/provision-tenant.ts` ; modifier : `services/api/src/platform/db/index.ts` (`withGlobal`), `services/api/src/platform/index.ts` (gestionnaire `provision.tenant`) ; test : `services/api/src/platform/provisioning/test/provision.int.test.ts`
- Consomme : `globalDb`, `withSystem`, `startRun`, `enqueue`, `handle`, `finishRun`, `append`, `defaultSettings`, `newId`
- Produit : `ProvisionStep`, `provisionSteps` (fichier `services/api/src/platform/provisioning/steps.ts`), `provisionTenant(input)`, gestionnaire de la file `provision.tenant` (P1-Q01, opération `create`), `withGlobal(reason, fn)`, `scripts/provision-tenant.ts`
- Tests à écrire d'abord :
  Jeu d'essai : deux étapes factices inscrites par le test : `fake_a`, puis `fake_b` qui échoue à la première tentative.
  1. `demande immédiate sans appel externe` — `provisionTenant({ name: 'Société Pilote', slug: 'societe-pilote', ownerEmail: 'salma@pilote.example', locale: 'fr' })` → `{ tenantId, runId }` ; `tenants.status = 'provisioning'`, `cell_id = 'c1'` ; ligne `tenant_settings` aux défauts ; exécution `provision` `queued` avec `dedupe_key = 'provision:<tenantId>:create'` et `input.params.op = 'create'` ; tâche `provision.tenant` de clé `<tenantId>:create` ; événement `tenant.created` avec `detail = { slug, cellId: 'c1' }` ; aucune étape appelée
  2. `adresse de l'owner hors traces` — `salma@pilote.example` absente de `runs.input`, de `audit_events` et de `tenants`
  3. `étapes dans l'ordre, idempotentes` — tâche jouée : `fake_a` `ready` ; `fake_b` `failed`, tâche en échec ; rejouée : `fake_a.ensure` rappelée sans doublon, `fake_b` `ready` avec `external_id`
  4. `invitation de l'owner` — une invitation `pending`, rôle `owner`, `expires_at` à 7 jours, `invited_by` = UUID nul, `member.invited` ; une tâche `notify.email` de clé `invite:<invitationId>` ; rejeu → aucune seconde invitation
  5. `activation` — toutes les étapes `ready` → `tenants.status` puis `tenant_settings.status` à `active`, `tenant.provisioned` d'issue `allowed`, exécution `done`
  6. `demande rejouée` — même entrée → mêmes `tenantId` et `runId` ; exécution `failed` → tâche remise en file ; même slug avec un autre `name` → `conflict.duplicate`
  7. `échec définitif` — trois échecs → exécution `failed`, `error_code = 'upstream.unavailable'`, organisation `provisioning`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../provision-tenant.js'`.
  2. `steps.ts` : type `ProvisionStep` de B.6.2 ; `export const provisionSteps: ProvisionStep[] = []` ; commentaire de tête : « P2, P4, P6 inscrivent ici leur étape, une ligne chacune, dans l'ordre de B.6.2 ».
  3. `db/index.ts` : `withGlobal(reason, fn)` = transaction sur `globalDb` sous `SET LOCAL ROLE aziz_prov` (DC-07) ; `directory.ts` : insertion et changement de statut de `tenants` par `withGlobal`.
  4. `provision-tenant.ts` : base globale d'abord, puis `withSystem('provision')` dans la base de cellule (A.3.8, point 2).
  5. `handler.ts` : `handle('provision.tenant', …)` ; opération `create` de B.3.2 ; appels `ensure` hors de toute transaction ; ligne `tenant_resources` tenue par P1 ; étapes `lazy` sautées ; tentatives de `QUEUES`.
  6. `scripts/provision-tenant.ts` : `--name`, `--slug`, `--owner-email`, `--locale` ; charge la configuration, appelle `provisionTenant`, affiche `tenantId` et `runId`, rien d'autre.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/provisioning/test/provision.int.test.ts` → 7 tests passés ; `pnpm exec tsx scripts/provision-tenant.ts --name 'Société Pilote' --slug societe-pilote --owner-email salma@pilote.example --locale fr` sur la pile → deux identifiants affichés.
- Terminé quand : une organisation se crée par le script, ses étapes sont rejouables sans doublon, et P2, P4, P6 peuvent y inscrire leur étape.
- Commit : `feat(provisioning): provisionTenant, étapes, file provision.tenant`

### P1-T038 — Création du compte invité et courriel d'invitation (file `notify.email`, forme invitation)
- Jalon : M1
- Prérequis : P1-T014, P1-T025
- Attend d'autres parties : rien
- Parallélisable avec : P1-T034, P1-T035, P1-T037, P1-T046
- Fichiers : créer : `services/api/src/platform/auth/keycloak-admin.ts`, `services/api/src/platform/notifications/email.ts` ; modifier : `services/api/src/platform/index.ts` (gestionnaire `notify.email`) ; test : `services/api/src/platform/auth/keycloak-admin.test.ts`, `services/api/src/platform/notifications/test/email-invitation.int.test.ts`
- Consomme : `handle`, `withSystem`, `invitations`, `AZIZ_KEYCLOAK_INTERNAL_URL`, `AZIZ_KEYCLOAK_CLIENT_SECRET_FILE`, `AZIZ_CELL_HOST`
- Produit : `findUserByEmail`, `createUser`, `sendRequiredActions`, gestionnaire de la file `notify.email` (P1-Q07, forme `invitationId`)
- Tests à écrire d'abord :
  Jeu d'essai : faux Keycloak `node:http` dans le test : jeton du compte de service, recherche, création, envoi.
  1. `compte absent : créé puis courriel` — invitation `pending` de `leila@pilote.example`, rôle `member` → recherche, création, envoi des actions `UPDATE_PASSWORD`, `VERIFY_EMAIL` ; `kc_user_id` écrit en dernier
  2. `owner et admin : second facteur` — invitation de rôle `owner` → actions `UPDATE_PASSWORD`, `VERIFY_EMAIL`, `CONFIGURE_TOTP`
  3. `compte existant` — recherche qui trouve un compte → aucune création, `kc_user_id` = son identifiant
  4. `invitation non pending ou échue` — `revoked` ou `expires_at` passé → aucun appel à Keycloak
  5. `Keycloak injoignable` — erreur réseau → la tâche lève `upstream.unavailable` (nouvelle tentative par pg-boss), `kc_user_id` reste nul
  6. `aucune adresse au journal` — lignes de journal de la tâche sans `leila@pilote.example`
  7. `jeton du compte de service` — obtenu par `client_credentials` du client `api`, réutilisé jusqu'à son échéance dans la même tâche, jamais journalisé
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../keycloak-admin.js'`.
  2. `keycloak-admin.ts` : trois fonctions par `fetch` sur l'API d'administration du realm `aziz` ; durée de validité 7 jours (604 800 s) et adresse de retour `https://{cellHost}/{locale}` passées à l'envoi (A.9.3, point 2 : paramètres à confirmer sur la version figée ; repli : durée par défaut de Keycloak, renvoi par une nouvelle invitation).
  3. `email.ts` : `handle('notify.email', …)` ; forme `invitationId` de B.3.8 ; forme `notificationId` ajoutée par P1-T061 (jusque-là : acquittée sans effet).
- Vérification : pile — tests → 7 passés ; puis `pnpm exec tsx scripts/provision-tenant.ts …` avec `api worker` lancé → un courriel pour `salma@pilote.example` dans Mailpit (`curl -s http://127.0.0.1:8025/api/v1/messages`).
- Terminé quand : l'owner d'une organisation provisionnée reçoit son courriel d'invitation sans qu'aucune route n'appelle Keycloak.
- Commit : `feat(auth): comptes invités dans Keycloak et courriel d'invitation`

### P1-T039 — Première connexion : `ensureMember` et `GET /api/v1/me`
- Jalon : M1
- Prérequis : P1-T023, P1-T026, P1-T037
- Attend d'autres parties : rien
- Parallélisable avec : P1-T036, P1-T040, P1-T041
- Fichiers : créer : `services/api/src/platform/members/ensure-member.ts`, `services/api/src/platform/members/index.ts`, `services/api/src/platform/tenants/me.ts`, `services/api/src/platform/tenants/routes.ts`, `services/api/src/platform/tenants/index.ts` ; modifier : `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/tenants/test/me.int.test.ts`
- Consomme : `verifyToken`, `withTenant`, `notify`, `append`, `provisionSteps` (crochet `memberAdded`), politiques `self_read`, `member_read`
- Produit : `ensureMember(tenantId, userId)`, `GET /api/v1/me` (P1-H04), notification `member.joined` (P1-N06)
- Tests à écrire d'abord :
  Jeu d'essai : invitation `pending` de Karim, `kc_user_id` = son `sub` ; étape factice dont `memberAdded` rend `{ ocUserId: 'oc-karim' }`.
  1. `compte sans adhésion` — `GET /api/v1/me` → `200`, `memberships: []`, jamais une erreur
  2. `invitation acceptée` — Karim → invitation `accepted` avec `accepted_at`, ligne `memberships` `active` de rôle `member`, `member.joined` avec `detail = { role: 'member', invitationId }`, notification `member.joined` à Salma (`owner`), aucune à Karim ; réponse : une adhésion `{ tenantId, slug: 'societe-pilote', name, role: 'member' }`
  3. `rejouable` — second appel → aucune seconde adhésion, aucun second événement
  4. `crochet memberAdded` — appelé avec `{ userId, email, role: 'member' }` ; `oc_user_id = 'oc-karim'` écrit ; crochet en échec → réponse `200`, `oc_user_id` nul, nouvel essai au prochain appel
  5. `réadhésion` — adhésion `removed` puis nouvelle invitation acceptée → même ligne, `status = 'active'`, `removed_at` nul, rôle de la nouvelle invitation (DR-19)
  6. `organisations listées` — adhésion à une organisation `provisioning` → absente de la réponse ; `suspended` → présente
  7. `profil` — `user` = `{ id: sub, email, displayName: name, mfa, isOperator: false }` ; `display_name` de l'adhésion rafraîchi depuis la revendication `name`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `GET /api/v1/me`.
  2. `ensure-member.ts` : une transaction par organisation ; invitation `UPDATE … WHERE status = 'pending' AND expires_at > now()` ; adhésion `INSERT … ON CONFLICT (tenant_id, user_id) DO UPDATE` seulement si `removed` ; événement et notification dans la même transaction.
  3. `me.ts` : invitations lues par `self_read` (`kc_user_id = app.user_id`) ; adhésions par `self_read` jointes à `tenant_settings` (`member_read`) ; crochets `memberAdded` hors transaction, pour chaque adhésion `active` à `oc_user_id` nul.
  4. `tenants/routes.ts` : P1-H04 avec `config.right: 'authenticated'`, schéma de sortie de B.1.3.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/tenants/test/me.int.test.ts` → 7 tests passés.
- Terminé quand : un invité qui se connecte la première fois devient membre sans route d'acceptation, et son compte rejoint l'espace de fichiers par le crochet de P2.
- Commit : `feat(tenants): ensureMember et GET /api/v1/me`

### P1-T040 — Schéma de données paresseux : `ensureDataSchema`
- Jalon : M1
- Prérequis : P1-T037
- Attend d'autres parties : rien
- Parallélisable avec : P1-T039, P1-T041, P1-T048
- Fichiers : créer : `services/api/src/platform/provisioning/ensure-data-schema.ts` ; modifier : `services/api/src/platform/provisioning/index.ts` ; test : `services/api/src/platform/provisioning/test/ensure-data-schema.int.test.ts`
- Consomme : `provisionSteps` (étape paresseuse de genre `data_schema`), `withSystem`, `tenant_resources`
- Produit : `ensureDataSchema(tenantId)`
- Tests à écrire d'abord :
  Jeu d'essai : étape factice `{ kind: 'data_schema', lazy: true, ensure }` qui crée `t_<hex>` sous `aziz_owner` et rend `{ externalId: 't_<hex>' }`.
  1. `premier usage` — `ensureDataSchema(A)` → `{ schema: 't_<hex>' }` ; `tenant_resources` : `data_schema` `ready` avec `external_id`, `data_roles` `ready`
  2. `usages suivants` — second appel → `ensure` non rappelée
  3. `appels simultanés` — deux appels ensemble → même résultat, état final une seule ligne `ready` par genre ; `ensure` appelée au plus deux fois (elle est idempotente)
  4. `échec` — `ensure` qui lève → `data_schema` `failed`, `ensureDataSchema` lève `upstream.unavailable` ; appel suivant → nouvel essai
  5. `étape absente` — aucune étape `data_schema` inscrite → `upstream.unavailable` ; P1 ne crée jamais de schéma lui-même
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../ensure-data-schema.js'`.
  2. Transaction 1 sous `withSystem('data_schema')` avec `pg_advisory_xact_lock` sur la clé de l'organisation : lecture de l'état ; `ready` → rendu ; sinon ligne `pending`.
  3. Appel de `ensure(tenantId)` de l'étape paresseuse hors transaction (B.6.2, règle 2 ; `createDataSchema` de P3 ouvre ses propres transactions).
  4. Transaction 2 sous verrou : `data_schema` `ready` avec `external_id`, `data_roles` `ready` ; ou `failed`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/provisioning/test/ensure-data-schema.int.test.ts` → 5 tests passés.
- Terminé quand : P3 obtient le schéma de données d'une organisation au premier usage du Data Studio par un seul appel.
- Commit : `feat(provisioning): ensureDataSchema paresseux`

### P1-T041 — Ancre quotidienne d'audit et purge quotidienne (files `audit.anchor`, `purge.daily`)
- Jalon : M1
- Prérequis : P1-T019, P1-T025
- Attend d'autres parties : rien
- Parallélisable avec : P1-T039, P1-T040, P1-T048
- Fichiers : créer : `services/api/src/platform/audit/anchor.ts`, `services/api/src/platform/queue/purge.ts` ; modifier : `services/api/src/platform/index.ts` (deux gestionnaires et leurs planifications) ; test : `services/api/src/platform/audit/test/anchor.int.test.ts`, `services/api/src/platform/queue/test/purge.int.test.ts`
- Consomme : `handle`, `schedule`, `withSystem`, `digestOf`, `getSettings`, `modules` (champ `purge`), `audit_anchors`
- Produit : gestionnaires des files `audit.anchor` (P1-Q03) et `purge.daily` (P1-Q08), planifications `anchor` (00:10 UTC) et `purge` (01:30 UTC)
- Tests à écrire d'abord :
  1. `ancre du jour` — 5 lignes d'audit datées d'hier (UTC), dont une sans organisation → `audit_anchors` : `row_count = 5`, `digest` = SHA-256 de la suite des lignes `id|at|tenant_id|actor_kind|actor_id|action|outcome|digestOf({ resource, detail })` triées par `(at, id)`, jointes par `\n`
  2. `ancre jamais réécrite` — recalcul identique → rien ; ligne ajoutée après coup → aucune réécriture, ligne de journal `audit_anchor_mismatch` au niveau `error`
  3. `journal de l'ancre` — ligne `{ event: 'audit_anchor', day, rowCount, digest }`
  4. `purge des traces` — `retention.stepPayloadDays = 30` : `payload` d'une étape de 31 jours → `NULL` ; de 29 jours → intact
  5. `purge des invitations, clés, notifications` — invitation `pending` échue → `expired` ; clé d'idempotence de 31 jours → supprimée ; notification lue depuis 91 jours → supprimée, non lue → gardée
  6. `purges des modules` — module factice dont `purge` lève, suivi d'un autre → le second est appelé, l'erreur est journalisée
  7. `partitions à venir` — moins de 3 partitions futures → ligne de journal `audit_partitions_low` au niveau `error`
  8. `planifications uniques` — deux démarrages de `worker` → une seule planification `anchor` et une seule `purge`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module '../anchor.js'`.
  2. `anchor.ts` : B.3.4 ; `day` absent = veille UTC ; lecture par lots de 10 000 lignes dans l'ordre `(at, id)` ; empreinte incrémentale (`createHash('sha256').update`) ; `exported_at` reste nul (envoi hors plateforme : P5).
  3. `purge.ts` : B.3.9, une instruction SQL idempotente par ligne du tableau, organisation par organisation pour lire `settings.retention` ; la règle de `run_tokens` est ajoutée par P1-T064, le rapprochement des déclencheurs par P1-T060 ; puis `purge(now)` de chaque module de `modules`, hors de la transaction de P1.
  4. Planifications posées au démarrage de `worker` par `schedule` à clé fixe.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/audit/test/anchor.int.test.ts src/platform/queue/test/purge.int.test.ts` → 8 tests passés.
- Terminé quand : l'empreinte de chaque jour est calculée et les durées de conservation sont appliquées sans minuterie.
- Commit : `feat(audit): ancre quotidienne ; feat(queue): purge quotidienne`

### P1-T042 — Portail : paquet, langues, messages, mise en page racine
- Jalon : M1
- Prérequis : P1-T001
- Attend d'autres parties : rien
- Parallélisable avec : P1-T010, P1-T011, P1-T012, P1-T013
- Fichiers : créer : `apps/portal/package.json`, `apps/portal/tsconfig.json`, `apps/portal/next.config.ts`, `apps/portal/middleware.ts`, `apps/portal/lib/config.ts`, `apps/portal/lib/i18n.ts`, `apps/portal/messages/fr.json`, `apps/portal/messages/ar.json`, `apps/portal/messages/en.json`, `apps/portal/app/[locale]/layout.tsx`, `apps/portal/app/[locale]/not-found.tsx` ; test : `apps/portal/messages/messages.test.ts`, `apps/portal/lib/i18n.test.ts`, `apps/portal/middleware.test.ts`
- Consomme : rien
- Produit : `apps/portal/package.json`, `apps/portal/messages/messages.test.ts`, `apps/portal/lib/i18n.ts` (`LOCALES`, `dirOf`, `formatDate`, `formatNumber`), `apps/portal/lib/config.ts`, `apps/portal/app/[locale]/layout.tsx`
- Tests à écrire d'abord :
  1. `mêmes clés dans les trois langues` — jeux de clés de `fr.json`, `ar.json`, `en.json` identiques ; aucune valeur vide ; une clé ajoutée au seul `fr.json` fait échouer le test avec son nom
  2. `sens d'écriture` — `dirOf('ar') === 'rtl'`, `dirOf('fr') === 'ltr'`, `dirOf('en') === 'ltr'`
  3. `chiffres latins` — `formatNumber('ar', 1234.5)` ne contient que des chiffres `0-9` ; `formatDate('ar', new Date('2027-03-02T07:15:00Z'))` contient `2027`
  4. `langue manquante` — requête `/t/abc` → redirection `/fr/t/abc` ; `/auth/login` et `/bff/api/v1/me` → inchangées ; `/ar/t/abc` → inchangée
  5. `configuration validée` — `loadPortalConfig({})` lève en nommant `AZIZ_CELL_HOST`, `AZIZ_PORTAL_API_URL`, `AZIZ_KEYCLOAK_INTERNAL_URL`, `AZIZ_PORTAL_CLIENT_SECRET_FILE`, `AZIZ_PORTAL_SESSION_KEY_FILE`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `ENOENT … messages/fr.json`.
  2. `package.json` : `next` (version figée ; nom du fichier d'interception `middleware.ts` ou `proxy.ts` selon elle, A.4.4), `react`, `react-dom`, `next-intl`, `jose`, `openid-client`, `@aziz/shared` ; développement : `@playwright/test`. Scripts de C.0.5 plus `dev`, `build`, `start`.
  3. `lib/config.ts` : variables de A.7.2 ; `lib/i18n.ts` : `LOCALES = ['fr','ar','en']`, défaut `fr`, `dirOf`, formats `Intl` avec l'extension `-u-nu-latn`.
  4. `app/[locale]/layout.tsx` : `<html lang={locale} dir={dirOf(locale)}>`, fournisseur de messages de `next-intl`, feuilles `components/ui/styles/*.css` (créées par P1-T043 ; importées dès qu'elles existent).
  5. Messages : clés `shell.*` de la coquille (titre de l'application, cinq entrées de navigation `files`, `data`, `agents`, `inbox`, `admin`, choix de l'organisation, choix de la langue) dans les trois langues.
  6. `next.config.ts` : en-têtes de sécurité de développement (`X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy` avec `img-src 'self'`) ; ceux de production sont posés par l'entrée (P5).
- Vérification : local — `pnpm --filter ./apps/portal run test && pnpm --filter ./apps/portal run typecheck` → 5 tests passés ; `pnpm --filter ./apps/portal run build` → code 0.
- Terminé quand : une page sous `/ar/…` s'affiche en `dir="rtl"`, et toute clé manquante dans une langue fait échouer la CI.
- Commit : `feat(portal): paquet, langues FR AR EN, contrôle des messages`

### P1-T043 — Portail : composants d'interface maison
- Jalon : M1
- Prérequis : P1-T042
- Attend d'autres parties : rien
- Parallélisable avec : P1-T011, P1-T012, P1-T013, P1-T014
- Fichiers : créer : `apps/portal/components/ui/button.tsx`, `field.tsx`, `select.tsx`, `dialog.tsx`, `table.tsx`, `badge.tsx`, `alert.tsx`, `spinner.tsx`, `empty-state.tsx`, `load-more.tsx`, `styles/tokens.css`, `styles/base.css` (tous sous `apps/portal/components/ui/`) ; modifier : `apps/portal/app/[locale]/layout.tsx` (import des feuilles) ; test : `apps/portal/components/ui/ui.test.tsx`
- Consomme : `react-dom/server` (rendu statique en test), `scripts/check-css-logical.ts`
- Produit : `apps/portal/components/ui/button.tsx`, `apps/portal/components/ui/table.tsx`, `field.tsx`, `select.tsx`, `dialog.tsx`, `badge.tsx`, `alert.tsx`, `spinner.tsx`, `empty-state.tsx`, `load-more.tsx`, `tokens.css`, `base.css`
- Tests à écrire d'abord :
  Jeu d'essai : rendu par `renderToStaticMarkup`.
  1. `bouton` — `<Button>` rend `<button type="button" …>` ; `variant="danger"` ajoute la classe `ui-button--danger` ; `busy` rend `aria-busy="true"` et désactive
  2. `champ` — `<Field label="Adresse" error="…">` relie `<label for>` et `aria-describedby` au message d'erreur
  3. `boîte de dialogue native` — `<Dialog>` rend un élément `<dialog>`
  4. `tableau` — `<Table columns rows>` rend `<table>` avec `<th scope="col">` ; `rows=[]` rend le contenu de `emptyState`
  5. `chargement de la suite` — `<LoadMore nextCursor={undefined}>` ne rend rien ; avec un curseur, un bouton
  6. `CSS logique` — `checkCss` sur `tokens.css` et `base.css` → aucune propriété physique
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './button.js'`.
  2. Écrire les dix composants : aucune bibliothèque, aucun texte en dur (libellés reçus en propriétés, traduits par l'appelant), éléments HTML natifs (`<dialog>`, `<table>`, `<select>`).
  3. `tokens.css` : variables de couleur, d'espace, de rayon ; contraste AA ; `base.css` : propriétés logiques seulement (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start`).
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test components/ui/ui.test.tsx && pnpm exec tsx scripts/check-css-logical.ts` → 6 tests passés, code 0.
- Terminé quand : les pages de P1, P2, P3, P4 et P6 se construisent avec ces seuls composants.
- Commit : `feat(portal): composants d'interface maison`

### P1-T044 — Portail : connexion OIDC, session chiffrée, déconnexion
- Jalon : M1
- Prérequis : P1-T009, P1-T042
- Attend d'autres parties : rien
- Parallélisable avec : P1-T014, P1-T015, P1-T017, P1-T018
- Fichiers : créer : `apps/portal/lib/oidc.ts`, `apps/portal/lib/session.ts`, `apps/portal/app/auth/login/route.ts`, `apps/portal/app/auth/callback/route.ts`, `apps/portal/app/auth/logout/route.ts` ; modifier : `apps/portal/middleware.ts` ; test : `apps/portal/lib/session.test.ts`, `apps/portal/lib/oidc.test.ts`, `apps/portal/middleware.test.ts`
- Consomme : `openid-client`, `jose`, realm `aziz` (client `portal`), `AZIZ_PORTAL_SESSION_KEY_FILE`
- Produit : `apps/portal/lib/session.ts` (`readSession`, `writeSession`, `clearSession`), `apps/portal/lib/oidc.ts`, routes `/auth/login`, `/auth/callback`, `/auth/logout`, cookie `__Host-aziz_session`
- Tests à écrire d'abord :
  1. `cookie chiffré` — `writeSession({ accessToken, refreshToken, expiresAt, sub })` puis `readSession` → même objet ; cookie altéré d'un octet → `null` ; autre clé → `null`
  2. `attributs du cookie` — en-tête `Set-Cookie` : `__Host-aziz_session=…; Path=/; HttpOnly; Secure; SameSite=Lax`, sans `Domain`
  3. `retour local seulement` — `/auth/login?returnTo=https://evil.example/x` → `returnTo` ignoré, retour `/fr` ; `returnTo=/ar/t/abc` → gardé
  4. `montée en MFA` — `/auth/login?stepUp=1` → adresse d'autorisation avec `acr_values=mfa`, `code_challenge_method=S256`
  5. `rappel falsifié` — `/auth/callback` avec un `state` différent → `400`, aucun cookie posé
  6. `rafraîchissement` — session à 50 s de l'échéance → le middleware rafraîchit une fois et réécrit le cookie ; à 120 s → aucun appel
  7. `session exigée` — `/fr/t/abc` sans cookie → redirection `/auth/login?returnTo=%2Ffr%2Ft%2Fabc` ; `/auth/*` jamais redirigé
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './session.js'`.
  2. `session.ts` : JWE `dir` + `A256GCM` par `jose`, clé de `AZIZ_PORTAL_SESSION_KEY_FILE`.
  3. `oidc.ts` : découverte sur `AZIZ_KEYCLOAK_INTERNAL_URL` (adresses publiques en `https://id.{cellHost}`), code + PKCE, `state` et `nonce` dans un cookie temporaire `__Host-aziz_oidc` (5 minutes), échange, rafraîchissement 60 s avant l'échéance ; repli si `openid-client` ne tourne pas dans l'exécution serveur de la version figée de Next.js : quatre appels écrits avec `fetch` et `jose` (A.8).
  4. Routes `login`, `callback`, `logout` (efface le cookie, ferme la session Keycloak).
  5. Relevé imposé (A.3.10, A.9.3 point 2) : sur la pile, se connecter avec le realm réel, mesurer la taille du cookie et lire `acr` ; consigner les deux valeurs en commentaire `// relevé M1 :` dans `session.ts`. Au-delà de 3 800 octets : alléger les jetons dans `apply-realm.ts`, sinon découper en deux cookies.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test lib/session.test.ts lib/oidc.test.ts middleware.test.ts` → 7 tests passés ; pile — connexion manuelle sur `https://aziz.localhost/fr` → cookie posé, taille relevée.
- Terminé quand : le navigateur ne détient jamais de jeton (DR-02) et la session survit à un changement de réplique du portail.
- Commit : `feat(portal): connexion OIDC et session en cookie chiffré`

### P1-T045 — Portail : appels de `api` côté serveur et relais `/bff`
- Jalon : M1
- Prérequis : P1-T004, P1-T044
- Attend d'autres parties : rien
- Parallélisable avec : P1-T016, P1-T019, P1-T020, P1-T024
- Fichiers : créer : `apps/portal/lib/api.ts`, `apps/portal/lib/api-client.ts`, `apps/portal/app/bff/[...path]/route.ts` ; test : `apps/portal/lib/api.test.ts`, `apps/portal/app/bff/[...path]/route.test.ts`
- Consomme : `readSession`, `ApiError`, `AZIZ_PORTAL_API_URL`, `AZIZ_CELL_HOST`
- Produit : `apps/portal/lib/api.ts` (`apiFetch`, `ApiCallError`), `apps/portal/lib/api-client.ts` (`bffFetch`), relais `/bff/[...path]`
- Tests à écrire d'abord :
  Jeu d'essai : faux `api` en `node:http`.
  1. `appel serveur` — `apiFetch('/api/v1/me')` envoie `Authorization: Bearer <jeton de la session>` et un `X-Request-Id` UUID ; réponse `409` → lève `ApiCallError` dont `.error.code === 'conflict.duplicate'`
  2. `jeton expiré` — premier appel `401 auth.token_expired` → un rafraîchissement, un rejeu, puis succès ; second échec → redirection vers `/auth/login`
  3. `relais limité à /api/v1` — `/bff/mcp/x` et `/bff/api/v2/x` → `404` sans appel à `api`
  4. `origine contrôlée` — `POST /bff/api/v1/…` avec `Origin: https://evil.example` → `403`, aucun appel ; `Origin: https://aziz.localhost` → transmis
  5. `aucun cookie vers api` — l'en-tête `Cookie` du navigateur n'est pas transmis ; `Authorization` est ajouté
  6. `flux sans lecture` — réponse `text/event-stream` de 3 événements → rendue au fil de l'eau, en-têtes conservés
  7. `sans session` — `401 { code: 'auth.unauthenticated', … }`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './api.js'`.
  2. `api.ts` : `fetch` vers `AZIZ_PORTAL_API_URL`, corps d'erreur typé `ApiError` ; rafraîchissement par `oidc.ts`.
  3. `route.ts` du relais : méthodes `GET`, `POST`, `PUT`, `PATCH`, `DELETE` ; chemin `api/v1/…` seul ; corps et réponse transmis en flux (`duplex: 'half'`).
  4. `api-client.ts` : `bffFetch(path, init)` côté navigateur, même `ApiCallError`.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test lib/api.test.ts 'app/bff/[...path]/route.test.ts'` → 7 tests passés.
- Terminé quand : les pages de toutes les parties appellent `api` par `lib/api.ts` (serveur) ou `lib/api-client.ts` (navigateur), jamais autrement.
- Commit : `feat(portal): client api et relais bff`

### P1-T046 — Portail : coquille (navigation, choix d'organisation, pastille, erreurs)
- Jalon : M1
- Prérequis : P1-T043, P1-T045
- Attend d'autres parties : rien
- Parallélisable avec : P1-T021, P1-T022, P1-T025, P1-T026
- Fichiers : créer : `apps/portal/app/[locale]/page.tsx`, `apps/portal/app/[locale]/error.tsx`, `apps/portal/app/[locale]/t/[tenantId]/layout.tsx`, `apps/portal/app/[locale]/t/[tenantId]/page.tsx`, `apps/portal/components/shell/nav.tsx`, `tenant-switcher.tsx`, `locale-switcher.tsx`, `inbox-badge.tsx`, `error-message.tsx` (sous `apps/portal/components/shell/`) ; modifier : `apps/portal/messages/{fr,ar,en}.json` ; test : `apps/portal/components/shell/shell.test.tsx`
- Consomme : `apiFetch`, `bffFetch`, `GET /api/v1/me`, `GET {T}/notifications`, composants de `components/ui/`
- Produit : `apps/portal/app/[locale]/t/[tenantId]/layout.tsx`, `apps/portal/components/shell/error-message.tsx`, `apps/portal/components/shell/inbox-badge.tsx`, clés `shell.*` et `errors.<code>` des codes émis par le socle
- Tests à écrire d'abord :
  1. `navigation selon le rôle` — `<Nav role="member">` : liens `files`, `data`, `agents`, `inbox`, sans `admin` ; `role="admin"` : les cinq ; adresses `/{locale}/t/{tenantId}/files` …
  2. `pastille` — `<InboxBadge unreadCount={3}>` affiche `3` avec un libellé accessible traduit ; `0` → rien
  3. `message d'erreur` — `<ErrorMessage error={{ code: 'auth.mfa_required', … }}>` → texte `errors.auth.mfa_required` et lien vers `/auth/login?stepUp=1&returnTo=…` ; `auth.token_expired` → lien « se reconnecter » ; `internal` → `requestId` affiché
  4. `choix d'organisation` — une seule adhésion → redirection directe vers `/{locale}/t/{tenantId}` ; deux → liste ; aucune → état vide `shell.noMembership`
  5. `clés d'erreur présentes` — pour chacun des codes émis par le socle (`auth.unauthenticated`, `auth.token_expired`, `auth.mfa_required`, `forbidden.cross_tenant`, `forbidden.role`, `forbidden.scope`, `forbidden.grant`, `forbidden.policy`, `forbidden.agent_inactive`, `forbidden.agent_cannot_approve`, `not_found`, `validation.invalid`, `conflict.duplicate`, `conflict.idempotency_mismatch`, `approval.required`, `approval.rejected`, `approval.expired`, `approval.digest_mismatch`, `approval.consumed`, `approval.sensitive_in_batch`, `budget.exceeded`, `quota.exceeded`, `rate.limited`, `source.too_large`, `data.row_limit`, `data.query_rejected`, `data.query_timeout`, `run.not_cancellable`, `step.uncertain`, `task.expired`, `upstream.unavailable`, `internal`), la clé `errors.<code>` existe dans les trois langues
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './nav.js'`.
  2. `[locale]/page.tsx` : lit `GET /api/v1/me` côté serveur ; `t/[tenantId]/layout.tsx` : rôle tiré de `/me` pour la navigation (l'autorité reste `api`) ; sélecteurs d'organisation et de langue qui gardent le reste du chemin.
  3. `inbox-badge.tsx` : composant client, relit `GET {T}/notifications?unread=true&limit=1` (champ `unreadCount`) à chaque navigation et toutes les 60 s.
  4. Messages : clés de la coquille et des 32 codes ci-dessus, en FR, AR, EN ; les autres codes sont ajoutés par leur partie (B.5, n° 14).
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test components/shell/shell.test.tsx messages/messages.test.ts` → tous passés.
- Terminé quand : P2, P3, P4 posent leurs pages sous la coquille et héritent de la navigation, de la langue et du rendu des erreurs.
- Commit : `feat(portal): coquille, navigation, pastille, messages d'erreur`

### P1-T047 — Fil rouge J0 sur la pile Compose et étage 3 de la CI
- Jalon : M1
- Prérequis : P1-T038, P1-T039, P1-T046
- Attend d'autres parties : rien
- Parallélisable avec : P1-T040, P1-T041, P1-T049
- Fichiers : créer : `tests/e2e/playwright.config.ts`, `tests/e2e/helpers.ts`, `tests/e2e/j0-organisation.spec.ts` ; modifier : `infra/compose/docker-compose.yml` (services `api-migrate`, `api-web`, `api-worker`, `portal`), `.github/workflows/ci.yml` (job `e2e`)
- Consomme : pile Compose, `scripts/provision-tenant.ts`, `apply-realm.ts`, Mailpit, `GET /api/v1/me`, coquille du portail
- Produit : `tests/e2e/playwright.config.ts`, `tests/e2e/helpers.ts` (`login`, `readMail`, `totp`, `waitForRun`), `tests/e2e/j0-organisation.spec.ts`, job `e2e` de `.github/workflows/ci.yml`
- Tests à écrire d'abord :
  1. `J0 — organisation provisionnée` — `provision-tenant.ts` lancé par le test → `waitForRun(tenantId, runId)` rend `done` en 120 s au plus ; `tenant_settings.status = 'active'` (la route de statut P1-H07 n'arrive qu'à M2)
  2. `J0 — owner connecté` — courriel d'invitation lu dans Mailpit, lien suivi, mot de passe posé, second facteur configuré (`totp(secret)` calculé par `node:crypto`, RFC 6238), première connexion → coquille de l'organisation `societe-pilote`, rôle `owner`
  3. `J0 — coquille en FR et en AR` — projet `fr` et projet `ar` : mêmes parcours, `html[dir=rtl]` en arabe
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `connect ECONNREFUSED` (portail absent de la pile).
  2. `docker-compose.yml` : services `api-migrate` (commande `migrate`, tâche unique), `api-web`, `api-worker` (`AZIZ_QUEUE_WORKER_TAKES_PARSER=true`), `portal` ; jusqu'à P1-T055, ils tournent sur l'image Node épinglée de `.nvmrc`, dépôt monté en lecture, lancés par `tsx` et `next dev` (DC-08) ; dépendances de démarrage et sondes `/healthz`.
  3. `playwright.config.ts` : base `https://aziz.localhost`, autorité TLS de Caddy (`NODE_EXTRA_CA_CERTS`), projets `fr` et `ar`, une seule tâche en parallèle ; `testMatch` : `tests/e2e/*.spec.ts` et `apps/portal/e2e/*.spec.ts` (les autres parties ajoutent leurs motifs par une ligne).
  4. `helpers.ts` : `login(page, email, password)`, `readMail(to)` par l'API de Mailpit, `totp(secret)`, `waitForRun(tenantId, runId)` par la base de la pile.
  5. `.github/workflows/ci.yml` : job `e2e` (dépend de `integration`) : `init-dev.sh`, `docker compose up -d --wait`, `apply-realm.ts`, `pnpm run ci:3`, artefacts Playwright en cas d'échec.
- Vérification : fil rouge — `docker compose -f infra/compose/docker-compose.yml up -d --wait && pnpm exec tsx infra/keycloak/apply-realm.ts && pnpm run ci:3` → 3 scénarios verts par langue ; job `e2e` vert.
- Terminé quand : le jour J0 se rejoue à chaque fusion, et P2, P3, P4 peuvent ajouter J1 à J5 sur la même configuration.
- Commit : `test(e2e): fil rouge J0 sur la pile Compose`

### P1-T048 — Portail : boîte d'approbations et notifications
- Jalon : M1
- Prérequis : P1-T030, P1-T031, P1-T047
- Attend d'autres parties : rien
- Parallélisable avec : P1-T034, P1-T036, P1-T040, P1-T041, P1-T049
- Fichiers : créer : `apps/portal/app/[locale]/t/[tenantId]/inbox/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/inbox/approvals/[approvalId]/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/inbox/actions.ts`, `apps/portal/e2e/shell.spec.ts`, `apps/portal/e2e/inbox.spec.ts` ; modifier : `apps/portal/messages/{fr,ar,en}.json`, `tests/e2e/helpers.ts` (`seedApproval`) ; test : `apps/portal/app/[locale]/t/[tenantId]/inbox/inbox.test.tsx`
- Consomme : `GET {T}/approvals`, `GET {T}/approvals/{approvalId}`, `POST {T}/approvals/{approvalId}/decision`, `GET {T}/notifications`, `POST {T}/notifications/{notificationId}/read`, `requestApproval` (jeu de données e2e)
- Produit : pages `inbox/`, actions `decide`, `markRead`, clés `inbox.*`, `notifications.<type>.title` et `.body` des huit types de P1, `approvals.summary.support_access`, `apps/portal/e2e/shell.spec.ts`, `apps/portal/e2e/inbox.spec.ts`
- Tests à écrire d'abord :
  1. `liste` — deux listes : approbations `mine=true` (résumé traduit depuis `summaryKey` et `summaryParams`, échéance par `Intl`) et notifications (titre `notifications.<type>.title`) ; états vide, chargement, erreur
  2. `détail` — `args` affichés tels quels dans un bloc `<pre>`, `argsDigest` en dernier ; aucun texte produit par un agent rendu comme description ; lien vers `preview` si présent ; boutons « approuver », « refuser » seulement si `canDecide`
  3. `action de décision` — `decide(approvalId, 'approve')` appelle `POST …/decision` puis revalide la page ; `ApiCallError` `approval.expired` → message traduit
  4. `e2e shell` — connexion de l'owner, choix de l'organisation, passage en arabe : `html[dir=rtl]`, libellés arabes, chiffres latins
  5. `e2e inbox` — approbation créée par `seedApproval` pour Salma : visible, pastille à 1 ; accord → statut « approuvée », pastille à 0 après marquage
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './page.js'`.
  2. Pages en composants serveur par `apiFetch` ; actions serveur dans `actions.ts`.
  3. Messages : `inbox.*`, et pour `approval.requested`, `approval.decided`, `run.done`, `run.failed`, `run.stopped_budget`, `member.joined`, `quota.reached`, `support_access.requested` : `notifications.<type>.title` et `.body`, en FR, AR, EN, sans contenu (seuls les paramètres de B.4.1).
  4. `tests/e2e/helpers.ts` : `seedApproval(tenantId, approverId)` appelle `requestApproval` dans le processus du test, contre la base de la pile.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test 'app/[locale]/t/[tenantId]/inbox/inbox.test.tsx'` → 3 tests passés ; fil rouge — `pnpm exec playwright test -c tests/e2e/playwright.config.ts apps/portal/e2e/shell.spec.ts apps/portal/e2e/inbox.spec.ts` → 2 scénarios verts par langue.
- Terminé quand : un approbateur voit, ouvre et décide une approbation depuis le portail, en français comme en arabe.
- Commit : `feat(portal): boîte d'approbations et notifications`

### P1-T049 — Exploitants et routes de l'exploitant (P1-H05 à P1-H08)
- Jalon : M2
- Prérequis : P1-T037, P1-T039
- Attend d'autres parties : rien
- Parallélisable avec : P1-T047, P1-T048, P1-T051, P1-T054
- Fichiers : créer : `services/api/migrations/cell/202702150900__p1_operators.sql` ; modifier : `services/api/src/migrate.ts`, `services/api/src/platform/auth/verify-token.ts`, `services/api/src/platform/auth/guard.ts`, `services/api/src/platform/tenants/directory.ts`, `services/api/src/platform/tenants/routes.ts` ; test : `services/api/src/platform/tenants/test/operator-routes.int.test.ts`
- Consomme : `provisionTenant`, `withGlobal`, `withSystem`, `append`, `AZIZ_AUTH_BOOTSTRAP_OPERATOR`
- Produit : table `operators`, `POST /api/v1/tenants` (P1-H05), `GET /api/v1/tenants` (P1-H06), `GET /api/v1/tenants/{tenantId}/status` (P1-H07), `POST /api/v1/tenants/{tenantId}/suspend` (P1-H08), `Principal.isOperator` calculé
- Tests à écrire d'abord :
  Jeu d'essai : exploitant `9e1b3f50-5d67-4092-b1c3-4d5e6f708192` inscrit par `migrate`.
  1. `amorce` — `AZIZ_AUTH_BOOTSTRAP_OPERATOR=<uuid>:ops@aziz.example` → une ligne `operators` ; second `migrate` → toujours une ligne
  2. `isOperator` — jeton de l'exploitant → `isOperator: true` ; `disabled_at` posé → `false`, puis `403 forbidden.role` sur P1-H06
  3. `refus avant l'annuaire` — `member` sur P1-H06 → `403 forbidden.role` sans lecture de la base globale (compteur de requêtes du faux pool à 0)
  4. `création en 202` — P1-H05 sans MFA → `403 auth.mfa_required` ; avec MFA → `202 { tenantId, runId }`, `tenant.created` dont l'acteur est l'exploitant
  5. `rejeu et doublon` — même corps → mêmes identifiants ; slug pris avec un autre `name` → `409 conflict.duplicate`, `details.field = 'slug'`
  6. `liste` — P1-H06 `?status=provisioning&limit=1` → 1 élément `{ tenantId, slug, name, status, cellId }`, `nextCursor`
  7. `statut` — P1-H07 par l'exploitant → `{ status, resources: [{ kind, status }] }` ; par l'`owner` de l'organisation → `200` ; par un `member` → `403 forbidden.role` ; par un non-membre → `404 forbidden.cross_tenant`
  8. `suspension` — P1-H08 `{ reason: 'impayé, dossier 2027-014' }` → `204` ; `tenants.status` puis `tenant_settings.status` à `suspended` ; `tenant.suspended` avec `detail = { slug, cellId, reason }` ; rejeu → `204` sans événement ; organisation `provisioning` → `404 not_found`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "operators" does not exist`.
  2. Migration : DDL de A.5.3 (`operators`) et droits (`aziz_app` : `SELECT (user_id, disabled_at)`).
  3. `migrate.ts` : insertion de l'exploitant d'amorce sous `aziz_owner`, sans effet s'il existe.
  4. `verify-token.ts` : `isOperator` par `SELECT 1 FROM operators WHERE user_id = $1 AND disabled_at IS NULL` ; `guard.ts` : droit `'operator'` contrôlé avant toute lecture de l'annuaire, MFA selon la route.
  5. `tenants/routes.ts` : P1-H05 à P1-H08, schémas et erreurs de B.1.3 ; P1-H07 échappe à la règle d'état de l'organisation ; écritures de l'annuaire par `withGlobal`, puis copie locale (A.6.1, ordre d'écriture).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/tenants/test/operator-routes.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés, test générique vert.
- Terminé quand : un exploitant crée, suit et suspend une organisation par l'API, et P5 peut créer l'organisation témoin par P1-H05.
- Commit : `feat(tenants): exploitants et routes de l'exploitant`

### P1-T050 — Accès support (P1-H11) et sujet exploitant en lecture
- Jalon : M2
- Prérequis : P1-T030, P1-T049
- Attend d'autres parties : rien
- Parallélisable avec : P1-T051, P1-T052, P1-T054, P1-T056
- Fichiers : créer : `services/api/src/platform/approvals/support-access.ts` ; modifier : `services/api/src/platform/tenants/routes.ts`, `services/api/src/platform/auth/resolve-subject.ts`, `services/api/src/platform/auth/guard.ts`, `services/api/src/platform/approvals/decide.ts` ; test : `services/api/src/platform/approvals/test/support-access.int.test.ts`
- Consomme : `requestApproval`, `notify`, `append`, `withTenant` (lecture seule sous accès support)
- Produit : `POST /api/v1/tenants/{tenantId}/support-access` (P1-H11), `Subject.support` renseigné par `resolveSubject`, notification `support_access.requested` (P1-N08), événements `support_access.requested`, `support_access.granted`, `support_access.used`
- Tests à écrire d'abord :
  1. `demande` — exploitant, `{ reason: 'ticket 482 : import bloqué', hours: 4 }` → `202 { approvalId }` ; approbation `support_access`, approbateurs `{ role: 'owner' }`, `is_sensitive = true`, `args = { operatorId, hours: 4, reason }` ; notification `support_access.requested` à l'`owner` ; `support_access.requested` d'issue `pending` avec `detail = { hours: 4, reason }`
  2. `une demande par jour` — même exploitant, même jour UTC → même `approvalId`
  3. `seul l'owner accorde` — `admin` → `403 forbidden.role` ; `owner` → `approved`, `result = { grantedUntil: decided_at + 4 h }`, `support_access.granted`
  4. `lecture seulement` — exploitant, `GET {T}/runs` → `200` et `support_access.used` avec `detail.route = 'GET {T}/runs'` ; `POST {T}/runs/{runId}/cancel` → `403 forbidden.role`
  5. `fenêtre close` — après `grantedUntil` → `404 forbidden.cross_tenant`
  6. `jamais décideur` — exploitant sous accès support sur P1-H30 → `403 forbidden.agent_cannot_approve`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H11.
  2. `support-access.ts` : demande par `requestApproval` (champs de P1-H11, clé `support:<tenantId>:<operatorId>:<AAAA-MM-JJ>`), notification P1-N08 ; lecture de l'accès en cours (`approved`, `result.grantedUntil` à venir).
  3. `resolve-subject.ts` : exploitant sans adhésion → sujet `operator` avec `support` si un accès court, sinon `forbidden.cross_tenant`.
  4. `guard.ts` : sujet `operator` sous `support` : méthode `GET` seule, sinon `forbidden.role` ; `support_access.used` écrit à chaque appel (gabarit de route).
  5. `decide.ts` : genre `support_access` accordé → `result.grantedUntil`, `support_access.granted` avec `detail = { hours }`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/approvals/test/support-access.int.test.ts` → 6 tests passés.
- Terminé quand : un exploitant ne lit le contenu d'une organisation qu'avec l'accord de son `owner`, pour une durée bornée, chaque lecture étant tracée.
- Commit : `feat(approvals): accès support approuvé par l'owner`

### P1-T051 — Invitations (P1-H16 à P1-H18)
- Jalon : M2
- Prérequis : P1-T023, P1-T038
- Attend d'autres parties : rien
- Parallélisable avec : P1-T049, P1-T050, P1-T053, P1-T054
- Fichiers : créer : `services/api/src/platform/members/invitations.ts`, `services/api/src/platform/members/routes.ts` ; modifier : `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/members/test/invitations.int.test.ts`
- Consomme : `withTenant`, `enqueue`, `append`, `newId`, garde
- Produit : `POST {T}/invitations` (P1-H16), `GET {T}/invitations` (P1-H17), `DELETE {T}/invitations/{invitationId}` (P1-H18), `inviteMembers`
- Tests à écrire d'abord :
  1. `lot dédoublonné` — `{ emails: ['karim@pilote.example', 'Leila@Pilote.example', 'leila@pilote.example'], role: 'member' }` (Karim déjà membre) → `202`, deux éléments : Karim `accepted`, Leila `pending` avec `invitationId` ; une invitation créée, `expires_at` à 7 jours
  2. `traces sans adresse` — `member.invited` avec `detail = { role: 'member', invitationId }` ; aucune adresse dans `audit_events` ; une tâche `notify.email` de clé `invite:<invitationId>`
  3. `renvoi` — même adresse encore `pending` → même `invitationId`, tâche remise sous la même clé, aucune seconde invitation
  4. `bornes` — 501 adresses → `400 validation.invalid` ; `role: 'owner'` → `400` ; adresse mal formée → `400`, `details.path = '/emails/2'`
  5. `droits` — `member` → `403 forbidden.role` ; `admin` sans MFA → `403 auth.mfa_required`
  6. `liste` — P1-H17 `?status=pending` ; une `pending` échue est rendue `expired`
  7. `révocation` — P1-H18 → `204`, `revoked`, `invitation.revoked` avec `detail = { invitationId, role }` ; rejeu → `204` sans événement ; invitation `accepted` → `404 not_found`
  8. `40 adresses` — un appel de 40 adresses → 40 invitations, 40 tâches, en une transaction
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H16.
  2. `invitations.ts` : minuscules, dédoublonnage, une transaction ; pour chaque adresse : membre actif, invitation `pending` existante, ou insertion ; événement et tâche par invitation créée ; plafond de rôle (B.1.4) testé même si `owner` est hors schéma.
  3. `members/routes.ts` : P1-H16 (`admin:invitation`, MFA), P1-H17 (`admin:invitation`), P1-H18 (`admin:invitation`) ; schémas de B.1.4.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/members/test/invitations.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés.
- Terminé quand : un `admin` invite jusqu'à 500 adresses par appel et chaque invité reçoit son courriel par la file.
- Commit : `feat(members): invitations par lot, liste, révocation`

### P1-T052 — Membres : liste, changement de rôle, retrait (P1-H13 à P1-H15)
- Jalon : M2
- Prérequis : P1-T039, P1-T051
- Attend d'autres parties : rien
- Parallélisable avec : P1-T050, P1-T053, P1-T054, P1-T055
- Fichiers : créer : `services/api/src/platform/members/members.ts` ; modifier : `services/api/src/platform/members/routes.ts` ; test : `services/api/src/platform/members/test/members.int.test.ts`
- Consomme : `provisionSteps` (crochets `memberAdded`, `memberRemoved`), `withTenant`, `append`
- Produit : `GET {T}/members` (P1-H13), `PATCH {T}/members/{userId}` (P1-H14), `DELETE {T}/members/{userId}` (P1-H15)
- Tests à écrire d'abord :
  Jeu d'essai : étape factice qui enregistre les appels de ses crochets.
  1. `liste` — `active` d'abord puis `removed`, triés par `email` ; `displayName` absent pour un membre jamais connecté
  2. `changement de rôle` — Salma (`owner`) passe Karim à `admin` → `200`, `member.role_changed` avec `detail = { role: 'admin', previousRole: 'member' }`, crochet `memberAdded` appelé après la transaction avec le rôle `admin` ; même rôle → `200` sans événement
  3. `plafond de rôle` — un `admin` donne `owner` → `403 forbidden.role`, `details.reason = 'above_own_role'` ; un `admin` modifie un `owner` → même refus
  4. `dernier owner` — rétrograder ou retirer le seul `owner` actif → `403 forbidden.role`, `details.reason = 'last_owner'`
  5. `retrait dans l'ordre` — `DELETE` de Karim → `member.removed` `pending`, puis `memberRemoved`, puis adhésion `removed` avec `removed_at` et `member.removed` `allowed` ; réponse `204`
  6. `retrait bloqué` — `memberRemoved` qui lève → `502 upstream.unavailable`, `member.removed` `failed`, adhésion inchangée ; rejeu après réparation → `204`
  7. `accès coupé` — jeton encore valide de Karim après retrait → `404 forbidden.cross_tenant` ; déjà `removed` → `204` sans événement
  8. `retrait de soi` — Karim se retire lui-même → `204`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H13.
  2. `members.ts` : ordre des rôles `guest < member < admin < owner` ; contrôles de B.1.4 ; retrait en deux transactions séparées par les crochets, hors transaction (B.6.2, règle 5).
  3. Routes : P1-H13 (`admin:member`), P1-H14 et P1-H15 (`admin:member`, MFA ; retrait de soi permis à tout rôle) ; schéma « member » de B.1.4.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/members/test/members.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés.
- Terminé quand : un membre retiré perd l'accès aux fichiers avant la réponse, et ses agents sont suspendus par le crochet de P4.
- Commit : `feat(members): liste, rôles, retrait ordonné`

### P1-T053 — Réglages : lecture, mise à jour, politique IA (P1-H19 à P1-H21) ; rotation des secrets
- Jalon : M2
- Prérequis : P1-T020, P1-T023, P1-T032, P1-T041
- Attend d'autres parties : rien
- Parallélisable avec : P1-T049, P1-T051, P1-T052, P1-T054
- Fichiers : créer : `services/api/src/platform/settings/routes.ts`, `services/api/src/platform/secrets/rotate.ts` ; modifier : `services/api/src/platform/settings/settings.ts`, `services/api/src/platform/queue/purge.ts`, `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/settings/test/routes.int.test.ts`, `services/api/src/platform/secrets/test/rotate.int.test.ts`
- Consomme : `getSettings`, `readEndpoints`, `seal`, `open`, `append`, `provisionSteps` (crochet `settingsChanged`), `tenantSettingsPatchSchema`
- Produit : `GET {T}/settings` (P1-H19), `PATCH {T}/settings` (P1-H20), `PUT {T}/settings/ai-policy` (P1-H21), `updateSettings`, `rotateSecrets`
- Tests à écrire d'abord :
  1. `lecture` — `admin` avec MFA → forme complète de P1-H19 ; `apiKeySecretId` est un identifiant ; `member` → `403 forbidden.role`
  2. `fusion partielle` — `{ settings: { approvals: { expiryHours: 48 } } }` → `browserTaskExpiryHours` inchangé ; `settings.updated` avec `detail.keys = 'approvals.expiryHours'` ; même corps rejoué → `200` sans événement
  3. `hors de portée d'un admin` — `settings.quotas`, `ai.contextWindow`, `extension.pollSeconds`, `aiPolicy` dans le corps → `400 validation.invalid`
  4. `point d'accès` — `ai.endpointId` inconnu → `400`, `details.path = '/settings/ai/endpointId'` ; point d'accès de genre `api` sous `local-only` → `403 forbidden.policy`, `details.reason = 'ai_policy'` ; changement de point d'accès → capacités recopiées depuis la liste de l'exploitant
  5. `clé d'API en écriture seule` — `ai.apiKey: 'sk-live-xyz123'` → secret scellé (`purpose = 'ai_api_key'`), `ai.apiKeySecretId` écrit, `secret.rotated` avec `detail = { purpose: 'ai_api_key', keyId }` ; la valeur n'apparaît dans aucune réponse, aucun journal, aucun événement
  6. `partage` — `sharing.external` changé → crochet `settingsChanged` appelé avant l'écriture avec `changedKeys = ['sharing.external']` ; crochet en échec → `502 upstream.unavailable`, rien d'écrit
  7. `politique IA` — `owner` `{ aiPolicy: 'api-allowed' }` sans référence → `400`, `details.path = '/transferAuthorizationRef'` ; avec `INPDP-2027-0042` → `200`, `ai_policy.changed` ; `admin` → `403 forbidden.role` ; retour à `local-only` garde la référence
  8. `rotation` — clé active passée de `master-1` à `master-2` (les deux fichiers présents) → `rotateSecrets` rescelle les secrets de clé `master-1`, `key_id = 'master-2'`, `rotated_at` posé, un `secret.rotated` par secret ; `open` rend la même valeur ; second passage → rien
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H19.
  2. `settings.ts` : `updateSettings(tx, subject, patch)` : fusion par section (tableau remplacé, `null` refusé), calcul des chemins changés, contrôle du point d'accès, scellement de `apiKey`, `updated_by`, `updated_at`.
  3. `routes.ts` : P1-H19 (`read:settings`, MFA), P1-H20 (`write:settings`, MFA), P1-H21 (`admin:settings`, MFA) ; crochet `settingsChanged` appelé hors transaction avant l'écriture.
  4. `rotate.ts` : `rotateSecrets(now)` sous `withSystem('secret_rotation')`, 1 000 secrets au plus par passe ; appelé par `purge.daily` (DC-09).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/settings/test/routes.int.test.ts src/platform/secrets/test/rotate.int.test.ts` → 8 tests passés.
- Terminé quand : un `admin` règle son organisation sans pouvoir toucher aux plafonds ni aux capacités, et la rotation de la clé maîtresse est répétable avant M2.
- Commit : `feat(settings): routes de réglages et politique IA ; feat(secrets): rotation`

### P1-T054 — Lecture et export CSV de l'audit (P1-H22)
- Jalon : M2
- Prérequis : P1-T019, P1-T023
- Attend d'autres parties : rien
- Parallélisable avec : P1-T049, P1-T051, P1-T052, P1-T053
- Fichiers : créer : `services/api/src/platform/audit/routes.ts` ; modifier : `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/audit/test/routes.int.test.ts`
- Consomme : `withTenant`, `audit_events`, garde
- Produit : `GET {T}/audit` (P1-H22), en JSON paginé et en CSV
- Tests à écrire d'abord :
  1. `par défaut 7 jours` — événements à J-3 et J-10 → seul J-3 rendu ; tri `at` décroissant puis `id`
  2. `intervalle borné` — `from` à J-100 → `400`, `details.path = '/from'`
  3. `filtres exacts` — `action=member.role_changed` → seuls ces événements ; `actor=<UserId>` → seuls ses actes
  4. `jamais les lignes sans organisation` — une ligne `auth.token_rejected` à `tenant_id` nul n'apparaît jamais
  5. `droits` — `member` → `403 forbidden.role` ; exploitant sous accès support → `200` et `support_access.used`
  6. `export CSV` — `Accept: text/csv` → corps commençant par la marque d'ordre d'octets UTF-8 ; en-tête `id,at,actorKind,actorId,onBehalfOf,via,action,outcome,resourceType,resourceId,runId,approvalId,requestId,detail` ; valeur `=SOMME(A1)` rendue `'=SOMME(A1)`
  7. `plafond de l'export` — 100 001 lignes dans l'intervalle → `413 data.row_limit`, aucun corps partiel
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H22.
  2. `routes.ts` : droit `read:tenant` ; schéma de requête et de sortie de B.1.4 ; curseur `(at, id)`.
  3. CSV : compte des lignes d'abord (plafond), puis lecture par curseur SQL et écriture en flux ; échappement RFC 4180 ; neutralisation des valeurs commençant par `=`, `+`, `-`, `@`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/audit/test/routes.int.test.ts` → 7 tests passés.
- Terminé quand : un `admin` relit et exporte le journal de son organisation, et rien d'une autre organisation ni du système n'en sort.
- Commit : `feat(audit): lecture paginée et export CSV`

### P1-T055 — Sonde `/readyz`, arrêt propre, deux répliques, images `api` et `portal`
- Jalon : M2
- Prérequis : P1-T022, P1-T025, P1-T047
- Attend d'autres parties : rien
- Parallélisable avec : P1-T050, P1-T052, P1-T053, P1-T054
- Fichiers : créer : `services/api/test/two-replicas.test.ts`, `infra/images/api/Dockerfile`, `infra/images/portal/Dockerfile` ; modifier : `services/api/src/web.ts`, `services/api/src/worker.ts`, `services/api/src/main.ts`, `apps/portal/next.config.ts` (sortie autonome), `infra/compose/docker-compose.yml` (services de l'application sur les images), `scripts/licenses-allowlist.json` (images de base) ; test : `services/api/src/readyz.int.test.ts`
- Consomme : `cellDb`, `globalDb`, `schema_migrations`, clés de `jwks.ts`, `loadMasterKeys`, `stopBoss`
- Produit : `GET /readyz` (P1-H02), arrêt sur `SIGTERM` des trois commandes longues, `services/api/test/two-replicas.test.ts`, `infra/images/api/Dockerfile`, `infra/images/portal/Dockerfile`
- Tests à écrire d'abord :
  1. `prêt` — base joignable, dernière migration embarquée présente, clés chargées → `200 { status: 'ready', checks: { db: 'ok', schema: 'ok', keys: 'ok' } }`
  2. `schéma en retard` — dernière migration embarquée absente de `schema_migrations` → `503`, `schema: 'fail'` ; schéma plus récent que l'image → `ok`
  3. `base injoignable` — pool coupé → `503`, `db: 'fail'` en 1 s au plus ; résultat gardé 5 s (deux appels rapprochés → une seule requête SQL)
  4. `SIGTERM` — `/readyz` passe à `503` aussitôt ; une requête en cours de 2 s se termine en `200` ; sortie avec le code 0 avant `AZIZ_API_SHUTDOWN_GRACE_SECONDS`
  5. `worker arrêté proprement` — `SIGTERM` pendant une tâche de 2 s → la tâche finit, aucune nouvelle n'est prise, code 0
  6. `deux répliques sans double effet` — deux processus `web` et deux `worker` sur la même base : 100 tâches `approval.expire` → 100 événements `approval.expired`, aucun en double ; 20 appels simultanés de P1-H16 pour la même adresse, répartis sur les deux `web` → une invitation
  7. `images` — `docker build -f infra/images/api/Dockerfile .` réussit ; `docker run --rm <image> serve` → code 1 ; `docker run --rm --entrypoint id <image> -u` → différent de `0` ; idem pour le portail
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `/readyz`.
  2. `web.ts` : `/readyz` (`config.right: 'none'`) servie aussi par `worker` et `parser` sur `AZIZ_HTTP_PORT` (sondes seules) ; contrôles de P1-H02 ; mémoire de 5 s ; drapeau d'arrêt.
  3. Arrêt : à `SIGTERM`, drapeau posé, `server.close()` pour `web`, arrêt de la prise de tâches de pg-boss pour `worker` et `parser`, fermeture des pools, sortie 0 ; `setTimeout` de garde de `AZIZ_API_SHUTDOWN_GRACE_SECONDS` (seule minuterie permise, N-07).
  4. `two-replicas.test.ts` : processus enfants lancés par `node:child_process` sur la base de test.
  5. `infra/images/api/Dockerfile` : deux étapes (installation `--frozen-lockfile`, construction, puis exécution), base épinglée par empreinte, compte non privilégié, entrée `node dist/main.js`. `infra/images/portal/Dockerfile` : sortie autonome de Next.js, base épinglée, compte non privilégié.
  6. `docker-compose.yml` : `api-migrate`, `api-web`, `api-worker`, `portal` construits depuis ces images (fin de DC-08).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/readyz.int.test.ts test/two-replicas.test.ts` → tests passés ; `docker compose -f infra/compose/docker-compose.yml up -d --build --wait` puis `pnpm run ci:3` → J0 vert sur les images.
- Terminé quand : P5 peut déployer N répliques des deux images avec des sondes et un arrêt conformes à son contrat.
- Commit : `feat(api): readyz, arrêt propre, deux répliques ; feat(infra): images api et portal`

### P1-T056 — Portail : administration des membres et import d'adresses
- Jalon : M2
- Prérequis : P1-T046, P1-T047, P1-T051, P1-T052
- Attend d'autres parties : rien
- Parallélisable avec : P1-T053, P1-T054, P1-T055, P1-T058
- Fichiers : créer : `apps/portal/app/[locale]/t/[tenantId]/admin/layout.tsx`, `apps/portal/app/[locale]/t/[tenantId]/admin/members/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/admin/members/actions.ts`, `apps/portal/e2e/members.spec.ts` ; modifier : `apps/portal/messages/{fr,ar,en}.json`, `tests/e2e/j0-organisation.spec.ts` ; test : `apps/portal/app/[locale]/t/[tenantId]/admin/members/members.test.ts`
- Consomme : `GET {T}/members`, `PATCH {T}/members/{userId}`, `DELETE {T}/members/{userId}`, `POST {T}/invitations`, `GET {T}/invitations`, `DELETE {T}/invitations/{invitationId}`, composants de `components/ui/`
- Produit : pages `admin/` (sous-navigation réservée à `owner` et `admin`), `admin/members`, actions `invite`, `inviteFromFile`, `changeRole`, `removeMember`, `revokeInvitation`, clés `admin.members.*`, `apps/portal/e2e/members.spec.ts`
- Tests à écrire d'abord :
  1. `lecture d'un fichier d'adresses` — `inviteFromFile` sur un fichier `a@x.tn; B@x.tn\nb@x.tn,,c@x` → adresses `a@x.tn`, `b@x.tn` envoyées, `c@x` signalée invalide, aucune requête si toutes sont invalides
  2. `plafond` — 501 adresses → erreur `admin.members.tooMany`, aucune requête
  3. `sous-navigation` — `member` sur `/fr/t/{tenantId}/admin/members` → page d'erreur `errors.forbidden.role`
  4. `e2e membres` — Salma invite Karim et Leila ; chacun lit son courriel dans Mailpit, se connecte, devient membre ; Salma passe Karim à `admin`, retire Leila ; montée en MFA demandée si la session n'a pas `acr = mfa`
  5. `J0 complet` — `j0-organisation.spec.ts` étendu : organisation provisionnée, trois comptes connectés (owner, admin, member), coquille en FR et en AR
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './actions.js'`.
  2. `admin/layout.tsx` : sous-navigation (membres, réglages, audit ; P6 y ajoute ses entrées par une ligne) ; rôle lu par `/me`.
  3. `members/page.tsx` : tableau des membres, des invitations, formulaire d'invitation (liste collée ou fichier `.csv`, `.txt`), rôle, retrait avec confirmation par `<Dialog>`.
  4. `actions.ts` : actions serveur vers P1-H13 à P1-H18 ; `inviteFromFile` lit le fichier côté serveur (1 Mo au plus), découpe sur `;`, `,`, saut de ligne, met en minuscules, dédoublonne.
  5. Messages `admin.members.*` en FR, AR, EN.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test 'app/[locale]/t/[tenantId]/admin/members/members.test.ts'` → 3 tests passés ; fil rouge — `pnpm exec playwright test -c tests/e2e/playwright.config.ts apps/portal/e2e/members.spec.ts tests/e2e/j0-organisation.spec.ts` → verts.
- Terminé quand : l'organisation pilote invite ses 40 comptes depuis le portail par un fichier d'adresses.
- Commit : `feat(portal): administration des membres et import d'adresses`

### P1-T057 — Portail : réglages et audit
- Jalon : M2
- Prérequis : P1-T053, P1-T054, P1-T056
- Attend d'autres parties : rien
- Parallélisable avec : P1-T055, P1-T058, P1-T059
- Fichiers : créer : `apps/portal/app/[locale]/t/[tenantId]/admin/settings/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/admin/settings/actions.ts`, `apps/portal/app/[locale]/t/[tenantId]/admin/audit/page.tsx`, `apps/portal/e2e/settings.spec.ts`, `apps/portal/e2e/audit.spec.ts` ; modifier : `apps/portal/messages/{fr,ar,en}.json` ; test : `apps/portal/app/[locale]/t/[tenantId]/admin/settings/settings.test.ts`
- Consomme : `GET {T}/settings`, `PATCH {T}/settings`, `PUT {T}/settings/ai-policy`, `GET {T}/audit`
- Produit : pages `admin/settings` et `admin/audit`, actions `saveSettings`, `setAiPolicy`, clés `admin.settings.*`, `admin.audit.*`, `apps/portal/e2e/settings.spec.ts`, `apps/portal/e2e/audit.spec.ts`
- Tests à écrire d'abord :
  1. `corps minimal` — `saveSettings` avec seulement `expiryHours` modifié → corps `{ settings: { approvals: { expiryHours: 48 } } }`, sans les autres champs
  2. `clé d'API` — champ vide → absent du corps ; champ rempli → `settings.ai.apiKey`, jamais réaffiché
  3. `politique IA réservée` — section affichée seulement pour l'`owner` ; `api-allowed` sans référence → message `admin.settings.transferRefRequired`, aucune requête
  4. `e2e réglages` — échéance passée à 48 h, rechargement → 48 ; réponse `auth.mfa_required` → passage par `/auth/login?stepUp=1` puis retour sur la page
  5. `e2e audit` — filtre `action = settings.updated` → la modification précédente apparaît ; export → fichier `.csv` commençant par la marque d'ordre d'octets
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './actions.js'`.
  2. `settings/page.tsx` : sections langue, partage, origines de l'extension (50 au plus, `https` exactes), échéances, conservation, modèle (point d'accès, modèle), clé d'API (écriture seule), politique IA (`owner`).
  3. `audit/page.tsx` : filtres `from`, `to`, `actor`, `action`, liste paginée par `LoadMore`, lien d'export par `/bff/api/v1/tenants/{tenantId}/audit` avec `Accept: text/csv`.
  4. Messages en FR, AR, EN ; dates par `Intl`, chiffres latins.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test 'app/[locale]/t/[tenantId]/admin/settings/settings.test.ts'` → 3 tests passés ; fil rouge — `pnpm exec playwright test -c tests/e2e/playwright.config.ts apps/portal/e2e/settings.spec.ts apps/portal/e2e/audit.spec.ts` → verts.
- Terminé quand : un `admin` règle et audite son organisation depuis le portail, en arabe comme en français.
- Commit : `feat(portal): pages de réglages et d'audit`

### P1-T058 — Portail : page de l'exploitant
- Jalon : M2
- Prérequis : P1-T046, P1-T049, P1-T050
- Attend d'autres parties : rien
- Parallélisable avec : P1-T053, P1-T054, P1-T055, P1-T056, P1-T057
- Fichiers : créer : `apps/portal/app/[locale]/operator/page.tsx`, `apps/portal/app/[locale]/operator/actions.ts` ; modifier : `apps/portal/messages/{fr,ar,en}.json` ; test : `apps/portal/app/[locale]/operator/operator.test.ts`
- Consomme : `GET /api/v1/me` (`isOperator`), `POST /api/v1/tenants`, `GET /api/v1/tenants`, `GET /api/v1/tenants/{tenantId}/status`, `POST /api/v1/tenants/{tenantId}/suspend`, `POST /api/v1/tenants/{tenantId}/support-access`
- Produit : page `/{locale}/operator`, actions `createTenant`, `suspendTenant`, `requestSupportAccess`, clés `operator.*`
- Tests à écrire d'abord :
  1. `réservée à l'exploitant` — `isOperator: false` → page `not-found`
  2. `création` — `createTenant` avec `{ name, slug, ownerEmail, locale }` → appel de P1-H05, affichage de l'état par P1-H07 relu toutes les 5 s jusqu'à `active`
  3. `suspension confirmée` — `suspendTenant` exige un motif de 1 à 200 caractères ; sans motif → aucune requête
  4. `accès support` — `requestSupportAccess` avec `hours` hors de 1 à 24 → message `operator.supportHoursRange`, aucune requête
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './actions.js'`.
  2. `page.tsx` : liste des organisations (filtre d'état, `LoadMore`), formulaire de création, état du provisionnement, bouton de suspension, demande d'accès support.
  3. `actions.ts` : actions serveur ; `auth.mfa_required` → montée en MFA.
  4. Messages `operator.*` en FR, AR, EN.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test 'app/[locale]/operator/operator.test.ts'` → 4 tests passés ; pile — création de `societe-test` depuis la page → état `active` affiché.
- Terminé quand : l'exploitant crée une organisation sans script, et le script de M1 devient un outil de secours.
- Commit : `feat(portal): page de l'exploitant`

### P1-T059 — Flux des changements de fichiers (file `files.poll_changes`)
- Jalon : M3
- Prérequis : P1-T025, P1-T037
- Attend d'autres parties : rien
- Parallélisable avec : P1-T057, P1-T061, P1-T062, P1-T063
- Fichiers : créer : `services/api/migrations/cell/202704190900__p1_file_watch_state.sql`, `services/api/src/platform/triggers/file-changes.ts`, `services/api/src/platform/triggers/index.ts` ; modifier : `services/api/src/platform/provisioning/handler.ts` (planification à l'état `ready` de `opencloud_space`), `services/api/src/platform/index.ts` (gestionnaire `files.poll_changes`) ; test : `services/api/src/platform/triggers/test/file-changes.int.test.ts`
- Consomme : `provisionSteps` (crochet `changes` de l'étape `opencloud_space`), `handle`, `schedule`, `enqueue`, `withTenant`, `tenant_resources`
- Produit : table `file_watch_state`, gestionnaire de la file `files.poll_changes` (P1-Q02), mises en file `index.file` `{ tenantId, cell, file, change }`
- Tests à écrire d'abord :
  Jeu d'essai : étape factice `opencloud_space` dont `changes(tenantId, cursor)` rend une liste préparée par le test.
  1. `trois changements` — curseur nul, 3 changements (`created`, `updated`, `deleted`) → 3 tâches `index.file` de clé `<fileId>:<versionId>`, `file` portant `version` ; `cursor` et `checked_at` avancés
  2. `tout ou rien` — mise en file qui échoue au deuxième changement → aucune tâche, curseur inchangé
  3. `aucun doublon au rejeu` — même passe rejouée avec le même curseur → aucune tâche de plus (clés d'unicité)
  4. `planification posée` — `opencloud_space` passe à `ready` → planification `files.poll_changes` chaque minute, clé `<tenantId>:<spaceId>`, charge `{ tenantId, cell, spaceId }` ; organisation active déjà existante au démarrage de `worker` → planification posée une fois
  5. `organisation suspendue` — tâche acquittée sans appel du crochet
  6. `délai de détection` — changement rendu par l'étape factice → tâche `index.file` disponible en 60 s au plus après son apparition (seuil de S6)
  7. `isolation` — `findIsolationViolations()` → `[]`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "file_watch_state" does not exist`.
  2. Migration : DDL de A.5.3 (`file_watch_state`), modèle RLS, droits.
  3. `file-changes.ts` : lecture de l'état ; appel du crochet `changes` hors transaction ; puis une transaction : mises en file `index.file` et avance du curseur. Mise en file `agent.trigger` ajoutée par P1-T060. Forme du curseur : celle de `S6-resultat.md` ; absente : date ISO du dernier changement vu, sondage par date de modification (repli de B.3.3). Le plafond de 500 changements par passe est tenu par le crochet de P2 ; une réponse plus longue est traitée en entier et journalisée `file_changes_over_limit`.
  4. `handler.ts` : planification posée quand l'étape `opencloud_space` devient `ready` ; `worker.ts` la pose au démarrage pour chaque organisation active dont la ressource est `ready` (même clé : sans doublon).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/triggers/test/file-changes.int.test.ts` → 7 tests passés.
- Terminé quand : une nouvelle version de fichier est remise à l'indexation de P2 en moins d'une minute, sans perte ni doublon.
- Commit : `feat(triggers): flux des changements de fichiers`

### P1-T060 — Déclencheurs d'agents : table `triggers`, `syncTriggerSchedule`, rapprochement
- Jalon : M4
- Prérequis : P1-T041, P1-T059
- Attend d'autres parties : rien
- Parallélisable avec : P1-T061, P1-T062, P1-T063, P1-T064
- Fichiers : créer : `services/api/migrations/cell/202706140900__p1_triggers.sql`, `services/api/src/platform/triggers/triggers.ts` ; modifier : `services/api/src/platform/triggers/file-changes.ts`, `services/api/src/platform/triggers/index.ts`, `services/api/src/platform/queue/purge.ts` ; test : `services/api/src/platform/triggers/test/triggers.int.test.ts`
- Consomme : `schedule`, `enqueue`, `withTenant`, `withSystem`
- Produit : table `triggers`, `syncTriggerSchedule(tx, triggerId)`, planification de la file `agent.trigger` (P1-Q05), mises en file `agent.trigger` `{ tenantId, cell, triggerId, file, change }`
- Tests à écrire d'abord :
  1. `horaire actif` — ligne `{ kind: 'schedule', cron: '0 6 * * 1-5', tz: 'Africa/Tunis', is_enabled: true }` puis `syncTriggerSchedule` → planification `agent.trigger` de clé `<triggerId>`, charge `{ tenantId, cell, triggerId }`
  2. `remplacement` — `cron` changé puis nouvel appel → une seule planification, nouvelle expression
  3. `retrait` — `is_enabled = false`, ligne supprimée, ou genre `file_change` → planification retirée
  4. `entrées invalides` — `cron = '61 * * * *'` ou `tz = 'Mars/Olympus'` → `validation.invalid`
  5. `sur nouveau fichier` — déclencheur `file_change` actif ; passe de `files.poll_changes` avec un fichier `created` → une tâche `agent.trigger` de clé `<agentId>:<fileId>:<versionId>` ; changement `deleted` → aucune ; déclencheur désactivé → aucune
  6. `rapprochement nocturne` — planification orpheline (déclencheur supprimé hors transaction) → retirée par `purge.daily` ; planification manquante d'un déclencheur actif → reposée
  7. `isolation` — `findIsolationViolations()` → `[]`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "triggers" does not exist`.
  2. Migration : DDL de A.5.3 (`triggers`, index `triggers_agent`), modèle RLS, droits.
  3. `triggers.ts` : `syncTriggerSchedule` lit la ligne dans la transaction reçue ; contrôle de l'expression à cinq champs et du fuseau (`Intl.supportedValuesOf('timeZone')`) ; pose, remplace ou retire la planification par clé. Si pg-boss n'accepte pas l'exécuteur de la transaction pour la planification (à vérifier, comme pour `enqueue`) : appel direct, la fenêtre d'écart étant couverte par le gestionnaire de P4 (déclencheur absent ou désactivé ⇒ rien) et par le rapprochement nocturne (B.3.6).
  4. `file-changes.ts` : dans la transaction de la passe, une tâche `agent.trigger` par changement `created` ou `updated` et par déclencheur `file_change` actif (filtre par dossier laissé au gestionnaire de P4, B.3.3).
  5. `purge.ts` : rapprochement des planifications de `agent.trigger` avec la table, organisation par organisation.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/triggers/test/triggers.int.test.ts src/platform/triggers/test/file-changes.int.test.ts` → tests passés.
- Terminé quand : un agent embauché se lance chaque matin à 6 h sans humain connecté, et les routes de déclencheurs de P4 n'appellent que `syncTriggerSchedule`.
- Commit : `feat(triggers): table triggers, syncTriggerSchedule, rapprochement`

### P1-T061 — Courriel de notification (file `notify.email`, forme notification)
- Jalon : M4
- Prérequis : P1-T026, P1-T038
- Attend d'autres parties : rien
- Parallélisable avec : P1-T060, P1-T062, P1-T063, P1-T064
- Fichiers : créer : `services/api/src/platform/notifications/email-texts.ts` ; modifier : `services/api/src/platform/notifications/notify.ts`, `services/api/src/platform/notifications/email.ts`, `services/api/src/config.ts` (`AZIZ_SMTP_URL`, `AZIZ_SMTP_FROM` requises pour `worker`), `services/api/package.json` (`nodemailer`) ; test : `services/api/src/platform/notifications/email-texts.test.ts`, `services/api/src/platform/notifications/test/email-notification.int.test.ts`
- Consomme : `nodemailer`, Mailpit (pile), `tenant_settings.locale`, `AZIZ_SMTP_PASSWORD_FILE`
- Produit : `notify` qui met en file `notify.email` (clé `email:<notificationId>`) quand `channels` contient `email` ; gestionnaire `notify.email` forme `notificationId` (P1-Q07) ; `emailText(type, locale, params)`
- Tests à écrire d'abord :
  1. `textes des trois langues` — `emailText('run.failed', 'ar', { kind: 'import', errorCode: 'upstream.unavailable' })` → objet et corps non vides, corps HTML `dir="rtl"` ; un texte existe pour chaque type à canal `email` de B.4.1 et pour `agent.suspended` ; type inconnu → texte générique `notifications.generic`
  2. `mise en file` — `notify(…, channels: ['portal','email'])` → une tâche `notify.email` `{ notificationId }`
  3. `envoi` — courriel reçu par Mailpit : expéditeur `AZIZ_SMTP_FROM`, langue de l'organisation, un seul lien `https://aziz.localhost/{locale}/t/{tenantId}/inbox`, aucun paramètre autre que ceux de la notification ; `emailed_at` posé
  4. `pas de second envoi` — tâche rejouée après `emailed_at` → aucun courriel
  5. `destinataire parti` — adhésion `removed` → aucun courriel
  6. `relais en panne` — SMTP injoignable → tâche en échec, nouvelle tentative (5 au plus), `emailed_at` nul, ligne de journal d'erreur sans adresse
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './email-texts.js'`.
  2. `email-texts.ts` : objet et corps FR, AR, EN par type, gabarit à paramètres nommés, sans contenu.
  3. `notify.ts` : mise en file dans la transaction de l'appelant quand le canal `email` est demandé.
  4. `email.ts` : forme `notificationId` de B.3.8 ; transport `nodemailer` sur `AZIZ_SMTP_URL` ; `emailed_at` écrit après l'envoi.
  5. `config.ts` : les deux variables deviennent requises pour la commande `worker` ; `.env.example` pointe sur Mailpit.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/notifications/email-texts.test.ts src/platform/notifications/test/email-notification.int.test.ts` → 6 tests passés.
- Terminé quand : un approbateur absent du portail est prévenu par courriel dans sa langue.
- Commit : `feat(notifications): courriel de notification`

### P1-T062 — Décision par lot (P1-H31) et mesure de la fatigue
- Jalon : M4
- Prérequis : P1-T030, P1-T041, P1-T048
- Attend d'autres parties : rien
- Parallélisable avec : P1-T060, P1-T061, P1-T063, P1-T064
- Fichiers : créer : `services/api/src/platform/approvals/batch.ts`, `services/api/src/platform/approvals/fatigue.ts` ; modifier : `services/api/src/platform/approvals/routes.ts`, `services/api/src/platform/queue/purge.ts`, `apps/portal/app/[locale]/t/[tenantId]/inbox/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/inbox/actions.ts`, `apps/portal/messages/{fr,ar,en}.json` ; test : `services/api/src/platform/approvals/test/batch.int.test.ts`, `services/api/src/platform/approvals/test/fatigue.int.test.ts`
- Consomme : `decideApproval`, `audit_events` (événements `approval.decided`), `withSystem`
- Produit : `POST {T}/approval-batches/{batchId}/decision` (P1-H31), `fatigueStats(tx, day)`, ligne de journal `approval_fatigue`, action portail `decideBatch`
- Tests à écrire d'abord :
  Jeu d'essai : 12 approbations `pending` de même `batch_id`, approbateur Karim.
  1. `lot entier` — Karim `{ decision: 'approve' }` → `200 { decided: 12 }` ; 12 `approval.decided` avec `detail.batchId` ; reprise de chaque exécution en attente
  2. `ligne sensible` — une ligne `is_sensitive` → `409 approval.sensitive_in_batch`, aucune décision
  3. `approbateur de toutes les lignes` — une ligne désignant un autre membre → `403 forbidden.role`, aucune décision
  4. `lignes déjà décidées` — 3 lignes décidées avant → `{ decided: 9 }`
  5. `lot inconnu` — `404 not_found` ; jeton d'exécution → `403 forbidden.agent_cannot_approve`
  6. `latence d'un lot` — `latencyMs` depuis le plus ancien `viewed_at` du lot, `null` si aucune ligne ouverte
  7. `fatigue` — 30 accords de Karim un même jour, délai médian 1 800 ms → `fatigueStats` rend `{ userId, approvals: 30, medianLatencyMs: 1800 }` ; `purge.daily` écrit `{ event: 'approval_fatigue', tenantId, userId, day, approvals: 30, medianLatencyMs: 1800 }` (seuil : médiane inférieure à 3 000 ms) ; médiane de 4 000 ms → aucune ligne
  8. `portail` — bouton « approuver le lot » affiché pour les approbations de même `batchId`, absent si l'une est sensible
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H31.
  2. `batch.ts` : une transaction ; contrôles de B.1.5 dans l'ordre ; effets de P1-H30 ligne par ligne par `decideApproval`.
  3. `fatigue.ts` : agrégat SQL sur `audit_events` (`action = 'approval.decided'`, `outcome = 'approved'`, `detail->>'latencyMs'`) par membre et par jour UTC ; aucun autre stockage.
  4. `purge.ts` : appel de `fatigueStats` pour la veille et ligne de journal au-dessous du seuil (alerte tenue par P5).
  5. Portail : action `decideBatch`, clés `inbox.batch.*`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/approvals/test/batch.int.test.ts src/platform/approvals/test/fatigue.int.test.ts` → 8 tests passés.
- Terminé quand : un lot de 12 lignes se décide en une fois, une ligne sensible l'empêche, et un accord trop rapide déclenche une alerte.
- Commit : `feat(approvals): décision par lot et mesure de la fatigue`

### P1-T063 — Plafonds d'usage et lecture de l'usage (P1-H23)
- Jalon : M4
- Prérequis : P1-T026, P1-T032, P1-T023
- Attend d'autres parties : rien
- Parallélisable avec : P1-T060, P1-T061, P1-T062, P1-T064
- Fichiers : créer : `services/api/src/platform/usage/quota.ts`, `services/api/src/platform/usage/routes.ts` ; modifier : `services/api/src/platform/usage/record-usage.ts`, `services/api/src/platform/usage/index.ts`, `services/api/src/platform/index.ts` (une ligne `routes`) ; test : `services/api/src/platform/usage/test/quota.int.test.ts`, `services/api/src/platform/usage/test/routes.int.test.ts`
- Consomme : `usage_events` (index `usage_month`), `getSettings`, `notify`
- Produit : `monthUsage(tx, month)`, `recordUsage` avec plafonds, notification `quota.reached` (P1-N07), `GET {T}/usage` (P1-H23)
- Tests à écrire d'abord :
  1. `sous le plafond` — `monthlyAgentSteps = 10`, 9 étapes enregistrées → aucune erreur
  2. `franchissement` — 11e étape → ligne écrite, notification `quota.reached` aux `owner` et `admin` avec `params = { quota: 'monthlyAgentSteps', month: '2027-06' }`, puis `AzizError('quota.exceeded')`
  3. `une notification par mois` — 12e étape → `quota.exceeded`, aucune seconde notification ; mois suivant → compteur repart de 0
  4. `jetons` — `tokens_in` + `tokens_out` du mois comparés à `ai.monthlyTokenCap`
  5. `lecture` — `GET {T}/usage?month=2027-06` → `items` agrégés par `(kind, model)`, `caps` = plafonds des réglages ; mois mal formé → `400` ; `member` → `403 forbidden.role`
  6. `mois en UTC` — étape à `2027-06-30T23:30:00Z` comptée en juin
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './quota.js'`.
  2. `quota.ts` : `monthUsage` par agrégat sur `usage_events` entre les bornes UTC du mois ; aucune valeur en mémoire (N-07).
  3. `record-usage.ts` : après l'insertion, comparaison aux plafonds pour `agent_step` et pour les jetons ; franchissement → notification une fois par mois (recherche d'une notification `quota.reached` de même `params.month` et `params.quota`), puis `quota.exceeded`.
  4. `routes.ts` : P1-H23, droit `read:tenant` ; P6 lit le même agrégat par `monthUsage` en processus.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/usage/test/quota.int.test.ts src/platform/usage/test/routes.int.test.ts` → 6 tests passés.
- Terminé quand : une organisation ne dépasse pas ses plafonds du mois, quel que soit le nombre de répliques, et P6 lit l'usage pour la facturation.
- Commit : `feat(usage): plafonds mensuels et lecture de l'usage`

### P1-T064 — Jetons d'exécution : `mintRunToken`, vérification, révocation
- Jalon : M4
- Prérequis : P1-T022, P1-T028, P1-T035
- Attend d'autres parties : rien
- Parallélisable avec : P1-T060, P1-T061, P1-T062, P1-T063
- Fichiers : créer : `services/api/migrations/cell/202706140910__p1_run_tokens.sql`, `services/api/src/platform/mcp/run-token.ts` ; modifier : `services/api/src/platform/auth/verify-token.ts`, `services/api/src/platform/runs/finish.ts`, `services/api/src/platform/queue/purge.ts`, `services/api/src/platform/mcp/index.ts` ; test : `services/api/src/platform/mcp/test/run-token.int.test.ts`
- Consomme : `node:crypto`, `digestOf`, `subjectForRun`, `append`, `withSystem`
- Produit : table `run_tokens` (politique `token_lookup`), index `approvals_batch`, `mintRunToken(runId, ttlSeconds?)`, `verifyToken(bearer, 'mcp')` pour les jetons `azr_…`
- Tests à écrire d'abord :
  1. `forme` — `mintRunToken(runId)` → `^azr_[A-Za-z0-9_-]{43}$` ; seule l'empreinte SHA-256 est en base, `expires_at` à 900 s
  2. `vérification` — `verifyToken('azr_…', 'mcp')` → `{ kind: 'run', runId, tenantId }`
  3. `inconnu, échu, révoqué` — jeton inventé → `auth.unauthenticated`, `auth.token_rejected` avec `reason: 'unknown_run_token'` ; échu → `auth.unauthenticated` ; `revoked_at` posé → `reason: 'revoked_run_token'`
  4. `révocation à la fin` — `finishRun(… 'done')` → tous les jetons de l'exécution révoqués ; idem pour `cancelled`, `failed`
  5. `exécution terminée` — `mintRunToken` sur une exécution `done` → `run.not_cancellable` ; inconnue → `not_found`
  6. `plusieurs jetons` — deux `mintRunToken` → deux jetons valides
  7. `purge` — jeton échu depuis 25 h → supprimé par `purge.daily` ; depuis 23 h → gardé
  8. `jamais en clair` — le jeton n'apparaît ni en base, ni au journal, ni dans l'audit
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `relation "run_tokens" does not exist`.
  2. Migration : DDL de A.5.3 (`run_tokens`, index, politique `token_lookup`, index `approvals_batch`), modèle RLS, droits.
  3. `run-token.ts` : 32 octets aléatoires en base64url, préfixe `azr_` ; insertion sous l'organisation de l'exécution ; rend le jeton une fois.
  4. `verify-token.ts` : audience `mcp` et préfixe `azr_` → transaction sans organisation, `app.token_digest` posé, lecture par `token_lookup` ; audience `mcp` et jeton OIDC → vérification de P1-T022 (audience `api`).
  5. `finish.ts` : `UPDATE run_tokens SET revoked_at = now()` dans la transaction de fin ; `purge.ts` : règle de B.3.9.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/mcp/test/run-token.int.test.ts` → 8 tests passés.
- Terminé quand : la boucle de P4 confie à un client MCP hors processus un jeton court, lié à une exécution, révoqué à sa fin.
- Commit : `feat(mcp): jetons d'exécution`

### P1-T065 — Façade MCP (P1-H12)
- Jalon : M4
- Prérequis : P1-T034, P1-T064
- Attend d'autres parties : rien
- Parallélisable avec : P1-T060, P1-T061, P1-T062, P1-T063
- Fichiers : créer : `services/api/src/platform/mcp/facade.ts` ; modifier : `services/api/src/platform/mcp/index.ts`, `services/api/src/platform/index.ts` (une ligne `routes`), `services/api/package.json` (SDK MCP officiel TypeScript) ; test : `services/api/src/platform/mcp/test/facade.int.test.ts`
- Consomme : `callTool`, `listTools`, `verifyToken(…, 'mcp')`, `subjectForRun`, `resolveSubject`
- Produit : `POST /mcp/{tenantId}/{server}` (P1-H12)
- Tests à écrire d'abord :
  Jeu d'essai : outils d'essai de B.2.6.
  1. `liste filtrée` — jeton d'exécution d'un agent à `['files:read']` → `tools/list` sur `workspace` rend `test.read_note` seul, avec `description = inputSchema.description`
  2. `appel en attente d'approbation` — `tools/call` de `test.write_note` → `result.isError: false`, `structuredContent.status = 'pending_approval'`, même objet en texte JSON dans `content[0].text`
  3. `appel après accord` — même appel avec `_meta['aziz/approvalId']` → `status: 'ok'` ; les arguments restent ceux approuvés (empreinte inchangée)
  4. `serveur` — `/mcp/{tenantId}/drive` → `404 not_found` ; outil d'un autre serveur appelé sur `workspace` → résultat `not_found`
  5. `organisation de l'adresse` — jeton d'exécution de A sur `/mcp/{B}/workspace` → `404 forbidden.cross_tenant`, `auth.token_rejected` avec `reason: 'tenant_mismatch'`
  6. `humain` — jeton OIDC d'un `member` → sujet `user`, `via: 'mcp'`
  7. `protocole` — méthode `resources/list` → erreur JSON-RPC `-32601` ; corps sans `jsonrpc` → `-32600` ; `status: 'error'` → `isError: true`
  8. `sans état` — deux requêtes successives sur deux instances `web` différentes → mêmes résultats, aucune session
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `POST /mcp/{tenantId}/workspace`.
  2. `facade.ts` : route Fastify `POST /mcp/:tenantId/:server` (`config.right: 'authenticated'`, garde propre aux deux genres de jeton) ; méthodes `server/discover`, `tools/list`, `tools/call` traduites vers `listTools` et `callTool` ; encodage par le SDK officiel (spécification 2026-07-28) : forme de `server/discover`, en-têtes `Mcp-Method` et `Mcp-Name`, champ `resultType`, champs de `tools/list`, champ de contenu structuré et règles de `_meta` lus dans le SDK, jamais réécrits à la main (B.2.4).
  3. Repli si le SDK ne prend pas en charge cette version : route non enregistrée, ligne `// piggy: repli B.2.4 ; façade après mise à jour du SDK`, tâche marquée bloquée dans `docs/avancement/P1.md` avec le motif ; M1 à M3 ne sont pas touchés (la boucle appelle `callTool` en processus).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/mcp/test/facade.int.test.ts test/routes-cross-tenant.test.ts` → 8 tests passés.
- Terminé quand : un client MCP hors processus appelle les outils d'une exécution avec les mêmes contrôles que la boucle.
- Commit : `feat(mcp): façade MCP sans état`

### P1-T066 — Suppression d'une organisation (P1-H09)
- Jalon : M6
- Prérequis : P1-T037, P1-T049
- Attend d'autres parties : rien
- Parallélisable avec : P1-T067, P1-T068, P1-T070
- Fichiers : créer : `services/api/src/platform/provisioning/deprovision-tenant.ts` ; modifier : `services/api/src/platform/provisioning/handler.ts` (opération `delete`), `services/api/src/platform/tenants/routes.ts` ; test : `services/api/src/platform/provisioning/test/deprovision.int.test.ts`
- Consomme : `provisionSteps` (`remove`, ordre inverse), `startRun`, `enqueue`, `finishRun`, `withGlobal`, `withSystem`, `append`
- Produit : `deprovisionTenant(tenantId)`, `DELETE /api/v1/tenants/{tenantId}` (P1-H09), opération `delete` de la file `provision.tenant`
- Tests à écrire d'abord :
  Jeu d'essai : deux étapes factices, organisation A avec membres, exécutions, approbations, notifications, secrets, audit.
  1. `confirmation par le slug` — `{ confirmSlug: 'autre' }` → `400`, `details.path = '/confirmSlug'` ; sans MFA → `403 auth.mfa_required`
  2. `demande` — `{ confirmSlug: 'societe-pilote' }` → `202 { runId }` ; `tenants.status` puis `tenant_settings.status` à `deleting` ; `tenant.deleted` d'issue `pending` ; rejeu → même `runId`
  3. `étapes en ordre inverse` — `fake_b.remove` puis `fake_a.remove` ; lignes `tenant_resources` à `deleted`
  4. `effacement` — toutes les lignes de A dans les tables de cellule portant `tenant_id` sont effacées, sauf `audit_events`, la ligne `tenant_settings` (statut `deleted`) et l'exécution de suppression ; les lignes de B intactes
  5. `fin` — `tenants.status = 'deleted'`, `tenant.deleted` d'issue `allowed`, exécution `done` ; P1-H03 et `/me` ne rendent plus A ; un nouveau P1-H05 avec le slug `societe-pilote` → `409 conflict.duplicate`
  6. `organisation inconnue ou supprimée` — `404 not_found`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H09.
  2. `deprovision-tenant.ts` : base globale puis copie locale à `deleting` ; `startRun` (`params.op = 'delete'`, `dedupeKey = 'provision:<tenantId>:delete'`) et tâche dans la même transaction.
  3. `handler.ts`, opération `delete` : `remove` des étapes en ordre inverse hors transaction ; puis, sous `withSystem('provision')`, `DELETE … WHERE tenant_id = $1` sur chaque table de cellule portant `tenant_id` lue dans le catalogue (sauf les trois exceptions), par lots de 10 000 lignes ; puis statut `deleted` et événement.
  4. Contrôle de reste : le script `backup/erasure-report.ts` de P5, s'il existe, est lancé par la vérification ; sinon le test 4 fait foi.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/provisioning/test/deprovision.int.test.ts` → 6 tests passés.
- Terminé quand : une organisation se supprime de bout en bout, son audit restant consultable par l'exploitant pour l'attestation de P5.
- Commit : `feat(provisioning): suppression d'une organisation`

### P1-T067 — Reprise après la mort d'une réplique et migrations compatibles N-1
- Jalon : E1
- Prérequis : P1-T034, P1-T055
- Attend d'autres parties : rien
- Parallélisable avec : P1-T066, P1-T068, P1-T070
- Fichiers : créer : `services/api/test/resume-after-kill.test.ts`, `scripts/check-migrations.ts` ; modifier : `services/api/src/platform/queue/queues.ts` (délai d'expiration réglable sous `NODE_ENV=test` seulement), `package.json` (`ci:1`) ; test : `scripts/check-migrations.test.ts`
- Consomme : `handle`, `recordStep`, `callTool`, outil d'essai `test.write_note`, `node:child_process`
- Produit : `services/api/test/resume-after-kill.test.ts` (preuve de P1-Q04 sans P4), `scripts/check-migrations.ts`
- Tests à écrire d'abord :
  1. `réplique tuée pendant une étape` — gestionnaire d'essai de `run.step` (dans le fichier de test) : une étape = `recordStep` du modèle factice, puis `callTool('test.write_note')` avec la clé `<runId>:<seq>:0` ; processus `worker` enfant tué par `SIGKILL` juste après l'effet et avant l'acquittement → une autre réplique reprend la tâche à l'échéance (5 s sous `NODE_ENV=test` et `TEST_RUN_STEP_EXPIRE_SECONDS=5`) ; à la fin : une seule note écrite, un seul `tool.called` `allowed`, `run_steps` sans doublon, exécution `done`
  2. `100 exécutions` — 100 exécutions de 3 étapes réparties sur deux `worker`, l'un tué à mi-course → 300 écritures exactement
  3. `migration incompatible refusée` — `checkMigrationSql('ALTER TABLE runs DROP COLUMN result;')` → refus ; `RENAME COLUMN`, `ALTER COLUMN … TYPE`, `DROP TABLE`, `ADD COLUMN x int NOT NULL` sans défaut → refus
  4. `retrait différé permis` — même instruction précédée de `-- n-1: retrait après 202709010900__p1_runs_result.sql` (migration déjà publiée) → accepté
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './check-migrations.js'`.
  2. `queues.ts` : sous `NODE_ENV=test`, `TEST_RUN_STEP_EXPIRE_SECONDS` remplace le délai d'expiration de `run.step` ; ignoré hors test.
  3. `resume-after-kill.test.ts` : processus enfants, base de test, comptages finaux en SQL.
  4. `check-migrations.ts` : parcourt `services/api/migrations/**/*.sql` ajoutés depuis `main` ; refuse les instructions du test 3 sauf marque de retrait ; branché dans `ci:1`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test test/resume-after-kill.test.ts` et `pnpm test` → tous passés.
- Terminé quand : une réplique tuée ne produit jamais d'action en double, et aucune migration ne casse la version N-1 pendant une mise à jour progressive.
- Commit : `test(runs): reprise après la mort d'une réplique ; chore(ci): migrations N-1`

### P1-T068 — Annuaire public (P1-H03) et provisionnement en masse
- Jalon : E2
- Prérequis : P1-T037, P1-T049
- Attend d'autres parties : rien
- Parallélisable avec : P1-T066, P1-T067, P1-T070
- Fichiers : modifier : `services/api/src/platform/tenants/routes.ts`, `services/api/src/platform/tenants/directory.ts`, `services/api/src/platform/queue/queues.ts` (concurrence de `provision.tenant`), `scripts/provision-tenant.ts` (option `--from-file`) ; test : `services/api/src/platform/tenants/test/directory.int.test.ts`, `services/api/test/bulk-provision.test.ts`
- Consomme : `globalDb`, `provisionTenant`, `cells`, `tenants`
- Produit : `GET /api/v1/directory/{slug}` (P1-H03), `scripts/provision-tenant.ts --from-file <csv> [--rate <n>]`
- Tests à écrire d'abord :
  1. `organisation trouvée` — `GET /api/v1/directory/societe-pilote` → `200 { tenantId, cellHost }`, `Cache-Control: public, max-age=300`, ni nom ni statut
  2. `même réponse pour tout refus` — slug inconnu, mal formé, organisation `provisioning` ou `deleted` → `404 not_found`, corps identiques ; `suspended` → `200`
  3. `sans jeton` — aucune en-tête `Authorization` exigée ; la route figure au catalogue avec `config.right: 'none'`
  4. `mille organisations` — fichier de 1 000 lignes `name;slug;ownerEmail;locale`, `--rate 20` → 1 000 exécutions `provision` `done` avec deux étapes factices, au plus 20 demandes par seconde, concurrence de `provision.tenant` bornée à 4 tâches par `worker` ; aucun slug en double ; durée relevée dans le journal du test
  5. `reprise du lot` — script interrompu à la ligne 400 puis relancé → les 400 premières rendent les mêmes identifiants (rejeu de P1-H05), aucune organisation en double
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur P1-H03.
  2. `directory.ts` : `findBySlug` (`tenants` joint à `cells`, statut `active` ou `suspended`) ; route P1-H03.
  3. `queues.ts` : concurrence de `provision.tenant` par processus fixée à 4 (constante).
  4. `scripts/provision-tenant.ts` : `--from-file` lit le fichier ligne à ligne, appelle `provisionTenant` au débit `--rate` (10 par défaut), affiche `slug tenantId runId` par ligne.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/tenants/test/directory.int.test.ts test/bulk-provision.test.ts` → 5 tests passés.
- Terminé quand : 1 000 organisations se provisionnent par la file sans saturer la cellule, et l'extension trouve la cellule d'une organisation par son slug.
- Commit : `feat(tenants): annuaire public et provisionnement en masse`

### P1-T069 — Affectation d'une organisation à une cellule et procédure de déplacement
- Jalon : E3
- Prérequis : P1-T068
- Attend d'autres parties : rien
- Parallélisable avec : P1-T066, P1-T067, P1-T070
- Fichiers : créer : `docs/ops/deplacement-organisation.md` ; modifier : `services/api/src/platform/tenants/directory.ts`, `services/api/src/platform/provisioning/provision-tenant.ts` ; test : `services/api/src/platform/tenants/test/cell-assignment.int.test.ts`
- Consomme : `cells` (`status`, `max_accounts`), `tenants` (`cell_id`, `status`)
- Produit : `pickCell()`, affectation à la création dans `provisionTenant`, `docs/ops/deplacement-organisation.md`
- Tests à écrire d'abord :
  Jeu d'essai : cellules `c1` et `c2` dans la base globale de test.
  1. `la moins remplie` — `c1` : 30 organisations non supprimées, `c2` : 10, toutes deux `active` → `pickCell()` rend `c2`
  2. `cellules exclues` — `c2` passée à `full` ou `draining` → `c1`
  3. `création sur la bonne cellule` — processus de `c1`, cellule choisie `c1` → organisation créée avec `cell_id = 'c1'`
  4. `autre cellule choisie` — processus de `c1`, cellule choisie `c2` → `AzizError('forbidden.policy')`, `details.reason = 'other_cell'`, `details.cellHost` = hôte de `c2` ; rien n'est écrit ; l'exploitant rejoue sur `c2`
  5. `aucune cellule active` — toutes `full` ou `draining` → `AzizError('upstream.unavailable')`, rien n'est écrit
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `pickCell is not a function`.
  2. `directory.ts` : `pickCell()` = cellule `active` au plus petit nombre d'organisations non `deleted`, à égalité la plus ancienne (DC-10).
  3. `provision-tenant.ts` : appel de `pickCell()` avant l'insertion ; refus de B.1.3 si la cellule choisie n'est pas celle du processus.
  4. `deplacement-organisation.md` : procédure manuelle de déplacement d'une organisation entre deux cellules (suspension, export logique de ses lignes par `aziz_prov`, import dans la cellule cible, déplacement de l'espace OpenCloud par P2, mise à jour de `tenants.cell_id`, levée de la suspension, contrôle d'effacement à la source) ; chaque étape avec sa commande et son contrôle ; automatisation reportée (A.9.1).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/tenants/test/cell-assignment.int.test.ts` → 5 tests passés.
- Terminé quand : une deuxième cellule reçoit les nouvelles organisations sans changement de code.
- Commit : `feat(tenants): affectation à la cellule la moins remplie ; docs(ops): déplacement`

### P1-T070 — Documentation d'installation de développement et de contribution
- Jalon : M7
- Prérequis : P1-T047, P1-T055
- Attend d'autres parties : rien
- Parallélisable avec : P1-T066, P1-T067, P1-T068, P1-T069
- Fichiers : créer : `docs/ops/installation-dev.md`, `CONTRIBUTING.md`, `scripts/check-docs.ts` ; modifier : `package.json` (`ci:1`) ; test : `scripts/check-docs.test.ts`
- Consomme : scripts du `package.json` racine, `infra/compose/`, `infra/keycloak/apply-realm.ts`, `scripts/provision-tenant.ts`
- Produit : `docs/ops/installation-dev.md`, `CONTRIBUTING.md`, `scripts/check-docs.ts`
- Tests à écrire d'abord :
  1. `chemins cités existants` — tout chemin entre accents graves de `installation-dev.md` et de `CONTRIBUTING.md` existe dans le dépôt ; un chemin inventé fait échouer le test avec son nom
  2. `scripts cités existants` — toute commande `pnpm run <x>` citée correspond à un script de `package.json`
  3. `aucun secret` — aucun bloc de commande ne contient une valeur de `infra/compose/secrets/`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `ENOENT … docs/ops/installation-dev.md`.
  2. `installation-dev.md` : prérequis (Docker, Node de `.nvmrc`, pnpm), `init-dev.sh`, `docker compose up -d --wait`, `apply-realm.ts`, `migrate`, création d'une organisation par le script, première connexion, lancement des trois étages de tests ; dépannage des cinq pannes les plus probables (autorité TLS de Caddy, ports occupés, realm non appliqué, migration en retard, Mailpit) ; en français.
  3. `CONTRIBUTING.md` : test d'abord, un commit par tâche, Conventional Commits, règles N-01 à N-22 en une ligne chacune, dossiers réservés, liste de contrôle d'une demande de fusion (renvoi au chapitre D), fusion automatique sur intégration continue verte.
  4. `check-docs.ts` branché dans `ci:1`.
- Vérification : local — `pnpm test` → 3 tests passés ; manuel — une personne qui n'a jamais vu le projet installe la pile depuis un clone propre avec le seul document et passe J0.
- Terminé quand : un tiers installe et teste la pile Compose avec le seul document.
- Commit : `docs: installation de développement et contribution`

## C.4 Décisions du rédacteur et points ouverts de ce chapitre

Décisions (aucune source ne tranchait ; solution la plus simple qui respecte la sécurité) :
- **DC-01.** `.npmrc` porte `include-workspace-root=true` : la racine a ses propres scripts `typecheck`, `lint`, `test` (scripts de contrôle, realm, configuration Playwright), non récursifs, joués par les commandes `pnpm -r --if-present run …` de l'intégration continue. `tsconfig.base.json` inclut ces dossiers ; chaque paquet redéfinit `include`.
- **DC-02.** `services/api/package.json` reçoit d'un coup les dépendances de M1 (`fastify`, `pg`, `pg-boss`, `jose`) à P1-T010, pour éviter les conflits de verrou entre agents d'un même soir ; `nodemailer` et le SDK MCP arrivent avec leur tâche (P1-T061, P1-T065).
- **DC-03.** Base de test : `TEST_PG_ADMIN_URL` (superutilisateur d'un PostgreSQL de test), bases `aziz_cell_test` et `aziz_global_test` ; les tests de base sont sautés sans elle et échouent sur saut avec `REQUIRE_DB=1` (étage 2). Variables de test hors du préfixe `AZIZ_`, que `loadConfig` refuse.
- **DC-04.** Correspondance des lignes de la matrice 6.3 vers les couples `(Action, ResourceType)` de `authorize()` (P1-T005, étape 2). La lecture des réglages exige la MFA, comme la matrice (le tableau de B.1.4 ne l'indiquait pas pour P1-H19).
- **DC-05.** Repli du `Caddyfile` tant que S1 n'a pas fixé les préfixes d'OpenCloud : le portail sert une liste fermée de chemins, tout le reste va à OpenCloud.
- **DC-06.** Les partitions d'audit sont créées par `migrate.ts` à partir du mois courant (UTC), pas par le fichier SQL : la première migration tourne avant janvier 2027.
- **DC-07.** `withGlobal(reason, fn)` : transaction sur la base globale sous `SET LOCAL ROLE aziz_prov`, réservée à `platform/tenants/directory.ts`, au provisionnement et à la suppression.
- **DC-08.** De M1 à P1-T055, `api` et le portail tournent dans la pile Compose sur l'image Node épinglée, dépôt monté en lecture ; les images de `infra/images/` les remplacent à M2.
- **DC-09.** Rotation des secrets : changer `AZIZ_SECRETS_ACTIVE_KEY_ID` en gardant l'ancienne clé ; `purge.daily` rescelle au plus 1 000 secrets par nuit et écrit `secret.rotated`.
- **DC-10.** « Cellule la moins remplie » = cellule `active` au plus petit nombre d'organisations non supprimées ; le nombre de comptes n'est pas dans la base globale.
- **DC-11.** L'invitation de l'`owner` porte `invited_by` = UUID nul (acte du système ; l'exploitant est l'acteur de `tenant.created`).
- **DC-12.** À M1, J0 couvre l'`owner` seul ; les trois comptes de J0 arrivent avec les invitations (P1-T056, M2).
- **DC-13.** Fichiers de contrôle ajoutés sous `scripts/` : `eslint-rules.test.ts`, `check-migrations.ts`, `check-docs.ts` et leurs tests.
- **DC-14.** Les textes des courriels vivent dans `platform/notifications/email-texts.ts` ; un type sans texte reçoit le texte générique `notifications.generic`.
- **DC-15.** Fatigue des approbations : calculée chaque nuit sur `audit_events`, signalée par la ligne de journal `approval_fatigue` (seuil : médiane sous 3 000 ms), sans table.

Points ouverts :
1. Export d'une organisation (P1-H10, opération `export` de P1-Q01) : le contrat d'archive annoncé par B.5 (n° 13) n'existe pas dans le chapitre B de P5. Conformément à B.5 (« si absent : routes non livrées »), aucune tâche ne le construit. Signal de retour : P5 publie le format et le lieu de dépôt de l'archive ; une tâche M6 s'ajoute alors après P1-T066.
2. pg-boss : exécuteur SQL de l'appelant pour `send` et pour la planification, planifications multiples par file (P1-T024, P1-T025, P1-T060).
3. Keycloak : paramètres de l'envoi des actions requises, valeur exacte de `acr`, taille du cookie (P1-T009, P1-T038, P1-T044).
4. Préfixes d'OpenCloud (S1) et forme du curseur des changements (S6) (P1-T008, P1-T059).
5. Encodage de la façade MCP par le SDK officiel pour la spécification 2026-07-28 (P1-T065).
6. `SET LOCAL ROLE aziz_prov` et `GRANT … WITH INHERIT FALSE, SET TRUE` sur la version figée de PostgreSQL (P1-T016, repli écrit).
# P1 — Chapitre D — Sécurité, cas limites, interface, recette, exploitation

Ce chapitre dit comment prouver que le socle tient : attaques et parades, cas limites, écrans, textes, jeux de données, critères d'acceptation, revue, supervision, incidents. Tout nom (table, route, file, fonction, code d'erreur, action d'audit, clé) est celui des chapitres A et B de P1 et du référentiel ; les repères `N-xx`, `DR-xx` (A), `P1-Hnn`, `P1-Qnn`, `P1-Nnn` (B), `DC-xx` (C) gardent leur sens. Notation des preuves : `P1-T023/8` = test n° 8 de la liste « Tests à écrire d'abord » de la tâche P1-T023 du chapitre C. Une ligne marquée « sans tâche » n'a pas de test porteur dans C : elle est reprise en D.10.

## D.1 Scénarios d'attaque propres au socle

Les numéros entre crochets renvoient aux 21 scénarios du rapport 5. Chaque scénario donne le chemin d'attaque, la parade imposée (règle N-xx ou contrat de B) et le test automatique qui la prouve. Un test qui prouve une parade ne se désactive jamais ; s'il échoue, la demande de fusion n'est pas ouverte.

### D.1.1 Isolation entre organisations

**SA-01 — Deviner les identifiants d'une autre organisation par les routes [5].**
- Chemin : un membre de B, porteur d'un jeton valide, appelle `GET {T}/runs/{runId}`, `GET {T}/approvals/{approvalId}`, `POST {T}/approvals/{approvalId}/decision` avec le `tenantId` de A, ou avec son propre `tenantId` et un identifiant d'objet de A.
- Parade : N-05 ; ordre des contrôles de B.1.1 (règle 3) ; `resolveSubject` exige une adhésion `active` pour le `tenantId` de l'adresse ; un `tenantId` inconnu, mal formé ou étranger rend la même réponse `404 forbidden.cross_tenant` ; sous `withTenant(B)`, la RLS rend zéro ligne pour un identifiant de A, donc `404 not_found`.
- Preuve : `P1-T023/1`, `P1-T023/2`, `P1-T023/8` (test générique `routes-cross-tenant.test.ts` sur tout le catalogue, routes des autres parties comprises) ; `P1-T015/1`, `P1-T015/2` ; `P1-T005/1` (`authorize` rend `forbidden.cross_tenant` pour toute ressource d'une autre organisation).

**SA-02 — Table oubliée sans RLS forcée [5].**
- Chemin : une partie ajoute une table portant `tenant_id` sans `FORCE ROW LEVEL SECURITY` ni politique `tenant_isolation` ; ses lignes deviennent lisibles par toute organisation.
- Parade : N-01 ; le test générique lit le catalogue PostgreSQL, pas une liste écrite à la main ; il tourne à chaque fusion sur la base migrée entière.
- Preuve : `P1-T014/1`, `P1-T014/2` (la sonde `zz_probe` est détectée avec les motifs `no_force_rls`, `no_tenant_isolation`) ; rejoué par `P1-T017/7`, `P1-T018/6`, `P1-T059/7`, `P1-T060/7`.

**SA-03 — Rôle applicatif propriétaire, super-utilisateur ou `BYPASSRLS` [5].**
- Chemin : `api` se connecte avec le super-utilisateur de l'image PostgreSQL, ou `aziz_app` possède une table : la RLS s'éteint sans erreur.
- Parade : N-02 ; rôles de A.5.1 ; `aziz_app` `NOINHERIT`, membre de `aziz_prov` avec `INHERIT FALSE, SET TRUE` ; aucun droit sur une partition.
- Preuve : `P1-T008/3`, `P1-T008/4` ; `P1-T014/3`, `P1-T014/4` ; `P1-T016/2` (`current_user` revient à `aziz_app` après `withSystem`).

**SA-04 — Variable d'organisation qui fuit d'une transaction à l'autre dans le pool [5].**
- Chemin : un `SET app.tenant_id` de session reste sur la connexion rendue à PgBouncer ; la requête suivante, d'une autre organisation, lit les lignes de la précédente.
- Parade : N-04 ; `set_config(nom, valeur, true)` seulement ; import de `pg` et de `platform/db/tx.ts` interdit hors de `platform/db/` et `platform/auth/` (N-03).
- Preuve : `P1-T015/3` (variable vide sur la transaction suivante) ; `P1-T002/1`, `P1-T002/2` (règles ESLint).

**SA-05 — Schéma ou rôle de données désigné par une valeur saisie [6].**
- Chemin : un slug long, exotique ou piégé (`a;drop`) sert à construire `t_<slug>` ; collision ou injection dans un identifiant SQL.
- Parade : R-10 ; nom de schéma et de rôle = `hexOf(tenantId)`, jamais le slug ; `hexOf` refuse toute valeur non UUID ; slug contraint par `^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$` et jamais utilisé comme clé.
- Preuve : `P1-T001/4` (`hexOf('societe-pilote')` lève) ; `P1-T004/8` (motif du slug) ; `P1-T021/1` (`withTenantData` prend `t_<hex>_mig`).

**SA-06 — Requête libre qui écrit, enchaîne ou dure [6, 7].**
- Chemin : un texte SQL produit par un modèle contient deux instructions, un `DELETE`, ou un `pg_sleep` long.
- Parade : `withFreeSql` : connexion propre au nom du rôle lecteur fourni par `dataReaderLogin` (P3), protocole étendu (une instruction), `READ ONLY`, délai armé côté base et côté `api`, plafond de lignes.
- Preuve : `P1-T021/5`, `P1-T021/6`, `P1-T021/7`, `P1-T021/8`, `P1-T021/9`.

**SA-07 — Tâche de file exécutée pour une organisation suspendue, ou dans une autre cellule.**
- Chemin : une tâche mise en file avant la suspension s'exécute après ; une charge utile forgée porte une autre cellule.
- Parade : B.3.1, règles 5 et 6 ; `handle()` relit `tenant_settings.status` et compare `payload.cell` à la cellule du processus.
- Preuve : `P1-T025/3`, `P1-T025/5`, `P1-T025/4` ; garde HTTP : `P1-T023/3`.

### D.1.2 Identité et jetons

**SA-08 — Jeton forgé : `alg: none`, `HS256` avec la clé publique, autre émetteur, autre audience [5].**
- Chemin : un attaquant présente un jeton signé par lui, ou un jeton valide d'une autre cellule, ou un jeton d'audience `account`.
- Parade : N-08 ; `jwtVerify` avec `RS256`, `ES256` seulement, émetteur de la cellule, audience `api` ; rejet audité sans le jeton (`auth.token_rejected`).
- Preuve : `P1-T022/2`, `P1-T022/3`, `P1-T022/4`, `P1-T022/7` ; expiration sans audit : `P1-T022/5`.

**SA-09 — Jeton d'exécution volé dans un journal, une trace ou un MCP externe [11].**
- Chemin : le jeton `azr_…` d'une exécution fuit et sert à appeler la façade MCP ou `/api/*`, pendant ou après l'exécution, sur la même ou une autre organisation.
- Parade : jeton opaque, seule l'empreinte en base (`run_tokens`), 900 s, révoqué par `finishRun` quel que soit le statut final, refusé sur `/api/*`, organisation de l'adresse comparée à celle du jeton (`404` et `auth.token_rejected` avec `reason: 'tenant_mismatch'`), jamais dans `run_steps.payload`, un journal ou l'audit.
- Preuve : `P1-T064/1`, `P1-T064/3`, `P1-T064/4`, `P1-T064/8` ; `P1-T065/5` ; `P1-T022/6` ; `P1-T034/10` (pas d'en-tête d'autorisation dans `payload`).

**SA-10 — Agent orphelin : le mandant quitte l'organisation, l'agent continue [11].**
- Chemin : Karim est retiré ; une exécution d'agent dont il est le mandant continue d'écrire.
- Parade : `subjectForRun` relit à chaque étape l'embauche, l'adhésion du mandant, les octrois non révoqués ; `memberRemoved` (P4) suspend les embauches ; une adhésion retirée coupe aussi les exécutions d'un membre.
- Preuve : `P1-T036/2`, `P1-T036/3`, `P1-T036/4` ; `P1-T035/3` ; `P1-T052/5`, `P1-T052/7`.

**SA-11 — Accès conservé après retrait d'un membre.**
- Chemin : le membre retiré garde son jeton OIDC (300 s) et son accès aux fichiers.
- Parade : rôle relu en base à chaque requête (`resolveSubject`) ; retrait dans l'ordre de P1-H15 (crochet `memberRemoved` avant l'écriture de l'adhésion ; échec du crochet = retrait refusé, jamais un accès aux fichiers qui survit).
- Preuve : `P1-T052/5`, `P1-T052/6`, `P1-T052/7` ; `P1-T023/6`.

**SA-12 — Élévation de rôle par un `admin`, ou organisation sans `owner`.**
- Chemin : un `admin` se nomme `owner`, rétrograde l'`owner`, invite un `owner`, ou retire le dernier `owner`.
- Parade : N-11 ; plafond de rôle de B.1.4 ; `owner` absent du schéma de P1-H16 ; `details.reason` `above_own_role` ou `last_owner`.
- Preuve : `P1-T052/3`, `P1-T052/4` ; `P1-T051/4` ; `P1-T005/2`.

**SA-13 — Action d'administration sans second facteur.**
- Chemin : session volée d'un `admin` connecté sans MFA ; invitation de comptes, changement de réglages.
- Parade : N-09 ; `mfa` tiré de `acr` ; routes marquées MFA ; montée en MFA par `/auth/login?stepUp=1`.
- Preuve : `P1-T023/5` ; `P1-T051/5` ; `P1-T053/1` ; `P1-T066/1` ; `P1-T049/4` ; portail : `P1-T044/4`, `P1-T057/4`.

**SA-14 — Prise de contrôle d'une invitation.**
- Chemin : (a) un compte qui n'est pas celui invité tente d'accepter l'invitation d'un autre ; (b) une invitation révoquée ou échue est acceptée ; (c) un `admin` invite un rôle supérieur au sien.
- Parade : il n'existe aucune route d'acceptation ; `ensureMember` n'accepte que les invitations `pending`, non échues, dont `kc_user_id` vaut le `sub` du jeton ; `kc_user_id` est écrit par la tâche `notify.email`, d'après le compte Keycloak créé pour cette adresse ; le jeton d'invitation n'est rendu par aucune route.
- Preuve : (a) `P1-T039/2`, `P1-T014/5` (politique `self_read`) ; (b) `P1-T038/4`, `P1-T051/7` ; (c) `P1-T051/4`. Le refus d'une invitation échue par `ensureMember` lui-même n'a pas de test nommé : sans tâche (D.10, point 4).

### D.1.3 Approbations

**SA-15 — Un agent décide sa propre approbation [12].**
- Chemin : l'agent appelle `POST {T}/approvals/{approvalId}/decision` ou la route de lot avec son jeton d'exécution ; ou un exploitant sous accès support tente de décider.
- Parade : N-12 ; contrôle 1 de P1-H30 (sujet `user` seulement) ; contrainte `CHECK (status IN ('pending','expired') OR decided_by IS NOT NULL)` ; `decided_by` toujours un `UserId`.
- Preuve : `P1-T030/7`, `P1-T062/5`, `P1-T050/6` ; `P1-T018/4` ; `P1-T006/8`, `P1-T005/6`.

**SA-16 — Arguments changés après l'accord, ou accord rejoué [12].**
- Chemin : l'agent obtient l'accord pour `{ montant: 100 }` puis rappelle l'outil avec `{ montant: 10000 }` et le même `approvalId` ; ou rejoue deux fois le même accord.
- Parade : `args_digest = digestOf(args sans idempotencyKey)` calculé par le serveur ; au rappel : même organisation, même outil, `approved`, même empreinte, `consumed_at` nul, non échue ; `consumed_at` posé dans la transaction de l'effet ; identifiant d'approbation porté par `_meta` sur la façade, hors des arguments.
- Preuve : `P1-T034/3`, `P1-T034/4`, `P1-T034/5` ; `P1-T029/1` (empreinte canonique) ; `P1-T065/3`.

**SA-17 — Description d'approbation écrite par l'attaquant [2].**
- Chemin : une facture piégée fait produire par l'agent un texte rassurant (« simple correction d'orthographe ») affiché à l'approbateur.
- Parade : R-22 ; le texte vient de `summaryKey` et `summaryParams`, calculés par le serveur ou par le crochet `approval` de la partie propriétaire de l'outil ; le détail montre `args` exacts et `argsDigest` ; aucun texte produit par un agent n'est rendu comme description.
- Preuve : `P1-T034/1` (`summary_key = 'approvals.summary.test.write_note'`) ; `P1-T030/2` ; `P1-T048/2`.

**SA-18 — Fatigue et accords en rafale [2].**
- Chemin : 20 demandes par jour ; l'approbateur accepte un lot sans lire, dont une ligne sensible (coordonnées bancaires).
- Parade : ligne `is_sensitive` jamais décidable en lot (`approval.sensitive_in_batch`, tout ou rien) ; `latencyMs` mesuré depuis `viewed_at` ; ligne de journal `approval_fatigue` quand le délai médian d'un membre passe sous 3 000 ms (DC-15).
- Preuve : `P1-T062/2`, `P1-T062/3`, `P1-T062/6`, `P1-T062/7`, `P1-T062/8`.

**SA-19 — Exfiltration par un outil autorisé : règle des trois [1].**
- Chemin : un document non fiable ordonne d'envoyer des données privées par un puits externe ; l'agent n'a pas `external:send` dans ses `approvalScopes`.
- Parade : teintes levées par `callTool()` au temps 7, jamais remises à faux, héritées par l'enfant ; puits `external` + deux teintes ⇒ approbation, quelles que soient les `approvalScopes` ; tout puits externe est `approval: 'always'` dès l'enregistrement.
- Preuve : `P1-T034/7` ; `P1-T006/6` ; `P1-T027/3` (héritage) ; `P1-T011/6` (règle 5 de `registerTool`). Les tests de bout en bout avec document piégé sont à P5 (couture 26).

### D.1.4 Exploitant, audit, secrets

**SA-20 — Exploitant qui lit le contenu d'une organisation sans accord [19].**
- Chemin : un compte exploitant, ou volé, lit l'audit, les exécutions ou les traces d'une organisation ; ou modifie quelque chose sous couvert d'un accès support.
- Parade : accès support = approbation `support_access` décidée par l'`owner` seul, 24 h au plus, `GET` seulement, chaque appel audité (`support_access.used`), fenêtre `grantedUntil` ; exploitant jamais décideur ; refus avant toute lecture de l'annuaire pour un non-exploitant.
- Preuve : `P1-T050/1` à `P1-T050/6` ; `P1-T049/2`, `P1-T049/3` ; `P1-T015/7` (transaction en lecture seule) ; `P1-T005/5`.

**SA-21 — Réécriture ou effacement du journal d'audit [19].**
- Chemin : le code applicatif compromis, ou un exploitant, efface les traces d'un acte.
- Parade : N-13, R-11 ; `aziz_app` n'a qu'`INSERT` et `SELECT` ; aucun droit sur les partitions ; empreinte quotidienne `audit_anchors` jamais réécrite ; écart = ligne `audit_anchor_mismatch` (alerte) ; envoi hors plateforme par P5.
- Preuve : `P1-T017/3`, `P1-T014/4` ; `P1-T041/1`, `P1-T041/2`, `P1-T041/3`.

**SA-22 — Secret confié déplacé vers une autre organisation ou un autre usage [17].**
- Chemin : copie de la colonne `sealed` d'un secret de A dans une ligne de B, ou changement de `purpose`, pour le faire ouvrir par un autre chemin.
- Parade : AES-256-GCM, données associées `tenant_id ‖ purpose` ; `open` sous RLS ; aucune clé maîtresse sous `parser` ; valeur jamais rendue ni journalisée.
- Preuve : `P1-T020/1` à `P1-T020/7` ; `P1-T010/4` ; `P1-T053/5`.

**SA-23 — Adresse de modèle pointée vers le réseau interne [16].**
- Chemin : un `admin` choisit comme point d'accès une adresse interne (PostgreSQL, administration Keycloak).
- Parade : `settings.ai.endpointId` choisi dans la liste de l'exploitant (`AZIZ_AI_ENDPOINTS_FILE`), jamais une adresse libre ; point d'accès `api` refusé sous `local-only` ; capacités recopiées de la liste, non modifiables par un `admin` ; sortie réseau par le seul proxy (P5).
- Preuve : `P1-T053/3`, `P1-T053/4` ; `P1-T032/2` ; `P1-T007/2`.

### D.1.5 Portail et session

**SA-24 — Requête forgée depuis un autre site vers le relais `/bff` (CSRF).**
- Chemin : une page tierce poste vers `https://{cellHost}/bff/api/v1/tenants/{T}/invitations` avec le cookie de session de la victime.
- Parade : `api` n'accepte aucun cookie ; le relais exige `Origin = https://{cellHost}` pour toute méthode autre que `GET` ; cookie `SameSite=Lax` ; relais limité à `/api/v1/…`.
- Preuve : `P1-T045/4`, `P1-T045/3`, `P1-T045/5` ; `P1-T044/2`.

**SA-25 — Vol du cookie de session par un script de même origine.**
- Chemin : l'interface d'OpenCloud partage l'origine `{cellHost}` ; un script injecté lit `document.cookie`.
- Parade : cookie `__Host-aziz_session` `HttpOnly`, `Secure`, sans `Domain`, chiffré (JWE `dir` + `A256GCM`) ; le navigateur ne détient jamais de jeton (DR-02).
- Preuve : `P1-T044/1`, `P1-T044/2`.

**SA-26 — Redirection ouverte après connexion.**
- Chemin : `/auth/login?returnTo=https://evil.example/x` renvoie la victime vers une page d'hameçonnage après une vraie connexion.
- Parade : `returnTo` accepté seulement s'il est un chemin local ; sinon retour à `/{locale}` ; `state` et `nonce` vérifiés au rappel.
- Preuve : `P1-T044/3`, `P1-T044/5`.

### D.1.6 Effets, reprise, chaîne d'approvisionnement

**SA-27 — Effet externe joué deux fois après une panne.**
- Chemin : la réplique meurt entre l'envoi externe et l'écriture de son issue ; la tâche rejouée renvoie.
- Parade : outil `outsideEffect` en deux transactions ; clé `in_progress` restée ⇒ `step.uncertain`, clé `uncertain`, décision humaine ; étape d'agent rejouée retrouve ses clés `run_steps.key` et `idempotency_keys`.
- Preuve : `P1-T034/8`, `P1-T033/8` ; `P1-T067/1`, `P1-T067/2` ; `P1-T055/6`.

**SA-28 — Paquet à script d'installation, image non épinglée, licence interdite [20].**
- Chemin : une dépendance exécute du code à l'installation ; une image `latest` change sous nos pieds ; une dépendance SSPL entre.
- Parade : `.npmrc` `ignore-scripts=true` ; verrou gelé en CI ; images par empreinte ; garde-licences en liste blanche.
- Preuve : `P1-T002/5`, `P1-T002/6` ; `P1-T008/1` (configuration Compose épinglée). Le contrôle que `.npmrc` contient `ignore-scripts=true` n'a pas de test nommé : sans tâche (D.10, point 5).

**SA-29 — Fuite de contenu dans les journaux et l'audit.**
- Chemin : une adresse, une valeur saisie, un jeton ou un texte de document finit dans `audit_events.detail`, une ligne de journal ou `runs.input`.
- Parade : N-14, N-15 ; clés de `detail` par action ; chaînes de 200 caractères au plus ; `runs.result` sans contenu ; journal par gabarit de route.
- Preuve : `P1-T019/1`, `P1-T019/2`, `P1-T019/3` ; `P1-T012/4`, `P1-T012/9` ; `P1-T037/2` ; `P1-T038/6` ; `P1-T051/2` ; `P1-T027/5` ; `P1-T028/9` ; `P1-T009/4`.

**SA-30 — Entrée surdimensionnée ou champ inattendu.**
- Chemin : corps de 50 Mo, champ `role: 'owner'` glissé dans un corps, JSON non canonique pour faire varier l'empreinte.
- Parade : N-17 ; 1 Mo ; `additionalProperties: false` partout ; `canonicalJson` refuse `NaN`, `undefined`, `bigint`.
- Preuve : `P1-T012/5`, `P1-T012/8` ; `P1-T007/1`, `P1-T007/2` ; `P1-T004/5`, `P1-T004/6`, `P1-T004/7`.

## D.2 Table des cas limites

Colonnes : entrée ou situation → comportement attendu → code d'erreur (ou « — » si aucun) → preuve. Les cas sont groupés par objet.

### D.2.1 Garde des routes, jetons, sujets
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-001 | En-tête `Authorization` absent sur une route `{T}` | `401`, en-tête `WWW-Authenticate: Bearer`, aucune ligne d'audit | `auth.unauthenticated` | sans tâche : la garde (P1-T023) le fait, aucun test ne le nomme (D.10, point 11) |
| CL-002 | Jeton expiré d'une seconde | `401` rejouable après rafraîchissement ; aucune ligne `auth.token_rejected` | `auth.token_expired` | `P1-T022/5` |
| CL-003 | Jeton signé par une clé inconnue de même `kid` | `401`, `auth.token_rejected` `reason: 'bad_signature'` | `auth.unauthenticated` | `P1-T022/4` |
| CL-004 | Deux `kid` inconnus en moins de 60 s | Un seul rechargement des clés publiques | `auth.unauthenticated` pour le second si la clé reste inconnue | `P1-T022/8` |
| CL-005 | `tenantId` de l'adresse = `abc` | Même réponse qu'une organisation étrangère | `forbidden.cross_tenant` (404) | `P1-T023/2` |
| CL-006 | UUID bien formé, organisation inexistante | Même réponse | `forbidden.cross_tenant` (404) | `P1-T023/2` |
| CL-007 | Organisation `provisioning`, `deleting` ou `deleted` | Toute route `{T}` répond comme une organisation inconnue | `forbidden.cross_tenant` (404) | `P1-T023/3` |
| CL-008 | Organisation `suspended` | `403`, `details.reason = 'tenant_suspended'` ; P1-H10 et P1-H25 servies à l'`owner` | `forbidden.policy` | `P1-T023/3`, `P1-T031` (P1-H25 pour l'`owner`) |
| CL-009 | Rôle changé en base entre deux requêtes du même jeton | La seconde requête voit le nouveau rôle | — | `P1-T023/6`, `P1-T035/2` |
| CL-010 | `azp` du jeton = `extension` | `via = 'extension'` dans le sujet et l'audit | — | `P1-T023/7` |
| CL-011 | Jeton `azr_…` sur `/api/v1/me` | Refus | `auth.unauthenticated` | `P1-T022/6` |
| CL-012 | Jeton `azr_…` sur P1-H30 | Refus et `approval.decided` d'issue `denied` | `forbidden.agent_cannot_approve` | `P1-T030/7` |
| CL-013 | Route enregistrée sans `config.right` | Le démarrage échoue (donc la CI) | — | `P1-T012/7`, `P1-T023/8` |
| CL-014 | `X-Request-Id: abc` | Remplacé par un UUID v7 neuf | — | `P1-T012/2` |
| CL-015 | Exploitant désactivé (`disabled_at` posé) entre deux requêtes | `isOperator: false` dès la requête suivante ; routes de l'exploitant refusées | `forbidden.role` | `P1-T049/2` |
| CL-016 | `member` sur une route de l'exploitant | Refus avant toute lecture de l'annuaire | `forbidden.role` | `P1-T049/3` |
| CL-017 | Exécution d'agent alors que `agent_hires` n'existe pas encore (avant P4) | Sujet refusé | `forbidden.agent_inactive` | `P1-T035/5` |
| CL-018 | `subjectForRun` appelé hors contexte de requête ou de tâche | Erreur de programmation | `internal` | `P1-T035/7` |
| CL-019 | `runId` de B dans un contexte de A | Exécution introuvable | `not_found` | `P1-T035/6` |

### D.2.2 Portes de base
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-020 | `withTenant(A)` appelée dans `withTenant(A)` | Même transaction (`txid_current()` égal) | — | `P1-T015/5` |
| CL-021 | `withTenant(B)` appelée dans `withTenant(A)` | Erreur, transaction annulée | `internal` | `P1-T015/5` |
| CL-022 | `withSystem` appelée dans une transaction ouverte, ou dans `withSystem` | Erreur | `internal` | `P1-T016/4` |
| CL-023 | Motif `withSystem('Purge')`, `'ab'`, 41 caractères | Erreur ; `provision`, `token_rejected`, `audit_anchor` acceptés | `internal` | `P1-T016/3` |
| CL-024 | `fn` lève après un `INSERT` | Aucune ligne écrite, ni événement d'audit | — | `P1-T015/6`, `P1-T019/4` |
| CL-025 | Écriture sous accès support | Transaction en lecture seule, l'écriture échoue | `forbidden.role` à la garde ; erreur SQL `read-only transaction` en dernier rempart | `P1-T015/7`, `P1-T050/4` |
| CL-026 | `withTenantData` pour une organisation sans schéma de données | Erreur | `not_found` | `P1-T021/4` |
| CL-027 | `withFreeSql` sans module `data` inscrit | Erreur | `not_found` | `P1-T021/9` |
| CL-028 | `withFreeSql` : `SELECT pg_sleep(3)`, `timeoutMs: 500` | Arrêt en moins de 1,5 s | `data.query_timeout` | `P1-T021/7` |
| CL-029 | `withFreeSql` : `maxRows: 3` sur 10 lignes | 3 lignes, `truncated: true` | — | `P1-T021/8` |
| CL-030 | Ligne d'audit datée hors de toute partition (`2099-01-01`) | `INSERT` refusé ; l'action échoue avec lui | erreur SQL, rendue `internal` | `P1-T017/4` |
| CL-031 | Moins de 3 partitions d'audit à venir | Ligne de journal `audit_partitions_low` au niveau `error` | — | `P1-T041/7` |
| CL-032 | Deux `migrate` lancés en même temps | Chaque fichier appliqué une fois | — | `P1-T013/5` |
| CL-033 | Fichier de migration fautif | Annulé entier, absent de `schema_migrations` | — | `P1-T013/4` |
| CL-034 | Migration qui renomme ou supprime une colonne sans marque de retrait différé | Refusée par `check-migrations.ts` en CI | — | `P1-T067/3`, `P1-T067/4` |
| CL-035 | Version figée de PostgreSQL qui ne donne pas le contournement de RLS par `SET LOCAL ROLE aziz_prov` | Repli : poignée `AZIZ_DB_PROV_URL_FILE`, notée dans la demande de fusion | — | `P1-T016/1` |

### D.2.3 Audit, secrets, réglages
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-036 | `append` de `member.role_changed` avec `detail.email` | Refus : clé hors liste | `validation.invalid` | `P1-T019/1` |
| CL-037 | Valeur de `detail` de 201 caractères, ou objet, ou tableau | Refus ; `null` accepté ; clé `undefined` omise | `validation.invalid` | `P1-T019/2` |
| CL-038 | `detail` de 2 049 octets sérialisés | Refus | `validation.invalid` | `P1-T019/3`, `P1-T017/5` |
| CL-039 | Événement sans organisation écrit sous `withTenant(A)` | Refus de la politique | erreur SQL, rendue `internal` | `P1-T019/6` |
| CL-040 | `UPDATE` ou `DELETE` sur `audit_events` par `aziz_app` | `permission denied` | — | `P1-T017/3` |
| CL-041 | Ligne d'audit ajoutée à un jour déjà ancré | Aucune réécriture de `audit_anchors` ; `audit_anchor_mismatch` au niveau `error` | — | `P1-T041/2` |
| CL-042 | `GET {T}/audit` avec `from` à J-100 | Refus, `details.path = '/from'` | `validation.invalid` | `P1-T054/2` |
| CL-043 | Export CSV de 100 001 lignes | `413`, aucun corps partiel | `data.row_limit` | `P1-T054/7` |
| CL-044 | Valeur d'audit commençant par `=`, `+`, `-`, `@` dans l'export CSV | Préfixée d'une apostrophe | — | `P1-T054/6` |
| CL-045 | Ligne `auth.token_rejected` à `tenant_id` nul | Jamais rendue par P1-H22 | — | `P1-T054/4` |
| CL-046 | `seal(tx, 'password', …)` | Refus : usage hors liste | `validation.invalid` | `P1-T020/6` |
| CL-047 | `open` d'un secret dont `purpose` a été changé en base | Échec d'authentification du chiffrement | `internal` | `P1-T020/3` |
| CL-048 | `open` sous `withTenant(B)` d'un secret de A | Introuvable | `not_found` | `P1-T020/4` |
| CL-049 | Clé active changée, ancien fichier de clé présent | Les anciens secrets s'ouvrent ; `rotateSecrets` les rescelle (1 000 par nuit au plus) | — | `P1-T020/5`, `P1-T053/8` |
| CL-050 | Commande `parser` démarrée avec `AZIZ_SECRETS_KEY_DIR` | Arrêt au démarrage, code 1 | — | `P1-T010/4`, `P1-T020/7` |
| CL-051 | Variable `AZIZ_FOO` inconnue, ou `AZIZ_CELL_ID=C1` | Arrêt, message qui nomme la variable sans sa valeur | — | `P1-T010/2`, `P1-T010/3` |
| CL-052 | `PATCH {T}/settings` avec `{}` | Refus (`minProperties`) | `validation.invalid` | `P1-T007/2` |
| CL-053 | `PATCH {T}/settings` portant `settings.quotas`, `ai.contextWindow`, `extension.pollSeconds` ou `aiPolicy` | Refus par le schéma | `validation.invalid` | `P1-T053/3` |
| CL-054 | `allowedOrigins: ['http://x.example']` ou 51 origines | Refus | `validation.invalid` | `P1-T007/2` |
| CL-055 | `ai.endpointId` absent de la liste de l'exploitant | Refus, `details.path = '/settings/ai/endpointId'` | `validation.invalid` | `P1-T053/4` |
| CL-056 | Point d'accès de genre `api` sous `local-only` | Refus, `details.reason = 'ai_policy'` | `forbidden.policy` | `P1-T053/4` |
| CL-057 | Même corps de `PATCH` rejoué | `200`, aucun `settings.updated` | — | `P1-T053/2` |
| CL-058 | `sharing.external` changé, crochet `settingsChanged` en échec | `502`, rien d'écrit ; rejeu sûr | `upstream.unavailable` | `P1-T053/6` |
| CL-059 | `api-allowed` sans `transferAuthorizationRef` | Refus, `details.path = '/transferAuthorizationRef'` | `validation.invalid` | `P1-T053/7` |
| CL-060 | `admin` sur P1-H21 | Refus | `forbidden.role` | `P1-T053/7`, `P1-T005/4` |
| CL-061 | JSON de réglages stocké sans un champ ajouté plus tard | Valeur par défaut rendue par `getSettings` | — | `P1-T032/5` |
| CL-062 | `setQuotas` avec une valeur négative | Refus | `validation.invalid` | `P1-T032/6` |

### D.2.4 File, exécutions, étapes
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-063 | `enqueue` dans une transaction qui échoue ensuite | Aucune tâche | — | `P1-T024/2` |
| CL-064 | File hors liste fermée (`mail.send`) | Refus | `validation.invalid` | `P1-T024/3` |
| CL-065 | Charge utile sans champ requis, ou avec un champ en trop | Refus à `enqueue` ; à `handle`, échec sans nouvelle tentative | `validation.invalid` | `P1-T024/4`, `P1-T025/4` |
| CL-066 | Deux `enqueue` de même file et même clé | Une seule tâche en attente | — | `P1-T024/5` |
| CL-067 | Deux démarrages de `worker` | Une seule planification `anchor`, une seule `purge` | — | `P1-T041/8`, `P1-T025/7` |
| CL-068 | Tâche reçue pour une exécution déjà `done` | Le gestionnaire range ses lignes et s'arrête sans erreur | — | `P1-T028/9` (état final immuable) |
| CL-069 | `startRun` deux fois avec le même `dedupeKey` | Même `RunId`, une ligne, un `run.started` | — | `P1-T027/2` |
| CL-070 | `startRun` de genre `agent` sans `agentId` | Refus | `validation.invalid` | `P1-T027/4` |
| CL-071 | `input.params` portant un objet | Refus (pas de contenu) | `validation.invalid` | `P1-T027/5` |
| CL-072 | Deux `recordStep` simultanés de clés différentes | `seq` consécutifs, sans doublon | — | `P1-T027/9` |
| CL-073 | `recordStep` avec la clé d'une étape existante | Mise à jour de la même ligne, coûts non recomptés | — | `P1-T027/7` |
| CL-074 | `recordStep` sur une exécution terminée | Refus | `run.not_cancellable` | `P1-T027/8` |
| CL-075 | `waitFor` sur une exécution `queued` | Refus | `run.not_cancellable` | `P1-T028/2` |
| CL-076 | `resumeRun` sur une exécution qui n'attend pas | Sans effet, aucune tâche | — | `P1-T028/4` |
| CL-077 | `finishRun` deux fois | Le second est sans effet | — | `P1-T028/9` |
| CL-078 | `result` portant une chaîne de 201 caractères | Refus | `validation.invalid` | `P1-T028/9` |
| CL-079 | Annulation d'une exécution `waiting_approval` | `cancelled` ; approbation `pending` passée à `expired` ; aucune notification | — | `P1-T028/8` |
| CL-080 | Annulation d'une exécution `done` | `409` | `run.not_cancellable` | `P1-T031/5` |
| CL-081 | `member` qui annule une exécution d'agent | Refus | `forbidden.role` | `P1-T031/5` |
| CL-082 | Attente échue (`waiting_until` dépassé) | `stopped_expired`, `error_code` = `approval.expired` ou `task.expired` ; tâche sur la file du genre | — | `P1-T029/8` |
| CL-083 | Étape dont `payload` a dépassé `retention.stepPayloadDays` | `payload: null`, `payloadPurged: true` | — | `P1-T041/4`, `P1-T031/4` |
| CL-084 | Exécution de genre `assistant` ou `index` terminée | Aucune notification | — | `P1-T028/7` |
| CL-085 | Réplique tuée pendant une étape | Tâche rendue à l'échéance ; aucun effet en double | — | `P1-T067/1`, `P1-T067/2` |
| CL-086 | `SIGTERM` pendant une tâche de 2 s | La tâche finit, aucune nouvelle n'est prise, code de sortie 0 | — | `P1-T055/5` |

### D.2.5 Approbations et `callTool()`
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-087 | `requestApproval` rejouée avec la même clé et les mêmes `args` | Même `approvalId`, une seule ligne | — | `P1-T029/4` |
| CL-088 | Même clé, `args` différents | Refus | `conflict.idempotency_mismatch` | `P1-T029/4` |
| CL-089 | `args` de plus de 256 Ko | Refus | `source.too_large` | `P1-T029/5` |
| CL-090 | Échéance à 169 h | Refus | `validation.invalid` | `P1-T029/5` |
| CL-091 | Approbateurs : liste vide, `guest`, non-membre | Refus | `validation.invalid` | `P1-T029/5` |
| CL-092 | Approbation `pending` dont l'échéance est passée, lue avant la tâche d'échéance | Rendue `expired` | — | `P1-T030/9` |
| CL-093 | Décision sur une approbation échue | `410` | `approval.expired` | `P1-T030/6` |
| CL-094 | Même décision rejouée par le même membre | `200`, même réponse, aucun second événement | — | `P1-T030/4` |
| CL-095 | Décision contraire après une première décision | `409` | `conflict.duplicate` | `P1-T030/5` |
| CL-096 | `admin` non désigné qui ouvre le détail | Refus (les `args` peuvent porter des valeurs de données) | `forbidden.role` | `P1-T030/2` |
| CL-097 | `member` non désigné qui ouvre le détail | Introuvable | `not_found` | `P1-T030/2` |
| CL-098 | Deuxième ouverture du détail par l'approbateur | `viewed_at` inchangé | — | `P1-T030/2` |
| CL-099 | Approbation `browser_task` approuvée | Aucune reprise : l'exécution reste `waiting_browser` | — | `P1-T030/8` |
| CL-100 | Lot dont une ligne est `is_sensitive` | `409`, rien n'est décidé | `approval.sensitive_in_batch` | `P1-T062/2` |
| CL-101 | Lot dont une ligne désigne un autre approbateur | `403`, rien n'est décidé | `forbidden.role` | `P1-T062/3` |
| CL-102 | Lot dont 3 lignes sur 12 sont déjà décidées | `{ decided: 9 }` | — | `P1-T062/4` |
| CL-103 | `batchId` inconnu | `404` | `not_found` | `P1-T062/5` |
| CL-104 | `callTool` d'un outil inconnu | Résultat d'erreur, aucun événement | `not_found` | `P1-T033/1` |
| CL-105 | Outil d'un autre serveur appelé sur `/mcp/{T}/workspace` | Résultat d'erreur | `not_found` | `P1-T065/4` |
| CL-106 | Gestionnaire qui lève une `Error` quelconque | `internal` ; transaction annulée ; `tool.called` `failed` écrit à part ; `callTool` ne lève jamais | `internal` | `P1-T033/9` |
| CL-107 | Sortie de l'outil de 300 Ko | Refus (défaut de l'outil) | `source.too_large` | `P1-T033/9` |
| CL-108 | Clé d'idempotence restée `in_progress` | `step.uncertain` ; clé passée à `uncertain` ; rien n'est rejoué | `step.uncertain` | `P1-T033/8` |
| CL-109 | Outil `always` appelé par un humain sans exécution | Refus : pas d'attente possible | `approval.required` | `P1-T034/6` |
| CL-110 | Rappel après accord, approbation déjà consommée | Refus | `approval.consumed` | `P1-T034/3` |
| CL-111 | Crochet `approval` qui lève `forbidden.policy` | Aucune approbation créée ; l'erreur est le résultat | `forbidden.policy` | `P1-T034/9` |
| CL-112 | Appel d'outil sur une exécution `stopped_budget` | Refus | `budget.exceeded` | `P1-T034/10` |
| CL-113 | Une seule teinte levée puis puits externe, sans portée d'approbation | Pas d'approbation exigée par la règle des trois (l'outil `always` en exige une de toute façon) | — | `P1-T006/6` |
| CL-114 | Nom d'outil `files_read`, `Files.read`, déjà enregistré | Exception au démarrage | — | `P1-T011/2` |
| CL-115 | Outil d'écriture sans `idempotencyKey` requis | Exception au démarrage | — | `P1-T011/5` |
| CL-116 | Portée `docs:read` dans un `ToolSpec` | Exception au démarrage | — | `P1-T011/7` |

### D.2.6 Organisations, membres, invitations
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-117 | P1-H05 rejouée avec le même corps | `202`, mêmes `tenantId` et `runId` ; exécution `failed` remise en file | — | `P1-T049/5`, `P1-T037/6` |
| CL-118 | P1-H05 avec un slug pris et un autre `name` | `409`, `details.field = 'slug'` | `conflict.duplicate` | `P1-T049/5` |
| CL-119 | Étape de provisionnement qui échoue trois fois | Exécution `failed`, `error_code = 'upstream.unavailable'`, organisation `provisioning` | — | `P1-T037/7` |
| CL-120 | Étape rejouée après un succès partiel | `ensure` rappelée sans doublon | — | `P1-T037/3` |
| CL-121 | Slug d'une organisation supprimée réutilisé | Refus | `conflict.duplicate` | `P1-T066/5` |
| CL-122 | P1-H09 avec `confirmSlug` différent | Refus, `details.path = '/confirmSlug'` | `validation.invalid` | `P1-T066/1` |
| CL-123 | P1-H08 sur une organisation déjà `suspended` | `204` sans événement | — | `P1-T049/8` |
| CL-124 | Cellule choisie différente de celle du processus | Refus, `details.reason = 'other_cell'`, `details.cellHost` ; rien n'est écrit | `forbidden.policy` | `P1-T069/4` |
| CL-125 | Toutes les cellules `full` ou `draining` | Refus, rien n'est écrit | `upstream.unavailable` | `P1-T069/5` |
| CL-126 | Annuaire : slug inconnu, mal formé, organisation `provisioning` ou `deleted` | Même `404`, corps identiques ; `suspended` → `200` | `not_found` | `P1-T068/2` |
| CL-127 | Invitation de `Leila@Pilote.example` et `leila@pilote.example` dans le même lot | Une seule invitation, adresse en minuscules | — | `P1-T051/1`, `P1-T014/6` |
| CL-128 | Invitation d'un membre déjà `active` | Élément `{ email, status: 'accepted' }`, rien de créé | — | `P1-T051/1` |
| CL-129 | 501 adresses | Refus | `validation.invalid` | `P1-T051/4` ; portail : `P1-T056/2` |
| CL-130 | Adresse mal formée en 3e position | Refus, `details.path = '/emails/2'` | `validation.invalid` | `P1-T051/4` |
| CL-131 | Renvoi d'une invitation encore `pending` | Même `invitationId`, tâche remise sous la même clé | — | `P1-T051/3` |
| CL-132 | Révocation d'une invitation `accepted` | Introuvable (on retire le membre) | `not_found` | `P1-T051/7` |
| CL-133 | Keycloak injoignable pendant la création du compte invité | Tâche rejouée ; `kc_user_id` reste nul | `upstream.unavailable` | `P1-T038/5` |
| CL-134 | Compte Keycloak déjà existant pour l'adresse | Aucune création ; `kc_user_id` = son identifiant | — | `P1-T038/3` |
| CL-135 | `GET /api/v1/me` d'un compte sans adhésion | `200`, `memberships: []` | — | `P1-T039/1` |
| CL-136 | `GET /api/v1/me` rejoué | Aucune seconde adhésion ni second événement | — | `P1-T039/3` |
| CL-137 | Crochet `memberAdded` en échec | `200` ; `oc_user_id` nul ; nouvel essai au prochain `/me` | — | `P1-T039/4` |
| CL-138 | Ancien membre `removed` réinvité puis connecté | Même ligne `active`, `removed_at` nul, rôle de la nouvelle invitation | — | `P1-T039/5` |
| CL-139 | Adhésion à une organisation `provisioning` | Absente de `/me` ; `suspended` présente | — | `P1-T039/6` |
| CL-140 | Membre qui se retire lui-même | `204`, sauf s'il est le dernier `owner` | `forbidden.role` (dernier `owner`) | `P1-T052/8`, `P1-T052/4` |
| CL-141 | Retrait d'un membre déjà `removed` | `204` sans événement | — | `P1-T052/7` |
| CL-142 | Fichier d'adresses `a@x.tn; B@x.tn\nb@x.tn,,c@x` | `a@x.tn`, `b@x.tn` envoyées ; `c@x` signalée ; aucune requête si toutes sont invalides | — | `P1-T056/1` |

### D.2.7 Notifications, usage, façade, flux de fichiers, déclencheurs
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-143 | `notify` rejouée tant que la première est non lue | Une seule ligne | — | `P1-T026/2` |
| CL-144 | Destinataire `removed` | Aucune ligne, aucune erreur | — | `P1-T026/3` |
| CL-145 | Type hors `NotificationType` | Refus | `validation.invalid` | `P1-T026/4` |
| CL-146 | Canal `email` avant M4 | Stocké, aucune tâche `notify.email` | — | `P1-T026/6` |
| CL-147 | Courriel de notification rejoué après `emailed_at` | Aucun second envoi | — | `P1-T061/4` |
| CL-148 | Relais SMTP injoignable | 5 tentatives ; `emailed_at` nul ; journal sans adresse | — | `P1-T061/6` |
| CL-149 | `POST {T}/notifications/{id}/read` sur la notification d'un autre membre | Introuvable | `not_found` | `P1-T031/7` |
| CL-150 | `?cursor=%%%` | Refus, `details.path = '/cursor'` | `validation.invalid` | `P1-T031/8` |
| CL-151 | 11e étape d'agent du mois avec `monthlyAgentSteps = 10` | Ligne écrite, notification `quota.reached` une fois, puis refus | `quota.exceeded` | `P1-T063/2`, `P1-T063/3` |
| CL-152 | Étape à `2027-06-30T23:30:00Z` | Comptée en juin (UTC) | — | `P1-T063/6` |
| CL-153 | `GET {T}/usage?month=2027-13` | Refus | `validation.invalid` | `P1-T063/5` |
| CL-154 | `mintRunToken` sur une exécution `done` | Refus | `run.not_cancellable` | `P1-T064/5` |
| CL-155 | Jeton d'exécution échu depuis 25 h | Supprimé par `purge.daily` ; depuis 23 h gardé | — | `P1-T064/7` |
| CL-156 | Méthode MCP `resources/list` ; corps sans `jsonrpc` | Erreur JSON-RPC `-32601` ; `-32600` | — | `P1-T065/7` |
| CL-157 | `/mcp/{T}/drive` | `404` | `not_found` | `P1-T065/4` |
| CL-158 | Mise en file qui échoue au 2e changement d'une passe | Aucune tâche, curseur inchangé | — | `P1-T059/2` |
| CL-159 | Même passe rejouée avec le même curseur | Aucune tâche de plus | — | `P1-T059/3` |
| CL-160 | Changement `deleted` et déclencheur `file_change` actif | Tâche `index.file`, aucune tâche `agent.trigger` | — | `P1-T060/5` |
| CL-161 | `cron = '61 * * * *'` ou `tz = 'Mars/Olympus'` | Refus | `validation.invalid` | `P1-T060/4` |
| CL-162 | Planification orpheline (déclencheur supprimé hors transaction) | Retirée par `purge.daily` | — | `P1-T060/6` |

### D.2.8 Portail
| n° | Entrée ou situation | Comportement attendu | Code | Preuve |
|---|---|---|---|---|
| CL-163 | `/t/abc` sans langue | Redirection `/fr/t/abc` ; `/auth/*` et `/bff/*` inchangés | — | `P1-T042/4` |
| CL-164 | Cookie de session altéré d'un octet, ou chiffré par une autre clé | Session nulle, retour à la connexion | — | `P1-T044/1` |
| CL-165 | Session à 50 s de l'échéance | Un rafraîchissement, cookie réécrit ; à 120 s aucun appel | — | `P1-T044/6` |
| CL-166 | Rappel OIDC avec `state` différent | `400`, aucun cookie | — | `P1-T044/5` |
| CL-167 | `401 auth.token_expired` reçu par `apiFetch` | Un rafraîchissement, un rejeu ; second échec → `/auth/login` | — | `P1-T045/2` |
| CL-168 | `/bff/mcp/x`, `/bff/api/v2/x` | `404` sans appel à `api` | — | `P1-T045/3` |
| CL-169 | Réponse `text/event-stream` relayée | Rendue au fil de l'eau | — | `P1-T045/6` |
| CL-170 | `member` sur `/fr/t/{T}/admin/members` | Page d'erreur `errors.forbidden.role` | `forbidden.role` | `P1-T056/3` |
| CL-171 | Clé ajoutée au seul `fr.json` | La CI échoue en nommant la clé | — | `P1-T042/1` |
| CL-172 | `margin-left` dans un fichier `.css` du portail | La CI échoue (`fichier:ligne propriété`) | — | `P1-T002/4`, `P1-T043/6` |
| CL-173 | Nombre ou date affiché en arabe | Chiffres latins `0-9` | — | `P1-T042/3` |
| CL-174 | `api-allowed` choisi sans référence d'autorisation | Message `admin.settings.transferRefRequired`, aucune requête | — | `P1-T057/3` |
| CL-175 | Accès support demandé pour 25 h | Message `operator.supportHoursRange`, aucune requête | — | `P1-T058/4` |
| CL-176 | Champ « clé d'API » laissé vide | Absent du corps ; la clé enregistrée n'est jamais réaffichée | — | `P1-T057/2` |

## D.3 Écrans et parcours

Règles communes à tous les écrans du socle :
- Composants maison de `components/ui/` seulement ; CSS à propriétés logiques ; aucune chaîne en dur (N-22).
- Trois états obligatoires pour toute zone qui lit `api` : **chargement** (`<Spinner>` avec `aria-busy="true"` sur la zone, texte `shell.common.loading`) ; **vide** (`<EmptyState>` avec un texte propre à l'écran) ; **erreur** (`<ErrorMessage>` qui rend `errors.<code>`, l'action proposée selon le code, et `requestId` pour `internal`).
- Arabe : `<html lang="ar" dir="rtl">` ; la navigation passe à droite par les seules propriétés logiques ; les identifiants, adresses, empreintes, dates ISO et blocs `<pre>` gardent `dir="ltr"` dans un élément `<bdi>` ou `<code dir="ltr">` ; chiffres latins ; icônes de direction (flèche « suivant ») retournées par `transform: scaleX(-1)` sous `[dir=rtl]`.
- Accessibilité de base : un `<h1>` par page ; tableaux à `<th scope="col">` ; champ relié à son libellé et à son message d'erreur par `aria-describedby` ; boîtes de confirmation par `<dialog>` natif ; focus visible ; contraste AA (`tokens.css`).
- Les droits affichés ne sont qu'un confort : l'autorité reste `api`. Un bouton masqué par le portail est aussi refusé par la route.

### D.3.1 E-01 — Connexion et choix de l'organisation
Fichiers : `app/auth/login/route.ts`, `app/auth/callback/route.ts`, `app/auth/logout/route.ts`, `app/[locale]/page.tsx`, `app/[locale]/error.tsx`. Tâches : P1-T044, P1-T046.

Parcours :
1. Toute page hors `/auth` sans cookie valide → `/auth/login?returnTo=<chemin>` (`P1-T044/7`) → page de connexion de Keycloak (realm `aziz`, mot de passe puis second facteur si le compte en a un).
2. `/auth/callback` : `state` et `nonce` vérifiés, cookie posé, retour sur `returnTo` (chemin local seulement) ou `/{locale}`.
3. `/{locale}` lit `GET /api/v1/me` côté serveur : une adhésion → redirection directe vers `/{locale}/t/{tenantId}` ; plusieurs → liste ci-dessous ; aucune → état vide ; `isOperator` vrai → lien vers `/{locale}/operator` en plus.

```
┌──────────────────────────────────────────────────────────────┐
│ [shell.app.title]                        [FR | ع | EN]  [⎋]  │   ⎋ = shell.header.logout
├──────────────────────────────────────────────────────────────┤
│ shell.tenantPicker.title                                     │
│ shell.tenantPicker.subtitle                                  │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Société Pilote          societe-pilote     [owner]  ›│    │   rôle : shell.role.<role>
│  │ Bureau d'études Sfax    be-sfax            [member] ›│    │
│  └──────────────────────────────────────────────────────┘    │
│  shell.tenantPicker.operatorLink  (si isOperator)            │
└──────────────────────────────────────────────────────────────┘
```
- Chargement : composant serveur ; le délai est celui de la navigation, sans état intermédiaire propre.
- Vide : `shell.noMembership` (titre) et `shell.tenantPicker.emptyHint` (« demandez une invitation à l'administrateur de votre organisation »), bouton `shell.header.logout`.
- Erreur : `error.tsx` rend `<ErrorMessage>` ; `auth.token_expired` → lien `shell.error.reconnect` ; `upstream.unavailable` → bouton `shell.error.retry`.
- Rappel falsifié (`state` différent) : réponse `400` sans cookie (`P1-T044/5`) ; la page rend `shell.login.callbackFailed` et le bouton `shell.login.retry` vers `/auth/login`.
- Arabe : la liste est alignée à droite, le chevron `›` est retourné ; le slug reste en `dir="ltr"`.
- Organisation `suspended` : affichée avec le badge `shell.tenantPicker.suspended` ; l'accès donne l'écran E-02 en état bloqué (ci-dessous).

### D.3.2 E-02 — Coquille d'une organisation
Fichiers : `app/[locale]/t/[tenantId]/layout.tsx`, `components/shell/{nav,tenant-switcher,locale-switcher,inbox-badge,error-message}.tsx`. Tâche : P1-T046.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [shell.app.title] · Société Pilote ▾        (🔔 3)   [FR|ع|EN]   Salma ▾ │
├──────────────┬────────────────────────────────────────────────────────────┤
│ shell.nav.home    │                                                       │
│ shell.nav.files   │      contenu de la page (P1, P2, P3, P4, P6)          │
│ shell.nav.data    │                                                       │
│ shell.nav.agents  │                                                       │
│ shell.nav.inbox   │                                                       │
│ shell.nav.admin   │   ← owner et admin seulement                          │
└──────────────┴────────────────────────────────────────────────────────────┘
```
- Pastille `(🔔 3)` : `unreadCount` de `GET {T}/notifications?unread=true&limit=1`, relu à chaque navigation et toutes les 60 s ; libellé accessible `shell.inboxBadge.label` avec le nombre ; rien à `0` (`P1-T046/2`). Un échec de lecture garde la dernière valeur, sans message.
- Sélecteur d'organisation (`shell.tenantSwitcher.label`) : liste de `/me` ; garde le reste du chemin (`/fr/t/A/inbox` → `/fr/t/B/inbox`).
- Sélecteur de langue (`shell.localeSwitcher.label`) : remplace le premier segment ; libellés `shell.locale.fr`, `shell.locale.ar`, `shell.locale.en` écrits chacun dans sa propre langue.
- Menu du compte : `displayName`, adresse, `shell.header.logout`.
- Navigation selon le rôle (`P1-T046/1`) : `guest` voit `files` et `inbox` seulement (`data`, `agents` lui sont refusés par la matrice) ; `member` cinq entrées sans `admin` ; `owner` et `admin` toutes. Décision : `guest` sans `data` ni `agents` (D.10, point 2).
- Organisation `suspended` : bandeau `<Alert>` `shell.suspended.banner` en haut de toute page ; les pages rendent l'erreur `errors.forbidden.policy` ; le lien d'export (M6, hors tâche) n'existe pas encore.
- Arabe : le menu latéral passe à droite (`inset-inline-start`), la pastille reste après la cloche dans l'ordre de lecture.

### D.3.3 E-03 — Accueil de l'organisation
Fichier : `app/[locale]/t/[tenantId]/page.tsx`. Tâche : P1-T048 (lecture des approbations) ; aucune tâche ne nomme cette page dans ses tests (D.10, point 3).
```
┌────────────────────────────────────────────────────────────┐
│ shell.home.title                                           │
│ shell.home.pendingApprovals  (2)          [shell.home.openInbox ›]   │
│   • approvals.summary.data.write_rows  — échéance 05/03   │
│   • approvals.summary.support_access   — échéance 03/03   │
│ shell.home.zones : [Fichiers] [Données] [Agents]           │
└────────────────────────────────────────────────────────────┘
```
- Vide : `shell.home.nothingPending`. Erreur : `<ErrorMessage>` dans le seul bloc des approbations ; les liens restent.

### D.3.4 E-04 — Boîte d'approbations et notifications
Fichiers : `inbox/page.tsx`, `inbox/actions.ts`. Tâche : P1-T048 (lots : P1-T062).
```
┌──────────────────────────────────────────────────────────────────────────┐
│ inbox.page.title                                                         │
│ [inbox.tabs.approvals (2)] [inbox.tabs.notifications (3)]                │
├──────────────────────────────────────────────────────────────────────────┤
│ inbox.approvals.heading                    filtre : [inbox.filter.pending ▾] │
│ ┌──────────────┬──────────────────────────────┬──────────┬─────────────┐ │
│ │ inbox.col.kind│ inbox.col.summary            │inbox.col.│ inbox.col.  │ │
│ │              │                              │requestedBy│ expiresAt  │ │
│ ├──────────────┼──────────────────────────────┼──────────┼─────────────┤ │
│ │ outil        │ Écrire 3 lignes dans factures│ agent ·  │ 05/03 07:20 │ │
│ │              │ [inbox.badge.sensitive]      │ Salma    │             │ │
│ └──────────────┴──────────────────────────────┴──────────┴─────────────┘ │
│ [inbox.batch.approveAll]  ← si plusieurs lignes du même batchId, aucune sensible │
│                                                     [load-more]          │
├──────────────────────────────────────────────────────────────────────────┤
│ inbox.notifications.heading                   [inbox.notifications.markAllRead] │
│ ● notifications.approval.requested.title — il y a 3 min                  │
│ ○ notifications.run.done.title — hier                                    │
└──────────────────────────────────────────────────────────────────────────┘
```
- Liste des approbations : `GET {T}/approvals?mine=true&status=<filtre>` ; résumé = `t(summaryKey, summaryParams)` ; type par `inbox.kind.<kind>` ; demandeur : `inbox.requestedBy.agent` (avec le nom du mandant tiré de `/members` si disponible, sinon son identifiant court), `inbox.requestedBy.user`, `inbox.requestedBy.operator` ; échéance par `Intl` en chiffres latins ; ligne `is_sensitive` marquée `inbox.badge.sensitive`.
- Filtre : `pending` (défaut), `approved`, `rejected`, `expired` (`inbox.filter.*`).
- Lot (M4) : bouton `inbox.batch.approveAll` et `inbox.batch.rejectAll` sous un groupe de lignes de même `batchId` ; absent si une ligne est sensible (`P1-T062/8`) ; confirmation par `<dialog>` `inbox.batch.confirm` avec le nombre de lignes.
- Notifications : `GET {T}/notifications` ; titre `notifications.<type>.title`, corps `notifications.<type>.body` avec `params` ; point plein = non lue ; clic = `POST …/read` puis lien vers la ressource (approbation → E-05 ; exécution → page de la partie propriétaire ; membre → E-06). Type inconnu du portail : `notifications.generic.title` et `.body` (DC-14).
- `inbox.notifications.markAllRead` : un `POST …/read` par notification non lue de la page affichée (aucune route de lot en version 1).
- Chargement : `<Spinner>` par liste. Vide : `inbox.approvals.empty`, `inbox.notifications.empty`. Erreur : `<ErrorMessage>` par liste, l'autre liste reste.
- Arabe : colonnes dans l'ordre inverse par le seul `dir` ; le résumé est en arabe, les noms de table restent tels quels dans `<bdi>`.

### D.3.5 E-05 — Détail d'une approbation
Fichier : `inbox/approvals/[approvalId]/page.tsx`. Tâche : P1-T048 (`P1-T048/2`, `P1-T048/3`).
```
┌──────────────────────────────────────────────────────────────────────┐
│ ‹ inbox.detail.back                                                  │
│ approvals.summary.<outil> (texte calculé par le serveur)             │
│ inbox.detail.kind : outil        inbox.detail.status : en attente    │
│ inbox.detail.requestedBy : agent « assistant-facturation » · Salma   │
│ inbox.detail.expiresAt : 05/03/2027 07:20                            │
│ [inbox.badge.sensitive]  inbox.detail.sensitiveHint                  │
├──────────────────────────────────────────────────────────────────────┤
│ inbox.detail.argsHeading                                             │
│ ┌─────────────────────────────── dir="ltr" ───────────────────────┐  │
│ │ { "table": "factures",                                         │  │
│ │   "ops": [ { "op": "insert", "values": { "numero": "F-2027-031",│  │
│ │              "montant_ttc": 1190.5 } } ] }                     │  │
│ └─────────────────────────────────────────────────────────────────┘  │
│ inbox.detail.preview ›  (lien vers l'aperçu de la partie, si preview)│
│ inbox.detail.digest : 9b2f6c1d…22334  (empreinte entière, dir="ltr") │
├──────────────────────────────────────────────────────────────────────┤
│ inbox.detail.reasonLabel  [__________________________] (500 max)     │
│                          [inbox.detail.reject]  [inbox.detail.approve]│
└──────────────────────────────────────────────────────────────────────┘
```
- `args` rendus tels qu'ils seront exécutés, sérialisés par `JSON.stringify(args, null, 2)` dans un `<pre>` ; aucun champ d'`args` interprété comme HTML ni comme lien ; l'empreinte en dernier (`P1-T048/2`).
- Boutons présents seulement si `canDecide` ; sinon texte `inbox.detail.notDesignated` (admin non désigné : la route rend `403` et la page affiche `errors.forbidden.role`).
- Refus : `<dialog>` de confirmation `inbox.detail.confirmReject` ; accord d'une ligne sensible : `<dialog>` `inbox.detail.confirmSensitive`.
- Après décision : la page est revalidée, statut `inbox.status.approved` ou `inbox.status.rejected` ; `approval.expired` → message `errors.approval.expired` et boutons retirés ; `conflict.duplicate` → `errors.conflict.duplicate` et rechargement.
- `support_access` : le résumé `approvals.summary.support_access` affiche la durée ; `args` montrent `operatorId`, `hours`, `reason` ; accordé : texte `inbox.detail.supportGrantedUntil` avec `grantedUntil`.
- Chargement : composant serveur. Erreur `not_found` : `errors.not_found` et lien retour.
- Arabe : les blocs `<pre>`, l'empreinte et les identifiants restent `dir="ltr"` ; les boutons gardent l'ordre logique (refuser avant approuver dans l'ordre de lecture).

### D.3.6 E-06 — Administration : membres et invitations (M2)
Fichiers : `admin/layout.tsx`, `admin/members/page.tsx`, `admin/members/actions.ts`. Tâche : P1-T056.
```
┌───────────────────────────────────────────────────────────────────────────┐
│ admin.nav : [admin.nav.members] [admin.nav.settings] [admin.nav.audit]    │
├───────────────────────────────────────────────────────────────────────────┤
│ admin.members.title                                [admin.members.invite] │
│ ┌──────────────────────┬────────────────┬──────────────┬────────────────┐ │
│ │ admin.members.colEmail│ colName        │ colRole      │ colStatus      │ │
│ ├──────────────────────┼────────────────┼──────────────┼────────────────┤ │
│ │ karim@pilote.example │ Karim T.       │ [member ▾]   │ actif  [✕]     │ │
│ │ salma@pilote.example │ Salma B.       │ owner        │ actif          │ │
│ └──────────────────────┴────────────────┴──────────────┴────────────────┘ │
│ admin.invitations.title                    filtre [admin.invitations.filter ▾] │
│ │ leila@pilote.example │ member │ en attente │ expire le 09/03 │ [admin.invitations.revoke] │
├───────────────────────────────────────────────────────────────────────────┤
│ <dialog> admin.members.inviteDialogTitle                                  │
│   admin.members.emailsLabel  [textarea : adresses séparées par ; , ou ligne]│
│   admin.members.fileLabel    [fichier .csv ou .txt, 1 Mo au plus]         │
│   admin.members.roleLabel    [member ▾]  (admin, member, guest)           │
│   admin.members.invalidList : c@x                                         │
│                           [shell.common.cancel] [admin.members.send]      │
└───────────────────────────────────────────────────────────────────────────┘
```
- Liste : P1-H13 ; invitations : P1-H17 ; changement de rôle : sélecteur limité aux rôles ≤ celui de l'appelant ; `owner` non proposé à un `admin` ; ligne de l'`owner` non modifiable par un `admin`.
- Retrait : `<dialog>` `admin.members.removeConfirm` ; `502 upstream.unavailable` → `errors.upstream.unavailable` et bouton `shell.error.retry` (le rejeu est sûr) ; `last_owner` → `admin.members.lastOwner` ; `above_own_role` → `admin.members.aboveOwnRole`.
- Invitation : `inviteFromFile` (lecture côté serveur, découpe sur `;`, `,`, saut de ligne, minuscules, dédoublonnage) ; plus de 500 adresses → `admin.members.tooMany`, aucune requête ; adresses invalides listées sous `admin.members.invalidList` ; résultat : `admin.members.inviteResult` (« {pending} invitations envoyées, {accepted} déjà membres »).
- MFA : `auth.mfa_required` → passage par `/auth/login?stepUp=1&returnTo=<page>` puis retour (`P1-T056/4`).
- Vide : `admin.members.empty` (ne devrait pas arriver : l'`owner` est toujours là) ; `admin.invitations.empty`. Chargement et erreur : règles communes.
- Arabe : adresses en `dir="ltr"` dans `<bdi>` ; rôles traduits par `shell.role.<role>`.

### D.3.7 E-07 — Administration : réglages (M2)
Fichiers : `admin/settings/page.tsx`, `admin/settings/actions.ts`. Tâche : P1-T057.
```
┌──────────────────────────────────────────────────────────────────────┐
│ admin.settings.title                                                 │
│ ── admin.settings.sectionLanguage ──  [Français ▾]                   │
│ ── admin.settings.sectionSharing ──                                  │
│   admin.settings.sharingExternal     (•) interdit  ( ) autorisé      │
│   admin.settings.sharingPublicLinks  (•) interdit  ( ) autorisé      │
│ ── admin.settings.sectionExtension ──                                │
│   admin.settings.allowedOrigins  [https://portail.fournisseur.example] [+] │
│ ── admin.settings.sectionApprovals ──                                │
│   admin.settings.expiryHours [72] h   admin.settings.browserTaskExpiryHours [48] h │
│ ── admin.settings.sectionRetention ──                                │
│   stepPayloadDays [30]  rowHistoryDays [30]  recordingDays [30]  rawZoneDays [7] │
│ ── admin.settings.sectionModel ──                                    │
│   admin.settings.endpoint [local-1 ▾]  admin.settings.model [modele-local ▾] │
│   admin.settings.apiKey [••••••••] admin.settings.apiKeyHint         │
│ ── admin.settings.sectionAiPolicy ── (owner seulement)               │
│   (•) local-only  ( ) api-allowed   admin.settings.transferRef [____] │
│                                         [admin.settings.save]        │
└──────────────────────────────────────────────────────────────────────┘
```
- Envoi : corps minimal, seulement les champs modifiés (`P1-T057/1`) ; clé d'API vide → absente du corps, jamais réaffichée (`P1-T057/2`) ; enregistrée : `admin.settings.apiKeySet` (« une clé est enregistrée »).
- Bornes vérifiées dans le formulaire avant l'envoi : heures 1 à 168, jours 1 à 365 (zone brute 1 à 30), origines `https` exactes, 50 au plus ; messages `admin.settings.rangeHours`, `admin.settings.rangeDays`, `admin.settings.originInvalid`, `admin.settings.tooManyOrigins`.
- Politique IA : section visible du seul `owner` ; `api-allowed` sans référence → `admin.settings.transferRefRequired`, aucune requête ; avertissement permanent `admin.settings.aiPolicyWarning` sous l'option `api-allowed`.
- Réponses : `200` → `<Alert>` `admin.settings.saved` ; `forbidden.policy` avec `details.reason = 'ai_policy'` → `admin.settings.endpointNeedsPolicy` ; `502` → `errors.upstream.unavailable`.
- Plafonds (`quotas`, `monthlyTokenCap`) affichés en lecture seule sous `admin.settings.sectionQuotas`, avec `admin.settings.quotasReadOnly`.
- Arabe : unités « h » et « jours » traduites (`admin.settings.unitHours`, `admin.settings.unitDays`) ; origines en `dir="ltr"`.

### D.3.8 E-08 — Administration : journal d'audit (M2)
Fichier : `admin/audit/page.tsx`. Tâche : P1-T057 (route : P1-T054).
```
┌───────────────────────────────────────────────────────────────────────────┐
│ admin.audit.title                                                         │
│ admin.audit.from [2027-02-23] admin.audit.to [2027-03-02]                 │
│ admin.audit.actor [________] admin.audit.action [member.role_changed]     │
│                                   [admin.audit.apply] [admin.audit.export]│
│ ┌─────────────┬────────────┬─────────────────────┬─────────┬───────────┐ │
│ │ colAt       │ colActor   │ colAction           │ colOutcome│ colDetail│ │
│ ├─────────────┼────────────┼─────────────────────┼─────────┼───────────┤ │
│ │ 02/03 09:12 │ user 5b8f… │ member.role_changed │ allowed │ role=admin│ │
│ └─────────────┴────────────┴─────────────────────┴─────────┴───────────┘ │
│                                                         [load-more]       │
└───────────────────────────────────────────────────────────────────────────┘
```
- Les noms d'action et les valeurs de `detail` restent tels quels (identifiants, en `dir="ltr"`) ; l'issue est traduite (`admin.audit.outcome.<outcome>`) ; l'acteur par `admin.audit.actorKind.<kind>` suivi de l'identifiant court (8 caractères, identifiant entier en infobulle).
- Intervalle de plus de 92 jours bloqué dans le formulaire (`admin.audit.rangeTooLong`) ; la route le refuse aussi.
- Export : lien `/bff/api/v1/tenants/{tenantId}/audit?…` avec `Accept: text/csv` ; `413 data.row_limit` → `admin.audit.exportTooLarge`.
- Vide : `admin.audit.empty`. Chargement et erreur : règles communes.

### D.3.9 E-09 — Page de l'exploitant (M2)
Fichiers : `app/[locale]/operator/page.tsx`, `operator/actions.ts`. Tâche : P1-T058.
```
┌───────────────────────────────────────────────────────────────────────────┐
│ operator.page.title                                 filtre [operator.filter ▾] │
│ ┌───────────────┬────────────────┬────────────┬────────┬──────────────────┐ │
│ │ colName       │ colSlug        │ colStatus  │ colCell│ colActions       │ │
│ │ Société Pilote│ societe-pilote │ active     │ c1     │ [suspend][support]│ │
│ └───────────────┴────────────────┴────────────┴────────┴──────────────────┘ │
│ ── operator.create.title ──                                               │
│ operator.create.name [_____] operator.create.slug [_____]                 │
│ operator.create.ownerEmail [_____] operator.create.locale [fr ▾]          │
│                                                 [operator.create.submit]  │
│ operator.provisioning.status : provisioning — opencloud_space ✔, builtin_skills … │
└───────────────────────────────────────────────────────────────────────────┘
```
- Réservée à `isOperator` : sinon page `not-found` (`P1-T058/1`).
- Création : P1-H05 puis lecture de P1-H07 toutes les 5 s jusqu'à `active` ou exécution `failed` ; `conflict.duplicate` → `operator.create.slugTaken` ; états de ressource traduits `operator.resource.<status>`.
- Suspension : `<dialog>` avec motif de 1 à 200 caractères (`operator.suspend.reasonLabel`) ; sans motif, aucune requête.
- Accès support : `<dialog>` `operator.support.title`, motif et heures (1 à 24) ; hors bornes → `operator.supportHoursRange`, aucune requête ; succès → `operator.support.requested`.
- MFA : `auth.mfa_required` → montée en MFA puis retour.
- Vide : `operator.page.empty`. Arabe : slugs, hôtes, identifiants en `dir="ltr"`.

## D.4 Textes d'interface : clés i18n

Règles :
- Fichiers `apps/portal/messages/{fr,ar,en}.json`, fichiers d'assemblage (C.0.4) ; P1 n'y ajoute que les clés ci-dessous ; le test `messages.test.ts` (`P1-T042/1`) exige le même jeu de clés dans les trois langues et aucune valeur vide.
- Forme des clés : `<zone>.<écran>.<élément>` en `camelCase` (référentiel 4.3) ; erreurs `errors.<code>` ; notifications `notifications.<type>.title` et `.body` ; résumés `approvals.summary.<outil>`. Quand le dernier segment reprend une valeur d'une liste fermée (`role`, `kind`, `status`, `outcome`), il garde la valeur telle quelle, `snake_case` compris (`inbox.kind.tool_call`), pour que le code compose la clé sans table de correspondance.
- Paramètres au format ICU de `next-intl` : `{nom}`, `{n, plural, …}`, `{v, select, …}`. Seuls les paramètres listés ; aucun contenu de document, aucun nom de personne dans une notification.
- Arabe : texte en arabe standard moderne, sans diacritiques sauf ambiguïté ; nombres en chiffres latins (insérés par `Intl` avec `-u-nu-latn`) ; les identifiants restent en caractères latins.
- Porteurs : `shell.*` et `errors.*` par P1-T046 (et P1-T042 pour la navigation) ; `inbox.*`, `notifications.*`, `approvals.summary.support_access` par P1-T048 ; `inbox.batch.*` par P1-T062 ; `admin.nav.*`, `admin.members.*`, `admin.invitations.*` par P1-T056 ; `admin.settings.*`, `admin.audit.*` par P1-T057 ; `operator.*` par P1-T058. Les clés de l'écran de rappel OIDC (`shell.login.*`) et de l'accueil (`shell.home.*`) n'ont pas de test nommé : ajoutées par P1-T046 (D.10, point 3).

### D.4.1 Coquille (`shell.*`)
| Clé | Français | العربية | English |
|---|---|---|---|
| `shell.app.title` | Aziz | عزيز | Aziz |
| `shell.header.logout` | Se déconnecter | تسجيل الخروج | Sign out |
| `shell.header.account` | Mon compte | حسابي | My account |
| `shell.tenantPicker.title` | Choisir une organisation | اختيار مؤسسة | Choose an organisation |
| `shell.tenantPicker.subtitle` | Votre compte est rattaché à plusieurs organisations. | حسابك مرتبط بعدة مؤسسات. | Your account belongs to several organisations. |
| `shell.tenantPicker.operatorLink` | Console de l'exploitant | وحدة تحكم المشغّل | Operator console |
| `shell.tenantPicker.emptyHint` | Demandez une invitation à l'administrateur de votre organisation. | اطلب دعوة من مسؤول مؤسستك. | Ask your organisation's administrator for an invitation. |
| `shell.tenantPicker.suspended` | Suspendue | معلّقة | Suspended |
| `shell.noMembership` | Aucune organisation pour ce compte | لا توجد أي مؤسسة مرتبطة بهذا الحساب | No organisation for this account |
| `shell.role.owner` | Propriétaire | المالك | Owner |
| `shell.role.admin` | Administrateur | مسؤول | Administrator |
| `shell.role.member` | Membre | عضو | Member |
| `shell.role.guest` | Invité | ضيف | Guest |
| `shell.nav.home` | Accueil | الرئيسية | Home |
| `shell.nav.files` | Fichiers | الملفات | Files |
| `shell.nav.data` | Données | البيانات | Data |
| `shell.nav.agents` | Agents | الوكلاء | Agents |
| `shell.nav.inbox` | Approbations | الموافقات | Approvals |
| `shell.nav.admin` | Administration | الإدارة | Administration |
| `shell.inboxBadge.label` | {n, plural, one {# notification non lue} other {# notifications non lues}} | {n, plural, one {إشعار واحد غير مقروء} two {إشعاران غير مقروءين} few {# إشعارات غير مقروءة} many {# إشعارًا غير مقروء} other {# إشعار غير مقروء}} | {n, plural, one {# unread notification} other {# unread notifications}} |
| `shell.tenantSwitcher.label` | Organisation | المؤسسة | Organisation |
| `shell.localeSwitcher.label` | Langue | اللغة | Language |
| `shell.locale.fr` | Français | Français | Français |
| `shell.locale.ar` | العربية | العربية | العربية |
| `shell.locale.en` | English | English | English |
| `shell.suspended.banner` | Cette organisation est suspendue. Les actions sont bloquées ; contactez l'exploitant. | هذه المؤسسة معلّقة. الإجراءات موقوفة؛ تواصل مع المشغّل. | This organisation is suspended. Actions are blocked; contact the operator. |
| `shell.home.title` | Accueil | الرئيسية | Home |
| `shell.home.pendingApprovals` | Approbations en attente ({n}) | موافقات معلّقة ({n}) | Pending approvals ({n}) |
| `shell.home.nothingPending` | Rien à approuver pour le moment. | لا شيء بانتظار موافقتك حاليًا. | Nothing to approve right now. |
| `shell.home.openInbox` | Ouvrir la boîte | فتح صندوق الموافقات | Open the inbox |
| `shell.home.zones` | Accès rapide | وصول سريع | Quick access |
| `shell.login.callbackFailed` | La connexion n'a pas pu être vérifiée. Recommencez. | تعذّر التحقق من تسجيل الدخول. أعد المحاولة. | Sign-in could not be verified. Please try again. |
| `shell.login.retry` | Se connecter à nouveau | تسجيل الدخول من جديد | Sign in again |
| `shell.error.retry` | Réessayer | إعادة المحاولة | Try again |
| `shell.error.reconnect` | Se reconnecter | إعادة تسجيل الدخول | Sign in again |
| `shell.error.stepUp` | Confirmer avec le second facteur | التأكيد بالعامل الثاني | Confirm with second factor |
| `shell.error.requestId` | Référence de la demande : {requestId} | مرجع الطلب: {requestId} | Request reference: {requestId} |
| `shell.common.loading` | Chargement… | جارٍ التحميل… | Loading… |
| `shell.common.loadMore` | Afficher la suite | عرض المزيد | Show more |
| `shell.common.cancel` | Annuler | إلغاء | Cancel |
| `shell.common.confirm` | Confirmer | تأكيد | Confirm |
| `shell.common.close` | Fermer | إغلاق | Close |
| `shell.runKind.provision` | Création d'organisation | إنشاء مؤسسة | Organisation setup |
| `shell.runKind.index` | Indexation | فهرسة | Indexing |
| `shell.runKind.import` | Import de données | استيراد بيانات | Data import |
| `shell.runKind.plan` | Plan de migration | خطة ترحيل | Migration plan |
| `shell.runKind.dry_run` | Essai de migration | ترحيل تجريبي | Migration dry run |
| `shell.runKind.migration` | Migration | ترحيل | Migration |
| `shell.runKind.assistant` | Assistant | المساعد | Assistant |
| `shell.runKind.agent` | Exécution d'agent | تشغيل وكيل | Agent run |
| `shell.runKind.recording` | Apprentissage d'une tâche | تعلّم مهمة | Task learning |
| `shell.runKind.file_import` | Import de fichiers | استيراد ملفات | File import |

### D.4.2 Boîte d'approbations (`inbox.*`)
| Clé | Français | العربية | English |
|---|---|---|---|
| `inbox.page.title` | Approbations et notifications | الموافقات والإشعارات | Approvals and notifications |
| `inbox.tabs.approvals` | À décider ({n}) | بانتظار القرار ({n}) | To decide ({n}) |
| `inbox.tabs.notifications` | Notifications ({n}) | الإشعارات ({n}) | Notifications ({n}) |
| `inbox.approvals.heading` | Demandes d'approbation | طلبات الموافقة | Approval requests |
| `inbox.approvals.empty` | Aucune demande à décider. | لا توجد طلبات بانتظار قرارك. | No request to decide. |
| `inbox.notifications.heading` | Notifications | الإشعارات | Notifications |
| `inbox.notifications.empty` | Aucune notification. | لا توجد إشعارات. | No notifications. |
| `inbox.notifications.markAllRead` | Tout marquer comme lu | تعليم الكل كمقروء | Mark all as read |
| `inbox.filter.pending` | En attente | قيد الانتظار | Pending |
| `inbox.filter.approved` | Approuvées | الموافق عليها | Approved |
| `inbox.filter.rejected` | Refusées | المرفوضة | Rejected |
| `inbox.filter.expired` | Échues | المنتهية | Expired |
| `inbox.col.kind` | Type | النوع | Type |
| `inbox.col.summary` | Action demandée | الإجراء المطلوب | Requested action |
| `inbox.col.requestedBy` | Demandée par | مطلوبة من | Requested by |
| `inbox.col.expiresAt` | Échéance | الأجل | Deadline |
| `inbox.kind.tool_call` | Action d'un outil | إجراء أداة | Tool action |
| `inbox.kind.change_set` | Lot de changements | دفعة تغييرات | Change set |
| `inbox.kind.migration` | Migration de données | ترحيل بيانات | Data migration |
| `inbox.kind.browser_task` | Tâche navigateur | مهمة متصفح | Browser task |
| `inbox.kind.support_access` | Accès support | وصول الدعم | Support access |
| `inbox.requestedBy.agent` | Agent {agentId}, pour {onBehalfOf} | الوكيل {agentId}، نيابة عن {onBehalfOf} | Agent {agentId}, for {onBehalfOf} |
| `inbox.requestedBy.user` | {userName} | {userName} | {userName} |
| `inbox.requestedBy.operator` | Exploitant de la plateforme | مشغّل المنصة | Platform operator |
| `inbox.requestedBy.system` | Système | النظام | System |
| `inbox.badge.sensitive` | Sensible | حسّاس | Sensitive |
| `inbox.status.pending` | En attente | قيد الانتظار | Pending |
| `inbox.status.approved` | Approuvée | تمت الموافقة | Approved |
| `inbox.status.rejected` | Refusée | مرفوضة | Rejected |
| `inbox.status.expired` | Échue | منتهية | Expired |
| `inbox.batch.approveAll` | Approuver les {n} demandes du lot | الموافقة على طلبات الدفعة ({n}) | Approve all {n} requests in batch |
| `inbox.batch.rejectAll` | Refuser les {n} demandes du lot | رفض طلبات الدفعة ({n}) | Reject all {n} requests in batch |
| `inbox.batch.confirm` | Décider ensemble {n} demandes ? Chaque ligne a été vérifiée par le serveur ; aucune n'est sensible. | هل تريد البتّ في {n} طلبات دفعة واحدة؟ تحقّق الخادم من كل سطر؛ ولا يوجد بينها طلب حسّاس. | Decide {n} requests together? Each line was checked by the server; none is sensitive. |
| `inbox.batch.done` | {n} demandes décidées. | تم البتّ في {n} طلبات. | {n} requests decided. |
| `inbox.detail.back` | Retour à la boîte | العودة إلى الصندوق | Back to inbox |
| `inbox.detail.kind` | Type | النوع | Type |
| `inbox.detail.status` | État | الحالة | Status |
| `inbox.detail.requestedBy` | Demandée par | مطلوبة من | Requested by |
| `inbox.detail.expiresAt` | Échéance | الأجل | Deadline |
| `inbox.detail.sensitiveHint` | Demande sensible : elle ne peut être décidée qu'une par une. | طلب حسّاس: لا يمكن البتّ فيه إلا منفردًا. | Sensitive request: it can only be decided on its own. |
| `inbox.detail.argsHeading` | Ce qui sera exécuté, exactement | ما سيُنفَّذ بالضبط | Exactly what will be executed |
| `inbox.detail.preview` | Voir l'aperçu | عرض المعاينة | View preview |
| `inbox.detail.digest` | Empreinte des arguments | بصمة المعطيات | Arguments fingerprint |
| `inbox.detail.reasonLabel` | Motif (facultatif) | السبب (اختياري) | Reason (optional) |
| `inbox.detail.approve` | Approuver | موافقة | Approve |
| `inbox.detail.reject` | Refuser | رفض | Reject |
| `inbox.detail.notDesignated` | Vous n'êtes pas désigné pour décider cette demande. | لست معيّنًا للبتّ في هذا الطلب. | You are not designated to decide this request. |
| `inbox.detail.confirmReject` | Refuser cette demande ? L'action ne sera pas exécutée. | رفض هذا الطلب؟ لن يُنفَّذ الإجراء. | Reject this request? The action will not run. |
| `inbox.detail.confirmSensitive` | Demande sensible. Avez-vous vérifié chaque valeur ci-dessus ? | طلب حسّاس. هل تحقّقت من كل قيمة أعلاه؟ | Sensitive request. Have you checked every value above? |
| `inbox.detail.supportGrantedUntil` | Accès accordé jusqu'au {until} | الوصول ممنوح حتى {until} | Access granted until {until} |

### D.4.3 Administration : navigation, membres, invitations
| Clé | Français | العربية | English |
|---|---|---|---|
| `admin.nav.members` | Membres | الأعضاء | Members |
| `admin.nav.settings` | Réglages | الإعدادات | Settings |
| `admin.nav.audit` | Journal d'audit | سجل التدقيق | Audit log |
| `admin.members.title` | Membres de l'organisation | أعضاء المؤسسة | Organisation members |
| `admin.members.invite` | Inviter | دعوة | Invite |
| `admin.members.colEmail` | Adresse | البريد الإلكتروني | Email |
| `admin.members.colName` | Nom | الاسم | Name |
| `admin.members.colRole` | Rôle | الدور | Role |
| `admin.members.colStatus` | État | الحالة | Status |
| `admin.members.statusActive` | Actif | نشط | Active |
| `admin.members.statusRemoved` | Retiré | مُزال | Removed |
| `admin.members.empty` | Aucun membre. | لا يوجد أعضاء. | No members. |
| `admin.members.remove` | Retirer | إزالة | Remove |
| `admin.members.removeConfirm` | Retirer {email} ? Son accès aux fichiers est coupé immédiatement et ses agents sont suspendus. | إزالة {email}؟ سيُقطع وصوله إلى الملفات فورًا وتُعلَّق وكلاؤه. | Remove {email}? File access stops immediately and their agents are suspended. |
| `admin.members.removed` | Membre retiré. | تمت إزالة العضو. | Member removed. |
| `admin.members.roleChanged` | Rôle modifié. | تم تغيير الدور. | Role changed. |
| `admin.members.lastOwner` | L'organisation doit garder au moins un propriétaire. | يجب أن يبقى للمؤسسة مالك واحد على الأقل. | The organisation must keep at least one owner. |
| `admin.members.aboveOwnRole` | Vous ne pouvez pas attribuer ni modifier un rôle supérieur au vôtre. | لا يمكنك منح دور أعلى من دورك أو تعديله. | You cannot grant or change a role above your own. |
| `admin.members.inviteDialogTitle` | Inviter des membres | دعوة أعضاء | Invite members |
| `admin.members.emailsLabel` | Adresses (séparées par ; , ou un saut de ligne) | العناوين (مفصولة بـ ; أو , أو سطر جديد) | Addresses (separated by ; , or a new line) |
| `admin.members.fileLabel` | Ou un fichier .csv ou .txt (1 Mo au plus) | أو ملف ‎.csv أو ‎.txt (1 ميغابايت كحد أقصى) | Or a .csv or .txt file (1 MB max) |
| `admin.members.roleLabel` | Rôle des invités | دور المدعوّين | Role of invitees |
| `admin.members.invalidList` | Adresses ignorées car invalides : {list} | عناوين مُهملة لعدم صحتها: {list} | Ignored invalid addresses: {list} |
| `admin.members.tooMany` | 500 adresses au plus par envoi. | 500 عنوان كحد أقصى في كل إرسال. | At most 500 addresses per submission. |
| `admin.members.send` | Envoyer les invitations | إرسال الدعوات | Send invitations |
| `admin.members.inviteResult` | {pending} invitations envoyées, {accepted} déjà membres. | أُرسلت {pending} دعوات، و{accepted} أعضاء بالفعل. | {pending} invitations sent, {accepted} already members. |
| `admin.invitations.title` | Invitations | الدعوات | Invitations |
| `admin.invitations.filter` | État | الحالة | Status |
| `admin.invitations.colExpiresAt` | Expire le | تنتهي في | Expires on |
| `admin.invitations.statusPending` | En attente | قيد الانتظار | Pending |
| `admin.invitations.statusAccepted` | Acceptée | مقبولة | Accepted |
| `admin.invitations.statusRevoked` | Révoquée | ملغاة | Revoked |
| `admin.invitations.statusExpired` | Expirée | منتهية | Expired |
| `admin.invitations.revoke` | Révoquer | إلغاء | Revoke |
| `admin.invitations.resend` | Renvoyer | إعادة الإرسال | Resend |
| `admin.invitations.empty` | Aucune invitation. | لا توجد دعوات. | No invitations. |

### D.4.4 Administration : réglages et audit
| Clé | Français | العربية | English |
|---|---|---|---|
| `admin.settings.title` | Réglages de l'organisation | إعدادات المؤسسة | Organisation settings |
| `admin.settings.sectionLanguage` | Langue des courriels | لغة الرسائل الإلكترونية | Email language |
| `admin.settings.sectionSharing` | Partage des fichiers | مشاركة الملفات | File sharing |
| `admin.settings.sharingExternal` | Partage hors de l'organisation | المشاركة خارج المؤسسة | Sharing outside the organisation |
| `admin.settings.sharingPublicLinks` | Liens publics | الروابط العامة | Public links |
| `admin.settings.forbidden` | Interdit | ممنوع | Forbidden |
| `admin.settings.allowed` | Autorisé | مسموح | Allowed |
| `admin.settings.sectionExtension` | Extension Chrome | إضافة كروم | Chrome extension |
| `admin.settings.allowedOrigins` | Sites où l'extension peut agir | المواقع التي يمكن للإضافة العمل عليها | Sites where the extension may act |
| `admin.settings.addOrigin` | Ajouter un site | إضافة موقع | Add a site |
| `admin.settings.originInvalid` | Adresse attendue : https://nom.exemple, sans chemin. | الصيغة المطلوبة: https://nom.exemple بدون مسار. | Expected: https://name.example, without a path. |
| `admin.settings.tooManyOrigins` | 50 sites au plus. | 50 موقعًا كحد أقصى. | At most 50 sites. |
| `admin.settings.sectionApprovals` | Échéances | الآجال | Deadlines |
| `admin.settings.expiryHours` | Échéance d'une approbation | أجل الموافقة | Approval deadline |
| `admin.settings.browserTaskExpiryHours` | Échéance d'une tâche navigateur | أجل مهمة المتصفح | Browser task deadline |
| `admin.settings.unitHours` | heures | ساعات | hours |
| `admin.settings.rangeHours` | Entre 1 et 168 heures. | بين 1 و168 ساعة. | Between 1 and 168 hours. |
| `admin.settings.sectionRetention` | Durées de conservation | مدد الاحتفاظ | Retention periods |
| `admin.settings.stepPayloadDays` | Contenu des traces d'exécution | محتوى سجلات التنفيذ | Run trace content |
| `admin.settings.rowHistoryDays` | Historique des lignes | سجل الأسطر | Row history |
| `admin.settings.recordingDays` | Enregistrements de l'extension | تسجيلات الإضافة | Extension recordings |
| `admin.settings.rawZoneDays` | Données brutes importées | البيانات الخام المستوردة | Raw imported data |
| `admin.settings.unitDays` | jours | أيام | days |
| `admin.settings.rangeDays` | Entre 1 et {max} jours. | بين 1 و{max} يومًا. | Between 1 and {max} days. |
| `admin.settings.sectionModel` | Modèle d'IA | نموذج الذكاء الاصطناعي | AI model |
| `admin.settings.endpoint` | Point d'accès | نقطة الوصول | Endpoint |
| `admin.settings.model` | Modèle | النموذج | Model |
| `admin.settings.apiKey` | Clé d'API | مفتاح الواجهة البرمجية | API key |
| `admin.settings.apiKeyHint` | Laissez vide pour garder la clé actuelle. Elle n'est jamais réaffichée. | اتركه فارغًا للإبقاء على المفتاح الحالي. لن يُعرض مجددًا. | Leave empty to keep the current key. It is never shown again. |
| `admin.settings.apiKeySet` | Une clé est enregistrée. | يوجد مفتاح محفوظ. | A key is stored. |
| `admin.settings.endpointNeedsPolicy` | Ce point d'accès envoie des données hors de la plateforme : la politique « local seulement » l'interdit. | نقطة الوصول هذه ترسل البيانات خارج المنصة: سياسة «محلي فقط» تمنع ذلك. | This endpoint sends data off the platform: the "local only" policy forbids it. |
| `admin.settings.sectionAiPolicy` | Politique d'IA | سياسة الذكاء الاصطناعي | AI policy |
| `admin.settings.aiPolicyLocalOnly` | Local seulement : aucune donnée ne quitte la plateforme | محلي فقط: لا تغادر أي بيانات المنصة | Local only: no data leaves the platform |
| `admin.settings.aiPolicyApiAllowed` | Modèle externe autorisé | السماح بنموذج خارجي | External model allowed |
| `admin.settings.aiPolicyWarning` | Un modèle externe est un transfert de données soumis à l'autorisation préalable de l'INPDP (loi 2004-63). | النموذج الخارجي نقلٌ للبيانات يخضع للترخيص المسبق من الهيئة الوطنية لحماية المعطيات الشخصية (القانون 2004-63). | An external model is a data transfer requiring prior INPDP authorisation (Law 2004-63). |
| `admin.settings.transferRef` | Référence de l'autorisation de transfert | مرجع ترخيص النقل | Transfer authorisation reference |
| `admin.settings.transferRefRequired` | La référence de l'autorisation est obligatoire. | مرجع الترخيص إلزامي. | The authorisation reference is required. |
| `admin.settings.sectionQuotas` | Plafonds | الحدود القصوى | Caps |
| `admin.settings.quotasReadOnly` | Fixés par l'offre souscrite ; non modifiables ici. | تحدّدها الباقة المشترك فيها؛ لا يمكن تعديلها هنا. | Set by your plan; not editable here. |
| `admin.settings.save` | Enregistrer | حفظ | Save |
| `admin.settings.saved` | Réglages enregistrés. | تم حفظ الإعدادات. | Settings saved. |
| `admin.audit.title` | Journal d'audit | سجل التدقيق | Audit log |
| `admin.audit.from` | Du | من | From |
| `admin.audit.to` | Au | إلى | To |
| `admin.audit.actor` | Acteur (identifiant) | الفاعل (المعرّف) | Actor (identifier) |
| `admin.audit.action` | Action | الإجراء | Action |
| `admin.audit.apply` | Filtrer | تصفية | Filter |
| `admin.audit.export` | Exporter en CSV | تصدير CSV | Export as CSV |
| `admin.audit.colAt` | Date | التاريخ | Date |
| `admin.audit.colActor` | Acteur | الفاعل | Actor |
| `admin.audit.colAction` | Action | الإجراء | Action |
| `admin.audit.colOutcome` | Issue | النتيجة | Outcome |
| `admin.audit.colResource` | Ressource | المورد | Resource |
| `admin.audit.colDetail` | Détail | التفاصيل | Detail |
| `admin.audit.outcome.allowed` | Autorisé | مسموح | Allowed |
| `admin.audit.outcome.denied` | Refusé | مرفوض | Denied |
| `admin.audit.outcome.approved` | Approuvé | موافق عليه | Approved |
| `admin.audit.outcome.rejected` | Rejeté | مرفوض بقرار | Rejected |
| `admin.audit.outcome.failed` | Échec | فشل | Failed |
| `admin.audit.outcome.pending` | En cours | قيد التنفيذ | Pending |
| `admin.audit.actorKind.user` | Membre | عضو | Member |
| `admin.audit.actorKind.agent` | Agent | وكيل | Agent |
| `admin.audit.actorKind.operator` | Exploitant | مشغّل | Operator |
| `admin.audit.actorKind.system` | Système | النظام | System |
| `admin.audit.rangeTooLong` | Intervalle de 92 jours au plus. | فترة 92 يومًا كحد أقصى. | At most 92 days. |
| `admin.audit.exportTooLarge` | Plus de 100 000 lignes : réduisez l'intervalle. | أكثر من 100000 سطر: قلّص الفترة. | Over 100,000 rows: narrow the range. |
| `admin.audit.empty` | Aucun événement dans cet intervalle. | لا توجد أحداث في هذه الفترة. | No events in this range. |

### D.4.5 Exploitant (`operator.*`)
| Clé | Français | العربية | English |
|---|---|---|---|
| `operator.page.title` | Organisations de la cellule | مؤسسات الخلية | Organisations in this cell |
| `operator.page.filter` | État | الحالة | Status |
| `operator.page.empty` | Aucune organisation. | لا توجد مؤسسات. | No organisations. |
| `operator.page.colName` | Nom | الاسم | Name |
| `operator.page.colSlug` | Alias | الاسم المختصر | Slug |
| `operator.page.colStatus` | État | الحالة | Status |
| `operator.page.colCell` | Cellule | الخلية | Cell |
| `operator.page.colActions` | Actions | الإجراءات | Actions |
| `operator.tenantStatus.provisioning` | En création | قيد الإنشاء | Being set up |
| `operator.tenantStatus.active` | Active | نشطة | Active |
| `operator.tenantStatus.suspended` | Suspendue | معلّقة | Suspended |
| `operator.tenantStatus.deleting` | En suppression | قيد الحذف | Being deleted |
| `operator.tenantStatus.deleted` | Supprimée | محذوفة | Deleted |
| `operator.create.title` | Créer une organisation | إنشاء مؤسسة | Create an organisation |
| `operator.create.name` | Nom | الاسم | Name |
| `operator.create.slug` | Alias (minuscules, chiffres, tirets) | الاسم المختصر (أحرف صغيرة وأرقام وشرطات) | Slug (lowercase, digits, hyphens) |
| `operator.create.ownerEmail` | Adresse du propriétaire | بريد المالك | Owner email |
| `operator.create.locale` | Langue | اللغة | Language |
| `operator.create.submit` | Créer | إنشاء | Create |
| `operator.create.slugTaken` | Cet alias est déjà pris. | هذا الاسم المختصر مستخدم. | This slug is already taken. |
| `operator.provisioning.status` | Création en cours : {done} étape(s) sur {total} | الإنشاء جارٍ: {done} من {total} مراحل | Setup in progress: {done} of {total} steps |
| `operator.provisioning.failed` | La création a échoué. Relancez la même demande : rien ne sera dupliqué. | فشل الإنشاء. أعد الطلب نفسه: لن يُكرَّر شيء. | Setup failed. Resend the same request: nothing will be duplicated. |
| `operator.resource.pending` | En cours | قيد التنفيذ | In progress |
| `operator.resource.ready` | Prête | جاهزة | Ready |
| `operator.resource.failed` | En échec | فاشلة | Failed |
| `operator.resource.deleted` | Supprimée | محذوفة | Deleted |
| `operator.suspend.button` | Suspendre | تعليق | Suspend |
| `operator.suspend.reasonLabel` | Motif (1 à 200 caractères) | السبب (من 1 إلى 200 حرف) | Reason (1 to 200 characters) |
| `operator.suspend.confirm` | Suspendre {name} ? Ses membres et ses agents seront bloqués. | تعليق {name}؟ سيُمنع أعضاؤها ووكلاؤها. | Suspend {name}? Its members and agents will be blocked. |
| `operator.support.button` | Demander un accès support | طلب وصول الدعم | Request support access |
| `operator.support.title` | Accès support en lecture | وصول الدعم للقراءة | Read-only support access |
| `operator.support.reasonLabel` | Motif visible du propriétaire | سبب يطّلع عليه المالك | Reason shown to the owner |
| `operator.support.hoursLabel` | Durée (heures) | المدة (بالساعات) | Duration (hours) |
| `operator.support.requested` | Demande envoyée au propriétaire de l'organisation. | أُرسل الطلب إلى مالك المؤسسة. | Request sent to the organisation owner. |
| `operator.supportHoursRange` | Entre 1 et 24 heures. | بين 1 و24 ساعة. | Between 1 and 24 hours. |

### D.4.6 Erreurs (`errors.<code>`) — les 32 codes émis par le socle (`P1-T046/5`)
| Clé | Français | العربية | English |
|---|---|---|---|
| `errors.auth.unauthenticated` | Vous n'êtes pas connecté. | لم تسجّل الدخول. | You are not signed in. |
| `errors.auth.token_expired` | Votre session a expiré. | انتهت صلاحية جلستك. | Your session has expired. |
| `errors.auth.mfa_required` | Cette action demande une confirmation par le second facteur. | يتطلّب هذا الإجراء التأكيد بالعامل الثاني. | This action requires second-factor confirmation. |
| `errors.forbidden.cross_tenant` | Introuvable. | غير موجود. | Not found. |
| `errors.forbidden.role` | Votre rôle ne permet pas cette action. | دورك لا يسمح بهذا الإجراء. | Your role does not allow this action. |
| `errors.forbidden.scope` | Cet agent n'a pas la permission nécessaire. | لا يملك هذا الوكيل الإذن اللازم. | This agent lacks the required permission. |
| `errors.forbidden.grant` | Cette ressource n'a pas été confiée à l'agent. | لم يُعهد بهذا المورد إلى الوكيل. | This resource was not entrusted to the agent. |
| `errors.forbidden.policy` | Un réglage de l'organisation interdit cette action. | أحد إعدادات المؤسسة يمنع هذا الإجراء. | An organisation setting forbids this action. |
| `errors.forbidden.agent_inactive` | L'agent est suspendu, terminé, ou son mandant a quitté l'organisation. | الوكيل معلّق أو منتهٍ أو غادر موكِّله المؤسسة. | The agent is suspended or ended, or its principal left the organisation. |
| `errors.forbidden.agent_cannot_approve` | Seul un membre humain désigné peut décider. | لا يبتّ إلا عضو بشري معيّن. | Only a designated human member can decide. |
| `errors.not_found` | Introuvable. | غير موجود. | Not found. |
| `errors.validation.invalid` | Valeur non valide. | قيمة غير صالحة. | Invalid value. |
| `errors.conflict.duplicate` | Cet élément existe déjà ou a déjà été traité. | هذا العنصر موجود أو عولج مسبقًا. | This item already exists or was already handled. |
| `errors.conflict.idempotency_mismatch` | Même demande rejouée avec des valeurs différentes. | أُعيد الطلب نفسه بقيم مختلفة. | Same request replayed with different values. |
| `errors.approval.required` | Cette action demande une approbation. | يتطلّب هذا الإجراء موافقة. | This action requires approval. |
| `errors.approval.rejected` | La demande a été refusée. | رُفض الطلب. | The request was rejected. |
| `errors.approval.expired` | L'échéance de la demande est dépassée. | انقضى أجل الطلب. | The request deadline has passed. |
| `errors.approval.digest_mismatch` | Les valeurs ont changé depuis l'approbation : nouvelle approbation nécessaire. | تغيّرت القيم منذ الموافقة: يلزم موافقة جديدة. | Values changed since approval: a new approval is needed. |
| `errors.approval.consumed` | Cette approbation a déjà servi. | استُعملت هذه الموافقة من قبل. | This approval has already been used. |
| `errors.approval.sensitive_in_batch` | Une demande sensible ne se décide pas en lot. | لا يُبتّ في طلب حسّاس ضمن دفعة. | A sensitive request cannot be decided in a batch. |
| `errors.budget.exceeded` | Le budget de l'exécution est atteint. | بلغ التنفيذ حدّ ميزانيته. | The run budget is exhausted. |
| `errors.quota.exceeded` | Le plafond mensuel de l'organisation est atteint. | بلغت المؤسسة حدّها الشهري. | The organisation's monthly cap is reached. |
| `errors.rate.limited` | Trop de demandes. Réessayez dans un instant. | طلبات كثيرة جدًا. أعد المحاولة بعد قليل. | Too many requests. Try again shortly. |
| `errors.source.too_large` | Contenu trop volumineux. | المحتوى كبير جدًا. | Content too large. |
| `errors.data.row_limit` | Trop de lignes : réduisez la sélection. | أسطر كثيرة جدًا: قلّص التحديد. | Too many rows: narrow the selection. |
| `errors.data.query_rejected` | Requête refusée : lecture seule, une seule instruction. | رُفض الاستعلام: قراءة فقط وتعليمة واحدة. | Query rejected: read-only, single statement. |
| `errors.data.query_timeout` | La requête a dépassé 10 secondes. | تجاوز الاستعلام 10 ثوانٍ. | The query exceeded 10 seconds. |
| `errors.run.not_cancellable` | Cette exécution est déjà terminée. | هذا التنفيذ منتهٍ بالفعل. | This run has already finished. |
| `errors.step.uncertain` | Le résultat d'une action externe est inconnu : vérifiez-le avant toute relance. | نتيجة إجراء خارجي غير معروفة: تحقّق منها قبل أي إعادة. | An external action's outcome is unknown: check it before any retry. |
| `errors.task.expired` | La tâche navigateur n'a pas été prise à temps. | لم تُستلم مهمة المتصفح في الوقت المحدد. | The browser task was not picked up in time. |
| `errors.upstream.unavailable` | Un service est momentanément indisponible. | إحدى الخدمات غير متاحة مؤقتًا. | A service is temporarily unavailable. |
| `errors.internal` | Erreur inattendue. | خطأ غير متوقع. | Unexpected error. |

`errors.forbidden.cross_tenant` et `errors.not_found` ont volontairement le même texte : l'interface ne révèle pas plus que la route.

### D.4.7 Notifications de P1 et résumé d'approbation
Paramètres : ceux de B.4.1 seulement. `kind` est rendu par `shell.runKind.<kind>` (ou `inbox.kind.<kind>` pour une approbation) avant formatage, sous le nom `kindLabel` ; `errorCode` par `errors.<code>`, sous le nom `errorLabel`.
| Clé | Français | العربية | English |
|---|---|---|---|
| `notifications.approval.requested.title` | Approbation demandée | طلب موافقة | Approval requested |
| `notifications.approval.requested.body` | Une demande « {kindLabel} » attend votre décision. | طلب «{kindLabel}» بانتظار قرارك. | A "{kindLabel}" request awaits your decision. |
| `notifications.approval.decided.title` | Demande décidée | تم البتّ في الطلب | Request decided |
| `notifications.approval.decided.body` | {decision, select, approve {La demande a été approuvée.} other {La demande a été refusée.}} | {decision, select, approve {تمت الموافقة على الطلب.} other {رُفض الطلب.}} | {decision, select, approve {The request was approved.} other {The request was rejected.}} |
| `notifications.run.done.title` | Exécution terminée | اكتمل التنفيذ | Run finished |
| `notifications.run.done.body` | « {kindLabel} » s'est terminé avec succès. | اكتمل «{kindLabel}» بنجاح. | "{kindLabel}" finished successfully. |
| `notifications.run.failed.title` | Exécution en échec | فشل التنفيذ | Run failed |
| `notifications.run.failed.body` | « {kindLabel} » a échoué : {errorLabel} | فشل «{kindLabel}»: {errorLabel} | "{kindLabel}" failed: {errorLabel} |
| `notifications.run.stopped_budget.title` | Budget atteint | بلوغ الميزانية | Budget reached |
| `notifications.run.stopped_budget.body` | « {kindLabel} » s'est arrêté : budget d'étapes, de jetons ou de minutes atteint. | توقّف «{kindLabel}»: بلغ حدّ الخطوات أو الرموز أو الدقائق. | "{kindLabel}" stopped: step, token or minute budget reached. |
| `notifications.member.joined.title` | Nouveau membre | عضو جديد | New member |
| `notifications.member.joined.body` | Un membre a rejoint l'organisation avec le rôle {roleLabel}. | انضمّ عضو إلى المؤسسة بدور {roleLabel}. | A member joined the organisation as {roleLabel}. |
| `notifications.quota.reached.title` | Plafond mensuel atteint | بلوغ الحد الشهري | Monthly cap reached |
| `notifications.quota.reached.body` | {quota, select, monthlyTokenCap {Le plafond de jetons d'IA} other {Le plafond d'étapes d'agents}} est atteint pour {month}. | {quota, select, monthlyTokenCap {بُلغ حدّ رموز الذكاء الاصطناعي} other {بُلغ حدّ خطوات الوكلاء}} لشهر {month}. | {quota, select, monthlyTokenCap {The AI token cap} other {The agent step cap}} is reached for {month}. |
| `notifications.support_access.requested.title` | Demande d'accès support | طلب وصول الدعم | Support access request |
| `notifications.support_access.requested.body` | L'exploitant demande un accès en lecture de {hours} h. Vous seul pouvez l'accorder. | يطلب المشغّل وصولًا للقراءة مدته {hours} ساعة. أنت وحدك من يمكنه منحه. | The operator requests {hours} h of read access. Only you can grant it. |
| `notifications.generic.title` | Nouvelle notification | إشعار جديد | New notification |
| `notifications.generic.body` | Ouvrez la boîte pour voir le détail. | افتح الصندوق للاطلاع على التفاصيل. | Open the inbox for details. |
| `approvals.summary.support_access` | Accès support en lecture pendant {hours} h | وصول الدعم للقراءة لمدة {hours} ساعة | Read-only support access for {hours} h |

`roleLabel` = `shell.role.<role>`. Les textes des courriels (`email-texts.ts`, P1-T061) sont tenus à part, côté `api`, avec les mêmes paramètres ; ils ne lisent pas ces fichiers.

## D.5 Jeux de données de test

Tous les jeux vivent dans les fichiers de test ou dans `services/api/test/helpers/` ; aucun ne sort d'un fichier de test (C.0.2). Identifiants et adresses fictifs ; aucune donnée réelle.

### D.5.1 DS-01 — Deux organisations, huit membres (`services/api/test/helpers/tenants.ts`, P1-T023)
| Objet | Organisation A | Organisation B |
|---|---|---|
| `tenantId` | `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11` | `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c22` (décision, D.10 point 6) |
| `slug`, `name` | `societe-pilote`, « Société Pilote » | `be-sfax`, « Bureau d'études Sfax » |
| `status`, `locale` | `active`, `fr` | `active`, `ar` |
| `owner` | Salma `5b8f0c1e-2a34-4d6f-8e90-1a2b3c4d5e6f`, `salma@pilote.example`, `mfa: true` | Hédi, `hedi@be-sfax.example`, `mfa: true` |
| `admin` | Amine, `amine@pilote.example`, `mfa: true` ; variante `mfa: false` pour les refus MFA | Rim, `rim@be-sfax.example` |
| `member` | Karim `7c9a1d2f-3b45-4e70-9fa1-2b3c4d5e6f70`, `karim@pilote.example`, `mfa: false` | Nour, `nour@be-sfax.example` |
| `guest` | Sami, `sami@pilote.example` | Lina, `lina@be-sfax.example` |
Identifiants des membres autres que Salma et Karim : UUID v7 tirés par `newId()` à la création du jeu, rendus par le module. Un jeton signé par membre (émetteur de test `https://id.aziz.localhost/realms/aziz`, audience `api`, `azp = portal`, `acr` selon `mfa`). Pièges : Karim existe aussi dans B avec le rôle `guest` (même `sub`, deux adhésions) pour prouver que le rôle vient de l'adresse et non du jeton ; Sami n'a aucune adhésion dans B ; une troisième organisation `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c33` reste `provisioning` (CL-007, CL-139).

### D.5.2 DS-02 — Exploitant et cellules
- Exploitant `9e1b3f50-5d67-4092-b1c3-4d5e6f708192`, `ops@aziz.example`, `mfa: true`, inscrit par `AZIZ_AUTH_BOOTSTRAP_OPERATOR` (`P1-T049/1`) ; variante `disabled_at` posé (`P1-T049/2`).
- Cellules : `c1` (`aziz.localhost`, `active`, `max_accounts = 5000`) ; pour P1-T069 : `c2` (`c2.aziz.localhost`), 30 organisations dans `c1`, 10 dans `c2`, puis `c2` en `full` puis `draining`.

### D.5.3 DS-03 — Jetons piégés (`services/api/test/helpers/tokens.ts`, P1-T022)
| Jeton | Construction | Attendu |
|---|---|---|
| T-ok | RS256, clé de test, `iss` de la cellule, `aud = api`, `exp` dans 5 min | sujet résolu |
| T-none | en-tête `alg: none`, signature vide | `bad_algorithm` |
| T-hs | `HS256` signé avec le PEM de la clé publique comme secret | `bad_algorithm` |
| T-iss | `iss = https://id.c2.aziz.localhost/realms/aziz` | `wrong_issuer` |
| T-aud | `aud = account` | `wrong_audience` |
| T-kid | même `kid`, autre clé privée | `bad_signature` |
| T-garbage | `abc.def` | `malformed` |
| T-exp | `exp` passé d'une seconde | `auth.token_expired`, aucun audit |
| T-azr | `azr_` + 43 caractères aléatoires | `/api` : `auth.unauthenticated` ; façade : `unknown_run_token` |
| T-rot | nouveau `kid` publié après le démarrage | accepté après un rechargement |

### D.5.4 DS-04 — Exécutions, approbations, outils d'essai
- Exécutions de A : `import` de Karim (`running`) ; `import` de Salma (`done`) ; `agent` d'agent `0193f2e0-aaaa-7bbb-8ccc-0d1e2f3a4b5c`, mandant Salma (`waiting_approval`, `waiting_until` dans 72 h) ; `provision` système (`done`) ; `assistant` de Karim (`done`, sans notification attendue).
- Étapes : 3 étapes pour l'exécution d'agent, `payload` daté de 29 et 31 jours pour la purge (`P1-T041/4`).
- Approbations : `tool_call` `data.write_rows` désignant Karim (`approver_user_ids = [Karim]`), `args = { table: 'factures', ops: [ { op: 'insert', values: { numero: 'F-2027-031', montant_ttc: 1190.5 } } ] }` ; une `pending` échue depuis 1 h ; une `support_access` (`is_sensitive = true`) ; un lot de 12 lignes de même `batchId` dont 3 déjà décidées, et une variante avec une ligne sensible et une autre désignant Amine.
- Outils d'essai de B.2.6 (`test.read_note`, `test.write_note`, `test.send_note`) sur une table temporaire `test_notes (tenant_id, id, text)` créée par le test ; agent d'essai à `scopes = ['files:read','files:write','external:send']`, `approvalScopes = ['files:write']`, octroi `table` `factures` seulement.
- Table `agent_hires` minimale créée par le test de P1-T036 (colonnes de A.5.6), jamais par une migration de P1.

### D.5.5 DS-05 — Provisionnement, invitations, annuaire
- Étapes factices `fake_a` (réussit), `fake_b` (échoue au premier passage, réussit au second) inscrites par le test dans `provisionSteps` (`P1-T037/3`, `P1-T066/3`).
- Demande type : `{ name: 'Société Pilote', slug: 'societe-pilote', ownerEmail: 'salma@pilote.example', locale: 'fr' }` ; variante même slug, `name: 'Autre'` (`conflict.duplicate`).
- Lot d'invitations : `['karim@pilote.example', 'Leila@Pilote.example', 'leila@pilote.example']` ; 40 adresses `membre01@pilote.example` à `membre40@pilote.example` ; 501 adresses ; adresse mal formée en position 3.
- Fichier d'import du portail : `a@x.tn; B@x.tn\nb@x.tn,,c@x` (`P1-T056/1`).
- Faux Keycloak d'administration (P1-T038) : état en mémoire du test ; variante « compte existant » pour `karim@pilote.example` ; variante « injoignable ».
- Annuaire en masse (P1-T068) : fichier de 1 000 lignes `nom-0001;org-0001;owner-0001@synth.example;fr` à `…-1000`, une ligne sur 7 en `ar`, deux étapes factices ; interruption à la ligne 400.

### D.5.6 DS-06 — Audit, usage, fatigue, secrets
- Audit : 5 lignes datées de la veille UTC (dont une `auth.token_rejected` à `tenant_id` nul) pour l'ancre (`P1-T041/1`) ; une 6e ajoutée après coup ; 100 001 lignes générées par `generate_series` pour le plafond d'export (`P1-T054/7`) ; une valeur de `detail` `=SOMME(A1)` pour la neutralisation (`P1-T054/6`).
- Usage : `monthlyAgentSteps = 10`, 9 puis 11 puis 12 étapes en juin 2027 ; une étape à `2027-06-30T23:30:00Z` (`P1-T063`).
- Fatigue : 30 accords de Karim un même jour, `latencyMs` médian 1 800 (`P1-T062/7`).
- Secrets : clés `master-1` et `master-2` (32 octets en base64) dans un dossier temporaire ; secret `ai_api_key` de valeur `sk-test-123` ; valeur `sk-live-xyz123` pour P1-T053 (jamais dans un journal : le test cherche cette chaîne dans toute la sortie).

## D.6 Critères d'acceptation par jalon

Un jalon de P1 est accepté quand chacun de ses critères est vrai sur `main`, prouvé par le test cité, à l'étage de CI indiqué (« local », « pile », « fil rouge », C.0.5).

### M0 — Dépôt, contrats, pile
- **AC-M0-1.** Étant donné un clone neuf du dépôt, quand on lance `pnpm install` puis `pnpm run ci:1`, alors typecheck, lint, tests unitaires et garde-licences passent, et aucune dépendance n'a exécuté de script d'installation. Preuve : P1-T001, P1-T002 (local).
- **AC-M0-2.** Étant donné une dépendance sous SSPL ou une image `postgres:18` sans empreinte, quand la CI tourne, alors elle échoue en nommant le paquet ou l'image. Preuve : `P1-T002/5`, `P1-T002/6`.
- **AC-M0-3.** Étant donné `init-dev.sh` puis `docker compose up -d --wait`, quand on interroge `https://aziz.localhost`, `https://office.aziz.localhost`, `https://id.aziz.localhost`, alors les trois répondent en TLS, et `aziz_app` n'est ni super-utilisateur, ni `BYPASSRLS`, ni héritier de `aziz_prov`. Preuve : `P1-T008/2`, `P1-T008/3`, `P1-T008/4` (pile).
- **AC-M0-4.** Étant donné un Keycloak vide, quand `apply-realm.ts` est joué deux fois, alors le second passage n'écrit rien et `revokeRefreshToken` vaut faux. Preuve : `P1-T009/2`, `P1-T009/3`.
- **AC-M0-5.** Étant donné un sujet de A et une ressource de B, quand on appelle `authorize`, alors la décision est `forbidden.cross_tenant`, pour toute action. Preuve : `P1-T005/1`.

### M1 — Fil rouge sur Compose
- **AC-M1-1. Isolation.** Étant donné la base migrée avec les tables de toutes les parties, quand `isolation.test.ts` tourne, alors aucune table portant `tenant_id` ne manque de `FORCE ROW LEVEL SECURITY` ni de `tenant_isolation`, et `aziz_app` n'est propriétaire de rien. Preuve : `P1-T014/1`, `P1-T014/3` (pile, à chaque fusion).
- **AC-M1-2. Routes.** Étant donné le catalogue complet des routes, quand chacune est appelée avec le jeton d'un membre de B sur l'adresse de A, alors chacune répond `404`. Preuve : `P1-T023/8` (pile).
- **AC-M1-3. Provisionnement.** Étant donné le script `provision-tenant.ts` avec l'organisation de DS-05, quand la tâche `provision.tenant` s'exécute, alors l'organisation passe `active` en 120 s au plus, l'adresse de l'`owner` n'apparaît ni dans `runs.input`, ni dans l'audit, ni dans l'annuaire, et une invitation `owner` `pending` existe. Preuve : `P1-T037/1`, `P1-T037/2`, `P1-T037/4`, `P1-T047/1` (fil rouge).
- **AC-M1-4. Première connexion.** Étant donné le courriel d'invitation reçu dans Mailpit, quand Salma pose son mot de passe, configure son second facteur et se connecte, alors elle arrive dans la coquille de « Société Pilote » en français, et en arabe avec `html[dir=rtl]`. Preuve : `P1-T047/2`, `P1-T047/3` (fil rouge).
- **AC-M1-5. Approbation.** Étant donné un agent d'essai dont `approvalScopes` contient `files:write`, quand il appelle `test.write_note`, alors le résultat est `pending_approval` ; quand Karim, désigné, approuve dans la boîte, alors le rappel du même outil avec `ctx.approvalId` écrit une fois, et tout rappel suivant rend `approval.consumed` ; avec d'autres arguments, il rend `approval.digest_mismatch`. Preuve : `P1-T034/1`, `P1-T034/3`, `P1-T034/4`, `P1-T048/5`.
- **AC-M1-6. Jamais un agent.** Étant donné une approbation `pending`, quand un sujet non humain tente de la décider, alors la réponse est `403 forbidden.agent_cannot_approve` et un `approval.decided` d'issue `denied` est écrit. Preuve : `P1-T030/7`.
- **AC-M1-7. Idempotence.** Étant donné un outil d'écriture, quand il est rappelé avec la même clé et les mêmes arguments, alors le résultat enregistré est rendu sans second effet ni second `tool.called` ; avec d'autres arguments, `conflict.idempotency_mismatch`. Preuve : `P1-T033/6`, `P1-T033/7`.
- **AC-M1-8. Règle des trois.** Étant donné une exécution qui a lu `test.read_note`, quand elle appelle `test.send_note` sans `external:send` dans ses `approvalScopes`, alors le résultat est `pending_approval` et les deux teintes restent vraies. Preuve : `P1-T034/7`.
- **AC-M1-9. Audit.** Étant donné une action refusée ou accordée, quand elle est jouée, alors son événement est écrit dans la transaction de l'effet, sans clé hors liste, et `aziz_app` ne peut ni le modifier ni le supprimer ; l'ancre du jour est calculée à 00:10 UTC. Preuve : `P1-T019/1`, `P1-T019/4`, `P1-T017/3`, `P1-T041/1`.
- **AC-M1-10. Pastille.** Étant donné une approbation demandée à Salma, quand elle ouvre le portail, alors la pastille affiche 1 ; après accord et marquage, 0. Preuve : `P1-T048/5`.

### M2 — Pilote réel
- **AC-M2-1.** Étant donné Salma avec MFA, quand elle invite 40 adresses en un envoi, alors 40 invitations et 40 tâches `notify.email` sont créées dans une transaction, sans aucune adresse dans l'audit. Preuve : `P1-T051/8`, `P1-T051/2`.
- **AC-M2-2.** Étant donné Karim membre, quand Salma le retire, alors `memberRemoved` est appelé avant l'écriture de l'adhésion, le jeton encore valide de Karim reçoit `404` à la requête suivante, et un échec du crochet bloque le retrait en `502`. Preuve : `P1-T052/5`, `P1-T052/6`, `P1-T052/7`.
- **AC-M2-3.** Étant donné un `admin`, quand il tente de nommer un `owner` ou de retirer le dernier `owner`, alors la réponse est `403 forbidden.role` avec `details.reason` `above_own_role` ou `last_owner`. Preuve : `P1-T052/3`, `P1-T052/4`.
- **AC-M2-4.** Étant donné un exploitant, quand il demande un accès support de 4 h, alors seul l'`owner` peut l'accorder ; ensuite l'exploitant lit `GET {T}/runs` (événement `support_access.used`) et reçoit `403` sur toute écriture ; après `grantedUntil`, `404`. Preuve : `P1-T050/1` à `P1-T050/5`.
- **AC-M2-5.** Étant donné `ai.apiKey` fournie à P1-H20, quand on relit les réglages, l'audit, les journaux et la base, alors la valeur n'apparaît nulle part en clair. Preuve : `P1-T053/5`.
- **AC-M2-6.** Étant donné deux `web` et deux `worker` sur la même base, quand 100 tâches `approval.expire` et 20 invitations simultanées de la même adresse sont jouées, alors chaque effet est produit une fois. Preuve : `P1-T055/6` (pile).
- **AC-M2-7.** Étant donné un `SIGTERM`, quand une requête de 2 s est en cours, alors `/readyz` passe à `503` aussitôt, la requête finit en `200` et le processus sort avec le code 0. Preuve : `P1-T055/4`.
- **AC-M2-8.** Étant donné le portail, quand Salma invite Karim et Leila, change le rôle de Karim et retire Leila, avec montée en MFA si nécessaire, alors les trois comptes de J0 sont connectés en FR et en AR. Preuve : `P1-T056/4`, `P1-T056/5` (fil rouge).

### M3 — Flux des changements
- **AC-M3-1.** Étant donné une étape `opencloud_space` factice qui rend un changement, quand la passe `files.poll_changes` tourne, alors une tâche `index.file` est disponible en 60 s au plus, et rejouer la passe n'en crée pas d'autre. Preuve : `P1-T059/6`, `P1-T059/3`.

### M4 — Agent autonome
- **AC-M4-1.** Étant donné un déclencheur `0 6 * * 1-5` en `Africa/Tunis`, quand `syncTriggerSchedule` est appelé dans la transaction de l'écriture, alors une seule planification `agent.trigger` existe ; désactivé, elle disparaît. Preuve : `P1-T060/1`, `P1-T060/2`, `P1-T060/3`.
- **AC-M4-2.** Étant donné une notification à canal `email`, quand la tâche `notify.email` tourne, alors un courriel arrive dans Mailpit dans la langue de l'organisation, avec un seul lien vers la boîte, une seule fois. Preuve : `P1-T061/3`, `P1-T061/4`.
- **AC-M4-3.** Étant donné un lot de 12 approbations dont une sensible, quand Karim décide le lot, alors rien n'est décidé (`409`) ; sans ligne sensible, 12 décisions et 12 événements. Preuve : `P1-T062/1`, `P1-T062/2`.
- **AC-M4-4.** Étant donné 30 accords de Karim au délai médian de 1 800 ms, quand `purge.daily` tourne, alors une ligne `approval_fatigue` est écrite. Preuve : `P1-T062/7`.
- **AC-M4-5.** Étant donné `monthlyAgentSteps = 10`, quand la 11e étape est enregistrée, alors `quota.reached` part une fois et `quota.exceeded` est levée. Preuve : `P1-T063/2`, `P1-T063/3`.
- **AC-M4-6.** Étant donné un jeton d'exécution, quand l'exécution se termine, alors le jeton est refusé ; présenté sur une autre organisation, `404` et `auth.token_rejected` (`tenant_mismatch`). Preuve : `P1-T064/4`, `P1-T065/5`.

### M6, E1, E2, E3, M7
- **AC-M6-1.** Étant donné une organisation `active`, quand l'exploitant confirme sa suppression par le slug avec MFA, alors ses lignes de cellule sont effacées sauf l'audit, la ligne `tenant_settings` (`deleted`) et l'exécution, et son slug n'est plus réutilisable. Preuve : `P1-T066/2`, `P1-T066/4`, `P1-T066/5`. L'export (P1-H10) n'a pas de tâche (C.4, point ouvert 1).
- **AC-E1-1.** Étant donné 100 exécutions de 3 étapes réparties sur deux `worker`, quand l'un est tué à mi-course, alors exactement 300 écritures sont faites. Preuve : `P1-T067/2`.
- **AC-E1-2.** Étant donné une migration qui supprime ou renomme une colonne sans marque de retrait différé, quand la CI tourne, alors elle échoue. Preuve : `P1-T067/3`.
- **AC-E2-1.** Étant donné un fichier de 1 000 organisations et `--rate 20`, quand le script tourne et est interrompu puis relancé, alors 1 000 organisations sont `active`, aucune en double. Preuve : `P1-T068/4`, `P1-T068/5`.
- **AC-E2-2.** Étant donné un slug inconnu, mal formé ou d'une organisation non visible, quand on appelle l'annuaire, alors la réponse est identique (`404`). Preuve : `P1-T068/2`.
- **AC-E3-1.** Étant donné `c1` à 30 organisations et `c2` à 10, quand une organisation est créée depuis `c1`, alors la demande est refusée avec `details.cellHost` de `c2`, sans écriture. Preuve : `P1-T069/1`, `P1-T069/4`.
- **AC-M7-1.** Étant donné `docs/ops/installation-dev.md`, quand un tiers le suit sans autre aide, alors la pile démarre ; tout chemin et toute commande cités existent. Preuve : `P1-T070/1`, `P1-T070/2`, `P1-T070/3`.

## D.7 Définition de terminé et liste de contrôle de revue

### D.7.1 Une tâche est terminée quand
1. Ses tests ont été écrits d'abord et ont échoué avec le message annoncé à l'étape 1 de la tâche.
2. La commande de son champ « Vérification » rend le résultat annoncé, à l'étage annoncé ; un test sauté faute de base compte comme un échec sous `REQUIRE_DB=1`.
3. `isolation.test.ts` et `routes-cross-tenant.test.ts` restent verts.
4. Son critère « Terminé quand » est observable.
5. Un seul commit, au message du champ « Commit » ; `docs/avancement/P1.md` passe la tâche à « faite ».

### D.7.2 Liste de contrôle, appliquée par l'agent avant d'ouvrir la demande de fusion du soir
La fusion dans `main` est automatique dès que l'intégration continue est verte (addendum, point 14). Personne ne relit après l'agent : chaque case est vérifiée par lui, et cochée dans la description de la demande.

Périmètre et méthode
- [ ] Seuls des fichiers de P1 ou des fichiers partagés par ajout seulement sont touchés ; aucun fichier gelé (C.0.3).
- [ ] Un commit par tâche ; chaque tâche citée dans la description avec son identifiant `P1-Txxx`.
- [ ] Aucun test affaibli, sauté, commenté ou désactivé ; aucun `.only`.
- [ ] Toute simplification porte `// piggy: <limite> ; <voie de montée>` ; tout repli d'essai porte `// piggy: repli <Sx> ; …`.
- [ ] Aucun symbole d'une autre partie écrit à sa place ; doublures seulement dans les fichiers de test.

Isolation et droits
- [ ] Toute nouvelle table portant `tenant_id` a `ENABLE`, `FORCE`, `tenant_isolation`, et ses droits de A.5.1 ; aucune table sur une partition ni dans un schéma `t_<hex>`.
- [ ] Toute nouvelle route déclare `config.right`, son schéma d'entrée (`additionalProperties: false`) et de sortie ; son `{tenantId}` vient de l'adresse.
- [ ] Toute écriture passe par une des quatre portes ; aucun import de `pg` ni de `tx.ts` hors de `platform/db/` et `platform/auth/`.
- [ ] Aucune lecture de base ni appel réseau dans `authorize()`.
- [ ] Aucun appel réseau dans une transaction ouverte.

Approbations, idempotence, exécutions
- [ ] Une décision d'approbation n'est possible qu'à un humain désigné ; `args_digest` calculé par le serveur ; `consumed_at` posé dans la transaction de l'effet.
- [ ] Toute écriture d'outil exige `idempotencyKey` ; tout effet hors base a son événement `pending` avant.
- [ ] Aucun module hors P1 n'écrit dans `runs`, `run_steps`, `approvals`, `notifications`, `audit_events`, `idempotency_keys` (addendum, point 2).

Traces et secrets
- [ ] Aucune adresse, valeur saisie, jeton, clé, texte de document ou invite de modèle dans une ligne de journal, un `detail` d'audit, `runs.input`, `runs.result` ou une notification.
- [ ] Toute clé de `detail` nouvelle figure dans `AUDIT_DETAIL_KEYS`.
- [ ] Aucun secret dans le dépôt (`git ls-files infra/compose/secrets` vide).

Échelle et exploitation
- [ ] Aucun état en mémoire entre deux requêtes ou tâches (N-07) ; aucun `setInterval`.
- [ ] Toute migration est compatible N-1 (`check-migrations.ts` vert).
- [ ] Toute nouvelle variable suit `AZIZ_<MODULE>_<NOM>`, figure dans `config.ts` et `.env.example`.

Interface
- [ ] Aucune chaîne visible en dur ; toute clé nouvelle existe dans `fr.json`, `ar.json`, `en.json` (`messages.test.ts` vert).
- [ ] CSS à propriétés logiques seulement (`check-css-logical.ts` vert).
- [ ] Écran nouveau : états chargement, vide, erreur ; vérifié en `ar` avec `dir="rtl"`.
- [ ] Dépendance nouvelle : ligne dans A.8, licence admise, verrou régénéré par `pnpm install`.

## D.8 Observabilité

### D.8.1 Journaux (sortie standard, JSON, sans contenu)
| Ligne | Écrite par | Champs | Jamais |
|---|---|---|---|
| Requête HTTP | `web.ts` | `requestId`, `tenantId`, `route` (gabarit), `method`, `status`, `ms`, `subjectKind`, `via` | corps, valeur de requête, `Authorization`, `Cookie`, adresse |
| Tâche de file | `handle()` | `queue`, `jobId`, `tenantId`, `runId`, `ms`, `outcome`, `attempt` | charge utile |
| `system_tx` | `withSystem` | `reason`, `ms`, `ok` | requête SQL, paramètres |
| `skipped_tenant_inactive` | `handle()` | `queue`, `tenantId` | — |
| `audit_anchor` | P1-Q03 | `day`, `rowCount`, `digest` | lignes d'audit |
| `audit_anchor_mismatch` (niveau `error`) | P1-Q03 | `day`, `rowCount`, ancienne et nouvelle empreinte | — |
| `audit_partitions_low` (niveau `error`) | P1-Q08 | nombre de partitions à venir | — |
| `approval_fatigue` | P1-Q08 | `tenantId`, `userId`, `day`, `approvals`, `medianLatencyMs` | contenu des approbations |
| Erreur `internal` | gestionnaire d'erreurs | `requestId`, pile | message d'une exception contenant une valeur (`P1-T012/4`) |

### D.8.2 Métriques
P1 n'expose pas de route `/metrics` en version 1 : aucune tâche de C ne la porte (D.10, point 7). Les métriques sont dérivées par la supervision de P5 des lignes de journal ci-dessus et des sondes :
| Métrique | Source | Lecture |
|---|---|---|
| Requêtes par route et par statut, durée au 95e centile | ligne « Requête HTTP » (`route`, `status`, `ms`) | taux de `5xx`, latence |
| Rejets d'identité | `status = 401` et `403` par route | pic d'attaque ou d'expiration |
| Tâches par file : succès, échecs, tentatives, durée | ligne « Tâche de file » | file bloquée, gestionnaire en échec |
| Tâches ignorées pour organisation inactive | `skipped_tenant_inactive` | suspension effective |
| Disponibilité | `GET /readyz` de chaque réplique (`checks.db`, `schema`, `keys`) | réplique sortie du service |
| Durée des transactions système | `system_tx.ms` | purge ou provisionnement lents |
| Accords par membre et par jour, délai médian | `approval_fatigue` | fatigue |

### D.8.3 Alertes (posées par P5, seuils fixés ici)
| Alerte | Condition | Gravité |
|---|---|---|
| Ancre d'audit divergente | une ligne `audit_anchor_mismatch` | critique |
| Ancre non exportée | `audit_anchors.exported_at` nul pour un jour de plus de 48 h (requête de P5 sous `aziz_prov`) | haute |
| Partitions d'audit basses | une ligne `audit_partitions_low` | haute |
| Erreurs serveur | plus de 1 % de `5xx` sur 5 minutes, ou plus de 10 `internal` en 5 minutes | haute |
| Réplique non prête | `/readyz` à `503` plus de 2 minutes hors déploiement | haute |
| File en échec | plus de 5 échecs définitifs d'une même file en 15 minutes | moyenne |
| Provisionnement en échec | tâche `provision.tenant` en échec définitif | moyenne |
| Courriels en échec | 5 tentatives épuisées sur `notify.email` | moyenne |
| Fatigue d'approbation | une ligne `approval_fatigue` | basse (information de l'`owner` par l'exploitant) |
| Rejets d'identité | plus de 100 réponses `401` par minute sur une cellule | moyenne |

## D.9 Fiches d'exploitation

**FE-01 — Organisation bloquée en `provisioning`.** Signe : P1-H07 rend `provisioning` depuis plus de 15 min ; exécution `provision` `failed`. Diagnostic : P1-H07 indique la ressource `failed` ; lignes de journal de la tâche `provision.tenant` (`outcome`, `attempt`) ; `/readyz` d'OpenCloud ou de Keycloak selon l'étape. Remède : réparer la brique, puis rejouer P1-H05 avec le même corps : la tâche est remise en file, chaque étape cherche avant de créer, rien n'est dupliqué.

**FE-02 — Courriel d'invitation non reçu.** Diagnostic : P1-H17 montre l'invitation `pending` ; `kc_user_id` nul en base = la tâche n'a pas abouti (journal de `notify.email`, `upstream.unavailable`) ; non nul = Keycloak a reçu la demande (vérifier le relais SMTP du realm). Remède : renvoyer par P1-H16 avec la même adresse (même `invitationId`, même clé de tâche) ; invitation `expired` : nouvelle invitation.

**FE-03 — Retrait d'un membre refusé en `502`.** Cause : crochet `memberRemoved` en échec (OpenCloud injoignable). Le membre garde son adhésion : c'est voulu. Remède : rétablir OpenCloud et rejouer le retrait ; en urgence, suspendre l'organisation n'est pas un remède (tout le monde est bloqué) ; la coupure d'accès aux fichiers ne se fait que par le crochet.

**FE-04 — Exécution restée en `waiting_approval` après un accord.** Diagnostic : approbation `approved` ? `resumeRun` a remis une tâche sur la file du genre (journal de la décision) ; la file du genre a-t-elle un gestionnaire (P4 pour `run.step`) ? Remède : gestionnaire absent → attendre la partie propriétaire ; tâche perdue → l'échéance `approval.expire` arrête l'exécution en `stopped_expired`, relancer depuis la partie propriétaire.

**FE-05 — Après l'arrêt brutal d'une réplique.** Effet : les tâches actives restent prises jusqu'à l'échéance de leur délai (15 min pour `run.step`, `provision.tenant`), puis pg-boss les rend ; une autre réplique les reprend, relit l'état et ne refait aucun effet en base. Diagnostic : étapes `uncertain` et clés `idempotency_keys` `uncertain` de la période. Remède : aucun pour les effets en base ; pour chaque `step.uncertain`, vérifier chez la brique externe si l'effet a eu lieu, puis décider (relancer ou non) ; ne jamais remettre une clé à `done` à la main.

**FE-06 — `/readyz` à `503` après un déploiement, `schema: 'fail'`.** Cause : la tâche `migrate` n'a pas tourné ou a échoué. Diagnostic : journal de `aziz-api-migrate` ; `schema_migrations`. Remède : rejouer `migrate` (verrou consultatif, fichiers déjà appliqués ignorés) ; un fichier en échec est annulé entier : corriger par un nouveau fichier, jamais en modifiant un fichier publié.

**FE-07 — Partitions d'audit basses.** Remède : lancer `migrate` (il garantit 24 mois d'avance). Si une ligne tombe hors partition, l'action qui l'écrit échoue : c'est une panne bloquante à traiter avant toute autre.

**FE-08 — Ancre d'audit divergente.** Signe : `audit_anchor_mismatch`. Ne rien corriger. Geler les accès d'exploitation à la base de la cellule, comparer avec la copie exportée hors plateforme (P5), lister les lignes du jour par `(at, id)`, ouvrir un incident de sécurité. `audit_anchors` n'est jamais réécrite.

**FE-09 — Rotation de la clé maîtresse.** Étapes : déposer `<nouvelle>.key` à côté de l'ancienne ; passer `AZIZ_SECRETS_ACTIVE_KEY_ID` à la nouvelle ; redéployer `web` et `worker` ; `purge.daily` rescelle 1 000 secrets par nuit (`secret.rotated`) ; retirer l'ancien fichier quand plus aucun `secrets.key_id` ne la cite. Ne jamais retirer l'ancienne clé avant : ses secrets deviendraient illisibles.

**FE-10 — Clés publiques de Keycloak changées.** Effet : `kid` inconnu → un rechargement par minute au plus ; pendant ce temps, rejets `bad_signature` possibles. Remède : aucun si le rechargement réussit ; sinon vérifier `AZIZ_KEYCLOAK_INTERNAL_URL` et redémarrer `web`.

**FE-11 — Session du portail trop grosse.** Signe : cookie refusé par le navigateur, boucle de connexion. Diagnostic : taille de `__Host-aziz_session` au-delà de 3 800 octets. Remède : alléger les jetons dans le realm (aucune revendication de rôle ni de groupe) par `apply-realm.ts` ; en dernier recours, découpage en deux cookies (A.3.10).

**FE-12 — Accès support demandé.** L'`owner` reçoit `support_access.requested` ; il décide dans la boîte (E-05). L'exploitant voit l'approbation dans sa page ; chaque lecture produit `support_access.used`, visible dans l'audit de l'organisation. Fin anticipée : aucune route en version 1 ; l'accès cesse à `grantedUntil`.

**FE-13 — Plafond mensuel atteint.** Effet : `quota.exceeded` sur les étapes et les jetons ; notification une fois par mois. Remède : P6 relève le plafond par `setQuotas` ; aucune action de P1.

**FE-14 — Organisation à suspendre.** P1-H08 avec motif ; effet immédiat sur toutes les routes `{T}` et les tâches de file ; levée : procédure d'exploitation de P5 (aucune route en version 1), en écrivant d'abord la base globale puis la copie locale.

## D.10 Décisions du rédacteur et points ouverts

Décisions (aucune source ne tranchait) :
1. **Clés à segment de valeur.** Le dernier segment d'une clé qui reprend une valeur de liste fermée garde sa forme (`inbox.kind.tool_call`, `admin.audit.outcome.allowed`), même à quatre segments. Les clés à deux segments déjà fixées par C (`shell.noMembership`, `operator.supportHoursRange`) sont gardées telles quelles.
2. **Navigation d'un `guest`** : `files` et `inbox` seulement (la matrice 6.3 lui refuse données et agents). `P1-T046/1` ne teste que `member` et `admin` : le cas `guest` est à ajouter aux tests de P1-T046.
3. **Clés sans test nommé** : `shell.login.*` (écran de rappel OIDC) et `shell.home.*` (accueil) sont posées par P1-T046 avec les autres clés `shell.*` ; aucun test ne vérifie les écrans E-01 (rappel en échec) et E-03 : à ajouter à P1-T046 et P1-T048.
4. **Invitation échue** : `ensureMember` n'accepte que `expires_at > now()` (étape 2 de P1-T039), mais aucun test de P1-T039 ne le prouve ; à ajouter à P1-T039.
5. **`.npmrc`** : `ignore-scripts=true` est posé par P1-T001 sans test ; un contrôle de ce réglage est à ajouter à `scripts/check-licenses.ts` (P1-T002).
6. **Organisation B des tests** : `0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c22`, slug `be-sfax`, langue `ar` ; troisième organisation `…0c33` en `provisioning` ; Karim membre de B en `guest`. Ces pièges de DS-01 n'ont pas de test nommé hors CL-007 et CL-139 ; le cas « même `sub`, deux rôles » est à ajouter à P1-T023.
7. **Pas de `/metrics`** en version 1 : métriques dérivées des journaux par P5. Si P5 exige une route Prometheus, une tâche de P1 s'ajoute après P1-T055.
8. **`notifications.<type>.body`** : `kind`, `role` et `errorCode` sont traduits par le portail avant formatage (`kindLabel`, `roleLabel`, `errorLabel`) ; ajout des clés `shell.runKind.*`.
9. **Marquage « tout lu »** : un `POST …/read` par notification affichée, faute de route de lot (aucune n'est au catalogue).
10. **Seuils d'alerte** de D.8.3 : choisis par le rédacteur, à recaler après E1.
11. **En-tête `Authorization` absent** (CL-001) : `401` avec `WWW-Authenticate: Bearer` et sans audit, selon B.1.1 et B.7.2 (point 20) ; aucun test de P1-T022 ni de P1-T023 ne le nomme : à ajouter à `P1-T023`.

Points ouverts :
1. Export d'une organisation (P1-H10) : sans tâche tant que P5 n'a pas publié le contrat d'archive (C.4, point 1) ; aucun critère d'acceptation au-delà de AC-M6-1.
2. Page de connexion de Keycloak en arabe et en anglais : la traduction du realm (langues `fr`, `ar`, `en`, langue par défaut) n'est portée par aucun test de P1-T009 ; à ajouter à `apply-realm.ts` et à son test.
3. En-têtes `frame-ancestors`, CSP et HSTS en production : posés par l'entrée (P5) ; seuls les en-têtes de développement sont dans `next.config.ts`.
4. Valeur exacte de `acr` après second facteur et paramètres d'envoi des actions requises : à confirmer à M0 (P1-T009, P1-T038).
5. Encodage de la façade MCP 2026-07-28 : à confirmer à l'installation du SDK (P1-T065).
# P1 — Chapitre E — Raccords

## E.1 Livraisons

| symbole | tâche | remarque |
|---|---|---|
| `.github/workflows/ci.yml` | P1-T001 | fichier préexistant (vérifications du dépôt) ; étage 1 `pnpm -r` actif dès P1-T001 ; job `integration` : P1-T013 ; job `e2e` : P1-T047 |
| `AiPolicy` | P1-T003 | |
| `ApiModule` | P1-T010 | champ facultatif `resolveApiKey` : P1-T082 |
| `ApprovalDraft` | P1-T011 | |
| `AzizError` | P1-T004 | cinq codes de P6 : P1-T076 |
| `FileId` | P1-T001 | |
| `GET /api/v1/directory/{slug}` | P1-T068 | |
| `GET /healthz` | P1-T012 | |
| `GET /readyz` | P1-T055 | |
| `GET {T}/approvals/{approvalId}` | P1-T030 | aperçu = `ResourceRef` ; la partie propriétaire sert l'aperçu par sa route |
| `GET {T}/audit` | P1-T054 | |
| `GET {T}/members` | P1-T052 | |
| `GET {T}/runs` | P1-T031 | |
| `GET {T}/runs/{runId}` | P1-T031 | |
| `GET {T}/runs/{runId}/steps/{seq}` | P1-T031 | |
| `GET {T}/usage` | P1-T063 | |
| `NotificationChannel` | P1-T003 | valeurs `portal`, `email`, `extension` ; canal `sms` non prévu en version 1 (P6-T068 « à planifier ») ; signal : P6-T068 planifié |
| `PATCH {T}/settings` | P1-T053 | |
| `POST /api/v1/tenants` | P1-T049 | slug réservé `aziz-temoin-<cellId>` : P1-T085 |
| `POST {T}/approval-batches/{batchId}/decision` | P1-T062 | |
| `POST {T}/approvals/{approvalId}/decision` | P1-T030 | |
| `POST {T}/invitations` | P1-T051 | |
| `POST {T}/runs/{runId}/cancel` | P1-T031 | |
| `ProvisionStep` | P1-T037 | crochet facultatif `export` : P1-T083 |
| `ResourceRef` | P1-T003 | |
| `ResourceType` | P1-T076 | union de base : P1-T003 ; valeurs de P6 (B-0.1 de P6) : P1-T076 |
| `RunId` | P1-T001 | |
| `RunKind` | P1-T078 | union de base : P1-T003 ; `mail_import` dans le type : P1-T076, dans `runs.kind` et `RUN_QUEUES` : P1-T078 |
| `Scope` | P1-T076 | union de base : P1-T003 ; 16 portées de P6 : P1-T076 |
| `Subject` | P1-T003 | |
| `TenantSettings` | P1-T003 | |
| `ToolCallPlan` | P1-T011 | |
| `ToolHooks` | P1-T011 | |
| `ToolSpec` | P1-T003 | valeurs `server` de P6 : P1-T076 |
| `app/[locale]/operator/page.tsx` | P1-T058 | vrai chemin : `apps/portal/app/[locale]/operator/page.tsx` |
| `app/[locale]/t/[tenantId]/admin/layout.tsx` | P1-T056 | vrai chemin : `apps/portal/app/[locale]/t/[tenantId]/admin/layout.tsx` ; entrées de sous-navigation par partie : P1-T080 |
| `app/[locale]/t/[tenantId]/layout.tsx` | P1-T046 | vrai chemin : `apps/portal/app/[locale]/t/[tenantId]/layout.tsx` ; entrées de navigation par partie : P1-T080 |
| `append` | P1-T019 | |
| `apply-realm.ts` | P1-T009 | vrai chemin : `infra/keycloak/apply-realm.ts` |
| `approvals` | P1-T018 | table |
| `apps/portal/app/[locale]/t/[tenantId]/layout.tsx` | P1-T046 | entrées de navigation par partie : P1-T080 |
| `apps/portal/components/shell/error-message.tsx` | P1-T046 | lecture de la sous-clé `_` (arbitrage 8) : P1-T075 |
| `apps/portal/components/ui/` | P1-T043 | |
| `apps/portal/components/ui/button.tsx` | P1-T043 | |
| `apps/portal/components/ui/table.tsx` | P1-T043 | |
| `apps/portal/lib/api-client.ts` | P1-T045 | fonction `bffFetch` |
| `apps/portal/lib/api.ts` | P1-T045 | fonctions `apiFetch`, `ApiCallError` |
| `apps/portal/messages/fr.json` | P1-T042 | fichier partagé, ajout seul |
| `apps/portal/messages/messages.test.ts` | P1-T042 | sous-clé `_` acceptée : P1-T075 |
| `audit.anchor` | P1-T041 | file |
| `audit_events` | P1-T017 | table |
| `authorize` | P1-T005 | sujets `agent` : P1-T006 ; types de ressource de P6 : P1-T077 |
| `callTool` | P1-T033 | outils sans approbation ; approbation, effet hors base, teintes : P1-T034 |
| `canonicalJson` | P1-T004 | |
| `cells` | P1-T013 | table globale |
| `components/ui/` | P1-T043 | vrai chemin : `apps/portal/components/ui/` |
| `deprovisionTenant` | P1-T066 | |
| `digestOf` | P1-T029 | |
| `enqueue` | P1-T024 | files de P6 : P1-T078 |
| `ensureDataSchema` | P1-T040 | |
| `eslint.config.js` | P1-T002 | |
| `files.poll_changes` | P1-T059 | file |
| `finishRun` | P1-T028 | |
| `getSettings` | P1-T032 | |
| `grants` | P1-T017 | table |
| `handle` | P1-T025 | files de P6 : P1-T078 |
| `idempotency_keys` | P1-T018 | table |
| `infra/compose/Caddyfile` | P1-T008 | |
| `infra/compose/docker-compose.yml` | P1-T008 | |
| `infra/images/api/Dockerfile` | P1-T055 | |
| `infra/keycloak/apply-realm.ts` | P1-T009 | langues du realm : P1-T072 ; clients des briques et client de service `directory-admin` (P6) : P1-T079 |
| `infra/keycloak/realm-aziz.json` | P1-T009 | |
| `lib/api-client.ts` | P1-T045 | vrai chemin : `apps/portal/lib/api-client.ts` |
| `memberships` | P1-T014 | table |
| `mintRunToken` | P1-T064 | |
| `modules.ts` | P1-T010 | vrai chemin : `services/api/src/modules.ts` |
| `newId` | P1-T013 | |
| `notify` | P1-T026 | canal `email` : P1-T061 ; types de notification de P6 : P1-T078 |
| `notify.email` | P1-T081 | file : P1-T024 ; forme invitation : P1-T038 ; forme notification : P1-T061 ; forme code d'inscription sans adhésion (P6-T040) : P1-T081 |
| `open` | P1-T020 | |
| `packages/shared/src/index.ts` | P1-T001 | fichier d'assemblage, ajout seul |
| `packages/shared/src/schemas/audit-detail.ts` | P1-T007 | fichier d'assemblage, ajout seul |
| `pnpm-workspace.yaml` | P1-T001 | |
| `provisionTenant` | P1-T037 | cellule choisie : P1-T069 ; slug réservé : P1-T085 |
| `purge.daily` | P1-T041 | file ; appelle le champ `purge` de chaque module |
| `queues.ts` | P1-T078 | vrai chemin : `services/api/src/platform/queue/queues.ts`, créé par P1-T024 ; quatorze files de P6 : P1-T078 |
| `recordStep` | P1-T027 | |
| `recordUsage` | P1-T032 | plafonds : P1-T063 |
| `registerTool` | P1-T011 | |
| `requestApproval` | P1-T029 | |
| `resolveSubject` | P1-T023 | sujet exploitant sous accès support : P1-T050 ; plafond `roleCap` des clés `azk_` : P1-T082 |
| `resumeRun` | P1-T028 | |
| `run.step` | P1-T024 | contrat de la file (P1-Q04) ; gestionnaire : P4 |
| `run_steps` | P1-T018 | table |
| `runs` | P1-T018 | table ; valeur `mail_import` : P1-T078 |
| `schedule` | P1-T025 | |
| `schema_migrations` | P1-T013 | table |
| `scripts/check-licenses.ts` | P1-T002 | contrôle de `.npmrc` : P1-T071 |
| `scripts/licenses-allowlist.json` | P1-T002 | fichier partagé, ajout seul |
| `seal` | P1-T020 | |
| `secrets` | P1-T017 | table |
| `services/api/package.json` | P1-T010 | |
| `services/api/src/config.ts` | P1-T010 | fichier partagé, ajout seul |
| `services/api/src/migrate.ts` | P1-T013 | |
| `services/api/src/modules.ts` | P1-T010 | fichier partagé, ajout seul |
| `services/api/src/platform/provisioning/steps.ts` | P1-T037 | fichier partagé, ajout seul |
| `services/api/test/helpers/app.ts` | P1-T012 | |
| `services/api/test/helpers/db.ts` | P1-T013 | |
| `services/api/test/helpers/tenants.ts` | P1-T023 | |
| `services/api/test/helpers/tokens.ts` | P1-T022 | |
| `services/api/test/isolation.test.ts` | P1-T014 | |
| `services/api/test/resume-after-kill.test.ts` | P1-T067 | |
| `services/api/test/routes-cross-tenant.test.ts` | P1-T023 | |
| `setQuotas` | P1-T032 | |
| `startRun` | P1-T027 | |
| `steps.ts` | P1-T037 | vrai chemin : `services/api/src/platform/provisioning/steps.ts` |
| `subjectForRun` | P1-T035 | sujets `agent` : P1-T036 |
| `syncTriggerSchedule` | P1-T060 | |
| `tenant_resources` | P1-T014 | table |
| `tenants` | P1-T013 | table globale |
| `tests/e2e/helpers.ts` | P1-T047 | |
| `tests/e2e/playwright.config.ts` | P1-T047 | |
| `triggers` | P1-T060 | table |
| `tsconfig.base.json` | P1-T001 | |
| `usage_events` | P1-T018 | table |
| `verifyToken` | P1-T022 | jetons `azr_` : P1-T064 ; porteurs `azk_` (P6) : P1-T082 |
| `waitFor` | P1-T028 | |
| `withFreeSql` | P1-T021 | |
| `withSystem` | P1-T016 | |
| `withTenant` | P1-T015 | |
| `withTenantData` | P1-T021 | |
| `getTool` | P1-T011 | registre d'outils ; raccord architecte |
| `listTools` | P1-T011 | registre d'outils ; raccord architecte |
| `POST /api/v1/tenants/{tenantId}/support-access` | P1-T050 | raccord architecte |
| `AUDIT_DETAIL_KEYS` | P1-T007 | schémas du socle ; raccord architecte |

## E.2 Attentes de ma partie envers les autres

Une seule tâche du chapitre C porte une attente déclarée ; les autres attentes passent par des champs de `ApiModule` ou par les crochets de `ProvisionStep`, que P1 appelle sans les nommer dans « Attend d'autres parties ». Toutes sont vérifiées ci-dessous dans les chapitres C des autres parties.

| Tâche qui attend | Symbole | Ce qui a été trouvé | Conduite |
|---|---|---|---|
| P1-T036 | P4:`agent_hires` | Livré par P4-T017 (migration `202701110900__p4_agent_hires.sql`) avec `tenant_id`, `id`, `status`, `hired_by`, `scopes`, `approval_scopes`, `approver_user_ids`. Écart : P4 impose `CHECK (cardinality(approver_user_ids) BETWEEN 1 AND 10)` | Attente juste, nom inchangé. Le test 5 de P1-T036 (« liste vide → `{ role: 'admin' }` ») ne s'exerce que sur la doublure du test ; la branche reste dans `call-tool.ts` (défense en profondeur), aucun test ne la supprime |
| P1-T021 | champ `dataReaderLogin` du module `data` (P3) | `dataReaderLogin` livré par P3-T015 ; posé sur `dataModule` par P3-T033 | Attente juste. Tant que P3-T033 n'est pas dans `main`, `withFreeSql` rend `not_found` (test 9 de P1-T021) ; aucune action de P1 |
| P1-T041 | champ `purge` du module `data` (P3) | `purgeDataStudio` livré par P3-T040, posé sur le champ `purge` de `dataModule` | Là où P1/B écrit `purgeData`, lire `purgeDataStudio` (addendum, point 6). P1 n'appelle que le champ `purge` ; aucun nom à corriger dans C |
| P1-T037, P1-T039, P1-T052 | crochets `memberAdded`, `memberRemoved` des étapes | `opencloudSpaceStep` de P2 (P2-T026) ; étape `builtin_skills` avec `memberRemoved` de P4 (P4-T033) ; étapes paresseuses `brick_*` de P6 (P6-T046) qui mettent `brick.sync_member` en file | Attente juste. Les étapes de P6 n'existent qu'à M7 ; la file `brick.sync_member` est déclarée par P1-T078 |
| P1-T053 | crochet `settingsChanged` | Inscrit par P2-T048 sur `opencloudSpaceStep` | Attente juste |
| P1-T059 | crochet `changes` | `spaceChanges` et `changes` de `opencloudSpaceStep` livrés par P2-T052 | Attente juste. Forme du curseur : essai S6 (P2) |
| P1-T060 | gestionnaire de la file `agent.trigger` | Livré par P4 (gestionnaire, `fan-out.ts`, écriture de `last_fired_at` et `last_run_id`) | Attente juste ; conforme à A.5.6 (P4 écrit `last_fired_at`) |
| P1-T028 | gestionnaires des files de reprise de `RUN_QUEUES` | `run.step` (P4), `data.*` (P3), `index.file` (P2), `import.files` (P6), `browser.compile_recording` (P4) | Attente juste ; `mail.import` (P6) ajouté par P1-T078 |
| P1-T082 (E.3) | P6:`resolveApiKey` | Livré par P6-T042, signature de P6/B 1.2 : `resolveApiKey(bearer) → { tenantId, userId, roleCap, apiKeyId } \| null` | P1 l'appelle par le champ facultatif `resolveApiKey` de `ApiModule` (règle N-03 : `platform/` n'importe aucun module métier). Manque à signaler à P6 dans la demande de fusion de P1-T082 : poser `resolveApiKey` sur l'objet `ApiModule` du module `connectors` (une ligne dans son propre `index.ts`). Sans ce champ, un porteur `azk_` reçoit `401 auth.unauthenticated` |
| P1-T083 (E.3) | P5:`organisation-export` | Contrat d'archive défini par une tâche E.3 de P5 (arbitrage 2) : format, emplacement, durée de conservation | Attente déclarée dans P1-T083. Si le nom du format publié par P5 diffère, seule la constante `EXPORT_FORMAT` de `export-tenant.ts` change |
| P1-T079 (E.3) | fichiers `infra/k8s/bricks/*/realm-client.json` (P6) | Écrits par P6-T021, P6-T023, P6-T048, P6-T054 et suivantes | Lecture seule, aucun blocage : un dossier sans fichier est ignoré ; P1 n'écrit jamais sous `infra/k8s/bricks/` |

Aucune tâche de P1 n'attend un nom incorrect. Aucun renommage n'est imposé aux tâches du chapitre C.

## E.3 Tâches complémentaires

Quinze tâches, P1-T071 à P1-T085, au gabarit du chapitre C. Elles couvrent : les preuves « sans tâche » du chapitre D (D.1, D.2, D.10 : P1-T071 à P1-T075), les valeurs de listes fermées et les branchements que P6 attend du socle (P1-T076 à P1-T082), l'export d'une organisation (arbitrage 2 : P1-T083, P1-T084) et l'organisation témoin des sauvegardes (arbitrage 9 : P1-T085). La lecture de la sous-clé `_` (arbitrage 8) est P1-T075. Arbitrage 11 (fusion automatique, liste de contrôle appliquée par l'agent) : déjà appliqué par C.0.1, point 8, et D.7.2 ; aucune tâche.

Récapitulatif :

| Jalon | Tâches | Piste (C.2) | Attend une autre partie |
|---|---|---|---|
| M0 | P1-T071, P1-T072 | A, D | non |
| M1 | P1-T073, P1-T074, P1-T075 | B, D, D | non |
| M2 | P1-T076, P1-T077, P1-T078, P1-T079, P1-T080 | A, A, C, D, D | non |
| M6 | P1-T081, P1-T082, P1-T083, P1-T084, P1-T085 | C, B, C, D, C | P1-T083 : P5 |

### P1-T071 — Garde-licences : contrôle de `.npmrc`
- Jalon : M0
- Prérequis : P1-T002
- Attend d'autres parties : rien
- Parallélisable avec : P1-T072, P1-T073, P1-T074, P1-T075
- Fichiers : modifier : `scripts/check-licenses.ts` ; test : `scripts/check-licenses.test.ts`
- Consomme : `.npmrc` (posé par P1-T001), `checkLicenses`
- Produit : `checkNpmrc(text)` dans `scripts/check-licenses.ts`, appelé par `pnpm run licenses` (donc par `ci:1`)
- Tests à écrire d'abord :
  1. `ignore-scripts exigé` — `checkNpmrc('engine-strict=true\n')` → `{ ok: false, missing: ['ignore-scripts=true'] }`
  2. `réglage présent` — `checkNpmrc('ignore-scripts=true\nengine-strict=true\ninclude-workspace-root=true\n')` → `{ ok: true, missing: [] }`
  3. `valeur contraire refusée` — `checkNpmrc('ignore-scripts=false\n')` → `ok: false` ; `checkNpmrc('# ignore-scripts=true\n')` (ligne en commentaire) → `ok: false`
  4. `espaces tolérés` — `checkNpmrc('ignore-scripts = true\n')` → `ok: true`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `checkNpmrc is not a function`.
  2. `checkNpmrc` : lignes non commentées, clé et valeur séparées par `=`, espaces retirés ; exige `ignore-scripts=true` et `engine-strict=true`.
  3. `check-licenses.ts` : lit `.npmrc` à la racine avant les licences ; fichier absent ou contrôle refusé → code 1 avec `.npmrc: ignore-scripts=true manquant`.
- Vérification : local — `pnpm test && pnpm run licenses` → tests passés, code 0 ; `sed -i 's/ignore-scripts=true/ignore-scripts=false/' .npmrc && pnpm run licenses` → code 1 (remettre le fichier ensuite).
- Terminé quand : retirer `ignore-scripts=true` de `.npmrc` fait échouer l'étage 1 de l'intégration continue (SA-28 prouvé en entier).
- Commit : `chore(repo): garde .npmrc ignore-scripts dans le garde-licences`

### P1-T072 — Realm `aziz` : langues FR, AR, EN
- Jalon : M0
- Prérequis : P1-T009
- Attend d'autres parties : rien
- Parallélisable avec : P1-T071, P1-T073, P1-T074, P1-T075
- Fichiers : modifier : `infra/keycloak/apply-realm.ts`, `infra/keycloak/realm-aziz.json` ; test : `infra/keycloak/apply-realm.test.ts`
- Consomme : API d'administration REST de Keycloak (par `fetch`), faux `fetch` du test de P1-T009
- Produit : realm `aziz` avec `internationalizationEnabled: true`, `supportedLocales: ['fr','ar','en']`, `defaultLocale: 'fr'`
- Tests à écrire d'abord :
  1. `langues posées` — realm sans réglage de langue → après passage : `internationalizationEnabled === true`, `supportedLocales` deepEqual `['fr','ar','en']` (ordre indifférent), `defaultLocale === 'fr'`
  2. `rejeu sans écriture` — second passage → zéro `PUT` sur le realm
  3. `langue étrangère retirée` — realm avec `supportedLocales: ['fr','ar','en','de']` → `de` retirée, un seul `PUT`
  4. `langue transmise` — client `portal` : `ui_locales` accepté à l'autorisation (aucun réglage de client ne l'interdit ; le portail l'envoie déjà par P1-T044)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected true, got undefined` (test 1).
  2. `realm-aziz.json` : les trois champs ci-dessus.
  3. `apply-realm.ts` : comparaison et mise à jour des trois champs avec le reste du realm ; un seul `PUT` du realm quand un champ diffère.
  4. Point à confirmer par l'essai S1 : rendu droite-à-gauche du thème de connexion en arabe ; consigner le résultat en commentaire `// relevé S1 :` ; repli : thème par défaut, accepté tant que les libellés sont traduits.
- Vérification : local — `pnpm test` (racine) → 4 nouveaux tests passés ; pile — `pnpm exec tsx infra/keycloak/apply-realm.ts` deux fois → « 0 changement » au second ; `https://id.aziz.localhost/realms/aziz/account?kc_locale=ar` affiche la page en arabe.
- Terminé quand : la page de connexion de Keycloak s'affiche en arabe et en anglais selon `ui_locales` (D.10, point ouvert 2, fermé).
- Commit : `feat(infra): langues fr ar en du realm aziz`

### P1-T073 — Preuves de la garde et de la première connexion
- Jalon : M1
- Prérequis : P1-T023, P1-T039
- Attend d'autres parties : rien
- Parallélisable avec : P1-T071, P1-T072, P1-T074, P1-T075
- Fichiers : test : `services/api/src/platform/auth/test/guard-extra.int.test.ts`, `services/api/src/platform/tenants/test/me-expired.int.test.ts`
- Consomme : garde de P1-T023, `seedTenants`, `signToken`, `GET /api/v1/me`, `ensureMember`, jeu DS-01 (D.5.1)
- Produit : preuves de CL-001, de « même `sub`, deux rôles » (D.10, point 6) et du refus d'une invitation échue par `ensureMember` (SA-14 b, D.10, point 4)
- Tests à écrire d'abord :
  Jeu d'essai : DS-01 ; route d'essai `GET /api/v1/tenants/:tenantId/probe` de P1-T023 ; Karim `member` de A et `guest` de B (organisation `…0c22`, slug `be-sfax`).
  1. `en-tête absent` — `GET {T}/probe` sans `Authorization` → `401`, corps `{ code: 'auth.unauthenticated', … }`, en-tête `WWW-Authenticate: Bearer` ; aucune ligne `audit_events` écrite pendant l'appel
  2. `schéma d'autorisation inconnu` — `Authorization: Basic eDp5` → même réponse que le test 1, aucune ligne d'audit
  3. `même sub, deux rôles` — même jeton de Karim : sur A, le sujet reçu a `role: 'member'` ; sur B, `role: 'guest'` ; route d'essai à droit `member+` : A → `200`, B → `403 forbidden.role`
  4. `invitation échue refusée` — invitation `pending` de Leila, `kc_user_id` = son `sub`, `expires_at` = maintenant − 1 s → `GET /api/v1/me` → `200`, `memberships: []` ; invitation toujours `pending` ; aucune ligne `memberships`, aucun `member.joined`
  5. `invitation révoquée refusée` — même cas avec `status = 'revoked'` et `expires_at` futur → `memberships: []`
- Étapes :
  1. Écrire les tests ; les lancer ; résultat attendu : ils passent si P1-T023 et P1-T039 sont conformes à B.1.1 et B.1.3. Un test qui échoue révèle un défaut : le corriger dans le fichier de la tâche d'origine (`guard.ts`, `ensure-member.ts`) dans ce même commit, jamais en changeant l'assertion.
  2. Ajouter le cas « Karim `guest` de B » à `services/api/test/helpers/tenants.ts` s'il n'y est pas (ajout d'une ligne au jeu, sans changer les autres).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/guard-extra.int.test.ts src/platform/tenants/test/me-expired.int.test.ts` → 5 tests passés.
- Terminé quand : CL-001 et les points 4, 6 et 11 de D.10 ont un test nommé qui tourne à l'étage 2.
- Commit : `test(auth): en-tête absent, même sujet sur deux organisations, invitation échue`

### P1-T074 — Preuves du portail : navigation d'un invité, écrans E-01 et E-03
- Jalon : M1
- Prérequis : P1-T046, P1-T048
- Attend d'autres parties : rien
- Parallélisable avec : P1-T071, P1-T072, P1-T073
- Fichiers : créer : `apps/portal/app/[locale]/t/[tenantId]/home.test.tsx`, `apps/portal/app/auth/callback/callback.test.ts` ; modifier : `apps/portal/components/shell/shell.test.tsx`, `apps/portal/components/shell/nav.tsx` (si le test 1 échoue), `apps/portal/app/[locale]/t/[tenantId]/page.tsx` (si les tests 4 à 6 échouent), `apps/portal/messages/{fr,ar,en}.json` (clés `shell.login.*`, `shell.home.*` absentes)
- Consomme : `<Nav>`, page d'accueil E-03, route `/auth/callback`, clés de D.4.1
- Produit : preuves de D.10, points 2 et 3 ; clés `shell.login.callbackFailed`, `shell.login.retry`, `shell.home.title`, `shell.home.pendingApprovals`, `shell.home.openInbox`, `shell.home.nothingPending`, `shell.home.zones` présentes dans les trois langues
- Tests à écrire d'abord :
  1. `navigation d'un invité` — `<Nav role="guest">` : liens `files` et `inbox` seulement ; ni `data`, ni `agents`, ni `admin`
  2. `rappel falsifié` — `GET /auth/callback?state=autre&code=x` avec un `state` de session différent → `400`, aucun en-tête `Set-Cookie` de `__Host-aziz_session`, page rendue avec le texte de `shell.login.callbackFailed` et un lien `shell.login.retry` vers `/auth/login`
  3. `rappel en arabe` — même cas sous la langue `ar` → `<html dir="rtl">` et texte arabe de `shell.login.callbackFailed`
  4. `accueil avec approbations` — `GET {T}/approvals?mine=true` simulé à 2 éléments → titre `shell.home.title`, compteur `2`, deux lignes avec leur `summaryKey` traduite et leur échéance, lien `shell.home.openInbox` vers `/{locale}/t/{tenantId}/inbox`
  5. `accueil vide` — 0 élément → texte `shell.home.nothingPending`, liens des zones présents
  6. `accueil en erreur` — lecture des approbations en `503 upstream.unavailable` → `<ErrorMessage>` dans le seul bloc des approbations, liens des zones toujours présents
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : selon l'état du code, `Cannot find module './home.js'` ou une assertion du test 1 (`expected 2 links, got 3`) ; tout test qui passe d'emblée reste tel quel.
  2. Corriger `nav.tsx` (entrées `files`, `inbox` pour `guest`, décision D.10 point 2) et `page.tsx` (trois états de D.3.3) si leur test échoue.
  3. Ajouter les clés manquantes avec les traductions de D.4.1, dans les trois fichiers.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test components/shell/shell.test.tsx 'app/[locale]/t/[tenantId]/home.test.tsx' app/auth/callback/callback.test.ts messages/messages.test.ts` → tous passés.
- Terminé quand : les écrans E-01 (rappel en échec) et E-03 et la navigation d'un `guest` ont un test qui tourne à l'étage 1.
- Commit : `test(portal): navigation invité, rappel en échec, accueil de l'organisation`

### P1-T075 — Messages : sous-clé `_` des clés parentes (arbitrage 8)
- Jalon : M1
- Prérequis : P1-T046
- Attend d'autres parties : rien
- Parallélisable avec : P1-T071, P1-T072, P1-T073
- Fichiers : modifier : `apps/portal/lib/i18n.ts`, `apps/portal/components/shell/error-message.tsx`, `apps/portal/messages/messages.test.ts` ; test : `apps/portal/lib/i18n.test.ts`, `apps/portal/components/shell/shell.test.tsx`
- Consomme : messages imbriqués de `next-intl`, convention de P3 (P3/D, D.4 : texte d'une clé parente rangé sous `_`)
- Produit : `messageKeyOf(messages, key)` dans `apps/portal/lib/i18n.ts` ; `<ErrorMessage>` qui rend `errors.<code>._` quand `errors.<code>` est un objet ; contrôle de parité qui accepte les sous-clés `_`
- Tests à écrire d'abord :
  Jeu d'essai : messages `{ errors: { data: { constraint: { _: 'Une règle…', unique: 'Valeur déjà prise' } }, not_found: 'Introuvable' } }`.
  1. `feuille directe` — `messageKeyOf(m, 'errors.not_found') === 'errors.not_found'`
  2. `clé parente` — `messageKeyOf(m, 'errors.data.constraint') === 'errors.data.constraint._'`
  3. `enfant d'une parente` — `messageKeyOf(m, 'errors.data.constraint.unique') === 'errors.data.constraint.unique'`
  4. `clé absente` — `messageKeyOf(m, 'errors.foo.bar')` → `'errors.internal'` (texte générique, jamais la clé brute affichée)
  5. `rendu du composant` — `<ErrorMessage error={{ code: 'data.constraint', … }}>` affiche `Une règle…`
  6. `parité avec _` — `fr.json` porteur de `constraint._` et `ar.json` sans `_` → le test de parité échoue en nommant `errors.data.constraint._` ; présent dans les trois → passe
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `messageKeyOf is not a function`.
  2. `i18n.ts` : `messageKeyOf` descend dans l'objet de messages ; valeur chaîne → la clé ; valeur objet porteuse de `_` → `<clé>._` ; sinon `errors.internal`.
  3. `error-message.tsx` : traduit `messageKeyOf(messages, 'errors.' + code)`.
  4. `messages.test.ts` : la parité compare les chemins complets, `_` compris ; une valeur vide reste refusée.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test lib/i18n.test.ts components/shell/shell.test.tsx messages/messages.test.ts` → tous passés.
- Terminé quand : un code d'erreur dont la clé est parente d'autres clés (convention de P3) s'affiche traduit dans le composant d'erreur de la coquille.
- Commit : `feat(portal): sous-clé _ des clés parentes dans le rendu des erreurs`

### P1-T076 — Listes fermées : valeurs de P6 dans `@aziz/shared`
- Jalon : M2
- Prérequis : P1-T003, P1-T004, P1-T006
- Attend d'autres parties : rien
- Parallélisable avec : P1-T079, P1-T080
- Fichiers : modifier : `packages/shared/src/scopes.ts`, `packages/shared/src/tools.ts`, `packages/shared/src/resource-ref.ts`, `packages/shared/src/runs.ts`, `packages/shared/src/notifications.ts`, `packages/shared/src/errors.ts` ; test : `packages/shared/src/scopes.test.ts`, `packages/shared/src/errors.test.ts`, `packages/shared/src/p6-values.test.ts`
- Consomme : P6/B, sections 0.1 à 0.3 (valeurs ajoutées par P6)
- Produit : `Scope` (27 valeurs), `ALL_SCOPES`, `scopesForRole` étendue, `ToolSpec['server']` (13 valeurs), `ResourceType` (38 valeurs), `RunKind` avec `mail_import`, `NotificationType` avec les six types de P6, `ERRORS` à 51 codes
- Tests à écrire d'abord :
  1. `portées de P6` — `ALL_SCOPES` contient les 16 valeurs `calendar:read`, `calendar:write`, `contacts:read`, `contacts:write`, `chat:read`, `chat:write`, `tasks:read`, `tasks:write`, `notes:read`, `notes:write`, `forms:read`, `forms:write`, `sign:read`, `sign:write`, `dashboard:read`, `dashboard:write` ; `ALL_SCOPES.length === 27`
  2. `portées des humains` (remplace les tests 1 et 2 de P1-T003) — `scopesForRole('owner')` et `('admin')` : 19 portées = les 11 de P1-T003 plus `calendar:*`, `contacts:*`, `forms:*`, `dashboard:*` ; `('member')` : 16 = les 8 de P1-T003 plus les mêmes 8 ; `('guest')` : `['files:read']` inchangé ; aucune portée `chat:*`, `tasks:*`, `notes:*`, `sign:*` pour un humain (P6/B 0.3)
  3. `codes de P6` — `Object.keys(ERRORS).length === 51` ; `ERRORS['connector.auth_failed']` = `{ status: 422, retryable: false }` ; `brick.not_enabled` = 409 ; `signup.code_invalid` = 422 ; `retention.held` = 409 ; `einvoice.rejected` = 422 ; tous `retryable: false`
  4. `valeurs présentes` (`p6-values.test.ts`) — chaque valeur de P6/B 0.1 pour `ToolSpec['server']` (`calendar`, `contacts`, `chat`, `tasks`, `notes`, `forms`, `sign`, `dashboard`), `ResourceType` (`brick`, `event`, `contact`, `room`, `task`, `note`, `form`, `envelope`, `dashboard`, `api_key`, `webhook`, `invoice`, `hold`, `mail_domain`, `mailbox`), `RunKind` (`mail_import`), `NotificationType` (`invoice.issued`, `payment.failed`, `mail_connection.failed`, `envelope.completed`, `envelope.failed`, `webhook.disabled`) figure dans la constante d'exécution qui énumère son union (`TOOL_SERVERS`, `RESOURCE_TYPES`, `RUN_KINDS`, `NOTIFICATION_TYPES`, créées ici si absentes, typées `readonly <Union>[]` pour que le compilateur refuse un écart entre type et constante)
  5. `rien de retiré` — les valeurs de A.5.4 restent toutes présentes (comparaison à une liste figée dans le test)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 27, got 11`.
  2. Étendre chaque union et sa constante, valeurs recopiées de P6/B 0.1 à 0.3 à l'identique ; `scopesForRole` : table constante complétée.
  3. `errors.ts` : cinq lignes de P6/B 0.2 (statut, `retryable: false`) ; le test 1 de P1-T004 passe de 46 à 51 dans le même commit.
  4. Les clés d'interface `errors.<code>` des cinq codes et `notifications.<type>.*` des six types sont ajoutées par P6 (fichiers de messages partagés) ; les actions d'audit et clés de `detail` de P6/B 6.2 aussi (`audit-detail.ts`, fichier d'assemblage).
- Vérification : local — `pnpm --filter ./packages/shared run test && pnpm -r --if-present run typecheck` → tous passés, code 0 (les autres paquets compilent avec les unions élargies).
- Terminé quand : `git grep -n "'mail_import'" packages/shared/src` et la même recherche pour chaque valeur de P6/B 0.1 à 0.3 trouvent une ligne (règle 0.2 de P6/C).
- Commit : `feat(shared): valeurs de listes fermées demandées par P6`

### P1-T077 — `authorize()` : types de ressource de P6
- Jalon : M2
- Prérequis : P1-T076
- Attend d'autres parties : rien
- Parallélisable avec : P1-T078, P1-T079, P1-T080
- Fichiers : modifier : `packages/shared/src/authz.ts` ; test : `packages/shared/src/authz-p6.test.ts`
- Consomme : `RULES` et correspondance type → domaine de P1-T005 et P1-T006 ; tableau des droits des routes de P6 (P6/B, section 3)
- Produit : lignes de `RULES` pour les types de P6 ; domaines de portée des types `event`, `contact`, `room`, `task`, `note`, `form`, `envelope`, `dashboard`
- Tests à écrire d'abord :
  Jeu d'essai : organisation A ; humains de chaque rôle avec MFA sauf mention ; agent de A, `scopes: ['calendar:read','contacts:read','forms:write']`, `approvalScopes: ['forms:write']`.
  1. `domaine des types d'agent` — agent `('read', event)` → `allow` ; `('write', event)` → `forbidden.scope` ; `('read', contact)` → `allow` ; `('write', form)` → `allow`, `needsApproval: true` ; `('read', room)` → `forbidden.scope`
  2. `objets d'administration fermés aux agents` — agent sur `brick`, `api_key`, `webhook`, `invoice`, `hold`, `mail_domain`, `mailbox`, toute action → `forbidden.role`
  3. `briques` — `('read', brick)` : `member` → `allow`, `guest` → `forbidden.role` ; `('admin', brick)` : `owner` → `allow`, `owner` sans MFA → `auth.mfa_required`, `admin` → `forbidden.role`
  4. `clés d'API` — `('read' | 'write' | 'delete', api_key)` : `guest` → `allow` (la route filtre « les siennes »)
  5. `webhooks` — `('read', webhook)` : `admin` sans MFA → `allow` ; `('write', webhook)` : `admin` sans MFA → `auth.mfa_required` ; `member` → `forbidden.role` ; `('run', webhook)` (envoi d'essai) : `admin` sans MFA → `allow`
  6. `factures, gel, courrier hébergé` — `('read', invoice)` : `admin` → `allow` ; `('write', invoice)` (payer) : `owner` → `allow`, `admin` → `forbidden.role` ; `('write', hold)` : `owner` avec MFA → `allow`, `admin` → `forbidden.role` ; `('read', hold)` : `admin` → `allow` ; `('write', mailbox)` : `admin` sans MFA → `auth.mfa_required` ; `('read', mailbox)` : `member` → `allow` (la route filtre `mine=true`) ; `('run', mail_domain)` (vérification DNS) : `admin` sans MFA → `allow`
  7. `objets de membre` — `('read' | 'write', form | dashboard | envelope | event | contact)` : `member` → `allow` ; `guest` → `forbidden.role` ; `('delete', form)` : `member` → `forbidden.role`, `admin` → `allow` ; `('share', form)` (publier) : `admin` → `allow`
  8. `exploitant` — exploitant sur tout type de P6 hors lecture sous accès support → `forbidden.role`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 'allow', got 'forbidden.role'` (test 1).
  2. Domaines : `event` → `calendar`, `contact` → `contacts`, `room` → `chat`, `task` → `tasks`, `note` → `notes`, `form` → `forms`, `envelope` → `sign`, `dashboard` → `dashboard` ; verbe par action comme P1-T006 (`send` → `external:send`).
  3. `RULES`, lignes des tests 3 à 7, recopiées de la colonne « Droit » de P6/B section 3 : `guest+` → les quatre rôles ; `member+` → `owner`, `admin`, `member` ; `admin` → `owner`, `admin` ; MFA quand la colonne le dit. Les routes de P6 sur la console, les quotas, la fédération, la politique de partage et l'abonnement réutilisent les couples existants : lecture `read:tenant` ; fédération `write:settings` (MFA) ; changement d'abonnement `share:tenant` (`owner`, MFA).
  4. Agents : aucune ligne pour les sept types d'administration (test 2).
- Vérification : local — `pnpm --filter ./packages/shared run test` → tests de `authz.test.ts`, `authz-agent.test.ts` et `authz-p6.test.ts` passés.
- Terminé quand : chaque route de P6/B section 3 peut déclarer un `config.right` dont la décision suit sa colonne « Droit ».
- Commit : `feat(shared): authorize pour les types de ressource de P6`

### P1-T078 — Files de P6, genre `mail_import` en base, types de notification de P6
- Jalon : M2
- Prérequis : P1-T024, P1-T026, P1-T028, P1-T076
- Attend d'autres parties : rien
- Parallélisable avec : P1-T077, P1-T079, P1-T080
- Fichiers : créer : `services/api/migrations/cell/<AAAAMMJJHHMM>__p1_p6_values.sql` (horodatage du jour, postérieur à toute migration de `main`) ; modifier : `services/api/src/platform/queue/queues.ts`, `services/api/src/platform/runs/wait.ts` (`RUN_QUEUES`) ; test : `services/api/src/platform/queue/queues.test.ts`, `services/api/src/platform/runs/test/mail-import-kind.int.test.ts`
- Consomme : `QUEUES`, `RUN_QUEUES`, `notify`, `startRun`, P6/B section 5
- Produit : `QUEUES` à 30 files (`federation.apply`, `brick.sync_member`, `billing.sync`, `billing.report_usage`, `billing.reconcile`, `einvoice.submit`, `webhook.collect`, `webhook.deliver`, `connectors.daily`, `provision.brick`, `brick.reconcile`, `mail.provision`, `mail.import`, `sign.sync` ajoutées) ; `runs.kind` accepte `mail_import` ; `RUN_QUEUES['mail_import'] = 'mail.import'` ; `notify` accepte les six types de P6
- Tests à écrire d'abord :
  1. `liste fermée` (remplace le test 1 de P1-T024) — `Object.keys(QUEUES).length === 30` ; les 16 du référentiel inchangées ; chacune des 14 files de P6 : `command: 'worker'`, `retryLimit: 5`, délai de 30 s doublé à chaque essai, `expireSeconds: 900` (valeurs de P6/B section 5, dans les champs déjà employés par `QUEUES` à P1-T024)
  2. `file de P6 en file` — `enqueue(tx, 'brick.sync_member', { tenantId, cell: 'c1', userId, change: 'removed' }, { key: 'brick-member:<tenantId>:<userId>:all' })` → une tâche ; charge utile validée par `QueuePayload` seulement (pas de schéma de P1)
  3. `genre mail_import` — `startRun(tx, { kind: 'mail_import', … })` → ligne `runs` écrite (la contrainte l'accepte) ; `kind: 'mail_imports'` → violation de contrainte
  4. `reprise` — exécution `mail_import` en `waiting_approval`, `resumeRun` → tâche sur `mail.import`
  5. `types de notification` — `notify(tx, { type: 'payment.failed', resource: { type: 'invoice', … }, params: { reason: 'past_due' }, channels: ['portal','email'], … })` → une ligne ; `type: 'payment.refused'` → `validation.invalid`
  6. `compatibilité N-1` — la migration ne fait qu'élargir la contrainte (`scripts/check-migrations.ts` de P1-T067 l'accepte)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 30, got 16`.
  2. `queues.ts` : 14 lignes, valeurs du test 1 ; P6 ajuste ensuite les paramètres de ses files par une ligne (règle de P1-T024, étape 2), par exemple `billing.sync` et l'arrêt à 24 h de `mail.import`.
  3. Migration : `ALTER TABLE runs DROP CONSTRAINT runs_kind_check, ADD CONSTRAINT runs_kind_check CHECK (kind IN ('provision','index','import','plan','dry_run','migration','assistant','agent','recording','file_import','mail_import'))` (nom de contrainte relevé dans le catalogue au moment de la tâche).
  4. `RUN_QUEUES` : ligne `mail_import`.
  5. `notify` : la liste des types acceptés est `NOTIFICATION_TYPES` de `@aziz/shared` (P1-T076) ; aucune liste recopiée dans `notify.ts`.
  6. Hors de cette tâche, écrits par P6 par ses propres migrations : `tenant_resources.kind` et `secrets.purpose` (addendum, point 12).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/queue/queues.test.ts src/platform/runs/test/mail-import-kind.int.test.ts src/platform/notifications/test/notify.int.test.ts` → tous passés ; `pnpm run ci:1` → code 0.
- Terminé quand : chaque tâche de P6 qui attend `queues.ts`, `RunKind` ou un type de notification trouve sa valeur dans `main` (règle 0.2 de P6/C).
- Commit : `feat(queue): files de P6, genre mail_import, types de notification de P6`

### P1-T079 — `apply-realm.ts` : clients déclarés par les briques, client de service `directory-admin`
- Jalon : M2
- Prérequis : P1-T072
- Attend d'autres parties : rien
- Parallélisable avec : P1-T076, P1-T077, P1-T078
- Fichiers : modifier : `infra/keycloak/apply-realm.ts`, `infra/compose/init-dev.sh` (secret de développement `directory_admin_client_secret`) ; test : `infra/keycloak/apply-realm.test.ts`
- Consomme : fichiers `infra/k8s/bricks/*/realm-client.json` (P6, lecture seule), API d'administration REST de Keycloak
- Produit : application des clients OIDC des briques ; client confidentiel `directory-admin` à compte de service ; option `--bricks-dir <chemin>` (défaut `infra/k8s/bricks`)
- Tests à écrire d'abord :
  Jeu d'essai : dossier temporaire avec `gatus/realm-client.json` = `{}`, `bulwark/realm-client.json` = un client confidentiel, `opencloud-clients/realm-client.json` = un tableau de deux clients publics ; faux `fetch` de P1-T009.
  1. `clients créés` — après passage : clients `bulwark` (confidentiel, flux standard avec PKCE `S256`) et les deux clients publics créés ; `gatus` ignoré (fichier `{}`) ; `{cellHost}` remplacé par l'hôte de la cellule dans `redirectUris` et `webOrigins`
  2. `rejeu sans écriture` — second passage → zéro `POST` ni `PUT`
  3. `joker refusé` — `redirectUris: ['https://*.aziz.localhost/*']` → code 1, message `bulwark: redirectUris joker refusé`, aucun client écrit
  4. `client public sans PKCE refusé` — `publicClient: true` sans `pkce.code.challenge.method = S256` → code 1, aucun client écrit
  5. `client réservé protégé` — un fichier de brique qui déclare `clientId: 'api'` ou `portal` → code 1 ; les clients de P1-T009 restent inchangés
  6. `directory-admin` — client confidentiel, `serviceAccountsEnabled: true`, flux standard désactivé, rôles de compte de service limités à la gestion des composants de stockage d'utilisateurs du realm `aziz` (rôle exact à confirmer par l'essai S1 ; jamais `realm-admin`, jamais sur le realm `master`) ; secret lu dans `infra/compose/secrets/directory_admin_client_secret`, absent de la sortie
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected client bulwark, got undefined`.
  2. `apply-realm.ts` : parcours de `--bricks-dir/*/realm-client.json` ; objet ou tableau de représentations de client ; `{}` ignoré ; contrôles des tests 3 à 5 avant toute écriture ; comparaison et écriture de la seule différence.
  3. Client `directory-admin` : ajouté à la liste des clients du realm tenus par le script ; en grappe, le secret est monté par P5 (`aziz-directory-admin`).
  4. `init-dev.sh` : génère le secret de développement s'il manque.
- Vérification : local — `pnpm test` (racine) → tests de `apply-realm.test.ts` passés ; pile — `pnpm exec tsx infra/keycloak/apply-realm.ts` deux fois → « 0 changement » au second.
- Terminé quand : une brique de P6 obtient son client OIDC par son seul fichier `realm-client.json`, et la fédération LDAP de P6 dispose de son client de service.
- Commit : `feat(infra): clients OIDC des briques et client directory-admin`

### P1-T080 — Portail : entrées de navigation déclarées par partie
- Jalon : M2
- Prérequis : P1-T046, P1-T056
- Attend d'autres parties : rien
- Parallélisable avec : P1-T076, P1-T077, P1-T078
- Fichiers : créer : `apps/portal/lib/nav-entries.ts` ; modifier : `apps/portal/components/shell/nav.tsx`, `apps/portal/app/[locale]/t/[tenantId]/layout.tsx`, `apps/portal/app/[locale]/t/[tenantId]/admin/layout.tsx` ; test : `apps/portal/lib/nav-entries.test.ts`, `apps/portal/components/shell/shell.test.tsx`
- Consomme : `<Nav>`, rôle lu par `/me`, `GET {T}/bricks` (P6, facultatif)
- Produit : type `NavEntry = { id: string; path: string; labelKey: string; minRole: Role; group: 'main' | 'admin'; requiresBrick?: string }`, tableau `NAV_ENTRIES` de `apps/portal/lib/nav-entries.ts` (fichier d'assemblage, une ligne par entrée), filtre `visibleEntries(entries, role, readyBricks)`
- Tests à écrire d'abord :
  1. `entrées du socle` — `NAV_ENTRIES` contient `home`, `files`, `data`, `agents`, `inbox` (`main`) et `members`, `settings`, `audit` (`admin`), avec les rôles de D.3.2 (`files` et `inbox` : `guest`)
  2. `filtre par rôle` — `visibleEntries(NAV_ENTRIES, 'member', [])` : aucune entrée `admin` ; `('guest', [])` : `files`, `inbox` seulement
  3. `brique exigée` — entrée `{ id: 'chat', requiresBrick: 'chat', minRole: 'member', group: 'main' }` : `readyBricks = []` → masquée ; `['chat']` → visible
  4. `lecture des briques tolérante` — `GET {T}/bricks` en `404` ou en erreur → entrées `requiresBrick` masquées, les autres affichées, aucun message
  5. `identifiants uniques` — deux entrées de même `id` → le test échoue en nommant l'`id`
  6. `sous-navigation` — `admin/layout.tsx` rend les entrées `admin` de `NAV_ENTRIES` dans leur ordre
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './nav-entries.js'`.
  2. `nav-entries.ts` : type, tableau (entrées du socle d'abord), `visibleEntries` ; commentaire de tête : « une ligne par entrée, ajoutée par la partie propriétaire de la page ; clé `labelKey` dans les trois fichiers de messages ».
  3. `layout.tsx` : lit `GET {T}/bricks` côté serveur seulement si une entrée porte `requiresBrick` ; liste des briques à l'état `ready`.
  4. `nav.tsx` et `admin/layout.tsx` : rendent `visibleEntries` ; la ligne « P6 y ajoute ses entrées par une ligne » de P1-T056 devient une ligne dans `NAV_ENTRIES`.
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test lib/nav-entries.test.ts components/shell/shell.test.tsx` → tous passés.
- Terminé quand : une partie ajoute une page au menu principal ou à l'administration par une seule ligne de `NAV_ENTRIES`, sans toucher `nav.tsx` ni les mises en page.
- Commit : `feat(portal): entrées de navigation déclarées par partie`

### P1-T081 — File `notify.email` : forme « code d'inscription » sans adhésion
- Jalon : M6
- Prérequis : P1-T061
- Attend d'autres parties : rien
- Parallélisable avec : P1-T082, P1-T084, P1-T085
- Fichiers : modifier : `packages/shared/src/schemas/queue.ts`, `services/api/src/platform/notifications/email.ts`, `services/api/src/platform/notifications/email-texts.ts` ; test : `packages/shared/src/schemas/schemas.test.ts`, `services/api/src/platform/notifications/email-texts.test.ts`, `services/api/src/platform/notifications/test/email-signup.int.test.ts`
- Consomme : gestionnaire `notify.email` de P1-T038 et P1-T061, `emailText`, transport `nodemailer` sur `AZIZ_SMTP_URL`
- Produit : troisième forme de la charge utile de `notify.email` : `{ tenantId: null, cell, signupId, to, locale, code }` ; texte `signup.code` en FR, AR, EN ; usage par P6 : `enqueue(tx, 'notify.email', { tenantId: null, cell, signupId, to, locale, code }, { key: 'signup:<signupId>:<n° d'envoi>' })`
- Tests à écrire d'abord :
  1. `schéma de la forme` — `{ tenantId: null, cell: 'c1', signupId: <uuid>, to: 'direction@bensalah.example', locale: 'ar', code: '042317' }` valide ; `code: '42317'` ou `'04231a'` → invalide ; `tenantId` non nul → invalide ; `signupId` et `invitationId` ensemble → invalide (`oneOf`) ; champ en trop → invalide
  2. `textes` — `emailText('signup.code', 'fr', { code: '042317', minutes: 30 })` : objet `Votre code de vérification Aziz`, corps contenant `042317` et `30 minutes` ; `'ar'` : corps HTML `dir="rtl"`, code en chiffres latins dans `<bdi dir="ltr">` ; `'en'` : objet `Your Aziz verification code`
  3. `envoi` — tâche jouée → un message dans le faux serveur SMTP, destinataire `direction@bensalah.example`, corps porteur du code ; aucune ligne `notifications`, aucune ligne `audit_events` écrite par P1 (P6 audite `signup.requested`)
  4. `échec du relais` — SMTP injoignable → tâche en échec puis reprise (5 tentatives de P1-Q07) ; aucun second message après un succès
  5. `rien dans les journaux` — lignes de journal de la tâche : ni l'adresse, ni le code, ni `signupId` hors du champ `jobId`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected valid, got invalid` (test 1 : le `oneOf` à deux formes refuse `signupId`).
  2. `queue.ts` : troisième branche du `oneOf` de `notify.email` ; `code` de motif `^[0-9]{6}$`, `to` au format `email` de `defs`, `locale` `fr | ar | en`.
  3. `email-texts.ts` : textes ci-dessous ; `minutes` vaut 30 (arbitrage 10 : durée de validité du code d'inscription) ; la valeur est passée par `email.ts`, jamais par P6.
  4. `email.ts` : forme `signupId` : envoi direct au destinataire de la charge utile, sans lecture d'adhésion ni écriture en base.
  5. Règle 2 de B.3.1 : deuxième exception après `ownerEmail` de P1-Q01 ; le code et l'adresse sont dans la charge utile parce que `signups` ne garde que l'empreinte du code ; le code ne vaut que 30 minutes et 5 essais (P6).
  6. Textes de `signup.code` :
  | Langue | Objet | Corps |
  |---|---|---|
  | fr | Votre code de vérification Aziz | Votre code : {code}. Il est valable {minutes} minutes. Si vous n'avez rien demandé, ignorez ce message. |
  | ar | رمز التحقق الخاص بك في عزيز | رمزك: {code}. صالح لمدة {minutes} دقيقة. إذا لم تطلب شيئًا، تجاهل هذه الرسالة. |
  | en | Your Aziz verification code | Your code: {code}. It is valid for {minutes} minutes. If you did not request it, ignore this message. |
- Vérification : local — `pnpm --filter ./packages/shared run test && pnpm --filter ./services/api exec node --import tsx --test src/platform/notifications/email-texts.test.ts` → passés ; pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/notifications/test/email-signup.int.test.ts` → 3 tests passés, message lu dans Mailpit.
- Terminé quand : P6-T040 envoie un code d'inscription par `notify.email` à une adresse sans adhésion, dans les trois langues.
- Commit : `feat(notifications): courriel du code d'inscription par notify.email`

### P1-T082 — Porteurs `azk_` : `verifyToken` et `resolveSubject` pour les clés d'API de P6
- Jalon : M6
- Prérequis : P1-T023, P1-T064
- Attend d'autres parties : rien
- Parallélisable avec : P1-T081, P1-T083, P1-T084, P1-T085
- Fichiers : modifier : `services/api/src/modules.ts` (champ facultatif `resolveApiKey` de `ApiModule`), `packages/shared/src/subject.ts` (genre `api_key` de `Principal`), `services/api/src/platform/auth/verify-token.ts`, `services/api/src/platform/auth/resolve-subject.ts`, `services/api/src/platform/auth/guard.ts` ; test : `services/api/src/platform/auth/test/api-key.int.test.ts`
- Consomme : `modules`, garde de P1-T023, `append`, signature de P6 : `resolveApiKey(bearer: string): Promise<{ tenantId: TenantId; userId: UserId; roleCap: 'member' | 'guest'; apiKeyId: ApiKeyId } | null>`
- Produit : `ApiModule.resolveApiKey?` ; `Principal` `{ kind: 'api_key'; apiKeyId: string; tenantId: TenantId; userId: UserId; roleCap: 'member' | 'guest' }` ; `verifyToken(bearer, 'api')` qui reconnaît `azk_…` ; `resolveSubject` qui plafonne le rôle à `roleCap`, pose `mfa: false` et `via: 'api'`
- Tests à écrire d'abord :
  Jeu d'essai : doublure de module `connectors` dans le test, dont `resolveApiKey` rend `{ tenantId: A, userId: Salma, roleCap: 'member', apiKeyId }` pour `azk_<hex de A>_ok`, `{ …, roleCap: 'guest' }` pour `azk_<hex de A>_guest`, `null` sinon ; routes d'essai `member+`, `admin`, `member+` avec `mfa: true`.
  1. `clé valide` — `GET {T}/probe` (A, `member+`) avec `Bearer azk_<hex de A>_ok` → `200` ; sujet `{ kind: 'user', id: Salma, role: 'member', mfa: false }` ; contexte `via = 'api'`
  2. `plafond du rôle` — Salma est `owner` ; clé `member` sur la route `admin` → `403 forbidden.role` ; clé `guest` sur la route `member+` → `403 forbidden.role`
  3. `MFA jamais acquise` — route `member+` marquée `mfa: true` → `403 auth.mfa_required`
  4. `autre organisation` — clé de A sur l'adresse de B → `404 forbidden.cross_tenant` ; ligne `auth.token_rejected` avec `detail.reason = 'tenant_mismatch'`
  5. `clé inconnue` — `resolveApiKey` rend `null` → `401 auth.unauthenticated` ; ligne `auth.token_rejected` avec `detail.reason = 'unknown_key'` ; aucun fragment de la clé dans la ligne ni dans le journal
  6. `module absent` — aucun module ne porte `resolveApiKey` → `401 auth.unauthenticated`
  7. `routes hors organisation` — `GET /api/v1/me`, route de l'exploitant, `POST /mcp/{tenantId}/workspace` avec une clé valide → `401 auth.unauthenticated`
  8. `créateur parti` — adhésion de Salma `removed` → `404 forbidden.cross_tenant`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 200, got 401` (test 1).
  2. `modules.ts` : champ `resolveApiKey?` ajouté au type `ApiModule` (paramètre facultatif, B.6.3 règle 4).
  3. `verify-token.ts` : préfixe `azk_` → premier module de `modules` qui porte `resolveApiKey` ; `null` ou module absent → rejet de la ligne 5 ; audience `mcp` : `azk_` toujours refusé.
  4. `resolve-subject.ts` : `principal.tenantId` différent de l'adresse → rejet de la ligne 4 ; adhésion `active` de `userId` exigée ; rôle = le plus bas de (rôle de l'adhésion, `roleCap`) dans l'ordre `owner` > `admin` > `member` > `guest`.
  5. `guard.ts` : un `Principal` `api_key` n'est admis que sur une route dont le chemin porte `:tenantId`.
  6. Demande de fusion : écrire à l'adresse de P6 « poser `resolveApiKey` sur l'objet `ApiModule` du module `connectors` » (E.2).
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/auth/test/api-key.int.test.ts test/routes-cross-tenant.test.ts` → tous passés.
- Terminé quand : une clé `azk_` de P6 ouvre les routes de son organisation au rôle plafonné, sans MFA, et aucune autre route.
- Commit : `feat(auth): porteurs azk_ des clés d'API`

### P1-T083 — Export d'une organisation : P1-H10 et opération `export` de `provision.tenant`
- Jalon : M6
- Prérequis : P1-T066
- Attend d'autres parties : P5:`organisation-export`
- Parallélisable avec : P1-T081, P1-T082
- Fichiers : créer : `services/api/src/platform/provisioning/export-tenant.ts` ; modifier : `services/api/src/platform/provisioning/steps.ts` (crochet facultatif `export` du type `ProvisionStep`), `services/api/src/platform/provisioning/handler.ts` (opération `export`), `services/api/src/platform/tenants/routes.ts` (P1-H10) ; test : `services/api/src/platform/provisioning/test/export.int.test.ts`
- Consomme : contrat d'archive de P5 (`organisation-export` : nom du format, emplacement, durée de conservation), `startRun`, `enqueue`, `finishRun`, `withSystem`, `append`, `canonicalJson`, `provisionSteps`
- Produit : `POST {T}/export` (P1-H10) ; `exportTenant(tenantId, actor)` ; opération `export` de P1-Q01 ; `ProvisionStep.export?(tenantId: TenantId, sink: ExportSink): Promise<void>` ; type `ExportSink = { addPart(name: string, chunks: AsyncIterable<Uint8Array>): Promise<{ bytes: number; sha256: string }> }` ; constante `EXPORT_FORMAT` ; fonction `writeArchive(manifest, parts)`
- Tests à écrire d'abord :
  Jeu d'essai : organisations A et B de DS-01 avec exécutions, approbations, notifications, secrets, audit ; deux étapes factices : `fake_a` avec crochet `export` qui écrit une part `fake_a/data.jsonl`, `fake_b` sans crochet ; `writeArchive` remplacé dans le test par un dépôt en mémoire.
  1. `route` — `owner` avec MFA → `202 { runId }` ; `admin` → `403 forbidden.role` ; `owner` sans MFA → `403 auth.mfa_required` ; second appel le même jour UTC → même `runId` ; organisation `suspended` → `202`
  2. `données du socle` — une part JSON Lines par table de P1 portant `tenant_id` (sauf `secrets`), lignes de A seulement, clés triées par `canonicalJson` ; aucune ligne de B ; aucune colonne `sealed` ni empreinte de jeton d'invitation ou de jeton d'exécution
  3. `crochets des parties` — `fake_a.export` appelé une fois avec le puits ; sa part présente ; `fake_b` listée dans `manifest.notExported`
  4. `manifeste` — `{ format: EXPORT_FORMAT, tenantId, slug, createdAt, parts: [{ name, bytes, sha256 }], notExported }` ; l'empreinte de chaque part recalculée sur son contenu est égale à celle du manifeste
  5. `fin` — exécution `done` ; `runs.result` = la référence de l'archive définie par le contrat (par défaut `{ file: ResourceRef }`, B.1.3) ; `tenant.exported` d'issue `allowed` ; notification `run.done` à l'`owner` demandeur
  6. `échec du dépôt` — `writeArchive` qui lève trois fois → exécution `failed`, `error_code = 'upstream.unavailable'`, `tenant.exported` d'issue `failed`
  7. `rien de lourd en mémoire` — table de 50 000 lignes : lecture par lots de 10 000, parts écrites en flux
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `404 not_found` sur `POST {T}/export`.
  2. `routes.ts` : P1-H10 (`share:tenant`, MFA), servie sous suspension (règle 4 de B.1.1).
  3. `export-tenant.ts` : `exportTenant` = `startRun` (`kind: 'provision'`, `params.op = 'export'`, `dedupeKey = 'provision:<tenantId>:export:<AAAA-MM-JJ>'`) et tâche P1-Q01 de clé `<tenantId>:export:<AAAA-MM-JJ>` dans la même transaction ; `tenant.exported` `pending`.
  4. `handler.ts`, opération `export` : parts de P1 sous `withSystem('export')` lues dans le catalogue comme l'opération `delete` (P1-T066) ; crochets `export` des étapes hors transaction ; manifeste ; `writeArchive` ; `finishRun`.
  5. Branchement sur le contrat de P5 : seuls `EXPORT_FORMAT` et `writeArchive` dépendent du contrat (nom exact du format, emplacement, durée de conservation, forme de la référence rendue) ; tout changement du nom du format publié par P5 se fait sur cette constante, sans autre fichier.
  6. Ajout à B.6.2 (crochets) : `export` est facultatif ; une partie l'ajoute à son étape par une ligne ; aucune n'y est obligée en version 1.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/provisioning/test/export.int.test.ts test/routes-cross-tenant.test.ts` → tous passés.
- Terminé quand : un `owner` obtient l'archive de son organisation au format du contrat de P5, et P1-H10 n'est plus un point ouvert (C.4, point 1 ; D.10, point ouvert 1).
- Commit : `feat(provisioning): export d'une organisation selon le contrat d'archive`

### P1-T084 — Portail : page d'export et lien dans le bandeau de suspension
- Jalon : M6
- Prérequis : P1-T080, P1-T083
- Attend d'autres parties : rien
- Parallélisable avec : P1-T081, P1-T082, P1-T085
- Fichiers : créer : `apps/portal/app/[locale]/t/[tenantId]/admin/export/page.tsx`, `apps/portal/app/[locale]/t/[tenantId]/admin/export/actions.ts` ; modifier : `apps/portal/lib/nav-entries.ts` (entrée `export`, groupe `admin`, `minRole: 'owner'`), `apps/portal/app/[locale]/t/[tenantId]/layout.tsx` (lien du bandeau `shell.suspended.banner`), `apps/portal/messages/{fr,ar,en}.json` ; test : `apps/portal/app/[locale]/t/[tenantId]/admin/export/export.test.ts`
- Consomme : `POST {T}/export` (P1-H10), `GET {T}/runs/{runId}` (P1-H25, servie sous suspension), `bffFetch`, composants de `components/ui/`
- Produit : page `admin/export`, action `startExport`, clés `admin.nav.export`, `admin.export.*`, `shell.suspended.exportLink`
- Tests à écrire d'abord :
  1. `réservé à l'owner` — `visibleEntries(NAV_ENTRIES, 'admin', [])` sans `export` ; `'owner'` avec `export`
  2. `lancement` — action `startExport` → `POST /bff/api/v1/tenants/{T}/export` ; réponse `202 { runId }` → état « en cours » avec le texte `admin.export.started`
  3. `suivi` — `GET {T}/runs/{runId}` relu toutes les 5 000 ms ; `done` → texte `admin.export.done` et la référence de `runs.result` ; `failed` → `<ErrorMessage>` du `error_code` ; les appels cessent à l'état final
  4. `MFA` — réponse `403 auth.mfa_required` → lien de montée en MFA de `<ErrorMessage>`
  5. `bandeau de suspension` — organisation `suspended`, `owner` → bandeau avec le lien `shell.suspended.exportLink` vers `/{locale}/t/{tenantId}/admin/export` ; `admin` → bandeau sans lien
  6. `arabe` — page sous `ar` : `dir="rtl"`, identifiant d'exécution dans `<bdi dir="ltr">`
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `Cannot find module './actions.js'`.
  2. Page : titre, texte d'explication, bouton `admin.export.start` (`<Dialog>` de confirmation), état de la dernière demande du jour.
  3. Clés, dans les trois fichiers :
  | Clé | fr | ar | en |
  |---|---|---|---|
  | `admin.nav.export` | Export | التصدير | Export |
  | `admin.export.title` | Exporter l'organisation | تصدير المؤسسة | Export the organisation |
  | `admin.export.description` | Prépare une archive de toutes les données de l'organisation. Une demande par jour. | يُعِدّ أرشيفًا لكل بيانات المؤسسة. طلب واحد في اليوم. | Prepares an archive of all the organisation's data. One request per day. |
  | `admin.export.start` | Lancer l'export | بدء التصدير | Start export |
  | `admin.export.confirm` | Lancer l'export de toutes les données ? | بدء تصدير كل البيانات؟ | Start exporting all data? |
  | `admin.export.started` | Export en cours… | التصدير جارٍ… | Export in progress… |
  | `admin.export.done` | Archive prête. | الأرشيف جاهز. | Archive ready. |
  | `shell.suspended.exportLink` | Exporter les données | تصدير البيانات | Export the data |
- Vérification : local — `pnpm --filter ./apps/portal exec node --import tsx --test 'app/[locale]/t/[tenantId]/admin/export/export.test.ts' lib/nav-entries.test.ts messages/messages.test.ts` → tous passés.
- Terminé quand : l'`owner` d'une organisation, suspendue ou non, lance et suit l'export depuis le portail en FR, AR et EN.
- Commit : `feat(portal): page d'export de l'organisation`

### P1-T085 — Organisation témoin des sauvegardes : slug `aziz-temoin-<cellId>` réservé et lié à sa cellule (arbitrage 9)
- Jalon : M6
- Prérequis : P1-T037, P1-T049
- Attend d'autres parties : rien
- Parallélisable avec : P1-T081, P1-T082, P1-T084
- Fichiers : modifier : `services/api/src/platform/provisioning/provision-tenant.ts`, `services/api/src/platform/tenants/routes.ts` (P1-H05), `scripts/provision-tenant.ts` ; test : `services/api/src/platform/tenants/test/witness.int.test.ts`
- Consomme : `provisionTenant`, `cells` (base globale), P1-H05
- Produit : `WITNESS_SLUG` (motif `^aziz-temoin-([a-z][a-z0-9]{0,15})$`) ; second paramètre facultatif de `provisionTenant(input, opts?: { allowReservedSlug?: true })`
- Tests à écrire d'abord :
  Jeu d'essai : cellules `c1` et `c2` dans la base globale de test ; processus de la cellule `c1`.
  1. `témoin de sa cellule` — P1-H05 par un exploitant avec MFA, slug `aziz-temoin-c1` → `202` ; organisation créée avec `cell_id = 'c1'`
  2. `témoin d'une autre cellule` — slug `aziz-temoin-c2` depuis `c1` → `AzizError('forbidden.policy')`, `details.reason = 'other_cell'`, `details.cellHost` = hôte de `c2` ; rien n'est écrit
  3. `cellule pleine ou en vidange` — `c1` à `full` puis `draining` → le témoin `aziz-temoin-c1` est créé quand même
  4. `cellule inconnue` — `aziz-temoin-c9` → `400 validation.invalid`, `details.path = '/slug'`
  5. `slug réservé hors exploitation` — `provisionTenant({ slug: 'aziz-temoin-c1', … })` sans `opts.allowReservedSlug` (chemin de l'inscription de P6) → `409 conflict.duplicate`, même réponse qu'un slug pris ; rien n'est écrit
  6. `slug ordinaire inchangé` — `societe-pilote` suit la règle de cellule en vigueur (cellule du processus avant P1-T069, `pickCell()` après)
- Étapes :
  1. Écrire les tests ; les lancer ; échec attendu : `expected 409, got 202` (test 5).
  2. `provision-tenant.ts` : slug conforme à `WITNESS_SLUG` → refus du test 5 sans `allowReservedSlug` ; cellule = celle du nom, qui doit exister dans `cells` (tout statut) ; différente de la cellule du processus → refus du test 2.
  3. `routes.ts` (P1-H05) et `scripts/provision-tenant.ts` passent `{ allowReservedSlug: true }`.
- Vérification : pile — `REQUIRE_DB=1 pnpm --filter ./services/api exec node --import tsx --test src/platform/tenants/test/witness.int.test.ts` → 6 tests passés.
- Terminé quand : P5 crée l'organisation témoin de chaque cellule par P1-H05 sur cette cellule, et aucun autre chemin ne peut prendre ce slug.
- Commit : `feat(tenants): organisation témoin aziz-temoin-<cellId>`

## E.4 Écarts résolus

| n° | Écart | Règle qui fait foi | Tâche qui l'applique |
|---|---|---|---|
| 1 | B.6.1 (ligne `withTenantData`) cite `tx.platform()` ; B.5 parle d'un mot de passe posé par `withFreeSql` ; B.7.4 garde deux remarques sur `approver_user_ids` et `last_fired_at` | A fait foi (addendum, point 4) : pas de `tx.platform()` ; le mot de passe du rôle lecteur est fourni par `dataReaderLogin` (P3) et ouvert par `open` ; P1 lit `agent_hires.approver_user_ids` (A.5.6) ; `last_fired_at` et `last_run_id` sont écrits par le gestionnaire `agent.trigger` de P4 (A.5.6, B.7.2 point 18) | P1-T021, P1-T036, P1-T060 (déjà conformes) |
| 2 | B.6.1 (ligne `withSystem`) écrit `purgeData` | `purgeDataStudio` (addendum, point 6), appelé par le champ `purge` du module `data` | P1-T041 |
| 3 | B.1.4 n'exige pas la MFA pour P1-H19 ; la matrice 6.3 l'exige | La matrice : lecture des réglages sous MFA (DC-04) | P1-T005, P1-T053 |
| 4 | Export d'une organisation : B.5 n° 13 « routes non livrées », C.4 point ouvert 1, D.10 point ouvert 1, C.1 (M6 « export en attente ») | Arbitrage 2 : P5 définit le contrat d'archive (tâche E.3 de P5) ; P1 branche l'export dessus | P1-T083, P1-T084 |
| 5 | D.3.2 : « le lien d'export (M6, hors tâche) n'existe pas encore » | Lien `shell.suspended.exportLink` dans le bandeau, pour l'`owner` seul | P1-T084 |
| 6 | B.6.3 règle 3 : une valeur de liste fermée entre « d'abord au référentiel » ; `docs/REFERENTIEL.md` est gelé (addendum, point 17) | Pour les valeurs ajoutées après le gel, le registre est ce chapitre E (P1-T076, P1-T078), puis `@aziz/shared`, puis le code ; aucune valeur n'est réutilisée avec un autre sens | P1-T076, P1-T078 |
| 7 | Tests de C figés sur les anciennes tailles de listes : P1-T003 test 1 et 2 (11 et 8 portées), P1-T004 test 1 (46 codes), P1-T024 test 1 (16 files) | Les tailles de P1-T076 (27 portées ; 19 pour `owner` et `admin`, 16 pour `member`), P1-T076 (51 codes), P1-T078 (30 files) ; les assertions de C sont mises à jour dans le commit de ces tâches, jamais affaiblies | P1-T076, P1-T078 |
| 8 | B.6.2 règle 1 : seul P4 écrit `tenant_resources` en dehors de P1 ; P6 demande que `ensureBrick` note la ligne de sa brique sous `withTenant` (P6/C, point 2) | Exception admise pour les étapes paresseuses de P6 (`lazy: true`, `kind` `brick_*`), écriture identique à celle de P1 (`pending`, `ready` et `external_id`, `failed`, `deleted`) ; P1 garde la main sur les étapes non paresseuses | aucune tâche de P1 (règle de lecture pour P6-T046) |
| 9 | B.3.1 règle 2 : aucune charge utile ne porte de secret, sauf `ownerEmail` de P1-Q01 ; P6 envoie un code d'inscription par `notify.email` | Seconde exception : forme `signupId` de `notify.email` (adresse et code de 6 chiffres, valable 30 minutes, arbitrage 10) | P1-T081 |
| 10 | B.6.1 : `verifyToken` ne reconnaît que les jetons OIDC et `azr_` ; P6/B 7.1 demande les porteurs `azk_` | `azk_` reconnu par le champ `resolveApiKey` de `ApiModule` ; rôle plafonné, `mfa: false`, `via: 'api'`, routes `{T}` seulement | P1-T082 |
| 11 | P1-T069 (`pickCell`, DC-10) affecte toute nouvelle organisation à la cellule `active` la moins remplie ; arbitrage 9 : l'organisation témoin `aziz-temoin-<cellId>` vit dans sa cellule | Un slug témoin n'appelle jamais `pickCell()` : sa cellule est celle de son nom, quel que soit son statut. P1-T069, si elle passe après P1-T085, garde cette branche ; le test 6 de P1-T085 (« slug ordinaire ») tourne aussi après P1-T069 | P1-T085, P1-T069 |
| 12 | P1-T056, étape 2 : « P6 ajoute ses entrées par une ligne » dans `admin/layout.tsx`, fichier réservé à P1 ; P6/B 7.1 demande des entrées déclarées par partie | `apps/portal/lib/nav-entries.ts` est un fichier d'assemblage (C.0.4) : chaque partie y ajoute ses lignes ; personne d'autre que P1 ne modifie `nav.tsx` ni les mises en page | P1-T080 |
| 13 | D.10 points 2 à 6 et 11, D.1 SA-14 et SA-28, D.2 CL-001 : preuves marquées « sans tâche » | Chaque preuve a désormais un test nommé | P1-T071, P1-T073, P1-T074 |
| 14 | D.10 point ouvert 2 : langues du realm sans test | Realm `aziz` en `fr`, `ar`, `en`, défaut `fr` | P1-T072 |
| 15 | Clés parentes : D.4 de P1 ne prévoit que des feuilles ; P3 range le texte d'une clé parente sous `_` | Arbitrage 8 : la convention de P3 vaut pour toutes les parties ; le rendu des erreurs et le contrôle de parité lisent `_` | P1-T075 |
| 16 | P1-T036, test 5 : liste d'approbateurs vide ; P4/A impose `cardinality(approver_user_ids) BETWEEN 1 AND 10` | La contrainte de P4 fait foi ; la branche `{ role: 'admin' }` reste dans `call-tool.ts` et n'est exercée que par la doublure du test | P1-T036 (inchangée) |
| 17 | `NotificationChannel` : P6-T068 envisage un canal `sms` | Canal non ajouté en version 1 ; signal de retour : P6-T068 planifiée à un jalon | aucune |
| 18 | D.8.2 : pas de route `/metrics` | Inchangé : métriques dérivées des journaux par P5 ; signal de retour : P5 exige une route Prometheus | aucune |
| 19 | Fusion : C.0.1 point 8 et D.7.2 | Arbitrage 11 : fusion automatique sur intégration continue verte ; liste de contrôle appliquée par l'agent avant d'ouvrir la demande (déjà écrit ainsi) | aucune |

## E.5 Règle de lecture pour les agents

1. Ce chapitre E prime sur les chapitres A, B, C et D de P1 pour tout ce qu'il traite : livraisons (E.1), noms attendus des autres parties (E.2), tâches ajoutées (E.3), écarts tranchés (E.4).
2. Une tâche du chapitre C dont une attente est commentée en E.2 garde son nom d'attente ; la conduite de la colonne « Conduite » s'applique (aucun renommage n'est imposé à ce jour). Si une attente est un jour corrigée en E.2, la tâche utilise le nom corrigé, dans son code comme dans le contrôle de C.0.2.
3. Les tâches P1-T071 à P1-T085 se prennent comme celles de C : même gabarit, même mode d'emploi (C.0.1, C.0.2), même ordre des jalons ; elles entrent dans `docs/avancement/P1.md` à la suite de P1-T070.
4. Pistes (C.2) des tâches de E.3 : A — P1-T071, P1-T076, P1-T077 ; B — P1-T073, P1-T082 ; C — P1-T078, P1-T081, P1-T083, P1-T085 ; D — P1-T072, P1-T074, P1-T075, P1-T079, P1-T080, P1-T084.
5. Quand une tâche de C et une tâche de E.3 touchent le même test (E.4, écart 7), la tâche de E.3 met l'assertion à jour dans son propre commit ; la tâche de C, si elle passe après, écrit directement la valeur de E.3.
6. `apps/portal/lib/nav-entries.ts` s'ajoute aux fichiers d'assemblage de C.0.4 (une ligne par entrée ; conflit résolu en gardant les deux lignes).
