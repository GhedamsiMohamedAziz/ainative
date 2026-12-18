// Point d'entrée : `node dist/main.js <web|worker|parser|migrate>` (A.3.3). Rend le code de sortie.
import { pathToFileURL } from 'node:url';
import { COMMANDS, loadConfig, type Command, type Config } from './config.js';

// Chaque commande est un fichier `<commande>.ts` qui exporte `run(config)` (web : P1-T012, worker : P1-T024, migrate : P1-T013).
type CommandModule = { run(config: Config): Promise<number> };

export async function main(argv: readonly string[], env: Record<string, string | undefined> = process.env): Promise<number> {
  const command = argv[2];
  if (!COMMANDS.includes(command as Command)) {
    console.error(`commande inconnue ; attendue : ${COMMANDS.join(', ')}`);
    return 1;
  }
  let config: Config;
  try {
    config = loadConfig(env, command as Command);
  } catch (e) {
    console.error((e as Error).message);
    return 1;
  }
  // parser partage le fichier de worker (worker.ts branche ses gestionnaires selon la commande).
  const file = `./${command === 'parser' ? 'worker' : command}.js`;
  let mod: CommandModule;
  try {
    mod = (await import(file)) as CommandModule;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code !== 'ERR_MODULE_NOT_FOUND' || !err.message?.includes(new URL(file, import.meta.url).pathname)) throw e;
    console.error(`commande non livrée : ${command}`);
    return 1;
  }
  return mod.run(config);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv);
