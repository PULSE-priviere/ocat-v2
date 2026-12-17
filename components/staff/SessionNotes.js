// Colonne centrale : une question à la fois. Quatre champs structurés avec libellés H2 « façon Notion ».
// Les champs texte s'enregistrent 700 ms après la dernière frappe ;
// l'échéance est stockée dans action_plans.items[i].due, les autres dans answers.coach_*.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n, pick } from '../../lib/i18n';
import DuePicker from './DuePicker';
import AutoTextarea from '../AutoTextarea';

const BLANK = { coach_notes: '', coach_action: '', coach_owner: '', due: '' };

export default function SessionNotes({ question, answer, section, due, onSaveAnswer, onToggleSupport, onSaveDue, onPrev, onNext, hasPrev, hasNext, position, total }) {
  const { t, lang } = useI18n();
  const timers = useRef({});
  const latest = useRef(BLANK);

  const initial = useMemo(() => ({
    coach_notes: String(answer?.coach_notes || ''),
    coach_action: String(answer?.coach_action || ''),
    coach_owner: String(answer?.coach_owner || ''),
    due: String(due || ''),
  }), [answer, due]);

  const [f, setF] = useState(initial);
  const [state, setState] = useState('saved');

  useEffect(() => { setF(initial); latest.current = initial; setState('saved'); return () => Object.values(timers.current).forEach(clearTimeout); }, [question?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const schedule = (key, value) => {
    setF(prev => ({ ...prev, [key]: value }));
    setState('saving');
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(async () => {
      if (key === 'due') await onSaveDue(value || '');
      else await onSaveAnswer({ [key]: value.trim() || null });
      latest.current = { ...latest.current, [key]: value };
      setState('saved');
    }, 700);
  };

  // Flush à la fermeture
  useEffect(() => {
    const flush = () => {
      ['coach_notes', 'coach_action', 'coach_owner'].forEach(k => { if (f[k] !== (latest.current[k] || '')) onSaveAnswer({ [k]: f[k].trim() || null }); });
      if (f.due !== (latest.current.due || '')) onSaveDue(f.due || '');
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('beforeunload', flush); window.removeEventListener('pagehide', flush); };
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sur téléphone, la réponse de l'organisation est repliée (une ligne de résumé) pour laisser la place aux notes
  const [answerOpen, setAnswerOpen] = useState(true);
  useEffect(() => { setAnswerOpen(!window.matchMedia('(max-width: 760px)').matches); }, [question?.id]);

  const onKey = e => {
    if (!(e.metaKey || e.ctrlKey)) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); if (hasNext) onNext(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (hasPrev) onPrev(); }
  };

  if (!question) {
    return (
      <section className="sess-stage sess-stage-empty">
        <div className="sess-stage-hero">
          <h2>{t('session.v1.welcome_title')}</h2>
          <p className="muted">{t('session.v1.welcome_hint')}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="sess-stage">
      <div className="sess-stage-paper" onKeyDown={onKey}>
        <div className="sess-stage-crumb">
          {section ? <span>{section.idx}. {pick(section, 'name', lang)}</span> : null}
          {question.code ? <><span className="sep">·</span><span className="q-code">{question.code}</span></> : null}
          <span className="grow" />
          <span className="muted small">{t('session.v1.question_position', { n: position, total })}</span>
        </div>
        <h1 className="sess-stage-title">{pick(question, 'text', lang)}</h1>
        <div className="sess-stage-flags">
          <label className="check flag"><input type="checkbox" checked={!!answer?.support} onChange={e => onToggleSupport(e.target.checked)} /><span>{t('session.needs_flag')}</span></label>
        </div>

        {question.format === 'scale' || question.format === 'yesno' ? (<details className="sess-answer" open={answerOpen} onToggle={e => setAnswerOpen(e.currentTarget.open)}>
          <summary className="sess-h2">
            {t('session.v1.h_answer')}
            {answer?.code ? <span className="sess-answer-val">{t(`answer.short_${answer.code}`)}</span> : null}
          </summary>
          <div className="opts compact">
            {(question.format === 'yesno' ? ['yes', 'no'] : ['NA', '1', '2', '3']).map(c => (
              <button key={c} type="button" className={`opt ${answer?.code === c ? 'on' : ''}`} aria-pressed={answer?.code === c}
                onClick={() => answer?.code !== c && onSaveAnswer({ code: c })}>{t(`answer.short_${c}`)}</button>
            ))}
            {answer?.edited_by_coach ? <span className="pill grey">{t('session.edited')}</span> : null}
          </div>
          <p className="muted small">{t('session.v1.answer_hint')}</p>
        </details>) : null}

        <h2 className="sess-h2">{t('session.v1.h_notes')}</h2>
        <AutoTextarea className="sess-field" placeholder={t('session.v1.ph_notes')}
          value={f.coach_notes} onChange={v => schedule('coach_notes', v)} />

        <h2 className="sess-h2">{t('session.v1.h_action')}</h2>
        <AutoTextarea className="sess-field" placeholder={t('session.v1.ph_action')}
          value={f.coach_action} onChange={v => schedule('coach_action', v)} />

        <h2 className="sess-h2">{t('session.v1.h_owner')}</h2>
        <input className="sess-field" placeholder={t('session.v1.ph_owner')}
          value={f.coach_owner} onChange={e => schedule('coach_owner', e.target.value)} />

        <h2 className="sess-h2">{t('session.v1.h_due')}</h2>
        <DuePicker value={f.due} onChange={v => schedule('due', v)} />
      </div>

      <footer className="sess-stage-foot">
        <span className={`sess-save ${state}`}>{state === 'saving' ? t('session.v1.saving') : t('session.v1.saved')}</span>
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={onPrev} disabled={!hasPrev}>← {t('session.v1.prev')}</button>
        <button type="button" className="btn primary" onClick={onNext} disabled={!hasNext}>{t('session.v1.next')} →</button>
      </footer>
    </section>
  );
}
