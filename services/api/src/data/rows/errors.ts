// Traduction des SQLSTATE (chapitre A, 3.11 et 3.12). Seuls SQLSTATE, `reason` et `column` sortent : jamais le message de PostgreSQL.
import { AzizError } from '@aziz/shared';

// piggy: forme locale de RowError ; remplacer par le type partagé de P3-T005 (`data.ts`) dès qu'il existe.
export type RowError = { index: number; code: string; column?: string; messageKey: string };

type ConstraintReason = 'not_null' | 'unique' | 'foreign_key' | 'check' | 'type';

const CONSTRAINT: Record<string, ConstraintReason> = { '23502': 'not_null', '23505': 'unique', '23503': 'foreign_key', '23514': 'check' };
const REJECTED: Record<string, string> = {
  '25006': 'not_select', '42501': 'permission', '42P01': 'forbidden_object', '3F000': 'forbidden_object', '42883': 'forbidden_object', '42601': 'syntax',
};

const fieldOf = (e: unknown, key: 'code' | 'column'): string | undefined => {
  const v = typeof e === 'object' && e !== null ? (e as Record<string, unknown>)[key] : undefined;
  return typeof v === 'string' ? v : undefined;
};

function constraintReason(state: string | undefined): ConstraintReason | undefined {
  if (state === undefined) return undefined;
  return Object.hasOwn(CONSTRAINT, state) ? CONSTRAINT[state] : state.startsWith('22') ? 'type' : undefined;
}

/** Erreur du pilote → `AzizError` ; toute autre exception est rendue telle quelle (l'appelant la relance). */
export function translateSqlError(e: unknown): unknown {
  const state = fieldOf(e, 'code');
  const reason = constraintReason(state);
  if (reason !== undefined) {
    const column = fieldOf(e, 'column');
    return new AzizError('data.constraint', { details: column === undefined ? { reason } : { reason, column } });
  }
  if (state !== undefined && Object.hasOwn(REJECTED, state)) return new AzizError('data.query_rejected', { details: { reason: REJECTED[state]! } });
  if (state === '57014') return new AzizError('data.query_timeout');
  return e;
}

/** Erreur du pilote sur l'opération `index` d'un lot → `RowError`, ou `null` si ce n'est pas une contrainte. */
export function rowErrorOf(e: unknown, index: number): RowError | null {
  const reason = constraintReason(fieldOf(e, 'code'));
  if (reason === undefined) return null;
  const column = fieldOf(e, 'column');
  return { index, code: 'data.constraint', ...(column === undefined ? {} : { column }), messageKey: `errors.data.constraint.${reason}` };
}
