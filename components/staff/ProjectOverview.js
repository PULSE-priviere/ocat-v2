// Vue d'ensemble d'un projet (page d'arrivée) : infos principales, raccourcis en tuiles, avancement de la cohorte en bref.
// Données déjà chargées par la page (cohorte, équipe, besoins) : aucune requête de plus.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '../Icon';
import PageHeader from './PageHeader';
import { Dot } from './Popover';
import { useI18n } from '../../lib/i18n';
import { safeStr, safeNum } from '../../lib/safe';
import { fullName } from '../../lib/names';
import { countryName } from '../../lib/countries';
import { STAGES } from '../../lib/stage';
import { STAGE_TONE } from './StageBadge';

function Info({ icon, label, children }) {
  return (
    <div className="sx-info">
      <span className="sx-info-ic"><Icon name={icon} size={18} /></span>
      <div className="sx-info-txt"><div className="sx-eyebrow">{label}</div><div className="sx-info-v">{children}</div></div>
    </div>
  );
}

// Lien de suivi : https uniquement (aussi vérifié en base)
const safeUrl = u => (typeof u === 'string' && /^https:\/\/\S+$/.test(u) ? u : null);

function Tile({ href, onClick, icon, title, text, tour, external = false }) {
  const body = <><span className="sx-tile-ic"><Icon name={icon} size={18} /></span><span className="sx-tile-t">{title}</span><span className="sx-tile-d">{text}</span><span className="sx-tile-go" aria-hidden="true">→</span></>;
  return onClick
    ? <button type="button" className="sx-tile" onClick={onClick}>{body}</button>
    : external ? <a className="sx-tile" href={href} target="_blank" rel="noopener noreferrer">{body}</a>
    : <Link className="sx-tile" href={href} data-tour={tour}>{body}</Link>;
}

