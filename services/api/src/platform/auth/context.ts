// Contexte de requête ou de tâche (A.3.4) : lu par le journal, `append` et `subjectForRun`.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { RunId, TenantId, Via } from '@aziz/shared';

export type RequestContext = { requestId: string; tenantId?: TenantId; runId?: RunId; via: Via };

const store = new AsyncLocalStorage<RequestContext>();

export const runInContext = <T>(ctx: RequestContext, fn: () => T): T => store.run(ctx, fn);
export const currentContext = (): RequestContext | undefined => store.getStore();
