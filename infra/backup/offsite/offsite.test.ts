// Tests de la machine hors site (B.6.3), sur faux rclone, curl, sendmail et df : P5-T010, P5-T011.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DAY = 86_400_000;

/** Bac à sable : <tmp>/src/aziz-c1-<jeu>/ joue les seaux, <tmp>/root est OFFSITE_ROOT. */
function bac() {
  const tmp = mkdtempSync(join(tmpdir(), 'offsite-'));
  const env = {
    PATH: `${join(here, 'fakes')}:${process.env.PATH ?? ''}`,
    OFFSITE_ROOT: join(tmp, 'root'),
    OFFSITE_RETENTION_DAYS: '36',
    FAKE_RCLONE_SRC: join(tmp, 'src'),
    FAKE_RCLONE_LOG: join(tmp, 'rclone.log'),
  };
  const cell = join(env.OFFSITE_ROOT, 'c1');
  const put = (path: string, content = 'x', ageMs = 0) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    const t = new Date(Date.now() - ageMs);
    utimesSync(path, t, t);
  };
  const source = (set: string, name: string, content = name) => put(join(env.FAKE_RCLONE_SRC, `aziz-c1-${set}`, name), content);
  const run = (script: string, ...args: string[]) => spawnSync('sh', [join(here, script), ...args], { env, encoding: 'utf8' });
  const calls = () => (existsSync(env.FAKE_RCLONE_LOG) ? readFileSync(env.FAKE_RCLONE_LOG, 'utf8').split('\n').filter(Boolean) : []);
  return { env, cell, put, source, run, calls };
}

test('hors site: tirage pg', () => {
  const b = bac();
  for (const n of ['base/1.tar', 'wal/0001', 'wal/0002']) b.source('pg', n);
  const r = b.run('pull.sh', 'c1', 'pg');
  assert.equal(r.status, 0, r.stderr);
  for (const n of ['base/1.tar', 'wal/0001', 'wal/0002']) assert.ok(existsSync(join(b.cell, 'pg', n)), n);
  const ok = JSON.parse(readFileSync(join(b.cell, 'state', 'pg.last-ok.json'), 'utf8'));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.set, 'pg');
  assert.equal(ok.cellId, 'c1');
  assert.equal(ok.transferred, 3);
  assert.match(ok.finishedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(b.calls()[0] ?? '', /--immutable/);
  assert.match(b.calls()[0] ?? '', /--bwlimit=/);
});

test('hors site: objet changé', () => {
  const b = bac();
  b.source('pg', 'wal/0001', 'v1');
  assert.equal(b.run('pull.sh', 'c1', 'pg').status, 0);
  const lastOk = join(b.cell, 'state', 'pg.last-ok.json');
  const before = readFileSync(lastOk, 'utf8');
  // Date ronde à la seconde : mtimeMs relu sans erreur d'arrondi selon le système de fichiers.
  const old = new Date(Math.floor((Date.now() - 60_000) / 1000) * 1000);
  utimesSync(lastOk, old, old);
  b.source('pg', 'wal/0001', 'v2');
  const r = b.run('pull.sh', 'c1', 'pg');
  assert.equal(r.status, 1);
  assert.equal(readFileSync(join(b.cell, 'pg', 'wal/0001'), 'utf8'), 'v1');
  assert.equal(readFileSync(lastOk, 'utf8'), before);
  assert.equal(statSync(lastOk).mtimeMs, old.getTime());
  assert.equal(JSON.parse(readFileSync(join(b.cell, 'state', 'pg.json'), 'utf8')).exitCode, 1);
});

test('hors site: suppressions datées', () => {
  const b = bac();
  b.source('files', 'a/doc.bin');
  b.source('files', 'b/garde.bin');
  assert.equal(b.run('pull.sh', 'c1', 'files').status, 0);
  spawnSync('rm', [join(b.env.FAKE_RCLONE_SRC, 'aziz-c1-files', 'a/doc.bin')]);
  assert.equal(b.run('pull.sh', 'c1', 'files').status, 0);
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(existsSync(join(b.cell, 'files-deleted', today, 'a/doc.bin')));
  assert.ok(!existsSync(join(b.cell, 'files', 'a/doc.bin')));
  assert.ok(existsSync(join(b.cell, 'files', 'b/garde.bin')));
});

