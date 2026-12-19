// Fumée de la bibliothèque de charge : une itération du parcours (P5-T061).
// k6 run --iterations 1 tests/load/lib.smoke.js, contre tests/load/fakes/server.ts.
import { loadConfig } from './lib/config.js';
import { login } from './lib/auth.js';
import { redThread } from './lib/journeys.js';

// Contexte d'initialisation : la garde de production s'applique avant toute requête.
const cfg = loadConfig(__ENV, open);

export const options = {
  thresholds: { checks: ['rate==1'], http_req_failed: ['rate==0'] },
};

export default function () {
  const account = cfg.accounts[(__VU - 1) % cfg.accounts.length];
  const tenantId = cfg.tenants[(__VU - 1) % cfg.tenants.length];
  redThread(login(cfg, account), tenantId);
}
