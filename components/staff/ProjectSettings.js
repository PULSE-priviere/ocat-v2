// Réglages du projet (owner et administrateur) : lien public, formulaire d'entrée, besoins et objectif, suivi-évaluation,
// journal (5 dernières entrées) et doublons. Regroupe les anciens onglets Projet, Journal et Doublons.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '../../lib/i18n';
import { sb } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import Check from '../Check';
import ScoresExport from './ScoresExport';
import { FacilitatorsEditor } from './Facilitators';
import PageHeader from './PageHeader';
import { Dot, Modal } from './Popover';
import { JournalLatest } from './JournalAll';
import Duplicates, { findDuplicates } from './Duplicates';
import { countryName, countryOptions } from '../../lib/countries';
import { cleanOrgTypes, orgTypesOf } from '../../lib/orgTypes';
import frJson from '../../locales/fr.json';
import enJson from '../../locales/en.json';

const randomSlug = () => Array.from(crypto.getRandomValues(new Uint8Array(9))).map(b => b.toString(16).padStart(2, '0')).join('');

const defaultTypes = () => orgTypesOf({ org_types: [] }).map(x => ({
  key: x.key, fr: frJson.profile?.opt?.org_type?.[x.key] || x.key, en: enJson.profile?.opt?.org_type?.[x.key] || x.key,
}));

function Chip({ children, onRemove, removeLabel, onClick }) {
  return (
    <span className="sx-chip">
      {onClick ? <button type="button" className="sx-chip-txt" onClick={onClick}>{children}</button> : <span className="sx-chip-txt">{children}</span>}
      {onRemove ? <button type="button" className="sx-chip-x" aria-label={removeLabel} onClick={onRemove}>×</button> : null}
    </span>
  );
}

function CountriesField({ value, onChange }) {
  const { t, lang } = useI18n();
  const [adding, setAdding] = useState(false);
  const options = useMemo(() => countryOptions(lang), [lang]);
  const left = options.filter(o => !value.includes(o.code));
  return (
    <div className="sx-chips">
      {value.map(c => <Chip key={c} removeLabel={t('countries.remove', { name: countryName(c, lang) })} onRemove={() => onChange(value.filter(x => x !== c))}>{countryName(c, lang)}</Chip>)}
      {adding ? (
        <select autoFocus className="sx-chipselect" value="" aria-label={t('countries.add')} onBlur={() => setAdding(false)}
          onChange={e => { if (e.target.value) onChange([...value, e.target.value]); setAdding(false); }}>
          <option value="">{t('countries.add')}</option>
          {left.map(o => <option key={o.code} value={o.code}>{o.name}</option>)}
        </select>
      ) : <button type="button" className="sx-chipadd" onClick={() => setAdding(true)}>+ {t('ux.add_country')}</button>}
    </div>
  );
}

