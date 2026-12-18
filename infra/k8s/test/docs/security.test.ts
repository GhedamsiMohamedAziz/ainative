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
