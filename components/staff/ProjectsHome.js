// Tableau de bord « Tous les projets » : chiffres clés et une carte simple par projet (zone, owners, coachs, chiffres)
import Loader from './Loader';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from './PageHeader';
import { useI18n } from '../../lib/i18n';
import { sb, fetchAll, fetchIn } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { fullName } from '../../lib/names';
import { projectColor } from '../../lib/projectColor';
import SearchBox from '../SearchBox';
import { matches } from '../../lib/search';
import { countryName } from '../../lib/countries';

export default function ProjectsHome({ staff, projects }) {
  const { t, lang } = useI18n();
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState('');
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
  // Badge de rôle : seulement si l'utilisateur n'est pas administrateur (sinon il a le même rôle partout)
  const role = p => (staff.profile.is_admin ? '' : (staff.roles[p.id] || []).slice().sort().reverse().map(r => t(`role.${r}`)).join(' · '));
  const names = list => (list && list.length ? list.join(', ') : '—');
  const cn = p => { const l = (p.countries || []).map(c => countryName(c, lang)); return l.length > 3 ? `${l.slice(0, 3).join(', ')} +${l.length - 3}` : l.join(', '); };
  const shown = projects.filter(p => matches(q, [p.name, p.cohort, p.zone, cn(p)]));
  return (
    <>
      <PageHeader title={t('staff.all_projects')}
        sub={stats ? t('ux.projects_sub', { p: projects.length, n: sum('osc'), s: sum('submitted'), c: sum('nocoach') }) : <Loader inline />}
        actions={<>
          <SearchBox value={q} onChange={setQ} placeholder={t('ux.search_project')} />
          {staff.profile.is_admin ? <Link className="btn primary" href="/staff?tab=admin">+ {t('staff.new_project')}</Link> : null}
        </>} />
      {projects.length === 0 ? <p className="empty-inline">{t('staff.no_project')}</p> : shown.length === 0 ? <p className="empty-inline">{t('search.no_result')}</p> : (
        <div className="sx-projgrid">
          {shown.map(p => {
            const s = stats?.[p.id] || { osc: 0, submitted: 0, owners: [], coaches: [] };
            const r = role(p);
            return (
              <Link key={p.id} href={`/staff?p=${p.id}&tab=overview`} className="sx-projcard" data-tour={/d[ée]mo/i.test(p.name || "") ? "demo-project" : "project-card"}>
                <div className="sx-projcard-head">
                  <span className="sq" style={{ background: projectColor(staff.projects, p.id) }} />
                  <h3>{safeStr(p.name)}</h3>
                  {r ? <span className="sx-badge">{r}</span> : null}
                </div>
                <p className="sx-help">{[safeStr(p.cohort), safeStr(p.zone), cn(p)].filter(Boolean).join(' · ') || '—'}{p.archived ? ` · ${t('admin.archived')}` : ''}</p>
                <p className="sx-projcard-stats"><b>{s.osc}</b> {t('staff.kpi_osc').toLowerCase()} · <b>{s.submitted}</b> {t('staff.kpi_submitted_short')}</p>
                <p className="sx-help sx-ellipsis">{t('staff.owners')} : {stats ? names(s.owners) : '…'}</p>
                <p className="sx-help sx-ellipsis">{t('staff.coaches')} : {stats ? names(s.coaches) : '…'}</p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
