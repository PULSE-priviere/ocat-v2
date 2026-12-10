// components/DemoTour.js
// Tuto guidé de démo : bouton « ? Tuto » en bas à gauche, cercle orange posé sur l'élément à cliquer
// et bulle d'instruction. Le cercle laisse passer les clics (pointer-events:none) ; un clic réel sur la cible
// fait passer à l'étape suivante, même après un changement de page (progression en sessionStorage).
import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/router';
import { useI18n } from '../lib/i18n';
import { sb } from '../lib/supabase';

// ---- ÉTAPES (modifiables) ----
// target : sélecteur CSS, ou liste de sélecteurs (le premier trouvé est utilisé) ; null = étape d'information
// action : 'click' (avance au clic sur la cible) | 'next' (bouton Suivant)
export const STEPS_ORG = [
  { target: null, action: 'next', text: 'Bienvenue sur le dossier de l’organisation. Suivez le cercle orange : il vous montre où cliquer.' },
  { target: '[data-tour="osc-progress"]', action: 'next', text: 'Voici l’avancement du diagnostic, mis à jour à chaque réponse.' },
  { target: '[data-tour="osc-profile"]', action: 'next', text: 'Vérifiez les informations de l’organisation (bouton « Modifier » si besoin), puis cliquez Suivant.' },
  { target: '[data-tour="osc-nav-home"]', action: 'click', text: 'Cliquez ici pour ouvrir le questionnaire.' },
  { target: '[data-tour="osc-tile"]', action: 'click', text: 'Cliquez sur une section pour l’ouvrir.' },
  { target: '[data-tour="osc-answer"]', action: 'click', text: 'Choisissez une réponse : elle est enregistrée automatiquement.' },
  { target: '[data-tour="osc-nav-plan"]', action: 'click', text: 'Cliquez ici pour voir le plan d’accompagnement partagé par le coach.' },
  { target: '[data-tour="osc-nav-report"]', action: 'click', text: 'Cliquez ici pour voir le rapport et le profil (disponible après envoi du diagnostic).' },
  { target: null, action: 'next', text: 'C’est tout pour le parcours organisation !' },
];

