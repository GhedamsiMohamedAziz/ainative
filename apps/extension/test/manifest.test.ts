// Manifeste MV3 de l'extension (A-7.5) : P4-T007.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { crc32, inflateRawSync } from 'node:zlib';
import { buildExtension, extensionIdFromKey, finalManifest, packageExtension } from '../build.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8')) as Record<string, unknown>;

test('permissions fermées', () => {
  assert.deepEqual(manifest.permissions, ['identity', 'storage', 'alarms', 'sidePanel', 'scripting']);
  assert.deepEqual(manifest.host_permissions, []);
  assert.deepEqual(manifest.optional_host_permissions, ['https://*/*']);
  // Construction : aucune origine http:// en production ; les deux origines localhost en développement.
  const prod = finalManifest(manifest, { dev: false, version: '0.1.0', key: undefined });
  assert.deepEqual(prod.optional_host_permissions, ['https://*/*']);
  assert.ok(!JSON.stringify(prod).includes('http://'));
  assert.equal('key' in prod, false);
  const dev = finalManifest(manifest, { dev: true, version: '0.1.0', key: 'CLE' });
  assert.deepEqual(dev.optional_host_permissions, ['https://*/*', 'http://localhost/*', 'http://*.localhost/*']);
  assert.equal(dev.key, 'CLE');
});

test("rien d'interdit", () => {
  for (const field of ['content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    assert.equal(field in manifest, false, field);
  }
  const all = JSON.stringify([manifest.permissions, manifest.host_permissions, manifest.optional_host_permissions]);
  for (const p of ['tabs', 'webRequest', 'notifications', 'cookies', 'history', 'downloads', '<all_urls>']) {
    assert.ok(!all.includes(`"${p}"`), p);
  }
});

test('politique de contenu', () => {
  assert.equal((manifest.content_security_policy as { extension_pages: string }).extension_pages, "script-src 'self'; object-src 'self'");
  assert.equal((manifest.background as { type: string }).type, 'module');
  assert.equal(manifest.minimum_chrome_version, '120');
});

test('aucun code dynamique', () => {
  const src = new URL('src/', root);
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const text = readFileSync(new URL(f, src), 'utf8');
    for (const bad of [/\beval\(/, /new Function/, /innerHTML/, /insertAdjacentHTML/, /executeScript\(\{[^}]*\bfunc\b/s]) {
      assert.ok(!bad.test(text), `${f} : ${bad}`);
    }
  }
});

// Bloc « paquet » : fiche de la boutique, justification des permissions, archive à soumettre (P4-T029).
const store = (f: string): string => readFileSync(new URL(`store/${f}`, root), 'utf8');

test('chaque permission est justifiée', () => {
  const text = store('permissions.md');
  const sections = [...text.matchAll(/^## `([^`]+)`/gm)].map((m) => m[1]);
  assert.deepEqual(sections, [...(manifest.permissions as string[]), 'optional_host_permissions']);
  assert.match(text, /extensionIdFromKey/);
});

// Noms des entrées d'une archive ZIP, lus dans le répertoire central.
function zipNames(zip: Buffer): string[] {
  const names: string[] = [];
  for (let at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); at >= 0; at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), at + 46)) {
    const len = zip.readUInt16LE(at + 28);
    names.push(zip.toString('utf8', at + 46, at + 46 + len));
  }
  return names;
}

test('archive propre', async () => {
  const out = mkdtempSync(join(tmpdir(), 'aziz-ext-'));
  try {
    await buildExtension({ dev: false, out });
    const path = packageExtension(out);
    assert.equal(basename(path), 'aziz-extension-0.1.0.zip');
    const zip = readFileSync(path);
    const names = zipNames(zip);
    for (const f of ['manifest.json', 'background.js', 'sidepanel/index.html', '_locales/fr/messages.json', '_locales/ar/messages.json',
      '_locales/en/messages.json', 'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png']) assert.ok(names.includes(f), f);
    for (const n of names) {
      assert.ok(!/\.(ts|map|zip)$/.test(n), n);
      assert.ok(!/(^|\/)(test|e2e|store)\//.test(n), n);
    }
    // L'archive se relit : chaque entrée se décompresse et son CRC est juste.
    const manifestEntry = unzipEntry(zip, 'manifest.json');
    assert.equal((JSON.parse(manifestEntry) as { version: string }).version, '0.1.0');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

function unzipEntry(zip: Buffer, name: string): string {
  for (let at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04])); at >= 0; at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), at + 30)) {
    const size = zip.readUInt32LE(at + 18);
    const nameLen = zip.readUInt16LE(at + 26);
    const extra = zip.readUInt16LE(at + 28);
    if (zip.toString('utf8', at + 30, at + 30 + nameLen) !== name) continue;
    const data = inflateRawSync(zip.subarray(at + 30 + nameLen + extra, at + 30 + nameLen + extra + size));
    assert.equal(crc32(data), zip.readUInt32LE(at + 14) >>> 0);
    return data.toString('utf8');
  }
  throw new Error(`absent : ${name}`);
}

test('fiches complètes', () => {
  const rubriques: Record<string, string[]> = {
    fr: ['Nom', 'Résumé', 'Description', 'Usage unique'],
    ar: ['الاسم', 'الملخص', 'الوصف', 'الغرض الوحيد'],
    en: ['Name', 'Summary', 'Description', 'Single purpose'],
  };
  for (const [lang, titles] of Object.entries(rubriques)) {
    const text = store(`listing.${lang}.md`);
    const parts = text.split(/^## /m).slice(1).map((p) => { const [head, ...body] = p.split('\n'); return [head!.trim(), body.join('\n').trim()] as const; });
    assert.deepEqual(parts.map((p) => p[0]), titles, lang);
    for (const [head, body] of parts) assert.ok(body.length > 0, `${lang} : ${head}`);
    assert.ok(parts[1]![1].length <= 132, `${lang} : résumé de ${parts[1]![1].length} caractères`);
    // Le nom de la fiche est celui de _locales.
    const locale = JSON.parse(readFileSync(new URL(`public/_locales/${lang}/messages.json`, root), 'utf8')) as Record<string, { message: string }>;
    assert.equal(parts[0]![1], locale.extension_name!.message, lang);
  }
  const ar = store('listing.ar.md');
  assert.ok(/[؀-ۿ]{20,}/.test(ar.replace(/\s/g, '')), 'fiche arabe en arabe');
  const privacy = store('privacy-policy.md');
  for (const word of ['mots de passe', 'captures', 'repères']) assert.ok(privacy.toLowerCase().includes(word), word);
});

test("identifiant de l'extension", () => {
  // Chromium : SHA-256 de la clé publique DER, 32 premiers chiffres hexadécimaux, 0-f → a-p.
  const key = Buffer.from('clé de test').toString('base64');
  const id = extensionIdFromKey(key);
  assert.match(id, /^[a-p]{32}$/);
  const hex = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
  assert.equal(id, [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join(''));
});
