// Application de test (P1-T012) : construite sans écoute réseau ; le journal est capturé ligne à ligne dans `logs`.
import type { CellId } from '@aziz/shared';
import type { Config } from '../../src/config.js';
import { buildApp, type BuildOptions } from '../../src/web.js';

const config: Config = {
  command: 'web', cellId: 'c1' as CellId, cellHost: 'aziz.localhost', httpPort: 0, logLevel: 'info',
  shutdownGraceSeconds: 25, dbPoolMax: 10,
  db: {
    cellUrl: 'postgres://aziz_app:test@127.0.0.1:5432/aziz_cell_test',
    globalUrl: 'postgres://aziz_app:test@127.0.0.1:5432/aziz_global_test',
    directHost: '127.0.0.1:5432', ownerCellUrl: undefined, ownerGlobalUrl: undefined,
  },
  keycloak: { internalUrl: 'http://127.0.0.1:8080', clientSecret: undefined },
  bootstrapOperator: undefined,
  secrets: { keyDir: '/nonexistent', activeKeyId: 'k1' },
  queueWorkerTakesParser: false,
  smtp: { url: undefined, password: undefined, from: undefined },
  aiEndpointsFile: '/nonexistent/endpoints.json',
  settingsDefaultsFile: undefined,
  egressProxyUrl: undefined,
};

export async function buildTestApp(overrides: Partial<Config> & Omit<BuildOptions, 'logStream'> = {}) {
  const { modules, ...rest } = overrides;
  const logs: Record<string, unknown>[] = [];
  const app = await buildApp({ ...config, ...rest }, {
    ...(modules && { modules }),
    logStream: { write: (line: string) => { logs.push(JSON.parse(line) as Record<string, unknown>); } },
  });
  return { app, logs };
}
