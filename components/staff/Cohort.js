// Cohorte d'un projet. Un coach ne voit que ses organisations (règle en base) ; owner et administrateur voient tout et filtrent par coach.
// Suivi-évaluation (readOnly) : toute la cohorte en lecture seule, sans e-mail ni contact, sans fiche ni action.
// Tableau sans aucun champ : coach et facilitateur se modifient par le menu « ⋯ » de la ligne ou au clic sur la cellule.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useI18n } from '../../lib/i18n';
import { sb, staffApi } from '../../lib/supabase';
import { safeStr, safeNum } from '../../lib/safe';
import { fullName, contactName } from '../../lib/names';
import { STAGE_TAB } from '../../lib/stage';
import { StageBadge } from './StageBadge';
import LinkBox from '../LinkBox';
import SearchBox from '../SearchBox';
import Icon from '../Icon';
import PageHeader from './PageHeader';
import { Popover, MoreMenu, Modal } from './Popover';
import { FacilitatorSelect, useFacilitators } from './Facilitators';
import { matches } from '../../lib/search';
import { countryName } from '../../lib/countries';
import MidlineSend, { midlineStatus } from './MidlineSend';
import { EVAL_ORDER } from '../../lib/scoring';

const WAVE_LABEL = { baseline: 'Baseline', followup: 'Midline', endline: 'Endline' };

// Vagues de l'organisation en mini-barre d'étapes : ✓ soumise (violet plein), ◐ en cours (avec %), ○ pas encore.
// steps : les vagues à montrer (Baseline et Endline toujours ; Midline seulement si le projet en a).
function Waves({ row, steps }) {
  const { t } = useI18n();
  return (
    <span className="sx-steps">
      {steps.map(k => {
        const w = row.waves?.[k];
        const st = !w ? 'todo' : w.assessment.status !== 'in_progress' ? 'done' : 'open';
        const tip = `${WAVE_LABEL[k]} · ${st === 'todo' ? t('cohort.wave_todo') : st === 'done' ? t('cohort.wave_done') : t('cohort.wave_open', { c: w.completion })}`;
        return (
          <span key={k} className={`sx-step ${st}`} title={tip} aria-label={tip}>
            <i aria-hidden="true">{st === 'done' ? '✓' : ''}</i>{WAVE_LABEL[k]}{st === 'open' ? <b>{w.completion} %</b> : null}
          </span>
        );
      })}
    </span>
  );
}

// Groupes d'étapes du contrôle segmenté (les étapes détaillées restent visibles dans la colonne Étape)
export const STAGE_GROUPS = {
  questionnaire: ['questionnaire'],
  to_plan: ['to_plan'],
  ongoing: ['planned', 'in_progress'],
  done: ['to_validate', 'validated', 'shared'],
};

function CopyField({ url }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  return (
    <div className="sx-copy">
      <input readOnly value={url} aria-label={url} onFocus={e => e.target.select()} />
      <button type="button" className="btn primary" onClick={copy}>{copied ? t('common.copied') : t('common.copy')}</button>
    </div>
  );
}

// Popover « Partager le lien » : lien générique pour les owners et l'administrateur, lien personnel pour un coach (les deux si owner et coach)
function SharePopover({ project, staff, owner }) {
  const { t } = useI18n();
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const base = `${origin}/p/${project.public_slug}`;
  const isCoach = (staff.roles?.[project.id] || []).includes('coach');
  return (
    <Popover align="right" className="btn" label={t('ux.share_link')} panelClass="sx-sharepanel"
      trigger={<><Icon name="link" size={16} />{t('ux.share_link')}</>}>
      {() => !project.public_active ? (
        <div className="sx-stack">
          <p className="sx-help">{t('share.disabled')}</p>
          {owner ? <Link className="sx-link accent" href={`/staff?p=${project.id}&tab=settings#lien`}>{t('ux.open_settings')}</Link> : null}
        </div>
      ) : (
        <div className="sx-stack">
          {owner ? <>
            <p className="sx-help">{t('share.desc_owner')}</p>
            <label className="sx-flabel">{t('share.project_link')}</label>
            <CopyField url={base} />
          </> : null}
          {isCoach ? <>
            <label className="sx-flabel">{t('share.my_link')}</label>
            <CopyField url={`${base}?coach=${staff.profile.id}`} />
            <p className="sx-help">{t('share.my_hint')}</p>
          </> : null}
        </div>
      )}
    </Popover>
  );
}

