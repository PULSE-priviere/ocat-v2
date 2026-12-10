// Bloc 5 : comparaison par segment. Carte de chaleur (une ligne par groupe + « Ensemble », une colonne par section notée).
// Groupes de moins de 10 organisations : grisés, mention « indicatif », jamais exclus.
// Chaque case suit lib/scoring.js (valeur provisoire marquée *), sa couleur suit les tranches de score et s'accompagne
// de la valeur et d'un symbole. Survol et focus clavier : infobulle sans aucun nom d'organisation.
import { Block, fmtScore, fmtPct, heatColor, BAND_MARKS, csvFile } from './ui';
import { PROFILE_KEYS, CFG, bandOf } from '../../../lib/analytics';
import { pick } from '../../../lib/i18n';

// L'infobulle est en position fixe pour ne pas être coupée par le cadre défilant du tableau (.scroll) :
// placée au-dessus de la case s'il y a la place, sinon en dessous, et gardée dans la fenêtre.
function placeTip(td) {
  const tip = td.querySelector('.htip');
  if (!tip) return;
  requestAnimationFrame(() => {
    const r = td.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, m = 8;
    const top = r.top - h - 6 >= m ? r.top - h - 6 : Math.min(r.bottom + 6, window.innerHeight - h - m);
    const left = Math.max(m, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - m));
    tip.style.top = `${Math.max(m, top)}px`;
    tip.style.left = `${left}px`;
    tip.style.visibility = 'visible';
  });
}

const hideTip = e => { const tip = e.currentTarget.querySelector('.htip'); if (tip) tip.style.visibility = 'hidden'; };

export default function SegmentHeatmap({ view, table, ctx, onBy }) {
  const { t, lang, label, project, type } = ctx;
  const by = view.segBy, seg = view.segments, sections = view.model.sections.filter(s => s.kind !== 'data');
  const showGuided = ['facilitator', 'coach'].includes(by);
  const keys = PROFILE_KEYS.filter(k => k !== 'country' || view.model.options.country.length > 1);
  const cell = (c, rowKey, group, title, colKey) => {
    const id = `hc-${rowKey}-${colKey}`.replace(/[^\w-]/g, '_');
    const band = bandOf(c.value ?? null);
    const val = c.value === null ? '—' : `${fmtScore(c.value, lang)}${c.provisional ? '*' : ''}`;
    return (
      <td key={colKey} className={`hcell${c.value === null ? ' empty' : ''}`} style={{ background: heatColor(c.value) }} tabIndex={0} aria-describedby={id}
        onMouseEnter={e => placeTip(e.currentTarget)} onFocus={e => placeTip(e.currentTarget)}
        onMouseLeave={hideTip} onBlur={hideTip}>
        {band ? <span className="hmark" aria-hidden="true">{BAND_MARKS[band]}</span> : null}{val}
        <span className="htip" role="tooltip" id={id}>
          <b>{title}</b>
          <span>{group}</span>
          <span>{t('analytics.tip_score')} : {val}{band ? ` (${t(`analytics.band_${band}`)})` : ''}</span>
          {c.provisional ? <span className="muted">{t('analytics.tip_provisional')}</span> : null}
          <span>{t('analytics.tip_answers', { n: c.n, total: c.total })}</span>
          {c.support ? <span>{t('analytics.tip_support', { n: c.support })}</span> : null}
        </span>
      </td>
    );
  };
  const row = (r, name, total) => (
    <tr key={r.key} className={`${r.small && !total ? 'small' : ''} ${total ? 'total' : ''}`}>
      <th scope="row">{name}{r.small && !total ? <span className="pill grey">{t('analytics.indicative')}</span> : null}</th>
      {sections.map(s => cell(r.cells[s.id], r.key, name, `S${s.idx} ${pick(s, 'name', lang)}`, s.id))}
      {cell(r.globalCell, r.key, name, t('analytics.col_global'), 'global')}
      <td className="right">{r.n}</td>
    </tr>
  );
  return (
    <Block id="a-segments" title={t('analytics.b5_title')} hint={t('analytics.b5_hint', { n: CFG.minGroup })} table={table} csvName={csvFile(project, `segments-${by}`, type)}
      actions={(
        <label className="inline">{t('analytics.compare_by')}
          <select value={by} onChange={e => onBy(e.target.value)}>
            {keys.map(k => <option key={k} value={k}>{t(`analytics.by_${k}`)}</option>)}
          </select>
        </label>
      )}>
      <div className="scroll"><table className="table aheat">
        <thead><tr>
          <th>{t(`analytics.by_${by}`)}</th>
          {sections.map(s => <th key={s.id} className="center" title={pick(s, 'name', lang)}>S{s.idx}</th>)}
          <th className="center">{t('analytics.col_global')}</th>
          <th className="right">{t('analytics.col_n')}</th>
        </tr></thead>
        <tbody>
          {seg.rows.map(r => row(r, label(by, r.key), false))}
          {row(seg.total, t('analytics.all'), true)}
        </tbody>
      </table></div>
      <p className="small muted aheat-legend">
        {CFG.bands.map(b => <span key={b.key}><span className="hswatch" style={{ background: heatColor(b.min) }} aria-hidden="true">{BAND_MARKS[b.key]}</span>{t(`analytics.band_${b.key}`)}</span>)}
        <span>{t('analytics.legend_provisional')}</span>
      </p>
      {showGuided ? (
        <div className="aguided">
          <p className="small"><b>{t('analytics.guided_title')}</b> <span className="muted">{t('analytics.guided_hint')}</span></p>
          <ul>{seg.rows.map(r => (
            <li key={r.key}><span>{label(by, r.key)}</span>
              <span className="bar inline"><span style={{ width: `${(r.guidedShare || 0) * 100}%` }} /></span>
              <b>{fmtPct(r.guidedShare, lang)}</b></li>
          ))}</ul>
        </div>
      ) : null}
    </Block>
  );
}
