import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeModel } from './fake-model.js';

const corps = (o: object) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
const question = { model: 'm', messages: [{ role: 'user', content: 'salut' }] };

test('texte simple', async (t) => {
  const fm = await startFakeModel([{ text: 'bonjour' }]);
  t.after(() => fm.stop());
  const r = await fetch(`${fm.baseUrl}/chat/completions`, corps(question));
  assert.equal(r.status, 200);
  const j = await r.json() as { choices: { message: { content: string } }[]; usage: { prompt_tokens: number } };
  assert.equal(j.choices[0]?.message.content, 'bonjour');
  assert.ok(j.usage.prompt_tokens > 0);
  assert.equal(fm.requests.length, 1);
  assert.deepEqual(fm.requests[0], question);
  const m = await fetch(`${fm.baseUrl}/models`);
  assert.equal(((await m.json()) as { data: unknown[] }).data.length, 1);
});

test('flux', async (t) => {
  const fm = await startFakeModel([{ text: 'bonjour à tous' }]);
  t.after(() => fm.stop());
  const r = await fetch(`${fm.baseUrl}/chat/completions`, corps({ ...question, stream: true }));
  assert.match(r.headers.get('content-type') ?? '', /text\/event-stream/);
  const lignes = (await r.text()).split('\n').filter((l) => l.startsWith('data:'));
  assert.equal(lignes.at(-1), 'data: [DONE]');
  const fragments = lignes.slice(0, -1).map((l) => JSON.parse(l.slice(5)) as { choices: { delta: { content?: string } }[] });
  assert.ok(fragments.length >= 2);
  assert.equal(fragments.map((f) => f.choices[0]?.delta.content ?? '').join(''), 'bonjour à tous');
});

test('outil et panne', async (t) => {
  const fm = await startFakeModel([{ toolCall: { name: 'files_read', args: { fileId: 'x' } } }]);
  t.after(() => fm.stop());
  const r = await fetch(`${fm.baseUrl}/chat/completions`, corps(question));
  const j = await r.json() as { choices: { message: { tool_calls: { function: { name: string; arguments: string } }[] } }[] };
  const appel = j.choices[0]?.message.tool_calls[0]?.function;
  assert.equal(appel?.name, 'files_read');
  assert.deepEqual(JSON.parse(appel?.arguments ?? ''), { fileId: 'x' });

  fm.setScript([{ status: 503 }]);
  assert.equal((await fetch(`${fm.baseUrl}/chat/completions`, corps(question))).status, 503);

  await fm.stop();
  await assert.rejects(fetch(`${fm.baseUrl}/chat/completions`, corps(question)), (e: Error) => {
    assert.equal((e.cause as { code?: string }).code, 'ECONNREFUSED');
    return true;
  });
});
