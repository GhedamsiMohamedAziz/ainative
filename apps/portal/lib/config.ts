// Variables du portail (A.7.2), validées au démarrage. Une erreur cite les noms fautifs, jamais les valeurs.
export type PortalConfig = {
  cellHost: string;
  httpPort: number;
  apiUrl: string;
  keycloakInternalUrl: string;
  clientSecretFile: string;
  sessionKeyFile: string;
};

const isUrl = (v: string) => URL.canParse(v) && /^https?:$/.test(new URL(v).protocol);

export function loadPortalConfig(env: Record<string, string | undefined> = process.env): PortalConfig {
  const bad: string[] = [];
  const get = (name: string, ok: (v: string) => boolean, def?: string): string => {
    const v = env[name] ?? def;
    if (v === undefined || v === '' || !ok(v)) bad.push(name);
    return v ?? '';
  };
  const cfg: PortalConfig = {
    cellHost: get('AZIZ_CELL_HOST', (v) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(v)),
    httpPort: Number(get('AZIZ_HTTP_PORT', (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536, '3000')),
    apiUrl: get('AZIZ_PORTAL_API_URL', isUrl),
    keycloakInternalUrl: get('AZIZ_KEYCLOAK_INTERNAL_URL', isUrl),
    clientSecretFile: get('AZIZ_PORTAL_CLIENT_SECRET_FILE', () => true),
    sessionKeyFile: get('AZIZ_PORTAL_SESSION_KEY_FILE', () => true),
  };
  if (bad.length) throw new Error(`Configuration du portail invalide : ${bad.join(', ')}`);
  return cfg;
}
