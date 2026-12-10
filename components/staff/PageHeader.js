// En-tête de page de l'espace équipe : titre simple, sous-titre gris facultatif, actions à droite
export default function PageHeader({ title, sub, badge, actions, children }) {
  return (
    <div className="sx-head">
      <div className="sx-head-main">
        <div className="sx-titlerow"><h1 className="sx-h1">{title}</h1>{badge || null}</div>
        {sub ? <p className="sx-sub">{sub}</p> : null}
        {children}
      </div>
      {actions ? <div className="sx-actions">{actions}</div> : null}
    </div>
  );
}
