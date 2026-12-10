// Chargement : trois points animés (et le texte pour les lecteurs d'écran). full : plein écran, logo au centre.
import { useI18n } from '../../lib/i18n';
import appConfig from '../../app.config';

export default function Loader({ full = false, inline = false }) {
  const { t } = useI18n();
  const dots = <span className="sx-dots" aria-hidden="true"><i /><i /><i /></span>;
  if (inline) return <span className="sx-loader inline" role="status">{dots}<span className="sr">{t('common.loading')}</span></span>;
  if (full) {
    return (
      <div className="sx sx-fullload" role="status">
        {appConfig.logoUrl ? <img src={appConfig.logoUrl} alt="" /> : null}
        {dots}<span className="sr">{t('common.loading')}</span>
      </div>
    );
  }
  return <div className="sx-loader" role="status">{dots}<span className="sr">{t('common.loading')}</span></div>;
}
