// Projet « Démo » : données entièrement fictives, pour présenter la plateforme et dérouler le tuto (components/DemoTour.js).
// Usage : node scripts/demo.js [--reset] [email@… …]
//   --reset : supprime d'abord le projet « Démo » existant (et tout ce qu'il contient)
//   emails  : comptes à ajouter comme owner (créés s'ils n'existent pas)
// Toute l'équipe existante (membres d'au moins un projet, administrateurs) est ajoutée comme owner du projet Démo,
// pour que le tuto puisse s'y dérouler dès la première connexion.
// Crée 20 organisations : toutes avec une baseline soumise, 8 avec une midline (en progrès), des besoins et deux séances préparées.
const crypto = require('crypto');
const db = require('./_env')();

const PROJECT = 'Démo';

const ORGS = [
  // nom, pays, type, taille, niveau de départ (0 fragile → 1 solide)
  ['Femmes Solidaires du Kivu', 'CD', 'association', '6-20', 0.35],
  ['Jeunesse Active de Goma', 'CD', 'association', '1-5', 0.2],
  ['Réseau des Producteurs de Bukavu', 'CD', 'network', '21-50', 0.55],
  ['Coopérative Maraîchère Lumière', 'CD', 'cooperative', '6-20', 0.4],
  ['Santé pour Tous Kinshasa', 'CD', 'ngo', '50+', 0.75],
  ['Les Bâtisseurs de Kisangani', 'CD', 'association', '1-5', 0.15],
  ['Eau Vive Sahel', 'SN', 'ngo', '21-50', 0.6],
  ['Association des Artisanes de Thiès', 'SN', 'association', '6-20', 0.3],
  ['Grenier Commun de Kaolack', 'SN', 'cooperative', '6-20', 0.45],
  ['Fondation Teranga Éducation', 'SN', 'foundation', '50+', 0.8],
  ['Horizon Numérique Dakar', 'SN', 'social_enterprise', '6-20', 0.5],
  ['Club des Jeunes Leaders de Ziguinchor', 'SN', 'association', '1-5', 0.25],
  ['Mains Unies Abidjan', 'CI', 'ngo', '21-50', 0.5],
  ['Cacao Équitable de Soubré', 'CI', 'cooperative', '50+', 0.65],
  ['Lumière des Femmes de Bouaké', 'CI', 'association', '6-20', 0.3],
  ['Agri-Avenir Yamoussoukro', 'CI', 'social_enterprise', '1-5', 0.35],
  ['Terre et Semences du Faso', 'BF', 'network', '21-50', 0.45],
  ['Solidarité Rurale de Koudougou', 'BF', 'association', '6-20', 0.2],
  ['Action Santé Communautaire', 'BF', 'ngo', '21-50', 0.6],
  ['Les Amis de l’École de Bobo', 'BF', 'association', '1-5', 0.1],
];
const MIDLINE = new Set([0, 2, 3, 4, 7, 10, 13, 17]); // 8 organisations ont aussi passé la midline

const FIRST = ['Aminata', 'Jean-Pierre', 'Fatou', 'Moussa', 'Esther', 'Ibrahim', 'Mariam', 'Patrick', 'Awa', 'Didier'];
const LAST = ['Diallo', 'Kabila', 'Ndiaye', 'Traoré', 'Mukendi', 'Koné', 'Sow', 'Ouédraogo', 'Bamba', 'Lukusa'];
const COMMENTS = ['Le conseil d’administration se réunit rarement.', 'Pas encore de procédures écrites.',
  'Nous aimerions être accompagnés sur la recherche de financements.', 'Les rôles de chacun ne sont pas toujours clairs.'];
const ACTIONS = ['Rédiger les fiches de poste des 3 salariés', 'Mettre en place une comptabilité analytique par projet',
  'Organiser deux réunions du conseil par an, avec compte rendu', 'Préparer un plan de recherche de financements sur 12 mois'];
const NEEDS = ['Gouvernance : rôle du conseil d’administration', 'Finances : comptabilité analytique', 'Ressources humaines : fiches de poste',
  'Mobilisation de ressources : diversifier les bailleurs', 'Suivi-évaluation : indicateurs de résultats'];

// Générateur pseudo-aléatoire reproductible : les mêmes données à chaque exécution
let seed = 20261210;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const answerFor = (level) => {
  if (rnd() < 0.05) return 'NA';
  const x = level + (rnd() - 0.5) * 0.7;
  return x < 0.33 ? '1' : x < 0.66 ? '2' : '3';
};

