// Le module « platform » (P1) : greffon des routes de P1, gestionnaires des files de P1.
import type { ApiModule } from '../modules.js';

export const platformModule: ApiModule = {
  name: 'platform',
  // Une ligne par sous-module de platform/ (routes.ts de tenants, members, settings…).
  routes: async () => {},
  // Une ligne par file de P1 (provision.tenant, audit.anchor…).
  registerHandlers: () => {},
};
