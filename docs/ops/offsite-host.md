# Machine hors site — installation et exploitation

Fiche de P5-T011 (chapitre D, 3.10). Scripts : `infra/backup/offsite/` (P5-T010, P5-T011). Contrats : A 5.12, A 5.14, B.2.8, B.6.3, B.7, D 4.4.

## But

La machine hors site **tire** les sauvegardes de la cellule (modèle par tirage) : elle lit les seaux `aziz-<cellId>-pg`, `-files` et `-anchors` par l'hôte `backup.<CELL_HOST>` avec la clé `offsite-ro`, en lecture seule. La grappe ne connaît ni la machine ni ses identifiants : une plateforme compromise ne peut pas effacer la copie (scénario 18). La machine surveille aussi la cellule de l'extérieur et envoie elle-même ses courriels d'alerte.

Ce qu'elle ne fait jamais : écrire dans un seau de la cellule ; détenir la clé maîtresse, un `Secret` de la grappe ou le jeton k3s ; exécuter Node ; recevoir une connexion de la grappe.

## Préalables

Les exigences de la section 1, réunies avant de commencer ; ADR `p5-06-sauvegarde-par-tirage` accepté ; cellule déployée, `backup.<CELL_HOST>` résolu.

## 1. Prérequis

| Point | Exigence |
|---|---|
| Lieu | En Tunisie, chez un hébergeur ou dans un site **autre** que celui de la grappe (bâtiment, alimentation et liaison distincts) |
| Système | Linux avec systemd (Debian 12 ou 13 recommandé), à jour, accès SSH par clé seulement |
| Disque | Un volume de données dédié, chiffré (LUKS2), d'au moins 2,5 fois la taille cumulée des trois seaux (36 jours de `pg`, copie de `files`, suppressions gardées, `anchors` sans limite) |
| Réseau | Adresse IPv4 publique fixe ; sortie HTTPS (443) vers `backup.<CELL_HOST>`, `<CELL_HOST>`, `id.<CELL_HOST>`, `office.<CELL_HOST>` ; sortie SMTP vers un relais de courriel **indépendant** de la cellule |
| Logiciels | `rclone`, `curl`, `util-linux` (`flock`), `findutils`, `cryptsetup`, `msmtp-mta` (fournit `sendmail`) ; rien d'autre |
| Personnes | L'exploitant (poste d'administration avec accès à la grappe) et un dépositaire du lot de séquestre (étape 2) |

Notations : `<cellId>` (ex. `c1`), `<CELL_HOST>` (ex. `c1.aziz.example.tn`), `<ALERT_EMAIL>` : valeurs de `infra/k8s/cells/<cellId>/cell.env`.

## Étapes

Sections 2 à 10, dans l'ordre ; la section 11 décrit l'exploitation courante.

## 2. Disque chiffré

1. Créer le volume chiffré sur le disque de données (ici `/dev/sdb`) et choisir une phrase longue (au moins six mots tirés au hasard) :
   ```sh
   cryptsetup luksFormat --type luks2 /dev/sdb
   cryptsetup open /dev/sdb aziz-offsite
   mkfs.ext4 -L aziz-offsite /dev/mapper/aziz-offsite
   mkdir -p /srv/aziz-offsite
   ```
