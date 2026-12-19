# Fiche R-48 — Stalwart (brique `mail`)

Version lue : Stalwart 1.3.1, publiée le 2026-12-16 (https://github.com/stalwartlabs/stalwart/releases/tag/v1.3.1, lu le 2026-12-19). Code lu au commit `711a43325094162de8aec4ad58bd404d1018ddf8` de `main` (2026-12-16), noté `S` ci-dessous : `S/<chemin>` = `https://github.com/stalwartlabs/stalwart/blob/711a43325094162de8aec4ad58bd404d1018ddf8/<chemin>`.

Méthode : lecture du dépôt (en-têtes SPDX des fichiers, schéma d'objets embarqué), du `README.md`, du `SECURITY.md`, du `CHANGELOG.md`, et des pages https://stalw.art/compare/ et https://stalw.art/enterprise/ (lues le 2026-12-19). Aucun conteneur n'a été lancé : la machine de rédaction est un serveur de production où aucune pile ne tourne. Tout essai qui exige une image est décrit et reste « à vérifier sur pile ».

Le schéma d'objets d'administration est livré en deux variantes dans le dépôt : `S/resources/schema/schema_oss.json.gz` (édition libre) et `S/resources/schema/schema.json.gz` (avec l'édition « Enterprise »). Leur différence, calculée le 2026-12-19, sert de preuve de localisation des fonctions (Q2).

## Q1 Licence du dépôt et de chaque image, lue le jour de la fiche
Seuil : licence libre ; aucun dossier commercial activé.

- Dépôt : double licence AGPL-3.0 et « Stalwart Enterprise License 3.0 (SELv3) », propriétaire (`S/README.md`, section « License » ; textes dans `S/LICENSES/` : `AGPL-3.0-only.txt`, `LicenseRef-SEL.txt` daté « Last Update: December 5, 2026 », plus `Apache-2.0.txt`, `MIT.txt`, `Unlicense.txt` ; lu le 2026-12-19). L'API GitHub ne reconnaît aucune licence unique pour ce dépôt (`license: null`, lu le 2026-12-19).
- Répartition par fichier (en-têtes REUSE, comptés le 2026-12-19 sur `crates/`) : 1 835 fichiers `AGPL-3.0-only OR LicenseRef-SEL`, 568 `AGPL-3.0-only`, 77 fichiers entiers `LicenseRef-SEL` seulement (dont `crates/common/src/enterprise/`, `crates/scim/`, `crates/scim-proto/`, `crates/store/src/backend/composite/`, `crates/smtp/src/queue/tenant.rs`, `crates/groupware/src/archive.rs`), et des extraits `SPDX-SnippetBegin … LicenseRef-SEL` derrière `#[cfg(feature = "enterprise")]` dans des fichiers libres (exemple : `S/crates/jmap/src/registry/mapping/domain.rs`, fonction `tenant_id`).
- Image officielle : le `S/Dockerfile` compile avec `--features "sqlite postgres mysql rocks foundationdb s3 redis keep azure nats enterprise exchange"`. Le code SEL est donc **compilé** dans l'image publiée ; il n'est **actif** qu'avec une clé de licence (`Core::is_enterprise_edition()` rend vrai seulement si une licence non expirée est chargée, `S/crates/common/src/enterprise/mod.rs`, l. 251). La fonctionnalité Cargo `enterprise` figure aussi dans les fonctionnalités par défaut (`S/crates/main/Cargo.toml`, l. 54).
- Licence de l'image elle-même (étiquettes OCI, paquets Debian de `debian:trixie-slim`) : à vérifier par le garde-licences des images (P6-T021).
- Lecture pour le seuil : aucune clé de licence n'est configurée chez nous (aucun objet `x:Enterprise`), donc aucun dossier commercial **activé**. Option plus stricte, à trancher avec P5 : construire notre image sans la fonctionnalité `enterprise` (`--no-default-features --features "postgres s3 redis"` ou voisin) ; compilation à vérifier.

## Q2 Fonctions nécessaires hors de l'édition payante
Seuil : liste des fonctions, chacune localisée dans le code libre.

Objets présents dans `schema_oss.json.gz` (édition libre), lus le 2026-12-19 :

| Besoin (A-5.1, B-2.10) | Objet ou fonction dans l'édition libre | Libre ? |
|---|---|---|
| Domaine | `x:Domain` (champs `name`, `aliases`, `dkimManagement`, `dnsManagement`, `dnsZoneFile`, `enable`…) | oui |
| Boîte | `x:Account`, variante `User` (champs `name`, `emailAddress`, `aliases`, `domainId`, `quotas`, `usedDiskQuota`, `credentials`, `roles`, `permissions`, `locale`) | oui |
| Quota par boîte | `x:Account.quotas`, table `StorageQuota → entier` dont `maxDiskQuota`, `maxEmails`, `maxAppPasswords` | oui |
| Mot de passe d'application | `x:AppPassword` (`description`, `expiresAt`, `allowedIps`, `permissions`, `secret` fixé par le serveur) | oui |
| Clé de plateforme pour `api` | `x:ApiKey` (mêmes champs) | oui |
| DKIM | `x:DkimSignature` (Ed25519, RSA, DKIM2) et `x:Domain.dkimManagement` `Automatic`/`Manual` | oui |
| Stockage objet des messages | `x:BlobStore`, variante `S3` (« S3-compatible blob storage », inclus dans l'édition libre selon https://stalw.art/compare/) | oui |
| OIDC (Keycloak) | `x:Directory`, variante `Oidc` ; `x:OidcProvider` | oui |
| JMAP, IMAP, SMTP, CalDAV, CardDAV | crates `jmap`, `imap`, `smtp`, `dav` sous `AGPL-3.0-only OR LicenseRef-SEL` | oui |
| Sauvegarde | `x:DataRetention/DataBackup` | oui |
| **Groupement d'organisation (multi-organisation)** | `x:Tenant`, champs `memberTenantId` de `x:Account` et `x:Domain` : **présents seulement dans `schema.json.gz`** | **non (SEL)** |
| SCIM | `crates/scim/` entier sous `LicenseRef-SEL` | non (non requis) |
| Répliques de lecture, stockage partitionné | `S/crates/store/src/backend/composite/read_replica.rs`, `sharded_blob.rs` sous `LicenseRef-SEL` | non (non requis à M7) |
| Archivage et restauration de comptes supprimés | `x:ArchivedItem` (SEL) ; « Account archiving and un-deletion » marqué Enterprise sur https://stalw.art/compare/ | non (non requis) |

Objets réservés à l'édition payante, par différence des deux schémas : `x:AiModel`, `x:Alert`, `x:ArchivedItem`, `x:DataRetention/ArchivingRetention`, `x:DataRetention/TelemetryRetention`, `x:Enterprise`, `x:MessagingGateway` (et variantes), `x:Metric`, `x:MetricsStore`, `x:SpamAi`, `x:Tenant`, `x:Trace` (et variantes), `x:TracingStore`. La page https://stalw.art/compare/ (lue le 2026-12-19) le confirme : « Multi-tenancy with per-tenant quotas and isolation » est « Not included » dans l'édition libre.

Conséquence : l'alerte R-48 de A-5.1 est confirmée. Le « groupement `t_<32 hexa>` » de A-5.1 n'existe pas dans l'édition libre ; le contenant d'une organisation devient l'ensemble de ses `x:Domain` et des `x:Account` rattachés (`domainId`), tenu par nos tables `mail_domains` et `mailboxes`.

## Q3 Contenant d'une organisation et test à deux organisations (annuaire, recherche, invitation, partage)
Seuil : 0 fuite sur 4 essais.

Sans `x:Tenant`, l'édition libre ne cloisonne pas deux organisations d'une même instance : tout compte authentifié voit, par défaut, l'annuaire du serveur. Le correctif 1.3.1 (`S/CHANGELOG.md`, section « Tenants », lu le 2026-12-19 ; avis GHSA-gm3m-m78r-xcg4 du 2026-12-16) montre les surfaces concernées : `PROPFIND` de principal WebDAV, `Principal/getAvailability` JMAP, disponibilités CalDAV, `GetUserAvailability` EWS, et les partages entre comptes.

Configuration d'isolation à essayer (tout est dans l'édition libre, lu le 2026-12-19 dans `schema_oss.json.gz`) :
1. `x:Sharing.allowDirectoryQueries = false` (« Whether authenticated users can query the directory via WebDAV and JMAP »). Réglage global, non par domaine.
2. Rôle des membres sans les permissions de recherche de principaux et de partage : `jmapPrincipalGet`, `jmapPrincipalQuery`, `jmapPrincipalGetAvailability`, `davPrincipalList`, `davPrincipalMatch`, `davPrincipalSearch`, `davPrincipalSearchPropSet`, `davPrincipalAcl`, `davFileAcl`, `davCardAcl`, `davCalAcl`, `imapAclSet` (enum `Permission`, 690 valeurs). Effet : plus aucun partage de dossier, d'agenda ni de carnet, **y compris dans la même organisation**. `x:Sharing.maxShares` a un minimum de 1 et ne peut pas couper le partage.
3. Partage JMAP par la propriété `shareWith` des objets `Mailbox`, `Calendar`, `AddressBook` : permission propre non trouvée, à vérifier sur pile.

Essai à deux organisations (A-5.1) : deux domaines `a.test` et `b.test`, deux boîtes par domaine, configuration ci-dessus ; quatre essais depuis un compte de `a.test` : (1) autocomplétion d'un destinataire `b…` dans Bulwark, (2) recherche CardDAV `addressbook-query` et `PROPFIND` de principaux, (3) `Principal/query` et `Principal/getAvailability` JMAP, (4) partage d'un dossier et d'un agenda vers une boîte de `b.test`. Résultat attendu : 0 fuite. **Non mené : à vérifier sur pile** (aucune image lancée sur la machine de rédaction, 2026-12-19).

## Q4 Connexion OIDC avec Keycloak ; création de compte à la première connexion désactivable ou sans effet
Seuil : oui.

- Connexion : `x:Directory` variante `Oidc` (champs `issuerUrl`, `claimUsername`, `claimName`, `claimGroups`, `usernameDomain`, `acceptedAudiences`…) ; exemple d'émetteur Keycloak donné par la description de `issuerUrl` (« https://sso.example.com/realms/myrealm »). Lu le 2026-12-19 dans `schema_oss.json.gz`.
- Création à la première connexion : un compte d'annuaire externe est synchronisé à la connexion (`Server::synchronize_account`, `S/crates/common/src/cache/directory.rs`, l. 36). L'adresse doit appartenir à un domaine hébergé (`validate_address`), sinon la connexion échoue. Aucun réglage pour couper cette création n'a été trouvé (à vérifier). Effet chez nous : un compte Keycloak dont l'adresse est dans un domaine d'une organisation obtiendrait une boîte de ce domaine. **Sans effet** si `claimUsername` vaut l'adresse de boîte créée par `api` (nom de connexion = adresse complète, A-5.1) et si Keycloak n'émet ce champ que pour les membres. Comportement exact : à vérifier sur pile.

## Q5 API d'administration : créer, lire, supprimer un contenant et un compte
Seuil : les six opérations existent.

- L'administration passe par JMAP (`POST /jmap/`, capacité `urn:stalwart:jmap`), méthodes `x:<Objet>/get|set|query` (`S/crates/jmap-proto/src/request/method.rs`, l. 258). L'API REST `S/api/v1/openapi.yml` (« Stalwart Management API ») ne couvre que la connexion, le schéma et la télémétrie : « most of the server's configuration and data is managed via JMAP ». Lu le 2026-12-19.
- Authentification de `api` : `x:ApiKey` (jeton porteur), permissions `sysDomain*`, `sysAccount*`, `sysAppPassword*`.
- Six opérations : contenant = domaine (`x:Domain/set` create, `x:Domain/get`, `x:Domain/set` destroy ; permissions `sysDomainCreate`, `sysDomainGet`, `sysDomainDestroy`) ; compte = boîte (`x:Account/set` create, `x:Account/get`, `x:Account/set` destroy ; `sysAccountCreate`, `sysAccountGet`, `sysAccountDestroy`). Les six existent. Forme exacte des requêtes : à vérifier sur pile.

## Q6 Suppression : après retrait du contenant, plus aucune donnée lisible
Seuil : vérifié par lecture.

L'« undelete » de comptes est réservé à l'édition payante (https://stalw.art/compare/, lu le 2026-12-19), ce qui laisse attendre une suppression définitive dans l'édition libre. Tâche de nettoyage des partages après retrait : `taskShareRevokeCleanup`. Vérification par lecture (IMAP, JMAP, DAV et lecture directe du stockage objet après `x:Account/set` destroy puis `x:Domain/set` destroy) : à vérifier sur pile.

## Q7 État : bases, objets, volumes ; restauration jouée
Seuil : restauration réussie sur la recette.

État : magasin de données `x:DataStore` (variantes dont PostgreSQL), magasin d'objets `x:BlobStore` (S3), index `x:SearchStore`, mémoire `x:InMemoryStore` ; sauvegarde `x:DataRetention/DataBackup` (lu le 2026-12-19 dans `schema_oss.json.gz`). Restauration jouée sur la recette : à vérifier (recette de P5).

## Q8 Charge : repère de l'éditeur, puis mesure à E3
Seuil : repère écrit ; mesure à E3.

Repère de l'éditeur : aucun chiffre publié. La page https://stalw.art/enterprise/ (lue le 2026-12-19) réserve « read replicas and sharded storage for the largest deployments » à l'édition payante sans donner de nombre de boîtes ni de mesure. La grappe (« Cluster coordination ») est dans l'édition libre (https://stalw.art/compare/). Mesure à E3 : P6-T064. Repère de travail retenu : une instance par cellule, et une instance dédiée au-delà de 500 boîtes par organisation (repli).

## Q9 Interface en arabe, droite à gauche, et en français
Seuil : parcours principal utilisable dans les deux.

- Serveur : les textes émis par Stalwart (avis, invitations) existent en `ar-SA` et `fr-FR` : 1 098 entrées `ar-SA` pour 1 098 `en-US` dans `S/resources/locales/i18n.yml` (compté le 2026-12-19).
- Interface web des membres = Bulwark (fiche propre avant son manifeste) : dépôt https://github.com/bulwarkmail/webmail, version 1.23.0 du 2026-12-15 ; dossiers `locales/ar` et `locales/fr` présents ; `i18n/direction.ts` met `ar`, `he`, `fa` en droite à gauche (lu le 2026-12-19). Parcours principal utilisable en arabe : à vérifier sur pile. Note pour la fiche de Bulwark : son `LICENSE` est l'AGPL-3.0-only avec une permission additionnelle « provisional » pour les magasins d'applications (lu le 2026-12-19), et l'API GitHub le classe « Other ».

## Q10 Canal des correctifs de sécurité sans abonnement
Seuil : identifié ; règle des 72 h tenable.

`S/SECURITY.md` (lu le 2026-12-19) : la série 1.x est maintenue, les correctifs ne sortent que dans la dernière version mineure ; la 0.16.x est maintenue jusqu'au 2027-06-01. Les avis sont publiés sans abonnement dans https://github.com/stalwartlabs/stalwart/security/advisories (trois avis publiés le 2026-12-16 avec la 1.3.1, dont GHSA-m4r2-2mw2-rcfv et GHSA-835h-7v8h-pvm5). L'abonnement payant ajoute un support prioritaire, pas de correctif réservé (`S/README.md`, l. 173). Canal identifié ; 72 h tenables si l'on suit la dernière mineure (montée sans migration au sein de 1.x selon `SECURITY.md`) ; délai réel entre avis et image : à mesurer.

## Points demandés par la tâche (P6-T018)
- **API de gestion.** Groupement : absent de l'édition libre (`x:Tenant`, SEL). Domaine : `x:Domain`. Boîte : `x:Account` (`User`). Quota : `x:Account.quotas.maxDiskQuota` (octets) et `usedDiskQuota`. Mot de passe d'application : `x:AppPassword`. Tout par JMAP `x:<Objet>/set`, avec une `x:ApiKey` de plateforme.
- **Délégation de service sur une boîte.** La permission `impersonate` (« Act on behalf of another user ») est globale, sans restriction à une boîte (enum `Permission`, lu le 2026-12-19). Aucune délégation limitée à une boîte n'a été trouvée : **repli de A-5.1 appliqué**, un mot de passe d'application créé avec la boîte (`x:AppPassword`, `permissions` réduites à JMAP et IMAP, `allowedIps` = sortie de `api worker`), scellé sous `brick_account`.
- **Clé DKIM avant vérification du domaine.** Stalwart n'a pas d'étape de vérification de domaine (aucun champ de ce type dans `x:Domain`). Deux voies libres : `dkimManagement = Automatic` (clé produite par la tâche `dkim_management`, `S/crates/services/src/task_manager/tasks/dkim.rs`) ou `Manual` avec un `x:DkimSignature` dont `privateKey` est fourni par `api`. L'enregistrement DNS à publier est lisible dans `x:Domain.dnsZoneFile`. Présence de la clé dès la création du domaine en mode `Automatic` : à vérifier sur pile ; le mode `Manual` la garantit.
- **Stockage objet des messages dans l'édition libre.** Oui : `x:BlobStore` variante `S3`. Seul le stockage objet partitionné (`sharded_blob.rs`) est payant.
- **Liste des mots de passe d'application.** `x:AppPassword/query` puis `/get` (permissions `sysAppPasswordQuery`, `sysAppPasswordGet`) ; `secret` est fixé par le serveur (`serverSet`). Relecture du secret après création : à vérifier sur pile (attendu : jamais).

## Repli
1. Isolation portée par notre provisionnement, avec la configuration de Q3 (annuaire fermé, rôle sans recherche de principaux ni partage) ; une organisation n'a pas de partage de dossier, d'agenda ni de carnet tant que le multi-organisation n'est pas libre.
2. Une instance Stalwart par organisation de plus de 500 boîtes (A-5.1), et pour toute organisation qui exige le partage entre ses membres.
3. Délégation remplacée par un mot de passe d'application par boîte, scellé (voir ci-dessus).
4. Si l'essai de Q3 montre une fuite que la configuration ne ferme pas : une instance par organisation pour toutes, ou brique écartée.

Conclusion : adoptée avec repli
