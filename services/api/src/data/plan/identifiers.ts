// toIdent : en-tête ou nom de feuille → identifiant SQL `^[a-z][a-z0-9_]{0,62}$` (chapitre A, section 3.7).
// piggy: les lettres latines sans décomposition NFKD (œ, ß, ø) deviennent `_` ; table de translittération si un cas réel le demande.
export function toIdent(label: string, fallback: string): string {
  const base = label
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (base === '') return fallback;
  const ident = /^[0-9]/.test(base) ? `c_${base}` : base;
  return ident.slice(0, 63).replace(/_+$/, '');
}
