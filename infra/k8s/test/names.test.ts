// P5-T014 : noms aziz-*, étiquettes obligatoires de B.3.1, aucune mention de nginx (R-07), sur le rendu de cells/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { KubeObject } from '../lib/kubectl.js';
import { isVendor, podTemplates, renderAll, vendorKeys } from './renders.js';

// Le compte de service `default` est créé par Kubernetes dans chaque espace ; base/common ne fait que le corriger
// (jeton non monté) et ne peut pas le renommer.
const builtIn = (o: KubeObject) => o.kind === 'ServiceAccount' && o.metadata.name === 'default';

test('noms: préfixe', () => {
  const vendor = vendorKeys();
  for (const r of renderAll()) {
    for (const o of r.objects) {
      if (isVendor(vendor, o) || builtIn(o)) continue;
      assert.match(o.metadata.name, /^aziz-/, `${r.dir} : ${o.kind}/${o.metadata.name}`);
    }
  }
});

test('noms: étiquettes', () => {
  const vendor = vendorKeys();
  for (const r of renderAll()) {
    const zones = new Map([[`aziz-${r.cell}`, 'app'], [`aziz-${r.cell}-office`, 'office']]);
    for (const ns of r.objects.filter((o) => o.kind === 'Namespace' && o.metadata.name.startsWith('aziz-'))) {
      const labels = (ns.metadata as { labels?: Record<string, string> }).labels ?? {};
      const where = `${r.dir} : espace ${ns.metadata.name}`;
      assert.equal(labels['app.kubernetes.io/name'], ns.metadata.name, where);
      assert.equal(labels['app.kubernetes.io/part-of'], 'aziz', where);
      assert.equal(labels['aziz.io/cell'], r.cell, where);
      assert.ok(labels['aziz.io/zone'], where);
      const zone = zones.get(ns.metadata.name);
      if (zone) assert.equal(labels['aziz.io/zone'], zone, where);
    }
    for (const o of r.objects.filter((x) => !isVendor(vendor, x) && x.metadata.namespace?.startsWith('aziz-'))) {
      for (const t of podTemplates(o)) {
        const labels = t.metadata?.labels ?? {};
        const where = `${r.dir} : gabarit de pod de ${o.kind}/${o.metadata.name}`;
        assert.match(labels['app.kubernetes.io/name'] ?? '', /^aziz-/, where);
        assert.equal(labels['app.kubernetes.io/part-of'], 'aziz', where);
        assert.equal(labels['aziz.io/cell'], r.cell, where);
        const zone = zones.get(o.metadata.namespace ?? '');
        assert.ok(labels['aziz.io/zone'], where);
        if (zone) assert.equal(labels['aziz.io/zone'], zone, where);
      }
    }
  }
});

test('noms: pas de nginx', () => {
  for (const r of renderAll()) assert.doesNotMatch(r.stdout, /nginx/i, `${r.dir} : nginx cité (R-07)`);
});
