// Ajoute la langue manquante à l'adresse. /auth et /bff ne portent pas de langue.
// La session exigée hors /auth et le rafraîchissement du jeton arrivent avec P1-T044.
import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './lib/i18n';

const intl = createMiddleware(routing);

export default function middleware(req: NextRequest) {
  if (/^\/(auth|bff)(\/|$)/.test(req.nextUrl.pathname)) return NextResponse.next();
  return intl(req);
}

export const config = { matcher: ['/((?!_next|.*\\..*).*)'] };