2. Ouverture à la main après chaque redémarrage (la phrase n'est jamais écrite sur la machine) : dans `/etc/crypttab`, `aziz-offsite /dev/sdb none luks,noauto` ; dans `/etc/fstab`, `/dev/mapper/aziz-offsite /srv/aziz-offsite ext4 noauto,nofail 0 2`.
3. Après un redémarrage : `cryptsetup open /dev/sdb aziz-offsite && mount /srv/aziz-offsite`. Tant que le disque n'est pas monté, les tirages et la purge ne démarrent pas (`RequiresMountsFor=`) et la sonde signale `pull-pg`, `pull-files`, `pull-anchors` en échec : l'oubli se voit par courriel.
4. La phrase est écrite **à la main** par le dépositaire sur la ligne 5 du lot de séquestre (« phrase du disque hors site », B.6.6) des deux enveloppes. Elle ne figure dans aucun fichier, aucun message, aucun dépôt.

## 3. Utilisateur, dossiers, scripts

```sh
apt-get install -y rclone curl util-linux findutils cryptsetup msmtp-mta
useradd --system --home-dir /var/lib/aziz-offsite --create-home --shell /usr/sbin/nologin aziz-offsite
chown aziz-offsite:aziz-offsite /srv/aziz-offsite && chmod 0700 /srv/aziz-offsite
install -d -m 0750 -o root -g aziz-offsite /etc/aziz-offsite
install -d -m 0755 /opt/aziz-offsite
```
Copier depuis le dépôt (version de `main`), par `scp` ou clé USB, les fichiers de `infra/backup/offsite/` :
```sh
install -m 0755 pull.sh prune.sh healthcheck.sh /opt/aziz-offsite/
install -m 0644 systemd/aziz-offsite-*.service systemd/aziz-offsite-*.timer /etc/systemd/system/
systemctl daemon-reload
```
Ne pas copier `fakes/` ni `offsite.test.ts` (doublures de test).

## 4. Ouverture de `backup.<CELL_HOST>` à la machine

1. Relever l'adresse publique de la machine : `curl -s https://ifconfig.me` (ou auprès de l'hébergeur).
2. Sur le poste d'administration, écrire cette adresse en `/32` dans `BACKUP_OFFSITE_CIDR` de `infra/k8s/cells/<cellId>/cell.env` ; demande de fusion, puis déploiement (fiche de déploiement).
3. Depuis la machine : `curl -sI https://backup.<CELL_HOST>/` rend autre chose que `404` (le stockage objet répond, `403` sans signature est normal). Depuis une autre adresse, la même commande rend `404` (B.2.8).

## 5. Clé `offsite-ro`

La clé est créée une fois par l'exploitant, puis chaque année (D 3.9). Elle ne passe par aucun fichier du dépôt, aucun `Secret`, aucun ticket, aucune messagerie : elle est lue à l'écran du poste d'administration et saisie directement sur la machine hors site.

1. Sur le poste d'administration, avec le stockage objet par défaut (Garage) ; commandes de Garage 1.x, à adapter à la version du verrou `images.lock.json` :
   ```sh
   POD=$(kubectl -n aziz-<cellId> get pod -l app.kubernetes.io/name=aziz-objectstore -o name | head -n 1)
   kubectl -n aziz-<cellId> exec "$POD" -- garage key create offsite-ro
   for s in files pg anchors; do
     kubectl -n aziz-<cellId> exec "$POD" -- garage bucket allow --read aziz-<cellId>-$s --key offsite-ro
   done
   kubectl -n aziz-<cellId> exec "$POD" -- garage key info offsite-ro --show-secret
   ```
   La clé ne reçoit **ni** `--write` **ni** `--owner`, et aucun droit sur `aziz-<cellId>-logs`. Avec une offre S3 externe (`OBJECTSTORE_ENDPOINT` externe) : créer chez l'hébergeur une clé en lecture et liste seulement sur les trois mêmes seaux ; l'adresse du distant devient celle de l'offre (B.2.8).
2. Sur la machine hors site, à partir de `infra/backup/offsite/rclone.conf.example` :
   ```sh
   install -m 0600 -o aziz-offsite -g aziz-offsite rclone.conf.example /etc/aziz-offsite/rclone.conf
   editor /etc/aziz-offsite/rclone.conf
   ```
   Remplacer `[<cellId>]` par le nom de la cellule (ex. `[c1]` : `pull.sh` lit `c1:aziz-c1-<jeu>`), `<CELL_HOST>`, `<région>` (Garage : `garage` sauf réglage contraire), l'identifiant et le secret affichés à l'étape 1. Effacer ensuite l'écran du poste d'administration.
3. Contrôles, depuis la machine :
   ```sh
   export RCLONE_CONFIG=/etc/aziz-offsite/rclone.conf
   sudo -u aziz-offsite -E rclone lsf <cellId>:aziz-<cellId>-anchors --max-depth 1   # liste : réussit
   sudo -u aziz-offsite -E rclone lsf <cellId>:aziz-<cellId>-logs --max-depth 1      # refusé (AccessDenied)
   echo essai | sudo -u aziz-offsite -E rclone rcat <cellId>:aziz-<cellId>-pg/essai  # refusé (AccessDenied)
   ```
   Si l'écriture réussit, la clé est trop large : supprimer l'objet `essai`, révoquer la clé (`garage key delete offsite-ro --yes`) et reprendre l'étape 1.

