import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';

type Props = SelectHTMLAttributes<HTMLSelectElement> & { label: ReactNode; error?: ReactNode | undefined };

// Liste déroulante native ; les `<option>` sont passées en enfants.
export function Select({ label, error, id, children, ...rest }: Props) {
  const auto = useId();
  const selectId = id ?? auto;
  return (
    <div className="ui-field">
      <label htmlFor={selectId}>{label}</label>
      <select id={selectId} aria-invalid={error ? true : undefined} aria-describedby={error ? `${selectId}-error` : undefined} {...rest}>
        {children}
      </select>
      {error ? <p id={`${selectId}-error`} className="ui-field__error">{error}</p> : null}
    </div>
  );
}
