#!/usr/bin/env node
// Registre des tâches : lit les prompts (docs/prompts/P<n>-*.md) et les fichiers d'avancement (docs/avancement/P<n>.md).
// Commandes : init | verifier | prochaines <Pn> [nombre]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const ETATS = ['à faire', 'en cours', 'fait', 'bloquée'];
const ID = /P[1-6]-T\d{3}/g;

export function lireTaches(texte) {
  const taches = [];
  const blocs = texte.split(/^### (?=P[1-6]-T\d{3} )/m).slice(1);
  for (const bloc of blocs) {
    const [tete, ...reste] = bloc.split('\n');
    const m = tete.match(/^(P[1-6]-T\d{3})\s*[—–-]\s*(.+)$/);
    if (!m) continue;
    const corps = reste.join('\n');
    const champ = (nom) => (corps.match(new RegExp(`^- ${nom}\\s*:\\s*(.*)$`, 'm')) || [, ''])[1].trim();
    const attend = [...champ("Attend d'autres parties").matchAll(/(P[1-6])\s*:\s*`([^`]+)`/g)].map((x) => `${x[1]}:${x[2].trim()}`);
    taches.push({ id: m[1], titre: m[2].trim(), jalon: champ('Jalon'), prerequis: champ('Prérequis').match(ID) || [], attend });
  }
  return taches;
}

// Table « Livraisons » du chapitre E de chaque prompt : | `symbole` | P2-T014 |
export function lireLivraisons(partie, texte) {
  const livr = new Map();
  const sec = texte.split(/^## E\.1 /m)[1];
  if (!sec) return livr;
  for (const ligne of sec.split(/^## /m)[0].split('\n')) {
    const m = ligne.match(/^\|\s*`([^`]+)`\s*\|\s*(P[1-6]-T\d{3})\s*\|/);
    if (m) livr.set(`${partie}:${m[1].trim()}`, m[2]);
  }
  return livr;
}

export function lireAvancement(texte) {
  const etats = new Map();
  for (const ligne of texte.split('\n')) {
    const c = ligne.split('|').map((x) => x.trim());
    if (c.length >= 4 && /^P[1-6]-T\d{3}$/.test(c[1])) etats.set(c[1], c[2]);
  }
  return etats;
}

function manques(t, etats, livr) {
  const m = t.prerequis.filter((p) => etats.get(p) !== 'fait');
  for (const a of t.attend ?? []) {
    const fournisseur = livr.get(a);
    if (!fournisseur) m.push(`${a} (livraison inconnue)`);
    else if (etats.get(fournisseur) !== 'fait') m.push(`${a} via ${fournisseur}`);
  }
  return m;
}

export function prochaines(taches, etats, livr = new Map()) {
  return taches.filter((t) => (etats.get(t.id) ?? 'à faire') === 'à faire' && manques(t, etats, livr).length === 0);
}

export function bloqueesPar(taches, etats, livr = new Map()) {
  return taches
    .filter((t) => (etats.get(t.id) ?? 'à faire') === 'à faire')
    .map((t) => ({ id: t.id, manque: manques(t, etats, livr) }))
    .filter((t) => t.manque.length);
}

function charger(racine) {
  const dp = join(racine, 'docs/prompts'), da = join(racine, 'docs/avancement');
  const parPartie = {}; const etats = new Map(); const livr = new Map();
  for (const f of readdirSync(dp).filter((f) => /^P[1-6]-.*\.md$/.test(f)).sort()) {
    const texte = readFileSync(join(dp, f), 'utf8');
    parPartie[f.slice(0, 2)] = lireTaches(texte);
    for (const [k, v] of lireLivraisons(f.slice(0, 2), texte)) livr.set(k, v);
  }
  for (const p of Object.keys(parPartie)) {
    const f = join(da, `${p}.md`);
    if (existsSync(f)) for (const [k, v] of lireAvancement(readFileSync(f, 'utf8'))) etats.set(k, v);
  }
  return { parPartie, etats, da, livr };
}

function main([cmd, partie, n = '8'], racine = process.cwd()) {
  const { parPartie, etats, da, livr } = charger(racine);
  if (cmd === 'init') {
    for (const [p, taches] of Object.entries(parPartie)) {
      const f = join(da, `${p}.md`);
      const deja = existsSync(f) ? lireAvancement(readFileSync(f, 'utf8')) : new Map();
      const ancien = existsSync(f) ? readFileSync(f, 'utf8').trimEnd() : `# Avancement ${p}\n\nÉtats possibles : ${ETATS.join(', ')}.\n\n| tâche | état | jalon | PR | date | note |\n|---|---|---|---|---|---|`;
      const ajout = taches.filter((t) => !deja.has(t.id)).map((t) => `| ${t.id} | à faire | ${t.jalon} | | | |`);
      writeFileSync(f, [ancien, ...ajout].join('\n') + '\n');
      console.log(`${p} : ${taches.length} tâches, ${ajout.length} ajoutées`);
    }
    return 0;
  }
  if (cmd === 'verifier') {
    let erreurs = 0; const connus = new Set(Object.values(parPartie).flat().map((t) => t.id));
    for (const [id, etat] of etats) {
      if (!ETATS.includes(etat)) { console.error(`État inconnu « ${etat} » pour ${id}`); erreurs++; }
      if (!connus.has(id)) { console.error(`Tâche ${id} absente des prompts`); erreurs++; }
    }
    for (const t of Object.values(parPartie).flat()) {
      for (const p of t.prerequis) if (!connus.has(p)) { console.error(`${t.id} : prérequis inconnu ${p}`); erreurs++; }
      for (const a of t.attend) if (!livr.has(a)) { console.error(`${t.id} : aucune tâche ne livre ${a}`); erreurs++; }
    }
    for (const [a, id] of livr) if (!connus.has(id)) { console.error(`Livraison ${a} : tâche ${id} absente`); erreurs++; }
    console.log(erreurs ? `${erreurs} erreur(s)` : `Registre cohérent : ${connus.size} tâches`);
    return erreurs ? 1 : 0;
  }
  if (cmd === 'prochaines' && parPartie[partie]) {
    const pretes = prochaines(parPartie[partie], etats, livr).slice(0, Number(n));
    for (const t of pretes) console.log(`${t.id} | ${t.jalon} | ${t.titre}`);
    if (!pretes.length) {
      console.log('AUCUNE tâche prête.');
      for (const b of bloqueesPar(parPartie[partie], etats, livr).slice(0, 10)) console.log(`  ${b.id} attend ${b.manque.join(', ')}`);
    }
    return 0;
  }
  console.error('Usage : node scripts/taches.mjs init | verifier | prochaines <P1..P6> [nombre]');
  return 2;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
