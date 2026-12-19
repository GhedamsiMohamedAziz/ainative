// Fichiers _locales de l'extension (D-4.6) : P4-T008.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
type Messages = Record<string, { message: string; description?: string }>;
const read = (lang: string): Messages => JSON.parse(readFileSync(new URL(`public/_locales/${lang}/messages.json`, root), 'utf8')) as Messages;
const langs = ['fr', 'ar', 'en'] as const;

test('mêmes clés dans les trois langues', () => {
  const [fr, ...others] = langs.map((l) => ({ l, m: read(l) }));
  const names = Object.keys(fr!.m).sort();
  for (const { l, m } of others) assert.deepEqual(Object.keys(m).sort(), names, l);
  for (const { l, m } of [fr!, ...others]) {
    for (const [name, entry] of Object.entries(m)) {
      assert.match(name, /^[A-Za-z0-9_@]+$/, `${l}:${name}`);
      assert.equal(typeof entry.message, 'string', `${l}:${name}`);
      assert.ok(entry.message.trim().length > 0, `${l}:${name} vide`);
    }
  }
  // Clés posées par P4-T008 (D-4.6, huit premières lignes).
  for (const k of ['extension_name', 'extension_description', ...['login', 'otp', 'captcha', 'attachment', 'payment', 'other'].map((r) => `extension_manual_${r}`)]) {
    assert.ok(k in fr!.m, k);
  }
  // Arabe : texte en écriture arabe, pas une transcription latine.
  for (const [name, entry] of Object.entries(read('ar'))) assert.match(entry.message, /[؀-ۿ]/, `ar:${name}`);
});

test('chaque __MSG_…__ du manifeste a sa clé dans les trois langues', () => {
  const manifest = readFileSync(new URL('manifest.json', root), 'utf8');
  const used = [...manifest.matchAll(/__MSG_([A-Za-z0-9_@]+)__/g)].map((x) => x[1]!);
  assert.ok(used.length > 0);
  const defaultLocale = (JSON.parse(manifest) as { default_locale: string }).default_locale;
  assert.ok((langs as readonly string[]).includes(defaultLocale));
  for (const l of langs) {
    const m = read(l);
    for (const k of used) assert.ok(k in m, `${l}:${k}`);
  }
});
