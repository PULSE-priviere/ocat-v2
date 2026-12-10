-- Facilitateur choisi dans une liste propre au projet, gérée par l'équipe (et non plus en texte libre).
-- 1. project_facilitators : la liste du projet (un coach, une structure, une autre organisation…). Lue par l'équipe
--    (owners et coachs), modifiée par les owners et l'administrateur. Une entrée utilisée ne se supprime pas : on la désactive.
-- 2. subjects.facilitator_id : le choix. subjects.facilitator (texte) est conservé et recopié depuis la liste : Analytics,
--    Cohorte, le journal et les exports continuent de lire le nom au même endroit.
-- 3. Écriture : les règles existantes sur subjects (owner, ou coach affecté à l'organisation) ; un utilisateur connecté ne peut
--    plus écrire de texte libre. Les valeurs historiques sans facilitator_id restent telles quelles, à rapprocher
--    (scripts/facilitators_match.js) ; elles peuvent seulement être effacées.
-- Relançable sans risque.

create table if not exists project_facilitators (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint project_facilitators_name_len check (char_length(btrim(name)) between 1 and 120)
);
create unique index if not exists project_facilitators_name_uq on project_facilitators (project_id, lower(btrim(name)));

alter table project_facilitators enable row level security;
drop policy if exists pf_read on project_facilitators;
create policy pf_read on project_facilitators for select to authenticated using (is_staff(project_id));
drop policy if exists pf_insert on project_facilitators;
create policy pf_insert on project_facilitators for insert to authenticated with check (is_owner(project_id));
drop policy if exists pf_update on project_facilitators;
create policy pf_update on project_facilitators for update to authenticated using (is_owner(project_id)) with check (is_owner(project_id));
drop policy if exists pf_delete on project_facilitators;
create policy pf_delete on project_facilitators for delete to authenticated using (is_owner(project_id));

-- Une entrée ne change pas de projet
create or replace function pf_guard() returns trigger language plpgsql as $$
begin
  if new.project_id is distinct from old.project_id then raise exception 'forbidden'; end if;
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  return new;
end $$;
drop trigger if exists pf_guard on project_facilitators;
create trigger pf_guard before update on project_facilitators for each row execute function pf_guard();

alter table subjects add column if not exists facilitator_id uuid references project_facilitators(id) on delete restrict;
create index if not exists subjects_facilitator_id_idx on subjects (facilitator_id);

-- Le nom affiché suit la liste ; un utilisateur connecté n'écrit plus de texte libre (le serveur, clé de service, n'est pas concerné)
create or replace function subjects_facilitator_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare f project_facilitators%rowtype;
begin
  if new.facilitator_id is not null then
    select * into f from project_facilitators where id = new.facilitator_id and project_id = new.project_id;
    if not found then raise exception 'invalid_facilitator'; end if;
    if not f.active and (tg_op = 'INSERT' or new.facilitator_id is distinct from old.facilitator_id) then
      raise exception 'invalid_facilitator';
    end if;
    new.facilitator := f.name;
  elsif auth.uid() is not null and new.facilitator is not null
        and (tg_op = 'INSERT' or new.facilitator is distinct from old.facilitator) then
    raise exception 'facilitator_from_list';
  end if;
  return new;
end $$;
drop trigger if exists subjects_facilitator_sync on subjects;
create trigger subjects_facilitator_sync before insert or update on subjects
  for each row execute function subjects_facilitator_sync();

-- Renommer une entrée renomme le facilitateur des organisations qui l'ont
create or replace function pf_propagate_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update subjects set facilitator = new.name where facilitator_id = new.id and facilitator is distinct from new.name;
  return null;
end $$;
drop trigger if exists pf_propagate_name on project_facilitators;
create trigger pf_propagate_name after update of name on project_facilitators
  for each row execute function pf_propagate_name();

-- project_load : même fonction qu'en 0022, avec facilitator_id en plus (choix dans la liste en Cohorte)
create or replace function project_load(p uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  with s as (
    select x.id, x.name, x.email, x.contact_first_name, x.contact_last_name, x.country, x.org_type, x.org_size,
           x.coach_id, x.entry_coach_id, x.facilitator, x.facilitator_id, x.origin, x.created_at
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
                    else jsonb_build_object('id', pr.id, 'name', pr.name, 'first_name', pr.first_name, 'last_name', pr.last_name, 'email', pr.email) end)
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
  )
$$;

revoke all on function project_load(uuid) from public, anon;
grant execute on function project_load(uuid) to authenticated;

notify pgrst, 'reload schema';
