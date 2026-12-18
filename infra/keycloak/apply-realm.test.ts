import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyRealm, type Options } from './apply-realm.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>;

const SECRETS = { adminPassword: 'adm-Zq81xLw', portalSecret: 'por-Hk27vNs', apiSecret: 'api-Pm55rTc' };

// Faux Keycloak : l'état du realm en mémoire, derrière un faux fetch qui imite l'API d'administration REST.
function fakeKeycloak() {
  let n = 0;
  const id = () => `id-${++n}`;
  const s = {
    realm: undefined as J | undefined,
    clients: [] as J[],
    users: [] as J[],
    flows: [] as J[],
    configs: {} as Record<string, J>,
    scopes: ['basic', 'acr', 'profile', 'email', 'roles', 'web-origins'].map((name) => ({ id: id(), name })),
    emails: [] as string[],
    calls: [] as string[],
  };
  const rmRoles = ['manage-users', 'view-users', 'query-users', 'manage-realm'].map((name) => ({ id: id(), name }));
  const createRealm = (rep: J) => {
    s.realm = { revokeRefreshToken: false, accessTokenLifespan: 300, attributes: {}, smtpServer: {}, browserFlow: 'browser', ...rep };
    s.clients.push({ id: id(), clientId: 'realm-management' });
  };
  const createClient = (rep: J) => {
    const c = {
      ...rep,
      id: id(),
      defaultClientScopes: rep.defaultClientScopes ?? ['basic', 'acr', 'profile', 'email', 'roles', 'web-origins'],
      protocolMappers: (rep.protocolMappers ?? []).map((m: J) => ({ ...m, id: id() })),
    };
    s.clients.push(c);
    if (rep.serviceAccountsEnabled) s.users.push({ id: id(), username: `service-account-${rep.clientId}`, sa: rep.clientId, roles: [] as string[] });
    return c;
  };
  const flow = (alias: string) => s.flows.find((f) => f.alias === alias)!;
  const flatten = (alias: string, level = 0): J[] =>
    flow(alias).executions.flatMap((e: J, index: number) => {
      const row: J = { id: e.id, level, index, requirement: e.requirement };
      if (e.subflow) return [{ ...row, displayName: e.subflow, authenticationFlow: true, flowId: flow(e.subflow).id }, ...flatten(e.subflow, level + 1)];
      return [{ ...row, displayName: e.providerId, providerId: e.providerId, ...(e.config ? { authenticationConfig: e.config } : {}) }];
    });
  const execution = (eid: string) => s.flows.flatMap((f) => f.executions).find((e: J) => e.id === eid);
  const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

  const fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    s.calls.push(`${method} ${url.pathname}`);
    if (url.pathname === '/realms/master/protocol/openid-connect/token') {
      const form = new URLSearchParams(String(init.body));
      return form.get('password') === SECRETS.adminPassword ? res(200, { access_token: 'jeton-admin' }) : res(401);
    }
    if (new Headers(init.headers).get('authorization') !== 'Bearer jeton-admin') return res(401);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const p = url.pathname.replace(/^\/admin\/realms/, '');
    const q = url.searchParams;
    let m: RegExpMatchArray | null;
    const route = (re: RegExp, meth: string) => method === meth && (m = p.match(re)) !== null;

    if (route(/^$/, 'POST')) return createRealm(body), res(201);
    if (!s.realm) return res(404);
    if (route(/^\/aziz$/, 'GET')) return res(200, s.realm);
    if (route(/^\/aziz$/, 'PUT')) {
      s.realm = { ...s.realm, ...body, attributes: { ...s.realm.attributes, ...body.attributes } };
      return res(204);
    }
    if (route(/^\/aziz\/clients$/, 'GET')) return res(200, s.clients.filter((c) => c.clientId === q.get('clientId')).map(({ roles: _, ...c }) => c));
    if (route(/^\/aziz\/clients$/, 'POST')) return createClient(body), res(201);
    if (route(/^\/aziz\/clients\/([^/]+)$/, 'PUT')) {
      const c = s.clients.find((x) => x.id === m![1])!;
      Object.assign(c, body, { id: c.id, protocolMappers: c.protocolMappers, defaultClientScopes: c.defaultClientScopes });
      return res(204);
    }
    if (route(/^\/aziz\/clients\/([^/]+)\/protocol-mappers\/models$/, 'POST')) {
      s.clients.find((x) => x.id === m![1])!.protocolMappers.push({ ...body, id: id() });
      return res(201);
    }
    if (route(/^\/aziz\/clients\/([^/]+)\/protocol-mappers\/models\/([^/]+)$/, 'PUT')) {
      const c = s.clients.find((x) => x.id === m![1])!;
      c.protocolMappers = c.protocolMappers.map((x: J) => (x.id === m![2] ? { ...body, id: x.id } : x));
      return res(204);
    }
    if (route(/^\/aziz\/client-scopes$/, 'GET')) return res(200, s.scopes);
    if (route(/^\/aziz\/clients\/([^/]+)\/default-client-scopes\/([^/]+)$/, 'PUT') || route(/^\/aziz\/clients\/([^/]+)\/default-client-scopes\/([^/]+)$/, 'DELETE')) {
      const c = s.clients.find((x) => x.id === m![1])!;
      const name = s.scopes.find((x) => x.id === m![2])!.name;
      c.defaultClientScopes = c.defaultClientScopes.filter((x: string) => x !== name);
      if (method === 'PUT') c.defaultClientScopes.push(name);
      return res(204);
    }
    if (route(/^\/aziz\/clients\/([^/]+)\/service-account-user$/, 'GET')) {
      const c = s.clients.find((x) => x.id === m![1])!;
      const { roles: _, sa: __, ...u } = s.users.find((x) => x.sa === c.clientId)!;
      return res(200, u);
    }
    if (route(/^\/aziz\/clients\/([^/]+)\/roles\/([^/]+)$/, 'GET')) return res(200, rmRoles.find((r) => r.name === m![2]));
    const rm = /^\/aziz\/users\/([^/]+)\/role-mappings\/clients\/([^/]+)$/;
    if (route(rm, 'GET')) return res(200, rmRoles.filter((r) => s.users.find((u) => u.id === m![1])!.roles.includes(r.name)));
    if (route(rm, 'POST') || route(rm, 'DELETE')) {
      const u = s.users.find((x) => x.id === m![1])!;
      const names = (body as J[]).map((r) => r.name);
      u.roles = u.roles.filter((r: string) => !names.includes(r));
      if (method === 'POST') u.roles.push(...names);
      return res(204);
    }
    if (route(/^\/aziz\/authentication\/flows$/, 'GET')) return res(200, s.flows.filter((f) => f.topLevel).map(({ executions: _, ...f }) => f));
    if (route(/^\/aziz\/authentication\/flows$/, 'POST')) return s.flows.push({ ...body, id: id(), executions: [] }), res(201);
    if (route(/^\/aziz\/authentication\/flows\/([^/]+)\/executions\/execution$/, 'POST')) {
      flow(m![1]!).executions.push({ id: id(), providerId: body.provider, requirement: 'DISABLED' });
      return res(201);
    }
    if (route(/^\/aziz\/authentication\/flows\/([^/]+)\/executions\/flow$/, 'POST')) {
      s.flows.push({ id: id(), alias: body.alias, topLevel: false, executions: [] });
      flow(m![1]!).executions.push({ id: id(), subflow: body.alias, requirement: 'DISABLED' });
      return res(201);
    }
    if (route(/^\/aziz\/authentication\/flows\/([^/]+)\/executions$/, 'GET')) return res(200, flatten(m![1]!));
    if (route(/^\/aziz\/authentication\/flows\/([^/]+)\/executions$/, 'PUT')) return (execution(body.id).requirement = body.requirement), res(202);
    if (route(/^\/aziz\/authentication\/executions\/([^/]+)\/config$/, 'POST')) {
      const cid = id();
      s.configs[cid] = body;
      execution(m![1]!).config = cid;
      return res(201);
    }
    if (route(/^\/aziz\/users$/, 'GET')) return res(200, s.users.filter((u) => !u.sa && u.email === q.get('email')));
    if (route(/^\/aziz\/users$/, 'POST')) return s.users.push({ ...body, id: id() }), res(201);
    if (route(/^\/aziz\/users\/([^/]+)\/execute-actions-email$/, 'PUT')) return s.emails.push(m![1]!), res(204);
    throw new Error(`faux Keycloak : route inconnue ${method} ${p}`);
  };
  return { s, fetch: fetch as typeof globalThis.fetch, createRealm, createClient };
}

