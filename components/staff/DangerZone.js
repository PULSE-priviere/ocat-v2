// Zone « Danger » des Paramètres : suppression d'un diagnostic (owners du projet et administrateur ; vérifié aussi côté serveur).
// Validation par saisie du nom entier de l'organisation (le collage est bloqué), sauvegarde CSV proposée avant.
import { useState } from 'react';
import { sb, staffApi } from '../../lib/supabase';
import { downloadCsv, datedName } from '../../lib/csv';
import { Modal } from './Popover';
import { useI18n } from '../../lib/i18n';

export default function DangerZone({ subject, assessment, assessments, bank, answers, onDeleted }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [alsoSubject, setAlsoSubject] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!assessment) return null;

  const others = assessments.filter(a => a.id !== assessment.id);
  const laterExists = assessment.type === 'baseline' && others.some(a => a.type !== 'baseline');
  const match = typed.trim() === String(subject.name || '').trim();
  const evalLabel = t(`eval.${assessment.type}`);

  const backup = async () => {
    const { data: plan } = await sb().from('action_plans').select('status, items').eq('assessment_id', assessment.id).maybeSingle();
    const inPlan = Object.fromEntries((plan?.items || []).filter(i => i?.questionId).map(i => [i.questionId, i]));
    const secNum = Object.fromEntries(bank.sections.map(s => [s.id, s.num]));
    const rows = [['section', 'code', 'question', 'reponse', 'texte', 'appui', 'notes_coach', 'action_coach', 'dans_le_plan', 'echeance']];
    bank.questions.forEach(q => {
      const a = answers[q.id] || {};
      const p = inPlan[q.id];
      if (!a.code && !a.value_text && !a.coach_notes && !a.coach_action && !p) return;
      rows.push([secNum[q.section_id] ?? '', q.code || '', (lang === 'en' && q.text_en) || q.text_fr, a.code || '', a.value_text || '',
        a.support == null ? '' : a.support ? 'oui' : 'non', a.coach_notes || '', a.coach_action || '', p ? (p.kept === false ? 'non' : 'oui') : '', p?.due || '']);
    });
    rows.push([], ['plan_statut', plan?.status || '']);
    downloadCsv(datedName([subject.name, assessment.type, 'sauvegarde'], 'csv'), rows);
  };

  const close = () => { if (busy) return; setOpen(false); setTyped(''); setAlsoSubject(false); setErr(''); };
  const confirm = async () => {
    if (!match) return;
    setBusy(true); setErr('');
    try {
      const r = await staffApi('delete_assessment', { assessmentId: assessment.id, alsoSubject: !others.length && alsoSubject });
      setOpen(false); onDeleted(r);
    } catch (e) { setErr(t(`errors.${e.message}`) === `errors.${e.message}` ? t('errors.server_error') : t(`errors.${e.message}`)); }
    setBusy(false);
  };

  return (
    <section className="card danger-zone" style={{ borderColor: 'var(--danger, #b42318)' }}>
      <h2>{t('danger.title')}</h2>
      <p className="muted small">{t('danger.desc')}</p>
      <button className="btn danger" onClick={() => setOpen(true)}>{t('danger.delete_btn', { type: evalLabel })}</button>
      {open ? (
        <Modal title={t('danger.modal_title', { type: evalLabel })} onClose={close}>
          <div className="sx-stack">
            <p>{t('danger.lost_intro')}</p>
            <ul className="small">
              <li>{t('danger.lost_answers')}</li>
              <li>{t('danger.lost_coach')}</li>
              <li>{t('danger.lost_plan')}</li>
              <li>{t('danger.lost_needs')}</li>
              <li>{t('danger.lost_link')}</li>
            </ul>
            <p className="small">{t('danger.kept_others')}</p>
            {laterExists ? <p className="error small">{t('danger.baseline_warning')}</p> : null}
            <p className="small">{t('danger.airtable')}</p>
            <p><strong>{t('danger.irreversible')}</strong></p>
            <div><button type="button" className="btn" onClick={backup}>{t('danger.backup')}</button></div>
            {!others.length ? (
              <label className="small">
                <input type="checkbox" checked={alsoSubject} onChange={e => setAlsoSubject(e.target.checked)} /> {t('danger.also_subject')}
              </label>
            ) : null}
            <label className="small" htmlFor="danger-name">{t('danger.type_name', { name: subject.name })}</label>
            <input id="danger-name" value={typed} autoComplete="off" spellCheck={false}
              onChange={e => setTyped(e.target.value)} onPaste={e => e.preventDefault()} onDrop={e => e.preventDefault()} />
            {err ? <p className="error small">{err}</p> : null}
            <div className="toolbar">
              <button type="button" className="btn" onClick={close} disabled={busy}>{t('danger.cancel')}</button>
              <button type="button" className="btn danger" disabled={!match || busy} aria-busy={busy} onClick={confirm}>
                {alsoSubject && !others.length ? t('danger.confirm_both') : t('danger.confirm')}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
