// Bandeau « Prochaine étape » de la fiche : dépend de l'étape d'accompagnement.
// Pour les étapes de session, il porte la date et le statut de la séance (anciennement dans l'onglet Session).
import { useEffect, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { sb } from '../../lib/supabase';
import { effectiveSession } from '../../lib/stage';

const filled = v => !!String(v || '').trim();

export function useSessionStats(assessment, bank, answers) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!assessment) return;
    sb().from('action_plans').select('items').eq('assessment_id', assessment.id).maybeSingle()
      .then(({ data }) => setItems(Array.isArray(data?.items) ? data.items : []));
  }, [assessment?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const dueOf = Object.fromEntries(items.filter(i => i && i.questionId).map(i => [i.questionId, i]));
  const qs = bank.questions;
  const n = qs.filter(q => filled(answers[q.id]?.coach_notes) || filled(answers[q.id]?.coach_action)).length;
  const withAction = qs.filter(q => filled(answers[q.id]?.coach_action));
  return { n, m: withAction.length, d: withAction.filter(q => filled(dueOf[q.id]?.due)).length };
}

export default function NextStep({ stage, assessment, bank, answers, hasWork, onUpdate, goTab, completion, sessionOnly = false }) {
  const { t } = useI18n();
  const stats = useSessionStats(assessment, bank, answers);
  const sessionValue = effectiveSession(assessment, hasWork);
  const sessionStage = sessionOnly || ['to_plan', 'planned', 'in_progress'].includes(stage);
  const sessionHref = `/staff/session/${assessment.id}`;

  let title, sub, action;
  if (sessionStage) {
    const resume = sessionValue === 'in_progress';
    title = t(sessionValue === 'done' ? 'ux.next_session_done' : resume ? 'stage.next_in_progress' : sessionValue === 'planned' ? 'stage.next_planned' : 'ux.next_plan_session');
    sub = t('session.summary', { n: stats.n, m: stats.m, d: stats.d });
    action = <a className="btn primary" href={sessionHref}>{t(resume ? 'session.resume_session' : 'session.v1.open_session')} →</a>;
  } else if (stage === 'questionnaire') {
    title = t('stage.next_questionnaire');
    sub = t('ux.next_questionnaire_sub', { c: completion });
    action = <button type="button" className="btn" onClick={() => goTab('settings')}>{t('ux.next_send_link')}</button>;
  } else if (stage === 'to_validate') {
    title = t('stage.next_to_validate');
    sub = t('session.summary', { n: stats.n, m: stats.m, d: stats.d });
    action = <button type="button" className="btn primary" onClick={() => goTab('plan')}>{t('ux.open_plan')} →</button>;
  } else if (stage === 'validated') {
    title = t('stage.next_validated');
    sub = t('ux.next_validated_sub');
    action = <button type="button" className="btn primary" onClick={() => goTab('share')}>{t('ux.go_share')} →</button>;
  } else {
    title = t('ux.next_shared');
    sub = t('ux.next_shared_sub');
    action = <button type="button" className="btn" onClick={() => goTab('plan')}>{t('ux.open_plan')}</button>;
  }

  return (
    <section className="sx-next">
      <div className="sx-next-main">
        <div className="sx-eyebrow">{t('ux.next_step')}</div>
        <div className="sx-next-title">{title}</div>
        <div className="sx-help">{sub}</div>
      </div>
      {sessionStage ? (
        <>
          <label className="sx-next-field">{t('sess.date')}
            <input type="date" value={assessment.session_date || ''} onChange={e => onUpdate({ session_date: e.target.value || null }).catch(() => {})} />
          </label>
          <label className="sx-next-field">{t('ux.session_status')}
            <select value={sessionValue} onChange={e => onUpdate({ session_status: e.target.value }).catch(() => {})}>
              {['to_plan', 'planned', 'in_progress', 'done'].map(k => <option key={k} value={k}>{t(`sess.${k}`)}</option>)}
            </select>
          </label>
        </>
      ) : null}
      <div className="sx-next-act">{action}</div>
    </section>
  );
}
