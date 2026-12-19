import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AzizError, type TenantId } from '@aziz/shared';
import { kcCreateLdapComponent, kcReadSyncStatus, kcRemoveComponent, kcTestLdap, type KcOptions } from './keycloak-admin.js';

const SECRET = 'secret-du-client-directory-admin-0123456789';
const BIND = 'mot-de-passe-de-liaison-ldap';
const TENANT = '0193f6e2-7c1a-7b3e-9d4f-1a2b3c4d5e6f' as TenantId;
const NAME = 'ldap-t_0193f6e27c1a7b3e9d4f1a2b3c4d5e6f';
const FED = {
  url: 'ldaps://annuaire.societe-pilote.tn:636',
  baseDn: 'ou=people,dc=societe-pilote,dc=tn',
  bindDn: 'cn=aziz,ou=services,dc=societe-pilote,dc=tn',
  emailDomains: ['societe-pilote.tn', 'filiale-pilote.tn'],
};

type Comp = { id: string; name: string; providerId: string; providerType: string; config: Record<string, string[]> };
type Call = { method: string; path: string; auth?: string; body: string };

// Faux Keycloak d'administration (doublure en processus, 127.0.0.1) : jeton, composants, essai de liaison.
async function fakeKeycloak(o: { ldapError?: string } = {}) {
  const calls: Call[] = [];
  const comps = new Map<string, Comp>();
  const sockets = new Set<Socket>();
  let n = 0;
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c.toString(); });
    req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://kc');
      calls.push({ method: req.method ?? '', path: u.pathname, auth: req.headers.authorization, body });
      const json = (status: number, v?: unknown, h: Record<string, string> = {}) => {
        res.writeHead(status, { 'content-type': 'application/json', ...h }).end(v === undefined ? undefined : JSON.stringify(v));
      };
      if (u.pathname === '/realms/aziz/protocol/openid-connect/token' && req.method === 'POST') {
        const p = new URLSearchParams(body);
        if (p.get('grant_type') === 'client_credentials' && p.get('client_id') === 'directory-admin' && p.get('client_secret') === SECRET) {
          return json(200, { access_token: 'jeton-de-service', expires_in: 60, token_type: 'Bearer' });
        }
        return json(401, { error: 'unauthorized_client' });
      }
      if (req.headers.authorization !== 'Bearer jeton-de-service') return json(401);
      const base = '/admin/realms/aziz/components';
      if (u.pathname === base && req.method === 'GET') {
        const name = u.searchParams.get('name');
        return json(200, [...comps.values()].filter((c) => name === null || c.name === name)
          .map((c) => ({ ...c, config: { ...c.config, bindCredential: ['**********'] } })));
      }
      if (u.pathname === base && req.method === 'POST') {
        const c = JSON.parse(body) as Comp;
        const id = `c-${++n}`;
        comps.set(id, { ...c, id });
        return json(201, undefined, { location: `http://kc${base}/${id}` });
      }
      if (u.pathname.startsWith(`${base}/`)) {
        const id = u.pathname.slice(base.length + 1);
        const c = comps.get(id);
        if (!c) return json(404, { error: 'Could not find component' });
        if (req.method === 'GET') return json(200, { ...c, config: { ...c.config, bindCredential: ['**********'] } });
        if (req.method === 'DELETE') { comps.delete(id); return json(204); }
      }
      if (u.pathname === '/admin/realms/aziz/testLDAPConnection' && req.method === 'POST') {
        if (o.ldapError) return json(400, { errorMessage: o.ldapError });
        return json(204);
      }
      return json(404);
    });
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    calls,
    comps,
    close: () => new Promise<void>((r) => { for (const s of sockets) s.destroy(); server.close(() => r()); }),
  };
}

function secretFile(): { path: string; dispose: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'kc-admin-'));
  const path = join(dir, 'secret');
  writeFileSync(path, `${SECRET}\n`);
  return { path, dispose: () => rmSync(dir, { recursive: true, force: true }) };
}

function opts(baseUrl: string, clientSecretFile: string): KcOptions {
  return { baseUrl, realm: 'aziz', clientId: 'directory-admin', clientSecretFile, syncMinutes: 60, timeoutMs: 2000 };
}

const isCode = (code: string) => (e: unknown) => (e as { code?: unknown }).code === code;

