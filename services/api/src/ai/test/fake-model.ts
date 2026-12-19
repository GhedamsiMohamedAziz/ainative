import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

// Faux serveur compatible OpenAI, réservé aux tests : écoute sur 127.0.0.1, port libre.
// Chaque requête `POST /v1/chat/completions` consomme le pas suivant du script.
export type FakeStep = { delayMs?: number } & (
  | { text: string }                                                  // texte (ou flux SSE si `stream: true`)
  | { toolCall: { name: string; args: Record<string, unknown> } }     // appel d'outil
  | { status: number }                                                // panne HTTP
  | { raw: string }                                                   // sortie invalide : corps rendu tel quel
);

export type FakeModel = {
  baseUrl: string;
  requests: unknown[];
  setScript: (script: FakeStep[]) => void;
  stop: () => Promise<void>;
};

const MODEL = 'fake-model';
// piggy: jetons estimés à 4 caractères près ; voie de montée : compteur exact si un test le demande
const tokens = (s: string) => Math.max(1, Math.ceil(s.length / 4));

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

// Trois fragments au plus, aucun vide.
function fragments(text: string): string[] {
  const size = Math.max(1, Math.ceil(text.length / 3));
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length > 0 ? out : [''];
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

export async function startFakeModel(script: FakeStep[]): Promise<FakeModel> {
  let steps = [...script];
  const requests: unknown[] = [];

  const server = createServer((req, res) => {
    void handle(req, res).catch(() => { if (!res.headersSent) json(res, 500, { error: { message: 'fake-model' } }); else res.end(); });
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    // Pas de connexion gardée : après stop(), le client ouvre une connexion neuve et reçoit ECONNREFUSED.
    res.shouldKeepAlive = false;
    if (req.method === 'GET' && req.url === '/v1/models') {
      json(res, 200, { object: 'list', data: [{ id: MODEL, object: 'model', owned_by: 'test' }] });
      return;
    }
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
      json(res, 404, { error: { message: 'not found' } });
      return;
    }
    const raw = await readBody(req);
    let body: { stream?: boolean };
    try { body = JSON.parse(raw) as { stream?: boolean }; } catch { json(res, 400, { error: { message: 'invalid json' } }); return; }
    requests.push(body);

    const step = steps.shift();
    if (!step) { json(res, 500, { error: { message: 'script épuisé' } }); return; }
    if (step.delayMs) await setTimeout(step.delayMs);
    if ('status' in step) { json(res, step.status, { error: { message: `status ${step.status}` } }); return; }
    if ('raw' in step) { res.writeHead(200, { 'content-type': 'application/json' }).end(step.raw); return; }

    const usage = { prompt_tokens: tokens(raw), completion_tokens: 0, total_tokens: 0 };
    const toolCalls = 'toolCall' in step
      ? [{ id: 'call_1', type: 'function', function: { name: step.toolCall.name, arguments: JSON.stringify(step.toolCall.args) } }]
      : undefined;
    const text = 'text' in step ? step.text : '';
    usage.completion_tokens = tokens(text || JSON.stringify(toolCalls));
    usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;
    const finish = toolCalls ? 'tool_calls' : 'stop';
    const base = { id: 'chatcmpl-fake', created: Math.floor(Date.now() / 1000), model: MODEL };

    if (!body.stream) {
      const message = toolCalls ? { role: 'assistant', content: null, tool_calls: toolCalls } : { role: 'assistant', content: text };
      json(res, 200, { ...base, object: 'chat.completion', choices: [{ index: 0, message, finish_reason: finish }], usage });
      return;
    }

    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    const send = (delta: object, finish_reason: string | null, extra: object = {}) =>
      res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }], ...extra })}\n\n`);
    if (toolCalls) send({ role: 'assistant', tool_calls: toolCalls.map((c, index) => ({ index, ...c })) }, null);
    else for (const f of fragments(text)) send({ content: f }, null);
    send({}, finish, { usage });
    res.end('data: [DONE]\n\n');
  }

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  let stopped = false;

  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    requests,
    setScript: (s) => { steps = [...s]; },
    stop: async () => {
      if (stopped) return;
      stopped = true;
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