// optional : étape sautée d'elle-même si la cible n'existe pas (droits différents, pas de midline…)
export const STEPS_COACH = [
  { target: null, action: 'next', text: 'Bienvenue sur OCAT ! Ce tuto vous fait visiter la plateforme sur un projet fictif, « Démo ». Suivez le cercle orange : il montre où cliquer. Vous pouvez le relancer à tout moment avec l’icône « ? » en haut à droite.' },
  { target: ['[data-tour="side-projects"]', '[data-tour="demo-project"]'], action: 'click', optional: true, text: 'Cliquez ici pour ouvrir la liste des projets.' },
  { target: ['[data-tour="demo-project"]'], action: 'click', text: 'Ouvrez le projet « Démo » : vingt organisations fictives, avec leurs diagnostics.' },
  { target: '[data-tour="side-overview"]', action: 'next', text: 'La vue d’ensemble du projet : chiffres clés, avancement et raccourcis.' },
  { target: '[data-tour="side-cohort"]', action: 'click', text: 'Cliquez ici pour ouvrir la cohorte.' },
  { target: '[data-tour="cohort-org"]', action: 'next', text: 'La cohorte : chaque organisation avec ses vagues de diagnostic (Baseline, puis Midline) et leur avancement. Filtres et recherche en haut de la liste.' },
  { target: '[data-tour="side-analytics"]', action: 'click', optional: true, text: 'Passons aux analytics : cliquez ici.' },
  { target: '.afilters', action: 'next', optional: true, text: 'Filtrez par vague, taille, type d’organisation… Tous les graphiques se recalculent aussitôt.' },
  { target: '#a-key', action: 'next', optional: true, text: 'Les chiffres clés de la sélection : nombre d’organisations, score moyen, besoins d’accompagnement.' },
  { target: '#a-sections', action: 'next', optional: true, text: 'La maturité par section : on voit d’un coup d’œil les points forts et les points faibles de la cohorte.' },
  { target: '#a-segments', action: 'next', optional: true, text: 'La carte des segments compare les groupes (par taille, par type…). Survolez une case pour le détail ; ⚠ signale un groupe de moins de 3 organisations.' },
  { target: '#a-evolution', action: 'next', optional: true, text: 'L’évolution Baseline → Midline : les progrès des organisations entre deux vagues.' },
  { target: '.afilters .btn.primary', action: 'next', optional: true, text: 'Tout s’exporte en un clic dans un classeur Excel, une feuille par tableau.' },
  { target: '[data-tour="side-cohort"]', action: 'click', text: 'Revenons à la cohorte pour suivre une organisation.' },
  { target: '[data-tour="cohort-org"]', action: 'click', text: 'Cliquez sur une organisation pour ouvrir sa fiche.' },
  { target: '[data-tour="subject-tab-recap"]', action: 'next', text: 'La fiche s’ouvre sur le récapitulatif : les résultats du diagnostic de l’organisation.' },
  { target: '[data-tour="recap-profile"]', action: 'next', text: 'Le profil par section : chaque barre montre la répartition des réponses (1, 2, 3, non applicable) et, à droite, le score de la section.' },
  { target: '[data-tour="recap-radar"]', action: 'click', text: 'Cliquez sur « Radar » pour voir le même profil sous forme de toile.' },
  { target: '[data-tour="recap-profile"]', action: 'next', text: 'Le radar : forces et faiblesses de l’organisation d’un coup d’œil.' },
  { target: '[data-tour="recap-bars"]', action: 'click', text: 'Revenez aux barres.' },
  { target: '[data-tour="recap-section"] summary', action: 'click', text: 'Plus bas, les réponses section par section. Cliquez sur une section pour la déplier.' },
  { target: '[data-tour="recap-section"][open]', action: 'next', text: 'Chaque réponse, avec les besoins d’accompagnement demandés par l’organisation et ses commentaires. C’est la base de la séance.' },
  { target: '[data-tour="subject-tab-session"]', action: 'click', text: 'Cliquez ici pour préparer la séance d’accompagnement.' },
  { target: 'a[href^="/staff/session/"]', action: 'click', text: 'Ouvrez la séance : c’est l’écran à utiliser pendant l’échange avec l’organisation.' },
  { target: '.sess-agenda', action: 'next', text: 'À gauche, l’ordre du jour : les questions où l’organisation a demandé un accompagnement, section par section.' },
  { target: '.sess-pill', action: 'click', text: 'Cliquez sur une question pour l’aborder.' },
  { target: '.sess-stage', action: 'next', text: 'Au centre, prenez vos notes, fixez l’action à mener, le responsable et l’échéance. Tout s’enregistre automatiquement.' },
  { target: '.sess-recap', action: 'next', text: 'À droite, le récapitulatif des actions retenues : glissez pour les ordonner, décochez pour en écarter une. Il devient le plan d’accompagnement.' },
  { target: '.sess-top-finish', action: 'next', text: 'Une fois la séance finie, cliquez « Terminer » (ou « Mettre en pause » pour reprendre plus tard).' },
  { target: '.sess-exit', action: 'click', text: 'Sortons de la séance : cliquez sur la croix.' },
  { target: '[data-tour="subject-tab-plan"]', action: 'click', text: 'Cliquez ici pour ouvrir le plan d’accompagnement issu de la séance.' },
  { target: ['[data-tour="plan-pdf"]', '[data-tour="plan-word"]'], action: 'next', text: 'Le plan se relit, se valide puis s’exporte en PDF ou en Word pour être partagé avec l’organisation. Fin de la visite, bonne découverte !' },
];

const TOURS = { org: STEPS_ORG, coach: STEPS_COACH };
const KEY = 'ocat_tour';
const URL_KEY = 'ocat_tour_org_url';
const SEEN_KEY = 'ocat_tour_seen_'; // + id de l'utilisateur : le tuto démarre seul à sa première connexion
const LOADING = '.sx-loader, .sx-fullload, .sess-enter, [aria-busy="true"]';
const MAX_WAIT = 20; // ≈ 5 s sans cible une fois la page chargée
const MAX_TOTAL = 100; // ≈ 25 s au plus, même si un indicateur de chargement reste affiché
const OPTIONAL_WAIT = 12; // ≈ 3 s, puis une étape facultative est sautée
const ORANGE = '#f97316';

const visible = (el) => el && el.getClientRects().length > 0;
const findTarget = (t) => {
  if (!t) return null;
  for (const sel of Array.isArray(t) ? t : [t]) {
    const el = Array.from(document.querySelectorAll(sel)).find(visible);
    if (el) return el;
  }
  return null;
};

