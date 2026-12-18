import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ajv } from 'ajv';
import { MIGRATION_PLAN_SCHEMA, PLAN_SUGGESTION_SCHEMA } from './migration-plan.js';
import { DATA_SCHEMA } from './data.js';

// Tout nœud `type: 'object'` porte `additionalProperties: false`, sauf Pk et Values (fermés par `propertyNames`).
function openObjects(node: unknown, path: string, out: string[]): string[] {
  if (Array.isArray(node)) { node.forEach((n, i) => openObjects(n, `${path}/${i}`, out)); return out; }
  if (node === null || typeof node !== 'object') return out;
  const n = node as Record<string, unknown>;
  const isObject = n.type === 'object' || (Array.isArray(n.type) && n.type.includes('object'));
  if (isObject && n.additionalProperties !== false && !/\/(Pk|Values)$/.test(path)) out.push(path);
  for (const [k, v] of Object.entries(n)) openObjects(v, `${path}/${k}`, out);
  return out;
}

test('schemas: additionalProperties false partout', () => {
  assert.deepEqual(openObjects(MIGRATION_PLAN_SCHEMA, '', []), []);
  assert.deepEqual(openObjects(PLAN_SUGGESTION_SCHEMA, '', []), []);
  assert.deepEqual(openObjects(DATA_SCHEMA, '', []), []);
  const pk = DATA_SCHEMA.$defs.Pk, values = DATA_SCHEMA.$defs.Values;
  assert.ok(pk.propertyNames && values.propertyNames);
  // Les trois schémas compilent en mode strict, et un plan minimal passe.
  const ajv = new Ajv({ strict: true, allowUnionTypes: true, formats: { uuid: /^[0-9a-f-]{36}$/ } });
  ajv.addSchema(DATA_SCHEMA);
  const plan = ajv.compile(MIGRATION_PLAN_SCHEMA);
  ajv.compile(PLAN_SUGGESTION_SCHEMA);
  const ok = { version: 2, sources: [], entities: [], splits: [], controlTotals: [], questions: [], tables: [{
    name: 'factures_vente', label: { fr: 'Factures' }, primaryKey: { kind: 'generated' }, uniques: [], checks: [], foreignKeys: [],
    columns: [{ name: 'numero', label: {}, type: 'text', nullable: false }] }] };
  assert.ok(plan(ok), JSON.stringify(plan.errors));
  assert.equal(plan({ ...ok, extra: 1 }), false);
  assert.equal(plan({ ...ok, tables: Array.from({ length: 51 }, () => ok.tables[0]) }), false);
});

test('schemas: listes fermées', () => {
  const d = MIGRATION_PLAN_SCHEMA.$defs;
  assert.equal(new Set(d.TransformName.enum).size, 12);
  assert.equal(new Set(d.PgType.enum).size, 7);
  assert.equal(new Set(d.LineageReason.enum).size, 21);
  assert.equal(new Set(d.PlanQuestion.properties.kind.enum).size, 7);
  const ops = PLAN_SUGGESTION_SCHEMA.properties.operations.items.oneOf.map((b) => b.properties.op.const);
  assert.equal(new Set(ops).size, 10);
  // Les variantes de TransformCall couvrent exactement le catalogue.
  const names = d.TransformCall.oneOf.flatMap((b) => {
    const name = b.properties.name as { const?: string; enum?: readonly string[] };
    return name.enum ?? [name.const];
  });
  assert.deepEqual([...names].sort(), [...d.TransformName.enum].sort());
});
