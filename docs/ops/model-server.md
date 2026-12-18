# Serveur de modèle local — installation et mise à jour

Fiche de P5-T026 (chapitre D, 3.0). Fichiers : `infra/model/vllm.service`, `infra/model/vllm.env.example`. Contrats : A 3.1, A 5.13 (F20), B.1.1 (`EGRESS_MODEL_ADDRESS`), B.1.6, B.4.4 ; ADR `p5-02-materiel-ia`.

## But

Une machine à carte graphique, hors grappe, sert le modèle local par vLLM (API compatible OpenAI) sur son **adresse privée seule**. Seuls les nœuds de la cellule l'atteignent, et seulement par le proxy de sortie `aziz-egress` (flux F20) ; toute requête porte le jeton d'API. La cellule connaît l'adresse par `EGRESS_MODEL_ADDRESS` de son `cell.env`.

Ce que la machine ne fait jamais : écouter sur une adresse publique ; recevoir une connexion d'un poste de travail ou d'Internet ; journaliser le texte des invites (règle G4) ; détenir un `Secret` de la grappe.

## Préalables

| Point | Exigence |
|---|---|
| Matériel | Celui de l'ADR `p5-02` (carte de 96 Go pour le pilote, ou la classe retenue par l'essai S3) |
| Lieu, réseau | En Tunisie (R-50) ; adresse privée fixe sur le segment des nœuds de la cellule (exemple : `10.20.0.50`) ; aucune adresse publique, ou pare-feu de l'hébergeur fermé en entrée |
| Système | Linux avec systemd (Debian 12 ou 13 recommandé), pilote de la carte, Docker Engine et NVIDIA Container Toolkit ; SSH par clé seulement, depuis le poste d'administration |
| Modèle | Nom du modèle, part de mémoire de carte et longueur de contexte relevés par l'essai S3 (`docs/adr/spikes/S3-resultat.md`) ; tant que S3 n'a pas conclu, `VLLM_MODEL` reste `<à fixer par l'essai S3>` et la machine n'est pas mise en service |
| Accès | L'exploitant, sur le poste d'administration, avec la branche `main` du dépôt ; adresses privées des nœuds de la cellule (`kubectl get nodes -o wide`) |

Notations : `<VLLM_HOST>` adresse privée de la machine, `<VLLM_PORT>` son port (8000 par défaut), `<cellId>` la cellule servie.

## Étapes

1. **Pilote et conteneurs (30 min).** Installer le pilote de la carte, Docker Engine et NVIDIA Container Toolkit selon leurs éditeurs ; puis :
   ```sh production
   nvidia-ctk runtime configure --runtime=docker && systemctl restart docker
   docker run --rm --gpus all debian:13-slim nvidia-smi --list-gpus
   ```
   Sortie attendue : une ligne `GPU 0: …` par carte.

2. **Pare-feu (10 min).** N'admettre sur `<VLLM_PORT>` que les adresses privées des nœuds de la cellule : le trafic de `aziz-egress` quitte la grappe avec l'adresse de son nœud. Exemple avec nftables (`/etc/nftables.conf`), adresses des nœuds et du poste d'administration à remplacer :
   ```sh production
   table inet aziz-model {
     chain input {
       type filter hook input priority 0; policy drop;
       iif lo accept
       ct state established,related accept
       ip saddr { 10.20.0.11, 10.20.0.12, 10.20.0.13 } tcp dport 8000 accept
       ip saddr 10.20.0.5 tcp dport 22 accept
     }
   }
   ```
   puis `systemctl enable --now nftables && nft list ruleset`. Sortie attendue : la table `aziz-model` et sa politique `drop`. Chaque nœud ajouté à la cellule (`add-node.md`) est ajouté ici.

3. **Réglages (10 min).** Copier `infra/model/vllm.env.example` du dépôt en `/etc/aziz-model/vllm.env` (root, 0644) et le remplir : `VLLM_MODEL`, `VLLM_GPU_MEMORY_UTILIZATION`, `VLLM_MAX_MODEL_LEN` selon S3 ; `VLLM_HOST` = adresse privée de la machine ; `VLLM_OFFLINE=0` pour le premier démarrage seulement.
   ```sh production
   install -d -m 0755 /etc/aziz-model /var/lib/aziz-model/cache
   install -m 0644 vllm.env.example /etc/aziz-model/vllm.env
   ```

