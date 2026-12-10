// Liens du formulaire à partager : le lien générique est réservé aux owners et à l'administrateur ; un coach ne voit que son lien personnel
import { useEffect, useState } from 'react';
import { useI18n } from '../../lib/i18n';

function CopyRow({ label, url, hint }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  return (
    <div className="copyrow">
      <label>{label}</label>
      <div className="linkrow"><code>{url}</code><button type="button" className="btn" onClick={copy}>{copied ? t('common.copied') : t('common.copy')}</button></div>
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export default function ShareLinks({ project, staff, onlyMine = false, heading = '' }) {
  const { t } = useI18n();
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  if (!project.public_active) return <div className="callout">{t('share.disabled')}</div>;
  const base = `${origin}/p/${project.public_slug}`;
  const isCoach = (staff.roles?.[project.id] || []).includes('coach');
  const isOwner = staff.isOwner ? staff.isOwner(project.id) : false;
  const showGeneric = !onlyMine && isOwner;
  return (
    <section className="sharebar">
      <p className="linktitle">{heading ? `${t('share.my_link')} · ${heading}` : t(showGeneric ? 'share.title' : 'share.my_link')}</p>
      <p className="small linknote">{t(showGeneric ? 'share.desc_owner' : 'share.my_hint')}</p>
      {showGeneric ? <CopyRow label={t('share.project_link')} url={base} /> : null}
      {isCoach ? <CopyRow label={t('share.my_link')} url={`${base}?coach=${staff.profile.id}`} hint={onlyMine ? '' : t('share.my_hint')} /> : null}
    </section>
  );
}
