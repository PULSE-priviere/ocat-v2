-- Test des droits : à lancer sur une base de TEST (crée puis annule des données).
-- Supabase : coller dans l'éditeur SQL. Tout est dans une transaction annulée à la fin.
begin;

-- Données : 2 projets, 1 admin, 1 owner (P1), 2 coachs (P1), 3 OSC
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-00000000000a','admin@test'),
 ('00000000-0000-0000-0000-00000000000b','owner@test'),
 ('00000000-0000-0000-0000-00000000000c','coach1@test'),
 ('00000000-0000-0000-0000-00000000000d','coach2@test'),
 ('00000000-0000-0000-0000-00000000000e','suivi@test');
insert into profiles(id, email, is_admin) values
 ('00000000-0000-0000-0000-00000000000a','admin@test', true),
 ('00000000-0000-0000-0000-00000000000b','owner@test', false),
 ('00000000-0000-0000-0000-00000000000c','coach1@test', false),
 ('00000000-0000-0000-0000-00000000000d','coach2@test', false),
 ('00000000-0000-0000-0000-00000000000e','suivi@test', false);
insert into frameworks(id, key, name) values ('10000000-0000-0000-0000-000000000001','test_fw','Test');
insert into sections(id, framework_id, num, name_fr, name_en) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1,'S1','S1');
insert into questions(id, framework_id, section_id, concept_id, text_fr) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','T-1','Q1');
insert into projects(id, name, framework_id) values
 ('40000000-0000-0000-0000-000000000001','P1','10000000-0000-0000-0000-000000000001'),
 ('40000000-0000-0000-0000-000000000002','P2','10000000-0000-0000-0000-000000000001');
insert into memberships(user_id, project_id, role) values
 ('00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000001','owner'),
 ('00000000-0000-0000-0000-00000000000c','40000000-0000-0000-0000-000000000001','coach'),
 ('00000000-0000-0000-0000-00000000000d','40000000-0000-0000-0000-000000000001','coach');
insert into subjects(id, project_id, name, email, coach_id) values
 ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','OSC A','a@test','00000000-0000-0000-0000-00000000000c'),
 ('50000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','OSC B','b@test','00000000-0000-0000-0000-00000000000d'),
 ('50000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000002','OSC C','c@test', null);
insert into assessments(id, subject_id) values
 ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001'),
 ('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000002'),
 ('60000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000003');
insert into answers(assessment_id, question_id, code, support) values
 ('60000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','1', true),
 ('60000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','3', true),
 ('60000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000001','2', false);

