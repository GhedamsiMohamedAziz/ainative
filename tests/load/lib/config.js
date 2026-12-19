// Cible, organisations et comptes de synthèse d'un test de charge (P5-T061, B.9.6).
// Module sans import k6 : appelé en contexte d'initialisation par `loadConfig(__ENV, open)`, et par node dans report.test.ts.
// Une exception levée ici arrête k6 avant toute requête.
// Cellules nommées c<n> (production), r<n> (recette), e<n> (éphémère) : tout autre premier label est refusé,
// pour qu'un {cellHost} sans cellId lisible ne contourne jamais la garde.
const CELL_ID = /^[a-z][0-9]{1,7}$/;
const UNLOCK = 'vide-de-donnees-reelles';

/**
 * @param {Record<string, string | undefined>} env variables AZIZ_LOAD_* (`__ENV` sous k6)
 * @param {(path: string) => string} read lecture du fichier de comptes (`open` sous k6)
 * @returns {{ baseUrl: string, cellId: string, tokenUrl: string, tenants: string[], accounts: { username: string, password: string }[] }}
 */
export function loadConfig(env, read) {
  const raw = env.AZIZ_LOAD_BASE_URL;
  if (!raw) throw new Error('AZIZ_LOAD_BASE_URL absente');
  // Pas de classe URL sous k6 : lecture par motif.
  const m = /^(https?):\/\/([a-z0-9.-]+)(:\d+)?\/?$/i.exec(raw);
  if (!m) throw new Error('AZIZ_LOAD_BASE_URL : origine http(s)://hôte[:port] attendue');
  const url = { protocol: `${m[1].toLowerCase()}:`, hostname: m[2].toLowerCase(), host: `${m[2].toLowerCase()}${m[3] ?? ''}` };
  const baseUrl = `${url.protocol}//${url.host}`;
  // Doublure locale : le faux serveur sert aussi le point de jeton. Sinon le cellId est le premier label de {cellHost}.
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  const cellId = loopback ? 'local' : url.hostname.split('.')[0];
  if (!loopback && !CELL_ID.test(cellId)) throw new Error(`cellId illisible dans AZIZ_LOAD_BASE_URL : ${url.hostname}`);
  if (cellId.startsWith('c') && env.AZIZ_LOAD_ALLOW_PRODUCTION_CELL !== UNLOCK) {
    throw new Error(`cellule de production ${cellId} refusée : AZIZ_LOAD_ALLOW_PRODUCTION_CELL=${UNLOCK} exigée`);
  }
  const issuer = loopback ? `${baseUrl}/realms/aziz` : `${url.protocol}//id.${url.host}/realms/aziz`;
  const tenants = (env.AZIZ_LOAD_TENANTS ?? '').split(',').map((t) => t.trim()).filter(Boolean);
  if (!tenants.length) throw new Error('AZIZ_LOAD_TENANTS vide');
  // Les mots de passe des comptes de synthèse vivent dans un fichier, jamais dans l'environnement.
  if (!env.AZIZ_LOAD_ACCOUNTS) throw new Error('AZIZ_LOAD_ACCOUNTS absente (chemin du fichier des comptes)');
  const accounts = JSON.parse(read(env.AZIZ_LOAD_ACCOUNTS));
  if (!Array.isArray(accounts) || !accounts.length || !accounts.every((a) => a && typeof a.username === 'string' && typeof a.password === 'string')) {
    throw new Error('AZIZ_LOAD_ACCOUNTS : liste { username, password } attendue');
  }
  return { baseUrl, cellId, tokenUrl: `${issuer}/protocol/openid-connect/token`, tenants, accounts };
}