// Bouton-filtre compact : « Coach : tous ▾ »
function FilterButton({ label, value, options, onChange }) {
  const cur = options.find(o => o.value === value) || options[0];
  return (
    <Popover className={`sx-filterbtn ${value ? 'set' : ''}`} label={`${label} : ${cur.label}`} panelClass="sx-menu" align="right"
      trigger={<>{label} : {cur.short || cur.label} ▾</>}>
      {close => (
        <div role="menu">
          {options.map(o => (
            <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value} className={`sx-menuitem ${o.value === value ? 'cur' : ''}`}
              onClick={() => { onChange(o.value); close(); }}>{o.label}</button>
          ))}
        </div>
      )}
    </Popover>
  );
}

function CoachModal({ row, coaches, onSave, onClose }) {
  const { t } = useI18n();
  const [v, setV] = useState(row.subject.coach_id || '');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`${t('ux.assign_coach')} · ${safeStr(row.subject.name)}`} onClose={onClose}>
      <form className="form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onSave(row.subject.id, v); setBusy(false); onClose(); }}>
        <p className="sx-help">{t('cohort.coach_hint')}</p>
        <label>{t('cohort.coach')}
          <select value={v} onChange={e => setV(e.target.value)}>
            <option value="">{t('cohort.no_coach')}</option>
            {coaches.map(c => <option key={c.id} value={c.id}>{fullName(c)}</option>)}
          </select>
        </label>
        <div className="sx-modal-foot"><button type="button" className="btn" onClick={onClose}>{t('ux.cancel')}</button><button className="btn primary" aria-busy={busy} disabled={busy}>{t('common.save')}</button></div>
      </form>
    </Modal>
  );
}