// Suivi-évaluation (viewer) : chiffres agrégés et lien de suivi, sans noms d'équipe ni recherche d'organisations
export default function ProjectOverview({ project, staff, cohort, members, needs, owner, viewer = false }) {
  const { t, lang } = useI18n();
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const rows = cohort.rows.filter(r => !r.empty);   // dossiers vides exclus des chiffres
  const n = rows.length;
  const submitted = rows.filter(r => r.current && r.current.status !== 'in_progress').length;
  const avg = n ? Math.round(rows.reduce((a, r) => a + r.completion, 0) / n) : 0;
  const scores = rows.map(r => safeNum(r.global)).filter(x => x !== null);
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const sessionsDone = rows.filter(r => ['to_validate', 'validated', 'shared'].includes(r.stage)).length;
  const noCoach = rows.filter(r => !r.subject.coach_id).length;
  const people = (role) => [...new Set(members.filter(m => m.role === role).map(m => fullName(m.profile)))];
  const owners = people('owner'), coaches = people('coach');
  const byStage = STAGES.map(s => ({ s, c: rows.filter(r => r.stage === s).length }));
  const maxStage = Math.max(1, ...byStage.map(x => x.c));
  const topNeeds = (needs?.agg || []).map(a => ({ label: a.need.label, c: a.subjects.length })).filter(x => x.c).sort((a, b) => b.c - a.c).slice(0, 4);
  const url = `${origin}/p/${project.public_slug}`;
  const base = `/staff?p=${project.id}&tab=`;
  const countries = (project.countries || []).map(c => countryName(c, lang));
  const fmt = x => x.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <>
      <PageHeader title={safeStr(project.name)} sub={[safeStr(project.cohort), safeStr(project.zone), countries.length > 3 ? `${countries.slice(0, 3).join(', ')} +${countries.length - 3}` : countries.join(', ')].filter(Boolean).join(' · ') || null}
        actions={project.public_active ? (
          <div className="sx-copy mono sx-headcopy">
            <input readOnly value={url} aria-label={t('project.public_link')} onFocus={e => e.target.select()} />
            <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }}>{copied ? t('common.copied') : t('common.copy')}</button>
          </div>
        ) : null} />

      <div className="sx-ov">
        <div className="sx-infogrid">
          <Info icon="link" label={t('project.public_link')}>{project.public_active ? <Dot tone="green">{t('ux.active')}</Dot> : <Dot>{t('ux.disabled')}</Dot>}</Info>
          <Info icon="users" label={t('staff.kpi_osc')}>{n}{noCoach && owner ? <span className="sx-info-s"> · {t('ux.ov_nocoach', { n: noCoach })}</span> : null}</Info>
          <Info icon="clipboard" label={t('staff.kpi_submitted')}>{submitted} / {n}<span className="sx-info-s"> · {avg} %</span></Info>
          <Info icon="check" label={t('ux.ov_sessions')}>{sessionsDone}{project.sessions_target ? <span className="sx-info-s"> / {project.sessions_target}</span> : null}</Info>
          {viewer ? null : <>
            <Info icon="shield" label={t('staff.owners')}><span className="sx-ellipsis" title={owners.join(', ')}>{owners.join(', ') || '—'}</span></Info>
            <Info icon="user" label={t('staff.coaches')}><span className="sx-ellipsis" title={coaches.join(', ')}>{coaches.length ? coaches.join(', ') : '—'}</span></Info>
          </>}
        </div>
        <div className="sx-tilegrid">
          <Tile href={`${base}cohort`} icon="users" title={t('ux.cta_cohort')} text={t('ux.cta_cohort_d')} tour="side-cohort" />
          {viewer ? null : <Tile onClick={() => window.dispatchEvent(new CustomEvent('ocat:search'))} icon="search" title={t('ux.cta_search')} text={t('ux.cta_search_d')} />}
          {owner || viewer ? <Tile href={`${base}analytics`} icon="chart" title={t('staff.tab_analytics')} text={t('ux.cta_analytics_d')} /> : null}
          <Tile href={`${base}needs`} icon="target" title={t('ux.cta_needs')} text={t('ux.cta_needs_d')} />
          {safeUrl(project.followup_url) ? <Tile href={safeUrl(project.followup_url)} external icon="link" title={t('followup.open')} text={t('followup.open_d')} /> : null}
          {owner ? <Tile href={`${base}sections`} icon="layers" title={t('ux.cta_questionnaire')} text={t('ux.cta_questionnaire_d')} /> : null}
          {owner ? <Tile href={`${base}team`} icon="user" title={t('ux.cta_team')} text={t('ux.cta_team_d')} /> : null}
          {owner ? <Tile href={`${base}settings`} icon="settings" title={t('staff.tab_settings')} text={t('ux.cta_settings_d')} /> : null}
        </div>
      </div>

      <div className="sx-statsrow">
        <div className="sx-bigstat"><b>{n}</b> {t('staff.kpi_osc').toLowerCase()}</div>
        <div className="sx-bigstat"><b>{avg} %</b> {t('ux.ov_completion')}</div>
        <div className="sx-bigstat"><b>{mean !== null ? fmt(mean) : '—'}</b> {t('ux.ov_mean')}</div>
      </div>
      <div className="sx-ovcards">
        <section className="card">
          <div className="sx-cardhead"><h2>{t('ux.ov_stages')}</h2><span className="grow" /><Link className="sx-link" href={`${base}cohort`}>{t('ux.see_all')}</Link></div>
          {n === 0 ? <p className="sx-help">{t(owner || viewer ? 'cohort.empty' : 'cohort.empty_coach')}</p> : (
            <div className="sx-bars">
              {byStage.map(({ s, c }) => (
                <div key={s} className="sx-barrow">
                  <span className="sx-barlbl"><Dot tone={STAGE_TONE[s]}>{t(`stage.${s}`)}</Dot></span>
                  <span className="sx-bartrack"><i data-tone={STAGE_TONE[s]} style={{ width: `${(c / maxStage) * 100}%` }} /></span>
                  <span className="sx-num">{c}</span>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <div className="sx-cardhead"><h2>{t('ux.ov_needs')}</h2><span className="grow" /><Link className="sx-link" href={`${base}needs`}>{t('ux.see_all')}</Link></div>
          {topNeeds.length === 0 ? <p className="sx-help">{t('ux.ov_no_needs')}</p> : (
            <div className="sx-bars">
              {topNeeds.map(x => (
                <div key={x.label} className="sx-barrow">
                  <span className="sx-barlbl sx-ellipsis" title={x.label}>{safeStr(x.label)}</span>
                  <span className="sx-bartrack"><i style={{ width: `${(x.c / Math.max(1, n)) * 100}%` }} /></span>
                  <span className="sx-num">{x.c}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