-- Table ordinaire (pas temporaire : l'éditeur SQL de Supabase ne la retrouvait pas), supprimée par le rollback final.
-- Échoue volontairement si une table public.results existe déjà.
create table public.results(test text, ok boolean);
alter table public.results disable row level security;
grant all on public.results to authenticated;


-- Règle : l'appui est effacé pour une réponse 3
insert into results select 'support effacé si code 3',
  (select support from answers where assessment_id = '60000000-0000-0000-0000-000000000002') is null;

set local role authenticated;

-- Coach 1 : uniquement OSC A
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach1 voit 1 OSC', (select count(*) from subjects) = 1;
insert into results select 'coach1 voit 1 réponse', (select count(*) from answers) = 1;
insert into results select 'coach1 ne voit pas P2', (select count(*) from projects where name = 'P2') = 0;
update answers set code = '2' where assessment_id = '60000000-0000-0000-0000-000000000002';
update answers set code = '2', coach_notes = 'note' where assessment_id = '60000000-0000-0000-0000-000000000001';
insert into results select 'coach1 modifie OSC A → marqué',
  (select edited_by_coach from answers where assessment_id = '60000000-0000-0000-0000-000000000001');
insert into results select 'coach1 ne lit pas le journal', (select count(*) from audit_log) = 0;
insert into results select 'coach1 ne lit pas rate_events', (select count(*) from rate_events) = 0;

-- Owner P1 : OSC A et B, pas C
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into results select 'owner voit 2 OSC', (select count(*) from subjects) = 2;
insert into results select 'owner voit le journal (ancienne valeur 1)',
  exists (select 1 from audit_log where field = 'code' and old_value = '1' and actor_label = 'coach1@test');
insert into results select 'owner voit 2 coachs', (select count(*) from memberships where role = 'coach') = 2;

-- Sections propres à un projet
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  insert into sections(framework_id, num, name_fr, name_en, project_id)
    values ('10000000-0000-0000-0000-000000000001', 10, 'Export', 'Export', '40000000-0000-0000-0000-000000000001');
  insert into results values ('owner ajoute une section à son projet', true);
exception when others then insert into results values ('owner ajoute une section à son projet', false); end $$;
do $$ begin
  insert into sections(framework_id, num, name_fr, name_en, project_id)
    values ('10000000-0000-0000-0000-000000000001', 11, 'Autre', 'Other', '40000000-0000-0000-0000-000000000002');
  insert into results values ('owner ne peut pas ajouter à un autre projet', false);
exception when others then insert into results values ('owner ne peut pas ajouter à un autre projet', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach voit la section de son projet', (select count(*) from sections where project_id is not null) = 1;
do $$ begin
  insert into sections(framework_id, num, name_fr, name_en, project_id)
    values ('10000000-0000-0000-0000-000000000001', 12, 'Coach', 'Coach', '40000000-0000-0000-0000-000000000001');
  insert into results values ('coach ne peut pas ajouter de section', false);
exception when others then insert into results values ('coach ne peut pas ajouter de section', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into sections(framework_id, num, name_fr, name_en, project_id)
  values ('10000000-0000-0000-0000-000000000001', 13, 'P2', 'P2', '40000000-0000-0000-0000-000000000002');
create temp table p2sec as select id from sections where project_id = '40000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into results select 'owner P1 ne voit pas les sections de P2', (select count(*) from sections where project_id = '40000000-0000-0000-0000-000000000002') = 0;

-- Questions du projet : ajout à la fin d'une section COMMUNE par l'owner ; questions de base en lecture seule ; garde sur les sections d'autres projets
do $$ begin
  insert into questions(framework_id, section_id, project_id, concept_id, ord, text_fr)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'proj-test-1', 2, 'Q ajoutée');
  insert into results values ('owner ajoute une question à la fin d''une section commune', true);
exception when others then insert into results values ('owner ajoute une question à la fin d''une section commune', false); end $$;
do $$ declare n int; begin
  update questions set text_fr = 'modifiée' where id = '30000000-0000-0000-0000-000000000001'; get diagnostics n = row_count;
  insert into results values ('owner ne peut pas modifier une question de base', n = 0);
end $$;
do $$ declare n int; begin
  delete from questions where id = '30000000-0000-0000-0000-000000000001'; get diagnostics n = row_count;
  insert into results values ('owner ne peut pas supprimer une question de base', n = 0);
end $$;
do $$ declare n int; begin
  update questions set text_fr = 'Q ajoutée (modifiée)' where concept_id = 'proj-test-1'; get diagnostics n = row_count;
  insert into results values ('owner modifie une question qu''il a ajoutée', n = 1);
end $$;
do $$ begin
  insert into questions(framework_id, section_id, project_id, concept_id, ord, text_fr)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 'proj-test-2', 3, 'pour P2');
  insert into results values ('owner ne peut pas ajouter une question à un AUTRE projet', false);
exception when others then insert into results values ('owner ne peut pas ajouter une question à un AUTRE projet', true); end $$;
do $$ begin
  insert into questions(framework_id, section_id, project_id, concept_id, ord, text_fr)
    values ('10000000-0000-0000-0000-000000000001', (select id from p2sec), '40000000-0000-0000-0000-000000000001', 'proj-test-3', 1, 'dans la section de P2');
  insert into results values ('une question de P1 ne peut pas être placée dans la section d''un autre projet (même invisible pour l''owner)', false);
exception when others then insert into results values ('une question de P1 ne peut pas être placée dans la section d''un autre projet (même invisible pour l''owner)', sqlerrm = 'section_of_other_project'); end $$;
do $$ begin
  update questions set section_id = (select id from p2sec) where concept_id = 'proj-test-1';
  insert into results values ('on ne peut pas non plus déplacer une question du projet vers la section d''un autre projet', false);
exception when others then insert into results values ('on ne peut pas non plus déplacer une question du projet vers la section d''un autre projet', sqlerrm = 'section_of_other_project'); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach voit les questions ajoutées à son projet (et les questions de base)', (select count(*) from questions where project_id = '40000000-0000-0000-0000-000000000001') = 1 and (select count(*) from questions where project_id is null and framework_id = '10000000-0000-0000-0000-000000000001') = 1;
do $$ begin
  insert into questions(framework_id, section_id, project_id, concept_id, ord, text_fr)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'proj-test-4', 4, 'par un coach');
  insert into results values ('coach ne peut pas ajouter de question', false);
