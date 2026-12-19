# Politique de transfert de données à l'étranger

Document de l'exploitant. Sources : loi organique 2004-63 (communication à des tiers : art. 47 ; transfert à l'étranger : art. 50 à 52), R-50, référentiel 13 (points 9 et 13), D 1.5 et D 3.8 du prompt P5.

## Règle

- Aucun transfert à l'étranger par défaut.
- Hébergement de la grappe en Tunisie. Sauvegarde hors site sur un autre site en Tunisie.
- Politique d'IA par défaut : `local-only`. Le modèle tourne sur le serveur local de la cellule.
- Liste des domaines de sortie (`EGRESS_ALLOWED_DOMAINS`) vide par défaut : aucun pod ne joint un domaine étranger.
- Les images logicielles se téléchargent depuis l'étranger ; aucune image de production ne tire de donnée vers l'étranger.
- Le projet ne dépend d'aucune autorisation : il fonctionne entièrement en Tunisie et en `local-only`.

## Transferts soumis à autorisation

Chacun exige une autorisation préalable, organisation par organisation, avant le premier octet transféré :

| Cas | Exemple | Défaut |
|---|---|---|
| Modèle d'IA en API | Fournisseur de modèle hors de Tunisie | Interdit (`local-only`) |
| Calcul loué | Machine à carte graphique louée hors de Tunisie | Interdit |
| Sauvegarde ou copie hors territoire | Copie hors site hors de Tunisie | Interdit : machine hors site en Tunisie |
| Connecteur étranger | Serveur MCP externe ou service tiers hors de Tunisie | Interdit (liste de sortie vide) |

Sanctions citées par le prompt P5 en cas de transfert sans autorisation : art. 90 et art. 86. À confirmer par un juriste.

## Bascule `api-allowed`

1. L'`owner` de l'organisation bascule `ai_policy` de `local-only` à `api-allowed`, avec MFA. L'acte est audité (`ai_policy.changed`) et porte une référence d'autorisation (`transferAuthorizationRef`).
2. La référence désigne une autorisation de l'INPDP pour ce transfert. L'exploitant la vérifie avant tout changement.
3. L'exploitant ajoute le domaine du modèle à `EGRESS_ALLOWED_DOMAINS` de la cellule par une demande de fusion, puis redéploie. La procédure détaillée est `docs/ops/ai-transfer.md`.
4. En `api-allowed`, les échantillons de données envoyés au modèle sont masqués par forme sauf accord tracé ; une question sur les données n'envoie que le schéma.
5. Retour arrière : demande de fusion inverse ; le proxy refuse le domaine dès le redéploiement.

Le proxy de sortie est partagé par la cellule : ouvrir un domaine ne change rien pour une organisation restée en `local-only`.

## Transferts autorisés

Registre des domaines de modèle ouverts par `docs/ops/ai-transfer.md`, une ligne par organisation et par domaine. L'organisation n'y figure que par son `tenantId` ; la `transferAuthorizationRef` est celle de l'audit `ai_policy.changed`. Une ligne n'est jamais effacée : le retrait inscrit sa date.

| date | `tenantId` | domaine | `transferAuthorizationRef` | date de retrait |
|---|---|---|---|---|

## Points à confirmer par un juriste

Faits non vérifiés au 17 décembre 2026, à ne jamais présenter comme acquis :
- capacité de l'INPDP à délivrer une autorisation de transfert (mandat de son conseil expiré le 16 avril 2024) ;
- adoption de la proposition de loi organique n° 095/2025 ;
- applicabilité du décret-loi 2023-17 (audit annuel, information de l'ANCS) à un fournisseur cloud.
