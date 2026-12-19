// Faux `chrome` partagé des tests de l'extension (chapitre C, 0.2) : P4-T042. Ne sort jamais de test/.

type Area = {
  data: Map<string, unknown>;
  /** Clés écrites, dans l'ordre (contrôle « aucun jeton dans storage.local »). */
  writes: string[];
  get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
  clear(): Promise<void>;
};

function area(): Area {
  const data = new Map<string, unknown>();
  const writes: string[] = [];
  const list = (k: string | string[]): string[] => (Array.isArray(k) ? k : [k]);
  return {
    data,
    writes,
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const k of keys == null ? [...data.keys()] : list(keys)) if (data.has(k)) out[k] = structuredClone(data.get(k));
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) { data.set(k, structuredClone(v)); writes.push(k); }
    },
    async remove(keys) { for (const k of list(keys)) data.delete(k); },
    async clear() { data.clear(); },
  };
}

export type FakeChrome = { storage: { local: Area; session: Area }; i18n: { getMessage(name: string, subs?: string[]): string }; runtime: { id: string } };

/** Pose un faux `chrome` global neuf ; `uninstallFakeChrome()` le retire. */
export function installFakeChrome(): FakeChrome {
  const fake: FakeChrome = {
    storage: { local: area(), session: area() },
    i18n: { getMessage: () => '' },
    runtime: { id: 'aziz-extension-test' },
  };
  (globalThis as { chrome?: unknown }).chrome = fake;
  return fake;
}

export function uninstallFakeChrome(): void {
  delete (globalThis as { chrome?: unknown }).chrome;
}

// --- P4-T043 : `identity`, `alarms`, `action`, `runtime.getManifest`, et faux serveur sur 127.0.0.1 (ajout). ---
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FakeAuthApis = {
  identity: {
    /** Adresses ouvertes par `launchWebAuthFlow`, dans l'ordre. */
    launched: string[];
    /** Réponse du faux fournisseur : adresse de retour, ou erreur (connexion annulée). */
    respond: (url: string) => string | Promise<string>;
    getRedirectURL(path?: string): string;
    launchWebAuthFlow(details: { url: string; interactive?: boolean }): Promise<string | undefined>;
  };
  alarms: {
    data: Map<string, { name: string; periodInMinutes?: number; delayInMinutes?: number }>;
    create(name: string, info: { periodInMinutes?: number; delayInMinutes?: number }): Promise<void>;
    clear(name: string): Promise<boolean>;
    get(name: string): Promise<{ name: string; periodInMinutes?: number } | undefined>;
  };
  action: {
    badge: { text: string; color?: string; title?: string };
    setBadgeText(d: { text: string }): Promise<void>;
    setBadgeBackgroundColor(d: { color: string }): Promise<void>;
    setTitle(d: { title: string }): Promise<void>;
  };
  manifestVersion: string;
};

/** Ajoute au faux `chrome` posé par `installFakeChrome()` les API de connexion, d'alarme et de pastille. */
export function addAuthApis(fake: FakeChrome, manifestVersion = '0.1.0'): FakeChrome & FakeAuthApis {
  const extra: FakeAuthApis = {
    identity: {
      launched: [],
      respond: () => { throw new Error('The user did not approve access.'); },
      getRedirectURL: (path = '') => `https://${fake.runtime.id}.chromiumapp.org/${path}`,
      async launchWebAuthFlow(details) { extra.identity.launched.push(details.url); return extra.identity.respond(details.url); },
    },
    alarms: {
      data: new Map(),
      async create(name, info) { extra.alarms.data.set(name, { name, ...info }); },
      async clear(name) { return extra.alarms.data.delete(name); },
      async get(name) { return extra.alarms.data.get(name); },
    },
    action: {
      badge: { text: '' },
      async setBadgeText(d) { extra.action.badge.text = d.text; },
      async setBadgeBackgroundColor(d) { extra.action.badge.color = d.color; },
      async setTitle(d) { extra.action.badge.title = d.title; },
    },
    manifestVersion,
  };
  const out = Object.assign(fake, extra);
  Object.assign(fake.runtime, { getManifest: () => ({ manifest_version: 3, name: 'aziz', version: out.manifestVersion }) });
  return out;
}

export type Seen = { url: string; method: string; auth: string | undefined; body: string };

/**
 * Faux serveur `node:http` sur 127.0.0.1 ; `fetch` vers `https://<hôte>` de `hosts` y est redirigé.
 * `close()` rend `fetch` et ferme le serveur.
 */
export async function startFakeServer(hosts: string[], handler: (req: IncomingMessage, res: ServerResponse, body: string) => void): Promise<{ seen: Seen[]; close(): Promise<void> }> {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => { body += c.toString(); });
    req.on('end', () => handler(req, res, body));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    let url = String(input);
    seen.push({ url, method: init?.method ?? 'GET', auth: new Headers(init?.headers).get('authorization') ?? undefined, body: String(init?.body ?? '') });
    for (const h of hosts) url = url.replace(`https://${h}`, `${local}/${h}`);
    return realFetch(url, init);
  };
  return {
    seen,
    close: () => new Promise((ok) => { globalThis.fetch = realFetch; server.close(() => ok()); server.closeAllConnections(); }),
  };
}
