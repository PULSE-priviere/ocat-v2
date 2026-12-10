// Cadre commun de l'espace équipe : barre du haut (logo, fil d'Ariane avec sélecteur de projet, recherche ⌘K, aide,
// langue, avatar) et barre latérale d'icônes qui s'ouvre au survol ou au focus (en tiroir sur mobile et tablette).
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Icon from '../Icon';
import { LangToggle } from '../Layout';
import GlobalSearch from './GlobalSearch';
import { Popover } from './Popover';
import { useI18n } from '../../lib/i18n';
import { safeStr } from '../../lib/safe';
import { fullName } from '../../lib/names';
import { projectColor, initials } from '../../lib/projectColor';
import appConfig from '../../app.config';

const ICONS = { overview: 'overview', home: 'home', cohort: 'users', analytics: 'chart', needs: 'target', sections: 'layers', team: 'user', settings: 'settings', projects: 'grid', admin: 'shield' };

// Rubriques visibles d'un projet : un coach voit Cohorte et Besoins ; le suivi-évaluation y ajoute Analytics (lecture seule) ;
// owner et administrateur voient tout
export function projectTabs(owner, viewer = false) {
  return ['overview', 'cohort', ...(owner || viewer ? ['analytics'] : []), 'needs', ...(owner ? ['sections', 'team', 'settings'] : [])];
}

function Logo() {
  const [failed, setFailed] = useState(false);
  if (!appConfig.logoUrl || failed) return <span className="sx-logotxt">{appConfig.appName}</span>;
  return <img src={appConfig.logoUrl} alt={appConfig.appName} onError={() => setFailed(true)} />;
}

