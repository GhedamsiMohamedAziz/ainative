// `vendor.ts <composant> [--check]` (P5-T004, B.9.2) : copie les manifestes d'éditeur d'un composant dans
// cluster/<composant>/vendor/ après contrôle de leur SHA-256 contre images.lock.json ; `--check` compare sans écrire.
// Rien n'est écrit si un seul fichier diffère ; chaque écriture est atomique (fichier temporaire puis renommage).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LOCK_PATH, readImageLock } from './lib/lock.js';
import { exitWith, fail, ok, type ScriptResult } from './lib/script-result.js';

export type VendorData = { component: string; files: { file: string; sha256: string; ok: boolean }[] };
type Options = { check?: boolean; lockPath?: string; root?: string; fetch?: typeof fetch };

const K8S_DIR = fileURLToPath(new URL('.', import.meta.url));
const NAME = /^[a-z0-9][a-z0-9.-]*$/; // composant et nom de fichier : jamais de « / » ni de « .. » initial
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export async function vendor(component: string, opts: Options = {}): Promise<ScriptResult<VendorData>> {
  if (!NAME.test(component)) return fail('usage', `composant invalide : ${JSON.stringify(component)}`);
  const { lock, issues } = readImageLock(opts.lockPath ?? LOCK_PATH);
  if (issues.length) {
    return fail('usage', 'images.lock.json invalide', Object.fromEntries(issues.map((i) => [i.where, i.message])));
  }
  const entries = lock.manifests.filter((m) => m.component === component);
  if (entries.length === 0) return fail('precondition', `aucune entrée manifests pour ${component} dans images.lock.json`);
  const bad = entries.find((m) => !NAME.test(m.file));
  if (bad) return fail('usage', `nom de fichier invalide : ${JSON.stringify(bad.file)}`);

  const dir = join(opts.root ?? K8S_DIR, 'cluster', component, 'vendor');
  const known = new Set(entries.map((m) => m.file));
  const orphans = existsSync(dir) ? readdirSync(dir).filter((f) => !known.has(f)) : [];
  if (orphans.length) {
    return fail('check_failed', `${component} : fichier sans entrée manifests dans vendor/`,
      Object.fromEntries(orphans.map((f) => [f, 'orphelin'])));
  }

  if (opts.check) {
    const files = entries.map((m) => {
      const path = join(dir, m.file);
      const got = existsSync(path) ? sha256(readFileSync(path)) : '';
      return { file: m.file, sha256: got, ok: got === m.sha256 };
    });
    const wrong = files.filter((f) => !f.ok);
    return wrong.length
      ? fail('check_failed', `${component} : vendor/ diffère du verrou`,
        Object.fromEntries(wrong.map((f) => [f.file, f.sha256 ? `sha256 ${f.sha256}` : 'absent'])))
      : ok({ component, files });
  }

  const get = opts.fetch ?? fetch;
  const bodies: Uint8Array[] = [];
  for (const m of entries) {
    let res: Response;
    try {
      res = await get(m.url, { redirect: 'follow', signal: AbortSignal.timeout(120_000) });
    } catch (e) {
      return fail('dependency_unreachable', `${m.url} injoignable : ${(e as Error).message}`);
    }
    if (!res.ok) return fail('check_failed', `${m.url} : HTTP ${res.status}`, { [m.file]: res.status });
    bodies.push(new Uint8Array(await res.arrayBuffer()));
  }
  const files = entries.map((m, i) => {
    const got = sha256(bodies[i] as Uint8Array);
    return { file: m.file, sha256: got, ok: got === m.sha256 };
  });
  const wrong = files.filter((f) => !f.ok);
  if (wrong.length) {
    return fail('check_failed', `${component} : empreinte téléchargée différente du verrou, rien n'est écrit`,
      Object.fromEntries(wrong.map((f) => [f.file, `sha256 ${f.sha256}`])));
  }
  mkdirSync(dir, { recursive: true });
  entries.forEach((m, i) => {
    const tmp = join(dir, `.${m.file}.${process.pid}.tmp`);
    writeFileSync(tmp, bodies[i] as Uint8Array);
    renameSync(tmp, join(dir, m.file));
  });
  for (const f of files) process.stderr.write(`vendor ${component}/${f.file} ${f.sha256}\n`);
  return ok({ component, files });
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const args = argv.slice(2);
  const check = args.includes('--check');
  const rest = args.filter((a) => a !== '--check');
  if (rest.length !== 1 || rest[0]?.startsWith('-')) exitWith(fail('usage', 'usage : vendor.ts <composant> [--check]'));
  exitWith(await vendor(rest[0] as string, { check }));
}
