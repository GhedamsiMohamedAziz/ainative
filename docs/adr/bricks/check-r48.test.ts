// Gabarit des fiches R-48 (A-5.0) : P6-T018, P6-T019, P6-T020.
// Chaque fiche `<brique>-r48.md` répond à dix questions `## Q1` à `## Q10`, chacune avec
// une mesure ou un lien daté (AAAA-MM-JJ), et porte une seule ligne de conclusion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
// Fiches exigées à M0 (A-5.0) et par les tâches qui en dépendent (keycloak : P6-T024) ; une tâche ajoute la sienne ici.
const REQUIRED = ['stalwart', 'synapse', 'opencloud', 'keycloak'];
const CONCLUSION = /^Conclusion : (adoptée avec repli|adoptée|écartée)$/gm;
const DATE = /\b\d{4}-\d{2}-\d{2}\b/;

function sections(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const parts = text.split(/^## /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const title = (nl < 0 ? part : part.slice(0, nl)).trim();
    out.set(title.split(/\s/)[0] ?? title, nl < 0 ? '' : part.slice(nl + 1));
  }
  return out;
}

function check(name: string, text = readFileSync(`${dir}${name}`, 'utf8')): void {
  const secs = sections(text);
  for (let n = 1; n <= 10; n++) {
    const body = secs.get(`Q${n}`);
    assert.ok(body !== undefined, `${name} : section ## Q${n} absente`);
    assert.match(body, DATE, `${name} : Q${n} sans mesure ni lien daté (AAAA-MM-JJ)`);
  }
  const conclusions = [...text.matchAll(CONCLUSION)];
  assert.equal(conclusions.length, 1, `${name} : une et une seule ligne « Conclusion : adoptée|adoptée avec repli|écartée »`);
  if (conclusions[0]?.[1] === 'adoptée avec repli') {
    assert.ok(secs.has('Repli'), `${name} : conclusion « adoptée avec repli » sans section ## Repli`);
  }
}

test('gabarit respecté', () => {
  for (const brick of REQUIRED) readFileSync(`${dir}${brick}-r48.md`, 'utf8');
  const files = readdirSync(dir).filter((f) => f.endsWith('-r48.md'));
  assert.ok(files.length >= REQUIRED.length);
  for (const f of files) check(f);
});

test('repli écrit', () => {
  // Les fiches réelles sont contrôlées par le test précédent ; ici, le contrôle refuse
  // bien une fiche « adoptée avec repli » sans section ## Repli, et l'accepte avec.
  const body = Array.from({ length: 10 }, (_, i) => `## Q${i + 1}\nLu le 2026-12-19.\n`).join('');
  const sansRepli = `${body}Conclusion : adoptée avec repli\n`;
  assert.throws(() => check('essai-r48.md', sansRepli), /## Repli/);
  check('essai-r48.md', `${sansRepli}## Repli\nUne instance par organisation.\n`);
});
