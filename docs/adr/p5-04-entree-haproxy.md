# ADR p5-04 — Entrée : contrôleur HAProxy, classe unique `haproxy`

Statut : accepté
Date : 2026-12-18
Partie : P5. Sources : prompt P5, A 2.1 (R-07), A 3.1, A 5.6, A 8, A 9.1 points 5 et 13 ; B.2.

## Contexte
R-07 impose une entrée HAProxy avec affinité par document (`WOPISrc`) et interdit ingress-nginx. La coédition demande que toutes les requêtes d'un document atteignent le même pod Collabora (couture 25, B.2.2). k3s livre Traefik et ServiceLB par défaut.

## Décision
- Contrôleur d'entrée HAProxy (HAProxy Technologies, Apache-2.0) dans l'espace `aziz-ingress`, classe d'entrée unique `haproxy` ; Traefik et ServiceLB de k3s désactivés (A 2.1, A 3.1).
- Raison du choix : l'affinité par paramètre d'adresse est décrite par Collabora pour HAProxy ; le hachage sur paramètre n'est pas établi pour Traefik ni pour Envoy Gateway (A 8).
- Quatre hôtes par cellule : `{cellHost}`, `office.{cellHost}`, `id.{cellHost}` et `backup.{cellHost}`, réservé à la machine hors site (A 5.6, A 9.1 point 5).
- Affinité de Collabora par `balance url_param WOPISrc check_post` et `hash-type consistent`, délai de tunnel 3 600 s (A 5.6).
- TLS 1.3 seulement, certificats par cert-manager ; en-têtes de réponse et limitation de débit de A 5.6 (A 9.1 point 13) ; aucun en-tête CORS.

## Conséquences
- Un test échoue si une ressource cite `nginx` (A 2.1).
- Compteurs de débit en mémoire du pod d'entrée : valables tant qu'un seul nœud reçoit le trafic en couche 2 (`# piggy:` de A 5.6).
- La table de routage, les en-têtes, les délais et le journal d'accès sont des contrats testés sur grappe (B.2).

## Repli
Si l'affinité `WOPISrc` n'est pas tenue par les annotations du contrôleur, le prompt ne nomme pas d'autre contrôleur : le point est ouvert et revient au commanditaire avec le résultat de l'essai S1, critère 4. Les compteurs de débit passent à une table partagée entre pods d'entrée quand l'adresse virtuelle passe en BGP (A 5.6).

## À confirmer
- Forme exacte des annotations d'affinité : essai S1, critère 4 (A 8, A 9.2).
- Chemins de Collabora à fermer, forme de l'adresse de WebSocket : essai S1, critère 4 (B.12.3).
- Nom `https` du port du pod d'entrée : installation (B.12.3).
