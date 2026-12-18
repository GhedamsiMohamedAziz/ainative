import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AzizError } from '@aziz/shared';
import type { AgentId, PlanId, SourceId, TenantId } from '@aziz/shared';
import { agentRoleName, assertIdent, rawTableName, schemaNames, tryPrefix } from './schema.js';

test('schemaNames et assertIdent', () => {
  const n = schemaNames('0193e2a4-7c10-7a3e-9b1f-3d2c5a8e4f10' as TenantId);
  const t = 't_0193e2a47c107a3e9b1f3d2c5a8e4f10';
  assert.deepEqual(n, {
    hex: '0193e2a47c107a3e9b1f3d2c5a8e4f10', data: t, raw: `${t}_raw`, try: `${t}_try`, arch: `${t}_arch`,
    mig: `${t}_mig`, ro: `${t}_ro`, roAdmin: `${t}_ro_admin`,
  });
  assert.equal(tryPrefix('0193e2c1-0a11-7b6c-9d2e-1f3a5c7e9b0d' as PlanId), 'p1f3a5c7e9b0d_');
  assert.equal(rawTableName('0193e2b0-1f4a-7d21-8c3e-5b6a7c8d9e0f' as SourceId), 's_0193e2b01f4a7d218c3e5b6a7c8d9e0f');
  assert.equal(agentRoleName('0193e2b0-1f4a-7d21-8c3e-5b6a7c8d9e0f' as AgentId), 'a_0193e2b01f4a7d218c3e5b6a7c8d9e0f_ro');
  assert.throws(() => schemaNames('acme' as TenantId), TypeError);

  // assertIdent
  assert.equal(assertIdent('factures_vente'), 'factures_vente');
  assert.equal(assertIdent('a'.repeat(63)), 'a'.repeat(63));
  for (const bad of ['Factures', 'pg_class', 'aziz_tf_x', '1a', 'a"b', 'a'.repeat(64), '', '_a', 'a b', 'é']) {
    assert.throws(() => assertIdent(bad), (e: unknown) => e instanceof AzizError && e.code === 'validation.invalid', bad);
  }
});
