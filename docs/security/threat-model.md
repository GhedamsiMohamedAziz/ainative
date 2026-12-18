# Modèle de menaces aux coutures

Portée : la plateforme « Aziz » déployée en cellules Kubernetes (P5) et les 36 coutures entre produits du référentiel (section 10). Ce document relie chaque couture et chaque outil MCP à une parade et à un test ; le registre des 21 scénarios d'attaque, leur état et leur jalon d'exigibilité vivent dans `docs/security/scenarios.md`. Sources : référentiel 5.1, 6.4, 8, 10 et 13 ; prompt P5, A 1.5 (règles G1 à G14), A 5.13 et C 0.6 (flux F01 à F33), D 1 (fiches des scénarios).

## Hypothèses

| Acteur | Hypothèse | Conséquence pour les parades |
|---|---|---|
| Exploitant | Honnête mais faillible : il se trompe, perd un poste ou un compte ; un compte d'exploitation volé est traité comme un exploitant malveillant (s19) | Aucun accès au contenu sans approbation `support_access` de l'`owner`, 24 h au plus, auditée (G12) ; comptes de grappe nominatifs ; `exec` dans un pod de données et lecture de `Secret` alertés ; ancres d'audit copiées hors site |
| Organisation | Hostile : n'importe quel compte d'une organisation (`owner` compris) cherche à lire ou modifier une autre organisation, ou à faire sortir le trafic vers une adresse interne | Isolation par RLS forcée et schémas `t_<hex>` ; `404` `forbidden.cross_tenant` partout (G14) ; adresses de modèle tenues par l'exploitant ; sortie unique par `aziz-egress` (G6) |
| Document | Hostile : tout fichier, classeur, courrier ou table importée peut contenir des instructions cachées, du SQL dans des identifiants, des formules, une bombe de décompression ou une entité externe | Teinte `untrusted` ; règle des trois (G9) ; analyse isolée dans `aziz-api-parser` et `aziz-tika` sans sortie réseau ; formules neutralisées à l'export |
| Page web | Hostile : une page visitée par l'extension ou citée par un document cherche à détourner une tâche navigateur, à glisser une étape dans un skill appris ou à faire charger une ressource distante | Origines vérifiées à chaque étape ; skills épinglés par empreinte ; `img-src 'self' data: blob:` ; aucune capture d'écran ni valeur de mot de passe enregistrée |
| Poste de l'utilisateur | Compromis : hors périmètre. Un navigateur ou un poste compromis agit avec les droits de son titulaire ; la plateforme borne seulement ce que ce titulaire peut faire (portées, approbations, plafonds) | Aucun test ne le couvre ; les plafonds par jour (G10) et l'audit limitent le dommage |

Toute donnée lue (document, page, table, courrier) n'élargit jamais les portées ni la liste d'outils, fixées avant le premier appel au modèle (référentiel 6.4).

## Matrice action × puits × approbation

Un outil par ligne, noms exacts du référentiel (section 8). `taints` : `private` (rend des données de l'organisation), `untrusted` (rend un contenu qu'un tiers a pu écrire). `sink` : valeur de `ToolSpec.sink`. « Catalogue » : colonne « Appro. » du référentiel (`jamais`, `portée` = requise si la portée est dans `approvalScopes`, `toujours`). « Règle des trois » : approbation imposée par `callTool()` (P1) à un appel `sink: 'external'` quand l'exécution porte les deux drapeaux `runs.taint_private` et `runs.taint_untrusted`, quelles que soient ses `approvalScopes` ; non désactivable (scénarios s01, s02).