exception when others then insert into results values ('coach ne peut pas ajouter de question', true); end $$;
do $$ declare n int; begin
  update questions set text_fr = 'x' where concept_id = 'proj-test-1'; get diagnostics n = row_count;
  insert into results values ('coach ne peut pas modifier une question ajoutée', n = 0);
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);

-- Chargement en un appel (project_load) : mêmes droits que les tables
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into results select 'project_load : owner reçoit 2 OSC et 2 réponses',
  jsonb_array_length(project_load('40000000-0000-0000-0000-000000000001')->'subjects') = 2
  and jsonb_array_length(project_load('40000000-0000-0000-0000-000000000001')->'answers') = 2;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'project_load : coach2 ne reçoit que son OSC',
  jsonb_array_length(project_load('40000000-0000-0000-0000-000000000001')->'subjects') = 1
  and project_load('40000000-0000-0000-0000-000000000001')->'subjects'->0->>'name' = 'OSC B';
insert into results select 'project_load : rien sur un projet dont on n''est pas membre',
  jsonb_array_length(project_load('40000000-0000-0000-0000-000000000002')->'subjects') = 0;

-- Profil de l'organisation : mêmes droits que subjects ; valeurs invalides refusées en base
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
update subjects set founded_year = 1998, budget_band = '10k-50k', projects_done = 12, history = 'Fondée par des bénévoles' where id = '50000000-0000-0000-0000-000000000001';
insert into results select 'l''owner renseigne le profil de son organisation',
  (select founded_year from subjects where id = '50000000-0000-0000-0000-000000000001') = 1998;
do $$ begin
  update subjects set founded_year = extract(year from now())::int + 1 where id = '50000000-0000-0000-0000-000000000001';
  insert into results values ('profil : année dans le futur refusée', false);
exception when others then insert into results values ('profil : année dans le futur refusée', sqlerrm = 'invalid_profile'); end $$;
do $$ begin
  update subjects set projects_done = -1 where id = '50000000-0000-0000-0000-000000000001';
  insert into results values ('profil : nombre négatif refusé', false);
exception when check_violation then insert into results values ('profil : nombre négatif refusé', true); end $$;
do $$ begin
  update subjects set history = repeat('x', 1001) where id = '50000000-0000-0000-0000-000000000001';
  insert into results values ('profil : texte trop long refusé', false);
