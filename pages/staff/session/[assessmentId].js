// Écran de séance d'accompagnement : plein écran, hors du dashboard.
// Gauche : questions « appui demandé » groupées par section ;
// Centre : une question à la fois, bloc Markdown H2 (Notes / Actions / Responsable) parsé vers answers.coach_* ;
// Droite : récapitulatif = lignes du plan dans l'ordre choisi (flèches haut/bas), persistant action_plans.items.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Head from 'next/head';
import { LangToggle } from '../../../components/Layout';
import SessionAgenda from '../../../components/staff/SessionAgenda';
import SessionNotes from '../../../components/staff/SessionNotes';
import SessionRecap from '../../../components/staff/SessionRecap';
import { useI18n, pick } from '../../../lib/i18n';
import { useStaff } from '../../../lib/useStaff';
import { sb, staffApi } from '../../../lib/supabase';
import { loadBank } from '../../../lib/bank';
import { safeStr } from '../../../lib/safe';
import { planRows, wanted } from '../../../lib/plan';
import appConfig from '../../../app.config';

export default function SessionPage() {
  const router = useRouter();
  const { assessmentId } = router.query;
  const { t, lang } = useI18n();
  const staff = useStaff();

  const [assessment, setAssessment] = useState(null);
  const [subject, setSubject] = useState(null);
  const [project, setProject] = useState(null);
  const [bank, setBank] = useState(null);
  const [answers, setAnswers] = useState({});
  const [plan, setPlan] = useState({ items: [], status: 'draft' });
  const [selectedId, setSelectedId] = useState(null);
  const [savingItems, setSavingItems] = useState(false);
  const [msg, setMsg] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [scope, setScope] = useState('support');
  const [moreOpen, setMoreOpen] = useState(false);   // mobile : date, compteur et langue dans un menu « ⋯ »
  const [pane, setPane] = useState('notes');       // mobile/tablette : onglet affiché (questions | notes | plan)   // 'support' : appui demandé ; 'all' : toutes les questions
  const planTimer = useRef(null);
  const unlocked = useRef(false);   // plan validé/partagé : remis en brouillon après confirmation

  // Chargement
  useEffect(() => {
    if (!assessmentId || staff.loading) return;
    (async () => {
      const { data: a } = await sb().from('assessments')
        .select('*, subject:subjects(name, project:projects(id, name, framework_id))').eq('id', assessmentId).maybeSingle();
      if (!a) return setMsg('forbidden');
      const [b, { data: ans }, { data: pl }] = await Promise.all([
        loadBank(sb(), a.subject.project.framework_id, a.id, a.subject.project.id),
        sb().from('answers').select('*').eq('assessment_id', a.id),
        sb().from('action_plans').select('items, status').eq('assessment_id', a.id).maybeSingle(),
      ]);
      const map = {};
      (ans || []).forEach(r => { map[r.question_id] = r; });
      setAssessment(a); setSubject(a.subject); setProject(a.subject.project); setBank(b); setAnswers(map);
      setPlan({ items: Array.isArray(pl?.items) ? pl.items : [], status: pl?.status || 'draft' });
    })();
  }, [assessmentId, staff.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Questions de la séance, dans l'ordre des sections (sections libres exclues)
  const allQs = useMemo(() => {
    if (!bank) return [];
    const bySec = new Map();
    (bank.sections || []).filter(s => s.kind !== 'data').forEach(s => bySec.set(s.id, s.idx));
    return (bank.questions || []).filter(q => bySec.has(q.section_id))
      .sort((a, b) => bySec.get(a.section_id) - bySec.get(b.section_id) || String(a.code || '').localeCompare(String(b.code || '')));
  }, [bank]);
  // Questions « appui demandé » : base du compteur et de « Terminer la séance »
  const supportQs = useMemo(() => allQs.filter(q => answers[q.id]?.support), [allQs, answers]);
  // Liste affichée à gauche et parcourue avec ← → ; la question ouverte reste visible même si on décoche l'appui
  const navQs = useMemo(() => (scope === 'all' ? allQs : allQs.filter(q => answers[q.id]?.support || q.id === selectedId)), [scope, allQs, answers, selectedId]);

  // Ouverture directe sur une question : /staff/session/<id>?q=<code ou id> (lien « Modifier » du plan)
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || !allQs.length || !router.isReady) return;
    deepLinked.current = true;
    const want = typeof router.query.q === 'string' ? router.query.q : '';
    const hit = want ? allQs.find(q => q.code === want || q.id === want) : null;
    if (hit) { setSelectedId(hit.id); if (!answers[hit.id]?.support) setScope('all'); }
  }, [allQs, router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (deepLinked.current && !selectedId && navQs.length) setSelectedId(navQs[0].id); }, [navQs, selectedId]);

  const selected = selectedId ? (bank?.questions || []).find(q => q.id === selectedId) : null;
  const section = selected ? (bank?.sections || []).find(s => s.id === selected.section_id) : null;
  const curIdx = selected ? navQs.findIndex(q => q.id === selected.id) : -1;

  // Plan déjà validé ou partagé : toute modification le remet en brouillon, après confirmation.
  // Renvoie false si le coach annule.
  const unlock = useCallback(() => {
    if (unlocked.current || !['validated', 'shared'].includes(plan.status)) return true;
    if (!window.confirm(t(plan.status === 'shared' ? 'session.v1.unlock_shared' : 'session.v1.unlock_validated'))) return false;
    unlocked.current = true;
    setPlan(cur => {
      const next = { ...cur, status: 'draft' };
      sb().from('action_plans').upsert({ assessment_id: assessmentId, items: next.items, status: 'draft' }, { onConflict: 'assessment_id' })
        .then(({ error }) => { if (!error) staffApi('sync_assessment', { assessmentId }).catch(() => {}); });   // Airtable : statut du plan à jour
      return next;
    });
    return true;
  }, [plan.status, assessmentId, t]);
  const [noteRev, setNoteRev] = useState(0);   // force la carte centrale à recharger les valeurs enregistrées si le coach annule

  // Sauvegarde d'une question : parse vers coach_notes / coach_action / coach_owner
  const saveQuestion = useCallback(async (q, patch) => {
    if (!unlock()) { setNoteRev(n => n + 1); return; }
    const prev = answers[q.id] || {};
    const row = { assessment_id: assessmentId, question_id: q.id, ...patch };
    const { data, error } = await sb().from('answers')
      .upsert(row, { onConflict: 'assessment_id,question_id' }).select('id, edited_by_coach').single();
    if (error) return setMsg('server_error');
    setAnswers(prevMap => ({ ...prevMap, [q.id]: { ...prev, ...patch, id: data.id, edited_by_coach: data.edited_by_coach } }));
    // S'il y a du contenu, s'assurer qu'une ligne du plan existe
    if (wanted({ ...prev, ...patch })) ensureInPlan(q.id);
  }, [answers, assessmentId, unlock]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ligne du plan
  const persistPlan = useCallback(next => {
    setPlan(next);
    setSavingItems(true);
    clearTimeout(planTimer.current);
    planTimer.current = setTimeout(async () => {
      const { error } = await sb().from('action_plans')
        .upsert({ assessment_id: assessmentId, items: next.items, status: next.status }, { onConflict: 'assessment_id' });
      setSavingItems(false);
      if (error) setMsg('server_error');
    }, 500);
  }, [assessmentId]);

  const ensureInPlan = useCallback(qid => {
    setPlan(cur => {
      if (cur.items.some(i => i.questionId === qid)) return cur;
      const next = { ...cur, items: [...cur.items, { questionId: qid, due: '', kept: true }] };
      clearTimeout(planTimer.current);
      planTimer.current = setTimeout(async () => {
        await sb().from('action_plans').upsert({ assessment_id: assessmentId, items: next.items, status: next.status }, { onConflict: 'assessment_id' });
      }, 500);
      return next;
    });
  }, [assessmentId]);

  // Récap : items dans l'ordre du plan + le reste (questions touchées mais pas encore classées) à la fin
  const recapItems = useMemo(() => {
    if (!bank) return [];
    const touched = (bank.questions || []).filter(q => wanted(answers[q.id])).map(q => q.id);
    const known = new Set(plan.items.map(i => i.questionId));
    const head = plan.items.filter(i => touched.includes(i.questionId));
    const tail = touched.filter(id => !known.has(id)).map(id => ({ questionId: id, due: '', kept: true }));
    return [...head, ...tail];
  }, [bank, answers, plan.items]);

  // Les lignes connues mais absentes du récap (sans contenu) sont conservées en fin de liste
  const withRest = next => [...next, ...plan.items.filter(i => !next.some(x => x.questionId === i.questionId))];
  const reorder = next => { if (unlock()) persistPlan({ ...plan, status: unlocked.current ? 'draft' : plan.status, items: withRest(next) }); };
  const toggleKept = qid => {
    if (!unlock()) return;
    const items = withRest(recapItems).map(i => (i.questionId === qid ? { ...i, kept: i.kept === false } : i));
    persistPlan({ ...plan, status: unlocked.current ? 'draft' : plan.status, items });
  };

  const setDue = useCallback((qid, due) => {
    if (!unlock()) { setNoteRev(n => n + 1); return; }
    setPlan(cur => {
      const exists = cur.items.some(i => i.questionId === qid);
      const items = exists
        ? cur.items.map(i => i.questionId === qid ? { ...i, due } : i)
        : [...cur.items, { questionId: qid, due, kept: true }];
      const next = { ...cur, items };
      clearTimeout(planTimer.current);
      planTimer.current = setTimeout(async () => {
        await sb().from('action_plans').upsert({ assessment_id: assessmentId, items: next.items, status: next.status }, { onConflict: 'assessment_id' });
      }, 500);
      return next;
    });
  }, [assessmentId, unlock]);

  const doneCount = useMemo(() => supportQs.filter(q => wanted(answers[q.id])).length, [supportQs, answers]);
  const allCovered = supportQs.length > 0 && doneCount === supportQs.length;

  const finishSession = async () => {
    setFinishing(true);
    await sb().from('assessments').update({ session_status: 'done' }).eq('id', assessmentId);
    staffApi('sync_assessment', { assessmentId }).catch(() => {});
    router.replace(`/staff/subject/${assessment.subject_id}?tab=plan`);
  };
  const pauseSession = async () => {
    setFinishing(true);
    await sb().from('assessments').update({ session_status: 'in_progress' }).eq('id', assessmentId);
    router.replace(`/staff/subject/${assessment.subject_id}?tab=session`);
  };

  // Choisir une question (liste ou plan) ramène sur sa note (onglets mobiles)
  const openQuestion = id => { setSelectedId(id); setPane('notes'); };

  if (msg === 'forbidden') return <main className="page"><p className="error">{t('errors.forbidden')}</p></main>;
  if (!assessment || !bank) return (
    <div className="sess-enter" role="status" aria-live="polite">
      <div className="sess-enter-orbs" aria-hidden="true">
        <span className="sess-enter-orb a" /><span className="sess-enter-orb b" />
      </div>
      <p className="sess-enter-title">{t('session.v1.entering')}</p>
      <p className="sess-enter-sub">{t('session.v1.entering_sub')}</p>
      <span className="sess-enter-bar" aria-hidden="true"><span /></span>
    </div>
  );

  return (
    <div className="sess-mode">
      <Head><title>{t('session.v1.title')} · {safeStr(subject.name)}</title></Head>

      <header className="sess-topbar">
        <Link className="sess-exit" href={`/staff/subject/${assessment.subject_id}?tab=session`} aria-label={t('session.v1.exit')}>
          <span aria-hidden="true">✕</span>
        </Link>
        <div className="sess-top-ctx">
          <p className="sess-top-eyebrow">{t('session.v1.title')} · {safeStr(project?.name)}</p>
          <h1 className="sess-top-title">{safeStr(subject.name)}</h1>
        </div>
        <button type="button" className="sess-top-morebtn" aria-label={t('session.v1.more')} aria-expanded={moreOpen} onClick={() => setMoreOpen(v => !v)}>
          <span aria-hidden="true">⋯</span>
        </button>
        <div className={`sess-top-more ${moreOpen ? 'open' : ''}`}>
          <label className="sess-top-date">
            <span className="muted small">{t('session.v1.date')}</span>
            <input type="date" value={assessment.session_date || ''} onChange={async e => {
              const v = e.target.value || null;
              setAssessment(x => ({ ...x, session_date: v }));
              await sb().from('assessments').update({ session_date: v }).eq('id', assessmentId);
            }} />
          </label>
          <div className="sess-top-stats muted small">
            {supportQs.length ? t('session.v1.counter_questions', { n: doneCount, total: supportQs.length }) : t('session.v1.no_support')}
          </div>
          <LangToggle />
        </div>
        {allCovered
          ? <button type="button" className="btn primary sess-top-finish" onClick={finishSession} disabled={finishing}>{t('session.v1.finish')}</button>
          : <button type="button" className="btn sess-top-finish" onClick={pauseSession} disabled={finishing}>{t('session.v1.pause')}</button>}
      </header>

      <div className={`sess-canvas pane-${pane}`}>
        <SessionAgenda bank={bank} answers={answers} questions={navQs} scope={scope} onScope={setScope} selectedId={selectedId} onSelect={openQuestion} />
        <SessionNotes key={noteRev} question={selected} answer={selected ? answers[selected.id] : null} section={section}
          due={selected ? (plan.items.find(i => i.questionId === selected.id)?.due || '') : ''}
          onSaveAnswer={patch => selected && saveQuestion(selected, patch)}
          onToggleSupport={v => selected && saveQuestion(selected, { support: v })}
          onSaveDue={due => selected && setDue(selected.id, due)}
          onPrev={() => setSelectedId(navQs[Math.max(0, curIdx - 1)]?.id || null)}
          onNext={() => setSelectedId(navQs[Math.min(navQs.length - 1, curIdx + 1)]?.id || null)}
          hasPrev={curIdx > 0} hasNext={curIdx >= 0 && curIdx < navQs.length - 1}
          position={curIdx + 1} total={navQs.length} />
        <SessionRecap items={recapItems} bank={bank} answers={answers} onReorder={reorder} onToggleKept={toggleKept}
          selectedId={selectedId} onSelect={openQuestion} />
      </div>

      <nav className="sess-tabs" aria-label={t('session.v1.tabs_label')}>
        {[['questions', t('session.v1.tab_questions'), navQs.length], ['notes', t('session.v1.tab_notes'), null], ['plan', t('session.v1.tab_plan'), recapItems.length]].map(([k, label, n]) => (
          <button key={k} type="button" className={pane === k ? 'on' : ''} aria-pressed={pane === k} onClick={() => setPane(k)}>
            {label}{n ? <span className="sess-tab-n">{n}</span> : null}
          </button>
        ))}
      </nav>
    </div>
  );
}
