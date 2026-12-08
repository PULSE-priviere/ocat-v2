// Bloc 9 : résultats des sections libres propres au projet (sans score) — répartition, statistiques ou réponses libres
import Link from 'next/link';
import { Block, csvFile, fmtPct, fmtScore } from './ui';
import { dataTable } from '../../../lib/analytics';
import { pick } from '../../../lib/i18n';
import { safeStr } from '../../../lib/safe';

export default function DataSections({ view, ctx }) {
  const { t, lang, project, type } = ctx;
  const blocks = view.data;
  if (!blocks.length) return null;
  return (
    <Block id="a-data" title={t('analytics.b9_title')} hint={t('analytics.b9_hint')} table={dataTable(blocks, ctx)} csvName={csvFile(project, 'sections-projet', type)}>
      {blocks.map(({ section, questions }) => (
        <div key={section.id} className="adata-section">
          <h3>S{section.idx} · {pick(section, 'name', lang)}</h3>
          {questions.map(res => (
            <div key={res.question.id} className="adata-q">
              <p><b>{pick(res.question, 'text', lang)}</b> <span className="muted small">{t('analytics.d_answers', { n: res.n, total: res.total })}</span></p>
              {res.kind === 'options' ? (
                <ul className="adata-bars">
                  {res.rows.map(o => (
                    <li key={o.key}>
                      <span className="adata-label">{o.label}</span>
                      <span className="adata-track"><span style={{ width: `${(o.share || 0) * 100}%` }} /></span>
                      <span className="adata-val">{o.count} · {fmtPct(o.share, lang)}</span>
                    </li>
                  ))}
                  {res.other ? <li className="muted small">{t('analytics.d_other', { n: res.other })}</li> : null}
                </ul>
              ) : res.kind === 'number' ? (
                <p className="small">
                  {['mean', 'median', 'min', 'max', 'sum'].map(k => <span key={k} className="pill grey">{t(`analytics.d_${k}`)} : {fmtScore(res[k], lang)}</span>)}
                </p>
              ) : (
                <details>
                  <summary>{t('analytics.d_show_texts', { n: res.items.length })}</summary>
                  <ul className="acomments">{res.items.map((i, k) => (
                    <li key={`${i.subject.id}-${k}`}>
                      <div className="acm-head"><Link href={`/staff/subject/${i.subject.id}`}><b>{safeStr(i.subject.name)}</b></Link></div>
                      <p>{i.text}</p>
                    </li>
                  ))}</ul>
                </details>
              )}
            </div>
          ))}
        </div>
      ))}
    </Block>
  );
}