exception when check_violation then insert into results values ('profil : texte trop long refusé', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'profil : coach2 ne lit que le profil de son OSC (pas celui de l''OSC A)',
  (select count(*) from subjects where founded_year = 1998) = 0 and (select count(*) from subjects) = 1;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'profil : coach1 lit le profil de son OSC',
  (select founded_year from subjects where id = '50000000-0000-0000-0000-000000000001') = 1998;
select set_config('request.jwt.claim.sub', '', true);
insert into results select 'profil : non connecté ne lit aucun profil', (select count(*) from subjects where founded_year is not null) = 0;

-- Analytics : réservé aux owners (et à l'administrateur)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
update subjects set support_org = 'Luhnyezi' where id = '50000000-0000-0000-0000-000000000001';
insert into results select 'l''owner renseigne la structure d''accompagnement',
  (select support_org from subjects where id = '50000000-0000-0000-0000-000000000001') = 'Luhnyezi';
do $$ begin
  perform analytics_rows('40000000-0000-0000-0000-000000000001', null, true);
  insert into results values ('analytics_rows : l''owner lit son projet', true);
exception when others then insert into results values ('analytics_rows : l''owner lit son projet', false); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
do $$ begin
  perform analytics_rows('40000000-0000-0000-0000-000000000001', null, true);
  insert into results values ('analytics_rows : un coach reçoit forbidden', false);
exception when others then insert into results values ('analytics_rows : un coach reçoit forbidden', sqlerrm = 'forbidden'); end $$;
do $$ begin
  update subjects set support_org = 'Structure X' where id = '50000000-0000-0000-0000-000000000002';
  insert into results values ('un coach ne peut pas changer la structure d''accompagnement', false);
exception when others then insert into results values ('un coach ne peut pas changer la structure d''accompagnement', sqlerrm = 'forbidden'); end $$;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  perform analytics_rows('40000000-0000-0000-0000-000000000001', null, true);
  insert into results values ('analytics_rows : un inconnu reçoit forbidden', false);
exception when others then insert into results values ('analytics_rows : un inconnu reçoit forbidden', sqlerrm = 'forbidden'); end $$;

-- Admin : tout
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into results select 'admin voit 3 OSC', (select count(*) from subjects where project_id in ('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002')) = 3;
insert into results select 'coach1 n''a pas pu modifier OSC B',
  (select code from answers where assessment_id = '60000000-0000-0000-0000-000000000002') = '3';

-- Révocation du coach 1 par l'owner : accès coupé immédiatement
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
delete from memberships where user_id = '00000000-0000-0000-0000-00000000000c';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach1 révoqué ne voit plus rien', (select count(*) from subjects) = 0;

-- Anonyme : rien
select set_config('request.jwt.claim.sub', '', true);
insert into results select 'non connecté ne voit rien', (select count(*) from subjects) = 0;

-- Équipe : lecture par les membres, rôles gérés par l'owner, dernier owner protégé
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'coach voit l''équipe de son projet', (select count(*) from memberships where project_id = '40000000-0000-0000-0000-000000000001') = 2;
do $$ begin
  insert into memberships(user_id, project_id, role) values ('00000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000001', 'owner');
  insert into results values ('coach ne peut pas se donner le rôle owner', false);
exception when others then insert into results values ('coach ne peut pas se donner le rôle owner', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  insert into memberships(user_id, project_id, role) values ('00000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-000000000001', 'owner');
  insert into results values ('owner donne le rôle owner à un coach (qui reste coach)', true);
exception when others then insert into results values ('owner donne le rôle owner à un coach (qui reste coach)', false); end $$;
insert into results select 'la personne cumule les rôles owner et coach', (select count(*) from memberships where user_id = '00000000-0000-0000-0000-00000000000d' and project_id = '40000000-0000-0000-0000-000000000001') = 2;
do $$ begin
  delete from memberships where user_id = '00000000-0000-0000-0000-00000000000b' and role = 'owner';
  insert into results values ('un owner peut se retirer s''il reste un autre owner', true);
exception when others then insert into results values ('un owner peut se retirer s''il reste un autre owner', false); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
do $$ begin
  delete from memberships where user_id = '00000000-0000-0000-0000-00000000000d' and role = 'owner';
  insert into results values ('le dernier owner ne peut pas être retiré', false);
exception when others then insert into results values ('le dernier owner ne peut pas être retiré', sqlerrm = 'last_owner'); end $$;
-- coach1 a été révoqué plus haut : l'administrateur le remet coach de P1 avant les tests de séance
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into memberships(user_id, project_id, role) values ('00000000-0000-0000-0000-00000000000c','40000000-0000-0000-0000-000000000001','coach');

-- Séances d'accompagnement : droits et verrou « besoin du bon projet »
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);  -- coach1, OSC A
do $$ begin
  insert into coaching_sessions(assessment_id, notes) values ('60000000-0000-0000-0000-000000000001','n');
  insert into results values ('coach1 écrit une séance sur son OSC', true);
exception when others then insert into results values ('coach1 écrit une séance sur son OSC', false); end $$;
do $$ begin
  insert into coaching_sessions(assessment_id, notes) values ('60000000-0000-0000-0000-000000000003','x');
  insert into results values ('coach1 ne peut pas écrire une séance sur une autre OSC', false);
exception when others then insert into results values ('coach1 ne peut pas écrire une séance sur une autre OSC', true); end $$;

-- Un besoin ne peut être suivi que dans un diagnostic de son projet
-- Données de départ insérées par l'administrateur (coach1 n'est pas membre de P2), puis retour à coach1
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into needs(id, project_id, label) values
 ('70000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','Besoin P1'),
 ('70000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','Besoin P2');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  insert into need_status(assessment_id, need_id, status) values ('60000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','discussed');
  insert into results values ('coach1 pose un statut sur un besoin du bon projet', true);
exception when others then insert into results values ('coach1 pose un statut sur un besoin du bon projet', false); end $$;
do $$ begin
  insert into need_status(assessment_id, need_id, status) values ('60000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000002','discussed');
  insert into results values ('need_status refuse un besoin d''un autre projet', false);
exception when others then insert into results values ('need_status refuse un besoin d''un autre projet', sqlerrm = 'need_of_other_project'); end $$;

-- L'owner lit les séances de son projet : ici coach2 (d), seul owner restant de P1 (b s'est retiré plus haut),
-- et coach d'OSC B seulement : il ne lit la séance d'OSC A que par son rôle d'owner
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'owner lit les séances de son projet',
  (select count(*) from coaching_sessions where assessment_id = '60000000-0000-0000-0000-000000000001') >= 1;

