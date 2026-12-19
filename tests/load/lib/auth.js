// Connexion OIDC d'un compte de synthèse et renouvellement du jeton (P5-T061).
// piggy: octroi par mot de passe du client `aziz-load` (realm de recette ou k3d seulement), pas de PKCE navigateur ;
// voie de montée : parcours d'autorisation complet si le realm de recette retire l'octroi direct.
import http from 'k6/http';
import { check } from 'k6';

const CLIENT_ID = 'aziz-load';
const MARGIN_S = 30;

function token(cfg, form) {
  const res = http.post(cfg.tokenUrl, { client_id: CLIENT_ID, ...form }, { tags: { name: 'oidc-token' } });
  if (!check(res, { 'oidc: jeton obtenu': (r) => r.status === 200 })) throw new Error(`OIDC : statut ${res.status}`);
  const body = res.json();
  return { access: body.access_token, refresh: body.refresh_token, expiresAt: Date.now() + body.expires_in * 1000 };
}

/** Ouvre une session pour un compte `{ username, password }`. */
export function login(cfg, account) {
  return { cfg, ...token(cfg, { grant_type: 'password', username: account.username, password: account.password, scope: 'openid' }) };
}

/** En-têtes d'une requête de l'API ; renouvelle le jeton s'il expire dans moins de 30 s. */
export function authHeaders(session) {
  if (session.expiresAt - Date.now() < MARGIN_S * 1000) {
    Object.assign(session, token(session.cfg, { grant_type: 'refresh_token', refresh_token: session.refresh }));
  }
  return { Authorization: `Bearer ${session.access}` };
}
