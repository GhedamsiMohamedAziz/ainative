import type { ReactNode } from 'react';

// État vide : texte propre à l'écran, action facultative.
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <p>{children}</p>
      {action}
    </div>
  );
}