-- ── Suivi-évaluation (viewer) : lecture seule, par viewer_load et analytics_rows uniquement ──
-- État ici : coach2 (d) est owner et coach de P1 ; coach1 (c) est de nouveau coach. L'administrateur ajoute le suivi-évaluation (e).
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into memberships(user_id, project_id, role) values
 ('00000000-0000-0000-0000-00000000000e','40000000-0000-0000-0000-000000000001','viewer');
insert into action_plans(assessment_id, status) values ('60000000-0000-0000-0000-000000000001','draft');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
insert into results select 'suivi : voit son projet, pas P2', (select count(*) from projects) = 1 and (select count(*) from projects where name = 'P2') = 0;
insert into results select 'suivi : aucune ligne d''organisation en direct (e-mails)', (select count(*) from subjects) = 0;
insert into results select 'suivi : aucune évaluation en direct (jetons de liens)', (select count(*) from assessments) = 0;
insert into results select 'suivi : aucune réponse en direct (notes de coach)', (select count(*) from answers) = 0;
insert into results select 'suivi : aucun plan', (select count(*) from action_plans) = 0;
insert into results select 'suivi : aucune séance', (select count(*) from coaching_sessions) = 0;
insert into results select 'suivi : aucun statut de besoin', (select count(*) from need_status) = 0;
insert into results select 'suivi : pas de journal', (select count(*) from audit_log) = 0;
insert into results select 'suivi : ne voit que son propre rôle dans l''équipe', (select count(*) from memberships) = 1;
insert into results select 'suivi : ne lit que son propre profil', (select count(*) from profiles) = 1;
insert into results select 'suivi : lit les besoins de son projet', (select count(*) from needs) = 1;
insert into results select 'viewer_load : 2 organisations, 2 réponses',
  jsonb_array_length(viewer_load('40000000-0000-0000-0000-000000000001')->'subjects') = 2
  and jsonb_array_length(viewer_load('40000000-0000-0000-0000-000000000001')->'answers') = 2;
insert into results select 'viewer_load : ni e-mail ni contact des organisations',
  not exists (select 1 from jsonb_array_elements(viewer_load('40000000-0000-0000-0000-000000000001')->'subjects') x
              where x ? 'email' or x ? 'contact_first_name' or x ? 'contact_last_name' or (x->'coach') ? 'email');
insert into results select 'viewer_load : ni jeton ni note',
  viewer_load('40000000-0000-0000-0000-000000000001')::text !~ '(token|coach_notes|coach_action|"note)';
do $$ begin
  perform viewer_load('40000000-0000-0000-0000-000000000002');
  insert into results values ('viewer_load : forbidden sur un autre projet', false);
exception when others then insert into results values ('viewer_load : forbidden sur un autre projet', sqlerrm = 'forbidden'); end $$;
do $$ begin
  perform analytics_rows('40000000-0000-0000-0000-000000000001', null, true);
  insert into results values ('analytics_rows : le suivi lit son projet', true);
exception when others then insert into results values ('analytics_rows : le suivi lit son projet', false); end $$;
insert into results select 'analytics_rows : aucun e-mail renvoyé au suivi',
  analytics_rows('40000000-0000-0000-0000-000000000001', null, true)::text !~* '@test';
do $$ begin
  perform analytics_rows('40000000-0000-0000-0000-000000000002', null, true);
  insert into results values ('analytics_rows : forbidden sur un autre projet', false);
exception when others then insert into results values ('analytics_rows : forbidden sur un autre projet', sqlerrm = 'forbidden'); end $$;
-- Écritures : toutes refusées
do $$ begin
  insert into needs(project_id, label) values ('40000000-0000-0000-0000-000000000001','par le suivi');
  insert into results values ('suivi : ne peut pas ajouter de besoin', false);
exception when others then insert into results values ('suivi : ne peut pas ajouter de besoin', true); end $$;
do $$ declare n int; begin
  update needs set label = 'x' where project_id = '40000000-0000-0000-0000-000000000001'; get diagnostics n = row_count;
  insert into results values ('suivi : ne peut pas modifier un besoin', n = 0);
end $$;
do $$ declare n int; begin
  update subjects set name = 'x'; get diagnostics n = row_count;
  insert into results values ('suivi : ne peut pas modifier une organisation', n = 0);
end $$;
do $$ declare n int; begin
  update answers set code = '1'; get diagnostics n = row_count;
  insert into results values ('suivi : ne peut pas modifier une réponse', n = 0);
end $$;
do $$ begin
  insert into assessments(subject_id) values ('50000000-0000-0000-0000-000000000001');
  insert into results values ('suivi : ne peut pas créer d''évaluation', false);
