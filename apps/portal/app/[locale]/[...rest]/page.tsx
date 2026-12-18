import { notFound } from 'next/navigation';

// Toute adresse inconnue sous /{locale} rend not-found.tsx dans la langue et le sens de la page.
export default function CatchAll() {
  notFound();
}
