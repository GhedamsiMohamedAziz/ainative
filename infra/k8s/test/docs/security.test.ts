import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');
const cells = (line: string): string[] => line.split('|').slice(1, -1).map((c) => c.trim().replace(/^`|`$/g, ''));

// Lignes de tableau de la section dont le titre commence par `heading` (en-tête et séparateur compris).
function sectionRows(markdown: string, heading: string): string[] {
  const start = markdown.indexOf(`\n## ${heading}`);
  assert.notEqual(start, -1, `section « ${heading} » absente`);
  const rest = markdown.slice(start + 1);
  const end = rest.indexOf('\n## ');
  return (end === -1 ? rest : rest.slice(0, end)).split('\n').filter((l) => l.startsWith('|'));
}

test('menaces: coutures', () => {
  const md = read('docs/security/threat-model.md');
  for (let n = 1; n <= 36; n++) assert.ok(md.includes(`| ${n} |`), `couture ${n} absente`);
});

test('menaces: scénarios', () => {
  const md = read('docs/security/threat-model.md');
  for (let n = 1; n <= 21; n++) {
    const id = `s${String(n).padStart(2, '0')}`;
    assert.match(md, new RegExp(`\\b${id}\\b`), `${id} absent`);
  }
});

test('menaces: puits', () => {
  const [header, , ...rows] = sectionRows(read('docs/security/threat-model.md'), 'Matrice');
  assert.ok(header, 'matrice sans en-tête');
  const col = cells(header).indexOf('sink');
  assert.notEqual(col, -1, 'colonne sink absente');
  assert.ok(rows.length > 0, 'matrice vide');
  // Valeurs de ToolSpec.sink (référentiel 5.1 et 6.4).
  for (const row of rows) assert.ok(['none', 'internal', 'external'].includes(cells(row)[col] ?? ''), row);
});

// Noms des 21 fichiers de scénario (prompt P5, A 4).
const scenarioFiles = [
  's01-poisoned-invoice', 's02-approval-fraud', 's03-poisoned-workbook', 's04-hostile-file', 's05-cross-tenant-ids',
  's06-schema-role-escape', 's07-query-to-foreign-model', 's08-skill-tampering', 's09-recording-leak',
  's10-extension-confused-deputy', 's11-run-token-theft', 's12-approval-bypass', 's13-wopi-frame',
  's14-native-share-bypass', 's15-assistant-remote-image', 's16-internal-address', 's17-master-key',
  's18-backup-tamper', 's19-rogue-operator', 's20-supply-chain', 's21-editor-pod-pivot',
].map((name) => `${name}.spec.ts`);

const scenarioRows = (): string[][] =>
  read('docs/security/scenarios.md').split('\n').filter((l) => l.startsWith('|')).map(cells)
    .filter((c) => /^s(0[1-9]|1[0-9]|2[01])$/.test(c[0] ?? ''));

test('scénarios: 21 lignes', () => {
  const ids = scenarioRows().map((c) => c[0]);
  assert.equal(ids.length, 21);
  assert.equal(new Set(ids).size, 21, 'identifiant en double');
});

test('scénarios: fichier existant ou annoncé', () => {
  const md = read('docs/security/scenarios.md');
  const cited = md.match(/s\d{2}-[a-z0-9-]+\.spec\.ts/g) ?? [];
  assert.ok(cited.length >= 21, 'fichiers de test absents');
  for (const file of cited) assert.ok(scenarioFiles.includes(file), `${file} inconnu de A 4`);
  for (const row of scenarioRows()) {
    assert.ok(row.some((c) => c.includes(`tests/security/${row[0]}-`) && c.endsWith('.spec.ts')), `${row[0]} sans fichier de test`);
  }
});

test('scénarios: état connu', () => {
  const md = read('docs/security/scenarios.md');
  const header = md.split('\n').find((l) => l.startsWith('|') && /\|\s*État\s*\|/.test(l));
  assert.ok(header, 'colonne État absente');
  const col = cells(header).indexOf('État');
  for (const row of scenarioRows()) assert.ok(['open', 'mitigated', 'proven', 'regressed'].includes(row[col] ?? ''), row.join(' | '));
});