test('composant en lecture seule', async () => {
  const kc = await fakeKeycloak();
  const s = secretFile();
  try {
    const id = await kcCreateLdapComponent(TENANT, FED, BIND, opts(kc.baseUrl, s.path));
    const post = kc.calls.find((c) => c.method === 'POST' && c.path.endsWith('/components'));
    assert.ok(post);
    const sent = JSON.parse(post.body) as Comp;
    assert.equal(id, 'c-1');
    assert.equal(sent.name, NAME);
    assert.equal(sent.providerId, 'ldap');
    assert.equal(sent.providerType, 'org.keycloak.storage.UserStorageProvider');
    const cfg = sent.config;
    assert.deepEqual(cfg.editMode, ['READ_ONLY']);
    assert.match(cfg.connectionUrl?.[0] ?? '', /^ldaps:\/\//);
    assert.deepEqual(cfg.syncRegistrations, ['false']);
    assert.deepEqual(cfg.customUserSearchFilter, ['(|(mail=*@societe-pilote.tn)(mail=*@filiale-pilote.tn))']);
    assert.deepEqual(cfg.fullSyncPeriod, ['3600']);
    assert.deepEqual(cfg.usersDn, [FED.baseDn]);
    assert.deepEqual(cfg.bindDn, [FED.bindDn]);
    assert.deepEqual(cfg.bindCredential, [BIND]);
    // Aucune synchronisation de groupe : le composant seul, sans fournisseur de groupes.
    assert.equal(kc.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/components')).length, 1);
    assert.ok(!JSON.stringify(sent).includes('group-ldap-mapper'));

    // RFC 4515 : `*`, `(`, `)`, `\` d'un domaine sont échappés.
    const other = '0193f6e2-7c1a-7b3e-9d4f-000000000002' as TenantId;
    await kcCreateLdapComponent(other, { ...FED, emailDomains: ['a*b)(uid=\\x.tn'] }, BIND, opts(kc.baseUrl, s.path));
    const second = JSON.parse(kc.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/components'))[1]!.body) as Comp;
    assert.deepEqual(second.config.customUserSearchFilter, ['(|(mail=*@a\\2ab\\29\\28uid=\\5cx.tn))']);

    // LDAPS seulement.
    await assert.rejects(kcCreateLdapComponent(other, { ...FED, url: 'ldap://annuaire:389' }, BIND, opts(kc.baseUrl, s.path)),
      isCode('validation.invalid'));
  } finally {
    s.dispose();
    await kc.close();
  }
});

test('nom par organisation', async () => {
  const kc = await fakeKeycloak();
  const s = secretFile();
  try {
    const a = await kcCreateLdapComponent(TENANT, FED, BIND, opts(kc.baseUrl, s.path));
    const b = await kcCreateLdapComponent(TENANT, FED, BIND, opts(kc.baseUrl, s.path));
    assert.equal(a, b);
    assert.equal(kc.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/components')).length, 1);
    assert.equal(kc.comps.size, 1);
    // Retrait idempotent : le second appel trouve 404 et ne lève pas.
    await kcRemoveComponent(a, opts(kc.baseUrl, s.path));
    await kcRemoveComponent(a, opts(kc.baseUrl, s.path));
    assert.equal(kc.comps.size, 0);
    assert.equal(kc.calls.filter((c) => c.method === 'DELETE').length, 2);
  } finally {
    s.dispose();
    await kc.close();
  }
});

test('jeton de service', async () => {
  const kc = await fakeKeycloak({ ldapError: 'AuthenticationFailure' });
  const s = secretFile();
  const written: string[] = [];
  const orig = { out: process.stdout.write, err: process.stderr.write };
  const METHODS = ['log', 'error', 'warn', 'info', 'debug'] as const;
  const origConsole = METHODS.map((k) => console[k]);
  // Tout ce qui sort est noté puis transmis : le rapporteur de node:test écrit lui aussi sur stdout.
  const note = (a: unknown[]) => { written.push(a.map((x) => (x instanceof Uint8Array ? Buffer.from(x).toString() : String(x))).join(' ')); };
  process.stdout.write = ((...a: unknown[]) => { note(a); return (orig.out as (...x: unknown[]) => boolean).apply(process.stdout, a); }) as typeof process.stdout.write;
  process.stderr.write = ((...a: unknown[]) => { note(a); return (orig.err as (...x: unknown[]) => boolean).apply(process.stderr, a); }) as typeof process.stderr.write;
  for (const k of METHODS) console[k] = (...a: unknown[]) => { note(a); };
  const errors: unknown[] = [];
  try {
    const o = opts(kc.baseUrl, s.path);
    await kcCreateLdapComponent(TENANT, FED, BIND, o);
    await kcTestLdap(TENANT, o).catch((e: unknown) => errors.push(e));
    await kcReadSyncStatus('c-1', o);
    await kcCreateLdapComponent(TENANT, FED, BIND, { ...o, clientSecretFile: join(s.path, 'absent') }).catch((e: unknown) => errors.push(e));
  } finally {
    Object.assign(process.stdout, { write: orig.out });
    Object.assign(process.stderr, { write: orig.err });
    METHODS.forEach((k, i) => { console[k] = origConsole[i]!; });
    s.dispose();
    await kc.close();
  }
  const tokens = kc.calls.filter((c) => c.path === '/realms/aziz/protocol/openid-connect/token');
  assert.ok(tokens.length >= 1);
  const p = new URLSearchParams(tokens[0]!.body);
  assert.equal(p.get('grant_type'), 'client_credentials');
  assert.equal(p.get('client_id'), 'directory-admin');
  for (const c of kc.calls.filter((c) => c.path.startsWith('/admin/'))) assert.equal(c.auth, 'Bearer jeton-de-service');
  // Ni le secret du client, ni le mot de passe de liaison, ni le jeton dans un journal ou une erreur.
  const seen = [...written, ...errors.map((e) => `${String(e)} ${JSON.stringify(e)} ${(e as Error).stack ?? ''}`)].join('\n');
  for (const s of [SECRET, BIND, 'jeton-de-service']) assert.ok(!seen.includes(s), `fuite : ${s}`);
  assert.equal(errors.length, 2);
});

test('liaison refusée', async () => {
  const s = secretFile();
  const refused = await fakeKeycloak({ ldapError: 'AuthenticationFailure' });
  const down = await fakeKeycloak({ ldapError: 'CommunicationError' });
  const ok = await fakeKeycloak();
  try {
    for (const kc of [refused, down, ok]) await kcCreateLdapComponent(TENANT, FED, BIND, opts(kc.baseUrl, s.path));
    await assert.rejects(kcTestLdap(TENANT, opts(refused.baseUrl, s.path)), (e) => e instanceof AzizError && isCode('connector.auth_failed')(e));
    await assert.rejects(kcTestLdap(TENANT, opts(down.baseUrl, s.path)), isCode('upstream.unavailable'));
    await kcTestLdap(TENANT, opts(ok.baseUrl, s.path));
    // L'essai porte sur le composant enregistré : mot de passe masqué, jamais renvoyé par nous.
    const t = JSON.parse(refused.calls.find((c) => c.path.endsWith('/testLDAPConnection'))!.body) as Record<string, string>;
    assert.equal(t.action, 'testAuthentication');
    assert.equal(t.componentId, 'c-1');
    assert.equal(t.bindCredential, '**********');
    assert.equal(t.connectionUrl, FED.url);
    assert.equal(t.bindDn, FED.bindDn);
  } finally {
    await ok.close();
    await down.close();
  }
  // Keycloak injoignable : adresse fermée.
  const closedUrl = refused.baseUrl;
  await refused.close();
  try {
    await assert.rejects(kcTestLdap(TENANT, opts(closedUrl, s.path)), isCode('upstream.unavailable'));
  } finally {
    s.dispose();
  }
});

test('état de synchronisation', async () => {
  const leak = 'javax.naming.AuthenticationException: [LDAP: error code 49 - Invalid Credentials]';
  const s = secretFile();
  const bad = await fakeKeycloak({ ldapError: leak });
  const good = await fakeKeycloak();
  try {
    const idBad = await kcCreateLdapComponent(TENANT, FED, BIND, opts(bad.baseUrl, s.path));
    bad.comps.get(idBad)!.config.lastSync_FULL = ['1766102400'];
    bad.comps.get(idBad)!.config.lastSync_CHANGED = ['1766106000'];
    const st = await kcReadSyncStatus(idBad, opts(bad.baseUrl, s.path));
    assert.deepEqual(st, { lastSyncAt: new Date(1766106000 * 1000).toISOString(), lastError: 'connector.auth_failed' });
    assert.ok(!JSON.stringify(st).includes('LDAP'));

    const idGood = await kcCreateLdapComponent(TENANT, FED, BIND, opts(good.baseUrl, s.path));
    assert.deepEqual(await kcReadSyncStatus(idGood, opts(good.baseUrl, s.path)), {});
    await assert.rejects(kcReadSyncStatus('absent', opts(good.baseUrl, s.path)), isCode('not_found'));
  } finally {
    s.dispose();
    await bad.close();
    await good.close();
  }
});
