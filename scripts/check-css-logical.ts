// Refuse les propriétés CSS physiques (interface droite-à-gauche) : P1-T002.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const PHYSICAL = /^((margin|padding|border)-(left|right)(-[a-z]+)?|left|right|border-(top|bottom)-(left|right)-radius)$/;
const PHYSICAL_VALUE = /^(text-align|float|clear)$/;
// piggy: lecture ligne par ligne, une déclaration sur plusieurs lignes n'est vue que par sa première ; voie de montée : analyseur CSS.
const DECLARATION = /(?:^|[{;])\s*([a-z-]+)\s*:\s*([^;{}]*)/g;

export function checkCss(text: string): { line: number; property: string }[] {
  const found: { line: number; property: string }[] = [];
  text.split('\n').forEach((content, i) => {
    for (const [, property = '', value = ''] of content.matchAll(DECLARATION)) {
      if (PHYSICAL.test(property) || (PHYSICAL_VALUE.test(property) && /^(left|right)\b/.test(value.trim()))) {
        found.push({ line: i + 1, property });
      }
    }
  });
  return found;
}

function cssFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.css') && !/(^|\/)(node_modules|\.next)\//.test(f))
    .map((f) => join(dir, f));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : cssFiles('apps/portal');
  let failed = false;
  for (const file of files) {
    for (const { line, property } of checkCss(readFileSync(file, 'utf8'))) {
      console.error(`${file}:${line} ${property}`);
      failed = true;
    }
  }
  process.exit(failed ? 1 : 0);
}