async function user(email) {
  const { data: p } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
  if (p) return p.id;
  const { data: u, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  await db.from('profiles').insert({ id: u.user.id, email, name: email.split('@')[0] });
  return u.user.id;
}

async function main() {
  const args = process.argv.slice(2);
  const reset = args.includes('--reset');
  const emails = args.filter(a => a.includes('@'));

  const { data: existing } = await db.from('projects').select('id').eq('name', PROJECT);
  if (existing?.length) {
    if (!reset) throw new Error(`Le projet « ${PROJECT} » existe déjà : relancer avec --reset pour le recréer.`);
    for (const p of existing) await db.from('projects').delete().eq('id', p.id);
    console.log(`Ancien projet « ${PROJECT} » supprimé.`);
  }

  const { data: fw } = await db.from('frameworks').select('id').eq('key', 'ocat_osc').single();
  const { data: project, error: pe } = await db.from('projects')
    .insert({ name: PROJECT, cohort: 'Cohorte fictive 2026', framework_id: fw.id, offer_coach_choice: true, countries: ['CD', 'SN', 'CI', 'BF'] })
    .select('*').single();
  if (pe) throw pe;

  // Équipe : tous les membres existants + les comptes passés en argument, en owner
  const { data: mem } = await db.from('memberships').select('user_id');
  const { data: admins } = await db.from('profiles').select('id').eq('is_admin', true);
  const team = new Set([...(mem || []).map(m => m.user_id), ...(admins || []).map(a => a.id)]);
  for (const e of emails) team.add(await user(e));
  if (team.size) {
    const { error } = await db.from('memberships').insert([...team].map(user_id => ({ user_id, project_id: project.id, role: 'owner', offered_to_osc: false })));
    if (error) throw error;
  }
  const coaches = [...team];

  await db.from('needs').insert(NEEDS.map(label => ({ project_id: project.id, label })));
  const { data: qs } = await db.from('questions').select('id, section_id').eq('framework_id', fw.id).is('assessment_id', null);

  const newAssessment = async (subjectId, extra) => {
    const token = crypto.randomBytes(32).toString('base64url');
    const { data: a, error } = await db.from('assessments').insert({ subject_id: subjectId, token_hash: crypto.createHash('sha256').update(token).digest('hex'),
      token_expires_at: new Date(Date.now() + 60 * 864e5).toISOString(), ...extra }).select('id').single();
    if (error) throw error;
    return a.id;
  };
  const daysAgo = d => new Date(Date.now() - d * 864e5).toISOString();

  for (const [i, [name, country, org_type, org_size, level]] of ORGS.entries()) {
    const { data: s, error } = await db.from('subjects').insert({
      project_id: project.id, name, email: `demo${i + 1}@example.org`, origin: 'manual', coach_id: coaches.length ? coaches[i % coaches.length] : null,
      contact_first_name: FIRST[i % FIRST.length], contact_last_name: LAST[(i * 3) % LAST.length], country, org_type, org_size,
    }).select('id').single();
    if (error) throw error;

    // Baseline soumise il y a 4 à 5 mois ; deux séances préparées (date posée, actions saisies)
    const prepared = i === 0 || i === 6;
    const base = await newAssessment(s.id, {
      status: 'submitted', submitted_at: daysAgo(150 - i), administration_mode: i % 3 === 0 ? 'guided' : 'self',
      section_comments: i % 4 === 0 ? { 1: COMMENTS[i % 4], 3: COMMENTS[(i + 1) % 4] } : i % 5 === 0 ? { 2: COMMENTS[2] } : {},
      ...(prepared ? { session_status: 'planned', session_date: daysAgo(-7).slice(0, 10) } : {}),
    });
    const rows = qs.map((q, k) => {
      const code = answerFor(level);
      const support = (code === '1' || code === '2') && rnd() < (code === '1' ? 0.6 : 0.25);
      return { assessment_id: base, question_id: q.id, code, support,
        ...(prepared && support && k % 4 === 0 ? { coach_action: ACTIONS[k % ACTIONS.length] } : {}) };
    });
    if (!rows.some(r => r.support)) rows[0].support = true; // au moins un besoin par organisation : la séance a toujours un ordre du jour
    const { error: ae } = await db.from('answers').insert(rows);
    if (ae) throw ae;

    // Midline il y a 1 mois, en progrès
    if (MIDLINE.has(i)) {
      const mid = await newAssessment(s.id, { type: 'followup', status: 'submitted', submitted_at: daysAgo(30 - i), administration_mode: 'self' });
      const { error: me } = await db.from('answers').insert(qs.map(q => ({ assessment_id: mid, question_id: q.id, code: answerFor(Math.min(1, level + 0.25)) })));
      if (me) throw me;
    }
  }
  console.log(`Projet « ${PROJECT} » créé : ${ORGS.length} organisations, ${MIDLINE.size} midlines, ${team.size} owner(s).`);
}
main().catch(e => { console.error(e.message || e); process.exit(1); });