// Types de structure : pastilles supprimables ; un clic sur une pastille modifie ses libellés FR/EN
function OrgTypesField({ value, onSave }) {
  const { t, lang } = useI18n();
  const [edit, setEdit] = useState(null);   // { i, fr, en } ; i = -1 pour un ajout
  const [err, setErr] = useState('');
  const save = async list => { setErr(''); try { await onSave(cleanOrgTypes(list)); } catch { setErr(t('errors.server_error')); } };
  return (
    <>
      <div className="sx-chips">
        {value.map((x, i) => <Chip key={x.key || i} onClick={() => setEdit({ i, fr: x.fr, en: x.en })} removeLabel={t('countries.remove', { name: x[lang] || x.fr })} onRemove={() => save(value.filter((_, j) => j !== i))}>{x[lang] || x.fr}</Chip>)}
        <button type="button" className="sx-chipadd" onClick={() => setEdit({ i: -1, fr: '', en: '' })}>+ {t('common.add')}</button>
        {!value.length ? <button type="button" className="sx-link" onClick={() => save(defaultTypes())}>{t('orgtypes.from_default')}</button> : null}
      </div>
      {err ? <p className="error">{err}</p> : null}
      {edit ? (
        <Modal title={edit.i < 0 ? t('orgtypes.add') : t('ux.edit_type')} onClose={() => setEdit(null)}>
          <form className="form" onSubmit={async e => {
            e.preventDefault();
            const item = { key: edit.i >= 0 ? value[edit.i].key : '', fr: edit.fr, en: edit.en };
            await save(edit.i < 0 ? [...value, item] : value.map((x, j) => (j === edit.i ? item : x)));
            setEdit(null);
          }}>
            <label>{t('orgtypes.fr_ph')}<input required value={edit.fr} onChange={e => setEdit({ ...edit, fr: e.target.value })} /></label>
            <label>{t('orgtypes.en_ph')}<input value={edit.en} onChange={e => setEdit({ ...edit, en: e.target.value })} /></label>
            <div className="sx-modal-foot"><button type="button" className="btn" onClick={() => setEdit(null)}>{t('ux.cancel')}</button><button className="btn primary">{t('common.save')}</button></div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

// Lien de suivi : vue Airtable filtrée du projet, ouverte depuis la vue d'ensemble par l'équipe et le suivi-évaluation.
// https uniquement (aussi vérifié en base, migration 0021).
function FollowupLink({ value, onSave }) {
  const { t } = useI18n();
  const [v, setV] = useState(value);
  const [state, setState] = useState('');
  useEffect(() => setV(value), [value]);
  const save = async e => {
    e.preventDefault();
    const url = v.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) return setState('bad');
    try { await onSave(url); setState('ok'); } catch { setState('err'); }
  };
  return (
    <section id="lien-suivi" className="card sx-stack">
      <h2>{t('followup.title')}</h2>
      <p className="sx-help">{t('followup.help')}</p>
      <form className="form row" onSubmit={save}>
        <label>{t('followup.label')}<input type="url" inputMode="url" placeholder="https://airtable.com/…" value={v} onChange={e => { setV(e.target.value); setState(''); }} /></label>
        <div><button className="btn">{t('common.save')}</button></div>
      </form>
      {state === 'bad' ? <p className="error">{t('followup.bad')}</p> : state === 'err' ? <p className="error">{t('errors.server_error')}</p> : state === 'ok' ? <p className="ok">{t('save.saved')}</p> : null}
    </section>
  );
}

export default function ProjectSettings({ project, staff, cohort, needs, reload, reloadCohort }) {
  const { t } = useI18n();
  const [p, setP] = useState(project);
  const [newNeed, setNewNeed] = useState('');
  const [saved, setSaved] = useState(false);
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const [section, setSection] = useState('lien');
  useEffect(() => { setP(project); setOrigin(window.location.origin); }, [project]);
  // Ancre de l'adresse (#journal…) : défilement vers la section, une fois la page affichée
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) { setSection(h); setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: 'start' }), 50); }
  }, []);

  const update = async patch => {
    const before = p;
    setP(x => ({ ...x, ...patch }));                       // affichage immédiat
    const { error } = await sb().from('projects').update(patch).eq('id', project.id);
    if (error) { setP(before); throw error; }
    setSaved(true); setTimeout(() => setSaved(false), 1500); reload();
  };
  const renew = () => { if (window.confirm(t('project.renew_confirm'))) update({ public_slug: randomSlug() }).catch(() => {}); };
  const toggle = () => { if (!p.public_active || window.confirm(t('ux.disable_confirm'))) update({ public_active: !p.public_active }).catch(() => {}); };
  const archive = () => { if (window.confirm(t(p.archived ? 'ux.unarchive_confirm' : 'ux.archive_confirm'))) update({ archived: !p.archived }).catch(() => {}); };
  const addNeed = async e => { e.preventDefault(); if (!newNeed.trim()) return; await sb().from('needs').insert({ project_id: project.id, label: newNeed.trim() }); setNewNeed(''); reload(); };
  const renameNeed = async (n, label) => { if (label.trim() && label !== n.label) { await sb().from('needs').update({ label: label.trim() }).eq('id', n.id); reload(); } };
  const deleteNeed = async n => { if (window.confirm(t('project.need_delete_confirm', { label: n.label }))) { await sb().from('needs').delete().eq('id', n.id); reload(); } };
  const url = `${origin}/p/${p.public_slug}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const dupCount = findDuplicates(cohort.rows.map(r => r.subject)).length;
  const NAV = [['lien', t('project.public_link')], ['formulaire', t('ux.entry_form')], ['besoins', t('ux.needs_goal')], ['suivi', t('mex.title')], ['lien-suivi', t('followup.title')], ['journal', t('journal.title')], ['doublons', t('ux.duplicates')]];

  return (
    <>
      <PageHeader title={t('staff.tab_settings')} sub={t('ux.settings_sub')} />
      <div className="sx-settings">
        <nav className="sx-subnav" aria-label={t('ux.settings_sections')}>
          {NAV.map(([id, label]) => <a key={id} href={`#${id}`} className={section === id ? 'on' : ''} aria-current={section === id ? 'location' : undefined} onClick={() => setSection(id)}>{label}</a>)}
          {staff.profile?.is_admin ? <><div className="sx-railsep" /><button type="button" className="sx-subnav-danger" onClick={archive}>{t(p.archived ? 'admin.unarchive' : 'ux.archive_project')}</button></> : null}
        </nav>
        <div className="sx-settings-main">
          <section id="lien" className="card sx-stack">
            <div className="sx-cardhead"><h2>{t('project.public_link')}</h2>{p.public_active ? <span className="sx-badge ok"><Dot tone="green">{t('ux.active')}</Dot></span> : <span className="sx-badge"><Dot>{t('ux.disabled')}</Dot></span>}</div>
            <p className="sx-help">{t('link.note_public')}</p>
            {p.public_active ? (
              <div className="sx-copy mono"><input readOnly value={url} aria-label={t('project.public_link')} onFocus={e => e.target.select()} /><button type="button" className="btn primary" onClick={copy}>{copied ? t('common.copied') : t('common.copy')}</button></div>
            ) : <p className="sx-help">{t('project.link_disabled')}</p>}
            <Check checked={p.offer_coach_choice} onChange={v => update({ offer_coach_choice: v })} label={t('project.offer_coach_choice')} />
            <div className="sx-linkrow">
              {p.public_active ? <button type="button" className="sx-link" onClick={renew}>{t('project.renew')}</button> : null}
              {p.public_active ? <button type="button" className="sx-link danger" onClick={toggle}>{t('ux.disable')}</button> : <button type="button" className="btn" onClick={toggle}>{t('project.enable')}</button>}
            </div>
          </section>

          <section id="formulaire" className="card sx-stack">
            <h2>{t('ux.entry_form')}</h2>
            <div className="sx-field">
              <div className="sx-flabel">{t('ux.countries_offered')}</div>
              <p className="sx-help">{t('ux.countries_hint')}</p>
              <CountriesField value={p.countries || []} onChange={v => update({ countries: v }).catch(() => {})} />
            </div>
            <div className="sx-divider" />
            <div className="sx-field">
              <div className="sx-flabel">{t('ux.org_types')}</div>
              <p className="sx-help">{t('ux.org_types_hint')}</p>
              <OrgTypesField value={p.org_types || []} onSave={list => update({ org_types: list })} />
            </div>
            <div className="sx-divider" />
            <div className="sx-field form">
              <div className="sx-flabel">{t('project.welcome_title')}</div>
              <label>{t('project.welcome_fr')}<textarea rows={3} value={p.welcome_fr || ''} onChange={e => setP({ ...p, welcome_fr: e.target.value })} /></label>
              <label>{t('project.welcome_en')}<textarea rows={3} value={p.welcome_en || ''} onChange={e => setP({ ...p, welcome_en: e.target.value })} /></label>
              <div><button type="button" className="btn" onClick={() => update({ welcome_fr: p.welcome_fr, welcome_en: p.welcome_en }).catch(() => {})}>{saved ? t('save.saved') : t('common.save')}</button></div>
            </div>
          </section>

          <section id="besoins" className="card sx-stack">
            <h2>{t('ux.needs_goal')}</h2>
            <div className="sx-field form">
              <label className="sx-flabel">{t('project.sessions_target')}
                <input type="number" min={1} max={200} style={{ maxWidth: 160 }} value={p.sessions_target ?? ''} placeholder={t('project.sessions_target_empty')}
                  onChange={e => setP({ ...p, sessions_target: e.target.value === '' ? null : Number(e.target.value) })}
                  onBlur={() => update({ sessions_target: p.sessions_target ?? null }).catch(() => {})} />
              </label>
              <p className="sx-help">{t('project.sessions_target_hint')}</p>
            </div>
            <div className="sx-divider" />
            <div className="sx-field">
              <div className="sx-flabel">{t('project.needs')}</div>
              <p className="sx-help">{safeStr(t('project.needs_hint'))}</p>
              <ul className="sx-needs">{needs.map(n => (
                <li key={n.id}>
                  <input aria-label={t('project.needs')} defaultValue={n.label} onBlur={e => renameNeed(n, e.target.value)} />
                  <button type="button" className="sx-link danger" onClick={() => deleteNeed(n)}>{t('common.delete')}</button>
                </li>
              ))}</ul>
              <form className="sx-inlineform" onSubmit={addNeed}>
                <input aria-label={t('project.need_new')} placeholder={t('project.need_new')} value={newNeed} onChange={e => setNewNeed(e.target.value)} />
                <button className="btn">{t('common.add')}</button>
              </form>
            </div>
          </section>

          <FacilitatorsEditor project={project} />

          <div id="suivi"><ScoresExport project={project} quiet /></div>

          <FollowupLink value={p.followup_url || ''} onSave={v => update({ followup_url: v || null })} />

          <section id="journal" className="card">
            <div className="sx-cardhead"><h2>{t('journal.title')}</h2><span className="grow" /><Link className="sx-link" href={`/staff?p=${project.id}&tab=settings&view=journal`}>{t('ux.see_all')}</Link></div>
            <JournalLatest project={project} cohort={cohort} />
          </section>

          <section id="doublons" className={dupCount ? 'card' : 'card sx-oneline'}>
            <h2>{t('ux.duplicates')}</h2>
            {dupCount ? <Duplicates cohort={cohort} reload={reloadCohort} /> : <span className="sx-help">{t('dup.empty')}</span>}
          </section>
        </div>
      </div>
    </>
  );
}
