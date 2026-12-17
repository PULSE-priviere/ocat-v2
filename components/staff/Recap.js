// Récapitulatif : bandeau « Prochaine étape », profil par section (barres empilées, radar en option), réponses triées
import { useState } from 'react';
import { useI18n, pick } from '../../lib/i18n';
import dynamic from 'next/dynamic';
import DataAnswers from './DataAnswers';
import NextStep from './NextStep';
import { safeStr, safeNum } from '../../lib/safe';
import { sectionDisplay, globalDisplay, completion, byAnswer } from '../../lib/scoring';

const ProfileCharts = dynamic(() => import('../ProfileCharts'), { ssr: false });

const PARTS = [['3', 'in_place'], ['2', 'partial'], ['1', 'not_in_place'], ['NA', 'na']];

export default function Recap({ bank, progress, answers, series, assessment, saveAnswer, stage, hasWork, onUpdate, goTab }) {
  const { t, lang } = useI18n();
  const [radar, setRadar] = useState(false);
  const scored = progress.filter(p => p.section.kind !== 'data');
  const dataSecs = bank.sections.filter(s => s.kind === 'data');
  const g = globalDisplay(progress);
  const anyProvisional = g.provisional || progress.some(p => sectionDisplay(p).provisional);
  const fmt = x => (safeNum(x.value) !== null ? <>{x.value.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{x.provisional ? <span className="prov" title={t('sheet.provisional_note')}>*</span> : null}</> : '—');
  const comp = completion(progress);
  return (
    <>
      <NextStep stage={stage} assessment={assessment} bank={bank} answers={answers} hasWork={hasWork} onUpdate={onUpdate} goTab={goTab} completion={comp} />
      <section className="card" data-tour="recap-profile">
        <div className="sx-cardhead wrap">
          <h2>{t('ux.profile_by_section')}</h2>
          <span className="sx-help">{t('sheet.global')} : <b className="sx-strong">{fmt(g)}</b> · {comp} %</span>
          <span className="grow" />
          {radar ? null : (
            <div className="sx-legend" aria-hidden="true">
              {PARTS.map(([c, k]) => <span key={c}><i data-c={c} />{t(`ux.part_${k}`)}</span>)}
            </div>
          )}
          <div className="sx-segm small" role="group" aria-label={t('ux.view')}>
            <button type="button" data-tour="recap-bars" aria-pressed={!radar} onClick={() => setRadar(false)}>{t('ux.view_bars')}</button>
            <button type="button" data-tour="recap-radar" aria-pressed={radar} onClick={() => setRadar(true)}>{t('ux.view_radar')}</button>
          </div>
        </div>
        {radar ? (
          <>
            <p className="sx-help">{t('recap.profile_hint')}</p>
            <ProfileCharts progress={progress} series={series} showNumbers />
          </>
        ) : (
          <div className="sx-sections">
            {scored.map(p => {
              const total = p.total || 1;
              const d = sectionDisplay(p);
              return (
                <div key={p.section.id} className="sx-secrow">
                  <div className="sx-secname" title={pick(p.section, 'name', lang)}><span className="sx-seccode">{p.section.idx}</span>{pick(p.section, 'name', lang)}</div>
                  <div className="sx-stackbar" role="img" aria-label={PARTS.map(([c, k]) => `${t(`ux.part_${k}`)} ${p.counts[c]}`).join(', ')}>
                    {PARTS.map(([c]) => (p.counts[c] ? <i key={c} data-c={c} style={{ flex: p.counts[c] / total }} title={`${p.counts[c]}`} /> : null))}
                    {p.total - p.done > 0 ? <i data-c="none" style={{ flex: (p.total - p.done) / total }} /> : null}
                  </div>
                  <div className="sx-num">{fmt(d)}</div>
                  <div className={`sx-secstatus ${p.status === 'complete' ? '' : 'warn'}`}>{p.status === 'complete' ? t('ux.sec_complete') : `${p.done}/${p.total}`}</div>
                </div>
              );
            })}
          </div>
        )}
        <p className="sx-help" style={{ marginTop: 16 }}>{t('sheet.score_rule')}{anyProvisional ? ` ${t('sheet.provisional_note')}` : ''}</p>
      </section>
      {dataSecs.length ? <DataAnswers sections={dataSecs} questions={bank.questions} answers={answers} saveAnswer={saveAnswer} /> : null}
      <section className="sx-acc">
        <h2>{t('ux.answers_by_section')}</h2>
        {bank.sections.filter(s => s.kind !== 'data').map(s => (
          <details key={s.id} className="acc" data-tour="recap-section">
            <summary>{s.idx}. {pick(s, 'name', lang)}{assessment.section_deepen?.[s.num] ? <span className="tag">{t('session.deepen_badge')}</span> : null}</summary>
            <ul className="rlist">{bank.questions.filter(q => q.section_id === s.id).sort(byAnswer(answers)).map(q => (
              <li key={q.id}>
                <span className={`chip c${answers[q.id]?.code || 'none'}`}>{answers[q.id]?.code ? t(`answer.short_${answers[q.id].code}`) : t('report.no_answer')}</span>
                <span>{pick(q, 'text', lang)}{answers[q.id]?.support ? <em className="tag">{t('report.support_requested')}</em> : null}</span>
                {answers[q.id]?.coach_notes ? <p className="coachnote">{safeStr(answers[q.id].coach_notes)}</p> : null}
              </li>
            ))}</ul>
          </details>
        ))}
      </section>
    </>
  );
}
