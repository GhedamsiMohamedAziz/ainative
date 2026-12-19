// Empaquetage de l'extension vers dist/ par esbuild (A-7.5) : P4-T007. `--dev` ajoute les origines localhost.
// `--package` écrit en plus l'archive à soumettre à la boutique, dist/aziz-extension-<version>.zip : P4-T029.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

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

const here = (p: string): string => new URL(p, import.meta.url).pathname;
const version = (): string => (JSON.parse(readFileSync(here('package.json'), 'utf8')) as { version: string }).version;

export async function buildExtension(o: { dev: boolean; out: string }): Promise<void> {
  const { dev, out } = o;
  rmSync(out, { recursive: true, force: true });
  // piggy: les points d'entrée pas encore écrits (player, recorder, panneau) sont sautés ; voie de montée : liste stricte une fois M2 livré.
  for (const e of ENTRIES.filter((x) => existsSync(here(x.in)))) {
    // Un script de contenu est un fichier unique sans import (iife).
    await build({ entryPoints: [here(e.in)], outfile: join(out, `${e.out}.js`), bundle: true, format: e.format, target: 'chrome120', minify: !dev, sourcemap: dev ? 'inline' : false, logLevel: 'warning' });
  }
  cpSync(here('public'), out, { recursive: true });
  mkdirSync(join(out, 'sidepanel'), { recursive: true });
  cpSync(here('src/sidepanel/index.html'), join(out, 'sidepanel/index.html'));
  const base = JSON.parse(readFileSync(here('manifest.json'), 'utf8')) as Record<string, unknown>;
  const manifest = finalManifest(base, { dev, version: version(), key: process.env.AZIZ_EXTENSION_KEY });
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

/** Identifiant Chrome d'une extension : SHA-256 de la clé publique (DER, base64), 32 premiers chiffres hexadécimaux, 0-f → a-p. */
export function extensionIdFromKey(key: string): string {
  const hex = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

// Date fixe des entrées (2026-01-01, format DOS) : deux empaquetages du même code donnent la même archive.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** Archive ZIP (deflate, noms UTF-8) de `dir`, sans les archives déjà présentes ; rend son chemin. */
export function packageExtension(dir: string): string {
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => !f.endsWith('.zip') && statSync(join(dir, f)).isFile())
    .sort();
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const raw = readFileSync(join(dir, f));
    const data = deflateRawSync(raw);
    const name = Buffer.from(f, 'utf8');
    const fields = (b: Buffer, at: number): void => {
      b.writeUInt16LE(0x0800, at); // noms en UTF-8
      b.writeUInt16LE(8, at + 2); // deflate
      b.writeUInt16LE(0, at + 4);
      b.writeUInt16LE(DOS_DATE, at + 6);
      b.writeUInt32LE(crc32(raw) >>> 0, at + 8);
      b.writeUInt32LE(data.length, at + 12);
      b.writeUInt32LE(raw.length, at + 16);
      b.writeUInt16LE(name.length, at + 20);
    };
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    fields(local, 6);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    fields(cd, 8);
    cd.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(cd, name);
    offset += 30 + name.length + data.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  const path = join(dir, `aziz-extension-${version()}.zip`);
  writeFileSync(path, Buffer.concat([...locals, central, end]));
  return path;
}

async function main(): Promise<void> {
  const dev = process.argv.includes('--dev');
  await buildExtension({ dev, out: here('dist') });
  if (!process.argv.includes('--package')) return;
  if (dev) throw new Error('--package exige une construction de production');
  const path = packageExtension(here('dist'));
  const key = process.env.AZIZ_EXTENSION_KEY;
  process.stdout.write(`${path}\nidentifiant : ${key ? extensionIdFromKey(key) : 'AZIZ_EXTENSION_KEY absente, identifiant non calculé'}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
