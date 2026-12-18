import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// En-têtes de sécurité de développement ; ceux de production sont posés par l'entrée (P5).
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  // piggy: 'unsafe-inline' et 'unsafe-eval' pour le rechargement à chaud et les scripts en ligne de Next.js ; nonces à l'entrée de production (P5)
  {
    key: 'Content-Security-Policy',
    value: "default-src 'self'; img-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
  },
];

const config: NextConfig = {
  // piggy: pas d'optimisation d'images (sharp exclu, libvips LGPL-3.0 hors A.8) ; voie de montée : licence ajoutée au tableau 4.2 puis sharp réactivé
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default createNextIntlPlugin('./lib/i18n-request.ts')(config);
