// Masquage d'un échantillon envoyé au modèle en `api-allowed` (chapitre A, section 3.7) :
// lettre arabe → ع, majuscule → X, autre lettre → x, chiffre (latin ou arabe) → 9, le reste est conservé.
export function maskSample(value: string): string {
  return value.replace(/((?=\p{L})\p{Script=Arabic})|(\p{Lu})|(\p{L})|(\p{Nd})/gu, (_m, ar, up, low) =>
    ar ? 'ع' : up ? 'X' : low ? 'x' : '9');
}
