// Plan d'accompagnement : lecture seule. Tout se saisit dans la page Séance (lien « Modifier » par ligne).
// Ici : statut du plan (Brouillon, Validé, Partagé) et exports PDF / Word.
import { useEffect, useRef, useState } from 'react';
import { useI18n, pick } from '../../lib/i18n';
import { sb, staffApi } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { planRows, formatDue } from '../../lib/plan';
import { timelineSvg } from '../../lib/planCharts';
import Icon from '../Icon';

const filled = v => !!String(v || '').trim();

export default function PlanEditor({ assessment, bank, answers, onStatus }) {
  const { t, lang } = useI18n();
  const [plan, setPlan] = useState(null);   // { status, items: [{ questionId, due, kept }] }
  const [state, setState] = useState('');
  const [docLang, setDocLang] = useState(lang === 'en' ? 'en' : 'fr');   // langue du document exporté, indépendante de la langue de l'écran
  const timer = useRef(null);

  useEffect(() => {
    sb().from('action_plans').select('items, status').eq('assessment_id', assessment.id).maybeSingle()
      .then(({ data }) => { setPlan({ status: data?.status || 'draft', items: Array.isArray(data?.items) ? data.items : [] }); onStatus?.(data?.status || null); });
  }, [assessment.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Seul le statut s'écrit ici ; les lignes restent celles de la séance
  const setStatus = status => {
    setPlan(p => ({ ...p, status })); setState('saving'); onStatus?.(status);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { error } = await sb().from('action_plans').upsert({ assessment_id: assessment.id, items: plan.items, status }, { onConflict: 'assessment_id' });
      setState(error ? 'error' : 'saved');
      if (!error && (status === 'validated' || status === 'shared')) staffApi('sync_assessment', { assessmentId: assessment.id }).catch(() => {});   // plan validé ou partagé : envoyé à Airtable
    }, 300);
  };
  if (!plan) return <p className="muted">{t('common.loading')}</p>;

  const edit = q => `/staff/session/${assessment.id}?q=${encodeURIComponent(q.code || q.id)}`;
  const all = planRows(bank.questions, answers, plan.items).filter(r => r.kept);
  const rows = all.filter(r => filled(r.a.coach_action));
  const noAction = all.filter(r => !filled(r.a.coach_action));
  const numbered = rows.map((r, i) => ({ ...r, n: i + 1 }));
  const lineText = r => String(r.a.coach_action || '').split('\n')[0].trim() || pick(r.q, 'text', lang);
  const cal = timelineSvg({ rows: numbered.map(r => ({ n: r.n, label: lineText(r), due: r.due })), today: new Date(), lang, labels: { today: t('planx.today') }, responsive: true });
  const noDue = rows.filter(r => !r.due).length;
  const noOwner = rows.filter(r => !filled(r.a.coach_owner)).length;
  const sessionHref = `/staff/session/${assessment.id}`;

  return (
    <>
      <div className="sx-tools" role="group" aria-label={t('plan.export_title')}>
        <label className="sx-toolfield">{t('plan.status')}
          <select value={plan.status} onChange={e => setStatus(e.target.value)}>
            {['draft', 'validated', 'shared'].map(s => <option key={s} value={s}>{t(`plan.status_${s}`)}</option>)}
          </select>
        </label>
        {state ? <span className="sx-help">{t(`save.${state}`)}</span> : null}
        <span className="grow" />
        <label className="sx-toolfield">{t('plan.doc_lang')}
          <select value={docLang} onChange={e => setDocLang(e.target.value)}>
            <option value="fr">{t('plan.lang_fr')}</option><option value="en">{t('plan.lang_en')}</option>
          </select>
        </label>
        <a className="btn" href={`/staff/plan/${assessment.id}?lang=${docLang}&format=pdf`} target="_blank" rel="noreferrer" data-tour="plan-pdf" title={t('plan.dl_pdf')} aria-label={t('plan.dl_pdf')}><Icon name="download" size={15} />PDF</a>
        <a className="btn" href={`/staff/plan/${assessment.id}?lang=${docLang}&format=docx`} target="_blank" rel="noreferrer" data-tour="plan-word" title={t('plan.dl_word')} aria-label={t('plan.dl_word')}><Icon name="download" size={15} />Word</a>
      </div>

      {plan.status === 'draft' && rows.length && (noDue || noOwner) ? (
        <p className="sx-help sx-warnline">
          {[noDue ? t('plan.warn_no_due', { n: noDue }) : '', noOwner ? t('plan.warn_no_owner', { n: noOwner }) : ''].filter(Boolean).join(', ')} · <a className="sx-link" href={sessionHref}>{t('plan.complete_in_session')}</a>
        </p>
      ) : null}

      {rows.length ? (
        <section className="card pcal">
          <h2>{t('planx.calendar_title')}</h2>
          {cal.svg ? <div dangerouslySetInnerHTML={{ __html: cal.svg }} /> : <p className="sx-help">{t('planx.no_dates')}</p>}
          <p className="sx-help">{cal.svg && noDue ? t('planx.undated', { n: noDue }) : t('planx.cal_hint')}</p>
        </section>
      ) : null}

      {rows.length === 0 ? (
        <p className="empty-inline">{t('plan.empty')}<a className="btn small" href={sessionHref}>{t('plan.edit_in_session')}</a></p>
      ) : (
        <div className="card flush"><div className="scroll"><table className="table plantable">
          <thead><tr><th>#</th><th>{t('plan.question')}</th><th>{t('plan.action')}</th><th>{t('plan.owner')}</th><th>{t('plan.due')}</th><th /></tr></thead>
          <tbody>
            {numbered.map(({ q, a, dueRaw, n }) => (
              <tr key={q.id}>
                <td><span className="numbadge">{n}</span></td>
                <td>{q.code ? <span className="q-code">{q.code}</span> : null}{pick(q, 'text', lang)}</td>
                <td>{safeStr(a.coach_action)}</td>
                <td>{safeStr(a.coach_owner) || <span className="muted">—</span>}</td>
                <td>{formatDue(dueRaw, lang) || <span className="muted">—</span>}</td>
                <td><a className="link small" href={edit(q)}>{t('plan.edit')}</a></td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      )}

      {noAction.length ? (
        <details className="more">
          <summary>{t('plan.no_action', { n: noAction.length })}</summary>
          <ul className="plain">
            {noAction.map(({ q }) => (
              <li key={q.id}>{q.code ? <span className="q-code">{q.code}</span> : null}{pick(q, 'text', lang)} · <a className="link small" href={edit(q)}>{t('plan.edit')}</a></li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
