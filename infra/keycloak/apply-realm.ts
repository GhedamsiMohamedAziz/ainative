// Realm `aziz` rejouable (P1-T009) : lit l'état par GET, compare, n'écrit que la différence.
// Lancement : pnpm exec tsx infra/keycloak/apply-realm.ts (secrets lus dans infra/compose/secrets/).
// Le journal ne cite que des noms (clients, champs), jamais une valeur lue dans secrets/.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>;

export type Options = {
  url: string; // Keycloak, sans /admin
  adminPassword: string;
  portalSecret: string;
  apiSecret: string;
  cellHost: string;
  smtp: { host: string; port: number; from: string };
  extensionIds: string[];
  operatorEmail?: string | undefined;
  fetch?: typeof fetch;
  log?: (line: string) => void;
};

const REALM = '/aziz';
// Portées par défaut de chaque client : ni `roles` ni `web-origins`, donc aucune revendication de rôle ni de groupe (A.3.10).
const SCOPES = ['basic', 'acr', 'profile', 'email'];
const SERVICE_ROLES = ['manage-users', 'view-users'];
const OPERATOR_ACTIONS = ['UPDATE_PASSWORD', 'CONFIGURE_TOTP'];

// relevé M0 : non relevé sur la pile ce soir (Keycloak 26.8.3 non démarré) ; valeur retenue d'après la documentation de
// Keycloak : attribut de realm `acr.loa.map` = {"mfa":2} avec un flux de connexion à niveaux (« Condition - Level of
// Authentication ») : niveau 1 mot de passe, niveau 2 OTP ; `acr` vaut alors `mfa` après le second facteur.
const ACR_LOA_MAP = '{"mfa":2}';

// Flux de connexion à niveaux, créé par ce script et non par realm-aziz.json : un import qui porte
// `authenticationFlows` remplace tous les flux intégrés (client, réinitialisation…).
const FLOW = 'navigateur-aziz';
type Step = { parent: string; provider?: string; flow?: string; requirement: string; config?: J };
const STEPS: Step[] = [
  { parent: FLOW, provider: 'auth-cookie', requirement: 'ALTERNATIVE' },
  { parent: FLOW, flow: 'aziz-formulaires', requirement: 'ALTERNATIVE' },
  { parent: 'aziz-formulaires', flow: 'aziz-niveau-1', requirement: 'CONDITIONAL' },
  { parent: 'aziz-niveau-1', provider: 'conditional-level-of-authentication', requirement: 'REQUIRED', config: { 'loa-condition-level': '1', 'loa-max-age': '36000' } },
  { parent: 'aziz-niveau-1', provider: 'auth-username-password-form', requirement: 'REQUIRED' },
  { parent: 'aziz-formulaires', flow: 'aziz-niveau-2', requirement: 'CONDITIONAL' },
  { parent: 'aziz-niveau-2', provider: 'conditional-level-of-authentication', requirement: 'REQUIRED', config: { 'loa-condition-level': '2', 'loa-max-age': '0' } },
  { parent: 'aziz-niveau-2', provider: 'auth-otp-form', requirement: 'REQUIRED' },
];
const depth = (alias: string): number => (alias === FLOW ? 0 : depth(STEPS.find((s) => s.flow === alias)!.parent) + 1);

export function desiredRealm(o: Options): J {
  return {
    revokeRefreshToken: false, // DR-07
    accessTokenLifespan: 300,
    browserFlow: FLOW,
    smtpServer: { host: o.smtp.host, port: String(o.smtp.port), from: o.smtp.from },
    attributes: { 'acr.loa.map': ACR_LOA_MAP },
  };
}

export function desiredClients(o: Options): J[] {
  const app = `https://${o.cellHost}`;
  const audience = {
    name: 'audience-api',
    protocol: 'openid-connect',
    protocolMapper: 'oidc-audience-mapper',
    config: { 'included.client.audience': 'api', 'access.token.claim': 'true', 'id.token.claim': 'false', 'introspection.token.claim': 'true' },
  };
  const base = { protocol: 'openid-connect', enabled: true, implicitFlowEnabled: false, directAccessGrantsEnabled: false, webOrigins: [], defaultClientScopes: SCOPES };
  const pkce = { 'pkce.code.challenge.method': 'S256' };
  return [
    { ...base, clientId: 'portal', publicClient: false, clientAuthenticatorType: 'client-secret', secret: o.portalSecret, standardFlowEnabled: true, serviceAccountsEnabled: false,
      redirectUris: [`${app}/auth/callback`], attributes: { ...pkce, 'post.logout.redirect.uris': `${app}/*` }, protocolMappers: [audience] },
    { ...base, clientId: 'extension', publicClient: true, standardFlowEnabled: true, serviceAccountsEnabled: false,
      redirectUris: o.extensionIds.map((id) => `https://${id}.chromiumapp.org/*`), attributes: pkce, protocolMappers: [audience] },
    { ...base, clientId: 'api', publicClient: false, clientAuthenticatorType: 'client-secret', secret: o.apiSecret, standardFlowEnabled: false, serviceAccountsEnabled: true,
      redirectUris: [], protocolMappers: [] },
    // piggy: repli S1 ; client public minimal de l'interface d'OpenCloud, audience ou échange de jeton fixés après l'essai S1
    { ...base, clientId: 'opencloud', publicClient: true, standardFlowEnabled: true, serviceAccountsEnabled: false,
      redirectUris: [`${app}/`, `${app}/oidc-callback.html`, `${app}/oidc-silent-redirect.html`], attributes: pkce, protocolMappers: [] },
  ];
}

