import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { scramVerifier } from './roles.js';

test('scramVerifier suit le format PostgreSQL, sel aléatoire', () => {
  const v = scramVerifier('motdepasse');
  assert.match(v, /^SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
  assert.notEqual(scramVerifier('motdepasse'), v);
  // Recalcul indépendant (RFC 5802) à partir du sel rendu.
  const [, salt64, stored64, server64] = /\$4096:(.+)\$(.+):(.+)$/.exec(v)!;
  const salt = Buffer.from(salt64!, 'base64');
  assert.equal(salt.length, 16);
  const salted = pbkdf2Sync('motdepasse', salt, 4096, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  assert.equal(createHash('sha256').update(clientKey).digest('base64'), stored64);
  assert.equal(createHmac('sha256', salted).update('Server Key').digest('base64'), server64);
});
