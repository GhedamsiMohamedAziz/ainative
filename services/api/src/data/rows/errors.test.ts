import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AzizError, toApiError } from '@aziz/shared';
import { rowErrorOf, translateSqlError } from './errors.js';

const SECRET = 'Key (matricule_fiscal)=(1234567A) already exists';
const pgErr = (code: string, column?: string): Error =>
  Object.assign(new Error(`duplicate key value violates unique constraint ${SECRET}`), { code, column, detail: SECRET });

test('errors: SQLSTATE', () => {
  const cases: [string, string, string][] = [
    ['23505', 'data.constraint', 'unique'], ['23503', 'data.constraint', 'foreign_key'],
    ['23502', 'data.constraint', 'not_null'], ['23514', 'data.constraint', 'check'],
    ['22007', 'data.constraint', 'type'], ['22P02', 'data.constraint', 'type'],
    ['42501', 'data.query_rejected', 'permission'], ['25006', 'data.query_rejected', 'not_select'],
    ['42P01', 'data.query_rejected', 'forbidden_object'], ['3F000', 'data.query_rejected', 'forbidden_object'],
    ['42883', 'data.query_rejected', 'forbidden_object'], ['42601', 'data.query_rejected', 'syntax'],
  ];
  for (const [state, code, reason] of cases) {
    const e = translateSqlError(pgErr(state));
    assert.ok(e instanceof AzizError, state);
    assert.equal(e.code, code, state);
    assert.deepEqual(e.fields.details, { reason }, state);
  }
  const timeout = translateSqlError(pgErr('57014'));
  assert.ok(timeout instanceof AzizError);
  assert.equal(timeout.code, 'data.query_timeout');

  // column vient du champ du pilote, jamais du message.
  const nn = translateSqlError(pgErr('23502', 'raison_sociale'));
  assert.ok(nn instanceof AzizError);
  assert.deepEqual(nn.fields.details, { reason: 'not_null', column: 'raison_sociale' });
  assert.deepEqual(rowErrorOf(pgErr('23505', 'matricule_fiscal'), 3),
    { index: 3, code: 'data.constraint', column: 'matricule_fiscal', messageKey: 'errors.data.constraint.unique' });
  assert.deepEqual(rowErrorOf(pgErr('22007'), 0), { index: 0, code: 'data.constraint', messageKey: 'errors.data.constraint.type' });
  assert.equal(rowErrorOf(pgErr('42501'), 0), null);
  assert.equal(rowErrorOf(new Error('x'), 0), null);

  // Inconnu : rendu tel quel (toApiError le cache en internal).
  const unknown = pgErr('XX000');
  assert.equal(translateSqlError(unknown), unknown);

  // Le message de PostgreSQL n'apparaît dans aucun champ rendu.
  for (const state of ['23505', '23502', '22007', '42501', '25006', '57014', 'XX000']) {
    const out = JSON.stringify([toApiError(translateSqlError(pgErr(state, 'c'))), rowErrorOf(pgErr(state, 'c'), 0)]);
    assert.ok(!out.includes('duplicate') && !out.includes('1234567A'), state);
  }
});
