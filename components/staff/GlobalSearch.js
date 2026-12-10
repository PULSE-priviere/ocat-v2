// Recherche d'organisations dans tous les projets accessibles (⌘K / Ctrl+K). Données chargées à la première ouverture.
import Loader from './Loader';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';
import { sb, fetchAll } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { matches } from '../../lib/search';
import { contactName } from '../../lib/names';
import { countryName } from '../../lib/countries';
import { projectColor } from '../../lib/projectColor';

export default function GlobalSearch({ staff, projects }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(null);
  const [sel, setSel] = useState(0);
  const input = useRef(null);

  useEffect(() => {
    const onKey = e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); } };
    const onOpen = () => setOpen(true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('ocat:search', onOpen);
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('ocat:search', onOpen); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    setTimeout(() => input.current?.focus(), 0);
    if (all) return undefined;
    let alive = true;
    fetchAll(() => sb().from('subjects').select('id, name, email, contact_first_name, contact_last_name, country, project_id').order('name'))
      .then(r => alive && setAll(r)).catch(() => alive && setAll([]));
    return () => { alive = false; };
  }, [open, all]);

  const byProject = Object.fromEntries(projects.map(p => [p.id, p]));
  const res = q.trim() && all ? all.filter(s => byProject[s.project_id] && matches(q, [s.name, s.email, contactName(s), countryName(s.country, lang), byProject[s.project_id].name])).slice(0, 10) : [];
  const close = () => { setOpen(false); setQ(''); setSel(0); };
  const go = s => { close(); router.push(`/staff/subject/${s.id}`); };

  return (
    <>
      <button type="button" className="sx-searchbtn" onClick={() => setOpen(true)} aria-label={t('search.global')}>
        <Icon name="search" size={14} /><span className="sx-searchtxt">{t('ux.search')}</span><kbd>⌘K</kbd>
      </button>
      {open ? (
        <div className="sx-modal-bg top" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
          <div className="sx-cmd" role="dialog" aria-modal="true" aria-label={t('search.global')}>
            <div className="sx-cmd-in">
              <Icon name="search" size={16} />
              <input ref={input} type="search" value={q} placeholder={t('search.global')} aria-label={t('search.global')} autoComplete="off"
                onChange={e => { setQ(e.target.value); setSel(0); }}
                onKeyDown={e => {
                  if (e.key === 'Escape') close();
                  else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(i => Math.min(i + 1, res.length - 1)); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(i => Math.max(i - 1, 0)); }
                  else if (e.key === 'Enter' && res[sel]) go(res[sel]);
                }} />
            </div>
            {q.trim() ? (
              <div className="sx-cmd-res">
                {!all ? <Loader /> : res.length === 0 ? <p className="sx-cmd-empty">{t('search.no_result')}</p> : res.map((s, i) => (
                  <a key={s.id} href={`/staff/subject/${s.id}`} className={`sx-cmd-item ${i === sel ? 'on' : ''}`} onMouseEnter={() => setSel(i)} onClick={e => { e.preventDefault(); go(s); }}>
                    <span className="sq" style={{ background: projectColor(staff.projects, s.project_id) }} />
                    <span className="sx-cmd-main"><b>{safeStr(s.name)}</b><span>{[contactName(s), countryName(s.country, lang)].filter(Boolean).join(' · ')}</span></span>
                    <span className="sx-cmd-proj">{safeStr(byProject[s.project_id].name)}</span>
                  </a>
                ))}
              </div>
            ) : <p className="sx-cmd-empty">{t('ux.search_hint')}</p>}
          </div>
        </div>
      ) : null}
    </>
  );
}
