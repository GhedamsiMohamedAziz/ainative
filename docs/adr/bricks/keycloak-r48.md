# Fiche R-48 — Keycloak (fédération d'annuaire LDAP / Active Directory)

Version lue : Keycloak 26.8.3, publiée le 2026-12-15 (https://github.com/keycloak/keycloak/releases/tag/26.8.3, lu le 2026-12-19). Code lu à l'étiquette `26.8.3` (objet `877a59c2b810b774b743818e805d132983803b0c`), noté `KC` ci-dessous : `KC/<chemin>` = `https://github.com/keycloak/keycloak/blob/26.8.3/<chemin>`.

Portée : cette fiche répond aux questions posées par P6-T024 et A-5.15 : un fournisseur de stockage LDAP `ldap-t_<32 hexa>` par organisation dans le realm partagé `aziz`, créé, essayé, lu et supprimé par l'API d'administration avec le client de service `directory-admin`. Keycloak est déjà au socle (P1) ; P6 n'y ajoute que cette configuration. La version effectivement déployée est celle du verrou d'images de P1 : à vérifier qu'elle est de la branche 26.x lue ici.

Méthode : lecture du code source de l'étiquette 26.8.3 (ressources d'administration, fabrique du fournisseur LDAP, modèle de stockage, tâche de synchronisation), de la référence de l'API d'administration https://www.keycloak.org/docs-api/latest/rest-api/index.html (lue le 2026-12-19) et de l'API GitHub du dépôt. Aucun Keycloak n'a été lancé : la machine de rédaction est un serveur de production. Les quatre appels sont prouvés contre une doublure fidèle à la forme relevée ici (`services/api/src/connectors/directory/keycloak-admin.test.ts`) ; l'essai contre un vrai Keycloak et OpenLDAP est celui de P6-T026 (pile) : à vérifier sur pile.

## Q1 Licence du dépôt et de chaque image, lue le jour de la fiche
Seuil : licence libre ; aucun dossier commercial activé.

- Dépôt : Apache-2.0 (`KC/LICENSE.txt` ; API GitHub `https://api.github.com/repos/keycloak/keycloak/license` : « Apache License 2.0 »). Lu le 2026-12-19. Prompt P6, A-5.15 : « Apache-2.0 (vérifiée) ».
- Le fournisseur LDAP est dans le dépôt libre, module `KC/federation/ldap/` ; aucune clé de licence, aucun module réservé trouvé sur le chemin lu le 2026-12-19.
- Image `quay.io/keycloak/keycloak` : son entrée au verrou d'images et sa licence relèvent de P1 et du garde-licences ; à vérifier par le garde-licences des images.

## Q2 Fonctions nécessaires hors de l'édition payante
Seuil : liste des fonctions, chacune localisée dans le code libre.

Keycloak n'a pas d'édition payante distincte dans son dépôt ; les offres de support d'un éditeur tiers ne changent pas le code. Fonctions utilisées, toutes lues dans le code libre le 2026-12-19 :

| Besoin | Localisation |
|---|---|
| Fournisseur de stockage LDAP, lecture seule | `KC/federation/ldap/src/main/java/org/keycloak/storage/ldap/LDAPStorageProviderFactory.java` (`editMode` obligatoire, `READ_ONLY`, l. 325 à 337) |
| Clés de configuration (`connectionUrl`, `usersDn`, `bindDn`, `bindCredential`, `customUserSearchFilter`, `syncRegistrations`, `editMode`, `useTruststoreSpi`, `startTls`, `authType`, `searchScope`, `pagination`, `trustEmail`) | `KC/server-spi-private/src/main/java/org/keycloak/models/LDAPConstants.java` |
| `ldap://` ou `ldaps://` seulement, pas de virgule | `LDAPStorageProviderFactory.java`, `validateConfiguration`, l. 302 à 315 |
| Synchronisation périodique (`fullSyncPeriod`, `changedSyncPeriod` en secondes, `-1` = désactivée) ; date de dernière synchronisation | `KC/model/storage/src/main/java/org/keycloak/storage/UserStorageProviderModel.java` (`FULL_SYNC_PERIOD`, `CHANGED_SYNC_PERIOD`, `LAST_SYNC`) ; `KC/model/storage-private/src/main/java/org/keycloak/storage/UserStorageSyncTask.java` |
| Essai de liaison | `KC/federation/ldap/src/main/java/org/keycloak/services/resources/admin/TestLdapConnectionResource.java`, `KC/federation/ldap/src/main/java/org/keycloak/services/managers/LDAPServerCapabilitiesManager.java` |
| Composants : lister, créer, lire, supprimer | `KC/services/src/main/java/org/keycloak/services/resources/admin/ComponentResource.java` |
| Jeton de service (`client_credentials`) | point de terminaison OIDC standard du realm (`/realms/{realm}/protocol/openid-connect/token`) |