export default function DemoTour() {
  const router = useRouter();
  const { t } = useI18n();
  const [state, setState] = useState(null); // { tour, step } ou null
  const [menu, setMenu] = useState(false);
  // Espace équipe : pas de bouton flottant, le menu s'ouvre depuis l'icône « ? » de la barre du haut (événement ocat:help)
  const staffPage = router.pathname.startsWith('/staff');
  useEffect(() => {
    const open = () => setMenu(m => !m);
    window.addEventListener('ocat:help', open);
    return () => window.removeEventListener('ocat:help', open);
  }, []);
  const [orgUrl, setOrgUrl] = useState('');
  const [rect, setRect] = useState(null);
  const [waited, setWaited] = useState(0);
  const target = useRef(null);
  const [nudge, setNudge] = useState(false); // clic sur une cible « à regarder » : rappel du bouton Suivant
  const total = useRef(0); // ticks écoulés depuis le début de l'étape, chargement compris

  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s && TOURS[s.tour]) setState(s); } catch {}
    setOrgUrl(localStorage.getItem(URL_KEY) || '');
  }, []);

  // Première connexion à l'espace équipe : le parcours coach démarre une seule fois par utilisateur
  useEffect(() => {
    if (!staffPage || router.pathname.startsWith('/staff/session')) return;
    let off = false;
    sb().auth.getSession().then(({ data }) => {
      const uid = data?.session?.user?.id;
      if (off || !uid || localStorage.getItem(SEEN_KEY + uid) || sessionStorage.getItem(KEY)) return;
      localStorage.setItem(SEEN_KEY + uid, new Date().toISOString());
      sessionStorage.setItem(KEY, JSON.stringify({ tour: 'coach', step: 0 }));
      setState({ tour: 'coach', step: 0 });
    }).catch(() => {});
    return () => { off = true; };
  }, [staffPage]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = state ? TOURS[state.tour] : [];
  const cur = state ? steps[state.step] : null;
  const stepRef = useRef(null);
  stepRef.current = state ? state.step : null;

  const go = useCallback((tour, n) => {
    if (!tour || n < 0 || n >= TOURS[tour].length) { sessionStorage.removeItem(KEY); setState(null); setRect(null); return; }
    // urls : page où chaque étape a été vue, pour pouvoir y revenir si l'on s'est perdu
    let urls = {};
    try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (o && o.tour === tour) urls = o.urls || {}; } catch {}
    const s = { tour, step: n, urls };
    sessionStorage.setItem(KEY, JSON.stringify(s));
    setState(s); setRect(null); setWaited(0); setNudge(false); total.current = 0;
  }, []);

  // Retour à la dernière page connue d'une étape précédente (ou de celle-ci)
  const back = () => {
    const urls = state.urls || {};
    for (let k = state.step; k >= 0; k--) {
      if (urls[k] && urls[k] !== router.asPath) { go(state.tour, k); router.push(urls[k]); return; }
    }
    go(state.tour, Math.max(0, state.step - 1));
  };

  const startOrg = () => {
    const url = orgUrl.trim();
    setMenu(false);
    if (router.asPath.startsWith('/a/')) { go('org', 0); return; }
    if (!url) return;
    localStorage.setItem(URL_KEY, url);
    go('org', 0);
    window.location.href = url;
  };
  const startCoach = () => { setMenu(false); go('coach', 0); if (router.pathname !== '/staff') router.push('/staff'); };

  // Suivi de la cible (attente si la page charge encore)
  useEffect(() => {
    if (!cur) return;
    const tick = () => {
      const el = findTarget(cur.target);
      target.current = el;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setRect({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });
        setState(st => {
          if (!st || st.step !== stepRef.current || (st.urls || {})[st.step] === window.location.pathname + window.location.search) return st;
          const n = { ...st, urls: { ...(st.urls || {}), [st.step]: window.location.pathname + window.location.search } };
          sessionStorage.setItem(KEY, JSON.stringify(n));
          return n;
        });
      } else {
        total.current += 1;
        setRect(null);
        // Page en cours de chargement : on attend sans compter
        if (!Array.from(document.querySelectorAll(LOADING)).some(visible) || total.current > MAX_TOTAL) setWaited((w) => w + 1);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  // Changement de page : on repart d'un délai d'attente complet
  useEffect(() => {
    const reset = () => { setWaited(0); total.current = 0; };
    router.events.on('routeChangeStart', reset);
    router.events.on('routeChangeComplete', reset);
    return () => { router.events.off('routeChangeStart', reset); router.events.off('routeChangeComplete', reset); };
  }, [router.events]);

  // Étape facultative absente (droits, pas de midline…) : on passe d'elle-même
  useEffect(() => {
    if (cur && cur.optional && !rect && waited > OPTIONAL_WAIT) { go(state.tour, state.step + 1); return; }
    // Désynchronisé (page déjà passée à la suite, clic manqué pendant un chargement) : si la cible de l'étape suivante
    // est à l'écran et pas celle-ci, on avance d'une étape
    const next = state && steps[state.step + 1];
    if (cur && cur.target && !rect && waited > 3 && next && next.target && findTarget(next.target)) go(state.tour, state.step + 1);
  }, [cur, rect, waited, state, go]); // eslint-disable-line react-hooks/exhaustive-deps

  // Étape « Suivant » : la cible est seulement montrée ; un clic dessus (lien vers une fiche, par ex.) ne quitte pas la page
  useEffect(() => {
    if (!cur || cur.action !== 'next' || !cur.target) return;
    const block = (e) => {
      const el = target.current;
      if (el && el.contains(e.target)) { e.preventDefault(); e.stopPropagation(); setNudge(true); }
    };
    document.addEventListener('click', block, true);
    return () => document.removeEventListener('click', block, true);
  }, [cur]);

  // Clic réel sur la cible → étape suivante
  useEffect(() => {
    if (!cur || cur.action !== 'click') return;
    const onClick = (e) => {
      // N'importe quel élément qui correspond (toutes les organisations de la liste, pas seulement celle entourée)
      const sels = Array.isArray(cur.target) ? cur.target : [cur.target];
      const hit = (target.current && target.current.contains(e.target)) || sels.some(sel => e.target.closest && e.target.closest(sel));
      if (hit) setTimeout(() => go(state.tour, state.step + 1), 60);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [cur, state, go]);

  const W = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const H = typeof window !== 'undefined' ? window.innerHeight : 800;
  const size = rect ? Math.max(48, Math.min(Math.max(rect.w, rect.h) + 24, 180)) : 0;
  const below = rect && rect.y + size / 2 + 170 < H;
  const bubble = rect
    ? { left: Math.min(Math.max(rect.x - 160, 12), W - 332), top: below ? rect.y + size / 2 + 14 : Math.max(12, rect.y - size / 2 - 160) }
    : { left: '50%', top: '38%', transform: 'translateX(-50%)' };
  const lost = cur && cur.target && !rect && !cur.optional && waited > MAX_WAIT;

  return (
    <>
      {cur && (
        <div className="dt-layer">
          {rect && <div className="dt-ring" style={{ left: rect.x - size / 2, top: rect.y - size / 2, width: size, height: size }} />}
          <div className="dt-bubble" style={bubble} role="dialog" aria-live="polite">
            <div className="dt-step">{state.tour === 'org' ? 'Organisation' : 'Coach'} · étape {state.step + 1} / {steps.length}</div>
            <div className="dt-text">{cur.text}</div>
            {nudge && <div className="dt-hint dt-nudge">Pas besoin de cliquer ici pour l’instant : cliquez sur « Suivant ».</div>}
            {cur.target && !rect && <div className="dt-hint">{lost ? 'Cette étape se trouve sur une autre page.' : 'Chargement…'}</div>}
            <div className="dt-row">
              <button className="dt-btn" onClick={() => go(null)}>Quitter</button>
              <span style={{ display: 'flex', gap: 6 }}>
                {lost
                  ? <button className="dt-btn" onClick={back}>Revenir à la bonne page</button>
                  : state.step > 0 && <button className="dt-btn" onClick={() => go(state.tour, state.step - 1)}>Retour</button>}
                {(cur.action === 'next' || lost) && (
                  <button className="dt-btn dt-main" onClick={() => go(state.tour, state.step + 1)}>
                    {state.step === steps.length - 1 ? 'Terminer' : cur.action === 'next' ? 'Suivant' : 'Passer'}
                  </button>
                )}
              </span>
            </div>
          </div>
        </div>
      )}
      {menu && !state && (
        <div className={`dt-menu ${staffPage ? 'dt-top' : ''}`} role="dialog" aria-label={t('ux.help')}>
          {staffPage ? (
            <div className="dt-help">
              <div className="dt-row" style={{ marginTop: 0 }}><div className="dt-step">{t('session.help_title')}</div><button className="dt-btn" onClick={() => setMenu(false)} aria-label={t('ux.close')}>✕</button></div>
              <p>{t('session.help')}</p>
            </div>
          ) : null}
          <div className="dt-step">Choisir un parcours</div>
          <button className="dt-choice" onClick={startCoach}><b>Visite guidée</b><span>Projet Démo → cohorte → analytics → séance → plan</span></button>
          <div className="dt-choice dt-org">
            <b>Parcours organisation</b>
            {router.asPath.startsWith('/a/')
              ? <span>Sur ce dossier d&rsquo;organisation</span>
              : <input value={orgUrl} onChange={(e) => setOrgUrl(e.target.value)} placeholder="Lien /a/… affiché par npm run demo (OSC Démo Alpha)" />}
            <button className="dt-btn dt-main" onClick={startOrg} disabled={!router.asPath.startsWith('/a/') && !orgUrl.trim()}>Démarrer</button>
          </div>
        </div>
      )}
      {staffPage ? null : (
        <button className="dt-fab" onClick={() => (state ? go(null) : setMenu(!menu))}>
          {state ? '✕ Arrêter le tuto' : menu ? '✕ Fermer' : '? Tuto'}
        </button>
      )}
      <style>{`
        .dt-layer{position:fixed;inset:0;z-index:9998;pointer-events:none}
        .dt-ring{position:fixed;border-radius:50%;background:rgba(249,115,22,.35);border:3px solid ${ORANGE};pointer-events:none;
          transition:left .25s ease,top .25s ease,width .25s ease,height .25s ease;animation:dtPulse 1.4s ease-in-out infinite}
        .dt-bubble,.dt-menu{position:fixed;width:320px;padding:14px 16px;background:#fff;color:#1f2937;border-radius:14px;
          box-shadow:0 12px 32px rgba(0,0,0,.22);pointer-events:auto;font:14px/1.45 var(--font,system-ui);
          transition:left .25s ease,top .25s ease;animation:dtIn .2s ease-out}
        .dt-menu{left:16px;bottom:70px;z-index:9999;display:flex;flex-direction:column;gap:8px}
        .dt-menu.dt-top{left:auto;right:16px;bottom:auto;top:64px;max-height:calc(100vh - 80px);overflow:auto}
        .dt-help p{margin:0 0 6px;font-size:13px;line-height:1.5;color:#44403C;white-space:pre-line}
        .dt-step{font-size:11px;color:${ORANGE};font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}
        .dt-nudge{color:${ORANGE};font-weight:600}
        .dt-hint{margin-top:6px;font-size:12px;color:#6b7280}
        .dt-row{display:flex;justify-content:space-between;margin-top:12px;gap:8px}
        .dt-btn{background:#f3f4f6;color:#374151;border:0;border-radius:8px;padding:6px 12px;font-size:13px;font-weight:600;cursor:pointer}
        .dt-btn:disabled{opacity:.5;cursor:default}
        .dt-main{background:${ORANGE};color:#fff}
        .dt-choice{display:flex;flex-direction:column;gap:4px;text-align:left;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px 12px;cursor:pointer;font:inherit;color:inherit}
        .dt-choice span{font-size:12px;color:#6b7280}
        .dt-org{cursor:default}
        .dt-org input{font:inherit;font-size:12px;padding:6px 8px;border:1px solid #e5e7eb;border-radius:6px}
        .dt-org .dt-btn{align-self:flex-start}
        .dt-fab{position:fixed;left:16px;bottom:16px;z-index:9999;padding:10px 16px;border-radius:999px;border:0;background:${ORANGE};
          color:#fff;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}
        @keyframes dtPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.12);opacity:.75}}
        @keyframes dtIn{from{opacity:0;transform:translateY(4px)}}
        @media print{.dt-fab,.dt-layer,.dt-menu{display:none}}
      `}</style>
    </>
  );
}
