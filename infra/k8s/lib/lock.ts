// Lecture et validation de infra/k8s/images.lock.json (P5-T002, A 5.17, B.1.4). Toutes les anomalies sont
// rendues ensemble ; chacune nomme l'entrée fautive (`images/<name>`, `manifests/<component>/<file>`).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export type ImageDigest = `sha256:${string}`;
export type Digest = string; // SHA-256 hexadécimal (packages/shared/src/ids.ts)
export type ImageLock = {
  images: { name: string; digest: ImageDigest; version: string; license: string; source: string; usedBy: string[] }[];
  manifests: { component: string; file: string; url: string; sha256: Digest; version: string; license: string }[];
};
export type Release = { gitSha: string; images: Record<'api' | 'portal' | 'collabora' | 'egress' | 'ops', ImageDigest> };
export type LockIssue = { where: string; message: string };

export const LOCK_PATH = fileURLToPath(new URL('../images.lock.json', import.meta.url));
const ALLOWLIST_PATH = fileURLToPath(new URL('../../../scripts/licenses-allowlist.json', import.meta.url));
// A 8 : admises en plus pour les images de services séparés. `LicenseRef-Debian-DFSG` : ligne « Debian (base des
// images egress et ops) — licences libres diverses » du tableau de A 8, seule image de distribution admise.
const IMAGE_EXTRA = ['AGPL-3.0', 'GPL-2.0', 'MPL-2.0', 'EPL-2.0', 'LicenseRef-Debian-DFSG'];

let admitted: Set<string> | undefined;
function admittedLicenses(): Set<string> {
  admitted ??= new Set([...(JSON.parse(readFileSync(ALLOWLIST_PATH, 'utf8')) as { licenses: string[] }).licenses, ...IMAGE_EXTRA]);
  return admitted;
}

const DIGEST = /^sha256:[a-f0-9]{64}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function checkEntry(e: Record<string, unknown>, where: string, fields: string[], issues: LockIssue[]): void {
  for (const f of fields) if (!isStr(e[f])) issues.push({ where, message: `${f} manquant ou vide` });
  if (isStr(e.license) && !admittedLicenses().has(e.license)) issues.push({ where, message: `licence non admise : ${e.license}` });
  if (e.version === 'latest') issues.push({ where, message: 'étiquette latest interdite' });
}

// Signale la première entrée hors d'ordre (comparaison de chaînes, indépendante de la locale).
function checkSorted(keys: string[], wheres: string[], what: string, issues: LockIssue[]): void {
  for (let i = 1; i < keys.length; i++) {
    if ((keys[i - 1] as string) >= (keys[i] as string)) {
      issues.push({ where: wheres[i] as string, message: `tri : ${what} non trié ou en double` });
      return;
    }
  }
}

export function checkImageLock(value: unknown): LockIssue[] {
  if (!isObj(value) || !Array.isArray(value.images) || !Array.isArray(value.manifests)) {
    return [{ where: 'racine', message: 'attendu : { images: [], manifests: [] }' }];
  }
  const issues: LockIssue[] = [];
  const images = value.images.map((e: unknown, i) => (isObj(e) ? e : { name: `#${i}` }));
  const imageWheres = images.map((e) => `images/${String(e.name)}`);
  images.forEach((e, i) => {
    const where = imageWheres[i] as string;
    checkEntry(e, where, ['name', 'digest', 'version', 'license', 'source'], issues);
    if (isStr(e.digest) && !DIGEST.test(e.digest)) issues.push({ where, message: 'digest hors de la forme sha256:<64 hexadécimaux>' });
    if (isStr(e.source) && !e.source.startsWith('https://')) issues.push({ where, message: 'source : URL https:// attendue' });
    if (!Array.isArray(e.usedBy) || e.usedBy.length === 0 || !e.usedBy.every(isStr)) issues.push({ where, message: 'usedBy vide' });
  });
  checkSorted(images.map((e) => String(e.name)), imageWheres, 'images par name', issues);

  const manifests = value.manifests.map((e: unknown, i) => (isObj(e) ? e : { component: `#${i}`, file: '' }));
  const manifestWheres = manifests.map((e) => `manifests/${String(e.component)}/${String(e.file)}`);
  manifests.forEach((e, i) => {
    const where = manifestWheres[i] as string;
    checkEntry(e, where, ['component', 'file', 'url', 'sha256', 'version', 'license'], issues);
    if (isStr(e.sha256) && !SHA256.test(e.sha256)) issues.push({ where, message: 'sha256 hors de la forme <64 hexadécimaux>' });
    if (isStr(e.url) && !e.url.startsWith('https://')) issues.push({ where, message: 'url : https:// attendue' });
  });
  checkSorted(manifests.map((e) => `${String(e.component)}\u0000${String(e.file)}`), manifestWheres, 'manifests par component puis file', issues);
  return issues;
}

export function readImageLock(path = LOCK_PATH): { lock: ImageLock; issues: LockIssue[] } {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return { lock: { images: [], manifests: [] }, issues: [{ where: 'json', message: `lecture impossible : ${(e as Error).message}` }] };
  }
  const issues = checkImageLock(value);
  return { lock: issues.length ? { images: [], manifests: [] } : value as ImageLock, issues };
}
