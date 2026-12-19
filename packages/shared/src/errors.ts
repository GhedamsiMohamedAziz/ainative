// Liste fermée des codes d'erreur : référentiel 9.1 (code → statut HTTP, rejouable).
export type ErrorCode = string;

import type { ApprovalId, RunId } from './ids.js';
import type { ResourceRef } from './resource-ref.js';

export type ApiError = {
  code: ErrorCode; messageKey: string; retryable: boolean; resource?: ResourceRef;
  runId?: RunId; approvalId?: ApprovalId; details?: Record<string, string | number | boolean>;
};

export const ERRORS: Readonly<Record<ErrorCode, { status: number; retryable: boolean }>> = {
  'auth.unauthenticated': { status: 401, retryable: false },
  'auth.token_expired': { status: 401, retryable: true },
  'auth.mfa_required': { status: 403, retryable: false },
  'forbidden.cross_tenant': { status: 404, retryable: false },
  'forbidden.role': { status: 403, retryable: false },
  'forbidden.scope': { status: 403, retryable: false },
  'forbidden.grant': { status: 403, retryable: false },
  'forbidden.policy': { status: 403, retryable: false },
  'forbidden.agent_inactive': { status: 403, retryable: false },
  'forbidden.agent_cannot_approve': { status: 403, retryable: false },
  'not_found': { status: 404, retryable: false },
  'validation.invalid': { status: 400, retryable: false },
  'conflict.version': { status: 409, retryable: false },
  'conflict.duplicate': { status: 409, retryable: false },
  'conflict.idempotency_mismatch': { status: 409, retryable: false },
  'approval.required': { status: 403, retryable: false },
  'approval.rejected': { status: 403, retryable: false },
  'approval.expired': { status: 410, retryable: false },
  'approval.digest_mismatch': { status: 409, retryable: false },
  'approval.consumed': { status: 409, retryable: false },
  'approval.sensitive_in_batch': { status: 409, retryable: false },
  'budget.exceeded': { status: 429, retryable: false },
  'quota.exceeded': { status: 429, retryable: false },
  'rate.limited': { status: 429, retryable: true },
  'model.unavailable': { status: 503, retryable: true },
  'model.policy_blocked': { status: 403, retryable: false },
  'model.invalid_output': { status: 502, retryable: true },
  'source.too_large': { status: 413, retryable: false },
  'source.unsupported': { status: 415, retryable: false },
  'source.corrupt': { status: 422, retryable: false },
  'source.no_text_layer': { status: 422, retryable: false },
  'file.infected': { status: 422, retryable: false },
  'data.query_rejected': { status: 400, retryable: false },
  'data.query_timeout': { status: 408, retryable: true },
  'data.row_limit': { status: 413, retryable: false },
  'data.constraint': { status: 422, retryable: false },
  'plan.invalid': { status: 422, retryable: false },
  'plan.digest_mismatch': { status: 409, retryable: false },
  'migration.has_dependents': { status: 409, retryable: false },
  'run.not_cancellable': { status: 409, retryable: false },
  'step.uncertain': { status: 409, retryable: false },
  'page.changed': { status: 409, retryable: false },
  'site.not_allowed': { status: 403, retryable: false },
  'task.expired': { status: 410, retryable: false },
  'upstream.unavailable': { status: 502, retryable: true },
  'internal': { status: 500, retryable: true },
  // Ajout P6 (P6/B 0.2).
  'connector.auth_failed': { status: 422, retryable: false },
  'brick.not_enabled': { status: 409, retryable: false },
  'signup.code_invalid': { status: 422, retryable: false },
  'retention.held': { status: 409, retryable: false },
  'einvoice.rejected': { status: 422, retryable: false },
};

type ErrorFields = Omit<ApiError, 'code' | 'messageKey' | 'retryable'>;

export class AzizError extends Error {
  readonly code: ErrorCode;
  readonly fields: ErrorFields;
  constructor(code: ErrorCode, fields: ErrorFields = {}) {
    if (!Object.hasOwn(ERRORS, code)) throw new TypeError(`code d'erreur inconnu : ${code}`);
    super(code);
    this.name = 'AzizError';
    this.code = code;
    this.fields = fields;
  }
}

// Une exception inconnue devient `internal` : ni son message ni sa pile ne sortent ; l'appelant les journalise.
export function toApiError(e: unknown, requestId?: string): ApiError {
  if (e instanceof AzizError) {
    const out: ApiError = { code: e.code, messageKey: `errors.${e.code}`, retryable: ERRORS[e.code]!.retryable };
    for (const [k, v] of Object.entries(e.fields)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
    return out;
  }
  const out: ApiError = { code: 'internal', messageKey: 'errors.internal', retryable: true };
  if (requestId !== undefined) out.details = { requestId };
  return out;
}
