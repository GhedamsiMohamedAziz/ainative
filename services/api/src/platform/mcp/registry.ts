// Registre des outils MCP (B.2.2) : registerTool() contrôle chaque déclaration au démarrage.
import { isDeepStrictEqual } from 'node:util';
import { ALL_SCOPES } from '@aziz/shared';
import type { Action, ApprovalId, ApprovalRequest, ResourceRef, Scope, Subject, ToolCallContext, ToolSpec } from '@aziz/shared';
import type { Tx } from '../../modules.js';

export type ToolCallPlan = { action: Action; resource: ResourceRef; extraScopes?: Scope[]; sink?: ToolSpec['sink'] };
export type ApprovalDraft = Pick<ApprovalRequest, 'kind' | 'resource' | 'summaryKey' | 'summaryParams' | 'sensitive'>
  & Partial<Pick<ApprovalRequest, 'preview' | 'approvers' | 'batchId'>>;
export type ToolHooks<I> = {
  describe?(subject: Subject, input: I): ToolCallPlan;            // pur, synchrone, sans accès à la base ; appelé au temps 3
  approval?(tx: Tx, subject: Subject, tool: string, input: I, ctx: ToolCallContext & { pendingApprovalId: ApprovalId }): Promise<ApprovalDraft>;
                                                              // appelé au temps 5, dans la transaction qui crée l'approbation
  outsideEffect?: boolean };                                  // vrai : l'effet sort de la base ; deux transactions, jamais rejoué
export type ToolHandler<I, O> = (subject: Subject, input: I, ctx: ToolCallContext) => Promise<O>;
export type RegisteredTool = { spec: ToolSpec; handler: ToolHandler<unknown, unknown>; hooks: ToolHooks<unknown> };

const SERVERS = ['workspace', 'data', 'agents', 'browser', 'mail'];
const IDEMPOTENCY_KEY = { type: 'string', minLength: 8, maxLength: 200 };
// État en mémoire permis par N-07 : reconstruit au démarrage par registerTools() de chaque module.
const tools = new Map<string, RegisteredTool>();

function check(spec: ToolSpec): void {
  const fail = (rule: number, why: string): never => { throw new Error(`registerTool(${spec.name}) : règle ${rule} : ${why}`); };
  const input = spec.inputSchema as { type?: unknown; additionalProperties?: unknown; description?: unknown;
    required?: unknown; properties?: Record<string, unknown> };
  if (!/^[a-z]+\.[a-z]+(_[a-z]+)*$/.test(spec.name)) fail(1, 'nom hors de la forme serveur.verbe_objet');
  if (tools.has(spec.name)) fail(1, 'outil déjà enregistré');
  if (!SERVERS.includes(spec.server)) fail(2, `serveur inconnu ${String(spec.server)}`);
  if (input.type !== 'object' || input.additionalProperties !== false) fail(3, 'inputSchema doit être un objet fermé (additionalProperties: false)');
  if (typeof input.description !== 'string' || input.description.length === 0 || input.description.length > 1024) {
    fail(3, 'inputSchema.description vide ou de plus de 1 024 caractères');
  }
  if (spec.writes && !(Array.isArray(input.required) && input.required.includes('idempotencyKey')
    && isDeepStrictEqual(input.properties?.idempotencyKey, IDEMPOTENCY_KEY))) {
    fail(4, 'idempotencyKey requis, { type: string, minLength: 8, maxLength: 200 }');
  }
  if (spec.sink === 'external' && spec.approval !== 'always') fail(5, "puits externe sans approval: 'always'");
  if (!spec.writes && (spec.approval !== 'never' || spec.sink !== 'none')) fail(6, "outil de lecture : approval 'never' et sink 'none'");
  const unknown = spec.scopes.filter((s) => !(ALL_SCOPES as readonly string[]).includes(s));
  if (unknown.length > 0) fail(7, `portée inconnue ${unknown.join(', ')}`);
  if ((spec.outputSchema as { type?: unknown }).type !== 'object') fail(8, 'outputSchema doit être de type object');
}

export function registerTool<I, O>(spec: ToolSpec, handler: ToolHandler<I, O>, hooks: ToolHooks<I> = {}): void {
  check(spec);
  tools.set(spec.name, { spec, handler, hooks } as RegisteredTool);
}

export function getTool(name: string): RegisteredTool | undefined {
  return tools.get(name);
}

export function listTools(server: ToolSpec['server']): RegisteredTool[] {
  return [...tools.values()].filter((t) => t.spec.server === server);
}

export function resetRegistryForTests(): void {
  if (process.env.NODE_ENV !== 'test') throw new Error('resetRegistryForTests : réservé à NODE_ENV=test');
  tools.clear();
}
