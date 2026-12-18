import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../../../', import.meta.url);
const read = (name: string): string => readFileSync(new URL(`docs/adr/${name}.md`, root), 'utf8');

// ADR de P5-T009 ; p5-01 et p5-02 attendent le choix humain de P5-T013.
const adrs = [
  'p5-01-hebergeur', 'p5-02-materiel-ia', 'p5-03-stockage-objet', 'p5-04-entree-haproxy',
  'p5-05-espaces-de-noms', 'p5-06-sauvegarde-par-tirage', 'p5-07-manifestes-editeur', 'p5-08-cellule-egale-grappe',
];
const proposed = new Set(['p5-01-hebergeur', 'p5-02-materiel-ia']);

test('adr: sections', () => {
  for (const name of adrs) {
    const md = read(name);
    for (const title of ['Contexte', 'Décision', 'Conséquences', 'Repli', 'À confirmer']) {
      assert.match(md, new RegExp(`^## ${title}$`, 'm'), `${name} : section « ${title} » absente`);
    }
  }
});

test('adr: statut', () => {
  for (const name of adrs) {
    const expected = proposed.has(name) ? 'proposé' : 'accepté';
    assert.match(read(name), new RegExp(`^Statut : ${expected}$`, 'm'), `${name} : statut ${expected} attendu`);
  }
});
