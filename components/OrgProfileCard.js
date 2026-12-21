// Profil déclaratif de l'organisation, en lecture (fiche staff, Récapitulatif). Champ vide : tiret.
import { useI18n } from '../lib/i18n';

export default function OrgProfileCard({ subject }) {
  const { t } = useI18n();
  const s = subject || {};
  const dash = '–';
  const num = v => (v === null || v === undefined || v === '' ? dash : String(v));
  const txt = v => (String(v || '').trim() ? <span style={{ whiteSpace: 'pre-wrap' }}>{String(v)}</span> : dash);
  return (
    <section className="card">
      <h2>{t('profile.card_title')}</h2>
      <p className="muted small">{t('profile.declared')}</p>
      <dl className="kv">
        <dt>{t('profile.label.history')}</dt><dd>{txt(s.history)}</dd>
        <dt>{t('profile.label.founded_year')}</dt><dd>{num(s.founded_year)}</dd>
        <dt>{t('profile.label.budget_band')}</dt><dd>{s.budget_band ? t(`profile.opt.budget_band.${s.budget_band}`) : dash}</dd>
        <dt>{t('profile.label.main_funders')}</dt><dd>{txt(s.main_funders)}</dd>
        <dt>{t('profile.label.projects_done')}</dt><dd>{num(s.projects_done)}</dd>
        <dt>{t('profile.label.projects_ongoing')}</dt><dd>{num(s.projects_ongoing)}</dd>
        <dt>{t('profile.label.projects_ongoing_list')}</dt><dd>{txt(s.projects_ongoing_list)}</dd>
      </dl>
    </section>
  );
}
