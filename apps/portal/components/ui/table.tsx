import type { ReactNode } from 'react';

type Column = { key: string; label: ReactNode };
type Props = { columns: Column[]; rows: Record<string, ReactNode>[]; emptyState: ReactNode; caption?: ReactNode };

// Tableau natif ; sans ligne, rend l'état vide fourni par l'appelant.
export function Table({ columns, rows, emptyState, caption }: Props) {
  if (rows.length === 0) return <>{emptyState}</>;
  return (
    <table className="ui-table">
      {caption ? <caption>{caption}</caption> : null}
      <thead>
        <tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {/* piggy: clé = rang, les lignes ne sont jamais réordonnées sur place ; voie de montée : propriété rowKey */}
        {rows.map((row, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{row[c.key]}</td>)}</tr>)}
      </tbody>
    </table>
  );
}
