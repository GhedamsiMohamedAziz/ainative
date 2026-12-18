import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Tree = { [k: string]: string | Tree };
const LANGS = ['fr', 'ar', 'en'] as const;
const read = (l: string): Tree => JSON.parse(readFileSync(new URL(`./${l}.json`, import.meta.url), 'utf8'));

function flat(t: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === 'string') out.set(prefix + k, v);
    else for (const [kk, vv] of flat(v, `${prefix}${k}.`)) out.set(kk, vv);
  }
  return out;
}

// Problèmes d'un jeu de fichiers : clé absente d'une langue, valeur vide.
function problems(files: Record<string, Tree>): string[] {
  const maps = Object.entries(files).map(([l, t]) => [l, flat(t)] as const);
  const all = new Set(maps.flatMap(([, m]) => [...m.keys()]));
  const out: string[] = [];
  for (const [l, m] of maps) {
    for (const k of all) if (!m.has(k)) out.push(`${l}.json : clé manquante ${k}`);
    for (const [k, v] of m) if (v.trim() === '') out.push(`${l}.json : valeur vide ${k}`);
  }
  return out;
}

test('mêmes clés dans les trois langues', () => {
  const files = Object.fromEntries(LANGS.map((l) => [l, read(l)]));
  assert.deepEqual(problems(files), []);
  assert.ok(flat(files.fr!).size > 0);
  // une clé ajoutée au seul fr.json est signalée avec son nom
  const fr = { ...files.fr!, ajoutSeul: 'x' };
  assert.deepEqual(problems({ ...files, fr }), ['ar.json : clé manquante ajoutSeul', 'en.json : clé manquante ajoutSeul']);
});
