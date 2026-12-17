// Facilitateur : choisi dans la liste propre au projet (project_facilitators), gérée par les owners.
// L'écriture sur la fiche (subjects.facilitator_id) suit les règles existantes : owner, ou coach affecté à l'organisation.
// La base recopie le nom dans subjects.facilitator et refuse tout texte libre (migration 0024).
import { useCallback, useEffect, useState } from 'react';
import { sb } from '../../lib/supabase';
import { useI18n } from '../../lib/i18n';
import { safeStr } from '../../lib/safe';

export function useFacilitators(projectId) {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!projectId) return;
    const { data, error: e } = await sb().from('project_facilitators').select('id, name, active').eq('project_id', projectId).order('name');
    if (e) setError('server_error'); else { setError(''); setList(data || []); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  return { list, error, reload: load };
}

// Liste déroulante. Une valeur historique (texte sans facilitator_id) est montrée, à remplacer par une entrée de la liste.
export function FacilitatorSelect({ list, value, legacy, onChange, id, label }) {
  const { t } = useI18n();
  const current = list.find(f => f.id === value);
  const options = list.filter(f => f.active || f.id === value);
  return (
    <>
      <select id={id} aria-label={label} value={value || ''} onChange={e => onChange(e.target.value || null)}>
        <option value="">{t('facilitators.none')}</option>
        {options.map(f => <option key={f.id} value={f.id}>{safeStr(f.name)}{f.active ? '' : ` (${t('facilitators.inactive')})`}</option>)}
      </select>
      {!value && legacy ? <p className="sx-help warn small">{t('facilitators.legacy', { name: safeStr(legacy) })}</p> : null}
      {value && !current ? <p className="sx-help small">{t('facilitators.unknown')}</p> : null}
    </>
  );
}

// Gestion de la liste (paramètres du projet, owners) : ajout, renommage, désactivation, suppression si inutilisée
export function FacilitatorsEditor({ project }) {
  const { t } = useI18n();
  const { list, error, reload } = useFacilitators(project.id);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const clean = v => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const run = async (q, okMsg = '') => {
    setMsg('');
    const { error: e } = await q;
    if (e) setMsg(e.code === '23505' ? t('facilitators.duplicate') : e.code === '23503' ? t('facilitators.in_use') : t('errors.server_error'));
    else if (okMsg) setMsg(okMsg);
    reload();
    return !e;
  };
  const add = async e => {
    e.preventDefault();
    const n = clean(name);
    if (!n) return;
    if (await run(sb().from('project_facilitators').insert({ project_id: project.id, name: n }))) setName('');
  };
  const rename = (f, v) => { const n = clean(v); if (n && n !== f.name) run(sb().from('project_facilitators').update({ name: n }).eq('id', f.id), t('facilitators.saved')); };
  const toggle = f => run(sb().from('project_facilitators').update({ active: !f.active }).eq('id', f.id));
  const remove = f => window.confirm(t('facilitators.delete_confirm', { name: f.name })) && run(sb().from('project_facilitators').delete().eq('id', f.id));
  return (
    <section id="facilitateurs" className="card sx-stack">
      <h2>{t('facilitators.title')}</h2>
      <p className="sx-help">{t('facilitators.hint')}</p>
      {error ? <p className="error small">{t(`errors.${error}`)}</p> : null}
      {list.length === 0 ? <p className="muted small">{t('facilitators.empty')}</p> : null}
      <ul className="sx-needs">{list.map(f => (
        <li key={f.id}>
          <input aria-label={t('facilitators.title')} defaultValue={f.name} maxLength={120} onBlur={e => rename(f, e.target.value)} className={f.active ? '' : 'sx-faint'} />
          <button type="button" className="sx-link" onClick={() => toggle(f)}>{f.active ? t('facilitators.deactivate') : t('facilitators.activate')}</button>
          <button type="button" className="sx-link danger" onClick={() => remove(f)}>{t('common.delete')}</button>
        </li>
      ))}</ul>
      <form className="sx-inlineform" onSubmit={add}>
        <input aria-label={t('facilitators.new')} placeholder={t('facilitators.new')} maxLength={120} value={name} onChange={e => setName(e.target.value)} />
        <button className="btn">{t('common.add')}</button>
      </form>
      {msg ? <p className="small">{msg}</p> : null}
    </section>
  );
}
