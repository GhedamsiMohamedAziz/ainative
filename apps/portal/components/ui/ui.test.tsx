import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { checkCss } from '../../../../scripts/check-css-logical.js';
import { Button } from './button.js';
import { Field } from './field.js';
import { Dialog } from './dialog.js';
import { Table } from './table.js';
import { LoadMore } from './load-more.js';

test('bouton', () => {
  assert.match(html(<Button>Ok</Button>), /^<button type="button" class="ui-button ui-button--primary"/);
  assert.match(html(<Button variant="danger">Ok</Button>), /class="ui-button ui-button--danger"/);
  const busy = html(<Button busy>Ok</Button>);
  assert.match(busy, /aria-busy="true"/);
  assert.match(busy, /disabled=""/);
});

test('champ', () => {
  const out = html(<Field label="Adresse" name="email" error="Adresse invalide" />);
  const forId = /<label for="([^"]+)"/.exec(out)?.[1];
  const errId = /<p id="([^"]+)"[^>]*>Adresse invalide<\/p>/.exec(out)?.[1];
  assert.ok(forId && errId);
  assert.match(out, new RegExp(`<input[^>]* id="${forId}"`));
  assert.match(out, new RegExp(`aria-describedby="${errId}"`));
  assert.match(out, /aria-invalid="true"/);
});

test('boîte de dialogue native', () => {
  assert.match(html(<Dialog open={false} onClose={() => {}} title="Titre">x</Dialog>), /^<dialog[ >]/);
});

test('tableau', () => {
  const columns = [{ key: 'name', label: 'Nom' }];
  const out = html(<Table columns={columns} rows={[{ name: 'Salma' }]} emptyState="Vide" />);
  assert.match(out, /<table/);
  assert.match(out, /<th scope="col">Nom<\/th>/);
  assert.match(out, /<td>Salma<\/td>/);
  const empty = html(<Table columns={columns} rows={[]} emptyState={<em>Aucun membre</em>} />);
  assert.match(empty, /<em>Aucun membre<\/em>/);
  assert.doesNotMatch(empty, /<table/);
});

test('chargement de la suite', () => {
  assert.equal(html(<LoadMore nextCursor={undefined} label="Suite" onLoadMore={() => {}} />), '');
  assert.match(html(<LoadMore nextCursor="abc" label="Suite" onLoadMore={() => {}} />), /<button type="button"[^>]*>Suite<\/button>/);
});

test('CSS logique', () => {
  for (const f of ['tokens.css', 'base.css']) {
    assert.deepEqual(checkCss(readFileSync(new URL(`./styles/${f}`, import.meta.url), 'utf8')), [], f);
  }
});
