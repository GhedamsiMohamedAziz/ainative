import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AzizError, defs } from '@aziz/shared';
import type { ApiModule } from './modules.js';
import { modules } from './modules.js';
import { currentContext } from './platform/auth/context.js';
import { routeCatalog } from './web.js';
import { buildTestApp } from '../test/helpers/app.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Module d'essai : routes qui lèvent, valident ou rendent le contexte.
const probe: ApiModule = {
  name: 'probe',
  routes: async (app) => {
    const right = 'authenticated' as const;
    app.get('/api/v1/probe/:id', { config: { right } }, async () => ({ requestId: currentContext()?.requestId }));
    app.get('/api/v1/conflict', { config: { right } }, async () => { throw new AzizError('conflict.duplicate'); });
    app.get('/api/v1/boom', { config: { right } }, async () => { throw new Error('secret-123'); });
    app.post('/api/v1/echo', { config: { right } }, async () => ({ ok: true }));
    app.post('/api/v1/validate', {
      config: { right },
      schema: { body: { type: 'object', additionalProperties: false, required: ['email'],
        properties: { email: defs.email, at: defs.isoDate } } },
    }, async () => ({ ok: true }));
  },
};
const withProbe = () => buildTestApp({ modules: [...modules, probe] });

test('healthz', async () => {
  const { app, logs } = await buildTestApp();
  const res = await app.inject({ method: 'GET', url: '/healthz' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { status: 'ok' });
  assert.deepEqual(logs, []);
  assert.ok(routeCatalog(app).some((r) => r.url === '/healthz' && r.right === 'none'));
  await app.close();
});

test('requestId repris ou créé', async () => {
  const { app } = await withProbe();
  const id = '0193f2a1-7c3e-7b1a-9f0e-2d4c6a8b0c11';
  const kept = await app.inject({ method: 'GET', url: '/api/v1/probe/1', headers: { 'x-request-id': id } });
  assert.equal(kept.headers['x-request-id'], id);
  assert.equal(kept.json().requestId, id);
  assert.equal(kept.headers['cache-control'], 'no-store');
  const fresh = await app.inject({ method: 'GET', url: '/api/v1/probe/1', headers: { 'x-request-id': 'abc' } });
  assert.match(String(fresh.headers['x-request-id']), UUID);
  assert.equal(fresh.json().requestId, fresh.headers['x-request-id']);
  assert.equal(fresh.headers['cache-control'], 'no-store');
  await app.close();
});

test('erreur typée', async () => {
  const { app } = await withProbe();
  const res = await app.inject({ method: 'GET', url: '/api/v1/conflict' });
  assert.equal(res.statusCode, 409);
  assert.deepEqual(res.json(), { code: 'conflict.duplicate', messageKey: 'errors.conflict.duplicate', retryable: false });
  await app.close();
});

test('erreur inconnue', async () => {
  const { app, logs } = await withProbe();
  const res = await app.inject({ method: 'GET', url: '/api/v1/boom' });
  assert.equal(res.statusCode, 500);
  const body = res.json();
  assert.equal(body.code, 'internal');
  assert.equal(body.details.requestId, res.headers['x-request-id']);
  assert.ok(!res.body.includes('secret-123'));
  const journal = JSON.stringify(logs);
  assert.ok(!journal.includes('secret-123'));
  assert.ok(logs.some((l) => typeof l.stack === 'string' && l.requestId === body.details.requestId));
  await app.close();
});

test('corps trop gros', async () => {
  const { app } = await withProbe();
  const res = await app.inject({ method: 'POST', url: '/api/v1/echo', headers: { 'content-type': 'application/json' },
    payload: `"${'a'.repeat(1_048_575)}"` });
  assert.equal(res.statusCode, 413);
  assert.equal(res.json().code, 'source.too_large');
  assert.equal(res.json().details.limitBytes, 1_048_576);
  await app.close();
});

test('route inconnue', async () => {
  const { app } = await buildTestApp();
  const res = await app.inject({ method: 'GET', url: '/api/v1/nope' });
  assert.equal(res.statusCode, 404);
  assert.equal(res.json().code, 'not_found');
  await app.close();
});

test('route sans droit déclaré', async () => {
  const bad: ApiModule = { name: 'bad', routes: async (app) => { app.get('/api/v1/bad', async () => ({})); } };
  await assert.rejects(buildTestApp({ modules: [bad] }), /\/api\/v1\/bad/);
});

test('validation', async () => {
  const { app } = await withProbe();
  const post = (payload: object) => app.inject({ method: 'POST', url: '/api/v1/validate', payload });
  const email = await post({ email: 'x' });
  assert.equal(email.statusCode, 400);
  assert.equal(email.json().code, 'validation.invalid');
  assert.equal(email.json().details.path, '/email');
  const date = await post({ email: 'a@b.fr', at: 'hier' });
  assert.equal(date.json().details.path, '/at');
  const extra = await post({ email: 'a@b.fr', other: 1 });
  assert.equal(extra.statusCode, 400);
  assert.equal(extra.json().details.path, '/other');
  assert.equal((await post({ email: 'a@b.fr', at: '2027-03-02T07:15:00.000Z' })).statusCode, 200);
  await app.close();
});

test('journal sans contenu', async () => {
  const { app, logs } = await withProbe();
  await app.inject({ method: 'GET', url: '/api/v1/probe/zzqq', headers: { authorization: 'Bearer tok-secret' } });
  const lines = logs.filter((l) => 'route' in l);
  assert.equal(lines.length, 1);
  const line = lines[0]!;
  // level et time : enveloppe de chaque ligne du journal, pas un champ de la requête.
  const keys = Object.keys(line).filter((k) => k !== 'level' && k !== 'time').sort();
  assert.deepEqual(keys, ['method', 'ms', 'requestId', 'route', 'status', 'subjectKind', 'tenantId', 'via']);
  assert.equal(line.route, '/api/v1/probe/:id');
  assert.equal(line.status, 200);
  const journal = JSON.stringify(logs);
  assert.ok(!journal.includes('tok-secret') && !journal.includes('zzqq'));
  await app.close();
});
