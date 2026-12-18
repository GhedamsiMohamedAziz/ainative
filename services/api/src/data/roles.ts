import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';

// Vérificateur SCRAM-SHA-256 au format de PostgreSQL (RFC 5802/7677) :
// 'SCRAM-SHA-256$4096:<sel>$<clé stockée>:<clé serveur>', sel aléatoire de 16 octets.
// piggy: pas de SASLprep ; les mots de passe générés sont en base64 (ASCII), identiques après SASLprep.
export function scramVerifier(password: string): string {
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest('base64');
  const serverKey = createHmac('sha256', salted).update('Server Key').digest('base64');
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${storedKey}:${serverKey}`;
}
