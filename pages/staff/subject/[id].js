// Fiche OSC : récapitulatif, session d'accompagnement, plan d'accompagnement, paramètres
import Loader from '../../../components/staff/Loader';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../../../components/Layout';
import StaffShell from '../../../components/staff/StaffShell';
import PageHeader from '../../../components/staff/PageHeader';
import { StageBadge } from '../../../components/staff/StageBadge';
import { MoreMenu, Modal } from '../../../components/staff/Popover';
import ShareTab from '../../../components/staff/ShareTab';
import { stageOf } from '../../../lib/stage';
import { countryName } from '../../../lib/countries';
import { orgTypeLabel } from '../../../lib/orgTypes';
import { contactName } from '../../../lib/names';
import OrgInfoForm from '../../../components/OrgInfoForm';
import OrgProfileCard from '../../../components/OrgProfileCard';
import { cleanOrgProfile } from '../../../lib/orgProfile';
import Recap from '../../../components/staff/Recap';
import SessionTab from '../../../components/staff/SessionTab';
import PlanEditor from '../../../components/staff/PlanEditor';
import SettingsTab from '../../../components/staff/SettingsTab';
import DangerZone from '../../../components/staff/DangerZone';
import { useI18n } from '../../../lib/i18n';
import { useStaff } from '../../../lib/useStaff';
import { sb, staffApi, fetchIn } from '../../../lib/supabase';
import { loadBank } from '../../../lib/bank';
import { buildSeries } from '../../../lib/planData';
import { fullName } from '../../../lib/names';
import { safeStr } from '../../../lib/safe';
import { sectionProgress, EVAL_ORDER } from '../../../lib/scoring';

const TABS = ['recap', 'session', 'plan', 'share', 'settings'];
const STEPS = ['recap', 'session', 'plan', 'share'];