## 6. Configuration de la machine

`/etc/aziz-offsite/offsite.env` (propriétaire `root:aziz-offsite`, mode `0640`), lu par les trois services :
```sh
AZIZ_CELL_ID=<cellId>
CELL_HOST=<CELL_HOST>
ALERT_EMAIL=<ALERT_EMAIL>
OFFSITE_ROOT=/srv/aziz-offsite
OFFSITE_RETENTION_DAYS=36
# 80 % de la liaison montante de la machine (10M = 10 Mo/s, liaison de 100 Mbit/s)
OFFSITE_BWLIMIT=10M
RCLONE_CONFIG=/etc/aziz-offsite/rclone.conf
```
Une machine sert une cellule. Changer `OFFSITE_ROOT` impose de changer aussi `ReadWritePaths=` et `RequiresMountsFor=` des unités.

## 7. Courriel propre

La sonde envoie par le `sendmail` de la machine (`msmtp`), jamais par la grappe : une alerte ne part pas du système qu'elle surveille. Utiliser un compte d'envoi chez un fournisseur de courriel indépendant de la cellule.

`/etc/msmtprc` (mode `0640`, groupe `aziz-offsite`) :
```
defaults
auth on
tls on
tls_trust_file /etc/ssl/certs/ca-certificates.crt
syslog on

account aziz-offsite
host <relais SMTP>
port 587
from <adresse d'envoi de la machine>
user <identifiant du compte d'envoi>
password <mot de passe du compte d'envoi>

account default : aziz-offsite
```
Essai : `printf 'Subject: [aziz][<cellId>][essai] envoi\n\nessai\n' | sudo -u aziz-offsite sendmail -i -- <ALERT_EMAIL>` ; le message arrive chez l'astreinte.

## 8. Première synchronisation

1. Le disque chiffré est monté (étape 2), `rclone.conf` et `offsite.env` sont en place.
2. Lancer un tirage complet ; le premier tirage de `files` peut durer des heures (environ 7 h pour 300 Go à 100 Mbit/s) :
   ```sh
   systemctl start --no-block aziz-offsite-pull.service
   journalctl -fu aziz-offsite-pull.service
   ```
   Le service tire `pg`, puis `anchors`, puis `files` (premier passage : `state/files.json` absent).
3. À la fin : `ls /srv/aziz-offsite/<cellId>/state/` montre `pg.last-ok.json`, `anchors.last-ok.json`, `files.last-ok.json` ; chacun porte `"exitCode":0`. Un `state/<jeu>.json` à `exitCode` non nul : lire `state/<jeu>.log` (journal JSON de rclone, sans contenu) et relancer.

## 9. Minuteries

```sh
systemctl enable --now aziz-offsite-pull.timer aziz-offsite-prune.timer aziz-offsite-health.timer
systemctl list-timers 'aziz-offsite-*'
```
| Minuterie | Rythme (UTC) | Effet |
|---|---|---|
| `aziz-offsite-pull` | Toutes les 15 minutes | `pull.sh <cellId> pg`, puis `anchors` ; `files` si son dernier tirage a plus de 6 heures. Un tirage en échec n'empêche pas les suivants |
| `aziz-offsite-prune` | Chaque jour à 03:30 | `prune.sh <cellId>` : purge à 36 jours sous `pg/` et `files-deleted/`, jamais `anchors/`, `files/`, `state/` ; refusée si `state/pg.last-ok.json` a plus de 24 h |
| `aziz-offsite-health` | Chaque minute | `healthcheck.sh <cellId>` : écrit `state/health.json`, envoie les courriels |

Un seul tirage par jeu à la fois (verrou `state/<jeu>.lock`) : un tirage de `files` long retarde ceux de `pg` du même passage, jamais au-delà de sa durée.

## 10. Sonde et courriels

Règles de `healthcheck.sh` (B.6.3) :

| Règle | Mesure | Seuil |
|---|---|---|
| `healthz` | Code HTTP de `https://<CELL_HOST>/healthz` | 2xx |
| `oidc` | Code HTTP de `https://id.<CELL_HOST>/realms/aziz/.well-known/openid-configuration` | 2xx |
| `office` | Code HTTP de `https://office.<CELL_HOST>/hosting/discovery` | 2xx |
| `pull-pg`, `pull-anchors` | Âge de `state/<jeu>.last-ok.json` | 60 min |
| `pull-files` | Âge de `state/files.last-ok.json` | 720 min |
| `receipt` | Reçu de la veille `anchors/receipts/<AAAA>/<MM>/<AAAA-MM-JJ>.json` | Présent après 04:00 UTC |
| `base-backup` | Âge du fichier le plus récent sous `pg/*/base/` | 26 h |
| `disk` | Espace libre du volume de `OFFSITE_ROOT` | 15 % |

