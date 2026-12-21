// Test de fumée du parcours OSC par les routes API, sur une installation de TEST.
// Usage : node scripts/smoke_osc.js https://app.vercel.app <slug-du-lien-public> [id-d-un-coach-du-projet]
// Avec l'id d'un coach : vérifie aussi les deux types de liens (générique, lien personnel ?coach=, lien d'un ex-coach).
// Crée une OSC fictive, répond à 2 sections, vérifie la reprise, termine, soumet.
// Turnstile doit être désactivé sur l'installation de test (TURNSTILE_SECRET_KEY vide).
const [base, slug, coachId] = process.argv.slice(2);
if (!base || !slug) { console.error('Usage : node scripts/smoke_osc.js <url> <slug>'); process.exit(1); }
const post = async (path, body) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
let failed = 0;
const check = (label, ok) => { console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${label}`); if (!ok) failed++; };

(async () => {
  const email = `smoke-${Date.now()}@example.org`;
  const profile = { country: 'MA', orgType: 'ngo', orgSize: '6-20' };
  const e = await post('/api/public/enter', { slug, name: 'OSC test', firstName: 'Test', lastName: 'Osc', email, consent: true, ...profile });
  check('entrée par le lien public → dossier créé', e.json.status === 'created' && /\/a\//.test(e.json.url));
  const token = e.json.url.split('/a/')[1];
  let d0 = (await post('/api/osc/load', { token })).json;
  check('entrée sans profil facultatif : champs vides, aucune erreur', d0.subject.founded_year == null && d0.subject.history == null && d0.subject.budget_band == null && d0.subject.projects_done == null);

  // Entrée avec le profil facultatif : valeurs retrouvées à l'identique ; valeurs invalides refusées côté serveur
  const full = { founded_year: 1998, history: 'Née en 1998.\nTrois grandes étapes.', budget_band: '10k-50k', main_funders: 'Bailleur A, Bailleur B', projects_done: 12, projects_ongoing: 2, projects_ongoing_list: 'Projet 1\nProjet 2' };
  const ef = await post('/api/public/enter', { slug, name: 'OSC profil', firstName: 'P', lastName: 'P', email: 'f' + email, consent: true, ...profile, profile: full });
  check('entrée avec profil → dossier créé', ef.json.status === 'created');
  const df = (await post('/api/osc/load', { token: ef.json.url.split('/a/')[1] })).json;
  check('profil retrouvé à l\'identique', Object.entries(full).every(([k, v]) => df.subject[k] === v));
  const year = new Date().getFullYear();
  const invalid = { 'année dans le futur': { founded_year: year + 1 }, 'année avant 1900': { founded_year: 1899 }, 'nombre négatif': { projects_done: -1 },
    'nombre trop grand': { projects_ongoing: 1000 }, 'nombre décimal': { projects_done: 1.5 }, 'texte trop long': { history: 'x'.repeat(1001) },
    'bailleurs trop longs': { main_funders: 'x'.repeat(301) }, 'liste trop longue': { projects_ongoing_list: 'x'.repeat(501) }, 'tranche inconnue': { budget_band: 'gigantesque' } };
  for (const [label, p] of Object.entries(invalid)) {
    const r = await post('/api/public/enter', { slug, name: 'X', firstName: 'A', lastName: 'B', email: 'i' + Date.now() + email, consent: true, ...profile, profile: p });
    check(`entrée : ${label} refusé(e)`, r.status === 400);
  }

  const noConsent = await post('/api/public/enter', { slug, name: 'X', firstName: 'A', lastName: 'B', email: 'x' + email, ...profile });
  check('consentement obligatoire', noConsent.status === 400);

  const noNames = await post('/api/public/enter', { slug, name: 'X', email: 'y' + email, consent: true, ...profile });
  check('prénom et nom du contact obligatoires', noNames.status === 400);

  const withFac = await post('/api/public/enter', { slug, name: 'X', firstName: 'A', lastName: 'B', email: 'z' + email, consent: true, facilitator: 'Saisi par l\'organisation', ...profile });
  check('facilitateur refusé à l\'entrée publique', withFac.status === 400);
  const pubInfo = await fetch(`${base}/api/public/project?slug=${encodeURIComponent(slug)}`).then(r => r.json()).catch(() => ({}));
  check('aucune liste de facilitateurs envoyée au public', !('facilitators' in pubInfo));

  let d = (await post('/api/osc/load', { token })).json;
  check('nom et prénom du contact enregistrés', d.subject?.contact_first_name === 'Test' && d.subject?.contact_last_name === 'Osc');
  check('9 sections chargées', d.sections?.length === 9);
  const bank = d.questions.filter(q => !q.assessment_id && q.format === 'scale');
  check('124 questions chargées', bank.length === 124);
  check('aucun score envoyé à l\'OSC', !JSON.stringify(d).match(/"score\w*"\s*:/i));

  const bySec = n => bank.filter(q => q.section_id === d.sections.find(s => s.num === n).id);
  const codes = ['1', '2', '3', 'NA'];
  for (const n of [1, 2]) for (const [i, q] of bySec(n).entries())
    await post('/api/osc/save', { token, op: 'answer', questionId: q.id, code: codes[i % 4], support: i % 4 < 2 });
  await post('/api/osc/save', { token, op: 'comment', section: '1', text: 'Commentaire de test' });

  // « Coupure » : on recharge comme après une reconnexion
  d = (await post('/api/osc/load', { token })).json;
  const answered = d.answers.filter(a => a.code).length;
  check(`reprise : ${answered} réponses retrouvées (sections 1 et 2)`, answered === bySec(1).length + bySec(2).length);
  check('commentaire de section retrouvé', d.assessment.section_comments['1'] === 'Commentaire de test');
  const three = d.answers.find(a => a.code === '3');
  check('appui effacé pour une réponse 3', three && three.support === null);

  const pr = await post('/api/osc/save', { token, op: 'profile', patch: { country: 'MA', org_type: 'ngo', org_size: '6-20' } });
  check('fiche organisation (pays, type, taille) enregistrée', pr.json.ok === true);
  check('valeur hors liste refusée', (await post('/api/osc/save', { token, op: 'profile', patch: { country: 'mars' } })).status === 400);
  const up = await post('/api/osc/save', { token, op: 'profile', patch: { founded_year: '2005', history: ' Histoire <b>courte</b> ', budget_band: '50k-250k', projects_done: '3', projects_ongoing: '' } });
  check('profil complété depuis le tableau de bord', up.json.ok === true);
  check('profil : année dans le futur refusée', (await post('/api/osc/save', { token, op: 'profile', patch: { founded_year: year + 1 } })).status === 400);
  check('profil : nombre négatif refusé', (await post('/api/osc/save', { token, op: 'profile', patch: { projects_done: -5 } })).status === 400);
  check('profil : texte trop long refusé', (await post('/api/osc/save', { token, op: 'profile', patch: { history: 'x'.repeat(1001) } })).status === 400);
  check('profil : tranche inconnue refusée', (await post('/api/osc/save', { token, op: 'profile', patch: { budget_band: 'zzz' } })).status === 400);
  check('prénom vide refusé', (await post('/api/osc/save', { token, op: 'profile', patch: { contact_first_name: ' ' } })).status === 400);
  check('facilitateur refusé par osc/save', (await post('/api/osc/save', { token, op: 'profile', patch: { facilitator: 'X' } })).status === 403);
  check('facilitator_id refusé par osc/save', (await post('/api/osc/save', { token, op: 'profile', patch: { facilitator_id: '00000000-0000-0000-0000-000000000000' } })).status === 403);
  await post('/api/osc/save', { token, op: 'deepen', section: '1', value: true });
  await post('/api/osc/save', { token, op: 'deepen', section: '2', value: false });
  d = (await post('/api/osc/load', { token })).json;
  check('fiche organisation retrouvée au rechargement', d.subject.country === 'MA' && d.subject.org_type === 'ngo' && d.subject.org_size === '6-20');
  check('profil retrouvé au rechargement (texte conservé tel quel, jamais interprété)', d.subject.founded_year === 2005 && d.subject.history === 'Histoire <b>courte</b>' && d.subject.budget_band === '50k-250k' && d.subject.projects_done === 3 && d.subject.projects_ongoing === null);
  check('approfondissement par section retrouvé', d.assessment.section_deepen['1'] === true && d.assessment.section_deepen['2'] === false);
  check('type d\'évaluation transmis (baseline)', d.assessment.type === 'baseline');

  const early = await post('/api/osc/submit', { token });
  check('soumission refusée tant que tout n\'est pas complet', early.status === 400 && early.json.error === 'incomplete');

  for (let n = 3; n <= 9; n++) for (const q of bySec(n)) await post('/api/osc/save', { token, op: 'answer', questionId: q.id, code: '2', support: false });
  const sub = await post('/api/osc/submit', { token });
  check('soumission acceptée', sub.json.ok === true);
  d = (await post('/api/osc/load', { token })).json;
  check('statut « soumise »', d.assessment.status === 'submitted');

  const bad = await post('/api/osc/load', { token: 'x'.repeat(43) });
  check('jeton inconnu refusé', bad.status === 404);

  const again = await post('/api/public/enter', { slug, name: 'Un autre nom', firstName: 'A', lastName: 'B', email, consent: true, ...profile });
  check('même e-mail : aucun lien affiché, renvoi par e-mail', again.json.status === 'exists' && !again.json.url);
  const old = await post('/api/osc/load', { token });
  check('ancien lien remplacé après renvoi', old.status === 404);

  // Liens coach : générique et personnel
  const get = async path => (await fetch(base + path)).json().catch(() => ({}));
  const coachOf = async url => (await post('/api/osc/load', { token: url.split('/a/')[1] })).json.coach;
  const pub = await get(`/api/public/project?slug=${encodeURIComponent(slug)}`);
  const offered = (pub.coaches || []).map(c => c.id);
  const ghost = '00000000-0000-4000-8000-000000000000';
  // Lien générique : un coach non proposé (ou aucun choix offert) n'est jamais retenu
  const forged = await post('/api/public/enter', { slug, name: 'OSC générique', firstName: 'G', lastName: 'G', email: 'g' + email, consent: true, coachId: coachId && !offered.includes(coachId) ? coachId : ghost, ...profile });
  check('lien générique : coach non proposé ignoré → sans coach', forged.json.status === 'created' && (await coachOf(forged.json.url)) === null);
  if (coachId) {
    const own = await get(`/api/public/project?slug=${encodeURIComponent(slug)}&coach=${coachId}`);
    check('lien personnel : coach affiché, pas de liste de choix', !!own.presetCoach && own.presetCoach.id === coachId);
    const viaLink = await post('/api/public/enter', { slug, name: 'OSC lien coach', firstName: 'C', lastName: 'C', email: 'c' + email, consent: true, coachLink: coachId, coachId: offered.find(id => id !== coachId) || '', ...profile });
    check('lien personnel : rattachée au coach, même si un autre choix est envoyé', viaLink.json.status === 'created' && !!(await coachOf(viaLink.json.url)));
  } else console.log('(lien personnel non testé : passer l\'id d\'un coach du projet en 3e argument)');
  const stale = await get(`/api/public/project?slug=${encodeURIComponent(slug)}&coach=${ghost}`);
  check('lien d\'un ex-coach : signalé, pas de liste de choix', stale.staleCoach === true && !stale.presetCoach && (stale.coaches || []).length === 0);
  const viaStale = await post('/api/public/enter', { slug, name: 'OSC ex-coach', firstName: 'S', lastName: 'S', email: 's' + email, consent: true, coachLink: ghost, coachId: offered[0] || '', ...profile });
  check('lien d\'un ex-coach : entrée sans coach', viaStale.json.status === 'created' && (await coachOf(viaStale.json.url)) === null);

  console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
  process.exit(failed ? 1 : 0);
})();
