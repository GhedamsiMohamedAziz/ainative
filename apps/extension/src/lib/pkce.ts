// PKCE S256 (RFC 7636) par Web Crypto seulement : P4-T008.

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const random = (n: number): string => base64url(crypto.getRandomValues(new Uint8Array(n)));

export async function challengeOf(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

/** 32 octets aléatoires → vérificateur de 43 caractères ; 16 octets → `state` de 22 caractères. */
export async function createPkce(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifier = random(32);
  return { verifier, challenge: await challengeOf(verifier), state: random(16) };
}
