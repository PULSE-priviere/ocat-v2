-- Repérage des organisations mal assignées. LECTURE SEULE : aucune requête ne modifie les données.
-- À lancer dans l'éditeur SQL de Supabase. Remplacer :projet par l'id du projet, ou supprimer la ligne « and s.project_id = ... ».

-- 1. Coach affecté qui n'est plus coach du projet (démission, rôle retiré) : à réaffecter par un owner
select p.name as projet, s.id, s.name as organisation, s.coach_id, pr.email as coach_actuel, s.created_at
from subjects s
join projects p on p.id = s.project_id
left join profiles pr on pr.id = s.coach_id
where s.coach_id is not null
  and not exists (select 1 from memberships m where m.project_id = s.project_id and m.user_id = s.coach_id and m.role = 'coach')
  -- and s.project_id = ':projet'
order by p.name, s.created_at;

-- 2. Organisations sans coach, par origine (public = lien générique ou lien d'un ex-coach)
select p.name as projet, s.origin, count(*) as nb
from subjects s join projects p on p.id = s.project_id
where s.coach_id is null
group by p.name, s.origin
order by p.name, s.origin;

-- 3. Entrées par le lien d'un coach qui n'était plus sur le projet (colonne ajoutée en 0022)
select p.name as projet, s.id, s.name as organisation, pr.email as coach_du_lien, s.created_at
from subjects s
join projects p on p.id = s.project_id
left join profiles pr on pr.id = s.entry_coach_id
where s.entry_coach_id is not null and s.coach_id is null
order by p.name, s.created_at;

-- 4. Entrées publiques rattachées à un coach non proposé alors que le projet n'offre pas de choix.
--    Avant ce correctif, c'est le cas typique d'un coach qui a partagé le lien générique… ou d'un lien
--    personnel légitime : à vérifier une par une, rien n'est sûr ici.
select p.name as projet, s.id, s.name as organisation, pr.email as coach, m.offered_to_osc, p.offer_coach_choice, s.created_at
from subjects s
join projects p on p.id = s.project_id
left join profiles pr on pr.id = s.coach_id
left join memberships m on m.project_id = s.project_id and m.user_id = s.coach_id and m.role = 'coach'
where s.origin = 'public' and s.coach_id is not null
  and (not p.offer_coach_choice or not coalesce(m.offered_to_osc, false))
order by p.name, s.created_at;

-- 5. Charge par coach (repère les déséquilibres, par exemple tout chez une même personne)
select p.name as projet, coalesce(pr.email, '(sans coach)') as coach, count(*) as nb
from subjects s join projects p on p.id = s.project_id
left join profiles pr on pr.id = s.coach_id
group by p.name, pr.email
order by p.name, nb desc;
