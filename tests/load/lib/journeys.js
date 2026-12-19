// Étapes du fil rouge jouées par les scénarios de charge, sans appel de modèle (P5-T061).
// Chaque requête porte le tag `name` (route sans identifiant) pour que les seuils par route restent lisibles.
import http from 'k6/http';
import { check } from 'k6';
import { authHeaders } from './auth.js';

const api = (session, tenantId, path) => `${session.cfg.baseUrl}/api/v1/tenants/${tenantId}${path}`;
const get = (session, url, name) => http.get(url, { headers: authHeaders(session), tags: { name } });
const post = (session, url, body, name) =>
  http.post(url, JSON.stringify(body), { headers: { ...authHeaders(session), 'Content-Type': 'application/json' }, tags: { name } });

export function me(session) {
  const res = get(session, `${session.cfg.baseUrl}/api/v1/me`, 'GET /api/v1/me');
  check(res, { 'me: 200': (r) => r.status === 200 });
  return res.status === 200 ? res.json() : null;
}

/** Lister les fichiers ; rend la liste (FileEntry[]). */
export function listFiles(session, tenantId) {
  const res = get(session, api(session, tenantId, '/files'), 'GET {T}/files');
  check(res, { 'fichiers: liste': (r) => r.status === 200 && Array.isArray(r.json()) });
  return res.status === 200 ? res.json() : [];
}

/** Ouvrir un fichier en lecture (URL de Collabora rendue, Collabora lui-même non chargé). */
export function openFile(session, tenantId, fileId) {
  const res = post(session, api(session, tenantId, `/files/${fileId}/open`), { mode: 'view', lang: 'fr' }, 'POST {T}/files/{fileId}/open');
  check(res, { 'fichiers: ouverture': (r) => r.status === 200 && typeof r.json('appUrl') === 'string' });
}

/**
 * Résumer : partie sans modèle de l'étape, la recherche qui choisit les passages à résumer.
 * piggy: le flux `POST {T}/assistant/stream` appelle le modèle, exclu de la charge (A 5.16) ;
 * voie de montée : l'ajouter derrière une variable explicite si un modèle de charge est prévu.
 */
export function summarize(session, tenantId, query) {
  const res = get(session, `${api(session, tenantId, '/search')}?q=${encodeURIComponent(query)}&limit=5`, 'GET {T}/search');
  check(res, { 'recherche: résultats': (r) => r.status === 200 && Array.isArray(r.json()) });
}

/** Lire la première table visible : liste des tables puis une page de lignes. */
export function readTable(session, tenantId) {
  const tables = get(session, api(session, tenantId, '/data/tables'), 'GET {T}/data/tables');
  check(tables, { 'tables: liste': (r) => r.status === 200 && Array.isArray(r.json()) });
  const first = tables.status === 200 ? tables.json()[0] : undefined;
  if (!first) return;
  const rows = get(session, api(session, tenantId, `/data/tables/${encodeURIComponent(first.name)}/rows`) + '?limit=50', 'GET {T}/data/tables/{table}/rows');
  check(rows, { 'tables: lignes': (r) => r.status === 200 && Array.isArray(r.json('items')) });
}

/** Le parcours complet d'un compte : moi, lister, ouvrir, résumer, lire une table. */
export function redThread(session, tenantId) {
  me(session);
  const files = listFiles(session, tenantId);
  if (files[0]) openFile(session, tenantId, files[0].id);
  summarize(session, tenantId, 'devis');
  readTable(session, tenantId);
}
