/** Apostrophe devant une chaîne qui commence par = + - @ : le tableur la lit comme du texte, jamais comme une formule. */
export function neutralize(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}
