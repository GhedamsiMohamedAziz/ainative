// Commande `web` (A.3.4) : requestId, contexte, gestionnaire d'erreurs, journal, sondes, greffons des modules, catalogue des routes.
import { randomBytes } from 'node:crypto';
import Fastify, { LogController, type FastifyError, type FastifyInstance } from 'fastify';
import { AzizError, ERRORS, isUuid, toApiError, type Action, type ResourceType, type Subject } from '@aziz/shared';
import type { Config } from './config.js';
import { modules as allModules, type ApiModule } from './modules.js';
import { currentContext, runInContext } from './platform/auth/context.js';

export type RouteRight = { action: Action; type: ResourceType } | 'none' | 'authenticated' | 'operator';
export type RouteEntry = { method: string; url: string; right: RouteRight };
export type BuildOptions = { modules?: readonly ApiModule[]; logStream?: { write(line: string): void } };

declare module 'fastify' {
  interface FastifyContextConfig { right: RouteRight }
  interface FastifyRequest { subject?: Subject } // posé par la garde (P1-T023)
}

const BODY_LIMIT = 1_048_576;
const catalogs = new WeakMap<FastifyInstance, RouteEntry[]>();

// Catalogue des routes de l'application, lu par le test générique (routes-cross-tenant).
export const routeCatalog = (app: FastifyInstance): readonly RouteEntry[] => catalogs.get(app) ?? [];

const isRight = (r: unknown): r is RouteRight =>
  r === 'none' || r === 'authenticated' || r === 'operator' ||
  (typeof r === 'object' && r !== null && typeof (r as { action?: unknown }).action === 'string' && typeof (r as { type?: unknown }).type === 'string');

// piggy: UUID v7 écrit ici tant que newId (platform/db/ids.ts, P1-T013) n'est pas sur la branche ; le remplacer par newId à la réunion
function uuidv7(): string {
  const b = randomBytes(16);
  b.writeUIntBE(Date.now(), 0, 6);
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Erreur Fastify → AzizError ; validation : pointeur JSON du premier champ fautif.
function asAzizError(err: FastifyError): unknown {
  const first = err.validation?.[0];
  if (first) {
    const p = first.params as { missingProperty?: string; additionalProperty?: string };
    const field = p.missingProperty ?? p.additionalProperty;
    return new AzizError('validation.invalid', { details: { path: first.instancePath + (field ? `/${field}` : '') } });
  }
  if (err.statusCode === 413) return new AzizError('source.too_large', { details: { limitBytes: BODY_LIMIT } });
  if (err.statusCode && err.statusCode < 500) return new AzizError('validation.invalid'); // JSON illisible, type de contenu refusé
  return err;
}

export async function buildApp(config: Config, opts: BuildOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel, base: null, ...(opts.logStream && { stream: opts.logStream }) },
    logController: new LogController({ disableRequestLogging: true, requestIdLogLabel: 'requestId' }),
    genReqId: (req) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && isUuid(h) ? h : uuidv7();
    },
    bodyLimit: BODY_LIMIT,
    // B.1.1 règle 6 : un champ inconnu est une erreur, jamais retiré en silence.
    ajv: { customOptions: { removeAdditional: false } },
  });
  const catalog: RouteEntry[] = [];
  catalogs.set(app, catalog);

  app.addHook('onRoute', (r) => {
    const right = r.config?.right;
    if (!isRight(right)) throw new Error(`route sans config.right : ${String(r.method)} ${r.url}`);
    for (const method of [r.method].flat()) catalog.push({ method, url: r.url, right });
  });

  app.addHook('onRequest', (req, reply, done) => {
    reply.header('x-request-id', req.id).header('cache-control', 'no-store');
    runInContext({ requestId: req.id, via: 'api' }, done);
  });

  // Une ligne par requête (B.1.1 règle 13), sans corps, valeur de requête ni en-tête ; /healthz n'écrit rien (P1-H01).
  app.addHook('onResponse', (req, reply, done) => {
    const route = req.routeOptions.url ?? null;
    if (route !== '/healthz') {
      const ctx = currentContext();
      req.log.info({
        tenantId: ctx?.tenantId ?? null, route, method: req.method, status: reply.statusCode,
        ms: Math.round(reply.elapsedTime), subjectKind: req.subject?.kind ?? null, via: ctx?.via ?? 'api',
      });
    }
    done();
  });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    const body = toApiError(asAzizError(err), req.id);
    // Pile sans sa première ligne : le message d'une exception peut porter une valeur (D.8.1).
    if (body.code === 'internal') req.log.error({ stack: err.stack?.split('\n').slice(1).join('\n') ?? '' });
    return reply.status(ERRORS[body.code]!.status).send(body);
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send(toApiError(new AzizError('not_found'))));

  app.get('/healthz', { config: { right: 'none' } }, async () => ({ status: 'ok' }));
  for (const m of opts.modules ?? allModules) {
    if (m.routes) await app.register(m.routes);
    m.registerTools?.();
  }
  await app.ready();
  return app;
}

export async function run(config: Config): Promise<number> {
  const app = await buildApp(config);
  await app.listen({ port: config.httpPort, host: '0.0.0.0' });
  // piggy: arrêt simple à SIGTERM ou SIGINT ; /readyz à 503 et délai de grâce arrivent avec P1-T055
  await new Promise((resolve) => { process.once('SIGTERM', resolve); process.once('SIGINT', resolve); });
  await app.close();
  return 0;
}