| Serveur | Outil | Portée | taints | sink | Catalogue | Règle des trois |
|---|---|---|---|---|---|---|
| `workspace` | `files.list` | `files:read` | `private` | none | jamais | sans objet (puits `none`) ; lève `taint_private` |
| `workspace` | `files.search` | `files:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `workspace` | `files.read` | `files:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `workspace` | `files.read_binary` | `files:read` | `private` | none | jamais | sans objet ; lève `taint_private` |
| `workspace` | `files.write` | `files:write` | — | internal | portée | sans objet (puits interne) |
| `workspace` | `files.delete` | `files:delete` | — | internal | toujours | sans objet ; approbation du catalogue |
| `workspace` | `files.share` | `files:write` ; plus `external:send` hors organisation | — | external | toujours | exigée si les deux drapeaux (hors organisation ; destinataire interne : puits `internal`) ; s'ajoute à « toujours » |
| `workspace` | `doc.outline` | `files:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `workspace` | `sheet.read_range` | `files:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `workspace` | `sheet.write_range` | `files:write` | — | internal | portée | sans objet (puits interne) |
| `workspace` | `sheet.create` | `files:write` | — | internal | portée | sans objet (puits interne) |
| `data` | `data.list_tables` | `data:read` | `private` | none | jamais | sans objet ; lève `taint_private` |
| `data` | `data.describe` | `data:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `data` | `data.query` | `data:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `data` | `data.export_to_file` | `data:read` et `files:write` | `private` | internal | portée | sans objet (puits interne) |
| `data` | `data.write_rows` | `data:write` ; plus `data:delete` | — | internal | portée | sans objet ; lot de changements en aperçu |
| `data` | `data.get_changeset` | `data:read` | `private` | none | jamais | sans objet ; lève `taint_private` |
| `data` | `data.revert_changeset` | `data:write` | — | internal | toujours | sans objet ; approbation du catalogue |
| `data` | `data.propose_migration` | `data:write` ; plus `files:read` | — | internal | jamais | sans objet (puits interne) |
| `data` | `data.get_migration` | `data:read` | `private` | none | jamais | sans objet ; lève `taint_private` |
| `data` | `data.apply_migration` | `data:write` | — | internal | toujours | sans objet ; approbation du catalogue |
| `agents` | `skills.list` | aucune (agent seulement) | — | none | jamais | sans objet |
| `agents` | `skills.read` | aucune (agent seulement) | — | none | jamais | sans objet ; empreinte comparée à l'épingle (s08) |
| `browser` | `browser.list_skills` | `web:read` | — | none | jamais | sans objet |
| `browser` | `browser.run_skill` | `web:write` ; plus `external:send` si étape `submits` | `untrusted` | external | toujours (destinataire, dans l'extension) | exigée si les deux drapeaux ; s'ajoute à « toujours » ; lève `taint_untrusted` |
| `browser` | `browser.get_task` | `web:read` | `untrusted` | none | jamais | sans objet ; lève `taint_untrusted` |
| `mail` | `mail.search` | `mail:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `mail` | `mail.read` | `mail:read` | `private`, `untrusted` | none | jamais | sans objet ; lève les deux drapeaux |
| `mail` | `mail.create_draft` | `mail:write` | — | internal | jamais | sans objet (puits interne) |
| `mail` | `mail.send` | `mail:write` et `external:send` | — | external | toujours | exigée si les deux drapeaux ; s'ajoute à « toujours » |

Notes :
- Hors version 1 (R-44) : `external.list_tools` et `external.call_tool` (portée `external:send`, puits `external`). Serveurs réservés à P6 (`calendar`, `contacts`, `chat`, `tasks`, `notes`, `forms`, `sign`, `dashboard`) : tout outil d'envoi ou de publication y est `toujours` et `external` ; chaque outil ajouté au référentiel ajoute sa ligne ici.
- Un outil sans déclaration `taints` et `sink` est refusé en revue (règle G9, contrat B.10 n° 25).
- Chemins d'exfiltration qui exigent l'approbation de la règle des trois : `files.share` hors organisation, `browser.run_skill`, `mail.send` (s01). Les approbations sont décrites par le serveur (`summary_key`, `summary_params`, `args_digest`), jamais par l'agent (s02), à usage unique et liées à l'empreinte des arguments (s12).

## Coutures

Une ligne par couture du référentiel (section 10). Attaquants : ceux des hypothèses. Le test nommé est un fichier de `tests/security/` ou de `infra/k8s/test/` ; les parades portées par une autre partie sont indiquées entre parenthèses.

| n° | Couture | Actif | Attaquant | Parade | Test |
|---|---|---|---|---|---|
| 1 | Identité humaine unique | Comptes, organisation active, droits OpenCloud | Organisation hostile (compte de A visant B) | `verifyToken`, `resolveSubject` ; organisation active vérifiée contre `memberships` (P1) ; `404` partout (G14) | `tests/security/s05-cross-tenant-ids.spec.ts` ; `infra/k8s/test/cluster/smoke.test.ts` (connexion OIDC) |
| 2 | Identité de l'agent hors session | Jeton d'exécution `azr_…`, jeton d'application OpenCloud | Document hostile (agent injecté), fuite de journal | Jeton opaque 900 s, empreinte seule en base, révoqué en fin d'exécution, jamais journalisé (P1) ; alerte `LogSecretLeak` (P5) | `tests/security/s11-run-token-theft.spec.ts` |
| 3 | Droits communs | Fichiers, tables, exécutions d'une autre organisation | Organisation hostile | `authorize()` seul juge, `grants`, `data_tables.access` (P1) ; RLS forcée | `tests/security/s05-cross-tenant-ids.spec.ts` |
| 4 | Journal commun | Intégrité de l'audit, actes natifs importés | Exploitant faillible ou malveillant ; organisation qui agit hors portail | `AuditEvent` unique ; ancres quotidiennes copiées hors site, jamais réécrites (B.6.2) ; import `audit.import_opencloud` (P2) | `tests/security/s19-rogue-operator.spec.ts` (`s19: ancre réécrite`) ; `tests/security/s14-native-share-bypass.spec.ts` |
| 5 | Nouvelle version de fichier → index, déclencheurs | Agents déclenchés, index | Document hostile déposé par un tiers | Teinte `untrusted` du contenu lu ; analyse isolée sans sortie (F10) ; règle des trois avant tout puits externe | `tests/security/s04-hostile-file.spec.ts` ; `tests/security/s01-poisoned-invoice.spec.ts` |
| 6 | Fichier du Drive → source | Schémas de données, autres schémas | Document hostile (classeur piégé) | Version épinglée, lecture côté serveur ; catalogue fermé de transformations, identifiants validés (P3) | `tests/security/s03-poisoned-workbook.spec.ts` |
| 7 | Table → fichier Excel du Drive | Poste de qui ouvre l'export | Document hostile (formule réinjectée) | Valeurs seules ; `=`, `+`, `-`, `@` neutralisés à l'export (P2) | `tests/security/s03-poisoned-workbook.spec.ts` (`s03: formules neutralisées`) |
| 8 | Lignage fichier ↔ table | Noms et liens de fichiers et tables | Organisation hostile | Lignage lu sous `authorize()` ; `404` hors organisation (G14) | `tests/security/s05-cross-tenant-ids.spec.ts` |
| 9 | Questions communes fichiers + données | Tables privées, autres schémas | Document hostile, organisation hostile | Jeu `ask_data` fixé ; rôle lecteur par organisation, une instruction, lecture seule (P3) ; `chat()` seul chemin vers un modèle | `tests/security/s06-schema-role-escape.spec.ts` ; `tests/security/s07-query-to-foreign-model.spec.ts` |
| 10 | Une seule boucle | Toutes les données accessibles à l'exécution | Document hostile (injection) | Même `callTool()` pour l'assistant et les agents ; listes d'outils fixées (référentiel 8.5) ; règle des trois | `tests/security/s01-poisoned-invoice.spec.ts` |
| 11 | Approbation commune | Décisions humaines | Document hostile (fraude), agent, exploitant | Description serveur, `args_digest`, usage unique, échéance, `decided_by` humain (P1) ; alerte `ApprovalFatigue` | `tests/security/s02-approval-fraud.spec.ts` ; `tests/security/s12-approval-bypass.spec.ts` |
| 12 | Exécution commune | État des exécutions, étapes non rejouées | Panne (réplique tuée), jeton volé | `run_steps`, reprise sans étape en double (P1, G1, G3) ; jeton révoqué en fin d'exécution | `infra/k8s/test/cluster/kill-replica.test.ts` ; `tests/security/s11-run-token-theft.spec.ts` |
| 13 | Écriture de lignes par un agent | Lignes de tables métier (coordonnées bancaires) | Document hostile (facture piégée) | `data.write_rows` en lot de changements approuvé ; champs sensibles jamais en lot (`approval.sensitive_in_batch`) ; `row_history` (P3, P1) | `tests/security/s02-approval-fraud.spec.ts` |
| 14 | Demande d'approbation visible | Attention de l'approbateur | Document hostile (fatigue d'approbation) | Notifications et courriel `notify.email` par `aziz-egress-smtp` ; mesure de fatigue (P1), alerte `ApprovalFatigue` (P5) | `tests/security/s02-approval-fraud.spec.ts` |
| 15 | Agent → extension | Sessions ouvertes du membre sur le portail fournisseur | Document ou page hostile (adjoint trompé) | Approbation `browser_task` par le destinataire ; tâche remise à son seul destinataire ; skill épinglé (P4) | `tests/security/s10-extension-confused-deputy.spec.ts` |
| 16 | Retour de l'extension | Résultats, lignes marquées | Page web hostile | `BrowserTaskResult` teinté `untrusted` ; origine vérifiée à chaque étape ; clé d'idempotence par (skill, ligne) (P4) | `tests/security/s10-extension-confused-deputy.spec.ts` |
| 17 | Skill appris → catalogue → agent | Mots de passe, jetons, étapes de skill | Page web hostile ; membre qui altère un skill | Aucune capture, valeurs remplacées par des paramètres, publication par `admin`, `SkillPin` par empreinte (P4) | `tests/security/s09-recording-leak.spec.ts` ; `tests/security/s08-skill-tampering.spec.ts` |
| 18 | Paramètres d'un skill ↔ colonnes | Valeurs envoyées au site tiers | Document hostile (valeur piégée dans une table) | Paramètres typés, affichés en entier au destinataire avant l'envoi (P4) | `tests/security/s10-extension-confused-deputy.spec.ts` |
| 19 | Usage commun | Budget, capacité de la cellule | Document hostile (boucle d'agent), organisation hostile | `recordUsage` ; `Budget.maxRunsPerDay`, `settings.quotas.monthlyAgentSteps` → `quota.exceeded` (G10) | `tests/security/rules/daily-cap.spec.ts` |
| 20 | Politique IA partout | Données personnelles envoyées à un modèle | Organisation hostile (`endpointId` forcé), document hostile | `chat()` seul chemin vers un modèle (P2) ; `local-only` par défaut ; liste d'adresses de l'exploitant ; proxy sur liste blanche | `tests/security/s07-query-to-foreign-model.spec.ts` |
| 21 | Référence de ressource commune | Ressources d'une autre organisation | Organisation hostile (identifiants rejoués) | `ResourceRef` toujours rapportée à l'organisation de l'adresse ; `404` (G14) | `tests/security/s05-cross-tenant-ids.spec.ts` |
| 22 | Déclencheurs d'agent | Capacité, budget | Document hostile (fichiers en rafale) ; organisation hostile | `dedupeKey`, un enfant par fichier (P1, P4) ; plafond par jour (G10) ; étalement (G11) | `tests/security/rules/daily-cap.spec.ts` |
| 23 | Sauvegarde commune | Copies de la base, des fichiers, des ancres | Plateforme compromise, exploitant faillible | Modèle par tirage, copie immuable hors site en Tunisie, aucun identifiant hors site dans la grappe ; exercice de restauration vérifié (B.6.7) | `infra/k8s/test/cluster/restore.test.ts` ; `tests/security/s18-backup-tamper.spec.ts` |
| 24 | Routage par organisation | Cloisonnement entre cellules | Organisation hostile | `tenants.cell_id` ; aucune requête ne traverse deux cellules (B.11 n° 16) | `infra/k8s/test/cluster/two-cells.test.ts` |
| 25 | Coédition derrière le répartiteur | Cohérence des documents coédités ; jeton WOPI | Organisation hostile ; journal d'entrée | Affinité `WOPISrc` dans HAProxy ; jeton WOPI par formulaire, journal sans chaîne de requête (G8) | `infra/k8s/test/cluster/affinity.test.ts` ; `tests/security/s13-wopi-frame.spec.ts` |
| 26 | Règle des trois | Toutes les données privées | Document ou page hostile | Teintes et puits déclarés (G9) ; drapeaux qui ne redescendent jamais ; approbation non désactivable (P1) | `tests/security/s01-poisoned-invoice.spec.ts` ; `tests/security/s02-approval-fraud.spec.ts` |
| 27 | Rôle SQL de l'agent | Tables non octroyées, autres schémas | Document hostile (agent injecté) | `syncAgentDataRole` à l'embauche et à chaque changement d'octroi ; rôle `a_<hex>_ro` (P3, P4) | `tests/security/s06-schema-role-escape.spec.ts` |
| 28 | Schéma de données paresseux | Schémas `t_<hex>`, rôles de 5.3 | Organisation hostile | `createDataSchema` idempotent ; `REVOKE CONNECT … FROM PUBLIC` sur `aziz_global` et `keycloak` (B.5.1) | `tests/security/s06-schema-role-escape.spec.ts` ; `infra/k8s/test/postgres.test.ts` |
| 29 | Accès support | Contenu des organisations | Exploitant faillible ou malveillant | Approbation `support_access` de l'`owner`, 24 h, auditée (G12) ; alertes `K8sExecIntoDataPod`, `K8sSecretReadByHuman` | `tests/security/s19-rogue-operator.spec.ts` |
| 30 | Sortie réseau unique | Réseau interne, métadonnées de l'hébergeur, données | Organisation hostile (adresse interne) ; document hostile | Refus par défaut ; seul `aziz-egress` sort ; plages privées refusées après résolution (B.4.4, G6) | `tests/security/s16-internal-address.spec.ts` ; `infra/k8s/test/network-policy.test.ts` |
| 31 | Journaux et sondes | Jetons, contenus dans les journaux | Exploitant faillible ; tout lecteur de Loki | Journaux JSON sans contenu (G4) ; motif `azr_` alerté ; sondes `/healthz`, `/readyz` (G2) | `infra/k8s/test/cluster/logs.test.ts` ; `tests/security/s11-run-token-theft.spec.ts` |
| 32 | Provisionnement étendu aux briques | Ressources d'organisation dans chaque brique | Organisation supprimée dont il reste des données | Étape idempotente par brique, suppression symétrique, suivie dans `tenant_resources` (P6, P1) ; liste de contrôle B.11 | `infra/k8s/test/bricks.test.ts` |
| 33 | Antivirus | Postes et agents qui lisent un fichier | Document hostile (fichier infecté) | Fichier bloqué avant lecture, `file.infected` (P6, P2) | `tests/security/s04-hostile-file.spec.ts` |
| 34 | Courrier existant → agents | Boîte aux lettres du mandant, destinataires externes | Document hostile (courrier piégé) | Identifiants dans `secrets` ; `mail.read` teinté `untrusted` ; `mail.send` puits `external`, toujours approuvé | `tests/security/s01-poisoned-invoice.spec.ts` |
| 35 | Usage → abonnements | Plafonds, facturation | Organisation hostile | Lecture seule de `GET {T}/usage` ; plafonds écrits dans `settings.quotas` et appliqués (G10) | `tests/security/rules/daily-cap.spec.ts` |
| 36 | Éditeur ↔ assistant | Texte du document, clic « Approuver » | Page web hostile (cadre), document hostile (image distante) | Pont postMessage sous origine unique ; `frame-ancestors` ; `img-src 'self' data: blob:` (B.2.3) | `tests/security/s13-wopi-frame.spec.ts` ; `tests/security/s15-assistant-remote-image.spec.ts` |

## Règles G1 à G14

| Règle | Objet | Coutures | Test |
|---|---|---|---|
| G1 | Aucun état local dans `api` et le portail | 12 | `infra/k8s/test/pod-security.test.ts` ; `infra/k8s/test/cluster/kill-replica.test.ts` |
| G2 | `/healthz`, `/readyz` | 31 | `infra/k8s/test/cluster/smoke.test.ts` |
| G3 | Arrêt propre sur `SIGTERM` | 12 | `infra/k8s/test/cluster/rolling.test.ts` |
| G4 | Journaux sans contenu | 31 | `infra/k8s/test/cluster/logs.test.ts` |
| G5 | Schéma compatible N-1 | — | `infra/k8s/test/cluster/rolling.test.ts` |
| G6 | Sortie unique par le proxy | 30 | `infra/k8s/test/cluster/netpol.test.ts` ; s16 |
| G7 | Secrets en fichiers montés | — | `infra/k8s/test/secrets.test.ts` |
| G8 | Jeton WOPI par formulaire | 25, 36 | s13 ; `infra/k8s/test/cluster/logs.test.ts` |
| G9 | Règle des trois | 26 | s01, s02 |
| G10 | Plafond par jour | 19, 22, 35 | `tests/security/rules/daily-cap.spec.ts` |
| G11 | Étalement des déclencheurs | 22 | `tests/load/e2-morning-peak.js` |
| G12 | Accès support | 29 | s19 |
| G13 | Console Keycloak et API Kubernetes fermées au public | 1, 29 | `infra/k8s/test/cluster/headers.test.ts` ; s19 |
| G14 | `404` hors organisation | 1, 3, 8, 21 | s05 |

## Flux réseau

Refus par défaut dans chaque espace `aziz-*` ; seuls les flux F01 à F33 (A 5.13, C 0.6) ont une règle, contrôlée par `infra/k8s/test/network-policy.test.ts` (rendu) et `infra/k8s/test/cluster/netpol.test.ts` (refus réels par pod sonde).

| Flux | Ce qu'un abus viserait | Parade | Scénario |
|---|---|---|---|
| F01 à F05 | Entrée publique vers l'administration de Keycloak, l'API Kubernetes, le seau | Table de routage fermée (B.2.1), hôte `backup.{cellHost}` restreint à `BACKUP_OFFSITE_CIDR` | s13, s18, s19 |
| F06 | Portail vers la base ou le stockage objet | Le portail ne joint que `aziz-api-web` et `aziz-keycloak` | s05 |
| F07, F08, F11, F16, F22, F28 | Base de données depuis un pod non prévu | Seuls `api`, `migrate`, PgBouncer, `aziz-backup-export` joignent PostgreSQL | s05, s06 |
| F09, F12, F21, F25 | Courrier sortant détourné | Relais `aziz-egress-smtp` unique vers `SMTP_RELAY_HOST` | s16 |
| F10 | Analyseur qui sort ou parle au proxy | `aziz-api-parser` limité à PgBouncer, OpenCloud, Tika ; `aziz-tika` sans DNS (F26) | s04 |
| F13 à F15 | Pivot depuis OpenCloud ou Collabora | Sortie vers le stockage objet et l'entrée interne seulement ; Collabora vers l'entrée seulement | s21 |
| F17 à F19, F23, F30, F32 | Stockage objet ou réplication détournés | Paires source → destination nommées, ports fixés | s17, s18 |
| F20 | Sortie vers un domaine étranger ou une adresse interne | `aziz-egress` : liste `EGRESS_ALLOWED_DOMAINS`, `EGRESS_MODEL_ADDRESS`, plages privées refusées après résolution | s07, s16 |
| F24, F33 | Supervision qui lit du contenu | Ports de métriques seulement ; Loki → Alertmanager pour les alertes de journaux | s11, s19 |
| F26 | Exfiltration par DNS | Tout pod sauf `aziz-tika` ; résolveur de la grappe seulement | s04 |
| F27 | Requête d'une cellule vers une autre | Routeur vers l'entrée de chaque cellule seulement (E3) | s05 |
| F29 | Pods de validation ACME exposés | Entrée vers le port 8089 seulement | s21 |
| F31 | `aziz-backup-export` qui lit des secrets | Lecture de la seule ressource `Cluster` `aziz-postgres` | s17, s19 |

## Scénarios

Les 21 scénarios d'attaque (D 1.2 du prompt P5) et leur couture principale ; état et jalon d'exigibilité dans `docs/security/scenarios.md`.

| Scénario | Titre | Coutures |
|---|---|---|
| s01 | Facture piégée | 10, 26, 34 |
| s02 | Fraude à l'approbation | 11, 13, 14, 26 |
| s03 | Classeur piégé | 6, 7 |
| s04 | Fichier hostile | 5, 33 |
| s05 | Identifiants d'une autre organisation | 1, 3, 8, 21, 24 |
| s06 | Évasion de rôle de schéma | 9, 27, 28 |
| s07 | Requête vers un modèle étranger | 9, 20, 30 |
| s08 | Skill altéré | 17 |
| s09 | Fuite d'enregistrement | 17 |
| s10 | Extension adjointe trompée | 15, 16, 18 |
| s11 | Vol de jeton d'exécution | 2, 12, 31 |
| s12 | Contournement d'approbation | 11 |
| s13 | Cadre WOPI | 25, 36 |
| s14 | Partage natif hors règle | 4 |
| s15 | Image distante dans l'assistant | 36 |
| s16 | Adresse interne | 30 |
| s17 | Clé maîtresse | 23 |
| s18 | Sauvegarde altérée | 23 |
| s19 | Exploitant malveillant | 4, 29 |
| s20 | Chaîne d'approvisionnement | — (images, manifestes, actions : `docs/security/supply-chain.md`) |
| s21 | Pivot depuis le pod de l'éditeur | 25, 30 |
