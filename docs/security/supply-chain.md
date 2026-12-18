# Chaîne d'approvisionnement

Portée : images de conteneur tierces, manifestes d'éditeur copiés dans les dossiers `vendor/` et actions de CI utilisées par P5. Sources : prompt P5, A 2.2 (point 9), A 3 (point 7), A 8, B.1.4, B.9.2 et C 0.6 (addendum 14) ; scénario `s20` (`docs/security/scenarios.md`). Les paquets npm relèvent de P1 (verrou pnpm).

## Règles

1. **Empreintes obligatoires.** Toute image est citée par empreinte (`<registre>/<nom>@sha256:<64 hexadécimaux>`), jamais par étiquette seule, et jamais `latest`. Toute image tierce figure dans `infra/k8s/images.lock.json` (`images` : empreinte, version, licence, source `https://`, ressources qui l'utilisent). Les cinq images de la plateforme (`api`, `portal`, `collabora`, `egress`, `ops`) sont citées par l'empreinte de la version déployée (`Release`, B.1.4).
2. **Manifestes d'éditeur copiés avec leur SHA-256.** Un manifeste d'éditeur (opérateur, contrôleur) est téléchargé par `infra/k8s/vendor.ts <composant>` depuis l'URL `https://` publiée par l'éditeur, comparé au `sha256` de son entrée `manifests` du verrou, puis écrit dans `infra/k8s/cluster/<composant>/vendor/`. Un fichier de `vendor/` n'est jamais modifié à la main : toute adaptation est un correctif Kustomize à côté. Un octet différent à la source : rien n'est écrit (code 1).
3. **Liste blanche des registres.** Seuls sont admis :

   | Registre | Usage |
   |---|---|
   | `ghcr.io` | Images publiées par leur éditeur (CloudNativePG, kube-vip) |
   | `quay.io` | Images publiées par leur éditeur (cert-manager, Keycloak, Prometheus) |
   | `docker.io` | Images officielles (`docker.io/library/*`) et images publiées par l'organisation de l'éditeur lui-même (`grafana/*`, `haproxytech/*`, `rancher/*`, `apache/*`, `vllm/*`, `opencloudeu/*`, `dxflrs/*`) |
   | `registry.k8s.io` | Images du projet Kubernetes (kube-state-metrics) |
   | Registre de `REGISTRY` (`cell.env`) | Images de la plateforme construites par la CI, et copies des images ci-dessus |

   Une image d'un autre registre, ou d'un compte qui n'est pas celui de l'éditeur, n'entre pas dans le verrou.
4. **Actions de CI épinglées par empreinte de commit.** Toute ligne `uses:` des flux de travail porte `@<40 hexadécimaux>` suivi en commentaire de la version lisible ; jamais une étiquette ni une branche.
5. **Helm seulement en rendu hors grappe.** Un éditeur qui ne publie qu'une charte Helm est rendu une fois par `helm template` à une version épinglée ; le rendu est publié et copié dans `vendor/` avec son SHA-256 comme tout manifeste. Helm n'est jamais installé dans la grappe et n'y garde aucun état.
6. **Licences contrôlées.** `license` de chaque entrée du verrou figure dans la liste blanche de P1 (`scripts/licenses-allowlist.json`), élargie pour les images de services séparés par A 8.
7. **Mise à jour d'une brique.** Critique : en production sous 72 h après l'avis ; le reste : lot mensuel. Procédure : `docs/ops/upgrade-brick.md` (fiche 3.3.2 du chapitre D) — une demande de fusion qui ne change que l'entrée du verrou (et le dossier `vendor/` par `vendor.ts <composant>`), recette restaurée, puis production.

## Contrôles automatiques qui remplacent la relecture humaine (C 0.6)

L'addendum 14 retire la relecture humaine obligatoire de `images.lock.json` et des dossiers `vendor/` (A 2.2, point 9). Une demande de fusion n'est fusionnée que si les contrôles suivants sont verts :

| Contrôle | Ce qu'il refuse | Où |
|---|---|---|
| `images.test.ts` | Image du rendu sans empreinte ou absente du verrou, empreinte différente, entrée morte, licence hors liste, source non `https://`, verrou non trié, `nginx` ou `latest` dans le rendu (B.1.4) | CI `policy` |
| `vendor.ts --check` | Fichier de `vendor/` dont le SHA-256 diffère du verrou (fichier nommé), fichier absent, fichier sans entrée `manifests` | CI `policy` ; scénario `s20` |
| Liste blanche des registres (ce document, règle 3) | Image d'un registre ou d'un compte non admis | `s20-supply-chain.spec.ts` |
| Empreinte résoluble à la source | Empreinte d'image que le registre de l'éditeur ne rend pas pour la version citée ; manifeste dont l'URL ne rend plus le même SHA-256 (`vendor.ts <composant>` recalcule l'empreinte depuis la source) | CI `policy` ; scénario `s20` |
| Demande de fusion qui change le verrou ne touche à rien d'autre | Changement de `images.lock.json` mêlé à un autre changement que le dossier `vendor/` correspondant | CI `policy` |

Lancement : `pnpm --filter @aziz/infra exec tsx k8s/vendor.ts <composant> [--check]` ; sortie `ScriptResult` JSON sur la dernière ligne ; codes 0 (conforme), 1 (empreinte ou fichier en écart), 2 (usage ou verrou invalide, URL non `https://`), 3 (aucune entrée `manifests` pour le composant), 4 (source injoignable).

## Manifestes inscrits au verrou

| Composant | Fichier | Source | Version |
|---|---|---|---|
| `cert-manager` | `cert-manager.yaml` | Publication GitHub de cert-manager | v1.22.0 |
| `cnpg` | `cnpg-1.31.0.yaml` | Publication GitHub de CloudNativePG | 1.31.0 |
| `cnpg` | `plugin-barman-cloud-v0.16.0.yaml` | Publication GitHub du greffon Barman Cloud (`manifest.yaml`) | v0.16.0 |
| `ingress-controller` | `haproxy-ingress-daemonset.yaml` | Dépôt `haproxytech/kubernetes-ingress`, étiquette v3.4.4, `deploy/` | 3.4.4 |

`vip` (kube-vip) n'a pas encore d'entrée : l'éditeur ne publie aucun manifeste versionné pour v1.3.2 (le `DaemonSet` est produit par `kube-vip manifest daemonset`, le RBAC n'est servi qu'à une adresse non versionnée). La tâche du niveau grappe (P5-T028) fixe la source avant de copier ce composant.
