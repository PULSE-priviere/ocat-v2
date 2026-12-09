// Tableau de bord « Tous les projets » : chiffres clés et une carte simple par projet (zone, owners, coachs, chiffres)
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';
import { sb, fetchAll, fetchIn } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { fullName } from '../../lib/names';
import { projectColor } from '../../lib/projectColor';
import SearchBox from '../SearchBox';
import { matches } from '../../lib/search';
import { contactName } from '../../lib/names';
import { countryName } from '../../lib/countries';

// Recherche d'une organisation dans tous les projets accessibles (chargée à la première saisie)
function OrgSearch({ projects, staff }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(null);
  useEffect(() => {
    if (!q.trim() || all) return undefined;
    let alive = true;
    fetchAll(() => sb().from('subjects').select('id, name, email, contact_first_name, contact_last_name, country, project_id').order('name'))
      .then(r => alive && setAll(r)).catch(() => alive && setAll([]));
    return () => { alive = false; };
  }, [q, all]);
  const byProject = Object.fromEntries(projects.map(p => [p.id, p]));
  const res = q.trim() && all ? all.filter(s => byProject[s.project_id] && matches(q, [s.name, s.email, contactName(s), countryName(s.country, lang), byProject[s.project_id].name])) : [];
  return (
    <section className="orgsearch">
      <SearchBox value={q} onChange={setQ} placeholder={t('search.global')} />
      {q.trim() ? (
        <div className="orgsearch-res">
          {!all ? <p className="muted small">{t('common.loading')}</p> : res.length === 0 ? <p className="muted small">{t('search.no_result')}</p> : (
            <>
              {res.slice(0, 8).map(s => (
                <Link key={s.id} className="searchres" href={`/staff/subject/${s.id}`}>
                  <span className="sq" style={{ background: projectColor(staff.projects, s.project_id) }} />
                  <span className="sr-main"><b>{safeStr(s.name)}</b><span className="muted small">{[contactName(s), countryName(s.country, lang)].filter(Boolean).join(' · ')}</span></span>
                  <span className="muted small">{safeStr(byProject[s.project_id].name)}</span>
                  <Icon name="arrow" size={15} />
                </Link>
              ))}
              {res.length > 8 ? <p className="muted small">{t('search.more', { n: res.length - 8 })}</p> : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default function ProjectsHome({ staff, projects }) {
  const { t, lang } = useI18n();
  const [stats, setStats] = useState(null);
  const key = projects.map(p => p.id).join(',');
  useEffect(() => {
    let alive = true;
    (async () => {
      const ids = projects.map(p => p.id);
      const st = Object.fromEntries(ids.map(id => [id, { osc: 0, submitted: 0, nocoach: 0, owners: [], coaches: [] }]));
      if (ids.length) {
        const subs = await fetchAll(() => sb().from('subjects').select('id, project_id, coach_id').in('project_id', ids));
        const ass = subs.length ? await fetchIn(c => sb().from('assessments').select('subject_id, status').in('subject_id', c), subs.map(s => s.id)) : [];
        const { data: mems } = await sb().from('memberships').select('project_id, role, profile:profiles(first_name, last_name, name, email)').in('project_id', ids);
        const proj = Object.fromEntries(subs.map(s => [s.id, s.project_id]));
        subs.forEach(s => { st[s.project_id].osc++; if (!s.coach_id) st[s.project_id].nocoach++; });
        ass.forEach(a => { if (a.status !== 'in_progress' && st[proj[a.subject_id]]) st[proj[a.subject_id]].submitted++; });
        (mems || []).forEach(m => { const x = st[m.project_id]; if (x) (m.role === 'owner' ? x.owners : x.coaches).push(fullName(m.profile)); });
      }
      if (alive) setStats(st);
    })().catch(() => alive && setStats({}));
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const sum = k => Object.values(stats || {}).reduce((a, s) => a + (s[k] || 0), 0);
  const role = p => (staff.profile.is_admin ? t('role.admin') : (staff.roles[p.id] || []).slice().sort().reverse().map(r => t(`role.${r}`)).join(' · '));
  const names = list => (list && list.length ? list.join(', ') : '—');
  const cn = p => { const l = (p.countries || []).map(c => countryName(c, lang)); return l.length > 3 ? `${l.slice(0, 3).join(', ')} +${l.length - 3}` : l.join(', '); };
  return (
    <>
      <section className="hero2">
        <div>
          <p className="eyebrow">{t('staff.hero_eyebrow')}</p>
          <h1 className="display">{t('staff.hero_title')}<br /><span className="accent">{t('staff.hero_accent')}</span></h1>
        </div>
        <div className="hero2-side">
          <p className="lead">{t('staff.hero_text')}</p>
          {staff.profile.is_admin ? <Link className="btn primary" href="/staff?tab=admin"><Icon name="plus" />{t('staff.new_project')}</Link> : null}
        </div>
      </section>
      <OrgSearch projects={projects} staff={staff} />
      <div className="kpis">
        <div className="kpi grad"><span className="v">{projects.length}</span><span className="l">{t('staff.kpi_projects')}</span></div>
        <div className="kpi"><span className="v">{stats ? sum('osc') : '…'}</span><span className="l">{t('staff.kpi_osc')}</span></div>
        <div className="kpi"><span className="v">{stats ? sum('submitted') : '…'}</span><span className="l">{t('staff.kpi_submitted')}</span></div>
        <div className="kpi"><span className="v">{stats ? sum('nocoach') : '…'}</span><span className="l">{t('staff.kpi_nocoach')}</span></div>
      </div>
      {projects.length === 0 ? <p className="empty-inline">{t('staff.no_project')}</p> : (
        <div className="projgrid">
          {projects.map(p => {
            const s = stats?.[p.id] || { osc: 0, submitted: 0, owners: [], coaches: [] };
            return (
              <Link key={p.id} href={`/staff?p=${p.id}&tab=cohort`} className="projcard" data-tour={/d[ée]mo/i.test(p.name || "") ? "demo-project" : "project-card"}>
                <div className="pc-head">
                  <span className="sq lg" style={{ background: projectColor(staff.projects, p.id) }} />
                  <div>
                    <h3>{safeStr(p.name)}</h3>
                    <p className="muted small">{safeStr(p.cohort) || '—'}{p.archived ? ` · ${t('admin.archived')}` : ''}</p>
                  </div>
                </div>
                <dl className="pc-meta">
                  <dt>{t('staff.zone')}</dt><dd>{safeStr(p.zone) || '—'}</dd>
                  <dt>{t('staff.countries')}</dt><dd>{cn(p) || '—'}</dd>
                  <dt>{t('staff.owners')}</dt><dd>{stats ? names(s.owners) : '…'}</dd>
                  <dt>{t('staff.coaches')}</dt><dd>{stats ? names(s.coaches) : '…'}</dd>
                </dl>
                <div className="projcard-stats">
                  <span><b>{s.osc}</b> {t('staff.kpi_osc')}</span>
                  <span><b>{s.submitted}</b> {t('staff.kpi_submitted_short')}</span>
                </div>
                <div className="projcard-foot"><span className="pill">{role(p)}</span><span className="projcard-open">{t('staff.open')} <Icon name="arrow" size={15} /></span></div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