exception when others then insert into results values ('suivi : ne peut pas créer d''évaluation', true); end $$;
do $$ begin
  insert into coaching_sessions(assessment_id, notes) values ('60000000-0000-0000-0000-000000000001','n');
  insert into results values ('suivi : ne peut pas écrire de séance', false);
exception when others then insert into results values ('suivi : ne peut pas écrire de séance', true); end $$;
do $$ begin
  insert into subjects(project_id, name, email) values ('40000000-0000-0000-0000-000000000001','X','x@test');
  insert into results values ('suivi : ne peut pas créer d''organisation', false);
exception when others then insert into results values ('suivi : ne peut pas créer d''organisation', true); end $$;
do $$ declare n int; begin
  update projects set followup_url = 'https://airtable.com/x'; get diagnostics n = row_count;
  insert into results values ('suivi : ne peut pas modifier le projet ni le lien de suivi', n = 0);
end $$;
do $$ begin
  insert into memberships(user_id, project_id, role) values ('00000000-0000-0000-0000-00000000000e','40000000-0000-0000-0000-000000000001','owner');
  insert into results values ('suivi : ne peut pas se donner le rôle owner', false);
exception when others then insert into results values ('suivi : ne peut pas se donner le rôle owner', true); end $$;
do $$ declare n int; begin
  delete from memberships where user_id <> '00000000-0000-0000-0000-00000000000e'; get diagnostics n = row_count;
  insert into results values ('suivi : ne peut retirer personne de l''équipe', n = 0);
end $$;

-- Le coach garde exactement ses droits : ses organisations seulement, ajout de besoin, pas de viewer_load
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach : toujours uniquement ses organisations', (select count(*) from subjects) = 1;
insert into results select 'coach : voit l''équipe (suivi compris)', (select count(*) from memberships where project_id = '40000000-0000-0000-0000-000000000001') = 4;
do $$ begin
  insert into needs(project_id, label) values ('40000000-0000-0000-0000-000000000001','par le coach');
  insert into results values ('coach : ajoute toujours un besoin', true);
exception when others then insert into results values ('coach : ajoute toujours un besoin', false); end $$;
do $$ begin
  perform viewer_load('40000000-0000-0000-0000-000000000001');
  insert into results values ('viewer_load : forbidden pour un coach', false);
exception when others then insert into results values ('viewer_load : forbidden pour un coach', sqlerrm = 'forbidden'); end $$;

-- L'owner attribue le rôle et renseigne le lien de suivi (https uniquement)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
do $$ begin
  insert into memberships(user_id, project_id, role) values ('00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000001','viewer');
  insert into results values ('owner attribue le rôle suivi-évaluation', true);
exception when others then insert into results values ('owner attribue le rôle suivi-évaluation', false); end $$;
do $$ declare n int; begin
  update projects set followup_url = 'https://airtable.com/appX/shrY' where id = '40000000-0000-0000-0000-000000000001'; get diagnostics n = row_count;
  insert into results values ('owner renseigne le lien de suivi', n = 1);
end $$;
do $$ begin
  update projects set followup_url = 'javascript:alert(1)' where id = '40000000-0000-0000-0000-000000000001';
  insert into results values ('lien de suivi : refuse tout sauf https', false);
