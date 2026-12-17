-- Suppression d'un diagnostic (fiche organisation > Paramètres) : owners du projet et administrateur seulement.
-- Une ligne d'audit est écrite AVANT la suppression, dans la même transaction (audit_log n'a pas de clé étrangère : la trace survit).
-- La suppression d'un diagnostic emporte en cascade réponses, besoins liés, plan, séances et travail du coach ; le jeton disparaît avec la ligne.
-- also_subject : supprime aussi l'organisation, seulement si ce diagnostic était le dernier. Les autres diagnostics ne sont jamais touchés.
-- security definer pour écrire dans audit_log (aucune policy d'écriture) ; le droit est vérifié ici avec is_owner, comme ass_delete et subj_delete.
-- Aucune policy n'est modifiée. Relançable sans risque.
create or replace function delete_assessment(a uuid, also_subject boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record; others int; lbl text; gone boolean := false;
begin
  select y.id, y.type, y.status, y.subject_id, s.project_id, s.name
    into r from assessments y join subjects s on s.id = y.subject_id where y.id = a;
  if r.id is null then raise exception 'not_found'; end if;
  if auth.uid() is null or not is_owner(r.project_id) then raise exception 'forbidden'; end if;
  select count(*) into others from assessments where subject_id = r.subject_id and id <> a;
  if also_subject and others > 0 then raise exception 'subject_has_other_assessments'; end if;
  lbl := coalesce((select email::text from profiles where id = auth.uid()), '?');

  insert into audit_log(project_id, table_name, row_id, field, old_value, new_value, actor_id, actor_label)
  values (r.project_id, 'assessments', r.id, 'deleted',
          jsonb_build_object('subject_id', r.subject_id, 'organisation', r.name, 'type', r.type, 'status', r.status)::text,
          null, auth.uid(), lbl);
  delete from assessments where id = a;

  if also_subject then
    insert into audit_log(project_id, table_name, row_id, field, old_value, new_value, actor_id, actor_label)
    values (r.project_id, 'subjects', r.subject_id, 'deleted', jsonb_build_object('organisation', r.name)::text, null, auth.uid(), lbl);
    delete from subjects where id = r.subject_id;
    gone := true;
  end if;
  return jsonb_build_object('deleted', true, 'subject_deleted', gone);
end $$;

revoke all on function delete_assessment(uuid, boolean) from public, anon;
grant execute on function delete_assessment(uuid, boolean) to authenticated;
