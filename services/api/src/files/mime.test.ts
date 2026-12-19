import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOfName } from './mime.js';

test('types gérés', () => {
  assert.equal(kindOfName('Facture.PDF')?.ext, 'pdf');
  assert.equal(kindOfName('a.xlsx')?.sheet, true);
  assert.equal(kindOfName('a.ods')?.sheet, false);
  assert.equal(kindOfName('photo.png'), null);
  assert.equal(kindOfName('archive.tar.gz'), null);
});
