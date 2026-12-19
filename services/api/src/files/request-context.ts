import { AsyncLocalStorage } from 'node:async_hooks';

// Contexte d'une requête : jeton de l'appelant (identité auprès d'OpenCloud) et sortie du flux de l'assistant.
// Seul point du dépôt qui expose le jeton de l'appelant.
type RequestContext = { bearer?: string; onDelta?: (text: string) => void };

const store = new AsyncLocalStorage<RequestContext>();

export function withRequestContext<T>(ctx: RequestContext, fn: () => Promise<T>): Promise<T> {
  return store.run(ctx, fn);
}

export function callerBearer(): string | undefined {
  return store.getStore()?.bearer;
}

export function currentOnDelta(): ((text: string) => void) | undefined {
  return store.getStore()?.onDelta;
}
