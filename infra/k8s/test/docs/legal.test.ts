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

// Lignes du tableau B.6.5 qui suivent le repère `<!-- B.6.5 -->` (en-tête et séparateur sautés).
const b65Rows = (text: string): string[] => {
  const lines = text.split('\n');
  const at = lines.indexOf('<!-- B.6.5 -->');
  assert.ok(at >= 0, 'repère <!-- B.6.5 --> absent');
  return lines.slice(at + 3, at + 9);
};
const digits = (row: string): string[] => row.match(/\d+/g) ?? [];

test('légal: paires FR/AR', () => {
  const h2 = (text: string): number => text.match(/^## /gm)?.length ?? 0;
  for (const name of ['inpdp-kit-organisation', 'contrat-sous-traitance']) {
    const fr = h2(legal(`${name}.md`));
    assert.ok(fr > 0, `${name}.md sans titre ##`);
    assert.equal(h2(legal(`${name}.ar.md`)), fr, `${name}.ar.md : nombre de titres ## différent`);
  }
});

test('légal: chiffres identiques', () => {
  const fr = legal('contrat-sous-traitance.md');
  const ar = legal('contrat-sous-traitance.ar.md');
  assert.deepEqual(b65Rows(fr), B65, 'contrat FR : tableau B.6.5 différent');
  assert.doesNotMatch(ar, /[٠-٩۰-۹]/, 'contrat AR : chiffres non latins');
  assert.deepEqual(b65Rows(ar).map(digits), B65.map(digits), 'contrat AR : chiffres de B.6.5 différents');
});

test('légal: effacement', () => {
  const text = legal('contrat-sous-traitance.md');
  assert.match(text, /36 jours/);
  assert.match(text, /attestation d'effacement/i);
});
