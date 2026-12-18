import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ajv } from 'ajv';
import { DATA_SCHEMA } from './data.js';

test('aziz:data: motifs', () => {
  // strictRequired coupé : `not: { required: [...] }` de RowOp (B.0.3, recopié tel quel) cite un champ défini au niveau parent.
  const ajv = new Ajv({ strict: true, strictRequired: false, allowUnionTypes: true, formats: { uuid: /^[0-9a-f-]{36}$/ } });
  ajv.addSchema(DATA_SCHEMA);
  const check = (def: string, v: unknown) => ajv.validate({ $ref: `aziz:data#/$defs/${def}` }, v);
  assert.ok(check('TableName', 'factures_vente'));
  for (const bad of ['Factures', '1abc', 'a'.repeat(64)]) assert.equal(check('TableName', bad), false, bad);
  assert.ok(check('TableName', 'a'.repeat(63)));
  assert.ok(check('IdemKey', 'abcdefgh'));
  assert.equal(check('IdemKey', 'abcdefg'), false);
  assert.equal(check('IdemKey', 'abcd efgh'), false);
  assert.ok(check('Digest', 'a'.repeat(64)));
  for (const bad of ['A'.repeat(64), 'a'.repeat(63), 'g'.repeat(64)]) assert.equal(check('Digest', bad), false, bad);
  assert.ok(check('RowOp', { op: 'insert', values: { numero: 'F-1' } }));
  assert.equal(check('RowOp', { op: 'insert', values: { numero: 'F-1' }, expectedVersion: '1' }), false);
  assert.equal(check('RowOp', { op: 'delete', pk: { id: 1 }, values: { a: 1 } }), false);
  assert.equal(check('Pk', { Id: 1 }), false);
});
