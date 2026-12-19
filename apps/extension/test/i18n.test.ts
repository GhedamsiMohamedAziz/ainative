// Textes de l'extension par chrome.i18n : P4-T008.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { t } from '../src/lib/i18n.js';

test('clé du référentiel vers nom de message Chrome', () => {
  const calls: unknown[][] = [];
  const known: Record<string, string> = { extension_tasks_acceptButton: 'Accepter et commencer', extension_tasks_title: 'Tâches navigateur ($1)' };
  (globalThis as { chrome?: unknown }).chrome = {
    i18n: { getMessage: (name: string, subs?: string[]) => { calls.push([name, subs]); return (known[name] ?? '').replace('$1', subs?.[0] ?? ''); } },
  };
  try {
    assert.equal(t('extension.tasks.acceptButton'), 'Accepter et commencer');
    assert.deepEqual(calls[0], ['extension_tasks_acceptButton', undefined]);
    assert.equal(t('extension.tasks.title', '3'), 'Tâches navigateur (3)');
    assert.deepEqual(calls[1], ['extension_tasks_title', ['3']]);
    assert.equal(t('extension.inconnue.cle'), 'extension.inconnue.cle');
  } finally {
    delete (globalThis as { chrome?: unknown }).chrome;
  }
});
