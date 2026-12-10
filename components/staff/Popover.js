// Petits menus et popovers de l'espace équipe : fermeture au clic extérieur et à Échap, focus rendu au bouton
import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';

export function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const onKey = e => { if (e.key === 'Escape') { close(); ref.current?.querySelector('[aria-expanded]')?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

// Bouton qui ouvre un panneau. trigger : contenu du bouton ; children : fonction (close) => contenu
// Le panneau est positionné en « fixed » sous le bouton : il n'est jamais rogné par un conteneur qui défile (tableau)
export function Popover({ trigger, label, className = 'btn', align = 'left', panelClass = '', children, stop = false }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);
  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = ref.current?.querySelector('[aria-expanded]')?.getBoundingClientRect();
      if (!r) return;
      const top = r.bottom + 6;
      setPos(align === 'right' ? { top, right: Math.max(8, window.innerWidth - r.right) } : { top, left: Math.max(8, r.left) });
    };
    place();
    const onScroll = e => { if (!ref.current?.contains(e.target)) close(); };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', onScroll, true); };
  }, [open, align]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`sx-pop ${align}`} ref={ref} onClick={stop ? e => e.stopPropagation() : undefined}>
      <button type="button" className={className} aria-haspopup="true" aria-expanded={open} aria-label={label} title={label}
        onClick={e => { if (stop) { e.preventDefault(); e.stopPropagation(); } setOpen(o => !o); }}>{trigger}</button>
      {open && pos ? <div className={`sx-panel ${panelClass}`} style={{ position: 'fixed', ...pos }}>{children(close)}</div> : null}
    </div>
  );
}

// Menu « ⋯ » : items = [{ label, onClick?, href?, danger?, sep? }]
export function MoreMenu({ items, label, align = 'right', className = 'sx-iconbtn' }) {
  const { t } = useI18n();
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <Popover stop align={align} className={className} label={label || t('ux.more_actions')} trigger={<Icon name="more" size={18} />} panelClass="sx-menu">
      {close => (
        <div role="menu">
          {list.map((it, i) => it.sep ? <div key={i} className="sx-menusep" role="separator" /> : it.href ? (
            <a key={i} role="menuitem" className={`sx-menuitem ${it.danger ? 'danger' : ''}`} href={it.href} target={it.target} rel={it.target ? 'noreferrer' : undefined} onClick={close}>{it.label}</a>
          ) : (
            <button key={i} type="button" role="menuitem" className={`sx-menuitem ${it.danger ? 'danger' : ''}`} disabled={it.disabled}
              onClick={() => { close(); it.onClick?.(); }}>{it.label}</button>
          ))}
        </div>
      )}
    </Popover>
  );
}

// Fenêtre modale simple (invitation, attribution…)
export function Modal({ title, onClose, children, wide = false }) {
  const { t } = useI18n();
  const ref = useRef(null);
  // onClose change à chaque rendu (fonction fléchée côté appelant) : on le garde dans une ref
  // pour que l'effet ne tourne qu'à l'ouverture, sinon le focus quitte le champ à chaque frappe.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') closeRef.current?.(); };
    document.addEventListener('keydown', onKey);
    const box = ref.current;
    (box?.querySelector('input:not([type=hidden]):not([disabled]), select, textarea') || box?.querySelector('button'))?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="sx-modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`sx-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sx-modal-head"><h2>{title}</h2><button type="button" className="sx-iconbtn" aria-label={t('ux.close')} onClick={onClose}><Icon name="close" size={16} /></button></div>
        {children}
      </div>
    </div>
  );
}

// Point de couleur suivi du texte (statuts)
export function Dot({ tone = 'grey', children }) {
  return <span className="sx-dot" data-tone={tone}><i aria-hidden="true" />{children}</span>;
}
