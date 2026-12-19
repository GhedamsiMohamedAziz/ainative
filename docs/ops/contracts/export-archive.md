# Contrat : archive d'export d'une organisation (version 1)

Contrat fixé par P5 (P5-T080, arbitrage 2), appliqué par P1 dans sa tâche de branchement de `POST {T}/export` (P1-H10, P1-Q01 : exécution `op: 'export'`, un export par jour UTC). Le manifeste suit `infra/backup/export-manifest.schema.json` ; l'archive se contrôle par `infra/backup/verify-export.ts`. Toute évolution incompatible change `version` du manifeste et ce document dans la même demande de fusion.

## Nom et format

- Nom : `aziz-export-<slug>-<AAAA-MM-JJ>.zip`, où `<slug>` est le slug de l'organisation (`^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$`) et `<AAAA-MM-JJ>` le jour UTC de la demande.
- Format ZIP : chaque entrée compressée par la méthode deflate (8) de `node:zlib`, noms en UTF-8 (bit 11 des drapeaux), aucun chiffrement, aucun dossier explicite, pas de ZIP64 (une archive de plus de 4 Gio ou de 65 535 entrées est hors contrat en version 1).

## Emplacement

- Dossier `Exports` à la racine de l'espace personnel de l'`owner` qui a demandé l'export, déposé par `putFile` (P2) avec l'identité de service.
- `runs.result = { file: ResourceRef }` désigne ce fichier.
- Le quota de l'espace s'applique : dépassement = échec de l'exécution avec `quota.exceeded`.

## Conservation

- L'archive reste jusqu'à sa suppression par l'`owner`, au plus tard jusqu'à l'effacement de l'organisation.
- Ses copies de sauvegarde suivent B.6.5 : 36 jours hors site.
- L'export est demandé avant la suspension de l'organisation (procédure `docs/ops/end-of-contract.md`).

## Contenu

| Entrée | Contenu |
|---|---|
| `manifest.json` | `version: 1`, `tenantId`, `slug`, `cellId`, `createdAt` (ISO 8601 UTC), `release` (version déployée), `entries[] { path, bytes, sha256 }` (toutes les entrées sauf le manifeste), `files[] { fileId, path, versionId, bytes, sha256 }` (inventaire d'OpenCloud), `excluded[]` (tables écartées) |
| `platform/<table>.csv` | Une par table de la cellule portant `tenant_id`, trouvée par le catalogue (`information_schema.columns`), lignes de l'organisation seulement |
| `data/schema.sql` | Définition du schéma `t_<hex>` de l'organisation (tables, contraintes, index) |
| `data/<table>.csv` | Une par table du schéma `t_<hex>` |
| `files.csv` | Inventaire des fichiers d'OpenCloud : colonnes `file_id`, `path`, `version_id`, `bytes`, `sha256` ; une ligne par élément de `manifest.files` |

Les fichiers d'OpenCloud ne sont pas copiés dans l'archive : l'`owner` les récupère par OpenCloud ; l'inventaire et ses empreintes permettent de contrôler la copie.

`bytes` et `sha256` d'une entrée portent sur son contenu décompressé.

## Exclusions

- Tables jamais exportées : `secrets`, `run_tokens`, `idempotency_keys`, `file_index`, `file_watch_state`, `notifications`, `invitations`. Elles sont nommées dans `excluded[]`.
- Colonnes jamais exportées, dans toute table : tout nom qui contient `hash`, `secret`, `token`, `ciphertext` ou `password`.

## Règles des CSV

- UTF-8 avec marque d'ordre des octets, fin de ligne CRLF, RFC 4180 (séparateur virgule, guillemets doublés), ligne d'en-tête.
- Dates en ISO 8601 UTC ; valeur nulle = champ vide.
- Neutralisation identique à `files.write` en `csv` (P2, addendum 9) : tout champ qui commence par `=`, `+`, `-` ou `@` et n'est pas un nombre (`^[+-]?[0-9]+([.,][0-9]+)?$`) reçoit une apostrophe en tête.

## Contrôle

`pnpm --filter @aziz/infra exec tsx backup/verify-export.ts <archive.zip>` rend un `ScriptResult` (B.9.1) :

- succès (code 0) : `{ archiveSha256, entries, files }` ; `archiveSha256` est l'empreinte SHA-256 du fichier ZIP entier, reportée dans le champ 2 de l'attestation d'effacement (B.9.8), `entries` le nombre d'entrées contrôlées hors manifeste, `files` le nombre de fichiers inventoriés ;
- code 1 (`check_failed`) : manifeste hors schéma, entrée absente, en trop ou d'empreinte fausse, table ou colonne exclue, champ non neutralisé, CSV hors règles ; `details` nomme l'entrée, la ligne, la colonne ou le champ, jamais une valeur ;
- code 2 (`usage`) : nom d'archive hors de la forme ci-dessus ;
- code 3 (`precondition`) : fichier illisible ou qui n'est pas un ZIP lisible en version 1.
