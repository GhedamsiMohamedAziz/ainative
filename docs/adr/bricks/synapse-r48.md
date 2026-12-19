# Fiche R-48 — Synapse, Matrix Authentication Service et Element (brique `chat`)

Versions lues (publications GitHub, lues le 2026-12-19) :
- Synapse 1.167.1, publiée le 2026-12-17 : https://github.com/element-hq/synapse/releases/tag/v1.167.1 ; documentation lue sur la branche `develop` (`https://github.com/element-hq/synapse/blob/develop/<chemin>`, noté `SY/<chemin>`).
- Matrix Authentication Service (MAS) 1.31.1, publiée le 2026-12-17 : https://github.com/element-hq/matrix-authentication-service/releases/tag/v1.31.1 ; dépôt lu sur `main` (noté `MAS/<chemin>`).
- Element Web 1.12.38, publiée le 2026-12-17 : https://github.com/element-hq/element-web/releases/tag/v1.12.38 ; dépôt lu sur `develop` (noté `EW/<chemin>`).

Méthode : lecture des dépôts, de leur documentation, de la spécification Matrix (https://spec.matrix.org/latest/, v1.20) et des pages de l'éditeur https://element.io/server-suite/community et https://element.io/server-suite/synapse-pro (lues le 2026-12-19). Aucun conteneur n'a été lancé : la machine de rédaction est un serveur de production. L'essai d'invitation entre deux espaces (étape 2 de P6-T019) est décrit en Q3 et reste « à vérifier sur pile ».

## Q1 Licence du dépôt et de chaque image, lue le jour de la fiche
Seuil : licence libre ; aucun dossier commercial activé.

- Synapse : AGPL-3.0 (API GitHub `AGPL-3.0`) ; « dual-licensed by Element Creations Ltd », AGPL-3.0 ou plus récente, ou licence commerciale Element (`SY/README.rst`, section « Copyright and Licensing » ; fichiers `LICENSE-AGPL-3.0` et `LICENSE-COMMERCIAL`). Lu le 2026-12-19.
- MAS : même double licence AGPL-3.0 ou commerciale (`MAS/README.md`, section « Copyright & License » ; `LICENSE`, `LICENSE-COMMERCIAL`). Lu le 2026-12-19.
- Element Web : AGPL-3.0, ou GPL-3.0, ou licence commerciale (`EW/README.md`, section « Copyright & License » ; `LICENSE-AGPL-3.0`, `LICENSE-GPL-3.0`, `LICENSE-COMMERCIAL`). Lu le 2026-12-19.
- Aucun code sous licence commerciale seule n'a été trouvé dans ces trois dépôts : l'édition payante de Synapse est un produit distinct, « Synapse Pro » (https://element.io/server-suite/synapse-pro, lu le 2026-12-19). Aucun dossier commercial à activer chez nous.
- Licence des images publiées (étiquettes OCI, paquets de base) : à vérifier par le garde-licences des images (P6-T021).
- Signal de l'éditeur à noter : la distribution ESS Community est présentée comme « intended for non-professional use, evaluations, and small to mid-sized deployments (1–100 users) » et « Not intended for production in commercial environments » (https://element.io/server-suite/community, lu le 2026-12-19). C'est une position sur la distribution et le support, pas une restriction de la licence AGPL des dépôts ; elle pèse sur la charge (Q8).

## Q2 Fonctions nécessaires hors de l'édition payante
Seuil : liste des fonctions, chacune localisée dans le code libre.

| Besoin (A-5.3, B-2.11) | Localisation dans le code libre (lue le 2026-12-19) |
|---|---|
| Connexion OIDC par MAS | `SY/docs/usage/configuration/config_documentation.md`, option `matrix_authentication_service` ; `MAS/docs/reference/configuration.md`, `upstream_oauth2.providers` |
| Forme de l'identifiant (`localpart`) | `MAS/docs/reference/configuration.md`, `claims_imports.localpart.template` |
| Création de compte par `api` | API d'administration de MAS : `POST /api/admin/v1/users`, `POST /api/admin/v1/upstream-oauth-links` (`MAS/docs/api/spec.json`) |
| Service d'application (`@agent-…`) | `SY/docs/application_services.md` ; option `app_service_config_files` |
| Fédération coupée | option `federation_domain_whitelist` |
| Annuaire limité | option `user_directory.search_all_users` |
| Salons publics | options `room_list_publication_rules`, `alias_creation_rules` ; rappel `user_may_create_room` |
| Filtrage des invitations | API de modules, rappel `user_may_invite` (`SY/docs/modules/spam_checker_callbacks.md`) |
| Suppression d'un salon | `DELETE /_synapse/admin/v2/rooms/<room_id>` avec `purge` (`SY/docs/admin_api/rooms.md`) |
| Processus multiples (« workers ») | `SY/docs/workers.md` |

Réservé à l'édition payante : Synapse Pro (empreinte mémoire « 5x smaller », jusqu'à 50 organisations par partition, https://element.io/server-suite/synapse-pro) et, selon https://element.io/server-suite/community, « autoscaling, multi-tenancy ». Aucune de ces fonctions n'est requise par A-5.3 : une organisation = un espace dans le Synapse de la cellule.

## Q3 Contenant d'une organisation et test à deux organisations (annuaire, recherche, invitation, partage)
Seuil : 0 fuite sur 4 essais.

Contenant : espace Matrix `t_<32 hexa>` et salon général à règle d'entrée `restricted` (membres de l'espace). Configuration prévue, toutes options lues le 2026-12-19 dans `SY/docs/usage/configuration/config_documentation.md` :
- `federation_domain_whitelist: []` : « Specifying an empty list (`[]`) here is the recommended way of disabling federation » ; plus aucun écouteur `federation` exposé.
- `user_directory.search_all_users: false` (valeur par défaut) : « search results will only contain users visible in public rooms and users sharing a room with the requester ».
- `room_list_publication_rules` non défini : « no one may publish to the room list (except server admins) » ; `alias_creation_rules: []` : refuse toute création d'alias ; `allow_public_rooms_without_auth` et `allow_public_rooms_over_federation` à `false` (valeurs par défaut).
- La configuration ne sait pas interdire un salon à règle d'entrée `public` (joignable par identifiant) ni filtrer une invitation selon l'organisation : seule l'option `block_non_admin_invites` existe, et elle bloque toutes les invitations.

Essai à deux organisations (étape 2 de P6-T019) : deux espaces `t_a` et `t_b`, deux comptes par espace, configuration ci-dessus ; quatre essais depuis un compte de A : (1) recherche d'un compte de B dans l'annuaire (`/user_directory/search`), (2) invitation d'un compte de B par identifiant connu dans un salon de A, (3) entrée dans le salon général de B par son identifiant, (4) création d'un salon `public` puis entrée d'un compte de B. Attendu par la configuration seule : (1) et (3) refusés ; (2) et (4) **acceptés** (rien ne les filtre). **Non mené : à vérifier sur pile.** Le repli (module de filtrage) est donc retenu d'office.

## Q4 Connexion OIDC avec Keycloak ; création de compte à la première connexion désactivable ou sans effet
Seuil : oui.

- Synapse délègue l'authentification à MAS (`matrix_authentication_service.enabled`) ; MAS se connecte à Keycloak comme fournisseur amont (`upstream_oauth2.providers`, client OIDC `mas`).
- Création à la première connexion : MAS crée le compte à la première connexion amont, avec le `localpart` imposé par `claims_imports.localpart` (`action: require`, `skip_confirmation: true`). Sans effet pour un compte Keycloak qui n'est membre d'aucune organisation : son compte Matrix n'est dans aucun espace et l'annuaire ne montre que les comptes partageant un salon. Le fournisseur peut aussi exiger un jeton d'inscription (`registration_token_required`, `MAS/docs/reference/configuration.md`), ce qui coupe la création à la connexion si `api` crée les comptes d'avance (voir Q5). Lu le 2026-12-19 ; comportement à vérifier sur pile.

## Q5 API d'administration : créer, lire, supprimer un contenant et un compte
Seuil : les six opérations existent.

- Compte (MAS, `MAS/docs/api/spec.json`, lu le 2026-12-19) : créer `POST /api/admin/v1/users` (`username`, `displayname`), lier à Keycloak `POST /api/admin/v1/upstream-oauth-links` (`user_id`, `provider_id`, `subject` = `sub`), lire `GET /api/admin/v1/users/{id}` ou `/users/by-username/{username}`, supprimer : il n'existe que `POST /api/admin/v1/users/{id}/deactivate`, qui « will ask the homeserver to make them leave all rooms » et demande l'effacement RGPD sauf `skip_erase: true`.
- Contenant (Synapse) : créer l'espace par l'API client (`POST /_matrix/client/v3/createRoom`, `creation_content.type = m.space`) sous l'identité du service d'application ; lire `GET /_synapse/admin/v1/rooms/<room_id>` ; supprimer `DELETE /_synapse/admin/v2/rooms/<room_id>` avec `"purge": true` (`SY/docs/admin_api/rooms.md`, section « Delete Room API »).
- Les six opérations existent ; la « suppression » d'un compte est une désactivation avec effacement.

## Q6 Suppression : après retrait du contenant, plus aucune donnée lisible
Seuil : vérifié par lecture.

`DELETE /_synapse/admin/v2/rooms/<room_id>` avec `purge: true` retire le salon de la base ; la documentation qualifie la suppression de « very destructive » et ne décrit qu'une tentative de rétablir un salon, sans retour des données purgées (section « Undoing room deletions », `SY/docs/admin_api/rooms.md`, lu le 2026-12-19). Côté compte, `POST /api/admin/v1/users/{id}/deactivate` demande l'effacement RGPD au serveur sauf `skip_erase: true` (`MAS/docs/api/spec.json`, lu le 2026-12-19). Médias du salon et lecture directe de la base après purge : à vérifier sur pile.

## Q7 État : bases, objets, volumes ; restauration jouée
Seuil : restauration réussie sur la recette.

Bases `brick_synapse` (PostgreSQL) et `brick_mas` (PostgreSQL) ; médias dans `media_store_path` (volume) par défaut. Stockage objet des médias : module externe `synapse-s3-storage-provider` (https://github.com/matrix-org/synapse-s3-storage-provider, Apache-2.0, actif le 2026-12-15, lu le 2026-12-19) branché par `media_storage_providers` ; non inclus dans Synapse. Restauration jouée sur la recette : à vérifier (recette de P5).

## Q8 Charge : repère de l'éditeur, puis mesure à E3
Seuil : repère écrit ; mesure à E3.

- Repère de l'éditeur lu le 2026-12-19 : ESS Community « small to mid-sized deployments (1–100 users) » (https://element.io/server-suite/community) ; Synapse Pro, pas de chiffre de comptes, seulement « memory footprint is 5x smaller » (https://element.io/server-suite/synapse-pro). Le repère « environ 50 000 simultanés » cité en A-5.3 n'a pas été retrouvé dans ces pages : **à vérifier** (source à citer ou chiffre à retirer).
- Synapse libre se répartit en processus (« workers », `SY/docs/workers.md`) ; une cellule (repère 5 000 comptes) dépasse le repère de 100 comptes de l'éditeur pour ESS Community. Mesure à E3 : P6-T064. Repli : report CMP-48 (A-5.3).

## Q9 Interface en arabe, droite à gauche, et en français
Seuil : parcours principal utilisable dans les deux.

- Français : `EW/apps/web/src/i18n/strings/fr.json`, 3 658 chaînes pour 3 645 en anglais (`en_EN.json`), comptées le 2026-12-19.
- **Arabe : absent.** Aucun fichier `ar.json` dans `EW/apps/web/src/i18n/strings/` le 2026-12-19 (langues présentes : 43, dont `he` et `fa`). Un `ar.json` existait encore à la version 1.11.40 (`src/i18n/strings/ar.json`) et n'existe plus à la 1.11.50 ; les traductions passent par Localazy avec le filtre `filter_untranslated` (`EW/localazy.json`). Le seuil n'est pas atteint pour l'arabe.
- Droite à gauche : présence de l'hébreu et du persan ; rendu d'Element en droite à gauche : à vérifier sur pile.

## Q10 Canal des correctifs de sécurité sans abonnement
Seuil : identifié ; règle des 72 h tenable.

Les avis sont publics, sans abonnement : https://github.com/element-hq/synapse/security/advisories (trois avis publiés le 2026-12-17 avec la 1.167.1, dont GHSA-5932-7xvf-gh5q et GHSA-85qm-j8xp-c5c8), https://github.com/element-hq/matrix-authentication-service/security/advisories, https://github.com/element-hq/element-web/security/advisories (avis publiés le 2026-12-17). Lu le 2026-12-19. Les correctifs sortent dans des versions publiques le jour de l'avis ; 72 h tenables, délai réel image comprise à mesurer.

## Points demandés par la tâche (P6-T019)
- **Forme de l'identifiant produit par MAS.** `@u-<32 hexa>:{cellHost}` est possible de deux façons : (a) `claims_imports.localpart.template: "u-{{ user.sub | replace('-', '') }}"` avec `action: require`, le `sub` de Keycloak étant notre `UserId` (référentiel, type `UserId`) ; MAS rend ces gabarits par minijinja avec ses filtres de base (`MAS/crates/handlers/src/upstream_oauth2/template.rs`) ; (b) création d'avance par `api` : `POST /api/admin/v1/users` avec `username: "u-<32 hexa>"` puis `POST /api/admin/v1/upstream-oauth-links` avec le `sub`. (b) ne dépend d'aucun gabarit et est retenu ; rendu exact de (a) : à vérifier sur pile.
- **Service d'application pour `@agent-…`.** Fichier déclaré par `app_service_config_files`, espace de noms `users: [{ exclusive: true, regex: "@agent-[0-9a-f]{32}:<cellHost>" }]` (`SY/docs/application_services.md`). Avec MAS, `/register` est remplacé par `RegisterAppServiceOnlyRestServlet`, qui « only allows the `m.login.application_service` login type » et ne crée ni appareil ni jeton (`SY/synapse/rest/client/register.py`, lu le 2026-12-19) : l'enregistrement des comptes d'agent reste possible ; la connexion `m.login.application_service` ne l'est plus (`MAS/docs/setup/migration.md`), ce qui ne nous gêne pas (chiffrement coupé dans les salons où siège un agent, A-5.3). L'écriture se fait avec le jeton du service et `?user_id=@agent-…`.
- **Identifiant de transaction comme garde d'idempotence.** Spécification v1.20 : « The scope of a transaction ID is for a single device, and a single HTTP endpoint » ; une répétition rend la même réponse (https://spec.matrix.org/latest/client-server-api/#transaction-identifiers, lu le 2026-12-19). La portée pour un service d'application qui agit sous `user_id=` sans appareil : à vérifier sur pile. Garde retenue : `txnId` dérivé de notre clé d'idempotence (`<RunId>-<n>`), plus la garde d'idempotence de `api`.
- **Fédération, annuaire global, salons publics.** Voir Q3 : fédération coupée par `federation_domain_whitelist: []` ; annuaire limité par `search_all_users: false` ; publication dans la liste des salons refusée par défaut. Création d'un salon `public` : non interdite par la configuration ; refusée par le module (repli).
- **Invitation par identifiant connu entre organisations.** Aucune option ne la refuse sans bloquer toutes les invitations (`block_non_admin_invites`). Repli : module de filtrage (Repli, point 1).
- **Arabe dans Element.** Absent (Q9).
- **Repère de charge de l'édition libre.** Voir Q8 : 1–100 comptes pour ESS Community selon l'éditeur ; 50 000 non retrouvé.

## Repli
1. Module de filtrage Synapse (API de modules, `SY/docs/modules/spam_checker_callbacks.md`, lu le 2026-12-19), écrit par nous sous AGPL : `user_may_invite(inviter, invitee, room_id)` refuse (`Codes.FORBIDDEN`) toute invitation entre deux comptes sans espace commun ; `user_may_join_room` refuse l'entrée dans un salon hors des espaces du compte ; `user_may_create_room` refuse un salon `public` ou `preset: public_chat` (argument `room_config` depuis Synapse 1.132.0). Essai de A-5.3 rejoué avec le module.
2. Arabe : brique `chat` non ouverte aux organisations arabophones tant qu'Element n'a pas de traduction arabe (A-10.3) ; voie de montée : contribution de la traduction par Localazy.
3. Charge : au-delà du repère mesuré à E3, report CMP-48 ; une instance Synapse par cellule, jamais partagée entre cellules.

Conclusion : adoptée avec repli