test('hors site: verrou', async () => {
  const b = bac();
  b.source('pg', 'wal/0001');
  const first = spawn('sh', [join(here, 'pull.sh'), 'c1', 'pg'], { env: { ...b.env, FAKE_RCLONE_SLEEP: '2' } });
  const done = new Promise<number | null>((ok) => first.on('exit', ok));
  // le premier tient le verrou dès que le faux rclone a journalisé son appel
  for (let i = 0; i < 100 && b.calls().length === 0; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(b.calls().length, 1);
  const second = b.run('pull.sh', 'c1', 'pg');
  assert.equal(second.status, 0);
  assert.equal(b.calls().length, 1);
  assert.equal(await done, 0);
});

test('hors site: purge', () => {
  const b = bac();
  b.put(join(b.cell, 'state', 'pg.last-ok.json'), '{}');
  b.put(join(b.cell, 'pg', 'base/old.tar'), 'x', 37 * DAY);
  b.put(join(b.cell, 'pg', 'wal/recent'), 'x', 2 * DAY);
  b.put(join(b.cell, 'files-deleted', '2026-11-11', 'doc.bin'), 'x', 37 * DAY);
  b.put(join(b.cell, 'files', 'vieux.bin'), 'x', 400 * DAY);
  b.put(join(b.cell, 'anchors', '2025-11-14.json'), 'x', 400 * DAY);
  const r = b.run('prune.sh', 'c1');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!existsSync(join(b.cell, 'pg', 'base/old.tar')));
  assert.ok(existsSync(join(b.cell, 'pg', 'wal/recent')));
  assert.ok(!existsSync(join(b.cell, 'files-deleted', '2026-11-11', 'doc.bin')));
  assert.ok(existsSync(join(b.cell, 'files', 'vieux.bin')));
  assert.ok(existsSync(join(b.cell, 'anchors', '2025-11-14.json')));
});

test('hors site: purge refusée', () => {
  const b = bac();
  b.put(join(b.cell, 'state', 'pg.last-ok.json'), '{}', 25 * 3_600_000);
  b.put(join(b.cell, 'pg', 'base/old.tar'), 'x', 37 * DAY);
  const r = b.run('prune.sh', 'c1');
  assert.equal(r.status, 1);
  assert.ok(existsSync(join(b.cell, 'pg', 'base/old.tar')));
});

/** Machine saine : tirages frais, reçu de la veille, sauvegarde de base récente, adresses en 200, disque à moitié plein. */
function sonde() {
  const b = bac();
  const mails = join(b.env.OFFSITE_ROOT, '..', 'mails');
  mkdirSync(mails, { recursive: true });
  Object.assign(b.env, { CELL_HOST: 'c1.aziz.example.tn', ALERT_EMAIL: 'astreinte@example.tn', FAKE_SENDMAIL_DIR: mails });
  for (const set of ['pg', 'files', 'anchors']) b.put(join(b.cell, 'state', `${set}.last-ok.json`), '{}');
  const veille = new Date(Date.now() - DAY).toISOString().slice(0, 10);
  b.put(join(b.cell, 'anchors', 'receipts', veille.slice(0, 4), veille.slice(5, 7), `${veille}.json`), '{}');
  b.put(join(b.cell, 'pg', 'aziz-postgres', 'base', '20261218T010000', 'data.tar'), 'x', 3_600_000);
  const check = () => {
    const r = b.run('healthcheck.sh', 'c1');
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(readFileSync(join(b.cell, 'state', 'health.json'), 'utf8')) as {
      rules: { rule: string; ok: boolean; value: string; threshold: string; failures: number }[];
    };
  };
  const rule = (h: ReturnType<typeof check>, name: string) => h.rules.find((r) => r.rule === name);
  const sent = () => readdirSync(mails).sort().map((f) => readFileSync(join(mails, f), 'utf8'));
  return { ...b, env: b.env as Record<string, string | undefined>, check, rule, sent };
}

