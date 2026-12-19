// Stockage typé de l'extension : les 9 clés de A-7.4, chacune liée à sa zone : P4-T042.
// Aucun jeton, aucune valeur de paramètre dans `local`, sauf le résultat en attente d'envoi (`outbox`).
import type { ErrorCode, RecordedEvent } from './messages.js';

// piggy: type provisoire en attendant le type partagé (P4-T001) ; voie de montée : import type depuis @aziz/shared.
export type BrowserTaskResult = { status: 'done' | 'failed' | 'needs_help' | 'uncertain'; failedStepId?: string; reason?: ErrorCode;
  extracted?: Record<string, string>; stepLog: { stepId: string; outcome: 'ok' | 'error' | 'skipped'; ms: number }[] };

export type OutboxEntry = { taskId: string; result: BrowserTaskResult; savedAt: string };

export type StorageValues = {
  cellHost: string;
  tenantId: string;
  outbox: OutboxEntry[];
  tokens: { accessToken: string; refreshToken: string; expiresAt: number };
  pkce: { verifier: string; state: string };
  config: { allowedOrigins: string[]; pollSeconds: number; minExtensionVersion: string; fetchedAt: string };
  // piggy: forme de la liste de R17 non typée ici ; voie de montée : type de la sortie de R17 quand P4-T043 la consomme.
  tasks: unknown[];
  replay: { taskId: string; tabId: number; stepIndex: number; status: string; log: BrowserTaskResult['stepLog']; submitted: boolean; extracted: Record<string, string> };
  recording: { tabId: number; origin: string; startedAt: string; events: RecordedEvent[] };
};
export type StorageKey = keyof StorageValues;

export const STORAGE_ZONES: Readonly<Record<StorageKey, 'local' | 'session'>> = {
  cellHost: 'local', tenantId: 'local', outbox: 'local',
  tokens: 'session', pkce: 'session', config: 'session', tasks: 'session', replay: 'session', recording: 'session',
};

function zone(key: string): chrome.storage.StorageArea {
  if (!Object.hasOwn(STORAGE_ZONES, key)) throw new Error('unknown_key');
  return chrome.storage[STORAGE_ZONES[key as StorageKey]];
}

export async function getKey<K extends StorageKey>(key: K): Promise<StorageValues[K] | undefined> {
  const area = zone(key);
  return (await area.get(key))[key] as StorageValues[K] | undefined;
}

export async function setKey<K extends StorageKey>(key: K, value: StorageValues[K]): Promise<void> {
  await zone(key).set({ [key]: value });
}

export async function removeKey(key: StorageKey): Promise<void> {
  await zone(key).remove(key);
}
