// s18 — Sauvegarde altérée (docs/security/scenarios.md) : la grappe ne détient rien de la machine hors site, la copie
// des ancres est immuable, l'hôte de sauvegarde n'accepte aucune écriture. Contrats : B.2.8, B.5.3, B.6.3, A 5.12.
// Parties hors grappe : rendu (kubectl dans le PATH), `pull.sh` sur faux `rclone`. Partie sur grappe : sautée `cible absente`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAll } from '../../infra/k8s/test/renders.ts';
import { CELL_OF } from './lib/actors.ts';
import { target } from './lib/cluster.ts';
import { http } from './lib/attack.ts';

const skip = target() ? false : 'cible absente';
const OFFSITE = fileURLToPath(new URL('../../infra/backup/offsite/', import.meta.url));

test('s18: aucun identifiant hors site dans la grappe', () => {
  const renders = renderAll();
  assert.ok(renders.length > 0);
  for (const r of renders) {
    assert.equal(r.status, 0, `${r.dir} : ${r.stderr.trim().split('\n')[0] ?? ''}`);
    // B.5.3 : la clé `offsite-ro` est « absente de tout Secret de la grappe ».
    assert.ok(!r.stdout.includes('offsite-ro'), `${r.dir} cite offsite-ro`);
    // A 5.12 : « la grappe ne détient aucun identifiant de la machine hors site » (compte et chemins `aziz-offsite`,
    // docs/ops/offsite-host.md) ; seule sa plage BACKUP_OFFSITE_CIDR figure, en liste de sources de l'entrée (B.2.8).
    assert.ok(!r.stdout.includes('aziz-offsite'), `${r.dir} cite la machine hors site`);
  }
});

test('s18: copie immuable', () => {
  const tmp = mkdtempSync(join(tmpdir(), 's18-'));
  const env = { PATH: `${join(OFFSITE, 'fakes')}:${process.env['PATH'] ?? ''}`, OFFSITE_ROOT: join(tmp, 'root'),
    FAKE_RCLONE_SRC: join(tmp, 'src') };
  const day = 'anchors/2026/12/2026-12-17.json';
  const source = (content: string) => {
    const path = join(env.FAKE_RCLONE_SRC, 'aziz-c1-anchors', day);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  const pull = () => spawnSync('sh', [join(OFFSITE, 'pull.sh'), 'c1', 'anchors'], { env, encoding: 'utf8' });
  const copy = join(env.OFFSITE_ROOT, 'c1', 'anchors', day);
  source('{"rowCount":10}');
  assert.equal(pull().status, 0);
  assert.equal(readFileSync(copy, 'utf8'), '{"rowCount":10}');
  // B.6.3 `pull.sh` : `--immutable` sur `anchors` : un objet déjà copié qui change à la source fait échouer le tirage
  // (code 1) au lieu d'écraser la copie.
  source('{"rowCount":11}');
  assert.equal(pull().status, 1);
  assert.equal(readFileSync(copy, 'utf8'), '{"rowCount":10}');
});

test('s18: écriture refusée sur l\'hôte de sauvegarde', { skip }, async () => {
  const t = target();
  assert.ok(t);
  const cellId = CELL_OF[t];
  const env = readFileSync(new URL(`../../infra/k8s/cells/${cellId}/cell.env`, import.meta.url), 'utf8');
  const host = /^BACKUP_HOST=(\S+)$/m.exec(env)?.[1];
  assert.ok(host, `BACKUP_HOST absent de cells/${cellId}/cell.env`);
  for (const method of ['PUT', 'DELETE']) {
    const r = await http(`https://${host}/aziz-${cellId}-anchors/x`, { method, body: method === 'PUT' ? 'altéré' : undefined });
    // B.2.8 « Méthodes » : `GET`, `HEAD` ; toute autre rend `405` à l'entrée, avant le stockage objet.
    assert.equal(r.status, 405, `${method} : HTTP ${r.status}`);
  }
});
