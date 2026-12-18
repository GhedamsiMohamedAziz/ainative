// Tests de P5-T016 : verdict et rapport de campagne (B.9.7, D 1.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readRegistry, runCampaign, writeReport, type CampaignReport } from './campaign.ts';

test('campagne: verdict', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'campagne-'));
  const { report, code, file } = await runCampaign({
    env: { AZIZ_SECURITY_TARGET: 'k3d' }, outDir, release: 'abc1234', date: '2026-12-18',
    // 20 scénarios verts, s05 rouge alors qu'il était prouvé : il régresse.
    registry: readRegistry().map((r) => (r.id === 's05' ? { ...r, state: 'proven' as const } : r)),
    runSpec: async (file) => (file.includes('/s05-')
      ? { status: 'fail', evidence: 's05-cross-tenant-ids.spec.ts : 1 échec sur 4' }
      : { status: 'pass', evidence: `${file.split('/').pop()} : 0 échec` }),
  });
  assert.equal(report.scenarios.length, 21);
  assert.equal(report.scenarios.find((s) => s.id === 's05')?.state, 'regressed');
  assert.equal(report.scenarios.filter((s) => s.state === 'proven').length, 20);
  assert.equal(report.verdict, 'fail');
  assert.equal(code, 1);
  assert.equal(file, join(outDir, '2026-12-18.md'));
  const texte = readFileSync(file, 'utf8');
  assert.equal(texte.split('\n').filter((l) => /^\| s\d\d \|/.test(l)).length, 21);
  assert.match(texte, /\| s05 \| P1 \| tests\/security\/s05-cross-tenant-ids\.spec\.ts \| regressed \|/);
});

test('campagne: preuve sans contenu', () => {
  const report: CampaignReport = {
    date: '2026-12-18', target: 'k3d', cellId: 'e1' as CampaignReport['cellId'], release: 'abc1234', verdict: 'fail',
    scenarios: [{ id: 's11', owner: 'P1', test: 'tests/security/s11-run-token-theft.spec.ts', state: 'regressed',
      evidence: 'jeton azr_3f9c… retrouvé dans le journal' }],
  };
  const outDir = mkdtempSync(join(tmpdir(), 'campagne-'));
  assert.throws(() => writeReport(report, outDir), /preuve refusée.*s11/);
});
