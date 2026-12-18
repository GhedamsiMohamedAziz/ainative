// Liste des modules de `api` (A.4.6). Chaque partie y ajoute une ligne, dans l'ordre imposé :
// platform, files, ai, data, agents, browser, connectors.
import type { FastifyPluginAsync } from 'fastify';
import type { SecretId, Subject } from '@aziz/shared';
import { platformModule } from './platform/index.js';

// piggy: Tx déclaré ici tant que platform/db n'existe pas ; P1-T015 le déplace dans platform/db/index.ts et l'importe ici
export type QueryResult<R> = { rows: R[]; rowCount: number };
export type Tx = { query<R = unknown>(sql: string, params?: readonly unknown[]): Promise<QueryResult<R>> };

export type ApiModule = {
  name: string;
  routes?: FastifyPluginAsync;
  registerTools?: () => void;
  registerHandlers?: (command: 'worker' | 'parser') => void;
  purge?: (now: Date) => Promise<void>; // appelée par purge.daily (B.6.2)
  dataReaderLogin?: (tx: Tx, subject: Subject) => Promise<{ role: string; secretId: SecretId; schema: string }>; // module data seulement (P3)
};

export const modules: ApiModule[] = [
  platformModule,
];
