// Paramètres de l'OSC : lien personnel, clôture, partage, nouvelle évaluation
import { useEffect, useState } from 'react';
import { FacilitatorSelect, useFacilitators } from './Facilitators';
import LinkBox from '../LinkBox';
import { useI18n } from '../../lib/i18n';
import { EVAL_ORDER } from '../../lib/scoring';

export default function SettingsTab({ assessment, link, onAction, onUpdate, onCreateAssessment, subject, owner, onSubjectUpdate }) {
  const { t } = useI18n();
  const [type, setType] = useState('followup');
  const st = assessment?.status;
  return (
    <div className="settings sx-stack">
      {assessment ? (
        <>
          <section className="card">
            <h2>{t('settings.link_title')}</h2>
            <p className="muted small">{t('settings.link_desc')}</p>
            <div className="toolbar wrap">
              <button className="btn info" onClick={() => onAction('link', { assessmentId: assessment.id })}>{t('subject.new_link')}</button>
              <button className="btn info" onClick={() => onAction('link', { assessmentId: assessment.id, send: true })}>{t('subject.send_link')}</button>
              <button className="btn danger" onClick={() => window.confirm(t('subject.revoke_confirm')) && onAction('revoke_link', { assessmentId: assessment.id })}>{t('subject.revoke_link')}</button>
            </div>
            {link ? <LinkBox url={link} /> : null}
          </section>
          <section className="card">
            <h2>{t('settings.session_title')}</h2>
            <p className="muted small">{t('settings.session_desc')}</p>
            {st === 'locked'
              ? <button className="btn ok" onClick={() => onUpdate({ status: assessment.submitted_at ? 'submitted' : 'in_progress', locked_at: null })}>{t('subject.unlock')}</button>
              : <button className="btn warn" onClick={() => window.confirm(t('subject.lock_confirm')) && onUpdate({ status: 'locked', locked_at: new Date().toISOString() })}>{t('subject.lock')}</button>}
          </section>
        </>
      ) : <p className="empty-inline">{t('subject.no_assessment')}</p>}
      {subject && 'facilitator' in subject ? <Facilitator subject={subject} onSave={onSubjectUpdate} /> : null}
      <section className="card">
        <h2>{t('settings.eval_title')}</h2>
        <p className="muted small">{t('settings.eval_desc')}</p>
        <div className="toolbar">
          <select aria-label={t('subject.new_assessment')} value={type} onChange={e => setType(e.target.value)} style={{ width: 'auto' }}>
            {EVAL_ORDER.map(k => <option key={k} value={k}>{t(`eval.${k}`)}</option>)}
          </select>
          <button className="btn primary" onClick={() => window.confirm(t('subject.new_assessment_confirm')) && onCreateAssessment(type)}>{t('subject.new_assessment')}</button>
        </div>
      </section>
    </div>
  );
}

// Facilitateur (un coach, une structure d'accompagnement…) : choisi dans la liste du projet, sans aucun droit associé.
// Modifiable par ceux qui modifient déjà la fiche (coach de l'organisation, owner, administrateur : règles d'accès existantes).
// Utilisé par les filtres « Facilitateur » de Cohorte et d'Analytics, et par les exports.
function Facilitator({ subject, onSave }) {
  const { t } = useI18n();
  const { list } = useFacilitators(subject.project_id);
  const [value, setValue] = useState(subject.facilitator_id || null);
  const [state, setState] = useState('');
  useEffect(() => { setValue(subject.facilitator_id || null); }, [subject.id, subject.facilitator_id]);
  const legacy = !subject.facilitator_id ? subject.facilitator : null;
  const save = async e => {
    e.preventDefault(); setState('busy');
    try { await onSave(value ? { facilitator_id: value } : { facilitator_id: null, facilitator: null }); setState('saved'); } catch { setState('error'); }
  };
  return (
    <section className="card">
      <h2>{t('settings.facilitator_title')}</h2>
      <p className="muted small">{t('settings.facilitator_desc')}</p>
      <form className="toolbar" onSubmit={save}>
        <FacilitatorSelect list={list} value={value} legacy={legacy} label={t('settings.facilitator_title')} onChange={v => { setValue(v); setState(''); }} />
        <button className="btn" disabled={state === 'busy' || (value === (subject.facilitator_id || null) && !legacy)} aria-busy={state === 'busy'}>{t('common.save')}</button>
        {state === 'saved' ? <span className="ok small">{t('settings.facilitator_saved')}</span> : null}
        {state === 'error' ? <span className="error small">{t('errors.server_error')}</span> : null}
      </form>
    </section>
  );
}