Courriel (D 4.4) : objet `[aziz][<cellId>][<règle>] échec` au 3e échec consécutif, rappel toutes les 30 minutes tant que l'échec dure, un message `[aziz][<cellId>][<règle>] rétabli` au retour. Corps de trois lignes (`règle :`, `mesure :`, `seuil :`), aucun autre texte, aucun extrait de réponse. L'état courant se lit dans `state/health.json` (une règle par ligne, champs `ok`, `value`, `threshold`, `failures`, `notifiedAt`).

Essai d'alerte, sur un dossier jetable (toutes les règles de tirage échouent, les courriels partent au 3e passage) :
```sh
for i in 1 2 3; do
  sudo -u aziz-offsite env CELL_HOST=absent.invalid ALERT_EMAIL=<ALERT_EMAIL> OFFSITE_ROOT=/srv/aziz-offsite/essai-sonde \
    /opt/aziz-offsite/healthcheck.sh <cellId>
done
rm -rf /srv/aziz-offsite/essai-sonde
```
Un courriel `… échec` arrive chez l'astreinte pour chaque règle en échec (`healthz`, `oidc`, `office`, les trois `pull-*`, `base-backup`, et `receipt` après 04:00 UTC).

## 11. Exploitation courante

- Après un courriel : fiche de restauration et de sauvegardes (chapitre D, 9), point « Tirage hors site » : `state/<jeu>.json` (`exitCode`, `errors`), `curl -sI https://backup.<CELL_HOST>/`, validité de la clé, disque.
- `receipt` ou `base-backup` en échec avec des tirages frais : la cellule n'écrit plus son reçu ou sa sauvegarde de base (alertes `BackupReceiptMissing`, `BaseBackupMissing` côté grappe).
- Renouvellement annuel de la clé `offsite-ro` (D 3.9) : créer `offsite-ro-<AAAA>` (étape 5.1), la saisir dans `rclone.conf`, attendre un tirage réussi (`state/pg.last-ok.json` récent), puis `garage key delete <ancienne clé> --yes`.
- Mise à jour des scripts : recopier les fichiers de `main` (étape 3) ; aucune donnée à migrer.
- Restauration après perte du site : les jeux reviennent de `/srv/aziz-offsite/<cellId>/` vers les seaux recréés (A 5.12, étape 4) ; voir la fiche d'exercice de restauration.
- Retrait de la machine : révoquer la clé `offsite-ro`, retirer l'adresse de `BACKUP_OFFSITE_CIDR`, effacer le volume (`cryptsetup erase /dev/sdb`) au plus tôt 36 jours après la dernière copie utile.

## Vérification

- `ls /srv/aziz-offsite/<cellId>/state/` montre `pg.last-ok.json`, `anchors.last-ok.json`, `files.last-ok.json`, chacun à `"exitCode":0` (section 8).
- `systemctl list-timers 'aziz-offsite-*'` liste les trois minuteries actives (section 9).
- `state/health.json` porte `ok` à vrai pour chaque règle ; l'essai d'alerte de la section 10 a fait arriver un courriel `… échec` chez l'astreinte.
- Depuis une autre adresse que la machine, `curl -sI https://backup.<CELL_HOST>/` rend `404` (section 4).

## Retour arrière

- Installation abandonnée : `systemctl disable --now aziz-offsite-pull.timer aziz-offsite-prune.timer aziz-offsite-health.timer` ; révoquer la clé `offsite-ro` (`garage key delete … --yes`) ; retirer l'adresse de `BACKUP_OFFSITE_CIDR` (demande de fusion, déploiement) ; effacer le volume (`cryptsetup erase /dev/sdb`).
- Mise à jour des scripts ratée : recopier les fichiers de la version précédente de `main` (section 3) ; les copies sous `/srv/aziz-offsite/` ne changent pas.
- Machine retirée en service : dernier point de la section 11 (délai de 36 jours avant l'effacement).
