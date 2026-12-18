import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; error?: ReactNode | undefined; hint?: ReactNode | undefined };

// Champ de saisie relié à son libellé, à son aide et à son message d'erreur (D.3).
export function Field({ label, error, hint, id, ...rest }: Props) {
  const auto = useId();
  const inputId = id ?? auto;
  const describedBy = [hint ? `${inputId}-hint` : '', error ? `${inputId}-error` : ''].filter(Boolean).join(' ');
  return (
    <div className="ui-field">
      <label htmlFor={inputId}>{label}</label>
      <input id={inputId} aria-invalid={error ? true : undefined} aria-describedby={describedBy || undefined} {...rest} />
      {hint ? <p id={`${inputId}-hint`} className="ui-field__hint">{hint}</p> : null}
      {error ? <p id={`${inputId}-error`} className="ui-field__error">{error}</p> : null}
    </div>
  );
}
