import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

const eslint = new ESLint({ cwd: new URL('..', import.meta.url).pathname });

async function messages(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages ?? [];
}

test('pg interdit hors de platform/db et platform/auth', async () => {
  const code = "import pg from 'pg';\nexport const x: unknown = pg;\n";
  const hors = await messages(code, 'services/api/src/files/x.ts');
  assert.equal(hors.length, 1);
  assert.equal(hors[0]?.ruleId, 'no-restricted-imports');
  assert.equal((await messages(code, 'services/api/src/platform/db/pool.ts')).length, 0);
  assert.equal((await messages(code, 'services/api/src/platform/auth/x.ts')).length, 0);
});

test('tx.ts interdit hors de platform/db', async () => {
  const code = "import { begin } from '../db/tx.js';\nexport const b: unknown = begin;\n";
  const hors = await messages(code, 'services/api/src/platform/runs/x.ts');
  assert.equal(hors.length, 1);
  assert.equal(hors[0]?.ruleId, 'no-restricted-imports');
  assert.equal((await messages("import { begin } from './tx.js';\nexport const b: unknown = begin;\n", 'services/api/src/platform/db/x.ts')).length, 0);
});

test('setInterval et console.log interdits dans services/api/src', async () => {
  const minuterie = 'setInterval(() => {}, 1000);\n';
  const journal = "console.log('x');\n";
  assert.equal((await messages(minuterie, 'services/api/src/x.ts')).length, 1);
  assert.equal((await messages(journal, 'services/api/src/x.ts')).length, 1);
  assert.equal((await messages(minuterie, 'apps/portal/lib/x.ts')).length, 0);
  assert.equal((await messages(journal, 'apps/portal/lib/x.ts')).length, 0);
});
