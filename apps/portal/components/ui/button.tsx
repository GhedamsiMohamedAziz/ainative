import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger'; busy?: boolean };

// Bouton natif ; `busy` le désactive et l'annonce aux lecteurs d'écran.
export function Button({ variant = 'primary', busy = false, type = 'button', disabled, className, ...rest }: Props) {
  return (
    <button
      type={type}
      className={`ui-button ui-button--${variant}${className ? ` ${className}` : ''}`}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      {...rest}
    />
  );
}
