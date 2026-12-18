// Dossier légal (docs/legal/) : chiffres de B.6.5 et pièces INPDP (P5-T007, P5-T008).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const legal = (name: string): string =>
  readFileSync(new URL(`../../../../docs/legal/${name}`, import.meta.url), 'utf8');

// B.6.5, recopié tel quel (une ligne de tableau par événement).
const B65 = [
  "| Pod perdu | 0 | Moins d'une minute |",
  '| Nœud perdu | 0 pour une écriture acquittée | 1 à 5 minutes ; sessions d\'éditeur du nœud coupées |',
  '| Erreur humaine ou corruption, site intact | 5 minutes (restauration à un instant depuis le seau `-pg`) | 1 à 4 heures |',
  '| Perte du site | Base : 20 minutes ; fichiers : 6 heures | 8 à 24 heures |',
  '| Organisation supprimée par erreur | Celle du point de restauration | 1 jour : restauration de la cellule sur la recette, puis export de l\'organisation ; pas de restauration sélective en version 1 |',
  '| Donnée effacée à la demande | — | Disparue du site aussitôt, des copies hors site en 36 jours au plus |',
];

test('légal: chiffres contractuels', () => {
  const text = legal('conservation.md');
  for (const s of ['36 jours', '35 jours', '30 jours', '15 jours', ...B65]) assert.ok(text.includes(s), `conservation.md : « ${s} » manque`);
});

test('légal: registre', () => {
  const text = legal('registre-traitements.md');
  assert.match(text, /^## Dépôts$/m);
  for (const t of ['Comptes', 'Fichiers', 'Tables', "Exécutions d'agent", 'Journaux techniques', 'Sauvegardes']) {
    assert.match(text, new RegExp(`^\\| ${t} \\|`, 'm'), `registre : ligne « ${t} » manquante`);
  }
});

test('légal: transfert', () => {
  const text = legal('politique-transfert.md');
  for (const s of ['`local-only`', '`api-allowed`']) assert.ok(text.includes(s), `politique-transfert.md : ${s} manque`);
});
