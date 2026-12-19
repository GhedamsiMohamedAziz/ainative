import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromWireName, toWireName } from './tool-names.js';

test("noms d'outils", () => {
  assert.equal(toWireName('files.read_binary'), 'files_read_binary');
  assert.equal(fromWireName('files_read_binary', ['files.read_binary', 'files.read']), 'files.read_binary');
  assert.equal(fromWireName('files_read', ['files.read_binary', 'files.read']), 'files.read');
  assert.equal(fromWireName('files_delete', ['files.read_binary', 'files.read']), null);
});
