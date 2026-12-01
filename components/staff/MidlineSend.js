// Envoi du midline depuis la page Cohorte (owner du projet ou administrateur).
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

// Organisation pouvant recevoir le midline : pas encore de suivi, et une adresse e-mail plausible
export const midlineStatus = r => (r.assessments.some(a => a.type === 'followup') ? 'already'
  : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.subject.email || '').trim()) ? 'ok' : 'no_email');

export default function MidlineSend({ project, rows, picked, setPicked, onClose, reload }) {
  const { t, lang: uiLang } = useI18n();
  const [lang, setLang] = useState(uiLang === 'en' ? 'en' : 'fr');
  const [subject, setSubject] = useState(MAILS[lang].midline_link.subject);
  const [body, setBody] = useState(MAILS[lang].midline_link.body);
  const [state, setState] = useState(null);       // { done, total } pendant l'envoi
  const [msg, setMsg] = useState(null);           // { kind: 'ok' | 'error', text }

  const eligible = rows.filter(r => midlineStatus(r) === 'ok');
  const chosen = eligible.filter(r => picked.has(r.subject.id));
  const urlOk = /\{url\}/.test(body);
  const busy = !!state;

  const changeLang = l => {
    // On ne remplace le texte que s'il n'a pas été modifié
    const cur = MAILS[lang].midline_link;
    if (subject === cur.subject) setSubject(MAILS[l].midline_link.subject);
    if (body === cur.body) setBody(MAILS[l].midline_link.body);
    setLang(l);
  };
  const reset = () => { setSubject(MAILS[lang].midline_link.subject); setBody(MAILS[lang].midline_link.body); };

  // Aperçu avec la première organisation choisie (ou la première possible)
  const sample = (chosen[0] || eligible[0])?.subject;
  const all = MAILS[lang];
  const vars = {
    hello: sample?.contact_first_name ? fill(all.hello, { name: sample.contact_first_name }) : all.hello_anon,
    name: sample?.name || '…', url: `${typeof window !== 'undefined' ? window.location.origin : ''}/a/…`, org: appConfig.orgName, app: appConfig.appName,
  };

  const send = async () => {
    if (!chosen.length || !urlOk) return;
    if (!window.confirm(t('midline.confirm', { n: chosen.length }))) return;
    setMsg(null);
    const ids = chosen.map(r => r.subject.id);
    let sent = 0;
    setState({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i += BATCH) {
      let r;
      try { r = await staffApi('send_midlines', { projectId: project.id, subjectIds: ids.slice(i, i + BATCH), lang, subject, body }); }
      catch (e) { r = { sent: [], failed: [{ reason: e.message }] }; }
      sent += r.sent.length;
      setState({ done: Math.min(i + BATCH, ids.length), total: ids.length });
      setPicked(p => { const n = new Set(p); r.sent.forEach(id => n.delete(id)); (r.skipped || []).forEach(s => n.delete(s.id)); return n; });
      if (r.failed?.length) {
        const reason = r.failed[0].reason;
        setMsg({ kind: 'error', text: `${sent ? t('midline.done', { n: sent }) + ' ' : ''}${t('midline.failed', { reason: t(`errors.${reason}`) === `errors.${reason}` ? reason : t(`errors.${reason}`), n: ids.length - sent })}` });
        setState(null); reload(); return;
      }
    }
    setState(null);
    setMsg({ kind: 'ok', text: t('midline.done', { n: sent }) });
    reload();
  };

  return (
    <div className="card form">
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{t('midline.title')}</h3>
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose} disabled={busy}>{t('midline.close')}</button>
      </div>
      <p className="muted small">{t('midline.intro')}</p>

      <label className="inline">{t('midline.lang')}
        <select value={lang} onChange={e => changeLang(e.target.value)} disabled={busy}>
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>{t('midline.subject')}
        <input value={subject} maxLength={200} onChange={e => setSubject(e.target.value)} disabled={busy} />
      </label>
      <label>{t('midline.body')}
        <textarea rows={12} value={body} maxLength={5000} onChange={e => setBody(e.target.value)} disabled={busy} style={{ fontFamily: 'inherit' }} />
      </label>
      <p className="muted small">{t('midline.vars')} <button type="button" className="btn small" onClick={reset} disabled={busy}>{t('midline.reset')}</button></p>
      {!urlOk ? <p className="error">{t('midline.url_missing')}</p> : null}

      <details>
        <summary>{t('midline.preview', { name: vars.name })}</summary>
        <div className="card" style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>
          <b>{fill(subject, vars)}</b>{'\n\n'}{fill(body, vars)}
        </div>
      </details>

      <div className="toolbar" style={{ marginTop: 12 }}>
        {eligible.length ? <>
          <button type="button" className="btn small" disabled={busy} onClick={() => setPicked(new Set(eligible.map(r => r.subject.id)))}>{t('midline.select_all', { n: eligible.length })}</button>
          <button type="button" className="btn small" disabled={busy || !picked.size} onClick={() => setPicked(new Set())}>{t('midline.select_none')}</button>
          <span className="muted small">{t('midline.selected', { n: chosen.length, total: eligible.length })}</span>
        </> : <span className="muted small">{t('midline.none')}</span>}
        <span className="grow" />
        <button type="button" className="btn primary" aria-busy={busy} disabled={busy || !chosen.length || !urlOk || !subject.trim()} onClick={send}>
          {state ? t('midline.progress', state) : t('midline.send', { n: chosen.length })}
        </button>
      </div>
      {msg ? <p className={msg.kind === 'error' ? 'error' : 'ok'}>{msg.text}</p> : null}
    </div>
  );
}
