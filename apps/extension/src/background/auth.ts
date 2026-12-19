// Connexion PKCE (A-7.6), échange et rafraîchissement des jetons : P4-T043.
// Les jetons ne vivent que sous la clé `tokens` (storage.session) ; ni journal, ni message, ni storage.local.
import { setRefresher } from '../lib/api.js';
import { TOKEN_REFRESH_MARGIN_SECONDS } from '../lib/constants.js';
import { createPkce } from '../lib/pkce.js';
import { getKey, removeKey, setKey, type StorageValues } from '../lib/storage.js';
import { showBadge, stopPolling } from './poll.js';

const CLIENT_ID = 'extension';

async function oidc(endpoint: 'auth' | 'token'): Promise<string> {
  const cellHost = await getKey('cellHost');
  if (!cellHost) throw new Error('auth.unset');
  return `https://id.${cellHost}/realms/aziz/protocol/openid-connect/${endpoint}`;
}

/** Appel du point de jeton ; rend les jetons, ou `undefined` si le fournisseur refuse (réponse 4xx). Une erreur réseau ou 5xx lève. */
async function tokenCall(form: Record<string, string>): Promise<StorageValues['tokens'] | undefined> {
  const res = await fetch(await oidc('token'), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...form }).toString(),
  });
  if (res.status >= 400 && res.status < 500) return undefined;
  if (!res.ok) throw new Error('auth.provider_unavailable');
  const body = (await res.json()) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string' || typeof body.expires_in !== 'number') throw new Error('auth.invalid_token_response');
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt: Date.now() + body.expires_in * 1000 };
}

/** Ouvre la page de connexion du fournisseur, contrôle le `state` au retour, échange le code avec le vérificateur PKCE. */
export async function login(): Promise<void> {
  const authUrl = await oidc('auth');
  const { verifier, challenge, state } = await createPkce();
  const redirectUri = chrome.identity.getRedirectURL();
  await setKey('pkce', { verifier, state });
  try {
    const url = `${authUrl}?${new URLSearchParams({
      client_id: CLIENT_ID, response_type: 'code', scope: 'openid', redirect_uri: redirectUri,
      state, code_challenge: challenge, code_challenge_method: 'S256',
    }).toString()}`;
    let back: string | undefined;
    try {
      back = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
    } catch {
      throw new Error('login.cancelled');
    }
    // Le `state` et le vérificateur sont relus du stockage : une connexion plus récente les aurait remplacés.
    const saved = await getKey('pkce');
    const q = new URL(back ?? 'about:blank').searchParams;
    if (!back?.startsWith(redirectUri) || !saved || q.get('state') !== saved.state || saved.verifier !== verifier) throw new Error('login.state_mismatch');
    const code = q.get('code');
    if (!code) throw new Error('login.cancelled');
    const tokens = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: saved.verifier });
    if (!tokens) throw new Error('login.refused');
    await setKey('tokens', tokens);
  } finally {
    await removeKey('pkce');
  }
}

/** Fin de session locale : jetons effacés, alarme supprimée, pastille « connexion requise ». */
async function signOut(): Promise<void> {
  await removeKey('tokens');
  await stopPolling();
  await showBadge('signed_out');
}

let pending: Promise<void> | undefined;
/** Rafraîchit les jetons ; un refus du fournisseur déconnecte (état `signed_out`) et lève `auth.refresh_refused`. Appels simultanés fusionnés. */
export function refresh(): Promise<void> {
  pending ??= (async () => {
    try {
      const refreshToken = (await getKey('tokens'))?.refreshToken;
      const tokens = refreshToken ? await tokenCall({ grant_type: 'refresh_token', refresh_token: refreshToken }) : undefined;
      if (!tokens) {
        await signOut();
        throw new Error('auth.refresh_refused');
      }
      await setKey('tokens', tokens);
    } finally {
      pending = undefined;
    }
  })();
  return pending;
}

// piggy: déconnexion locale seulement, la session Keycloak reste ouverte ; voie de montée : appel du point `…/logout` avec le jeton de rafraîchissement.
export async function logout(): Promise<void> {
  await removeKey('tenantId');
  await signOut();
}

/** Jeton d'accès valable au moins `TOKEN_REFRESH_MARGIN_SECONDS` ; rafraîchi d'abord sinon ; `undefined` hors connexion. */
export async function getAccessToken(): Promise<string | undefined> {
  const tokens = await getKey('tokens');
  if (!tokens) return undefined;
  if (tokens.expiresAt - Date.now() > TOKEN_REFRESH_MARGIN_SECONDS * 1000) return tokens.accessToken;
  await refresh();
  return (await getKey('tokens'))?.accessToken;
}

setRefresher(refresh);
