# Analyse d'impact des agents

Document interne de l'exploitant. Il décrit le traitement par les agents d'IA, ses risques et ses mesures. Relecture par un juriste : `<à compléter>`.

## Traitement

- Un agent est embauché par une organisation. Il lit des fichiers, des tables, des pages et des courriers de cette organisation.
- Il propose des écritures : nouvelle version d'un fichier, lot de changements de lignes, tâche navigateur, courriel.
- Le modèle tourne en Tunisie, sur le serveur local de la cellule (`local-only` par défaut).
- Données traitées : celles de l'organisation, dans les limites des portées et des outils fixés avant l'exécution.

## Décision humaine

- Toute écriture d'agent est soumise à l'approbation d'un humain. L'agent ne décide pas seul.
- Une approbation est à usage unique, porte une échéance, et son empreinte est vérifiée à l'exécution.
- Le décideur est un humain : contrainte en base ; la route de décision est refusée aux agents et à l'exploitant.
- L'approbation décrit l'action par le serveur, jamais par l'agent.
- Les champs sensibles ne sont jamais approuvés en lot.
- Une alerte part si le délai médian d'accord d'une personne passe sous 3 secondes (fatigue d'approbation).
- Il n'y a donc pas de décision purement automatisée. La réforme de la loi sur ce point est en cours, non adoptée : l'approbation humaine est maintenue quel que soit son sort.

## Risques et mesures

| Risque | Mesure |
|---|---|
| Instruction cachée dans un document, une table ou une page | Le contenu lu est une donnée, jamais une instruction ; portées et outils fixés avant l'exécution |
| Écriture non voulue | Approbation humaine ; nouvelle version ou copie voisine pour un fichier ; historique des lignes |
| Effet externe incertain (courriel, tâche navigateur) | Étape marquée incertaine ; décision humaine ; jamais rejouée seule |
| SQL produit par le modèle | Jamais exécuté en écriture ; requête libre en lecture seule, 10 secondes, plafond de lignes |
| Fuite vers une autre organisation | Isolation par organisation dans la base ; réponse `404` pour une ressource d'une autre organisation |
| Fuite vers l'étranger | `local-only` par défaut ; liste de sortie vide ; `politique-transfert.md` |
| Contenu dans les journaux | Journaux et audit sans contenu ; le contenu d'une trace vit dans `run_steps.payload`, purgé à 30 jours |
| Lecture par l'exploitant | Accès support accordé par l'`owner`, 24 h au plus, audité |

## Données sensibles

Hors pilote : l'agent « RH » et toute table de données de santé, d'opinions, d'origine, d'appartenance syndicale ou d'antécédents judiciaires (art. 13 à 15 de la loi organique 2004-63).

## Contrôles

- Scénario de sécurité `s12` (contournement d'approbation), dans la campagne de P5.
- Durées : `conservation.md`.

## Conclusion

Risque résiduel accepté pour le pilote, sous réserve de la relecture d'un juriste. `<à compléter : date, signataire>`