function FacilitatorModal({ row, list, onSave, onClose }) {
  const { t } = useI18n();
  const [v, setV] = useState(row.subject.facilitator_id || null);
  const [busy, setBusy] = useState(false);
  const legacy = !row.subject.facilitator_id ? row.subject.facilitator : null;
  return (
    <Modal title={`${t('ux.set_facilitator')} · ${safeStr(row.subject.name)}`} onClose={onClose}>
      <form className="form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onSave(row.subject.id, v); setBusy(false); onClose(); }}>
        <p className="sx-help">{t('cohort.facilitator_hint')}</p>
        <label>{t('cohort.facilitator')}
          <FacilitatorSelect list={list} value={v} legacy={legacy} onChange={setV} />
        </label>
        <div className="sx-modal-foot">
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose}>{t('ux.cancel')}</button><button className="btn primary" aria-busy={busy} disabled={busy || (v === (row.subject.facilitator_id || null) && !legacy)}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Cohort({ project, staff, cohort, coaches, owner, readOnly = false, reload }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [coachFilter, setCoachFilter] = useState('');
  const [facFilter, setFacFilter] = useState('');
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', firstName: '', lastName: '', email: '', coachId: '' });
  const [created, setCreated] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [midline, setMidline] = useState(false);          // panneau d'envoi du midline (owner)
  const [endline, setEndline] = useState(false);          // panneau d'envoi de l'endline (owner)
  const [wave, setWave] = useState('');                    // '' = dernier diagnostic ; sinon baseline | followup | endline
  const [picked, setPicked] = useState(() => new Set());
  const [bulk, setBulk] = useState(false);                 // changement de coach en masse (owner) : démission, rééquilibrage
  const [bulkCoach, setBulkCoach] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editing, setEditing] = useState(null);            // { kind: 'coach' | 'fac', row }
  const [showEmpty, setShowEmpty] = useState(false);       // dossiers vides (0 réponse) : masqués et hors compteurs par défaut
  const emptyCount = cohort.rows.filter(r => r.empty).length;

  // Le filtre par coach n'existe que pour les owners et l'administrateur
  // Avec une vague choisie, chaque ligne montre ce diagnostic-là (progression, étape, score) ; sans elle, l'organisation est masquée
  const viewRows = wave ? cohort.rows.filter(r => r.waves[wave]).map(r => ({ ...r, ...r.waves[wave], current: r.waves[wave].assessment })) : cohort.rows;
  const base = viewRows
    .filter(r => showEmpty || !r.empty)
    .filter(r => !owner || !coachFilter || (coachFilter === 'none' ? !r.subject.coach_id : r.subject.coach_id === coachFilter))
    .filter(r => !facFilter || (facFilter === 'none' ? !r.subject.facilitator : r.subject.facilitator === facFilter))
    .filter(r => matches(query, [r.subject.name, r.subject.email, contactName(r.subject), countryName(r.subject.country, lang), r.subject.facilitator]));
  const rows = base.filter(r => !group || STAGE_GROUPS[group].includes(r.stage));
  const count = g => base.filter(r => STAGE_GROUPS[g].includes(r.stage)).length;
  const assign = async (subjectId, coachId) => {
    const { error: e } = await sb().from('subjects').update({ coach_id: coachId || null }).eq('id', subjectId);
    if (e) setError('forbidden'); else reload();
  };
  // Seul un owner change le coach : la garde subjects_guard en base vérifie chaque ligne
  const assignMany = async () => {
    const ids = [...picked];
    if (!ids.length) return;
    const to = coachName(bulkCoach) || t('cohort.no_coach');
    if (!window.confirm(t('cohort.bulk_confirm', { n: ids.length, coach: to }))) return;
    setBulkBusy(true); setError('');
    const { error: e } = await sb().from('subjects').update({ coach_id: bulkCoach || null }).in('id', ids);
    setBulkBusy(false);
    if (e) return setError('forbidden');
    setPicked(new Set()); setBulk(false); reload();
  };
  const toggleMode = mode => {
    setPicked(new Set());
    setBulk(mode === 'bulk' ? !bulk : false);
    setMidline(mode === 'midline' ? !midline : false);
    setEndline(mode === 'endline' ? !endline : false);
  };
  // Choix dans la liste du projet ; « aucun » efface aussi une valeur historique. La base recopie le nom.
  const setFacilitator = async (subjectId, facilitatorId) => {
    const patch = facilitatorId ? { facilitator_id: facilitatorId } : { facilitator_id: null, facilitator: null };
    const { error: e } = await sb().from('subjects').update(patch).eq('id', subjectId);
    if (e) setError('forbidden'); else reload();
  };
  const create = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    try { const r = await staffApi('create_subject', { ...form, projectId: project.id, lang }); setCreated(r.url); setForm({ name: '', firstName: '', lastName: '', email: '', coachId: '' }); reload(); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };
  // Facilitateur (liste du projet : un coach, une structure, une autre organisation) : distinct du coach, qui porte les droits d'accès
  const facList = useFacilitators(readOnly ? null : project.id).list;
  const facilitators = [...new Set(cohort.rows.map(r => r.subject.facilitator).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const unassigned = cohort.rows.filter(r => !r.subject.coach_id).length;
  const staleLinks = cohort.rows.filter(r => !r.subject.coach_id && r.subject.entry_coach_id).length;

  const all = cohort.rows.filter(r => !r.empty);
  const submitted = all.filter(r => r.current && r.current.status !== 'in_progress').length;
  // Par vague : soumis / ouverts (ex. « Baseline 29/79 · Endline 3/12 »)
  const waveSummary = EVAL_ORDER.filter(k => all.some(r => r.waves[k])).length > 1 ? EVAL_ORDER.map(k => {
    const has = all.filter(r => r.waves[k]);
    return has.length ? `${WAVE_LABEL[k]} ${has.filter(r => r.waves[k].assessment.status !== 'in_progress').length}/${has.length}` : null;
  }).filter(Boolean).join(' · ') : '';
  const waveSteps = EVAL_ORDER.filter(k => k !== 'followup' || cohort.rows.some(r => r.waves.followup));
  const avg = all.length ? Math.round(all.reduce((a, r) => a + r.completion, 0) / all.length) : 0;
  const href = r => `/staff/subject/${r.subject.id}?tab=${STAGE_TAB[r.stage]}`;
  const seeCoach = owner || readOnly;
  const selecting = owner && (midline || endline || bulk);
  const sendWave = endline ? 'endline' : 'followup';
  const cols = [selecting ? '28px' : null, 'minmax(0, 3fr)', seeCoach ? 'minmax(0, 1.2fr)' : null, 'minmax(0, 1.2fr)', '140px', '190px', '70px', readOnly ? null : '40px'].filter(Boolean).join(' ');
  const coachName = id => { const c = coaches.find(x => x.id === id); return c ? fullName(c) : null; };
  const openRow = (e, r) => {
    if (readOnly || e.target.closest('a, button, input, label, .sx-pop')) return;
    if (e.metaKey || e.ctrlKey) window.open(href(r), '_blank'); else router.push(href(r));
  };

  return (
    <>
      <PageHeader title={t('staff.tab_cohort')}
        sub={[t('ux.cohort_sub', { n: all.length, s: submitted, c: avg }), waveSummary].filter(Boolean).join(' · ')}
        actions={<>
          {readOnly || !(owner || (staff.roles?.[project.id] || []).includes('coach')) ? null : <SharePopover project={project} staff={staff} owner={owner} />}
          {owner ? <button type="button" className="btn" aria-pressed={bulk} onClick={() => toggleMode('bulk')}>{t('cohort.bulk_open')}</button> : null}
          {owner ? <button type="button" className="btn" aria-pressed={midline} onClick={() => toggleMode('midline')}>{t('midline.open')}</button> : null}
          {owner ? <button type="button" className="btn" aria-pressed={endline} onClick={() => toggleMode('endline')}>{t('endline.open')}</button> : null}
          {owner ? <button type="button" className="btn primary" onClick={() => { setCreated(''); setAdding(true); }}>+ {t('cohort.add_osc')}</button> : null}
        </>} />

      {error ? <p className="error">{t(`errors.${error}`)}</p> : null}
      {owner && bulk ? (
        <section className="card sx-stack">
          <p className="sx-help">{t('cohort.bulk_hint')}</p>
          <div className="form row">
            <button type="button" className="btn" onClick={() => setPicked(new Set(rows.map(r => r.subject.id)))}>{t('cohort.bulk_all', { n: rows.length })}</button>
            {picked.size ? <button type="button" className="sx-link" onClick={() => setPicked(new Set())}>{t('ux.clear')}</button> : null}
            <span className="grow" />
            <label>{t('cohort.bulk_to')}
              <select value={bulkCoach} onChange={e => setBulkCoach(e.target.value)}>
                <option value="">{t('cohort.no_coach')}</option>
                {coaches.map(c => <option key={c.id} value={c.id}>{fullName(c)}</option>)}
              </select>
            </label>
            <button type="button" className="btn primary" aria-busy={bulkBusy} disabled={bulkBusy || !picked.size} onClick={assignMany}>{t('cohort.bulk_apply', { n: picked.size })}</button>
            <button type="button" className="btn" onClick={() => toggleMode('bulk')}>{t('ux.cancel')}</button>
          </div>
        </section>
      ) : null}
      {owner && endline ? <MidlineSend wave="endline" project={project} rows={cohort.rows} picked={picked} setPicked={setPicked} onClose={() => setEndline(false)} reload={reload} /> : null}
      {owner && midline ? <MidlineSend project={project} rows={cohort.rows} picked={picked} setPicked={setPicked} onClose={() => setMidline(false)} reload={reload} /> : null}

      {all.length > 0 ? (
        <div className="sx-filters">
          <div className="sx-segm" role="group" aria-label={t('cohort.col_stage')}>
            <button type="button" aria-pressed={group === ''} onClick={() => setGroup('')}>{t('ux.grp_all')}<span>{base.length}</span></button>
            {Object.keys(STAGE_GROUPS).filter(g => g !== 'questionnaire' || count(g) > 0 || group === g).map(g => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? '' : g)}>{t(`ux.grp_${g}`)}<span>{count(g)}</span></button>
            ))}
          </div>
          <span className="grow" />
          <SearchBox value={query} onChange={setQuery} placeholder={t('ux.search_org')} />
          <FilterButton label={t('cohort.wave')} value={wave} onChange={setWave} options={[
            { value: '', label: t('cohort.wave_latest'), short: t('cohort.wave_latest_short') },
            ...EVAL_ORDER.map(k => ({ value: k, label: `${WAVE_LABEL[k]} (${cohort.rows.filter(r => !r.empty && r.waves[k]).length})`, short: WAVE_LABEL[k] })),
          ]} />
          {seeCoach ? (
            <FilterButton label={t('ux.coach')} value={coachFilter} onChange={setCoachFilter} options={[
              { value: '', label: t('cohort.all_coaches'), short: t('ux.all_m') },
              { value: 'none', label: `${t('cohort.no_coach')} (${unassigned})`, short: t('cohort.no_coach') },
              ...coaches.map(c => ({ value: c.id, label: fullName(c) })),
            ]} />
          ) : null}
          {facilitators.length ? (
            <FilterButton label={t('cohort.facilitator')} value={facFilter} onChange={setFacFilter} options={[
              { value: '', label: t('cohort.all_facilitators'), short: t('ux.all_m') },
              { value: 'none', label: `${t('cohort.no_facilitator')} (${cohort.rows.filter(r => !r.subject.facilitator).length})`, short: t('cohort.no_facilitator') },
              ...facilitators.map(f => ({ value: f, label: f })),
            ]} />
          ) : null}
        </div>
      ) : null}
      {emptyCount > 0 ? (
        <p className="sx-help">{t('cohort.empty_hidden', { n: emptyCount })} <button type="button" className="sx-link accent" onClick={() => setShowEmpty(v => !v)}>{t(showEmpty ? 'cohort.hide_empty' : 'cohort.show_empty')}</button></p>
      ) : null}
      {owner && unassigned > 0 && coachFilter !== 'none' ? (
        <p className="callout">{t(staleLinks ? 'cohort.unassigned_stale' : 'cohort.unassigned', { n: unassigned, s: staleLinks })} <button type="button" className="sx-link accent" onClick={() => setCoachFilter('none')}>{t('cohort.show_unassigned')}</button></p>
      ) : null}
      {!owner && all.length > 0 ? <p className="sx-help" style={{ marginTop: -12 }}>{t(readOnly ? 'cohort.read_only' : 'cohort.only_yours')}</p> : null}

      {rows.length === 0 ? <p className="empty-inline">{t(query.trim() ? 'search.no_result' : all.length === 0 ? (owner || readOnly ? 'cohort.empty' : 'cohort.empty_coach') : 'cohort.none_in_filter')}</p> : (
        <div className="sx-table">
          <div className="sx-table-in">
            <div className="sx-tr sx-th" style={{ gridTemplateColumns: cols }}>
              {selecting ? <div title={t(bulk ? 'cohort.bulk_col' : `${endline ? 'endline' : 'midline'}.col`)}>✓</div> : null}
              <div>{t('cohort.osc')}</div>{seeCoach ? <div title={t('cohort.coach_hint')}>{t('ux.coach')}</div> : null}<div title={t('cohort.facilitator_hint')}>{t('cohort.facilitator')}</div>
              <div>{t('coach.col_questionnaire')}</div><div>{t('cohort.col_stage')}</div><div style={{ textAlign: 'right' }}>{t('ux.score')}</div>{readOnly ? null : <div />}
            </div>
            {rows.map(r => {
              const coach = coachName(r.subject.coach_id) || (r.subject.coach_id ? '…' : null);
              return (
                <div key={r.subject.id} className={`sx-tr ${readOnly ? '' : 'click'}`} style={{ gridTemplateColumns: cols }} onClick={e => openRow(e, r)}>
                  {selecting ? (() => {
                    const st = bulk ? 'ok' : midlineStatus(r, sendWave);
                    if (st !== 'ok') return <div title={t(`${endline ? 'endline' : 'midline'}.${st}`)} className="sx-faint">–</div>;
                    const on = picked.has(r.subject.id);
                    return <div><input type="checkbox" aria-label={`${t(bulk ? 'cohort.bulk_col' : `${endline ? 'endline' : 'midline'}.col`)} · ${safeStr(r.subject.name)}`} checked={on}
                      onChange={() => setPicked(p => { const n = new Set(p); on ? n.delete(r.subject.id) : n.add(r.subject.id); return n; })} /></div>;
                  })() : null}
                  <div className="sx-cell-main">
                    {readOnly ? <b>{safeStr(r.subject.name)}</b> : <Link data-tour="cohort-org" href={href(r)}>{safeStr(r.subject.name)}</Link>}
                    <small>{[contactName(r.subject), safeStr(r.subject.email), countryName(r.subject.country, lang)].filter(Boolean).join(' · ')}</small>
                    <Waves row={r} steps={waveSteps} />
                    {r.empty ? <small className="sx-warnline" title={t('cohort.empty_badge_hint')}>{t('cohort.empty_badge')}</small> : null}
                  </div>
                  {readOnly ? <div className="sx-cell-main">{coach || <span className="sx-faint">{t('cohort.no_coach')}</span>}</div> : owner ? (
                    <div className="sx-cell-main"><button type="button" className={`sx-cellbtn ${coach ? '' : 'sx-ghost'}`} title={t('ux.assign_coach')} onClick={() => setEditing({ kind: 'coach', row: r })}>{coach || t('cohort.no_coach')}</button>
                      {!r.subject.coach_id && r.subject.entry_coach_id ? <small className="sx-warnline" title={t('cohort.stale_link_hint')}>{t('cohort.stale_link')}</small> : null}</div>
                  ) : null}
                  {readOnly ? <div className="sx-cell-main">{safeStr(r.subject.facilitator) || <span className="sx-faint">—</span>}</div> : <div className="sx-cell-main"><button type="button" className={`sx-cellbtn ${r.subject.facilitator ? '' : 'sx-faint'}`} title={t('ux.set_facilitator')} onClick={() => setEditing({ kind: 'fac', row: r })}>{safeStr(r.subject.facilitator) || '—'}</button></div>}
                  <div className="sx-prog"><span className="track"><i style={{ width: `${r.completion}%` }} /></span><span>{r.completion}&nbsp;%</span></div>
                  <div><StageBadge stage={r.stage} date={r.current?.session_date} /></div>
                  <div className="sx-num">{safeNum(r.global) !== null ? `${r.global.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${r.globalProvisional ? '*' : ''}` : <span className="sx-faint">—</span>}</div>
                  {readOnly ? null : <div className="more" style={{ textAlign: 'right' }}>
                    <MoreMenu label={`${t('ux.more_actions')} · ${safeStr(r.subject.name)}`} items={[
                      { label: t('ux.open_record'), href: href(r) },
                      owner ? { label: t('ux.assign_coach'), onClick: () => setEditing({ kind: 'coach', row: r }) } : null,
                      { label: t('ux.set_facilitator'), onClick: () => setEditing({ kind: 'fac', row: r }) },
                      { label: t('ux.org_settings'), href: `/staff/subject/${r.subject.id}?tab=settings` },
                    ]} />
                  </div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {rows.some(r => r.globalProvisional) ? <p className="sx-help">{t('sheet.provisional_note')}</p> : null}

      {editing?.kind === 'coach' ? <CoachModal row={editing.row} coaches={coaches} onSave={assign} onClose={() => setEditing(null)} /> : null}
      {editing?.kind === 'fac' ? <FacilitatorModal row={editing.row} list={facList} onSave={setFacilitator} onClose={() => setEditing(null)} /> : null}
      {adding ? (
        <Modal title={t('cohort.add_osc')} onClose={() => setAdding(false)}>
          {created ? (
            <>
              <LinkBox url={created} />
              <div className="sx-modal-foot"><button type="button" className="btn" onClick={() => setCreated('')}>{t('ux.add_another')}</button><button type="button" className="btn primary" onClick={() => setAdding(false)}>{t('ux.close')}</button></div>
            </>
          ) : (
            <form className="form" onSubmit={create}>
              <label>{t('entry.name')}<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
              <div className="form row">
                <label>{t('entry.first_name')}<input required value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })} /></label>
                <label>{t('entry.last_name')}<input required value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} /></label>
              </div>
              <label>{t('entry.email')}<input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
              <label>{t('cohort.coach')}<select value={form.coachId} onChange={e => setForm({ ...form, coachId: e.target.value })}>
                <option value="">{t('cohort.no_coach')}</option>
                {coaches.map(c => <option key={c.id} value={c.id}>{fullName(c)}</option>)}
              </select></label>
              {error ? <p className="error">{t(`errors.${error}`)}</p> : null}
              <div className="sx-modal-foot"><button type="button" className="btn" onClick={() => setAdding(false)}>{t('ux.cancel')}</button><button className="btn primary" aria-busy={busy} disabled={busy}>{t('cohort.create')}</button></div>
            </form>
          )}
        </Modal>
      ) : null}
    </>
  );
}
