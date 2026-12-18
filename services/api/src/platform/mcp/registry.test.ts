import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ToolSpec } from '@aziz/shared';
import { getTool, listTools, registerTool } from './registry.js';

// Spécimens de B.2.6 : test.read_note, test.write_note, test.send_note.
const fileId = { type: 'string', minLength: 1, maxLength: 64 };
const idempotencyKey = { type: 'string', minLength: 8, maxLength: 200 };
const readNote: ToolSpec = {
  name: 'test.read_note', server: 'workspace', scopes: ['files:read'], approval: 'never',
  taints: ['private', 'untrusted'], sink: 'none', writes: false,
  inputSchema: { type: 'object', additionalProperties: false, required: ['fileId'],
    description: "Lit une note d'essai par son identifiant.", properties: { fileId } },
  outputSchema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } },
};
const writeNote: ToolSpec = {
  name: 'test.write_note', server: 'workspace', scopes: ['files:write'], approval: 'by_scope',
  taints: [], sink: 'internal', writes: true,
  inputSchema: { type: 'object', additionalProperties: false, required: ['fileId', 'text', 'idempotencyKey'],
    description: "Écrit le texte d'une note d'essai.",
    properties: { fileId, text: { type: 'string', maxLength: 2000 }, idempotencyKey } },
  outputSchema: { type: 'object', required: ['written'], properties: { written: { const: true } } },
};
const sendNote: ToolSpec = {
  name: 'test.send_note', server: 'workspace', scopes: ['external:send'], approval: 'always',
  taints: [], sink: 'external', writes: true,
  inputSchema: { type: 'object', additionalProperties: false, required: ['fileId', 'to', 'idempotencyKey'],
    description: "Envoie une note d'essai hors de l'organisation.",
    properties: { fileId, to: { type: 'string', format: 'email' }, idempotencyKey } },
  outputSchema: { type: 'object', required: ['sent'], properties: { sent: { const: true } } },
};
const handler = async () => ({});
// Variante d'un spécimen sous un nom neuf, pour ne pas heurter la règle d'unicité.
let n = 0;
const variant = (base: ToolSpec, patch: Partial<ToolSpec>): ToolSpec => ({ ...base, name: `essai.cas_${'abcdefghijklmnop'[n++]}`, ...patch });
const rejects = (spec: ToolSpec, rule: RegExp) => assert.throws(() => registerTool(spec, handler), rule);

test('les trois outils d\'essai s\'enregistrent', () => {
  registerTool(readNote, handler);
  registerTool(writeNote, handler);
  registerTool(sendNote, handler, { outsideEffect: true });
  const names = listTools('workspace').map((t) => t.spec.name);
  for (const name of ['test.read_note', 'test.write_note', 'test.send_note']) assert.ok(names.includes(name));
});

test('règle 1 : forme du nom', () => {
  for (const name of ['files_read', 'Files.read', 'files.Read']) rejects({ ...readNote, name }, /règle 1/);
  registerTool({ ...readNote, name: 'essai.double' }, handler);
  assert.throws(() => registerTool({ ...readNote, name: 'essai.double' }, handler), /outil déjà enregistré/);
});

test('règle 2 : serveur', () => {
  rejects(variant(readNote, { server: 'drive' as ToolSpec['server'] }), /règle 2/);
});

test('règle 3 : description', () => {
  const input = readNote.inputSchema as Record<string, unknown>;
  const { description: _d, ...sansDescription } = input;
  rejects(variant(readNote, { inputSchema: sansDescription }), /règle 3/);
  rejects(variant(readNote, { inputSchema: { ...input, description: 'x'.repeat(1025) } }), /règle 3/);
  const { additionalProperties: _a, ...ouvert } = input;
  rejects(variant(readNote, { inputSchema: ouvert }), /règle 3/);
});

test('règle 4 : idempotencyKey', () => {
  const input = writeNote.inputSchema as { required: string[]; properties: Record<string, unknown> };
  rejects(variant(writeNote, { inputSchema: { ...input, required: ['fileId', 'text'] } }), /règle 4/);
  rejects(variant(writeNote, { inputSchema: { ...input,
    properties: { ...input.properties, idempotencyKey: { type: 'string', minLength: 1, maxLength: 200 } } } }), /règle 4/);
});

test('règles 5 et 6', () => {
  rejects(variant(sendNote, { approval: 'by_scope' }), /règle 5/);
  rejects(variant(readNote, { approval: 'always' }), /règle 6/);
});

test('règle 7 : portée inconnue', () => {
  rejects(variant(readNote, { scopes: ['docs:read' as ToolSpec['scopes'][number]] }), /règle 7/);
  registerTool(variant(readNote, { scopes: [] }), handler);
});

test('règle 8 : sortie', () => {
  rejects(variant(readNote, { outputSchema: { type: 'array' } }), /règle 8/);
});

test('crochets conservés', () => {
  assert.equal(getTool('test.send_note')?.hooks.outsideEffect, true);
});