exception when others then insert into results values ('lien de suivi : refuse tout sauf https', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
insert into results select 'suivi : lit le lien de suivi', (select followup_url from projects) = 'https://airtable.com/appX/shrY';

-- Révocation : immédiate
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
delete from memberships where user_id = '00000000-0000-0000-0000-00000000000e';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
insert into results select 'suivi révoqué : ne voit plus le projet', (select count(*) from projects) = 0;
do $$ begin
  perform viewer_load('40000000-0000-0000-0000-000000000001');
  insert into results values ('suivi révoqué : viewer_load forbidden', false);
exception when others then insert into results values ('suivi révoqué : viewer_load forbidden', sqlerrm = 'forbidden'); end $$;

-- Liens coach et démission (0022) : projet P3 créé par l'administrateur (sans changer de rôle SQL)
-- coach1 (c) part, coach2 (d) reprend, l'owner (b) réaffecte
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into projects(id, name, framework_id) values ('40000000-0000-0000-0000-000000000003','P3','10000000-0000-0000-0000-000000000001');
insert into memberships(user_id, project_id, role) values
 ('00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000003','owner'),
 ('00000000-0000-0000-0000-00000000000c','40000000-0000-0000-0000-000000000003','coach'),
 ('00000000-0000-0000-0000-00000000000d','40000000-0000-0000-0000-000000000003','coach');
insert into subjects(id, project_id, name, email, coach_id, entry_coach_id) values
 ('50000000-0000-0000-0000-0000000000f1','40000000-0000-0000-0000-000000000003','OSC F1','f1@test','00000000-0000-0000-0000-00000000000c', null),
 ('50000000-0000-0000-0000-0000000000f2','40000000-0000-0000-0000-000000000003','OSC F2','f2@test','00000000-0000-0000-0000-00000000000c', null),
 ('50000000-0000-0000-0000-0000000000f3','40000000-0000-0000-0000-000000000003','OSC F3','f3@test', null, '00000000-0000-0000-0000-00000000000c');
-- Le coach partant ne peut pas transmettre son portefeuille lui-même (subjects_guard)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  update subjects set coach_id = '00000000-0000-0000-0000-00000000000d' where project_id = '40000000-0000-0000-0000-000000000003';
  insert into results values ('coach : changement de coach en masse refusé', false);
exception when others then insert into results values ('coach : changement de coach en masse refusé', sqlerrm = 'only_owner_can_reassign'); end $$;
-- L'autre coach ne voit pas l'organisation entrée par le lien d'un ex-coach (sans coach)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'coach : ne voit pas les organisations sans coach', (select count(*) from subjects where project_id = '40000000-0000-0000-0000-000000000003') = 0;
-- L'owner voit le lien d'origine et réaffecte tout le portefeuille d'un coup
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into results select 'owner : project_load renvoie entry_coach_id',
  (select count(*) from jsonb_array_elements(project_load('40000000-0000-0000-0000-000000000003')->'subjects') x where x->>'entry_coach_id' = '00000000-0000-0000-0000-00000000000c') = 1;
update subjects set coach_id = '00000000-0000-0000-0000-00000000000d' where id in ('50000000-0000-0000-0000-0000000000f1','50000000-0000-0000-0000-0000000000f2','50000000-0000-0000-0000-0000000000f3');
insert into results select 'owner : changement de coach en masse',
  (select count(*) from subjects where project_id = '40000000-0000-0000-0000-000000000003' and coach_id = '00000000-0000-0000-0000-00000000000d') = 3;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into results select 'nouveau coach : voit le portefeuille repris', (select count(*) from subjects where project_id = '40000000-0000-0000-0000-000000000003') = 3;

-- Suppression d'un diagnostic (0023) : owners et administrateur seulement, audit écrit, autres diagnostics intacts.
-- Projet P3 : owner@test en est owner (il s'est retiré de P1 plus haut), coach1 y est coach.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into subjects(id, project_id, name, email, coach_id) values
 ('50000000-0000-0000-0000-0000000000d1','40000000-0000-0000-0000-000000000003','OSC D','d@test','00000000-0000-0000-0000-00000000000c');
insert into assessments(id, subject_id, type) values
 ('60000000-0000-0000-0000-0000000000d1','50000000-0000-0000-0000-0000000000d1','baseline'),
 ('60000000-0000-0000-0000-0000000000d2','50000000-0000-0000-0000-0000000000d1','followup');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  perform delete_assessment('60000000-0000-0000-0000-0000000000d2');
  insert into results values ('coach : suppression de diagnostic refusée', false);
exception when others then insert into results values ('coach : suppression de diagnostic refusée', sqlerrm = 'forbidden'); end $$;
delete from assessments where id = '60000000-0000-0000-0000-0000000000d2';
insert into results select 'coach : delete direct sans effet', exists (select 1 from assessments where id = '60000000-0000-0000-0000-0000000000d2');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  perform delete_assessment('60000000-0000-0000-0000-0000000000d1', true);
  insert into results values ('owner : organisation non supprimée si autre diagnostic', false);
exception when others then insert into results values ('owner : organisation non supprimée si autre diagnostic', sqlerrm = 'subject_has_other_assessments'); end $$;
select delete_assessment('60000000-0000-0000-0000-0000000000d2');
insert into results select 'owner : midline supprimée, baseline intacte',
  not exists (select 1 from assessments where id = '60000000-0000-0000-0000-0000000000d2')
  and exists (select 1 from assessments where id = '60000000-0000-0000-0000-0000000000d1');
insert into results select 'owner : trace d''audit de la suppression',
  exists (select 1 from audit_log where row_id = '60000000-0000-0000-0000-0000000000d2' and field = 'deleted' and actor_label = 'owner@test');
select delete_assessment('60000000-0000-0000-0000-0000000000d1', true);
insert into results select 'owner : dernier diagnostic et organisation supprimés',
  not exists (select 1 from subjects where id = '50000000-0000-0000-0000-0000000000d1');
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  perform delete_assessment('60000000-0000-0000-0000-000000000001');
  insert into results values ('anonyme : suppression refusée', false);
exception when others then insert into results values ('anonyme : suppression refusée', true); end $$;

-- Facilitateur choisi dans la liste du projet (0024). P3 : owner@test owner, coach1 coach ; P1 : coach2 owner.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
insert into project_facilitators(id, project_id, name) values
 ('70000000-0000-0000-0000-0000000000f9','40000000-0000-0000-0000-000000000001','Structure P1');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into project_facilitators(id, project_id, name) values
 ('70000000-0000-0000-0000-0000000000f1','40000000-0000-0000-0000-000000000003','Field Catalyst'),
 ('70000000-0000-0000-0000-0000000000f2','40000000-0000-0000-0000-000000000003','Ancienne structure');
update project_facilitators set active = false where id = '70000000-0000-0000-0000-0000000000f2';
insert into subjects(id, project_id, name, email, coach_id, facilitator) values
 ('50000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-000000000003','OSC E','e@test','00000000-0000-0000-0000-00000000000c', null),
 ('50000000-0000-0000-0000-0000000000e2','40000000-0000-0000-0000-000000000003','OSC F','f@test', null, null);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into results select 'coach : lit la liste de son projet', (select count(*) from project_facilitators where project_id = '40000000-0000-0000-0000-000000000003') = 2;
do $$ begin
  insert into project_facilitators(project_id, name) values ('40000000-0000-0000-0000-000000000003','Ajout coach');
  insert into results values ('coach : ne modifie pas la liste', false);
exception when others then insert into results values ('coach : ne modifie pas la liste', true); end $$;
update subjects set facilitator_id = '70000000-0000-0000-0000-0000000000f1' where id = '50000000-0000-0000-0000-0000000000e1';
insert into results select 'coach affecté : choisit dans la liste, nom recopié',
  (select facilitator from subjects where id = '50000000-0000-0000-0000-0000000000e1') = 'Field Catalyst';
do $$ begin
  update subjects set facilitator = 'Texte libre' where id = '50000000-0000-0000-0000-0000000000e1';
  insert into results values ('coach : texte libre refusé', (select facilitator from subjects where id = '50000000-0000-0000-0000-0000000000e1') = 'Field Catalyst');
exception when others then insert into results values ('coach : texte libre refusé', true); end $$;
do $$ begin
  update subjects set facilitator_id = '70000000-0000-0000-0000-0000000000f9' where id = '50000000-0000-0000-0000-0000000000e1';
  insert into results values ('entrée d''un autre projet refusée', false);
exception when others then insert into results values ('entrée d''un autre projet refusée', sqlerrm = 'invalid_facilitator'); end $$;
do $$ begin
  update subjects set facilitator_id = '70000000-0000-0000-0000-0000000000f2' where id = '50000000-0000-0000-0000-0000000000e1';
  insert into results values ('entrée désactivée non attribuable', false);
exception when others then insert into results values ('entrée désactivée non attribuable', sqlerrm = 'invalid_facilitator'); end $$;
update subjects set facilitator_id = '70000000-0000-0000-0000-0000000000f1' where id = '50000000-0000-0000-0000-0000000000e2';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
insert into results select 'coach non affecté : sans effet', (select facilitator_id from subjects where id = '50000000-0000-0000-0000-0000000000e2') is null;
update project_facilitators set name = 'Field Catalyst Est' where id = '70000000-0000-0000-0000-0000000000f1';
insert into results select 'owner : renommer met à jour les organisations',
  (select facilitator from subjects where id = '50000000-0000-0000-0000-0000000000e1') = 'Field Catalyst Est';
do $$ begin
  delete from project_facilitators where id = '70000000-0000-0000-0000-0000000000f1';
  insert into results values ('entrée utilisée : suppression refusée', false);
exception when others then insert into results values ('entrée utilisée : suppression refusée', true); end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
insert into results select 'suivi : ne lit pas la liste', (select count(*) from project_facilitators) = 0;
select set_config('request.jwt.claim.sub', '', true);
insert into results select 'anonyme : ne lit pas la liste', (select count(*) from project_facilitators) = 0;

-- Pas de « reset role » : dans l'éditeur SQL de Supabase il peut rendre la table temporaire introuvable ; le rôle authenticated la lit déjà
select test, case when ok then 'OK' else 'ÉCHEC' end as result from results;
rollback;