const options = (kc: ReturnType<typeof fakeKeycloak>, log: string[] = []): Options => ({
  url: 'https://id.aziz.localhost',
  ...SECRETS,
  cellHost: 'aziz.localhost',
  smtp: { host: 'smtp', port: 1025, from: 'no-reply@aziz.localhost' },
  extensionIds: ['abcdefghijklmnop'],
  operatorEmail: 'exploitant@aziz.localhost',
  fetch: kc.fetch,
  log: (l) => log.push(l),
});
const writes = (kc: ReturnType<typeof fakeKeycloak>) => kc.s.calls.filter((c) => !c.startsWith('GET') && c.includes('/admin/'));
const client = (kc: ReturnType<typeof fakeKeycloak>, clientId: string) => kc.s.clients.find((c) => c.clientId === clientId)!;
const emptyRealm = (kc: ReturnType<typeof fakeKeycloak>) =>
  kc.createRealm(JSON.parse(readFileSync(new URL('./realm-aziz.json', import.meta.url), 'utf8')));

test('premier passage crée', async () => {
  const kc = fakeKeycloak();
  emptyRealm(kc);
  await applyRealm(options(kc));
  for (const id of ['portal', 'extension', 'api', 'opencloud']) assert.ok(client(kc, id), id);
  for (const id of ['portal', 'extension']) {
    const aud = client(kc, id).protocolMappers.find((x: J) => x.protocolMapper === 'oidc-audience-mapper');
    assert.equal(aud?.config['included.client.audience'], 'api', id);
    assert.equal(aud?.config['access.token.claim'], 'true', id);
  }
  // aucune revendication de rôle : la portée roles n'est sur aucun client
  for (const c of kc.s.clients.filter((x) => x.defaultClientScopes)) assert.ok(!c.defaultClientScopes.includes('roles'), c.clientId);
  assert.deepEqual(JSON.parse(kc.s.realm!.attributes['acr.loa.map']), { mfa: 2 });
  assert.equal(kc.s.realm!.browserFlow, 'navigateur-aziz');
  const level2 = kc.s.flows.find((f) => f.alias === 'aziz-niveau-2')!;
  assert.deepEqual(level2.executions.map((e: J) => [e.providerId, e.requirement]), [['conditional-level-of-authentication', 'REQUIRED'], ['auth-otp-form', 'REQUIRED']]);
  assert.equal(kc.s.configs[level2.executions[0].config]!.config['loa-condition-level'], '2');
  assert.deepEqual(kc.s.realm!.smtpServer, { host: 'smtp', port: '1025', from: 'no-reply@aziz.localhost' });
  const op = kc.s.users.find((u) => u.email === 'exploitant@aziz.localhost');
  assert.deepEqual(kc.s.emails, [op?.id]);
  assert.ok(op);
});

