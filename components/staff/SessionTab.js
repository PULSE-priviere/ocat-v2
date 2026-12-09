// Onglet « Session d'accompagnement » : tableau de bord de la séance.
// Toute la saisie (notes, action, responsable, échéance, lignes du plan) se fait dans la page Séance.
import { useEffect, useState } from 'react';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';
import { sb } from '../../lib/supabase';
import { effectiveSession } from '../../lib/stage';
import { fmtDate } from '../../lib/planData';

const filled = v => !!String(v || '').trim();

export default function SessionTab({ hasWork, onUpdate, bank, answers, assessment, goPlan }) {
  const { t, lang } = useI18n();
  const [items, setItems] = useState([]);
  useEffect(() => {
    sb().from('action_plans').select('items').eq('assessment_id', assessment.id).maybeSingle()
      .then(({ data }) => setItems(Array.isArray(data?.items) ? data.items : []));
  }, [assessment.id]);

  const dueOf = Object.fromEntries(items.filter(i => i && i.questionId).map(i => [i.questionId, i]));
  const qs = bank.questions;
  const nTreated = qs.filter(q => filled(answers[q.id]?.coach_notes) || filled(answers[q.id]?.coach_action)).length;
  const withAction = qs.filter(q => filled(answers[q.id]?.coach_action));
  const nDue = withAction.filter(q => filled(dueOf[q.id]?.due)).length;

  const sessionValue = effectiveSession(assessment, hasWork);
  const resume = sessionValue === 'in_progress';
  return (
    <div className="sessdash">
      <section className="sesshero">
        <p className="sesshero-eyebrow">{t(`sess.${sessionValue}`)}{assessment.session_date ? ` · ${fmtDate(assessment.session_date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>
        <h2 className="sesshero-title">{t('session.v1.title')}</h2>
        <p className="sesshero-stats">{t('session.summary', { n: nTreated, m: withAction.length, d: nDue })}</p>
        <a className="btn primary sesshero-btn" href={`/staff/session/${assessment.id}`}>{t(resume ? 'session.resume_session' : 'session.v1.open_session')} →</a>
        <button type="button" className="link small" onClick={goPlan}>{t('session.see_plan')}</button>
      </section>
      <section className="sessionbar compact">
        <label>{t('sess.status')}
          <select value={sessionValue} onChange={e => onUpdate({ session_status: e.target.value }).catch(() => {})}>
            {['to_plan', 'planned', 'in_progress', 'done'].map(k => <option key={k} value={k}>{t(`sess.${k}`)}</option>)}
          </select>
        </label>
        <label>{t('sess.date')}
          <input type="date" value={assessment.session_date || ''} onChange={e => onUpdate({ session_date: e.target.value || null }).catch(() => {})} />
        </label>
      </section>
      <details className="how">
        <summary><Icon name="bulb" />{t('session.help_title')}</summary>
        <p className="muted small">{t('session.help')}</p>
      </details>
    </div>
  );
}
