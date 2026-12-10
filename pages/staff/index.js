// Espace équipe : « Tous les projets », administration, puis un projet (cohorte, besoins, équipe, réglages…) via le menu latéral
import Loader from '../../components/staff/Loader';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import Layout from '../../components/Layout';
import StaffShell, { projectTabs } from '../../components/staff/StaffShell';
import PageHeader from '../../components/staff/PageHeader';
import ProjectOverview from '../../components/staff/ProjectOverview';
import ProjectsHome from '../../components/staff/ProjectsHome';
import Cohort from '../../components/staff/Cohort';
import Needs from '../../components/staff/Needs';
import Team from '../../components/staff/Team';
import ProjectSettings from '../../components/staff/ProjectSettings';
import JournalAll from '../../components/staff/JournalAll';
import Questionnaire from '../../components/staff/Questionnaire';
import Admin from '../../components/staff/Admin';
import CoachHome from '../../components/staff/CoachHome';
// Analytics : code chargé seulement à l'ouverture de l'onglet (graphiques, tableaux, exports)
const Analytics = dynamic(() => import('../../components/staff/Analytics'), { ssr: false, loading: () => null });
import { useI18n } from '../../lib/i18n';
import { useStaff } from '../../lib/useStaff';
import { sb } from '../../lib/supabase';
import { loadCohort, loadNeeds } from '../../lib/cohort';
import { safeStr } from '../../lib/safe';

// Dernières données de chaque projet ouvert, gardées en mémoire le temps de la visite (jamais sur le disque)
const cache = new Map();

export default function Staff() {
  const { t } = useI18n();
  const router = useRouter();
  const staff = useStaff();
  const pid = typeof router.query.p === 'string' ? router.query.p : '';
  const tab = typeof router.query.tab === 'string' ? router.query.tab : '';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick(x => x + 1), []);

  const projects = (staff.projects || []).filter(p => !p.archived || staff.profile?.is_admin);
  const project = pid ? projects.find(p => p.id === pid) : null;
  const owner = project ? staff.isOwner(project.id) : false;
  const viewer = project ? staff.isViewer(project.id) : false;
  const allowed = projectTabs(owner, viewer);
  const coachHome = !staff.profile?.is_admin && Object.values(staff.roles || {}).some(r => r.includes('coach'));
  const cur = project ? (allowed.includes(tab) ? tab : 'overview') : (tab === 'admin' && staff.profile?.is_admin ? 'admin' : tab === 'projects' ? 'projects' : 'home');

  // Anciennes adresses (onglets Projet, Journal, Doublons) : redirigées vers les Réglages du projet, à la bonne section
  const LEGACY = { project: 'lien', journal: 'journal', duplicates: 'doublons' };
  useEffect(() => {
    if (pid && LEGACY[tab] && !staff.loading) router.replace(`/staff?p=${pid}&tab=settings#${LEGACY[tab]}`);
  }, [pid, tab, staff.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!project) { setData(null); return; }
    let alive = true;
    // Clé par personne ET projet : après une déconnexion, un autre compte ne voit jamais les données du précédent
    const cacheKey = `${staff.profile?.id}:${project.id}`;
    // Changement de projet : on vide l'écran pour ne jamais afficher les OSC du projet précédent.
    // Retour sur un projet déjà ouvert (depuis une fiche, par exemple) : la dernière version s'affiche tout de suite,
    // puis elle est remplacée par les données fraîches.
    setData(d => (d && d.pid === project.id ? d : cache.get(cacheKey) || null)); setError('');
    (async () => {
      try {
        const memsQ = sb().from('memberships').select('user_id, role, offered_to_osc, profile:profiles(name, first_name, last_name, email)').eq('project_id', project.id);
        const [cohort, { data: mems }] = await Promise.all([loadCohort(project, { viewer }), memsQ]);
        const next = { pid: project.id, cohort, needs: loadNeeds(project, cohort), members: mems || [] };
        cache.set(cacheKey, next);
        if (alive) { setData(next); setError(''); }
      } catch (e) { console.error(e); if (alive) setError('server_error'); }
    })();
    return () => { alive = false; };
  }, [project?.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (staff.loading) return <Loader full />;

  // Le suivi-évaluation ne lit pas l'équipe : ses coachs (nom seulement) viennent de la cohorte
  const coaches = viewer
    ? [...new Map((data?.cohort.rows || []).filter(r => r.subject.coach).map(r => [r.subject.coach.id, r.subject.coach])).values()]
    : (data?.members || []).filter(m => m.role === 'coach').map(m => ({ id: m.user_id, ...m.profile }));
  const view = typeof router.query.view === 'string' ? router.query.view : '';
  const pageTitle = cur === 'admin' ? t('staff.tab_admin') : cur === 'overview' ? t('ux.tab_overview') : project ? t(`staff.tab_${cur}`) : cur === 'home' && coachHome ? t('staff.home') : t('staff.all_projects');
  const crumbs = project
    ? (cur === 'settings' && view === 'journal'
      ? [{ label: pageTitle, href: `/staff?p=${project.id}&tab=settings` }, { label: t('journal.title') }]
      : [{ label: pageTitle }])
    : [{ label: pageTitle }];

  let body;
  if (cur === 'admin') {
    body = (
      <>
        <PageHeader title={t('staff.tab_admin')} sub={t('staff.admin_accent')} />
        <Admin projects={staff.projects} reload={staff.refresh} />
      </>
    );
  } else if (!project) {
    body = cur === 'home' && coachHome ? <CoachHome staff={staff} /> : <ProjectsHome staff={staff} projects={projects} />;
  } else {
    const simpleHead = !['overview', 'cohort', 'settings', 'team'].includes(cur) ? <PageHeader title={pageTitle} /> : null;
    body = (
      <>
        {simpleHead}
        {error && cur !== 'analytics' ? <p className="error">{t(`errors.${error}`)}</p> : null}
        {/* Analytics a son propre chargement (un appel) : il n'attend pas celui de la cohorte */}
        {cur === 'analytics' ? <Analytics project={project} /> : !data ? <Loader /> : (
          <>
            {cur === 'overview' && <ProjectOverview project={project} staff={staff} cohort={data.cohort} members={data.members} needs={data.needs} owner={owner} viewer={viewer} />}
            {cur === 'cohort' && <Cohort project={project} staff={staff} cohort={data.cohort} coaches={coaches} owner={owner} readOnly={viewer} reload={reload} />}
            {cur === 'needs' && <Needs project={project} cohort={data.cohort} needs={data.needs} readOnly={viewer} />}
            {cur === 'team' && <Team project={project} members={data.members} owner={owner} isAdmin={staff.profile.is_admin} reload={reload} />}
            {cur === 'settings' && view === 'journal' && <JournalAll project={project} cohort={data.cohort} />}
            {cur === 'settings' && view !== 'journal' && <ProjectSettings project={project} staff={staff} cohort={data.cohort} needs={data.needs.needs} reload={() => { staff.refresh(); reload(); }} reloadCohort={reload} />}
            {cur === 'sections' && <Questionnaire project={project} owner={owner} reload={reload} />}
          </>
        )}
      </>
    );
  }
  return (
    <StaffShell staff={staff} project={project} active={cur} crumbs={crumbs} title={project ? `${pageTitle} · ${safeStr(project.name)}` : pageTitle}>
      {body}
    </StaffShell>
  );
}