## Q3 Contenant d'une organisation et test à deux organisations (annuaire, recherche, invitation, partage)
Seuil : 0 fuite sur 4 essais.

Contenant : le composant `ldap-t_<32 hexa>` dans le realm partagé `aziz`. Garde-fous à nous (A-5.15) : un domaine de courriel n'appartient qu'à une organisation (`directory_domains_cell`, P6-T025) ; le filtre `customUserSearchFilter` ne laisse importer que les comptes de ces domaines (`(|(mail=*@d1)(mail=*@d2))`, chaque domaine échappé selon la RFC 4515) ; la fédération ne crée aucune adhésion (P1 : invitation seule).

Faits lus le 2026-12-19 qui comptent pour l'isolation :
- Les comptes importés par tous les composants vivent dans le même realm ; Keycloak n'a pas de cloison entre composants d'un même realm. Le cloisonnement entre organisations reste porté par nos adhésions (P1), pas par Keycloak.
- Le client `directory-admin` doit pouvoir créer un composant et lancer l'essai de liaison : `ComponentResource.create` et `testLDAPConnection` exigent `requireManageRealm()` ; la liste exige `requireViewRealm()` (`ComponentResource.java`, l. 119 et 151 ; `TestLdapConnectionResource.java`). Le rôle `manage-realm` donne bien plus que les composants : le secret de `directory-admin` n'est donc monté que dans `worker` (A-8.2). Restreindre ce client par les permissions fines d'administration : à vérifier.
- L'annuaire d'une organisation est sous le contrôle de son administrateur : il peut y écrire n'importe quel `mail`. Le filtre de domaines de Keycloak est la seule barrière ; c'est pourquoi l'unicité des domaines dans la cellule est contrôlée par nous avant toute activation.

