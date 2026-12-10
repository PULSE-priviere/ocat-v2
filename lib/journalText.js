// Journal en phrases lisibles : table de correspondance (table, champ, valeur) → modèle de phrase (clés jr.* de locales/).
// Les modèles contiennent {org} (nom de l'organisation, mis en gras à l'écran) et d'autres variables.
// Jamais de JSON brut : un champ complexe ou inconnu donne une phrase générique.

// Champs redondants avec un autre (ex. locked_at accompagne status) : non affichés
const HIDDEN = new Set(['assessments.locked_at', 'assessments.submitted_at', 'assessments.token_version', 'subjects.origin', 'subjects.support_org']);
export const isShown = r => !HIDDEN.has(`${r.table_name}.${r.field}`);

const yes = v => v === true || v === 'true';
const filled = v => v !== null && v !== undefined && String(v).trim() !== '' && v !== 'null';

// Index des lignes du projet : réponse → organisation et question, évaluation → organisation, etc.
export function journalIndex({ cohort, plans = [], sessions = [], needStatus = [], members = [] }) {
  const subjOfAss = Object.fromEntries(cohort.rows.flatMap(r => r.assessments.map(a => [a.id, r.subject.name])));
  const subjById = Object.fromEntries(cohort.rows.map(r => [r.subject.id, r.subject.name]));
  const ans = Object.fromEntries(cohort.answers.map(a => [a.id, a]));
  const qcode = Object.fromEntries(cohort.questions.map(q => [q.id, q.code]));
  const viaAss = list => Object.fromEntries(list.map(x => [x.id, x.assessment_id]));
  const person = {};
  members.forEach(m => {
    const p = m.profile || {};
    const name = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.name || p.email;
    if (p.email) person[String(p.email).toLowerCase()] = name;
    if (m.user_id) person[m.user_id] = name;
  });
  return { subjOfAss, subjById, ans, qcode, plan: viaAss(plans), sess: viaAss(sessions), need: viaAss(needStatus), person };
}

// Renvoie { who, key, vars } ; la phrase est t(`jr.${key}`, vars) avec {org} en gras
export function describe(r, ix, t, lang) {
  const who = ix.person[String(r.actor_label || '').toLowerCase()] || ix.person[r.actor_id] || (r.actor_label === 'OSC' ? t('jr.the_org') : r.actor_label) || '—';
  const v = r.new_value;
  let org = '', q = '';
  if (r.table_name === 'answers') { const a = ix.ans[r.row_id]; if (a) { org = ix.subjOfAss[a.assessment_id] || ''; q = ix.qcode[a.question_id] || ''; } }
  else if (r.table_name === 'assessments') org = ix.subjOfAss[r.row_id] || '';
  else if (r.table_name === 'subjects') org = ix.subjById[r.row_id] || '';
  else if (r.table_name === 'action_plans') org = ix.subjOfAss[ix.plan[r.row_id]] || '';
  else if (r.table_name === 'coaching_sessions') org = ix.subjOfAss[ix.sess[r.row_id]] || '';
  else if (r.table_name === 'need_status') org = ix.subjOfAss[ix.need[r.row_id]] || '';
  const vars = { org: org || t('jr.an_org'), q: q ? ` (${t('jr.question')} ${q})` : '' };
  const date = x => { try { return new Date(x).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return x; } };
  const k = `${r.table_name}.${r.field}`;
  const out = key => ({ who, key, vars });
  switch (k) {
    case 'answers.code': return out(r.old_value ? 'answer_changed' : 'answer_given');
    case 'answers.value_text': return out('answer_changed');
    case 'answers.support': return out(yes(v) ? 'support_on' : 'support_off');
    case 'answers.coach_notes': return out('coach_notes');
    case 'answers.coach_action': return out(filled(v) ? 'coach_action' : 'coach_action_off');
    case 'answers.coach_owner': return out('coach_owner');
    case 'assessments.session_status': vars.status = t(`sess.${v}`).toLowerCase(); return out(v === 'done' ? 'session_done' : 'session_status');
    case 'assessments.session_date': if (!filled(v)) return out('session_date_off'); vars.date = date(v); return out('session_date');
    case 'assessments.administration_mode': return out(v === 'self' ? 'mode_self' : 'mode_guided');
    case 'assessments.status': return out(v === 'locked' ? 'status_locked' : v === 'submitted' ? 'status_submitted' : 'status_reopened');
    case 'assessments.notes_shared': return out(yes(v) ? 'notes_shared_on' : 'notes_shared_off');
    case 'assessments.section_comments': return out('section_comments');
    case 'assessments.section_deepen': return out('section_deepen');
    case 'subjects.coach_id': if (!filled(v)) return out('coach_off'); vars.name = ix.person[v] || t('jr.a_coach'); return out('coach_on');
    case 'subjects.facilitator': if (!filled(v)) return out('facilitator_off'); vars.name = String(v).slice(0, 80); return out('facilitator_on');
    case 'subjects.name': vars.old = String(r.old_value || '').slice(0, 80); vars.org = String(v || '').slice(0, 80); return out('renamed');
    case 'subjects.email': case 'subjects.contact_first_name': case 'subjects.contact_last_name': case 'subjects.country': case 'subjects.org_type': case 'subjects.org_size':
      return out('profile');
    case 'subjects.project_id': return out('moved');
    case 'action_plans.items': return out('plan_items');
    case 'action_plans.status': vars.status = t(`plan.status_${v}`); return out('plan_status');
    default:
      if (r.table_name === 'coaching_sessions') return out('session_update');
      if (r.table_name === 'need_status') return out('need_update');
      vars.field = String(r.field || '').replace(/_/g, ' ');
      { const w = t(`journal.table_${r.table_name}`); vars.what = (w.startsWith('journal.') ? String(r.table_name).replace(/_/g, ' ') : w).toLowerCase(); }
      return out('generic');
  }
}
