# Ouvrir un domaine de modèle étranger pour une organisation (`api-allowed`)

Fiche d'exploitation. Sources : D 3.8 et D 1.5 (loi organique 2004-63, art. 50 à 52) du prompt P5 ; B.1.6 (`aziz-api-ai-endpoints`) ; B.4.4 (proxy `aziz-egress`, verdicts `allow_domain` et `deny_domain`, assertion 8) ; registre `## Transferts autorisés` de `docs/legal/politique-transfert.md`.

## But

Permettre à une organisation qui a basculé en `api-allowed` d'appeler un modèle d'IA hébergé hors de Tunisie, et à elle seule, après vérification de son autorisation de transfert. Le domaine du modèle est ajouté à la liste de sortie `EGRESS_ALLOWED_DOMAINS` de la cellule et à la liste des adresses de modèle `aziz-api-ai-endpoints`.

Le proxy `aziz-egress` est partagé par toutes les organisations de la cellule : ouvrir un domaine ne change rien pour une organisation restée en `local-only`, parce que `chat()` (P2) bloque l'appel avant le proxy et audite `ai.chat_blocked` (B.4.4, assertion 8).

## Préalables

1. L'`owner` de l'organisation a basculé `ai_policy` de `local-only` à `api-allowed`, avec MFA. L'acte figure au journal d'audit sous l'action `ai_policy.changed` et porte une `transferAuthorizationRef` non vide (P1).
2. La `transferAuthorizationRef` désigne une autorisation de l'INPDP pour ce transfert précis (art. 50 à 52) : organisation, fournisseur, finalité. L'exploitant a vu le document ; sans lui, la fiche s'arrête ici.
3. La ligne de ce transfert est ajoutée au registre `## Transferts autorisés` de `docs/legal/politique-transfert.md` (date, `tenantId`, domaine, `transferAuthorizationRef`, date de retrait vide), dans la même demande de fusion que l'étape 1.
4. Le domaine est un nom exact (`api.fournisseur.example`), ou un suffixe à point initial (`.fournisseur.example`) si le fournisseur sert depuis plusieurs sous-domaines. Jamais de joker, jamais d'adresse littérale ni de nom interne : `lib/cell-env.ts` les refuse (`sortie sans joker`).
5. Poste d'administration, compte nominatif, `KUBECONFIG=~/.kube/<cellId>`, `AZIZ_OPS_DB_URL_FILE` (connexion `aziz_prov`).

## Étapes

1. Lire l'acte d'audit de la bascule et le réglage de l'organisation (2 min), connexion `aziz_prov` (lecture hors RLS, A 5.18). Sortie attendue : une ligne `ai_policy.changed` d'issue `allowed`, `aiPolicy` = `api-allowed` ; `ai_policy` = `api-allowed` ; les deux `transferAuthorizationRef` égales à celle de l'autorisation vue.

```sh production
psql "$(cat "$AZIZ_OPS_DB_URL_FILE")" -c "SELECT at, outcome, detail->>'aiPolicy' AS policy, detail->>'transferAuthorizationRef' AS ref FROM audit_events WHERE tenant_id = '<tenantId>' AND action = 'ai_policy.changed' ORDER BY at DESC LIMIT 1"
psql "$(cat "$AZIZ_OPS_DB_URL_FILE")" -c "SELECT ai_policy, settings->'ai'->>'transferAuthorizationRef' AS ref FROM tenant_settings WHERE tenant_id = '<tenantId>'"
```

2. Ouvrir une demande de fusion (15 min) qui change, et seulement cela : `cells/<cellId>/cell.env` (domaine ajouté à `EGRESS_ALLOWED_DOMAINS`, séparé par une virgule) ; l'entrée du modèle dans la `ConfigMap` `aziz-api-ai-endpoints` (`infra/k8s/base/api/configmap-ai-endpoints.yaml`, format de P2) ; la ligne du registre de `politique-transfert.md`. Exemple de la ligne de `cell.env` :

```sh production
EGRESS_ALLOWED_DOMAINS=api.fournisseur.example
```

3. Lancer les tests de rendu sur la branche (3 min). Sortie attendue : `fail 0`, dont `politiques: adresses de modèle` (chaque hôte de `aziz-api-ai-endpoints` est dans `EGRESS_ALLOWED_DOMAINS` ou vaut `EGRESS_MODEL_ADDRESS`) et `sortie sans joker`.

```sh production
pnpm --filter @aziz/infra exec node --import tsx --test k8s/test/network-policy.test.ts k8s/lib/cell-env.test.ts
```

4. Après fusion, déployer la version dans la cellule (10 à 20 min). Sortie attendue : dernière ligne `{"ok":true,…}`.

```sh production
run k8s/deploy.ts <cellId> --release <gitSha>
```

5. Relever le verdict du proxy pour ce domaine après le premier appel de l'organisation (5 min). Sortie attendue : au moins une ligne `"verdict":"allow_domain"` dont `dest` vaut `<domaine>:443`.

```sh production
kubectl -n aziz-<cellId> logs deploy/aziz-egress --since=1h | grep '"verdict":"allow_domain"' | grep '"dest":"api.fournisseur.example:443"'
```

6. Décompter les organisations `api-allowed` sans référence d'autorisation (2 min). Sortie attendue : `0`. Toute autre valeur est un incident : retour arrière immédiat et information de l'`owner` concerné.

```sh production
psql "$(cat "$AZIZ_OPS_DB_URL_FILE")" -tAc "SELECT count(*) FROM tenant_settings WHERE ai_policy = 'api-allowed' AND coalesce(settings->'ai'->>'transferAuthorizationRef', '') = ''"
```

## Vérification

- `cells/<cellId>/cell.env` sur `main` porte le domaine ; `politiques: adresses de modèle` est vert dans la tâche `policy` de la demande de fusion.
- Le journal du proxy montre `allow_domain` pour ce domaine, et `deny_domain` pour tout autre domaine étranger.
- Le décompte de l'étape 6 vaut `0`.
- Le registre `## Transferts autorisés` porte la ligne du transfert, date de retrait vide.

## Retour arrière

1. Demande de fusion inverse : domaine retiré de `EGRESS_ALLOWED_DOMAINS` et de `aziz-api-ai-endpoints` ; date de retrait inscrite sur la ligne du registre (la ligne reste).
2. `deploy.ts` comme à l'étape 4. Dès le redéploiement, le proxy refuse le domaine : ligne `"verdict":"deny_domain"` au premier appel.

```sh production
kubectl -n aziz-<cellId> logs deploy/aziz-egress --since=1h | grep '"verdict":"deny_domain"' | grep '"dest":"api.fournisseur.example:443"'
```

3. L'`owner` repasse `ai_policy` à `local-only` (audit `ai_policy.changed`) ; si l'autorisation a été retirée par l'INPDP, l'exploitant l'en informe par écrit.