Essais à deux organisations à mener sur pile (P6-T026, OpenLDAP et `tests/fixtures/p6/ldap/users.ldif`), **non menés : à vérifier sur pile** :
1. annuaire : le compte `@hors-domaine.example` n'est pas importé (P6-T026 t1) ;
2. recherche : un compte de l'annuaire de A ne se connecte pas par le composant de B (filtres disjoints) ;
3. invitation : un compte importé ne voit aucune organisation avant `POST {T}/invitations` (P6-T026 t2) ;
4. partage : un annuaire de B qui porte une entrée `mail=x@societe-pilote.tn` (domaine de A) ne l'importe pas, le filtre de B ne couvrant que ses domaines.
Collision de nom de compte entre deux composants (même `mail` dans deux annuaires de domaines différents : impossible par le filtre ; même `mail` qu'un compte local du realm) : comportement de Keycloak à vérifier sur pile.

## Q4 Connexion OIDC avec Keycloak ; création de compte à la première connexion désactivable ou sans effet
Seuil : oui.

Keycloak est le fournisseur OIDC lui-même. Un compte importé par le fournisseur LDAP existe dans le realm (import à la synchronisation ou à la première connexion, `importEnabled`), mais il ne crée aucune adhésion chez nous : sans invitation de P1, il ne voit rien (A-5.15). Effet de la création de compte : sans effet sur nos données. `syncRegistrations: false` empêche qu'un compte créé dans Keycloak soit écrit dans l'annuaire (`LDAPConstants.SYNC_REGISTRATIONS`, lu le 2026-12-19). Oui.

## Q5 API d'administration : créer, lire, supprimer un contenant et un compte
Seuil : les six opérations existent.

Forme exacte relevée le 2026-12-19 (code `KC/…` à l'étiquette 26.8.3 et https://www.keycloak.org/docs-api/latest/rest-api/index.html), employée par `services/api/src/connectors/directory/keycloak-admin.ts` :

| Opération | Appel | Réponse |
|---|---|---|
| Jeton de service | `POST /realms/aziz/protocol/openid-connect/token`, formulaire `grant_type=client_credentials`, `client_id=directory-admin`, `client_secret=<fichier>` | `{ access_token, expires_in }` ; puis `Authorization: Bearer` sur chaque appel d'administration |
| Chercher le composant par nom | `GET /admin/realms/aziz/components?name=ldap-t_<hexa>&type=org.keycloak.storage.UserStorageProvider` (paramètres `parent`, `type`, `name`, `providerId`, `ComponentResource.getComponents`, l. 115 à 143) | tableau de `ComponentRepresentation` ; secrets remplacés par `**********` (`ComponentRepresentation.SECRET_VALUE`, `ModelToRepresentation.toRepresentation` → `stripSecrets`) |
| Créer | `POST /admin/realms/aziz/components`, corps `{ name, providerId: 'ldap', providerType: 'org.keycloak.storage.UserStorageProvider', config: { clé: [valeur] } }` ; `parentId` absent ⇒ identifiant du realm (`ComponentResource.create`, l. 150 à 160) | `201`, en-tête `Location: …/components/{id}` ; configuration refusée ⇒ `400` (`ComponentValidationException`) |
| Lire | `GET /admin/realms/aziz/components/{id}` | `ComponentRepresentation`, configuration entière sauf secrets (dont `lastSync_FULL`, `lastSync_CHANGED`) ; absent ⇒ `404` |
| Essai de liaison | `POST /admin/realms/aziz/testLDAPConnection`, JSON `TestLdapConnectionRepresentation` : `action: 'testAuthentication'`, `connectionUrl`, `bindDn`, `bindCredential`, `useTruststoreSpi`, `connectionTimeout`, `componentId`, `startTls`, `authType`. Chemin = identifiant `testLDAPConnection` de `TestLdapConnectionRealmAdminProvider`, monté sous `@Path("{extension}")` de `RealmAdminResource` (l. 666) | `204` si la liaison réussit ; sinon `400` et `{ "errorMessage": "<code>" }` |
| Supprimer | `DELETE /admin/realms/aziz/components/{id}` (`ComponentResource.removeComponent`, l. 225 à 229) | `204` ; absent ⇒ `404` (traité comme succès) |

Points relevés :
- Mot de passe enregistré réutilisé par l'essai : avec `componentId` et `bindCredential = "**********"`, Keycloak reprend le mot de passe du composant si `connectionUrl` et `bindDn` sont identiques, sinon il refuse (`CredentialReentryRequired`) (`LDAPServerCapabilitiesManager.buildLDAPConfig`, l. 67 à 83). Le mot de passe de liaison ne sort donc de `api worker` qu'une fois, à la création.
- Codes d'erreur de l'essai (`LDAPServerCapabilitiesManager.getErrorCode`, l. 124 à 164) : `AuthenticationFailure`, `InvalidBindDN`, `CredentialReentryRequired`, `NamingError`, `InvalidName`, `NameNotFound`, `UnknownError`, `CommunicationError`, `ServiceUnavailable`, `MalformedURL`, `NoRouteToHost`, `ConnectionFailed`, `UnknownHost`, `SSLHandshakeFailed`, `SocketReset`. Réduction appliquée : `CommunicationError`, `ServiceUnavailable`, `ConnectionFailed`, `UnknownHost`, `NoRouteToHost`, `SocketReset` ⇒ `upstream.unavailable` ; tout autre code ⇒ `connector.auth_failed`. Le message n'est jamais rendu ni journalisé par nous.
- Erreur de la synchronisation périodique : Keycloak ne la garde pas, il la journalise seulement (`UserStorageSyncTask.java`, l. 73 et 74) ; seule la date est conservée (`setLastSync`, l. 216 ; clés `lastSync_FULL`, `lastSync_CHANGED`, secondes depuis l'époque, repli sur `lastSync`, `UserStorageProviderModel.getLastSync`). `kcReadSyncStatus` rend donc la date lue dans le composant et, pour `lastError`, le code d'un essai de liaison mené au moment de la lecture. Écart assumé : c'est l'état de la liaison, pas l'erreur exacte de la dernière synchronisation.
- Comptes : P6 n'en lit ni n'en supprime (lecture seule, retrait du composant). Lecture et suppression d'un compte importé par l'API des utilisateurs du realm : la partie de la référence en ligne lue le 2026-12-19 ne couvrait pas ces chemins (page tronquée), à vérifier. Sort des comptes importés au retrait du composant : à vérifier sur pile (A-5.15 : les comptes déjà membres restent membres).
- Version de l'API : la référence en ligne (« latest ») ne nomme pas de version ; la forme est celle du code 26.8.3. Essai contre la version déployée : à vérifier sur pile.

Opérations établies le 2026-12-19 : composant créé, lu (par nom et par identifiant), supprimé ; compte créé par l'import. Compte lu et supprimé : à vérifier (ci-dessus). Seuil atteint pour le contenant ; pour le compte, à vérifier.

## Q6 Suppression : après retrait du contenant, plus aucune donnée lisible
Seuil : vérifié par lecture.

`DELETE …/components/{id}` retire le composant et sa configuration (dont le mot de passe de liaison) ; la tâche périodique du composant est annulée (`UserStorageSyncTask`, « Cancelling any running user periodic sync task », l. 110, lu le 2026-12-19). Effet sur les comptes déjà importés de ce composant (supprimés ou détachés) : à vérifier sur pile, par lecture de `GET /admin/realms/aziz/users?q=…` après retrait.

## Q7 État : bases, objets, volumes ; restauration jouée
Seuil : restauration réussie sur la recette.

Rien de neuf : le composant et les comptes importés sont dans la base de Keycloak, déjà sauvegardée par P5 avec le socle. Notre état propre est dans `directory_federations` et `directory_domains` (P6-T025), base de la cellule. Après restauration de Keycloak seule, `refreshFederationStatus` relit chaque composant ; un composant absent passe la fédération en `failed` (P6-T025). Restauration jouée : à vérifier sur la recette (2026-12-19 : non menée).

## Q8 Charge : repère de l'éditeur, puis mesure à E3
Seuil : repère écrit ; mesure à E3.

Repère de l'éditeur pour un composant LDAP par organisation : non trouvé le 2026-12-19, à vérifier. Faits lus : chaque composant a sa propre tâche périodique (`UserStorageSyncTask`, période `fullSyncPeriod`, 3 600 s par défaut chez nous par `AZIZ_DIRECTORY_SYNC_MINUTES`) ; la recherche est paginée (`pagination: true`). Charge de N synchronisations complètes simultanées dans une cellule (repère 5 000 comptes) : mesure à E3 (P6-T064).

## Q9 Interface en arabe, droite à gauche, et en français
Seuil : parcours principal utilisable dans les deux.

Parcours concerné : la page de connexion de Keycloak (le membre fédéré saisit son mot de passe d'annuaire). Traductions présentes dans le dépôt le 2026-12-19 : `KC/themes/src/main/resources-community/theme/base/login/messages/messages_ar.properties` (500 lignes) et `messages_fr.properties`. Le gabarit de connexion pose `dir="rtl"` pour une langue droite-à-gauche (`KC/themes/src/main/resources/theme/keycloak.v2/login/template.ftl`, l. 28 : `dir="${(locale.rtl)?then('rtl','ltr')}"`, si l'internationalisation du realm est activée). Thème du realm `aziz` : P1. Parcours utilisable dans les deux langues : à vérifier sur pile.

## Q10 Canal des correctifs de sécurité sans abonnement
Seuil : identifié ; règle des 72 h tenable.

Avis publics : https://github.com/keycloak/keycloak/security/advisories (par exemple GHSA-6qm4-x97f-55fh, publié le 2026-11-19 ; GHSA-xpwp-2pcm-8xq3, publié le 2026-09-16 ; lus le 2026-12-19 par l'API GitHub). Politique : `KC/SECURITY.md` et https://www.keycloak.org/security-charter.html (citée par `SECURITY.md`, non lue). Correctifs publiés en versions de maintenance de la branche courante (26.8.3 le 2026-12-15). Aucun abonnement requis pour l'avis ni pour le correctif. 72 h : tenables ; la mise à jour de l'image relève de P1 et P5.

## Points demandés par la tâche
- **Composant LDAP par organisation dans un realm partagé sans fuite de comptes (A-5.15).** Forme possible et lue (Q2, Q5) ; garde-fous à nous (domaines uniques, filtre, aucune adhésion). Les quatre essais de Q3 : à vérifier sur pile (P6-T026).
- **Lecture seule, LDAPS seulement, aucune synchronisation de groupe.** `editMode: READ_ONLY`, `syncRegistrations: false`, `connectionUrl` refusée par nous si elle n'est pas en `ldaps://` (Keycloak accepte aussi `ldap://`), `useTruststoreSpi: always` ; aucun `group-ldap-mapper` ajouté. Les correspondances créées par défaut à la création d'un fournisseur LDAP (`LDAPStorageProviderFactory.onCreate`, l. 453) : à relever sur pile pour confirmer qu'aucune n'importe de groupe.
- **Attributs de l'annuaire.** Le client écrit les attributs d'OpenLDAP (`vendor: other`, nom de compte `mail`, RDN `uid`, identifiant `entryUUID`, classes `inetOrgPerson, organizationalPerson`). Active Directory exige d'autres valeurs (`objectGUID`, `sAMAccountName` ou `userPrincipalName`) : marqué `piggy` dans le code, voie de montée = champ `vendor` dans la fédération.
- **Droits du client `directory-admin`.** Rôles du compte de service : `view-realm` et `manage-realm` du client `realm-management` (Q3). À demander à P1 dans `infra/keycloak/apply-realm.ts` (réservé à P1, non modifié ici).

## Repli
Si l'un des essais de Q3 montre une fuite de comptes entre organisations dans le realm partagé : fédération réservée aux cellules privées (une organisation par cellule), comme écrit en A-5.15 et au registre des risques du prompt P6.

Conclusion : adoptée avec repli