export default function StaffShell({ staff, project, active, crumbs = [], title, children }) {
  const { t } = useI18n();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setDrawer(false); }, [router.asPath]);

  const projects = (staff.projects || []).filter(p => !p.archived || staff.profile?.is_admin);
  const owner = project ? staff.isOwner(project.id) : false;
  const isAdmin = !!staff.profile?.is_admin;
  const coachHome = !isAdmin && Object.values(staff.roles || {}).some(r => r.includes('coach'));
  const anyOwner = Object.values(staff.roles || {}).some(r => r.includes('owner'));
  const showProjects = !coachHome || projects.length > 1 || anyOwner;

  const link = k => (k === 'home' ? '/staff' : k === 'projects' ? (coachHome ? '/staff?tab=projects' : '/staff') : k === 'admin' ? '/staff?tab=admin' : `/staff?p=${project.id}&tab=${k}`);
  const groups = [];
  if (project) {
    const tabs = projectTabs(owner, staff.isViewer(project.id));
    groups.push(tabs.filter(k => ['overview', 'cohort', 'analytics', 'needs'].includes(k)));
    groups.push(tabs.filter(k => ['sections', 'team', 'settings'].includes(k)));
  }
  groups.push([...(coachHome ? ['home'] : []), ...(showProjects ? ['projects'] : []), ...(isAdmin ? ['admin'] : [])]);
  const label = k => t(k === 'overview' ? 'ux.tab_overview' : k === 'home' ? 'staff.home' : k === 'projects' ? 'staff.all_projects' : `staff.tab_${k}`);
  const curActive = active === 'home' && !coachHome ? 'projects' : active;

  const signOut = async () => { await staff.signOut(); router.replace('/login'); };
  const person = fullName(staff.profile);

  return (
    <div className="sx">
      <Head><title>{title ? `${title} · ${appConfig.appName}` : appConfig.appName}</title></Head>
      <a className="sx-skip" href="#sx-main">{t('ux.skip')}</a>
      <header className="sx-top no-print">
        <button type="button" className="sx-iconbtn sx-burger" aria-label={t('common.show_menu')} aria-expanded={drawer} aria-controls="sx-rail" onClick={() => setDrawer(d => !d)}><Icon name="menu" size={18} /></button>
        <Link className="sx-logo" href="/staff" aria-label={t('staff.title')}><Logo /></Link>
        <nav className="sx-crumbs" aria-label={t('ux.breadcrumb')}>
          <span className="sx-crumb-org">{safeStr(appConfig.orgName)}</span>
          {project ? (
            <>
              <span className="sx-sep" aria-hidden="true">/</span>
              <Popover className="sx-projbtn" label={`${t('ux.switch_project')} : ${safeStr(project.name)}`} panelClass="sx-menu sx-projmenu"
                trigger={<><span className="sq" style={{ background: projectColor(staff.projects, project.id) }} /><span className="sx-projname" data-tour="side-project">{safeStr(project.name)}</span><Icon name="updown" size={12} /></>}>
                {close => (
                  <div role="menu">
                    {projects.map(p => (
                      <Link key={p.id} role="menuitem" className={`sx-menuitem ${p.id === project.id ? 'cur' : ''}`} href={`/staff?p=${p.id}&tab=overview`} onClick={close}>
                        <span className="sq" style={{ background: projectColor(staff.projects, p.id) }} /><span className="sx-ellipsis">{safeStr(p.name)}</span>
                      </Link>
                    ))}
                    {showProjects ? <><div className="sx-menusep" /><Link role="menuitem" className="sx-menuitem" href={link('projects')} onClick={close}>{t('staff.all_projects')}</Link></> : null}
                  </div>
                )}
              </Popover>
            </>
          ) : null}
          {crumbs.map((c, i) => (
            <span key={i} className="sx-crumb">
              <span className="sx-sep" aria-hidden="true">/</span>
              {c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>}
            </span>
          ))}
        </nav>
        <span className="grow" />
        <GlobalSearch staff={staff} projects={projects} />
        <button type="button" className="sx-iconbtn round" aria-label={t('ux.help')} title={t('ux.help')} onClick={() => window.dispatchEvent(new CustomEvent('ocat:help'))}>?</button>
        <div className="sx-lang"><LangToggle /></div>
        <Popover align="right" className="sx-avatar" label={person ? `${t('staff.profile')}, ${person}` : t('staff.profile')} panelClass="sx-menu"
          trigger={initials(person || staff.profile?.email)}>
          {close => (
            <div role="menu">
              <div className="sx-menuhead"><b>{person || '—'}</b><span>{safeStr(staff.profile?.email)}</span></div>
              <Link role="menuitem" className="sx-menuitem" href="/staff/profile" onClick={close}>{t('staff.profile')}</Link>
              <button type="button" role="menuitem" className="sx-menuitem" onClick={() => { close(); signOut(); }}>{t('staff.sign_out')}</button>
            </div>
          )}
        </Popover>
      </header>
      <div className="sx-body">
        <div className="sx-railslot no-print">
          <nav id="sx-rail" className={`sx-rail ${drawer ? 'open' : ''}`} aria-label={t('staff.menu')}>
            {groups.filter(g => g.length).map((g, gi) => (
              <div key={gi} className="sx-railgroup">
                {gi > 0 ? <div className="sx-railsep" role="separator" /> : null}
                {g.map(k => (
                  <Link key={k} href={link(k)} className={`sx-navitem ${curActive === k ? 'on' : ''}`} aria-current={curActive === k ? 'page' : undefined}
                    data-tour={k === 'projects' ? 'side-projects' : `side-${k}`} title={label(k)} onClick={e => e.currentTarget.blur()}>
                    <Icon name={ICONS[k]} size={20} /><span className="sx-lbl">{label(k)}</span>
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          {drawer ? <div className="sx-scrim" onClick={() => setDrawer(false)} aria-hidden="true" /> : null}
        </div>
        <main id="sx-main" className="sx-main">
          <div className="sx-inner">
            {staff.profile && (!staff.profile.first_name || !staff.profile.last_name) ? <p className="sx-note"><Link href="/staff/profile">{t('staff.complete_name')}</Link></p> : null}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
