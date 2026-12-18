import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toIdent } from './identifiers.js';

test('toIdent ramène un libellé à un identifiant SQL', () => {
  assert.equal(toIdent('Montant / HT', 'col_1'), 'montant_ht');
  assert.equal(toIdent('N° de facture', 'col_1'), 'n_de_facture');
  assert.equal(toIdent('2019', 'col_1'), 'c_2019');
  assert.equal(toIdent('الحرفاء', 'col_3'), 'col_3');
  const long = toIdent('a'.repeat(100), 'col_1');
  assert.equal(long.length, 63);
  for (const s of ['Montant / HT', 'É'.repeat(70), "x'); DROP TABLE clients; --", '9'.repeat(80)]) {
    assert.match(toIdent(s, 'col_1'), /^[a-z][a-z0-9_]{0,62}$/);
  }
});
