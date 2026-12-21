-- Profil de l'organisation (déclaratif, facultatif, sans effet sur les scores) : historique, année de création,
-- budget annuel géré (tranche), principaux bailleurs, projets réalisés, projets en cours.
-- Colonnes ajoutées à subjects : elles héritent des politiques RLS existantes (owner du projet, coach affecté,
-- administrateur) et du journal (trigger audit_subjects, qui journalise toute colonne modifiée). Aucune politique modifiée.
-- La tranche de budget est validée par l'application (liste dans app.config.js) ; la base n'impose que le format.
-- L'année ne peut pas être dans le futur : contrôle par trigger (now() n'est pas admis dans un check),
-- ce qui couvre aussi les écritures directes de l'équipe. Relançable sans risque.

alter table subjects
  add column if not exists founded_year int,
  add column if not exists history text,
  add column if not exists budget_band text,
  add column if not exists main_funders text,
  add column if not exists projects_done int,
  add column if not exists projects_ongoing int,
  add column if not exists projects_ongoing_list text;

alter table subjects drop constraint if exists subjects_profile_chk;
alter table subjects add constraint subjects_profile_chk check (
  (founded_year is null or founded_year >= 1900)
  and (history is null or char_length(history) <= 1000)
  and (budget_band is null or budget_band ~ '^[a-z0-9_-]{1,20}$')
  and (main_funders is null or char_length(main_funders) <= 300)
  and (projects_done is null or projects_done between 0 and 999)
  and (projects_ongoing is null or projects_ongoing between 0 and 999)
  and (projects_ongoing_list is null or char_length(projects_ongoing_list) <= 500)
);

create or replace function subjects_profile_guard() returns trigger
language plpgsql as $$
begin
  if new.founded_year is not null and new.founded_year > extract(year from now())::int then
    raise exception 'invalid_profile';
  end if;
  return new;
end $$;
drop trigger if exists subjects_profile_guard on subjects;
create trigger subjects_profile_guard before insert or update on subjects
  for each row execute function subjects_profile_guard();
