import type { ReactNode } from 'react';
import type { Tone } from './badge';

// Message en bandeau ; les erreurs et avertissements sont annoncés immédiatement.
export function Alert({ tone = 'info', children }: { tone?: Exclude<Tone, 'neutral'>; children: ReactNode }) {
  const urgent = tone === 'danger' || tone === 'warning';
  return <div role={urgent ? 'alert' : 'status'} className={`ui-alert ui-alert--${tone}`}>{children}</div>;
}
