// Connexion PKCE et rafraîchissement : P4-T043. Faux fournisseur OIDC sur 127.0.0.1, fermé à la fin de chaque test.
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { getAccessToken, login } from '../src/background/auth.js';
import { sessionState, startPolling } from '../src/background/poll.js';
import { challengeOf } from '../src/lib/pkce.js';
import { getKey, setKey } from '../src/lib/storage.js';
import { addAuthApis, installFakeChrome, startFakeServer, uninstallFakeChrome, type FakeAuthApis, type FakeChrome } from './fake-chrome.js';

const ID = 'id.c1.aziz.example';
const AUTH = `https://${ID}/realms/aziz/protocol/openid-connect/auth`;
const TOKEN_PATH = `/${ID}/realms/aziz/protocol/openid-connect/token`;
let fake: FakeChrome & FakeAuthApis;
let server: Awaited<ReturnType<typeof startFakeServer>>;
let onToken: (form: URLSearchParams, res: ServerResponse) => void;
let logs: unknown[][];

const json = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
};

beforeEach(async () => {
  fake = addAuthApis(installFakeChrome());
  logs = [];
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) mock.method(console, m, (...a: unknown[]) => { logs.push(a); });
  server = await startFakeServer([ID, 'c1.aziz.example'], (req, res, body) => {
    if (req.method === 'POST' && req.url === TOKEN_PATH && req.headers['content-type'] === 'application/x-www-form-urlencoded') return onToken(new URLSearchParams(body), res);
    json(res, 404, { error: 'not_found' });
  });
  await setKey('cellHost', 'c1.aziz.example');
  await setKey('tenantId', 'T');
});

afterEach(async () => {
  // Terminé quand : aucun jeton ni vérificateur dans storage.local, aucun journal.
  assert.ok(!fake.storage.local.writes.includes('tokens') && !fake.storage.local.writes.includes('pkce'));
  assert.doesNotMatch(JSON.stringify([...fake.storage.local.data]), /acces-|rafraichi-/);
  assert.deepEqual(logs, []);
  mock.restoreAll();
  await server.close();
  uninstallFakeChrome();
});

test('adresse de connexion', async () => {
  let sent: URL | undefined;
  fake.identity.respond = (url) => {
    sent = new URL(url);
    return `${fake.identity.getRedirectURL()}?code=code-vole&state=autre-state`;
  };
  onToken = (_f, res) => json(res, 200, { access_token: 'acces-x', refresh_token: 'rafraichi-x', expires_in: 300 });
  await assert.rejects(login(), /login\.state_mismatch/);

  assert.ok(sent);
  assert.equal(`${sent.origin}${sent.pathname}`, AUTH);
  const q = sent.searchParams;
  assert.equal(q.get('client_id'), 'extension');
  assert.equal(q.get('response_type'), 'code');
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.equal(q.get('redirect_uri'), 'https://aziz-extension-test.chromiumapp.org/');
  assert.match(q.get('state') ?? '', /^[A-Za-z0-9_-]{22}$/);
  assert.match(q.get('code_challenge') ?? '', /^[A-Za-z0-9_-]{43}$/);
  // Aucun échange du code, aucun jeton écrit, `pkce` effacé.
  assert.equal(server.seen.length, 0);
  assert.equal(await getKey('tokens'), undefined);
  assert.equal(await getKey('pkce'), undefined);

  // Connexion annulée par le membre : erreur dédiée, rien d'écrit.
  fake.identity.respond = () => { throw new Error('The user did not approve access.'); };
  await assert.rejects(login(), /login\.cancelled/);
  assert.equal(await getKey('tokens'), undefined);
  assert.equal(await getKey('pkce'), undefined);
});

test('jetons', async () => {
  let challenge = '';
  fake.identity.respond = (url) => {
    const q = new URL(url).searchParams;
    challenge = q.get('code_challenge')!;
    return `${q.get('redirect_uri')}?state=${q.get('state')}&session_state=s&code=code-1`;
  };
  let verified = false;
  onToken = (f, res) => {
    void (async () => {
      assert.equal(f.get('grant_type'), 'authorization_code');
      assert.equal(f.get('client_id'), 'extension');
      assert.equal(f.get('code'), 'code-1');
      assert.equal(f.get('redirect_uri'), 'https://aziz-extension-test.chromiumapp.org/');
      // Le vérificateur envoyé est bien celui du défi de l'adresse de connexion.
      verified = (await challengeOf(f.get('code_verifier')!)) === challenge;
      json(res, verified ? 200 : 400, verified ? { access_token: 'acces-1', refresh_token: 'rafraichi-1', expires_in: 300, token_type: 'Bearer' } : { error: 'invalid_grant' });
    })();
  };
  const before = Date.now();
  await login();
  assert.ok(verified);
  const tokens = await getKey('tokens');
  assert.equal(tokens?.accessToken, 'acces-1');
  assert.equal(tokens?.refreshToken, 'rafraichi-1');
  assert.ok(tokens!.expiresAt >= before + 300_000 && tokens!.expiresAt <= Date.now() + 300_000);
  assert.ok(fake.storage.session.writes.includes('tokens'));
  assert.equal(await getKey('pkce'), undefined);

  // Loin de l'expiration : aucun rafraîchissement.
  const calls = server.seen.length;
  assert.equal(await getAccessToken(), 'acces-1');
  assert.equal(server.seen.length, calls);

  // À 59 s de l'expiration : rafraîchi d'abord.
  await setKey('tokens', { ...tokens!, expiresAt: Date.now() + 59_000 });
  onToken = (f, res) => {
    assert.equal(f.get('grant_type'), 'refresh_token');
    assert.equal(f.get('client_id'), 'extension');
    assert.equal(f.get('refresh_token'), 'rafraichi-1');
    json(res, 200, { access_token: 'acces-2', refresh_token: 'rafraichi-2', expires_in: 300 });
  };
  assert.equal(await getAccessToken(), 'acces-2');
  assert.equal((await getKey('tokens'))?.refreshToken, 'rafraichi-2');

  // Rafraîchissement refusé : jetons effacés, alarme supprimée, pastille `!`, état `signed_out`.
  await startPolling(30);
  assert.ok(await fake.alarms.get('poll'));
  await setKey('tokens', { accessToken: 'acces-2', refreshToken: 'rafraichi-2', expiresAt: Date.now() + 10_000 });
  onToken = (_f, res) => json(res, 400, { error: 'invalid_grant' });
  await assert.rejects(getAccessToken(), /auth\.refresh_refused/);
  assert.equal(await getKey('tokens'), undefined);
  assert.equal(await fake.alarms.get('poll'), undefined);
  assert.equal(fake.action.badge.text, '!');
  assert.equal(fake.action.badge.color, '#6B6B6B');
  assert.equal(fake.action.badge.title, 'extension.badge.signedOut');
  assert.equal(await sessionState(), 'signed_out');
});