// `want` est-il contenu dans `have` ? Objets : par clé de `want` ; tableaux : mêmes éléments, ordre indifférent.
function matches(want: unknown, have: unknown): boolean {
  if (Array.isArray(want)) return Array.isArray(have) && want.length === have.length && want.every((w) => have.some((h) => matches(w, h)));
  if (want !== null && typeof want === 'object')
    return have !== null && typeof have === 'object' && Object.entries(want).every(([k, v]) => matches(v, (have as J)[k]));
  return want === have;
}
const differing = (want: J, have: J) => Object.keys(want).filter((k) => !matches(want[k], have[k]));
const pick = (o: J, keys: string[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));

export async function applyRealm(o: Options): Promise<number> {
  const f = o.fetch ?? fetch;
  const log = o.log ?? ((l: string) => console.log(l));
  const tok = await f(`${o.url}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: o.adminPassword }),
  });
  if (!tok.ok) throw new Error(`jeton d'administration refusé : ${tok.status}`);
  const auth = `Bearer ${(await tok.json()).access_token}`;
  let changes = 0;
  const kc = async (method: string, path: string, body?: unknown): Promise<J | J[] | undefined> => {
    const r = await f(`${o.url}/admin/realms${path}`, {
      method,
      headers: { authorization: auth, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (method === 'GET' && r.status === 404) return undefined;
    if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} : ${r.status}`); // sans la requête : elle peut porter une adresse
    if (method !== 'GET') changes++;
    const text = await r.text();
    return text ? JSON.parse(text) : undefined;
  };
  const get = async (path: string) => (await kc('GET', path)) as J;
  const list = async (path: string) => ((await kc('GET', path)) ?? []) as J[];

  // 1. Realm (import de départ si Keycloak est vide)
  if (!(await kc('GET', REALM))) {
    await kc('POST', '', JSON.parse(readFileSync(new URL('./realm-aziz.json', import.meta.url), 'utf8')));
    log('realm aziz : créé');
  }

  // 2. Flux de connexion à niveaux
  const keyOf = (e: J) => (e.authenticationFlow ? e.displayName : e.providerId);
  if (!(await list(`${REALM}/authentication/flows`)).some((x) => x.alias === FLOW)) {
    await kc('POST', `${REALM}/authentication/flows`, { alias: FLOW, providerId: 'basic-flow', topLevel: true, builtIn: false, description: 'Connexion à niveaux : mot de passe, puis OTP pour acr=mfa' });
    for (const s of STEPS) {
      const execs = `${REALM}/authentication/flows/${s.parent}/executions`;
      await kc('POST', `${execs}/${s.flow ? 'flow' : 'execution'}`, s.flow ? { alias: s.flow, type: 'basic-flow', provider: 'registration-page-form', description: '' } : { provider: s.provider });
      const e = (await list(execs)).filter((x) => x.level === 0 && keyOf(x) === (s.flow ?? s.provider)).at(-1)!;
      await kc('PUT', execs, { ...e, requirement: s.requirement });
      if (s.config) await kc('POST', `${REALM}/authentication/executions/${e.id}/config`, { alias: `${s.parent}-loa`, config: s.config });
    }
    log(`flux ${FLOW} : créé`);
  }
  // piggy: un flux existant est seulement contrôlé (forme et exigences), pas réparé ; voie de montée : le recréer sous un autre nom
  const have = (await list(`${REALM}/authentication/flows/${FLOW}/executions`)).map((e) => `${e.level} ${keyOf(e)} ${e.requirement}`);
  const want = STEPS.map((s) => `${depth(s.parent)} ${s.flow ?? s.provider} ${s.requirement}`);
  if (have.join('|') !== want.join('|')) throw new Error(`flux ${FLOW} différent de l'attendu : le supprimer dans la console, puis relancer`);

  // 3. Réglages du realm
  const realmWant = desiredRealm(o);
  const realmDiff = differing(realmWant, await get(REALM));
  if (realmDiff.length) {
    await kc('PUT', REALM, pick(realmWant, realmDiff));
    log(`realm aziz : ${realmDiff.join(', ')}`);
  }

  // 4. Clients, audiences, portées
  const clientIds: Record<string, string> = {};
  for (const { protocolMappers, defaultClientScopes, ...fields } of desiredClients(o)) {
    const name = fields.clientId as string;
    const byName = `${REALM}/clients?clientId=${name}`;
    let c = (await list(byName))[0];
    if (!c) {
      await kc('POST', `${REALM}/clients`, { ...fields, protocolMappers, defaultClientScopes });
      log(`client ${name} : créé`);
      c = (await list(byName))[0]!;
    }
    clientIds[name] = c.id;
    const diff = differing(fields, c);
    if (diff.length) {
      await kc('PUT', `${REALM}/clients/${c.id}`, { ...c, ...pick(fields, diff) });
      log(`client ${name} : ${diff.join(', ')}`);
    }
    for (const m of protocolMappers as J[]) {
      const cur = (c.protocolMappers ?? []).find((x: J) => x.name === m.name);
      if (!cur) await kc('POST', `${REALM}/clients/${c.id}/protocol-mappers/models`, m);
      else if (!matches(m, cur)) await kc('PUT', `${REALM}/clients/${c.id}/protocol-mappers/models/${cur.id}`, { ...cur, ...m });
      else continue;
      log(`client ${name} : mappeur ${m.name}`);
    }
    const curScopes: string[] = c.defaultClientScopes ?? [];
    if (!matches(defaultClientScopes, curScopes)) {
      const scopes = await list(`${REALM}/client-scopes`);
      for (const s of scopes) {
        const wanted = (defaultClientScopes as string[]).includes(s.name);
        if (wanted !== curScopes.includes(s.name)) await kc(wanted ? 'PUT' : 'DELETE', `${REALM}/clients/${c.id}/default-client-scopes/${s.id}`);
      }
      log(`client ${name} : portées par défaut`);
    }
  }

  // 5. Compte de service du client api : rôles de realm-management limités à SERVICE_ROLES
  const sa = await get(`${REALM}/clients/${clientIds.api}/service-account-user`);
  const rm = (await list(`${REALM}/clients?clientId=realm-management`))[0]!;
  const mappings = `${REALM}/users/${sa.id}/role-mappings/clients/${rm.id}`;
  const cur = await list(mappings);
  const missing = SERVICE_ROLES.filter((n) => !cur.some((r) => r.name === n));
  const extra = cur.filter((r) => !SERVICE_ROLES.includes(r.name));
  if (missing.length) await kc('POST', mappings, await Promise.all(missing.map((n) => get(`${REALM}/clients/${rm.id}/roles/${n}`))));
  if (extra.length) await kc('DELETE', mappings, extra);
  if (missing.length || extra.length) log('client api : rôles du compte de service');

  // 6. Premier exploitant (DR-17) : compte créé par adresse ; l'identifiant relu est affiché pour `migrate`
  if (o.operatorEmail) {
    const byEmail = `${REALM}/users?exact=true&email=${encodeURIComponent(o.operatorEmail)}`;
    let u = (await list(byEmail))[0];
    if (!u) {
      await kc('POST', `${REALM}/users`, { username: o.operatorEmail, email: o.operatorEmail, enabled: true, requiredActions: OPERATOR_ACTIONS });
      u = (await list(byEmail))[0]!;
      await kc('PUT', `${REALM}/users/${u.id}/execute-actions-email`, OPERATOR_ACTIONS);
      log('exploitant : compte créé, courriel d’actions envoyé');
    }
    log(`AZIZ_AUTH_BOOTSTRAP_OPERATOR=${u.id}:${o.operatorEmail}`);
  }

  log(changes ? `${changes} changement(s)` : '0 changement');
  return changes;
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const env = process.env;
  const secret = (name: string) => readFileSync(new URL(`../compose/secrets/${name}`, import.meta.url), 'utf8').trim();
  const cellHost = env.AZIZ_CELL_HOST ?? 'aziz.localhost';
  const smtp = new URL(env.AZIZ_SMTP_URL ?? 'smtp://smtp:1025');
  await applyRealm({
    url: env.AZIZ_KEYCLOAK_INTERNAL_URL ?? `https://id.${cellHost}`,
    adminPassword: secret('keycloak_admin_password'),
    portalSecret: secret('portal_client_secret'),
    apiSecret: secret('api_client_secret'),
    cellHost,
    smtp: { host: smtp.hostname, port: Number(smtp.port || 25), from: env.AZIZ_SMTP_FROM ?? `no-reply@${cellHost}` },
    extensionIds: (env.AZIZ_EXTENSION_IDS ?? '').split(',').filter(Boolean),
    operatorEmail: env.AZIZ_AUTH_BOOTSTRAP_OPERATOR?.split(':').pop(),
  });
}
