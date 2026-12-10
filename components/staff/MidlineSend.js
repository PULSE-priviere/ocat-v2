// Envoi du midline ou de l'endline depuis la page Cohorte (owner du projet ou administrateur). wave : 'followup' | 'endline'.
// Le texte de l'e-mail est modifiable ici ; la sélection des organisations se fait par les cases du tableau (voir Cohort.js).
import { useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { staffApi } from '../../lib/supabase';
import fr from '../../locales/fr.json';
import en from '../../locales/en.json';
import appConfig from '../../app.config';

const MAILS = { fr: fr.email, en: en.email };
const BATCH = 10;   // même limite que l'action serveur
const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

// Organisation pouvant recevoir la vague : pas encore de diagnostic de ce type, et une adresse e-mail plausible.
// L'endline n'exige pas de midline : souvent un projet n'a que baseline et endline.
export const midlineStatus = (r, wave = 'followup') => (r.assessments.some(a => a.type === wave) ? 'already'
  : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.subject.email || '').trim()) ? 'ok' : 'no_email');

export default function MidlineSend({ wave = 'followup', project, rows, picked, setPicked, onClose, reload }) {
  const { t, lang: uiLang } = useI18n();
  const ns = wave === 'endline' ? 'endline' : 'midline';   // textes de l'interface
  const kind = `${ns}_link`;                                // modèle d'e-mail
  const [lang, setLang] = useState(uiLang === 'en' ? 'en' : 'fr');
  const [subject, setSubject] = useState(MAILS[lang][kind].subject);
  const [body, setBody] = useState(MAILS[lang][kind].body);
  const [state, setState] = useState(null);       // { done, total } pendant l'envoi
  const [msg, setMsg] = useState(null);           // { kind: 'ok' | 'error', text }

  const eligible = rows.filter(r => midlineStatus(r, wave) === 'ok');
  const chosen = eligible.filter(r => picked.has(r.subject.id));
  const urlOk = /\{url\}/.test(body);
  const busy = !!state;

  const changeLang = l => {
    // On ne remplace le texte que s'il n'a pas été modifié
    const cur = MAILS[lang][kind];
    if (subject === cur.subject) setSubject(MAILS[l][kind].subject);
    if (body === cur.body) setBody(MAILS[l][kind].body);
    setLang(l);
  };
  const reset = () => { setSubject(MAILS[lang][kind].subject); setBody(MAILS[lang][kind].body); };

  // Aperçu avec la première organisation choisie (ou la première possible)
  const sample = (chosen[0] || eligible[0])?.subject;
  const all = MAILS[lang];
  const vars = {
    hello: sample?.contact_first_name ? fill(all.hello, { name: sample.contact_first_name }) : all.hello_anon,
    name: sample?.name || '…', url: `${typeof window !== 'undefined' ? window.location.origin : ''}/a/…`, org: appConfig.orgName, app: appConfig.appName,
  };

  const send = async () => {
    if (!chosen.length || !urlOk) return;
    if (!window.confirm(t(`${ns}.confirm`, { n: chosen.length }))) return;
    setMsg(null);
    const ids = chosen.map(r => r.subject.id);
    let sent = 0;
    setState({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += BATCH) {
      let r;
      try { r = await staffApi('send_midlines', { projectId: project.id, wave, subjectIds: ids.slice(i, i + BATCH), lang, subject, body }); }
      catch (e) { r = { sent: [], failed: [{ reason: e.message }] }; }
      sent += r.sent.length;
      setState({ done: Math.min(i + BATCH, ids.length), total: ids.length });
      setPicked(p => { const n = new Set(p); r.sent.forEach(id => n.delete(id)); (r.skipped || []).forEach(s => n.delete(s.id)); return n; });
      if (r.failed?.length) {
        const reason = r.failed[0].reason;
        setMsg({ kind: 'error', text: `${sent ? t(`${ns}.done`, { n: sent }) + ' ' : ''}${t(`${ns}.failed`, { reason: t(`errors.${reason}`) === `errors.${reason}` ? reason : t(`errors.${reason}`), n: ids.length - sent })}` });
        setState(null); reload(); return;
      }
    }
    setState(null);
    setMsg({ kind: 'ok', text: t(`${ns}.done`, { n: sent }) });
    reload();
  };

  return (
    <div className="card form">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{t(`${ns}.title`)}</h3>
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose} disabled={busy}>{t(`${ns}.close`)}</button>
      </div>
      <p className="muted small">{t(`${ns}.intro`)}</p>

      <label className="inline">{t(`${ns}.lang`)}
        <select value={lang} onChange={e => changeLang(e.target.value)} disabled={busy}>
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>{t(`${ns}.subject`)}
        <input value={subject} maxLength={200} onChange={e => setSubject(e.target.value)} disabled={busy} />
      </label>
      <label>{t(`${ns}.body`)}
        <textarea rows={12} value={body} maxLength={5000} onChange={e => setBody(e.target.value)} disabled={busy} style={{ fontFamily: 'inherit' }} />
      </label>
      <p className="muted small">{t(`${ns}.vars`)} <button type="button" className="btn small" onClick={reset} disabled={busy}>{t(`${ns}.reset`)}</button></p>
      {!urlOk ? <p className="error">{t(`${ns}.url_missing`)}</p> : null}

      <details>
        <summary>{t(`${ns}.preview`, { name: vars.name })}</summary>
        <div className="card" style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>
          <b>{fill(subject, vars)}</b>{'\n\n'}{fill(body, vars)}
        </div>
      </details>

      <div className="toolbar" style={{ marginTop: 12 }}>
        {eligible.length ? <>
          <button type="button" className="btn small" disabled={busy} onClick={() => setPicked(new Set(eligible.map(r => r.subject.id)))}>{t(`${ns}.select_all`, { n: eligible.length })}</button>
          <button type="button" className="btn small" disabled={busy || !picked.size} onClick={() => setPicked(new Set())}>{t(`${ns}.select_none`)}</button>
          <span className="muted small">{t(`${ns}.selected`, { n: chosen.length, total: eligible.length })}</span>
        </> : <span className="muted small">{t(`${ns}.none`)}</span>}
        <span className="grow" />
        <button type="button" className="btn primary" aria-busy={busy} disabled={busy || !chosen.length || !urlOk || !subject.trim()} onClick={send}>
          {state ? t(`${ns}.progress`, state) : t(`${ns}.send`, { n: chosen.length })}
        </button>
      </div>
      {msg ? <p className={msg.kind === 'error' ? 'error' : 'ok'}>{msg.text}</p> : null}
    </div>
  );
}
