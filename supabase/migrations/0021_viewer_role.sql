-- 0021 : rôle « Suivi-évaluation » (viewer) et lien de suivi Airtable d'un projet. Relançable sans risque.
-- Le suivi-évaluation lit, sans rien écrire : vue d'ensemble, Cohorte (sans e-mail ni contacts), Besoins, Analytics et ses exports.
-- Il n'a AUCUN accès direct aux tables des organisations (subjects, assessments, answers, plans, séances) : ces lignes portent
-- e-mails, notes de coach et jetons de liens. Il lit uniquement par viewer_load et analytics_rows, qui vérifient le rôle en base
-- et ne renvoient que des colonnes autorisées. Aucun droit existant n'est élargi ; la révocation reste immédiate.

-- ── Rôle ──
alter table memberships drop constraint if exists memberships_role_check;
alter table memberships add constraint memberships_role_check check (role in ('owner', 'coach', 'viewer'));

create or replace function is_viewer(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select has_role(p, 'viewer')
$$;
revoke all on function is_viewer(uuid) from public, anon;
grant execute on function is_viewer(uuid) to authenticated;

-- Owner ou coach du projet (l'équipe qui travaille) : ce que « membre » voulait dire avant l'ajout du suivi-évaluation
create or replace function is_staff(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (select 1 from memberships where user_id = auth.uid() and project_id = p and role in ('owner', 'coach'))
$$;
revoke all on function is_staff(uuid) from public, anon;
grant execute on function is_staff(uuid) to authenticated;

-- is_member (inchangée) inclut désormais le suivi-évaluation : elle reste utilisée pour la LECTURE du projet, de ses sections,
-- de ses questions et de ses besoins. Les règles ci-dessous retirent au suivi-évaluation ce que is_member ouvrait d'autre.

-- Ajout de besoins : owner et coach seulement (comme avant)
drop policy if exists needs_insert on needs;
create policy needs_insert on needs for insert to authenticated with check (is_staff(project_id));

-- Équipe : owner et coach voient l'équipe (comme avant) ; le suivi-évaluation ne voit que ses propres rôles
drop policy if exists mem_read on memberships;
create policy mem_read on memberships for select to authenticated
  using (is_staff(project_id) or user_id = auth.uid());

-- Profils : on partage un projet si l'on y est owner ou coach (le suivi-évaluation ne lit pas les profils de l'équipe)
create or replace function shares_project(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m1 join memberships m2 using (project_id)
                 where m1.user_id = auth.uid() and m1.role in ('owner', 'coach') and m2.user_id = u)
$$;

-- ── Lien de suivi : vue Airtable filtrée du projet (saisie par l'owner, lue par l'équipe et le suivi-évaluation) ──
alter table projects add column if not exists followup_url text;
alter table projects drop constraint if exists projects_followup_url_check;
alter table projects add constraint projects_followup_url_check
  check (followup_url is null or (followup_url ~ '^https://[^\s]+$' and length(followup_url) <= 2000));

-- ── Cohorte en lecture seule pour le suivi-évaluation ──
-- Même forme que project_load, sans e-mail ni contact des organisations, sans e-mail des coachs, sans jetons ni notes.
create or replace function viewer_load(p uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not (is_owner(p) or is_viewer(p)) then raise exception 'forbidden'; end if;
  with s as (
    select x.id, x.name, x.country, x.org_type, x.org_size, x.coach_id, x.facilitator, x.created_at
    from subjects x where x.project_id = p
  ),
  a as (
    select y.id, y.subject_id, y.type, y.status, y.submitted_at, y.created_at, y.session_status, y.session_date
    from assessments y join s on s.id = y.subject_id
  ),
  ans as (
    select z.id, z.assessment_id, z.question_id, z.code, z.support,
           (btrim(coalesce(z.coach_notes, '')) <> '' or btrim(coalesce(z.coach_action, '')) <> '') as work
    from answers z join a on a.id = z.assessment_id
  )
  select jsonb_build_object(
    'subjects', coalesce((
      select jsonb_agg(to_jsonb(s) || jsonb_build_object('coach',
               case when pr.id is null then null
                    else jsonb_build_object('id', pr.id, 'name', pr.name, 'first_name', pr.first_name, 'last_name', pr.last_name) end)
             order by s.name)
      from s left join profiles pr on pr.id = s.coach_id), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a)) from a), '[]'::jsonb),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('id', ans.id, 'assessment_id', ans.assessment_id,
               'question_id', ans.question_id, 'code', ans.code, 'support', ans.support)) from ans), '[]'::jsonb),
    'work', coalesce((select jsonb_agg(distinct ans.assessment_id) from ans where ans.work), '[]'::jsonb),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('assessment_id', pl.assessment_id, 'status', pl.status))
               from action_plans pl join a on a.id = pl.assessment_id), '[]'::jsonb),
    'needs', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'label', n.label) order by n.label)
               from needs n where n.project_id = p), '[]'::jsonb),
    'links', coalesce((select jsonb_agg(jsonb_build_object('answer_id', l.answer_id, 'need_id', l.need_id))
               from answer_needs l join needs n on n.id = l.need_id and n.project_id = p
               join ans on ans.id = l.answer_id), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function viewer_load(uuid) from public, anon;
grant execute on function viewer_load(uuid) to authenticated;

-- ── Analytics : ouverts au suivi-évaluation (même fonction qu'en 0020, seule la garde change ; aucune donnée de contact) ──
create or replace function analytics_rows(p_project uuid, p_type text default null, p_include_in_progress boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not (is_owner(p_project) or is_viewer(p_project)) then raise exception 'forbidden'; end if;
  with s as (
    select x.id, x.name, x.country, x.org_type, x.org_size, x.coach_id, x.support_org, x.facilitator,
           nullif(btrim(coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.name, case when is_owner(p_project) then pr.email end)), '') as coach_name
    from subjects x left join profiles pr on pr.id = x.coach_id
    where x.project_id = p_project
  ),
  a as (
    select y.id, y.subject_id, y.type, y.status, y.administration_mode, y.submitted_at, y.created_at, y.section_comments
    from assessments y join s on s.id = y.subject_id
    where (p_type is null or y.type = p_type)
      and (p_include_in_progress or y.status = 'submitted' or (y.status = 'locked' and y.submitted_at is not null))
  )
  select jsonb_build_object(
    'subjects', coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from s), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a)) from a), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_array(z.assessment_id, z.question_id, z.code, z.support))
      from answers z
      join a on a.id = z.assessment_id
      join questions q on q.id = z.question_id
      where q.format = 'scale' and q.assessment_id is null and z.code in ('NA', '1', '2', '3')), '[]'::jsonb),
    'data_answers', coalesce((
      select jsonb_agg(jsonb_build_array(z.assessment_id, z.question_id, z.code, z.value_text))
      from answers z
      join a on a.id = z.assessment_id
      join questions q on q.id = z.question_id
      where q.format <> 'scale' and q.assessment_id is null
        and (nullif(btrim(z.value_text), '') is not null or z.code in ('yes', 'no'))), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function analytics_rows(uuid, text, boolean) from public, anon;
grant execute on function analytics_rows(uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';
