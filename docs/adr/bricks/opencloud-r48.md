# Fiche R-48 — OpenCloud (antivirus, partage, gel)

Version lue : OpenCloud 9.3.0, publiée le 2026-12-08 (https://github.com/opencloud-eu/opencloud/releases/tag/v9.3.0, lu le 2026-12-19). Code lu au commit `eb22319a8ed12189fa41e57344b123eaaae8f79b` de `main` (2026-12-18), noté `OC` ci-dessous : `OC/<chemin>` = `https://github.com/opencloud-eu/opencloud/blob/eb22319a8ed12189fa41e57344b123eaaae8f79b/<chemin>`.

Portée : cette fiche répond aux questions d'antivirus, de partage et de gel posées par P6-T020 (A-5.8, A-5.16, A-10.3). L'isolation, l'identité de service WebDAV et la restauration d'OpenCloud relèvent de l'essai S1 : `docs/adr/spikes/S1-resultat.md` n'existe pas le 2026-12-19, ces points restent « à confirmer par l'essai S1 ».

Méthode : lecture du dépôt (README et configuration de chaque service, code du service `antivirus` et de `postprocessing`), du dépôt `opencloud-eu/reva` (WebDAV), des dépôts des clients, et de la page https://opencloud.eu/en/subscription-support (lue le 2026-12-19). Aucun conteneur n'a été lancé : la machine de rédaction est un serveur de production. L'essai EICAR avec `clamd` (étape 2 de P6-T020) est décrit en Q3 et reste « à vérifier sur pile ».

## Q1 Licence du dépôt et de chaque image, lue le jour de la fiche
Seuil : licence libre ; aucun dossier commercial activé.

- Serveur : Apache-2.0 (`OC/LICENSE` ; « The OpenCloud server is released under Apache 2.0 », `OC/README.md` ; API GitHub `Apache-2.0`). Lu le 2026-12-19. Aucun fichier sous licence commerciale ni clé de licence trouvés dans le dépôt.
- Clients (API GitHub, lu le 2026-12-19) : `opencloud-eu/desktop` GPL-2.0, `opencloud-eu/android` GPL-2.0, `opencloud-eu/ios-app` GPL-3.0, `opencloud-eu/web` AGPL-3.0.
- Images : `OC/Dockerfile` construit sur `alpine:3` ; licences des images publiées : à vérifier par le garde-licences des images (P6-T021).
- Les offres payantes (https://opencloud.eu/en/subscription-support, lu le 2026-12-19) différencient des versions (« Production and LTS releases », durée de LTS) et des fonctions de service ; aucune « édition entreprise » distincte n'y est décrite.

## Q2 Fonctions nécessaires hors de l'édition payante
Seuil : liste des fonctions, chacune localisée dans le code libre.

| Besoin | Localisation dans le dépôt libre (lu le 2026-12-19) |
|---|---|
| Antivirus à chaque dépôt | service `OC/services/antivirus/` (Apache-2.0), branché par l'étape `virusscan` de `POSTPROCESSING_STEPS` (`OC/services/postprocessing/pkg/config/config.go`) |
| Politique de liens publics | `OC_DISABLE_NEW_PUBLIC_LINKS`, `OC_SHARING_PUBLIC_SHARE_MUST_HAVE_PASSWORD`, `OC_SHARING_PUBLIC_WRITEABLE_SHARE_MUST_HAVE_PASSWORD` (`OC/services/sharing/pkg/config/config.go`, `OC/services/frontend/pkg/config/config.go`) |
| Règles d'accès (refus par méthode, taille, chemin) | service `OC/services/policies/` (OPA, rego) |
| Empreintes en WebDAV | propriété `oc:checksums` (dépôt `opencloud-eu/reva`, `internal/http/services/owncloud/ocdav/propfind/propfind.go`) |
| Clients OIDC de bureau et mobiles | `OC/services/idp/pkg/config/defaults/defaultconfig.go` |
| Multi-organisation (pour S1) | `OC_MULTI_TENANT_ENABLED` (« introductionVersion 4.0.0 ») ; décision `OC/docs/adr/0001-simple-multi-tenancy-using-a-single-opencloud-instance.md`, statut « proposed » |

Point levé (A-5.8 : « à lever à M0 ») : la page des offres liste « Antivirus scanning interface » pour les offres Professional et Premium seulement, et « Multi-tenancy is available on the Premium plan » (https://opencloud.eu/en/subscription-support, lu le 2026-12-19). Le code de ces deux fonctions est pourtant dans le dépôt Apache-2.0. Lecture retenue : l'offre vend le support et la mise en place (la même page dit que l'installation d'un antivirus est un service de partenaire) ; la licence Apache-2.0 du code ne restreint pas son usage. Confirmation écrite de l'éditeur : à vérifier.

## Q3 Contenant d'une organisation et test à deux organisations (annuaire, recherche, invitation, partage)
Seuil : 0 fuite sur 4 essais.

Isolation entre organisations : critère 2 de l'essai S1 (A-5.16), à confirmer par l'essai S1. Fait lu : l'ADR 0001 du dépôt (« proposed », 2025-05-20) écrit « OpenCloud does currently not have any concept of multi-tenancy » au moment de sa rédaction et prévoit « There is no need to isolate the storage of the tenants from each other ».

Essai propre à cette fiche (étape 2 de P6-T020), à mener sur une image locale : OpenCloud 9.3.0 et `clamav/clamav` ; `POSTPROCESSING_STEPS=virusscan`, `ANTIVIRUS_SCANNER_TYPE=clamav`, `ANTIVIRUS_CLAMAV_SOCKET=tcp://clamav:3310` (puis socket unix partagé), `ANTIVIRUS_INFECTED_FILE_HANDLING=delete`, `ANTIVIRUS_MAX_SCAN_SIZE=100MB` ; (1) dépôt du fichier d'essai EICAR reconstruit en mémoire ⇒ fichier jamais servi, événement d'infection au journal ; (2) `clamd` arrêté ⇒ dépôt jamais servi ; (3) fichier de 150 Mo dont la signature EICAR est au-delà de 100 Mo ⇒ comportement noté ; (4) dépôt sain ⇒ servi. **Non mené : à vérifier sur pile.**

## Q4 Connexion OIDC avec Keycloak ; création de compte à la première connexion désactivable ou sans effet
Seuil : oui.

« The OpenCloud backend authenticates users via OpenID Connect using either an external IdP like Keycloak or the embedded LibreGraph Connect » (`OC/README.md`, l. 62, lu le 2026-12-19). Création à la première connexion : `PROXY_AUTOPROVISION_ACCOUNTS`, faux par défaut (`OC/services/proxy/pkg/config/defaults/defaultconfig.go`, l. 105) : désactivable. Choix effectif pour la plateforme : essai S1.

## Q5 API d'administration : créer, lire, supprimer un contenant et un compte
Seuil : les six opérations existent.

API Graph du service `OC/services/graph/` (comptes, espaces) ; la capacité annoncée `graph.users.create_disabled` et `delete_disabled` vaut l'inverse de `LDAPServerWriteEnabled` (`OC/services/frontend/pkg/revaconfig/config.go`, lu le 2026-12-19) : création et suppression de comptes par OpenCloud seulement si son annuaire est inscriptible. Les six opérations et leur forme : à confirmer par l'essai S1 et par P2 (`ensureSpace`), hors du champ de cette fiche. À vérifier.

## Q6 Suppression : après retrait du contenant, plus aucune donnée lisible
Seuil : vérifié par lecture.

Gel légal (le besoin inverse) : aucune fonction de gel ou de conservation légale trouvée dans le dépôt (recherche de `legal hold`, `legalhold`, `retention` dans `services/` et `pkg/`, le 2026-12-19 : seuls `GRAPH_USER_SOFT_DELETE_RETENTION_TIME` et la file de l'antivirus apparaissent). La corbeille est purgeable par `STORAGE_USERS_PURGE_TRASH_BIN_*`. Blocage possible d'une suppression : une règle rego du proxy (`OC/services/policies/README.md`, « Proxy Middleware ») peut refuser `DELETE` et `MOVE` sur un chemin d'espace ; les règles ne sont relues qu'au démarrage (« A changed rule set takes effect after a restart »). Couverture des autres chemins de suppression (API Graph, corbeille, purge) : à vérifier sur pile. Suppression définitive après retrait d'un espace : essai S1.

## Q7 État : bases, objets, volumes ; restauration jouée
Seuil : restauration réussie sur la recette.

Hors du champ de cette fiche : essai S1 et recette de P5. Fait lu pour l'antivirus : sa file est le flux `antivirus-queue` de NATS JetStream ; s'il est perdu, le service le recrée et les analyses en attente se reprennent par `opencloud postprocessing resume -s virusscan` (`OC/services/antivirus/README.md`, lu le 2026-12-19). Restauration jouée : à vérifier sur la recette.

## Q8 Charge : repère de l'éditeur, puis mesure à E3
Seuil : repère écrit ; mesure à E3.

Repère de l'éditeur pour l'antivirus (`OC/services/antivirus/README.md`, « Memory Considerations », lu le 2026-12-19) : mémoire ≈ taille maximale analysée × `ANTIVIRUS_WORKERS` × 8 à 14 ; « 50MB file --> factor 14 --> 700MB memory », « 844MB file --> factor 8,3 --> 7GB memory ». L'analyse n'est pas en flux (« Streaming of files to the virus scan service still needs to be implemented »). Repère de charge du serveur entier : non trouvé, à vérifier. Mesure à E3 : P6-T064.

## Q9 Interface en arabe, droite à gauche, et en français
Seuil : parcours principal utilisable dans les deux.

L'interface web liste `ar: 'العربية - Arabic'` et `fr: 'Français - French'` (`packages/web-runtime/src/defaults/languages.ts` du dépôt https://github.com/opencloud-eu/web) et pose `document.documentElement.dir` à `rtl` pour une langue droite-à-gauche (`packages/web-runtime/src/helpers/language.ts`, `isRtlLanguage`). Lu le 2026-12-19. Taux de traduction arabe (Transifex) et parcours principal utilisable : à vérifier sur pile.

## Q10 Canal des correctifs de sécurité sans abonnement
Seuil : identifié ; règle des 72 h tenable.

Avis publics sans abonnement : https://github.com/opencloud-eu/opencloud/security/advisories (par exemple GHSA-wrv2-rmfx-j2jv et GHSA-wj8x-m9gv-8fw9, publiés le 2026-12-08). Correctifs publiés le même jour sur quatre branches : 9.3.0, 9.1.2, 7.2.7, 4.0.11 (2026-12-08). Lu le 2026-12-19. Réserve : l'offre Premium donne un « Early Security Advisory » (https://opencloud.eu/en/subscription-support) ; sans abonnement, on apprend la faille à la publication, avec le correctif. 72 h après publication : tenables.

## Points demandés par la tâche (P6-T020)
- **Service antivirus dans le dépôt libre.** Oui : `OC/services/antivirus/`, Apache-2.0 (voir Q2 pour la mention dans les offres payantes).
- **Protocole.** `ANTIVIRUS_SCANNER_TYPE` = `clamav` ou `icap` (`OC/services/antivirus/README.md`). Pour `clamav`, envoi du fichier par la commande `INSTREAM` de `clamd` (`ScanStream`, `OC/services/antivirus/pkg/scanners/clamav.go`). Le README dit « For `clamav` only local sockets can currently be configured » ; la bibliothèque appelée accepte pourtant `tcp://hôte:port` et `unix://chemin` (`OC/vendor/github.com/dutchcoders/go-clamd/clamd.go`, l. 74 à 80). Adresse TCP vers un `clamd` séparé (A-5.8 : une instance par cellule) : à vérifier sur pile ; sinon `clamd` en conteneur voisin du service antivirus, par socket unix partagé. Pour `icap`, seuls les serveurs qui posent l'en-tête `X-Infection-Found` sont pris en charge.
- **Conduite si `clamd` est injoignable.** Au démarrage, le service vérifie `clamd` (`Ping`) et refuse de démarrer s'il ne répond pas (`ErrScannerNotReachable`, `clamav.go`). En cours de route, une erreur d'analyse (délai, absence de réponse, réponse autre que `OK` ou `FOUND`) donne l'issue `retry` (`OC/services/antivirus/pkg/service/service.go`, l. 465 à 476) ; après `POSTPROCESSING_MAX_RETRIES` échecs (14 par défaut, attente exponentielle de base 5 s, `OC/services/postprocessing/pkg/config/defaults/defaultconfig.go`, l. 37 et 38) l'issue devient `abort` (`OC/services/postprocessing/pkg/postprocessing/postprocessing.go`, l. 59 à 64) : le fichier n'est jamais déplacé vers sa destination. Le comportement est donc le refus, conforme à A-5.8 ; à vérifier sur pile.
- **Fichier infecté.** `ANTIVIRUS_INFECTED_FILE_HANDLING` = `delete` (défaut), `continue` (marque et laisse passer) ou `abort` (garde le dépôt hors de sa destination). Réglage retenu : `delete` ou `abort`, jamais `continue`.
- **Fichier de plus de 100 Mo.** Par défaut `ANTIVIRUS_MAX_SCAN_SIZE = 100MB` (aligné sur `StreamMaxLength` de `clamd`, `OC/services/antivirus/pkg/config/defaults/defaultconfig.go`, l. 40 à 43) et mode « partial » : seuls les 100 premiers Mo sont analysés, le reste non. Autre mode : `skip`, le fichier n'est pas analysé du tout. **Aucun mode ne refuse le fichier.** La documentation nomme le mode par défaut tantôt `partial` (README), tantôt `truncate` (description de la variable) : nom exact à vérifier sur pile. Moyens : relever `ANTIVIRUS_MAX_SCAN_SIZE` et `StreamMaxLength` (coût mémoire en Q8), ou refuser au proxy les dépôts plus gros que la limite analysée par une règle rego sur `input.request.upload_length` et `input.request.content_length` (`OC/services/policies/README.md`, « Request Lengths »).
- **Politique de liens publics et d'invités, par organisation ou par instance.** Par instance seulement : variables d'environnement globales (`OC_DISABLE_NEW_PUBLIC_LINKS`, mots de passe obligatoires) ; aucun réglage par organisation trouvé le 2026-12-19. Invités externes : la décision `OC/docs/adr/0004-guest-users.md` est « postponed » (mars 2026) au profit d'une autre approche (https://github.com/opencloud-eu/opencloud/issues/2513) ; pas de fonction d'invité à régler aujourd'hui.
- **Expiration et mot de passe obligatoires d'un lien.** Mot de passe : oui, par instance (`OC_SHARING_PUBLIC_SHARE_MUST_HAVE_PASSWORD`, et pour les liens en écriture `OC_SHARING_PUBLIC_WRITEABLE_SHARE_MUST_HAVE_PASSWORD`). Expiration obligatoire : non trouvée ; la capacité annoncée aux clients porte `public.expire_date.enabled: false` écrit en dur (`OC/services/frontend/pkg/revaconfig/config.go`, l. 284 à 286) ; seul existe le nettoyage des liens expirés (`OC_SHARING_ENABLE_EXPIRED_SHARES_CLEANUP`).
- **Suppression native bloquable (gel légal).** Pas de fonction de gel ; blocage partiel par règle rego du proxy, relue au démarrage (Q6).
- **Empreintes exposées par WebDAV.** Oui : propriété `oc:checksums` d'un fichier, sous la forme `SHA1:…`, `MD5:…`, `ADLER32:…` (`propfind.go` de `opencloud-eu/reva`, l. 1302 à 1320, lu le 2026-12-19) ; types annoncés par `FRONTEND_CHECKSUMS_SUPPORTED_TYPES` (`sha1`, `md5`, `adler32`). Présence pour tout fichier, y compris écrit par une identité de service : essai S1.
- **Clients OIDC des applications de bureau et mobiles.** Identifiants publics, déclarés par défaut dans l'IdP intégré et repris dans le code des applications : `OpenCloudDesktop` (adresses de retour `http://127.0.0.1`, `http://localhost` ; présent dans `src/libsync/theme.cpp` du dépôt `opencloud-eu/desktop`), `OpenCloudAndroid` (`oc://android.opencloud.eu` ; présent dans `opencloudApp/src/main/res/values/setup.xml` du dépôt `opencloud-eu/android`), `OpenCloudIOS` (`oc://ios.opencloud.eu`), et `web` pour l'interface web (`OC/services/idp/pkg/config/defaults/defaultconfig.go`, l. 77 à 120, lu le 2026-12-19). À déclarer à l'identique dans le realm `aziz` (`infra/k8s/bricks/opencloud-clients/realm-client.json`) ; identifiant de l'application iOS dans son propre code : à vérifier.

## Repli
Replis de A-10.3, appliqués point par point :
1. Antivirus : si l'essai de Q3 montre qu'un fichier peut être servi sans analyse complète (au-delà de la taille analysée, ou `clamd` injoignable), analyse par `api parser` avant toute lecture par un agent, à chiffrer avec P2 ; en attendant, refus au proxy des dépôts plus gros que `ANTIVIRUS_MAX_SCAN_SIZE` (règle rego).
2. Empreintes : si `oc:checksums` manque pour les fichiers écrits par l'identité de service, contrôle par taille (`hashMode = 'size_only'`).
3. Partage : politique par instance seulement ; la page `admin/sharing` affiche l'état réellement appliqué (écran d'état seul) ; une organisation qui exige une politique différente va dans une cellule ou une instance à elle. Expiration obligatoire non disponible : à signaler à l'éditeur.
4. Gel légal : épinglage de version (A-10.3), plus règle rego refusant `DELETE` et `MOVE` sur les espaces gelés, rechargée par redémarrage.

Conclusion : adoptée avec repli
