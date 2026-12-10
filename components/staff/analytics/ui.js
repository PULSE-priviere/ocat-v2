// Petits éléments partagés par les blocs d'Analytics : formats, couleurs de score, carte de bloc avec bouton CSV
import { downloadCsv, datedName } from '../../../lib/csv';
import { csvRows, CFG, bandOf } from '../../../lib/analytics';
import { useI18n } from '../../../lib/i18n';
import Icon from '../../Icon';

export const fmtScore = (v, lang) => (v === null || v === undefined ? '—' : v.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const fmtPct = (v, lang, digits = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toLocaleString(lang, { maximumFractionDigits: digits })} %`);
export const fmtDiff = (v, lang) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${fmtScore(v, lang)}`);

// Échelle rouge → ambre → vert (comme la répartition des réponses ailleurs dans l'application)
export const BAND_COLORS = { b1: '#D64545', b2: '#E2A33B', b3: '#8CC084', b4: '#3F9A63' };
export const CODE_COLORS = { '1': '#D64545', '2': '#E2A33B', '3': '#3F9A63', NA: '#CBD2D9' };
export const bandColor = v => (v === null || v === undefined ? '#CBD2D9' : BAND_COLORS[bandOf(v)]);
// Fond de cellule de la carte de chaleur : une teinte claire par tranche de score (CFG.bands), pour que le texte reste lisible.
// La couleur n'est jamais seule : la case affiche aussi la valeur et un symbole de tranche (BAND_MARKS).
export const BAND_TINTS = { b1: '#F6C9C4', b2: '#FBE7BD', b3: '#DCEFD9', b4: '#C4E6CF' };
export const BAND_MARKS = { b1: '▼', b2: '▽', b3: '△', b4: '▲' };
export const heatColor = v => (v === null || v === undefined ? 'transparent' : BAND_TINTS[bandOf(v)]);

// Mini-barre empilée 1 / 2 / 3 (et N/A en gris)
export function Distribution({ counts, withNa = true }) {
  const keys = withNa ? ['1', '2', '3', 'NA'] : ['1', '2', '3'];
  const total = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!total) return <span className="muted">—</span>;
  return (
    <span className="distbar" title={keys.map(k => `${k}: ${counts[k] || 0}`).join(' · ')}>
      {keys.map(k => (counts[k] ? <span key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: CODE_COLORS[k] }} /> : null))}
    </span>
  );
}

// Carte d'un bloc : titre, aide, actions (CSV), contenu
export function Block({ id, title, hint, table, csvName, actions, children }) {
  const { t, lang } = useI18n();
  return (
    <section className="card ablock" id={id}>
      <div className="toolbar ablock-head">
        <h2>{title}</h2>
        {actions}
        {table ? (
          <button type="button" className="btn small" onClick={() => downloadCsv(csvName, csvRows(table, lang))} title={t('analytics.csv_hint')}>
            <Icon name="download" size={14} />CSV
          </button>
        ) : null}
      </div>
      {hint ? <p className="muted small ahint">{hint}</p> : null}
      {children}
    </section>
  );
}

export const csvFile = (project, block, type) => datedName([project.name, block, type], 'csv');
export const minGroup = CFG.minGroup;
