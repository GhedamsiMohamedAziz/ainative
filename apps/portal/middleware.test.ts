import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import middleware from './middleware.js';

const run = (path: string) => middleware(new NextRequest(`https://aziz.localhost${path}`));

test('langue manquante', async () => {
  const r = await run('/t/abc');
  assert.ok(r.status >= 300 && r.status < 400);
  assert.equal(new URL(r.headers.get('location')!).pathname, '/fr/t/abc');
  for (const p of ['/auth/login', '/bff/api/v1/me', '/ar/t/abc']) {
    const x = await run(p);
    assert.equal(x.headers.get('location'), null, p);
    assert.equal(x.headers.get('x-middleware-rewrite'), null, p);
  }
});
