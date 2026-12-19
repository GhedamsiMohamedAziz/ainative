// Les noms d'outils du registre (`files.read`) ne passent pas tels quels chez tous les modèles :
// la forme soulignée (`files_read`) est la seule envoyée au modèle.
export function toWireName(name: string): string {
  return name.replaceAll('.', '_');
}

// Retour au nom du registre par consultation de la liste des outils donnés au modèle,
// jamais par remplacement inverse (`files_read_binary` ne doit pas devenir `files.read.binary`).
export function fromWireName(wire: string, registered: readonly string[]): string | null {
  return registered.find((name) => toWireName(name) === wire) ?? null;
}
