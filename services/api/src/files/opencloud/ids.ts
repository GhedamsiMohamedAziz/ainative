import type { FileId, ResourceRef, TenantId } from '@aziz/shared';

// Un FileId est opaque (il contient `$` et `!`) : on l'encode, on ne le découpe jamais.
// encodeURIComponent laisse `!'()*` en clair : on les encode aussi (forme stricte de la RFC 3986).
export function encodeFileId(id: FileId): string {
  return encodeURIComponent(id).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function fileRef(tenantId: TenantId, id: FileId, version?: string): ResourceRef {
  return version === undefined ? { tenantId, type: 'file', id } : { tenantId, type: 'file', id, version };
}
