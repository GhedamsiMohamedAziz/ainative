// PKCE S256 de l'extension (RFC 7636) : P4-T008.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { challengeOf, createPkce } from '../src/lib/pkce.js';

test('défi S256', async () => {
  // Vecteur de l'annexe B de la RFC 7636.
  assert.equal(await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const a = await createPkce();
  const b = await createPkce();
  assert.ok(a.verifier.length >= 43 && a.verifier.length <= 128);
  assert.ok(a.state.length >= 22);
  for (const v of [a.verifier, a.challenge, a.state]) assert.match(v, /^[A-Za-z0-9_-]+$/);
  assert.equal(a.challenge, await challengeOf(a.verifier));
  assert.notEqual(a.verifier, b.verifier);
  assert.notEqual(a.state, b.state);
});
