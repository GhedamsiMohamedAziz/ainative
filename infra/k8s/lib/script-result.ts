// Conventions communes aux scripts de P5 (B.9.1) : un ScriptResult JSON sur la dernière ligne de la sortie
// standard, tout le reste sur la sortie d'erreur ; codes de retour 0 à 4.

export type OpsErrorCode = 'usage' | 'precondition' | 'context_mismatch' | 'invalid_cell_env' | 'check_failed'
  | 'dependency_unreachable' | 'timeout' | 'rolled_back';

export type ScriptResult<T> = { ok: true; data: T }
  | { ok: false; error: { code: OpsErrorCode; message: string; details?: Record<string, string | number | boolean> } };

// `timeout` : une attente dépassée est une vérification en échec (code 1).
const EXIT: Record<OpsErrorCode, 1 | 2 | 3 | 4> = {
  check_failed: 1, rolled_back: 1, timeout: 1,
  usage: 2,
  precondition: 3, context_mismatch: 3, invalid_cell_env: 3,
  dependency_unreachable: 4,
};

export const ok = <T>(data: T): ScriptResult<T> => ({ ok: true, data });

export function fail<T = never>(code: OpsErrorCode, message: string,
  details?: Record<string, string | number | boolean>): ScriptResult<T> {
  return { ok: false, error: details ? { code, message, details } : { code, message } };
}

export function exitCode(result: ScriptResult<unknown>): 0 | 1 | 2 | 3 | 4 {
  return result.ok ? 0 : EXIT[result.error.code];
}

export function exitWith(result: ScriptResult<unknown>): never {
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(exitCode(result));
}