test("second passage n'écrit rien", async () => {
  // realm déjà importé, puis Keycloak entièrement vide
  for (const start of [emptyRealm, () => {}]) {
    const kc = fakeKeycloak();
    start(kc);
    await applyRealm(options(kc));
    assert.ok(kc.s.realm);
    kc.s.calls.length = 0;
    const log: string[] = [];
    assert.equal(await applyRealm(options(kc, log)), 0);
    assert.deepEqual(writes(kc), []);
    assert.ok(log.includes('0 changement'));
  }
});

test('réglages imposés', async () => {
  const kc = fakeKeycloak();
  emptyRealm(kc);
  // état dérivé à corriger : rafraîchissement révoqué, durée longue, compte de service trop puissant, portée roles
  Object.assign(kc.s.realm!, { revokeRefreshToken: true, accessTokenLifespan: 3600 });
  kc.createClient({ clientId: 'api', publicClient: false, serviceAccountsEnabled: true, secret: 'ancien' });
  kc.s.users.find((u) => u.sa === 'api')!.roles.push('manage-realm', 'view-users');
  await applyRealm(options(kc));
  assert.equal(kc.s.realm!.revokeRefreshToken, false);
  assert.equal(kc.s.realm!.accessTokenLifespan, 300);
  const portal = client(kc, 'portal');
  assert.equal(portal.publicClient, false);
  assert.equal(portal.secret, SECRETS.portalSecret);
  assert.deepEqual(portal.redirectUris, ['https://aziz.localhost/auth/callback']);
  const ext = client(kc, 'extension');
  assert.equal(ext.publicClient, true);
  assert.equal(ext.attributes['pkce.code.challenge.method'], 'S256');
  assert.deepEqual(ext.redirectUris, ['https://abcdefghijklmnop.chromiumapp.org/*']);
  const api = client(kc, 'api');
  assert.equal(api.secret, SECRETS.apiSecret);
  assert.ok(!api.defaultClientScopes.includes('roles'));
  assert.deepEqual(kc.s.users.find((u) => u.sa === 'api')!.roles.sort(), ['manage-users', 'view-users']);
});

test('aucun secret dans les journaux', async () => {
  const kc = fakeKeycloak();
  const log: string[] = [];
  await applyRealm(options(kc, log));
  await applyRealm(options(kc, log));
  const out = log.join('\n');
  assert.ok(out.length > 0);
  for (const v of Object.values(SECRETS)) assert.ok(!out.includes(v));
  assert.ok(!out.includes('jeton-admin'));
  // l'identifiant de l'exploitant est relu et affiché pour migrate
  const op = kc.s.users.find((u) => u.email === 'exploitant@aziz.localhost')!;
  assert.ok(log.includes(`AZIZ_AUTH_BOOTSTRAP_OPERATOR=${op.id}:exploitant@aziz.localhost`));
});
