#!/usr/bin/env node
/**
 * Reprise des facilitateurs saisis à la main (subjects.facilitator sans facilitator_id) vers la liste du projet (0024).
 * Rien n'est écrit sans un fichier relu.
 *
 *   1. node scripts/facilitators_match.js --project "Nom du projet"
 *      Rapproche chaque valeur des noms de la liste (casse, accents et espaces ignorés) et écrit
 *      data/facilitators/<projet>.csv : une ligne par organisation, colonne « choix » préremplie quand le rapprochement est sûr,
 *      vide sinon (« à corriger »). Affiche les valeurs non reconnues avec leur nombre d'organisations.
 *   2. Corriger la colonne « choix » (nom exact d'une entrée de la liste, ou vide pour ne rien faire).
 *   3. node scripts/facilitators_match.js --project "Nom du projet" --apply data/facilitators/<projet>.csv [--create-missing]
 *      Attribue l'entrée choisie. --create-missing ajoute à la liste les noms de « choix » qui n'y sont pas encore.
 *      Une organisation qui a déjà un facilitator_id, ou dont la valeur a changé depuis le fichier, n'est jamais modifiée.
 *
 * Variables (.env.local) : NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Le CSV contient des noms : il reste hors du dépôt.
 */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
const PROJECT = opt('project');
const APPLY = opt('apply');
const CREATE = argv.includes('--create-missing');
if (!PROJECT) { console.error('Usage : --project "Nom du projet" [--apply fichier.csv [--create-missing]]'); process.exit(1); }

const norm = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const clean = v => String(v || '').trim().replace(/\s+/g, ' ');
const COLS = ['subject_id', 'organisation', 'valeur_saisie', 'proposition', 'statut', 'choix'];
const csvCell = v => (/[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...rest] = rows.filter(r => r.some(x => x !== ''));
  return rest.map(r => Object.fromEntries(head.map((h, i) => [h.replace(/^﻿/, ''), r[i] ?? ''])));
}

(async () => {
  const db = require('./_env')();
  const { data: projects, error: e0 } = await db.from('projects').select('id, name').eq('name', PROJECT);
  if (e0) throw e0;
  if (!projects || projects.length !== 1) { console.error(`Projet introuvable ou ambigu : ${PROJECT}`); process.exit(1); }
  const project = projects[0];
  const loadList = async () => {
    const { data, error } = await db.from('project_facilitators').select('id, name, active').eq('project_id', project.id);
    if (error) throw error;
    return data || [];
  };
  let list = await loadList();
  const { data: subjects, error: e1 } = await db.from('subjects').select('id, name, facilitator, facilitator_id')
    .eq('project_id', project.id).is('facilitator_id', null).not('facilitator', 'is', null).order('name');
  if (e1) throw e1;
  const legacy = (subjects || []).filter(s => clean(s.facilitator));

  if (!APPLY) {
    const byNorm = new Map();
    list.forEach(f => { const k = norm(f.name); byNorm.set(k, byNorm.has(k) ? null : f); });   // null : deux entrées ambiguës
    const lines = legacy.map(s => {
      const hit = byNorm.get(norm(s.facilitator));
      return { subject_id: s.id, organisation: s.name, valeur_saisie: s.facilitator, proposition: hit ? hit.name : '', statut: hit ? 'rapproché' : 'à corriger', choix: hit ? hit.name : '' };
    });
    const dir = path.join('data', 'facilitators');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${norm(project.name).replace(/ /g, '_') || 'projet'}.csv`);
    fs.writeFileSync(file, '﻿' + [COLS.join(','), ...lines.map(l => COLS.map(c => csvCell(l[c])).join(','))].join('\n') + '\n');
    const unknown = {};
    lines.filter(l => !l.proposition).forEach(l => { const k = clean(l.valeur_saisie); unknown[k] = (unknown[k] || 0) + 1; });
    console.log(`Projet : ${project.name}`);
    console.log(`Liste du projet : ${list.length} entrée(s). Organisations avec une valeur saisie à la main : ${lines.length}.`);
    console.log(`Rapprochées : ${lines.length - Object.values(unknown).reduce((a, b) => a + b, 0)}. À corriger : ${Object.values(unknown).reduce((a, b) => a + b, 0)}.`);
    Object.entries(unknown).sort((a, b) => b[1] - a[1]).forEach(([v, n]) => console.log(`  · « ${v} » : ${n} organisation(s)`));
    console.log(`\nFichier à relire : ${file}\nPuis : node scripts/facilitators_match.js --project "${project.name}" --apply ${file}${Object.keys(unknown).length ? ' [--create-missing]' : ''}`);
    return;
  }

  const rows = parseCsv(fs.readFileSync(APPLY, 'utf8')).filter(r => clean(r.choix));
  const byName = () => new Map(list.map(f => [clean(f.name).toLowerCase(), f]));
  const missing = [...new Set(rows.map(r => clean(r.choix)).filter(n => !byName().has(n.toLowerCase())))];
  if (missing.length && !CREATE) {
    console.error('Noms absents de la liste du projet (ajoutez-les dans Paramètres du projet, ou relancez avec --create-missing) :');
    missing.forEach(n => console.error(`  · ${n}`));
    process.exit(1);
  }
  if (missing.length) {
    const { error } = await db.from('project_facilitators').insert(missing.map(name => ({ project_id: project.id, name })));
    if (error) throw error;
    console.log(`Ajouté(s) à la liste : ${missing.join(', ')}`);
    list = await loadList();
  }
  const names = byName();
  const current = new Map(legacy.map(s => [s.id, s]));
  let done = 0, skipped = 0;
  for (const r of rows) {
    const s = current.get(r.subject_id);
    const f = names.get(clean(r.choix).toLowerCase());
    if (!s || clean(s.facilitator) !== clean(r.valeur_saisie) || !f) { skipped++; continue; }   // déjà traité ou modifié depuis
    const { error } = await db.from('subjects').update({ facilitator_id: f.id }).eq('id', s.id).is('facilitator_id', null);
    if (error) { console.error(`${s.name} : ${error.message}`); skipped++; } else done++;
  }
  console.log(`Attribué(s) : ${done}. Ignoré(s) (déjà traité, modifié depuis ou erreur) : ${skipped}.`);
  console.log(`Organisations encore sans entrée de liste : ${legacy.length - done}. Relancer sans --apply pour un nouveau fichier.`);
})().catch(e => { console.error(e.message || e); process.exit(1); });
