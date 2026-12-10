// Bloc 5 : comparaison par segment. Carte de chaleur (une ligne par groupe + « Ensemble », une colonne par section notée).
// Groupes de moins de 10 organisations : grisés, mention « indicatif », jamais exclus. Chaque case affiche son effectif (n=…) ;
// une case de moins de CFG.minCell organisations avec score est signalée ⚠, jamais masquée. Le tableau peut être inversé
// (sections en lignes, groupes en colonnes).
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

export default function SegmentHeatmap({ view, table, ctx, onBy, flip = false, onFlip }) {
  const { t, lang, label, project, type } = ctx;
  const by = view.segBy, seg = view.segments, sections = view.model.sections.filter(s => s.kind !== 'data');
  const showGuided = ['facilitator', 'coach'].includes(by);
  const keys = PROFILE_KEYS.filter(k => k !== 'country' || view.model.options.country.length > 1);
  const cell = (c, rowKey, group, title, colKey) => {
    const id = `hc-${rowKey}-${colKey}`.replace(/[^\w-]/g, '_');
    const band = bandOf(c.value ?? null);
    const val = c.value === null ? '—' : `${fmtScore(c.value, lang)}${c.provisional ? '*' : ''}`;
    const lowTxt = c.low ? t('analytics.tip_low', { n: CFG.minCell }) : '';
    return (
      <td key={colKey} className={`hcell${c.value === null ? ' empty' : ''}`} style={{ background: heatColor(c.value) }} tabIndex={0} aria-describedby={id}
        onMouseEnter={e => placeTip(e.currentTarget)} onFocus={e => placeTip(e.currentTarget)}
        onMouseLeave={hideTip} onBlur={hideTip}>
        {band ? <span className="hmark" aria-hidden="true">{BAND_MARKS[band]}</span> : null}{val}
        <span className="hn">{c.low ? <span className="hlow" aria-label={lowTxt}>⚠ </span> : null}(n={c.n})</span>
        <span className="htip" role="tooltip" id={id}>
          <b>{title}</b>
          <span>{group}</span>
          <span>{t('analytics.tip_score')} : {val}{band ? ` (${t(`analytics.band_${band}`)})` : ''}</span>
          {c.provisional ? <span className="muted">{t('analytics.tip_provisional')}</span> : null}
          <span>{t('analytics.tip_answers', { n: c.n, total: c.total })}</span>
          {c.low ? <span className="warn">⚠ {lowTxt}</span> : null}
          {c.support ? <span>{t('analytics.tip_support', { n: c.support })}</span> : null}
        </span>
      </td>
    );
  };
  // Colonnes notées (sections puis Global) et groupes (lignes de segment puis Ensemble)
  const cols = [...sections.map(s => ({ id: s.id, short: `S${s.idx}`, title: `S${s.idx} ${pick(s, 'name', lang)}`, cellOf: r => r.cells[s.id] })),
    { id: 'global', short: t('analytics.col_global'), title: t('analytics.col_global'), cellOf: r => r.globalCell }];
  const groups = [...seg.rows.map(r => ({ r, name: label(by, r.key), total: false })), { r: seg.total, name: t('analytics.all'), total: true }];
  const groupHead = g => <>{g.name}{g.r.small && !g.total ? <span className="pill grey">{t('analytics.indicative')}</span> : null}</>;
  const row = g => (
    <tr key={g.r.key} className={`${g.r.small && !g.total ? 'small' : ''} ${g.total ? 'total' : ''}`}>
      <th scope="row">{groupHead(g)}</th>
      {cols.map(c => cell(c.cellOf(g.r), g.r.key, g.name, c.title, c.id))}
      <td className="right">{g.r.n}</td>
    </tr>
  );
  const flipRow = c => (
    <tr key={c.id} className={c.id === 'global' ? 'total' : ''}>
      <th scope="row" title={c.title}>{c.id === 'global' ? c.short : c.title}</th>
      {groups.map(g => cell(c.cellOf(g.r), g.r.key, g.name, c.title, `${c.id}-${g.r.key}`))}
    </tr>
  );
  return (
    <Block id="a-segments" title={t('analytics.b5_title')} hint={t('analytics.b5_hint', { n: CFG.minGroup })} table={table} csvName={csvFile(project, `segments-${by}`, type)}
      actions={(<>
        <label className="inline acheck"><input type="checkbox" checked={flip} onChange={e => onFlip(e.target.checked)} />{t('analytics.flip')}</label>
        <label className="inline">{t('analytics.compare_by')}
          <select value={by} onChange={e => onBy(e.target.value)}>
            {keys.map(k => <option key={k} value={k}>{t(`analytics.by_${k}`)}</option>)}
          </select>
        </label>
      </>)}>
      <div className="scroll"><table className={`table aheat${flip ? ' flip' : ''}`}>
        {flip ? (<>
          <thead><tr>
            <th>{t('analytics.col_section')}</th>
            {groups.map(g => <th key={g.r.key} className={`center${g.r.small && !g.total ? ' small' : ''}`}>{groupHead(g)}<div className="muted small">n={g.r.n}</div></th>)}
          </tr></thead>
          <tbody>{cols.map(flipRow)}</tbody>
        </>) : (<>
          <thead><tr>
            <th>{t(`analytics.by_${by}`)}</th>
            {cols.map(c => <th key={c.id} className="center" title={c.title}>{c.short}</th>)}
            <th className="right">{t('analytics.col_n')}</th>
          </tr></thead>
          <tbody>{groups.map(row)}</tbody>
        </>)}
      </table></div>
      <p className="small muted aheat-legend">
        {CFG.bands.map(b => <span key={b.key}><span className="hswatch" style={{ background: heatColor(b.min) }} aria-hidden="true">{BAND_MARKS[b.key]}</span>{t(`analytics.band_${b.key}`)}</span>)}
        <span>{t('analytics.legend_provisional')}</span>
        <span>{t('analytics.legend_low', { n: CFG.minCell })}</span>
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
