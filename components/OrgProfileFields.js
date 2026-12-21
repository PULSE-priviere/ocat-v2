// Champs du profil déclaratif de l'organisation (facultatifs) : entrée publique et fiche organisation.
// value : valeurs sous forme de texte ; onChange(patch) reçoit les champs modifiés.
import { useI18n } from '../lib/i18n';
import appConfig from '../app.config';

export default function OrgProfileFields({ value, onChange }) {
  const { t } = useI18n();
  const cfg = appConfig.orgProfile, v = value || {};
  const year = new Date().getFullYear();
  const set = k => e => onChange({ [k]: e.target.value });
  const area = (k, rows) => (
    <label>{t(`profile.label.${k}`)}
      <textarea rows={rows} maxLength={cfg.maxLen[k]} value={v[k] || ''} onChange={set(k)} />
      <small className="muted">{t(`profile.hint.${k}`)} · {t('profile.chars', { n: (v[k] || '').length, max: cfg.maxLen[k] })}</small>
    </label>
  );
  return (
    <fieldset className="entry-org">
      <legend>{t('profile.about_title')}</legend>
      <p className="muted small">{t('profile.about_hint')} {t('profile.no_personal')}</p>
      {area('history', 4)}
      <label>{t('profile.label.founded_year')}
        <input type="number" inputMode="numeric" min={cfg.minYear} max={year} value={v.founded_year || ''} onChange={set('founded_year')} />
      </label>
      <label>{t('profile.label.budget_band')}
        <select value={v.budget_band || ''} onChange={set('budget_band')}>
          <option value="">{t('profile.choose')}</option>
          {cfg.budgetBands.map(b => <option key={b} value={b}>{t(`profile.opt.budget_band.${b}`)}</option>)}
        </select>
      </label>
      <label>{t('profile.label.main_funders')}
        <input maxLength={cfg.maxLen.main_funders} value={v.main_funders || ''} onChange={set('main_funders')} />
      </label>
      <label>{t('profile.label.projects_done')}
        <input type="number" inputMode="numeric" min="0" max={cfg.maxCount} value={v.projects_done ?? ''} onChange={set('projects_done')} />
      </label>
      <label>{t('profile.label.projects_ongoing')}
        <input type="number" inputMode="numeric" min="0" max={cfg.maxCount} value={v.projects_ongoing ?? ''} onChange={set('projects_ongoing')} />
      </label>
      {area('projects_ongoing_list', 4)}
    </fieldset>
  );
}
