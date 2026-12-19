// Empaquetage de l'extension vers dist/ par esbuild (A-7.5) : P4-T007. `--dev` ajoute les origines localhost.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

type Manifest = Record<string, unknown> & { optional_host_permissions?: string[] };

export function finalManifest(base: Record<string, unknown>, o: { dev: boolean; version: string; key: string | undefined }): Manifest {
  const m: Manifest = { ...base, version: o.version };
  if (o.key) m.key = o.key;
  if (o.dev) m.optional_host_permissions = [...(m.optional_host_permissions ?? []), 'http://localhost/*', 'http://*.localhost/*'];
  return m;
}

const ENTRIES = [
  { in: 'src/background/index.ts', out: 'background', format: 'esm' },
  { in: 'src/content/player.ts', out: 'content/player', format: 'iife' },
  { in: 'src/content/recorder.ts', out: 'content/recorder', format: 'iife' },
  { in: 'src/sidepanel/main.ts', out: 'sidepanel/main', format: 'esm' },
] as const;

async function main(): Promise<void> {
  const here = (p: string): string => new URL(p, import.meta.url).pathname;
  const dev = process.argv.includes('--dev');
  rmSync(here('dist'), { recursive: true, force: true });
  // piggy: les points d'entrée pas encore écrits (player, recorder, panneau) sont sautés ; voie de montée : liste stricte une fois M2 livré.
  for (const e of ENTRIES.filter((x) => existsSync(here(x.in)))) {
    // Un script de contenu est un fichier unique sans import (iife).
    await build({ entryPoints: [here(e.in)], outfile: here(`dist/${e.out}.js`), bundle: true, format: e.format, target: 'chrome120', minify: !dev, sourcemap: dev ? 'inline' : false, logLevel: 'warning' });
  }
  cpSync(here('public'), here('dist'), { recursive: true });
  mkdirSync(here('dist/sidepanel'), { recursive: true });
  cpSync(here('src/sidepanel/index.html'), here('dist/sidepanel/index.html'));
  const pkg = JSON.parse(readFileSync(here('package.json'), 'utf8')) as { version: string };
  const base = JSON.parse(readFileSync(here('manifest.json'), 'utf8')) as Record<string, unknown>;
  const manifest = finalManifest(base, { dev, version: pkg.version, key: process.env.AZIZ_EXTENSION_KEY });
  writeFileSync(here('dist/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