4. **Jeton d'API (5 min).** Tiré sur la machine, jamais affiché ni copié dans un ticket ou un message :
   ```sh production
   ( umask 077; printf 'VLLM_API_KEY=%s\n' "$(head -c 32 /dev/urandom | base64 | tr -d '+/=\n')" > /etc/aziz-model/api-token.env )
   stat -c '%a %U' /etc/aziz-model/api-token.env
   ```
   Sortie attendue : `600 root`. La remise du jeton à la cellule suit le format de la liste des adresses de modèle de P2 (B.1.6) ; elle ne passe par aucun fichier du dépôt (point ouvert, voir « Vérification »).

5. **Unité et premier démarrage (15 min à 2 h selon la taille des poids).** Copier `infra/model/vllm.service` en `/etc/systemd/system/aziz-vllm.service` (l'image y est désignée par l'empreinte de `infra/k8s/images.lock.json`) :
   ```sh production
   install -m 0644 vllm.service /etc/systemd/system/aziz-vllm.service
   systemd-analyze verify /etc/systemd/system/aziz-vllm.service
   systemctl daemon-reload && systemctl enable --now aziz-vllm
   journalctl -u aziz-vllm -f
   ```
   Le premier démarrage télécharge les poids dans `/var/lib/aziz-model/cache` ; sortie attendue dans le journal : `Application startup complete.` Ensuite, `VLLM_OFFLINE=1` dans `/etc/aziz-model/vllm.env`, puis `systemctl restart aziz-vllm` : la machine ne sort plus vers Internet.

6. **Adresse dans la cellule (30 min, demande de fusion comprise).** Sur le poste d'administration, écrire `EGRESS_MODEL_ADDRESS=<VLLM_HOST>:<VLLM_PORT>` (exemple : `10.20.0.50:8000`) dans `infra/k8s/cells/<cellId>/cell.env` ; demande de fusion, puis déploiement (`deploy.md`). Cette valeur devient la seule destination privée admise par `aziz-egress` (B.4.4) et le pair `ipBlock` /32 de sa politique réseau (B.4.2).

7. **Mise à jour de vLLM (hors heures ouvrées, 30 min).** La nouvelle empreinte entre par une demande de fusion du verrou (`images.lock.json`, entrée `docker.io/vllm/vllm-openai`) qui change aussi la ligne `ExecStart` de `infra/model/vllm.service`, seul consommateur de cette entrée (`ops.test.ts` exige l'égalité). Après la fusion, sur la machine :
   ```sh production
   install -m 0644 vllm.service /etc/systemd/system/aziz-vllm.service
   systemctl daemon-reload && systemctl restart aziz-vllm
   ```
   Un changement de modèle suit le même chemin, après un nouvel essai S3 : seul `VLLM_MODEL` change (et `VLLM_OFFLINE=0` le temps du téléchargement).

## Vérification

- Sur la machine : `ss -ltnp | grep ':8000'` montre une seule écoute, sur `<VLLM_HOST>:8000`, jamais `0.0.0.0` ni `*`.
- Sur la machine, avec le jeton : `curl -s -H "Authorization: Bearer $(sed 's/^VLLM_API_KEY=//' /etc/aziz-model/api-token.env)" http://<VLLM_HOST>:8000/v1/models` rend le nom `aziz-local` ; sans jeton, la même requête rend `401`.
- Depuis le poste d'administration (hors liste du pare-feu) : `curl -m 5 http://<VLLM_HOST>:8000/v1/models` expire.
- Dans la cellule : l'assertion 7 de B.4.4 (`sortie: modèle local`) est verte ; une requête directe vers la même adresse sur un autre port rend `403`.
- `journalctl -u aziz-vllm` ne contient aucun texte d'invite ni de réponse.
- Point ouvert : A 5.11 ne nomme aucun `Secret` pour ce jeton ; sa remise à `aziz-api-web` et `aziz-api-worker` attend le format de P2 (B.1.6). D'ici là, le pare-feu de l'étape 2 est la barrière d'accès.

## Retour arrière

- Mise à jour ratée : remettre l'unité de la version précédente (`git show <commit précédent>:infra/model/vllm.service`), puis `systemctl daemon-reload && systemctl restart aziz-vllm` ; l'image précédente est encore dans le cache local de Docker.
- Machine retirée : `systemctl disable --now aziz-vllm` ; vider `EGRESS_MODEL_ADDRESS` dans `cell.env`, demande de fusion, déploiement : `aziz-egress` ne joint plus aucune adresse privée et les appels au modèle local échouent proprement (`ModelUnavailable`).
- Jeton supposé connu : refaire l'étape 4, `systemctl restart aziz-vllm`, puis remettre le nouveau jeton à la cellule.
