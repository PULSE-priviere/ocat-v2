// Journal du projet en phrases lisibles : les dernières entrées (Réglages) ou la liste complète, paginée (« Tout voir »)
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '../../lib/i18n';
import { sb, fetchIn } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { journalIndex, describe, isShown } from '../../lib/journalText';
import PageHeader from './PageHeader';

const PAGE = 50;

// Phrase : {org} en gras, le reste en texte courant
function Sentence({ who, text, org }) {
  const parts = text.split('\u0000');
  return <><b>{safeStr(who)}</b> {parts[0]}{parts.length > 1 ? <><b>{safeStr(org)}</b>{parts[1]}</> : null}</>;
}

function useLookups(project, cohort) {
  const [lk, setLk] = useState(null);
  useEffect(() => {
    let alive = true;
    const ids = cohort.rows.flatMap(r => r.assessments.map(a => a.id));
    const get = table => (ids.length ? fetchIn(c => sb().from(table).select('id, assessment_id').in('assessment_id', c), ids).catch(() => []) : Promise.resolve([]));
    Promise.all([get('action_plans'), get('coaching_sessions'), get('need_status'),
      sb().from('memberships').select('user_id, profile:profiles(name, first_name, last_name, email)').eq('project_id', project.id)])
      .then(([plans, sessions, needStatus, mem]) => alive && setLk({ plans, sessions, needStatus, members: mem?.data || [] }))
      .catch(() => alive && setLk({}));
    return () => { alive = false; };
  }, [project.id, cohort]);
  return lk;
}

export function JournalList({ rows, project, cohort, lookups }) {
  const { t, lang } = useI18n();
  const ix = journalIndex({ cohort, ...(lookups || {}) });
  const today = new Date().toDateString();
  const when = at => {
    const d = new Date(at);
    const hm = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === today ? `${t('ux.today')}, ${hm}` : `${d.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' })}, ${hm}`;
  };
  return (
    <ul className="sx-journal">
      {rows.map(r => {
        const d = describe(r, ix, t, lang);
        const text = t(`jr.${d.key}`, { ...d.vars, org: '\u0000' });
        return <li key={r.id}><time dateTime={r.at}>{when(r.at)}</time><span><Sentence who={d.who} text={text} org={d.vars.org} /></span></li>;
      })}
    </ul>
  );
}

// Les n dernières entrées (carte Journal des Réglages)
export function JournalLatest({ project, cohort, n = 5 }) {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const lookups = useLookups(project, cohort);
  useEffect(() => {
    sb().from('audit_log').select('*').eq('project_id', project.id).order('at', { ascending: false }).limit(n * 4)
      .then(({ data }) => setRows((data || []).filter(isShown).slice(0, n)));
  }, [project.id, n]);
  if (!rows || !lookups) return <p className="sx-help">{t('common.loading')}</p>;
  if (!rows.length) return <p className="sx-help">{t('journal.empty')}</p>;
  return <JournalList rows={rows} project={project} cohort={cohort} lookups={lookups} />;
}

// Liste complète, paginée
export default function JournalAll({ project, cohort }) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const lookups = useLookups(project, cohort);
  useEffect(() => {
    setRows(null);
    sb().from('audit_log').select('*').eq('project_id', project.id).order('at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE)
      .then(({ data }) => { const list = data || []; setMore(list.length > PAGE); setRows(list.slice(0, PAGE).filter(isShown)); });
  }, [project.id, page]);
  return (
    <>
      <PageHeader title={t('journal.title')} sub={t('ux.journal_sub')}
        actions={<Link className="btn" href={`/staff?p=${project.id}&tab=settings`}>← {t('ux.back_settings')}</Link>} />
      <section className="card">
        {!rows || !lookups ? <p className="sx-help">{t('common.loading')}</p> : rows.length === 0 ? <p className="sx-help">{t('journal.empty')}</p>
          : <JournalList rows={rows} project={project} cohort={cohort} lookups={lookups} />}
        <div className="sx-pager">
          <button type="button" className="btn small" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← {t('ux.prev')}</button>
          <span className="sx-help">{t('ux.page', { n: page + 1 })}</span>
          <button type="button" className="btn small" disabled={!more} onClick={() => setPage(p => p + 1)}>{t('ux.next')} →</button>
        </div>
      </section>
    </>
  );
}
