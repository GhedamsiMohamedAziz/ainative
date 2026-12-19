// Client de l'API d'administration de Keycloak pour la fédération d'annuaire (A-5.15, P6-T024).
// Un fournisseur de stockage LDAP `ldap-t_<32 hexa>` par organisation dans le realm partagé : lecture seule,
// LDAPS seulement, filtré sur les domaines de courriel déclarés, sans groupes. Forme de l'API relevée dans
// docs/adr/bricks/keycloak-r48.md (Q5). Adresse interne de Keycloak : `fetch` natif, hors proxy de sortie.
// Rien n'est journalisé ici : ni secret, ni jeton, ni message du serveur LDAP.
import { readFile } from 'node:fs/promises';
import { AzizError, ERRORS, type ErrorCode, type TenantId } from '@aziz/shared';

export interface KcOptions {
  baseUrl: string; // adresse interne de Keycloak, sans `/admin`
  realm: string; // `aziz`
  clientId: string; // AZIZ_DIRECTORY_KC_CLIENT_ID (`directory-admin`)
  clientSecretFile: string; // AZIZ_DIRECTORY_KC_CLIENT_SECRET_FILE
  syncMinutes: number; // AZIZ_DIRECTORY_SYNC_MINUTES
  timeoutMs?: number;
}

// piggy: type provisoire en attendant le type partagé ; voie de montée : `Omit<Federation, 'kind' | 'status'>` depuis @aziz/shared (P6-T001)
export type FederationInput = { url: string; baseDn: string; bindDn: string; emailDomains: string[] };
export type KcSyncStatus = { lastSyncAt?: string; lastError?: ErrorCode };

const STORAGE = 'org.keycloak.storage.UserStorageProvider';
const MASKED = '**********'; // ComponentRepresentation.SECRET_VALUE
// Codes de `LDAPServerCapabilitiesManager.getErrorCode` qui disent l'annuaire injoignable ; tout autre refus = liaison refusée.
const UNREACHABLE = new Set(['CommunicationError', 'ServiceUnavailable', 'ConnectionFailed', 'UnknownHost', 'NoRouteToHost', 'SocketReset']);

// piggy: code absent de la liste fermée de P1 ; voie de montée : `new AzizError(code)` seule quand P1 aura ajouté `connector.auth_failed` (B-0.2)
function fail(code: ErrorCode): Error {
  return Object.hasOwn(ERRORS, code) ? new AzizError(code) : Object.assign(new Error(code), { name: 'AzizError', code });
}

