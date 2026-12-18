import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPortalConfig } from './config.js';

const NAMES = ['AZIZ_CELL_HOST', 'AZIZ_PORTAL_API_URL', 'AZIZ_KEYCLOAK_INTERNAL_URL', 'AZIZ_PORTAL_CLIENT_SECRET_FILE', 'AZIZ_PORTAL_SESSION_KEY_FILE'];

test('configuration validée', () => {
  assert.throws(() => loadPortalConfig({}), (e: Error) => NAMES.every((n) => e.message.includes(n)));
  const ok = {
    AZIZ_CELL_HOST: 'aziz.localhost',
    AZIZ_PORTAL_API_URL: 'http://api-web:8080',
    AZIZ_KEYCLOAK_INTERNAL_URL: 'http://keycloak:8080',
    AZIZ_PORTAL_CLIENT_SECRET_FILE: '/run/secrets/portal_client_secret',
    AZIZ_PORTAL_SESSION_KEY_FILE: '/run/secrets/portal_session_key',
  };
  assert.deepEqual(loadPortalConfig(ok), {
    cellHost: 'aziz.localhost', httpPort: 3000, apiUrl: 'http://api-web:8080', keycloakInternalUrl: 'http://keycloak:8080',
    clientSecretFile: '/run/secrets/portal_client_secret', sessionKeyFile: '/run/secrets/portal_session_key',
  });
  // valeur hors forme : le nom est cité, jamais la valeur
  assert.throws(() => loadPortalConfig({ ...ok, AZIZ_HTTP_PORT: 'abc', AZIZ_PORTAL_API_URL: 'secret-valeur' }),
    (e: Error) => e.message.includes('AZIZ_HTTP_PORT') && e.message.includes('AZIZ_PORTAL_API_URL') && !e.message.includes('secret-valeur'));
});