export default function SubjectPage() {
  const router = useRouter();
  const { query } = router;
  const { t, lang } = useI18n();
  const staff = useStaff();
  const [subject, setSubject] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [current, setCurrent] = useState(null);
  const [bank, setBank] = useState(null);
  const [answers, setAnswers] = useState({});
  const [allAnswers, setAllAnswers] = useState({});   // assessment_id → { question_id → réponse } (radar)
  const [tab, setTab] = useState('recap');
  const [planStatus, setPlanStatus] = useState(null);
  useEffect(() => { if (typeof query.tab === 'string' && TABS.includes(query.tab)) setTab(query.tab); }, [query.tab]);   // ex. /staff/subject/…?tab=session
  const [link, setLink] = useState('');
  const [editing, setEditing] = useState(false);
  // Onglet dans l'adresse : un rechargement ou un lien partagé rouvre le même onglet
  const goTab = k => { setTab(k); router.replace({ pathname: router.pathname, query: { ...query, tab: k } }, undefined, { shallow: true, scroll: false }); };
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick(x => x + 1), []);

  // Chargement : OSC, évaluations, questions (banque + section du projet), réponses, besoins
  useEffect(() => {
    if (!query.id || staff.loading) return;
    (async () => {
      const { data: s, error: e } = await sb().from('subjects')
        .select('*, project:projects(id, name, framework_id, countries, org_types), coach:profiles!subjects_coach_id_fkey(name, first_name, last_name, email)').eq('id', query.id).maybeSingle();
      if (e) { console.error(e); return setMsg('load_failed:' + e.message); }
      if (!s) return setMsg('forbidden');
      const { data: list } = await sb().from('assessments').select('*').eq('subject_id', s.id);
      const sorted = (list || []).sort((a, b) => EVAL_ORDER.indexOf(a.type) - EVAL_ORDER.indexOf(b.type) || a.created_at.localeCompare(b.created_at));
      const cur = sorted.find(a => a.id === current?.id) || sorted[sorted.length - 1] || null;
      const b = await loadBank(sb(), s.project.framework_id, cur?.id, s.project.id);
      const ans = sorted.length ? await fetchIn(ids => sb().from('answers').select('*').in('assessment_id', ids), sorted.map(a => a.id)) : [];
      const all = {};
      ans.forEach(a => { (all[a.assessment_id] = all[a.assessment_id] || {})[a.question_id] = a; });
      const curAns = all[cur?.id] || {};
      const ids = Object.values(curAns).map(a => a.id);
      const links = ids.length ? await fetchIn(chunk => sb().from('answer_needs').select('answer_id, need_id').in('answer_id', chunk), ids) : [];
      Object.values(curAns).forEach(a => { a.needIds = links.filter(l => l.answer_id === a.id).map(l => l.need_id); });
      if (cur) { const { data: pl } = await sb().from('action_plans').select('status').eq('assessment_id', cur.id).maybeSingle(); setPlanStatus(pl?.status || null); }
      setSubject(s); setAssessments(sorted); setCurrent(cur); setBank(b); setAllAnswers(all); setAnswers({ ...curAns });
    })();
  }, [query.id, staff.loading, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = useMemo(() => bank ? sectionProgress(bank.sections, bank.questions, answers) : [], [bank, answers]);

  // Écriture d'un ou plusieurs champs d'une réponse : seules les colonnes modifiées sont envoyées (journalisé par la base)
  const saveAnswer = async (q, patch) => {
    const prev = answers[q.id] || {};
    const row = { ...patch };
    if ('code' in row && !['1', '2'].includes(row.code)) row.support = null;
    setAnswers(a => ({ ...a, [q.id]: { ...prev, ...a[q.id], ...row } }));
    const { data, error } = await sb().from('answers')
      .upsert({ assessment_id: current.id, question_id: q.id, ...row }, { onConflict: 'assessment_id,question_id' }).select('id, edited_by_coach').single();
    if (error) { setMsg('server_error'); throw error; }
    setAnswers(a => ({ ...a, [q.id]: { ...a[q.id], id: data.id, edited_by_coach: data.edited_by_coach, needIds: a[q.id]?.needIds || [] } }));
    return data.id;
  };

  // Mise à jour immédiate à l'écran, puis enregistrement ; retour en arrière en cas d'échec
  const updateAssessment = async patch => {
    const before = current;
    const apply = c => ({ ...c, ...patch });
    setCurrent(apply); setAssessments(list => list.map(a => (a.id === before.id ? apply(a) : a)));
    const { error } = await sb().from('assessments').update(patch).eq('id', before.id);
    if (error) { setCurrent(before); setAssessments(list => list.map(a => (a.id === before.id ? before : a))); setMsg('server_error'); throw error; }
    if (patch.session_status === 'done') staffApi('sync_assessment', { assessmentId: before.id }).catch(() => {});   // session terminée : envoyée à Airtable
  };

  const action = async (name, body) => {
    setMsg('');
    try { const r = await staffApi(name, { ...body, lang }); if (r.url) setLink(r.url); reload(); return r; }
    catch (e) { setMsg(e.message); }
  };

  if (msg === 'forbidden') return <Layout><p className="error">{t('errors.forbidden')}</p></Layout>;
  if (!subject || !bank) return <Loader full />;

  // Profil : une série par type d'évaluation (clés normalisées), valeurs provisoires incluses
  const series = buildSeries({ assessments, allAnswers, bank, t });

  const hasWork = Object.values(answers).some(a => String(a.coach_notes || '').trim() || String(a.coach_action || '').trim());
  const stage = stageOf({ assessment: current, plan: planStatus ? { status: planStatus } : null, hasWork });
  const project = (staff.projects || []).find(p => p.id === subject.project.id) || subject.project;
  const submitted = !!current && current.status !== 'in_progress';
  const profileIncomplete = ['country', 'org_type', 'org_size'].some(k => !subject[k]) || !contactName(subject);
  const meta = [
    safeStr(subject.email), subject.country ? countryName(subject.country, lang) : '', subject.org_type ? orgTypeLabel({ org_types: subject.project.org_types }, subject.org_type, lang, t) : '',
    subject.org_size ? t(`profile.opt.org_size.${subject.org_size}`) : '', `${t('ux.coach_lc')} : ${fullName(subject.coach) || t('ux.not_assigned')}`,
  ].filter(Boolean).join(' · ');
  const onSubjectSave = async f => {
    const prof = cleanOrgProfile(f);   // mêmes règles que côté organisation ; la base les contrôle aussi (migration 0025)
    if (prof.error) throw new Error('invalid_org_profile');
    const { error } = await sb().from('subjects').update({
      contact_first_name: f.contact_first_name.trim(), contact_last_name: f.contact_last_name.trim(),
      country: f.country || null, org_type: f.org_type || null, org_size: f.org_size || null, ...prof.out }).eq('id', subject.id);
    if (error) throw new Error('server_error');
    reload();
  };
  const view = tab === 'settings' || !current ? 'settings' : tab;
  return (
    <StaffShell staff={staff} project={project} active="cohort" title={safeStr(subject.name)}
      crumbs={[{ label: t('staff.tab_cohort'), href: `/staff?p=${subject.project.id}&tab=cohort` }, { label: safeStr(subject.name) }]}>
      <PageHeader title={safeStr(subject.name)}
        badge={current ? <span className="sx-badge">{t(`eval.${current.type}`)}</span> : null}
        sub={<>
          {meta}{contactName(subject) ? <> · {contactName(subject)}</> : null} · <button type="button" className="sx-link accent" onClick={() => setEditing(true)}>{t('profile.edit')}</button>
          {profileIncomplete ? <> · <span className="sx-remind">{t('profile.to_complete')}</span></> : null}
        </>}
        actions={<>
          {assessments.length > 1 ? (
            <select className="sx-evalpick" aria-label={t('cohort.evaluation')} value={current?.id || ''} onChange={e => { setCurrent(assessments.find(a => a.id === e.target.value)); reload(); }}>
              {assessments.map(a => <option key={a.id} value={a.id}>{t(`eval.${a.type}`)} · {new Date(a.created_at).toLocaleDateString(lang)}</option>)}
            </select>
          ) : null}
          {current ? <StageBadge stage={stage} date={current.session_date} /> : null}
        </>} />
      {msg && msg !== 'forbidden' ? <p className="error">{msg.startsWith('load_failed:') ? t('errors.load_failed', { msg: msg.slice(12) }) : t(`errors.${msg}`)}</p> : null}

      <div className="sx-tabs" role="tablist" aria-label={t('stage.title')}>
        {current ? STEPS.map((k, i) => {
          const done = k === 'recap' ? submitted : k === 'share' ? stage === 'shared' : false;
          return (
            <button key={k} type="button" role="tab" data-tour={`subject-tab-${k}`} aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => goTab(k)}>
              <span className={`sx-stepnum ${done ? 'done' : ''}`} aria-hidden="true">{done ? '✓' : i + 1}</span>{t(`ux.step_${k}`)}{done ? <span className="sr">{` (${t('ux.done')})`}</span> : null}
            </button>
          );
        }) : null}
        <span className="grow" />
        <MoreMenu label={t('ux.org_settings')} items={[
          { label: t('subject.tab_settings'), onClick: () => goTab('settings') },
          { label: t('profile.edit'), onClick: () => setEditing(true) },
        ]} />
      </div>

      {view === 'settings' ? (
        <>
          <h2 className="sx-h2">{t('subject.tab_settings')}</h2>
          <SettingsTab assessment={current} link={link} onAction={action} onUpdate={updateAssessment}
            onCreateAssessment={type => action('create_assessment', { subjectId: subject.id, type })}
            subject={subject} owner={staff.isOwner(subject.project.id)}
            onSubjectUpdate={async patch => {
              const { data, error } = await sb().from('subjects').update(patch).eq('id', subject.id).select('facilitator, facilitator_id').maybeSingle();
              if (error) throw error;
              if (!data) throw new Error('forbidden');   // aucune ligne modifiée : pas le droit
              setSubject(s => ({ ...s, ...patch, ...data }));
            }} />
          {staff.isOwner(subject.project.id) ? (
            <DangerZone subject={subject} assessment={current} assessments={assessments} bank={bank} answers={answers}
              onDeleted={r => {
                if (r?.subject_deleted) return router.push(`/staff?p=${subject.project.id}&tab=cohort`);
                setCurrent(null); setLink(''); reload();
              }} />
          ) : null}
        </>
      ) : view === 'recap' ? (
        <>
        <OrgProfileCard subject={subject} />
        <Recap bank={bank} progress={progress} answers={answers} series={series} assessment={current} saveAnswer={saveAnswer}
          stage={stage} hasWork={hasWork} onUpdate={updateAssessment} goTab={goTab} />
        </>
      ) : view === 'session' ? (
        <SessionTab stage={stage} hasWork={hasWork} onUpdate={updateAssessment} bank={bank} answers={answers} assessment={current} goPlan={() => goTab('plan')} />
      ) : view === 'share' ? (
        <ShareTab assessment={current} onUpdate={updateAssessment} onAction={action} link={link} onStatus={setPlanStatus} />
      ) : (
        <PlanEditor assessment={current} bank={bank} answers={answers} onStatus={setPlanStatus} />
      )}

      {editing ? (
        <Modal title={t('profile.title')} onClose={() => setEditing(false)} wide>
          <OrgInfoForm startEditing onDone={() => setEditing(false)} countries={subject.project.countries} orgTypes={subject.project.org_types || []} value={subject} onSave={onSubjectSave} />
        </Modal>
      ) : null}
    </StaffShell>
  );
}
