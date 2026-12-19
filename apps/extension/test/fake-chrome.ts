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
