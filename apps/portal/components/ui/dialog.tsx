'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';

type Props = { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; actions?: ReactNode };

// Boîte modale par `<dialog>` natif : focus piégé et touche Échap fournis par le navigateur.
export function Dialog({ open, onClose, title, children, actions }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="ui-dialog" aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {children}
      {actions ? <div className="ui-dialog__actions">{actions}</div> : null}
    </dialog>
  );
}
