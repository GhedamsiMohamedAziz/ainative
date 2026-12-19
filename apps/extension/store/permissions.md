# Justification des permissions — Aziz, tâches navigateur

<!-- À reporter dans l'onglet « Confidentialité » du tableau de bord du Chrome Web Store, champ par permission : https://developer.chrome.com/docs/webstore/cws-dashboard-privacy. Une section par entrée de `permissions` du manifeste, puis `optional_host_permissions` ; manifest.test.ts le contrôle. -->

Usage unique : exécuter dans le navigateur du membre, avec son accord explicite, les tâches navigateur que les agents de son organisation Aziz lui confient, et enregistrer les démarches qui servent à les préparer.

Aucun code distant : tout le code exécuté est dans l'archive (`content_security_policy` : `script-src 'self'`).

## `identity`
Connexion du membre au service de connexion de son organisation (`https://id.<hôte>/realms/aziz`) par `chrome.identity.launchWebAuthFlow`, en OAuth 2.0 avec PKCE (S256). Aucun mot de passe ne passe par l'extension ; les jetons restent en `chrome.storage.session`.

## `storage`
Neuf clés fermées (référentiel A-7.4) : dans `chrome.storage.local`, l'hôte de la plateforme, l'organisation choisie et les résultats en attente d'envoi (20 au plus, 48 h au plus) ; dans `chrome.storage.session`, les jetons, l'état PKCE d'une connexion, la configuration de l'organisation, la liste des tâches, l'état d'un rejeu ou d'un enregistrement en cours.

## `alarms`
Sondage périodique des tâches navigateur confiées au membre (période plancher de 30 secondes) et vidage de la boîte d'envoi, sans garder le service de fond éveillé.

## `sidePanel`
Le panneau latéral est la seule interface de l'extension : liste des tâches, accord ou refus, suivi pas à pas d'un rejeu, enregistrement.

## `scripting`
Injection, sur un clic du membre, des scripts de l'archive `content/player.js` (rejeu d'une étape) et `content/recorder.js` (enregistrement) dans l'onglet désigné, et seulement sur une origine autorisée par l'organisation et accordée par le membre. Aucun script de contenu déclaré, aucun code fourni à l'exécution.

## `optional_host_permissions`
`https://*/*` est facultative : rien n'est accordé à l'installation. Chaque origine est demandée par `chrome.permissions.request`, sur un clic du membre : au réglage, l'hôte de la plateforme et son service de connexion (`https://<hôte>/*`, `https://id.<hôte>/*`) ; avant un rejeu ou un enregistrement, chaque site concerné, à condition qu'il figure dans la liste des origines autorisées de l'organisation.

## Identifiant de l'extension
L'identifiant est tiré de la clé publique `AZIZ_EXTENSION_KEY` (champ `key` du manifeste) par `extensionIdFromKey` de `build.ts` : SHA-256 de la clé (DER), 32 premiers chiffres hexadécimaux, `0`-`f` réécrits `a`-`p` (Chromium, `components/crx_file/id_util.cc` : https://chromium.googlesource.com/chromium/src/+/main/components/crx_file/id_util.cc). `pnpm --filter ./apps/extension run package` l'affiche quand la clé est fournie.

Identifiant : à calculer — la clé `AZIZ_EXTENSION_KEY` est un secret absent du dépôt et de ce poste. Il sera recopié ici après le premier dépôt sur la boutique (le tableau de bord affiche la clé publique), puis transmis à P1 pour `AZIZ_EXTENSION_IDS`.
