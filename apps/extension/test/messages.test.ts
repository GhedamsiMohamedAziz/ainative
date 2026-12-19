// Messages fermés entre contextes de l'extension (B-6.4) : P4-T008.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMessage, MESSAGE_TYPES } from '../src/lib/messages.js';

test('type de message inconnu ignoré', () => {
  assert.equal(isMessage({ type: 'replay.hack' }), false);
  assert.equal(isMessage({ type: 'replay.start', taskId: 'x' }), true);
  assert.equal(MESSAGE_TYPES.length, 20);
  for (const bad of [null, 'replay.start', 42, {}, { type: 'replay.start' }, { type: 'replay.start', taskId: 1 }, { type: 'task.decide', taskId: 'x', decision: 'maybe' },
    { type: 'record.start', tabId: '1' }, { type: 'record.mark', mark: 'click' }, { type: 'player.run', step: {}, origins: 'https://a.example' },
    { type: 'player.run', step: { id: 's1', action: 'click' }, origins: [], value: true }, { type: 'recorder.arm', mark: 'x' }, { type: 'recorder.event' },
    { type: 'toString' }, { type: '__proto__' }]) {
    assert.equal(isMessage(bad), false, JSON.stringify(bad));
  }
  for (const ok of [{ type: 'session.get' }, { type: 'session.setup', cellHost: 'aziz.example.tn' }, { type: 'task.decide', taskId: 'x', decision: 'reject' },
    { type: 'record.start', tabId: 3 }, { type: 'record.mark', mark: 'extract' }, { type: 'player.run', step: { id: 's1', action: 'click' }, value: 4, origins: ['https://a.example'] },
    { type: 'recorder.arm' }, { type: 'recorder.event', event: { kind: 'click', ms: 1, url: 'https://a.example/', topOrigin: 'https://a.example' } }]) {
    assert.equal(isMessage(ok), true, JSON.stringify(ok));
  }
});
