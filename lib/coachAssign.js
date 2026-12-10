// Affectation du coach à l'entrée :
// - lien d'un coach (?coach=, transmis en coachLink) : prioritaire, la liste de choix est ignorée ;
//   coach actuel du projet → rattachement ; sinon entrée sans coach, et le lien est gardé (entry_coach_id) pour l'owner.
// - lien générique : le choix n'est retenu que si le projet l'offre et que ce coach est proposé ; sinon sans coach.
export async function resolveCoach(db, p, { coachLink, coachId }) {
  const isId = v => /^[0-9a-f-]{36}$/i.test(String(v || ''));
  const coachOf = async (id, offered) => {
    let q = db.from('memberships').select('user_id').eq('project_id', p.id).eq('user_id', id).eq('role', 'coach');
    if (offered) q = q.eq('offered_to_osc', true);
    const { data } = await q.maybeSingle();
    return data ? data.user_id : null;
  };
  if (isId(coachLink)) {
    const coach = await coachOf(coachLink, false);
    if (coach) return { coach, entryCoach: null };
    const { data: pr } = await db.from('profiles').select('id').eq('id', coachLink).maybeSingle();
    return { coach: null, entryCoach: pr ? pr.id : null };
  }
  if (isId(coachId) && p.offer_coach_choice) return { coach: await coachOf(coachId, true), entryCoach: null };
  return { coach: null, entryCoach: null };
}
