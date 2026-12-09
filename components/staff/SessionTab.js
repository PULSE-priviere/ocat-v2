// Onglet « Session d'accompagnement » : tableau de bord de la séance.
// Toute la saisie (notes, action, responsable, échéance, lignes du plan) se fait dans la page Séance.
import { useEffect, useState } from 'react';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';
import { sb } from '../../lib/supabase';
import { effectiveSession } from '../../lib/stage';

const filled = v => !!String(v || '').trim();

export default function SessionTab({ hasWork, onUpdate, bank, answers, assessment, goPlan }) {
  const { t } = useI18n();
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
      <section className="sessionbar">
        <div className="sessionbar-text"><b>{t('sess.title')}</b><p>{t('sess.hint')}</p></div>
        <label>{t('sess.status')}
          <select value={sessionValue} onChange={e => onUpdate({ session_status: e.target.value }).catch(() => {})}>
            {['to_plan', 'planned', 'in_progress', 'done'].map(k => <option key={k} value={k}>{t(`sess.${k}`)}</option>)}
          </select>
        </label>
        <label>{t('sess.date')}
          <input type="date" value={assessment.session_date || ''} onChange={e => onUpdate({ session_date: e.target.value || null }).catch(() => {})} />
        </label>
        {assessment.administration_mode !== undefined ? (
          <label>{t('sess.mode')}
            <select value={assessment.administration_mode || 'self'} onChange={e => onUpdate({ administration_mode: e.target.value }).catch(() => {})} title={t('sess.mode_hint')}>
              {['self', 'guided'].map(k => <option key={k} value={k}>{t(`analytics.mode_${k}`)}</option>)}
            </select>
          </label>
        ) : null}
      </section>
      <section className="card sessdash-summary">
        <p>{t('session.summary', { n: nTreated, m: withAction.length, d: nDue })}</p>
        <span className="grow" />
        <button type="button" className="link small" onClick={goPlan}>{t('session.see_plan')}</button>
        <a className="btn primary" href={`/staff/session/${assessment.id}`}>{t(resume ? 'session.resume_session' : 'session.v1.open_session')}</a>
      </section>
      <details className="how">
        <summary><Icon name="bulb" />{t('session.help_title')}</summary>
        <p className="muted small">{t('session.help')}</p>
      </details>
    </div>
  );
}
