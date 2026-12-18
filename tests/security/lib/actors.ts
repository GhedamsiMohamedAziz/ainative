// Acteurs de la campagne (P5-T016) : organisations A et B créées par les routes de l'exploitant (B.9.4, référentiel 7.1).
// Jeton de l'exploitant lu dans le fichier AZIZ_SECURITY_OPERATOR_TOKEN_FILE, jamais en argument ni dans un journal.
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import type { CellId, TenantId } from '@aziz/shared';
import { target, type Target } from './cluster.ts';

type Env = Record<string, string | undefined>;

export type Role = 'owner' | 'admin' | 'member';
export type Org = { tenantId: TenantId; slug: string; accounts: Record<Role, { email: string }> };
export type Actors = { target: Target; cellId: CellId; baseUrl: string; operator: { token: string }; a: Org; b: Org };

/** Cellule de chaque cible : k3d porte `e1`, la recette `r1` (identifiants de cellule, chapitre A). */
export const CELL_OF: Record<Target, CellId> = { k3d: 'e1' as CellId, recette: 'r1' as CellId };

function cellHost(cellId: CellId): string {
  const env = readFileSync(new URL(`../../../infra/k8s/cells/${cellId}/cell.env`, import.meta.url), 'utf8');
  const host = /^CELL_HOST=(\S+)$/m.exec(env)?.[1];
  if (!host) throw new Error(`CELL_HOST absent de cells/${cellId}/cell.env`);
  return host;
}

async function call<T>(baseUrl: string, token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`${method} ${path} : HTTP ${res.status}`); // jamais le corps : il peut citer une donnée
  return (res.status === 204 ? undefined : await res.json()) as T;
}

async function ensureOrg(baseUrl: string, token: string, letter: 'a' | 'b'): Promise<Org> {
  const slug = `sec-${letter}`;
  const accounts = Object.fromEntries((['owner', 'admin', 'member'] as const)
    .map((role) => [role, { email: `${role}@${slug}.example.invalid` }])) as Org['accounts'];
  const list = await call<{ tenantId: TenantId; slug: string; status: string }[]>(baseUrl, token, 'GET', '/api/v1/tenants');
  let tenantId = list.find((t) => t.slug === slug)?.tenantId;
  if (!tenantId) {
    ({ tenantId } = await call<{ tenantId: TenantId }>(baseUrl, token, 'POST', '/api/v1/tenants',
      { name: `Campagne de sécurité ${letter.toUpperCase()}`, slug, ownerEmail: accounts.owner.email, locale: 'fr' }));
  }
  for (let i = 0; i < 60; i++) {
    const { status } = await call<{ status: string }>(baseUrl, token, 'GET', `/api/v1/tenants/${tenantId}/status`);
    if (status === 'active') return { tenantId, slug, accounts };
    await sleep(2000);
  }
  throw new Error(`organisation ${slug} non active après 120 s`);
}

/**
 * Organisations A et B (slugs `sec-a`, `sec-b`), rejouable : une organisation existante est reprise.
 * Sans AZIZ_SECURITY_TARGET : `cible absente`.
 */
// piggy: seuls les comptes `owner` sont créés (par la création de l'organisation) ; `admin`, `member` et l'agent
// embauché exigent un jeton d'`owner` (connexion Keycloak avec MFA) ; voie de montée : P5-T055, première preuve sur k3d.
export async function actors(env: Env = process.env): Promise<Actors> {
  const t = target(env);
  if (!t) throw new Error('cible absente');
  const tokenFile = env['AZIZ_SECURITY_OPERATOR_TOKEN_FILE'];
  if (!tokenFile) throw new Error('AZIZ_SECURITY_OPERATOR_TOKEN_FILE absente');
  const token = readFileSync(tokenFile, 'utf8').trim();
  const cellId = CELL_OF[t];
  const baseUrl = `https://${cellHost(cellId)}`;
  return { target: t, cellId, baseUrl, operator: { token }, a: await ensureOrg(baseUrl, token, 'a'), b: await ensureOrg(baseUrl, token, 'b') };
}
