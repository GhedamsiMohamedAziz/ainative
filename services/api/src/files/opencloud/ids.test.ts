import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FileId, TenantId } from '@aziz/shared';
import { encodeFileId, fileRef } from './ids.js';

test("encodage d'un FileId", () => {
  const id = 'e5b0c1d2$4c510ada!7b2d4f6c' as FileId;
  const t = '0193e2a4-7c10-7a3e-9b1f-3d2c5a8e4f10' as TenantId;
  assert.equal(encodeFileId(id), 'e5b0c1d2%244c510ada%217b2d4f6c');
  assert.equal(fileRef(t, id).type, 'file');
  assert.equal(fileRef(t, id).id, id);
  assert.equal(fileRef(t, id).version, undefined);
  assert.equal(fileRef(t, id, 'v1').version, 'v1');
});
