# Environnement de démonstration (M1) — montage, fil rouge, destruction

Fiche de P5-T026 (chapitre D, 3.0). Contrats : jalon M1 (A 1), pile Compose de P1 (`infra/compose/docker-compose.yml`, **non modifiée**), scénario « fil rouge » de `tests/e2e/` (couture 23) ; serveur de modèle : `model-server.md`.

## But

Montrer le fil rouge (J0 à J5) sur **un seul serveur**, avec la pile Compose de P1 telle qu'elle est dans `main`, et **des données de synthèse seulement**. La démonstration n'est pas une cellule : ni haute disponibilité, ni sauvegarde, ni donnée réelle. Elle sert le jalon M1 et la préparation du dossier INPDP (P5-T027), puis elle est détruite.

Interdits : toute donnée réelle (document, nom, courriel ou table d'une organisation) ; toute ouverture de la pile sur Internet ; toute modification de `infra/compose/` pour la démonstration (un besoin se demande à P1).

## Préalables

| Point | Exigence |
|---|---|
| Serveur | Un serveur Linux (Debian 12 ou 13), 8 cœurs, 32 Go de mémoire, 200 Go de disque ; en Tunisie (R-50) |
| Logiciels | Docker Engine avec le greffon Compose v2, `git`, Node 22 et `pnpm` (version de `packageManager`), navigateurs de Playwright pour le fil rouge |
| Réseau | Aucun port ouvert hors SSH : la pile n'écoute que sur `127.0.0.1` (443, 5432, 8025) ; accès par tunnel SSH depuis le poste de présentation |
| Modèle | Serveur de modèle en service (`model-server.md`), joignable depuis ce serveur seulement si son pare-feu l'admet ; sinon, démonstration sans appel de modèle |
| Données | Jeux de synthèse du fil rouge (`tests/e2e/`, livrés par P1 et P2) ; aucun autre fichier |
| Personnes | L'exploitant ; le présentateur, sur son poste, avec un compte SSH nominatif |

## Étapes

1. **Code (5 min).** Sur le serveur, avec un compte non privilégié membre du groupe `docker` :
   ```sh production
   git clone https://github.com/GhedamsiMohamedAziz/ainative.git aziz && cd aziz
   git checkout <gitSha validé>
   pnpm install --frozen-lockfile
   ```
   Sortie attendue : `Done` de `pnpm`, aucun avertissement de verrou.

2. **Secrets locaux (1 min).** Tirés sur le serveur par le script de P1, dans `infra/compose/secrets/` (ignoré par git, dossier 0700) :
   ```sh production
   sh infra/compose/init-dev.sh
   ```
   Sortie attendue : `secrets prêts dans …/infra/compose/secrets`. Rien n'est copié ailleurs.

3. **Pile (10 min).**
   ```sh production
   docker compose -f infra/compose/docker-compose.yml config --quiet
   docker compose -f infra/compose/docker-compose.yml up -d --wait
   docker compose -f infra/compose/docker-compose.yml ps
   ```
   Sortie attendue : chaque service `running`, `postgres` et `keycloak` `healthy`.

4. **Accès du présentateur (2 min).** Depuis son poste (les noms `*.aziz.localhost` désignent `127.0.0.1` dans les navigateurs) :
   ```sh production
   sudo ssh -N -L 127.0.0.1:443:127.0.0.1:443 <compte>@<serveur>
   ```
   puis ouvrir `https://aziz.localhost/`. Le certificat est celui de l'autorité interne de Caddy : l'accepter pour la session.

5. **Fil rouge (20 min).** Sur le serveur, contre la pile locale, avec les seules données de synthèse du scénario :
   ```sh production
   pnpm run ci:3
   ```
   Sortie attendue : tous les scénarios J0 à J5 `passed`. Le rapport de Playwright est la preuve de M1 (P5-T027) ; il ne contient que des données de synthèse.

6. **Démonstration.** Le présentateur rejoue le parcours devant le public avec les comptes de synthèse. Aucun fichier apporté par le public n'est déposé.

7. **Destruction (10 min), le jour même de la fin de la démonstration ou au plus tard à M2.**
   ```sh production
   docker compose -f infra/compose/docker-compose.yml down --volumes --remove-orphans
   rm -rf infra/compose/secrets
   cd .. && rm -rf aziz
   ```
   Puis rendre le serveur à l'hébergeur avec effacement du disque, ou le réinstaller.

## Vérification

- Avant la démonstration : `ss -ltn` sur le serveur ne montre que `127.0.0.1:443`, `127.0.0.1:5432`, `127.0.0.1:8025` et SSH ; depuis une autre machine, `curl -m 5 https://<serveur>/` échoue.
- Fil rouge : sortie de l'étape 5 sans échec ; la date, le `gitSha` et le résultat sont notés dans `docs/legal/registre-traitements.md`, section `## Dépôts`, par P5-T027.
- Après la destruction : `docker volume ls --filter name=aziz` est vide, `infra/compose/secrets/` n'existe plus, `docker ps -a` ne montre aucun conteneur `aziz-*`.

## Retour arrière

- Pile en échec à l'étape 3 : `docker compose -f infra/compose/docker-compose.yml logs <service>`, puis `down --volumes` et reprise de l'étape 3 ; un défaut de la pile se signale à P1, sans modifier `infra/compose/`.
- Fil rouge rouge : la démonstration n'a pas lieu sur ce `gitSha` ; revenir au dernier `gitSha` dont le fil rouge est vert (étape 1), puis étapes 3 et 5.
- Donnée réelle déposée par erreur : arrêter la démonstration, détruire tout de suite (étape 7) et consigner l'incident (`docs/ops/incidents/`).
