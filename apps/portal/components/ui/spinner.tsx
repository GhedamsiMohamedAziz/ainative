// Indicateur de chargement ; `label` = `shell.common.loading` traduit par l'appelant (D.3).
export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="ui-spinner">
      <span className="ui-spinner__wheel" aria-hidden="true" />
      <span className="ui-visually-hidden">{label}</span>
    </span>
  );
}
