# ADR p5-07 — Manifestes d'éditeur copiés dans `vendor/`

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 2.2 point 9, A 3.6, A 4, A 8, A 9.1 point 10 ; B.1.4 ; chapitre C, 0.6 (addendum 14).

## Contexte
Les opérateurs et contrôleurs (kube-vip, contrôleur d'entrée HAProxy, cert-manager, CloudNativePG et greffon Barman Cloud) sont publiés par leurs éditeurs en manifestes ou en chartes Helm. Une copie téléchargée au déploiement échappe à la revue et à l'empreinte (A 2.2 point 9, scénario s20).

## Décision
- Chaque manifeste d'éditeur est téléchargé par `vendor.ts <composant>`, vérifié contre son SHA-256 inscrit dans `images.lock.json`, et copié dans le dossier `vendor/` du composant ; il n'est jamais modifié à la main, toute adaptation passe par un correctif Kustomize à côté (A 4, B.1.4).
- Un éditeur qui ne publie qu'une charte Helm est rendu une fois par `helm template` à une version épinglée hors grappe ; Helm n'est jamais installé dans la grappe et ne garde aucun état (A 8, A 9.1 point 10).
- `vendor.ts --check` rend 0 seulement si chaque fichier de `vendor/` a une entrée `manifests` et que son SHA-256 est juste (B.1.4).
- La relecture humaine du verrou et de `vendor/` (A 2.2 point 9) est remplacée par des contrôles automatiques : `images.test.ts`, `vendor.ts --check`, liste blanche des registres de `docs/security/supply-chain.md`, empreinte résoluble à la source ; une demande de fusion qui change le verrou ne touche à rien d'autre (chapitre C, 0.6).

## Conséquences
- Une mise à jour d'une brique tierce est une demande de fusion qui change `images.lock.json` et le `vendor/` concerné (A 3.6).
- Le rendu est reproductible hors ligne ; `kubeconform` le valide hors grappe.

## Repli
Aucun repli : la copie vérifiée relève de la chaîne d'approvisionnement, que la règle piggy ne simplifie pas (A 2.4).

## À confirmer
- Ressources d'opérateur (CloudNativePG, cert-manager) tenues pour justes seulement après `kubectl apply --dry-run=server` sur k3d (A 2.3).
