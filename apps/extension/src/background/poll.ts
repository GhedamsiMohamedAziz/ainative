// Sondage des tâches navigateur par alarme (R16, R17), pastille de l'icône (D-3.9), vidage de la boîte d'envoi : P4-T043.
// piggy: `docs/adr/spikes/S7-resultat.md` absent (P4-T010 non faite), le sondage par alarme est retenu comme le décrivent les tests du bloc ;
// voie de montée : si S7 retient le repli, `startPolling` ne crée plus d'alarme et `pollOnce` n'est appelé qu'à l'ouverture du panneau.
import { apiFetch } from '../lib/api.js';
import { POLL_MIN_SECONDS } from '../lib/constants.js';
import { t } from '../lib/i18n.js';
import { getKey, setKey } from '../lib/storage.js';
import { getAccessToken } from './auth.js';
import { outboxFlush } from './outbox.js';

export const POLL_ALARM = 'poll';

// piggy: type provisoire de l'élément de R17 en attendant le type partagé (P4-T001) ; voie de montée : import type depuis @aziz/shared.
export type TaskItem = { taskId: string; approvalId: string; status: string; skill: { skillId: string; version: number; digest: string; name: string };
  steps: unknown; params: Record<string, string | number>; expiresAt: string; createdAt: string; claimedAt?: string };

export type SessionState = 'unset' | 'signed_out' | 'no_tenant' | 'ready' | 'blocked';

const GREY = '#6B6B6B';

/** Pastille de l'icône (D-3.9) ; le rejeu (`▶`) est posé par le contrôleur de rejeu. */
export async function showBadge(state: 'signed_out' | 'blocked' | 'ready', count = 0): Promise<void> {
  const [text, color, key] =
    state === 'signed_out' ? ['!', GREY, 'extension.badge.signedOut']
    : state === 'blocked' ? ['!', GREY, 'extension.badge.blocked']
    : count > 0 ? [count > 99 ? '99+' : String(count), '#B3261E', 'extension.badge.tasks']
    : ['', undefined, 'extension.badge.idle'];
  await chrome.action.setBadgeText({ text });
  if (color) await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setTitle({ title: t(key) });
}

/** `x.y.z` comparés nombre par nombre. */
function older(installed: string, min: string): boolean {
  const a = installed.split('.').map(Number);
  const b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}

const blocked = (config: { minExtensionVersion: string } | undefined): boolean =>
  !!config && older(chrome.runtime.getManifest().version, config.minExtensionVersion);

/** État de session déduit du stockage (A-6.8). */
export async function sessionState(): Promise<SessionState> {
  if (!(await getKey('cellHost'))) return 'unset';
  if (!(await getKey('tokens'))) return 'signed_out';
  if (!(await getKey('tenantId'))) return 'no_tenant';
  return blocked(await getKey('config')) ? 'blocked' : 'ready';
}

export async function startPolling(pollSeconds: number): Promise<void> {
  await chrome.alarms.create(POLL_ALARM, { periodInMinutes: Math.max(POLL_MIN_SECONDS, pollSeconds) / 60 });
}

export async function stopPolling(): Promise<void> {
  await chrome.alarms.clear(POLL_ALARM);
}

const base = (tenantId: string): string => `/api/v1/tenants/${encodeURIComponent(tenantId)}/extension`;

/** R16 : écrit `config` ; version trop ancienne ⇒ `blocked`, alarme supprimée ; sinon alarme de sondage créée. */
export async function loadConfig(): Promise<SessionState> {
  const tenantId = await getKey('tenantId');
  if (!tenantId || !(await getAccessToken())) return sessionState();
  const c = await apiFetch<{ allowedOrigins: string[]; pollSeconds: number; minExtensionVersion: string }>(`${base(tenantId)}/config`);
  const config = { allowedOrigins: c.allowedOrigins, pollSeconds: c.pollSeconds, minExtensionVersion: c.minExtensionVersion, fetchedAt: new Date().toISOString() };
  await setKey('config', config);
  if (blocked(config)) {
    await stopPolling();
    await showBadge('blocked');
    return 'blocked';
  }
  await startPolling(config.pollSeconds);
  return 'ready';
}

/** R17 : liste écrite sous `tasks`, pastille, puis vidage de la boîte d'envoi. Rend la liste ; rien n'est appelé hors de l'état `ready`. */
export async function pollOnce(): Promise<TaskItem[]> {
  const tenantId = await getKey('tenantId');
  if (!tenantId || !(await getAccessToken())) return [];
  if (!(await getKey('config')) && (await loadConfig()) !== 'ready') return [];
  if (blocked(await getKey('config'))) {
    await showBadge('blocked');
    return [];
  }
  // piggy: première page seulement (50 éléments) ; voie de montée : suivre `nextCursor`.
  const { items } = await apiFetch<{ items: TaskItem[] }>(`${base(tenantId)}/tasks?limit=50`);
  await setKey('tasks', items);
  await showBadge('ready', items.filter((i) => i.status === 'queued' || i.status === 'needs_help').length);
  await outboxFlush((taskId, result) => apiFetch(`${base(tenantId)}/tasks/${encodeURIComponent(taskId)}/result`, { method: 'POST', body: result }));
  return items;
}
