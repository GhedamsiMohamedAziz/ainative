# Fiches R-48 des briques

Règle R-48 du référentiel : avant d'adopter une brique, vérifier que ses fonctions multi-organisation et haute charge sont dans l'édition libre. Une fiche par logiciel, `docs/adr/bricks/<brique>-r48.md`, suit le gabarit de A-5.0 (prompt P6, chapitre A, section 5.0). Stalwart, Synapse et OpenCloud passent la fiche à M0 ; les autres logiciels au plus tard avant leur premier manifeste.

Le test `check-r48.test.ts` (lancé par `@aziz/infra`) contrôle la forme de chaque fiche : dix sections `## Q1` à `## Q10`, chacune avec une mesure ou un lien daté (`AAAA-MM-JJ`), une seule ligne `Conclusion : adoptée|adoptée avec repli|écartée`, et une section `## Repli` quand la conclusion est `adoptée avec repli`.

## Règles d'écriture
- Chaque fait vient d'une source officielle (dépôt ou documentation de l'éditeur) citée par son adresse, lue le jour indiqué. Pour un dépôt, citer le fichier à un commit précis.
- Ce qui n'a pas pu être vérifié est écrit « à vérifier », avec le moyen de le vérifier ; jamais deviné.
- Un essai qui exige une pile (conteneurs, base) est décrit avec sa configuration exacte ; tant qu'il n'est pas mené, son résultat reste « à vérifier sur pile ».
- Une fiche se met à jour par ajout daté (nouvelle mesure, nouvelle version lue), sans effacer la lecture précédente.

## Gabarit

```markdown
# Fiche R-48 — <logiciel> (<brique>)

Version lue : <version> (<lien de la version>, lu le AAAA-MM-JJ).

## Q1 Licence du dépôt et de chaque image, lue le jour de la fiche
Seuil : licence libre ; aucun dossier commercial activé.

## Q2 Fonctions nécessaires hors de l'édition payante
Seuil : liste des fonctions, chacune localisée dans le code libre.

## Q3 Contenant d'une organisation et test à deux organisations (annuaire, recherche, invitation, partage)
Seuil : 0 fuite sur 4 essais.

## Q4 Connexion OIDC avec Keycloak ; création de compte à la première connexion désactivable ou sans effet
Seuil : oui.

## Q5 API d'administration : créer, lire, supprimer un contenant et un compte
Seuil : les six opérations existent.

## Q6 Suppression : après retrait du contenant, plus aucune donnée lisible
Seuil : vérifié par lecture.

## Q7 État : bases, objets, volumes ; restauration jouée
Seuil : restauration réussie sur la recette.

## Q8 Charge : repère de l'éditeur, puis mesure à E3
Seuil : repère écrit ; mesure à E3.

## Q9 Interface en arabe, droite à gauche, et en français
Seuil : parcours principal utilisable dans les deux.

## Q10 Canal des correctifs de sécurité sans abonnement
Seuil : identifié ; règle des 72 h tenable.

## Points demandés par la tâche
Réponse à chaque point « à confirmer (R-48) » du prompt qui renvoie à cette fiche.

## Repli
(Obligatoire si la conclusion est « adoptée avec repli ».)

Conclusion : adoptée|adoptée avec repli|écartée
```
