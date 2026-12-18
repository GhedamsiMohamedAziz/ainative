import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCss } from './check-css-logical.js';

test('CSS physique refusé', () => {
  assert.deepEqual(checkCss('.a{margin-left:4px}'), [{ line: 1, property: 'margin-left' }]);
  for (const css of ['.a{left: 0}', '.a { right:0 }', '.a{padding-right:1px}', '.a{border-left:1px solid}', '.a{text-align: left}']) {
    assert.equal(checkCss(css).length, 1, css);
  }
  assert.deepEqual(checkCss('.a{\n  margin-inline-start: 4px;\n  inset-inline-end: 0;\n  text-align: start;\n}\n.b:hover{color:red}'), []);
  assert.deepEqual(checkCss('.a{\n  color: red;\n  right: 0;\n}'), [{ line: 3, property: 'right' }]);
});
