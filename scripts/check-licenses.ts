// Garde-licences en liste blanche, paquets et images (A.8) : P1-T002.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

export type Allowlist = {
  licenses: string[];
  exceptions: { name: string; version: string; reason: string }[];
  images: string[];
};
export type Package = { name: string; version: string; license: string };
export type Verdict = { ok: boolean; offenders: string[] };

const REFUSED = /SSPL|BUSL|Elastic|Commons[ -]Clause/i;

function allowed(expression: string, licenses: string[]): boolean {
  if (REFUSED.test(expression)) return false;
  const e = expression.replace(/^\((.*)\)$/, '$1');
  // piggy: expressions SPDX sans parenthèses imbriquées ; voie de montée : analyseur SPDX.
  return e.split(/\s+OR\s+/).some((alt) => alt.split(/\s+AND\s+/).every((l) => licenses.includes(l.trim())));
}

export function checkLicenses(packages: Package[], allowlist: Allowlist): Verdict {
  const offenders = packages
    .filter((p) => !allowlist.exceptions.some((x) => x.name === p.name && x.version === p.version))
    // AGPL-3.0 n'est admise que pour nos propres paquets (A.8).
    .filter((p) => !allowed(p.license, p.name.startsWith('@aziz/') ? allowlist.licenses : allowlist.licenses.filter((l) => l !== 'AGPL-3.0')))
    .map((p) => `${p.name}@${p.version} ${p.license}`);
  return { ok: offenders.length === 0, offenders };
}

export function checkImages(compose: string, allowlist: Pick<Allowlist, 'images'>): Verdict {
  const offenders = [...compose.matchAll(/^\s*image:\s*["']?([^\s"']+)/gm)]
    .map((m) => m[1] ?? '')
    .filter((image) => !/@sha256:[0-9a-f]{64}$/.test(image) || !allowlist.images.includes(image));
  return { ok: offenders.length === 0, offenders };
}

// SA-28 : aucun script d'installation ; `engine-strict` pour la version de Node.
const NPMRC_REQUIRED = { 'ignore-scripts': 'true', 'engine-strict': 'true' };

export function checkNpmrc(text: string): { ok: boolean; missing: string[] } {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith(';') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    values.set(t.slice(0, i).trim(), t.slice(i + 1).trim());   // la dernière valeur l'emporte, comme pour npm
  }
  const missing = Object.entries(NPMRC_REQUIRED).filter(([k, v]) => values.get(k) !== v).map(([k, v]) => `${k}=${v}`);
  return { ok: missing.length === 0, missing };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const npmrcPath = new URL('../.npmrc', import.meta.url);
  const npmrc = checkNpmrc(existsSync(npmrcPath) ? readFileSync(npmrcPath, 'utf8') : '');
  if (!npmrc.ok) {
    for (const m of npmrc.missing) console.error(`.npmrc: ${m} manquant`);
    process.exit(1);
  }
  const allowlist = JSON.parse(readFileSync(new URL('licenses-allowlist.json', import.meta.url), 'utf8')) as Allowlist;
  const report = JSON.parse(execFileSync('pnpm', ['licenses', 'list', '--json', '-r'], { encoding: 'utf8' })) as
    Record<string, { name: string; versions: string[]; license: string }[]>;
  const packages = Object.values(report).flat().flatMap((p) => p.versions.map((version) => ({ name: p.name, version, license: p.license })));
  const compose = 'infra/compose/docker-compose.yml';
  const offenders = [
    ...checkLicenses(packages, allowlist).offenders,
    ...(existsSync(compose) ? checkImages(readFileSync(compose, 'utf8'), allowlist).offenders : []),
  ];
  for (const o of offenders) console.error(`refusé : ${o}`);
  process.exit(offenders.length ? 1 : 0);
}
