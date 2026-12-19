// Boîte d'envoi des résultats de tâches navigateur (A-7.4, R19) : P4-T042.
// Un résultat sans réponse 204 attend ici et repart au sondage suivant ; rejouer R19 est sûr. Aucune valeur n'est journalisée.
import { ExtensionApiError } from '../lib/api.js';
import { OUTBOX_MAX, OUTBOX_MAX_AGE_HOURS } from '../lib/constants.js';
import { getKey, setKey, type BrowserTaskResult, type OutboxEntry } from '../lib/storage.js';

export type { OutboxEntry };

export async function outboxAdd(taskId: string, result: BrowserTaskResult): Promise<void> {
  const box = ((await getKey('outbox')) ?? []).filter((e) => e.taskId !== taskId);
  box.push({ taskId, result, savedAt: new Date().toISOString() });
  await setKey('outbox', box.slice(-OUTBOX_MAX));
}

/** `send` lève `ExtensionApiError` sur une réponse d'erreur ; `404` et `410` retirent l'entrée, toute autre erreur la garde. */
export async function outboxFlush(send: (taskId: string, result: BrowserTaskResult) => Promise<void>): Promise<{ sent: number; kept: number; dropped: number }> {
  const box = (await getKey('outbox')) ?? [];
  const oldest = Date.now() - OUTBOX_MAX_AGE_HOURS * 3600_000;
  const keep: OutboxEntry[] = [];
  let sent = 0;
  let dropped = 0;
  for (const entry of box) {
    if (Date.parse(entry.savedAt) < oldest) { dropped++; continue; }
    try {
      await send(entry.taskId, entry.result);
      sent++;
    } catch (e) {
      if (e instanceof ExtensionApiError && (e.status === 404 || e.status === 410)) dropped++;
      else keep.push(entry);
    }
  }
  // Une entrée ajoutée pendant les envois est gardée : on relit la boîte avant d'écrire.
  const id = (e: OutboxEntry): string => `${e.taskId}@${e.savedAt}`;
  const seen = new Set(box.map(id));
  const fresh = ((await getKey('outbox')) ?? []).filter((e) => !seen.has(id(e)));
  await setKey('outbox', [...keep.filter((k) => !fresh.some((f) => f.taskId === k.taskId)), ...fresh].slice(-OUTBOX_MAX));
  return { sent, kept: keep.length, dropped };
}
