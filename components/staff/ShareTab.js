// Onglet « Partage » : ce que l'organisation voit dans son espace (plan d'accompagnement, notes de séance)
// et renvoi de son lien personnel. Le statut du plan s'écrit comme dans l'onglet Plan.
import { useEffect, useState } from 'react';
import Check from '../Check';
import LinkBox from '../LinkBox';
import { Dot } from './Popover';
import { useI18n } from '../../lib/i18n';
import { sb, staffApi } from '../../lib/supabase';

const TONE = { draft: 'grey', validated: 'amber', shared: 'green' };

export default function ShareTab({ assessment, onUpdate, onAction, link, onStatus }) {
  const { t } = useI18n();
  const [plan, setPlan] = useState(null);
  const [state, setState] = useState('');
  useEffect(() => {
    sb().from('action_plans').select('items, status').eq('assessment_id', assessment.id).maybeSingle()
      .then(({ data }) => setPlan({ status: data?.status || 'draft', items: Array.isArray(data?.items) ? data.items : [] }));
  }, [assessment.id]);
  const setStatus = async status => {
    setState('saving');
    const { error } = await sb().from('action_plans').upsert({ assessment_id: assessment.id, items: plan.items, status }, { onConflict: 'assessment_id' });
    if (error) return setState('error');
    setPlan(p => ({ ...p, status })); setState('saved'); onStatus?.(status);
    if (status === 'validated' || status === 'shared') staffApi('sync_assessment', { assessmentId: assessment.id }).catch(() => {});   // envoyé à Airtable, comme depuis l'onglet Plan
  };
  return (
    <section className="card sx-stack">
      <h2>{t('settings.share_title')}</h2>
      <div className="sx-sharerow">
        <div>
          <div className="sx-flabel">{t('plan.title')}</div>
          {plan ? <Dot tone={TONE[plan.status]}>{t(`plan.status_${plan.status}`)}</Dot> : <span className="sx-help">{t('common.loading')}</span>}
          <p className="sx-help">{t('ux.share_plan_hint')}</p>
        </div>
        {plan ? (plan.status === 'shared'
          ? <button type="button" className="sx-link" onClick={() => setStatus('validated')}>{t('ux.unshare_plan')}</button>
          : <button type="button" className="btn primary" onClick={() => setStatus('shared')}>{t('ux.share_plan')}</button>) : null}
      </div>
      {state ? <span className="sx-help">{t(`save.${state}`)}</span> : null}
      <div className="sx-divider" />
      <div>
        <Check checked={assessment.notes_shared} onChange={v => onUpdate({ notes_shared: v })} label={t('subject.share_notes')} />
        <p className="sx-help">{t('ux.share_notes_hint')}</p>
      </div>
      <div className="sx-divider" />
      <div className="sx-sharerow">
        <div>
          <div className="sx-flabel">{t('settings.link_title')}</div>
          <p className="sx-help">{t('ux.share_link_hint')}</p>
        </div>
        <button type="button" className="btn" onClick={() => onAction('link', { assessmentId: assessment.id, send: true })}>{t('subject.send_link')}</button>
      </div>
      {link ? <LinkBox url={link} /> : null}
    </section>
  );
}
