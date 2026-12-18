// Rendu de toutes les surcouches de cells/ pour render.test.ts et names.test.ts (P5-T014).
// kubectl est cherché dans le PATH ; aucun appel à une grappe (kubectl kustomize seulement).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';
import { KUSTOMIZE_FLAGS, type KubeObject } from '../lib/kubectl.js';
import { readImageLock } from '../lib/lock.js';

export const K8S_DIR = fileURLToPath(new URL('..', import.meta.url));
export const OVERLAYS = ['app', 'office', 'cluster'] as const;

export type Render = { cell: string; overlay: (typeof OVERLAYS)[number]; dir: string; status: number | null;
  stdout: string; stderr: string; objects: KubeObject[] };

export const cells = (): string[] => readdirSync(join(K8S_DIR, 'cells'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== '_template').map((d) => d.name).sort();

export function render(dir: string): Omit<Render, 'cell' | 'overlay'> {
  const r = spawnSync('kubectl', ['kustomize', dir, ...KUSTOMIZE_FLAGS], { cwd: K8S_DIR, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`kubectl introuvable dans le PATH (${r.error.message})`);
  const objects = r.status === 0
    ? parseAllDocuments(r.stdout).map((d) => d.toJS() as KubeObject | null).filter((o): o is KubeObject => o !== null)
    : [];
  return { dir, status: r.status, stdout: r.stdout, stderr: r.stderr, objects };
}

let cache: Render[] | undefined;
/** Rend `cells/<cellId>/<app|office|cluster>` pour chaque cellule (hors `_template`) ; e1 doit exister. */
export function renderAll(): Render[] {
  if (!cache) {
    const list = cells();
    if (!list.includes('e1')) throw new Error('cells/e1: no such file or directory');
    cache = list.flatMap((cell) => OVERLAYS.map((overlay) => ({ cell, overlay, ...render(`cells/${cell}/${overlay}`) })));
  }
  return cache;
}

/** Objets des manifestes d'éditeur (`cluster/<composant>/vendor/`, listés au verrou), exemptés des règles de nom. */
export function vendorKeys(): Set<string> {
  const keys = new Set<string>();
  for (const m of readImageLock().lock.manifests) {
    const path = join(K8S_DIR, 'cluster', m.component, 'vendor', m.file);
    if (!existsSync(path)) continue;
    for (const d of parseAllDocuments(readFileSync(path, 'utf8'))) {
      const o = d.toJS() as KubeObject | null;
      if (o?.metadata?.name) keys.add(`${o.kind}/${o.metadata.name}`);
    }
  }
  return keys;
}
// Le namespace d'un objet d'éditeur peut être réécrit par un correctif : la clé ne le retient pas.
export const isVendor = (vendor: Set<string>, o: KubeObject) => vendor.has(`${o.kind}/${o.metadata.name}`);

/** Gabarits de pod d'un objet (Pod, charges, CronJob). */
type PodTemplate = { metadata?: { labels?: Record<string, string> } };
export function podTemplates(o: KubeObject): PodTemplate[] {
  if (o.kind === 'Pod') return [o as PodTemplate];
  const spec = o.spec as { template?: object; jobTemplate?: { spec?: { template?: object } } } | undefined;
  return [spec?.template, spec?.jobTemplate?.spec?.template].filter((t): t is object => !!t);
}