/** Nom du composant d'une organisation : `ldap-t_<32 hexa>`. */
export function componentName(tenantId: TenantId): string {
  const hex = tenantId.replaceAll('-', '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new AzizError('validation.invalid');
  return `ldap-t_${hex}`;
}

/** Échappement d'une valeur d'assertion de filtre LDAP (RFC 4515, section 3). */
function ldapEscape(v: string): string {
  return v.replace(/[\\*()\0]/g, (c) => `\\${c.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

async function call(o: KcOptions, path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  try {
    return await fetch(new URL(path, o.baseUrl), { ...init, headers, redirect: 'manual', signal: AbortSignal.timeout(o.timeoutMs ?? 10_000) });
  } catch {
    throw new AzizError('upstream.unavailable');
  }
}

// piggy: un jeton par appel public ; voie de montée : cache jusqu'à `expires_in` si le débit l'exige
async function serviceToken(o: KcOptions): Promise<string> {
  let secret: string;
  try {
    secret = (await readFile(o.clientSecretFile, 'utf8')).trim();
  } catch {
    throw new AzizError('internal');
  }
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: o.clientId, client_secret: secret });
  const res = await call(o, `/realms/${encodeURIComponent(o.realm)}/protocol/openid-connect/token`, { method: 'POST', body });
  const json = res.ok ? ((await res.json().catch(() => ({}))) as { access_token?: unknown }) : {};
  if (typeof json.access_token !== 'string') throw new AzizError('upstream.unavailable');
  return json.access_token;
}

type Component = { id: string; name: string; config?: Record<string, string[]> };

async function admin(o: KcOptions, token: string, path: string, init: RequestInit = {}): Promise<Response> {
  return call(o, `/admin/realms/${encodeURIComponent(o.realm)}${path}`, init, token);
}

async function findByName(o: KcOptions, token: string, name: string): Promise<Component | undefined> {
  const q = new URLSearchParams({ name, type: STORAGE });
  const res = await admin(o, token, `/components?${q}`);
  if (!res.ok) throw new AzizError('upstream.unavailable');
  return ((await res.json()) as Component[]).find((c) => c.name === name);
}

async function getComponent(o: KcOptions, token: string, id: string): Promise<Component> {
  const res = await admin(o, token, `/components/${encodeURIComponent(id)}`);
  if (res.status === 404) throw new AzizError('not_found');
  if (!res.ok) throw new AzizError('upstream.unavailable');
  return (await res.json()) as Component;
}

/** Essai de liaison avec le mot de passe enregistré (masque `**********` + `componentId`). Rend un `ErrorCode` ou rien. */
async function bindError(o: KcOptions, token: string, c: Component): Promise<ErrorCode | undefined> {
  const res = await admin(o, token, '/testLDAPConnection', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'testAuthentication', componentId: c.id, connectionUrl: c.config?.connectionUrl?.[0], bindDn: c.config?.bindDn?.[0],
      bindCredential: MASKED, authType: 'simple', useTruststoreSpi: 'always', startTls: 'false', connectionTimeout: String(o.timeoutMs ?? 10_000),
    }),
  });
  if (res.ok) return undefined;
  if (res.status !== 400) throw new AzizError('upstream.unavailable');
  // Le message de Keycloak n'est lu que pour être réduit à un code ; il ne sort jamais.
  const msg = ((await res.json().catch(() => ({}))) as { errorMessage?: unknown }).errorMessage;
  return typeof msg === 'string' && UNREACHABLE.has(msg) ? 'upstream.unavailable' : 'connector.auth_failed';
}

/** Crée le composant LDAP de l'organisation, ou rend celui qui existe déjà (recherche par nom avant création). */
export async function kcCreateLdapComponent(tenantId: TenantId, f: FederationInput, bindPassword: string, o: KcOptions): Promise<string> {
  const name = componentName(tenantId);
  if (!f.url.toLowerCase().startsWith('ldaps://') || !f.baseDn || !f.bindDn || !bindPassword || f.emailDomains.length === 0
    || f.emailDomains.some((d) => !d)) {
    throw new AzizError('validation.invalid');
  }
  const token = await serviceToken(o);
  const existing = await findByName(o, token, name);
  if (existing) return existing.id;

  const filter = `(|${f.emailDomains.map((d) => `(mail=*@${ldapEscape(d.toLowerCase())})`).join('')})`;
  const period = String(Math.round(o.syncMinutes * 60));
  // piggy: attributs d'un annuaire OpenLDAP (fournisseur `other`) ; voie de montée : champ `vendor` dans la fédération pour Active Directory
  const config: Record<string, string[]> = {
    enabled: ['true'], vendor: ['other'], editMode: ['READ_ONLY'], importEnabled: ['true'], syncRegistrations: ['false'],
    connectionUrl: [f.url], usersDn: [f.baseDn], bindDn: [f.bindDn], bindCredential: [bindPassword], authType: ['simple'],
    useTruststoreSpi: ['always'], startTls: ['false'], searchScope: ['2'], customUserSearchFilter: [filter],
    usernameLDAPAttribute: ['mail'], rdnLDAPAttribute: ['uid'], uuidLDAPAttribute: ['entryUUID'],
    userObjectClasses: ['inetOrgPerson, organizationalPerson'], pagination: ['true'], trustEmail: ['false'],
    fullSyncPeriod: [period], changedSyncPeriod: ['-1'],
  };
  const res = await admin(o, token, '/components', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, providerId: 'ldap', providerType: STORAGE, config }),
  });
  if (res.status === 400) throw new AzizError('validation.invalid');
  if (res.status !== 201) throw new AzizError('upstream.unavailable');
  const id = res.headers.get('location')?.split('/').pop();
  if (id) return decodeURIComponent(id);
  const created = await findByName(o, token, name);
  if (!created) throw new AzizError('upstream.unavailable');
  return created.id;
}

/** Essai de liaison du composant de l'organisation : refus ⇒ `connector.auth_failed`, injoignable ⇒ `upstream.unavailable`. */
export async function kcTestLdap(tenantId: TenantId, o: KcOptions): Promise<void> {
  const name = componentName(tenantId);
  const token = await serviceToken(o);
  const c = await findByName(o, token, name);
  if (!c) throw new AzizError('not_found');
  const err = await bindError(o, token, c);
  if (err) throw fail(err);
}

/**
 * Date de la dernière synchronisation (config `lastSync_FULL` / `lastSync_CHANGED`, secondes) et erreur réduite à un code.
 * Keycloak ne garde pas l'erreur de sa synchronisation périodique (journal seulement) : l'erreur vient d'un essai de liaison.
 */
export async function kcReadSyncStatus(componentId: string, o: KcOptions): Promise<KcSyncStatus> {
  const token = await serviceToken(o);
  const c = await getComponent(o, token, componentId);
  const out: KcSyncStatus = {};
  const last = Math.max(0, ...['lastSync_FULL', 'lastSync_CHANGED', 'lastSync'].map((k) => Number(c.config?.[k]?.[0] ?? 0) || 0));
  if (last > 0) out.lastSyncAt = new Date(last * 1000).toISOString();
  const err = await bindError(o, token, c);
  if (err) out.lastError = err;
  return out;
}

/** Supprime le composant ; absent (404) vaut succès. */
export async function kcRemoveComponent(componentId: string, o: KcOptions): Promise<void> {
  const token = await serviceToken(o);
  const res = await admin(o, token, `/components/${encodeURIComponent(componentId)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new AzizError('upstream.unavailable');
}