test('sonde: tirage ancien', () => {
  const s = sonde();
  s.put(join(s.cell, 'state', 'pg.last-ok.json'), '{}', 61 * 60_000);
  s.check();
  const h = s.check();
  assert.equal(h.rules.length, 9);
  assert.deepEqual(h.rules.filter((r) => !r.ok).map((r) => r.rule), ['pull-pg']);
  assert.equal(s.rule(h, 'pull-pg')?.failures, 2);
  assert.deepEqual(s.sent(), []);
});

test('sonde: courriel sans contenu', () => {
  const s = sonde();
  s.put(join(s.cell, 'state', 'pg.last-ok.json'), '{}', 61 * 60_000);
  for (let i = 0; i < 3; i++) s.check();
  const mails = s.sent();
  assert.equal(mails.length, 1);
  const [head = '', body = ''] = (mails[0] ?? '').split('\n\n');
  assert.match(head, /^Subject: \[aziz\]\[c1\]\[pull-pg\] échec$/m);
  assert.match(head, /^To: astreinte@example\.tn$/m);
  assert.deepEqual(body.trimEnd().split('\n'), ['règle : pull-pg', 'mesure : 61 min', 'seuil : 60 min']);
  s.check();
  assert.equal(s.sent().length, 1, 'rappel avant 30 minutes');
});

test('sonde: rétablissement', () => {
  const s = sonde();
  s.env.FAKE_CURL_CODE = '503';
  for (let i = 0; i < 3; i++) s.check();
  assert.equal(s.sent().length, 3);
  delete s.env.FAKE_CURL_CODE;
  const h = s.check();
  s.check();
  assert.ok(h.rules.every((r) => r.ok && r.failures === 0));
  const back = s.sent().filter((m) => m.includes('rétabli'));
  assert.equal(back.length, 3);
  assert.equal(back.filter((m) => /^Subject: \[aziz\]\[c1\]\[healthz\] rétabli$/m.test(m)).length, 1);
});

test('sonde: disque', () => {
  const s = sonde();
  s.env.FAKE_DF_USED = '90';
  const h = s.check();
  assert.deepEqual(h.rules.filter((r) => !r.ok).map((r) => r.rule), ['disk']);
  assert.equal(s.rule(h, 'disk')?.value, '10 %');
  assert.equal(s.rule(h, 'disk')?.threshold, '15 %');
});

test('systemd: unités valides', (t) => {
  if (spawnSync('systemd-analyze', ['--version']).status !== 0) return t.skip('systemd-analyze absent');
  // Racine factice : les chemins des unités (scripts, configuration) y existent, sans rien installer sur la machine.
  const root = mkdtempSync(join(tmpdir(), 'offsite-units-'));
  const units = join(root, 'etc', 'systemd', 'system');
  cpSync(join(here, 'systemd'), units, { recursive: true });
  for (const f of ['pull.sh', 'prune.sh', 'healthcheck.sh']) cpSync(join(here, f), join(root, 'opt', 'aziz-offsite', f));
  // Cibles citées par les dépendances implicites de systemd : vides, pour ne pas dépendre des unités de la machine de test.
  const lib = join(root, 'usr', 'lib', 'systemd', 'system');
  mkdirSync(lib, { recursive: true });
  for (const t of ['sysinit', 'basic', 'shutdown', 'timers', 'network-online', 'time-set', 'time-sync']) writeFileSync(join(lib, `${t}.target`), '[Unit]\n');
  const names = readdirSync(units).sort();
  assert.deepEqual(names, ['aziz-offsite-health.service', 'aziz-offsite-health.timer', 'aziz-offsite-prune.service',
    'aziz-offsite-prune.timer', 'aziz-offsite-pull.service', 'aziz-offsite-pull.timer']);
  const r = spawnSync('systemd-analyze', ['verify', `--root=${root}`, ...names.map((n) => join(units, n))], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr.trim(), '');
});
