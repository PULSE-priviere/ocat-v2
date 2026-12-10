// Onglet « Session » : bandeau de la séance (date, statut, ouverture) et lien vers le plan.
// Toute la saisie (notes, action, responsable, échéance, lignes du plan) se fait dans la page Séance.
// Le mode d'emploi (« Comment ça marche ? ») est dans l'aide, ouverte par l'icône « ? » de la barre du haut.
import { useI18n } from '../../lib/i18n';
import NextStep from './NextStep';

export default function SessionTab({ hasWork, onUpdate, bank, answers, assessment, goPlan, stage }) {
  const { t } = useI18n();
  return (
    <>
      <NextStep sessionOnly stage={stage} assessment={assessment} bank={bank} answers={answers} hasWork={hasWork} onUpdate={onUpdate} goTab={goPlan} />
      <p className="sx-help"><button type="button" className="sx-link" onClick={goPlan}>{t('session.see_plan')}</button></p>
    </>
  );
}
