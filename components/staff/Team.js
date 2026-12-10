// Équipe d'un projet. Un owner invite, attribue les rôles (owner et/ou coach, jamais administrateur) et révoque ;
// un coach consulte seulement. Une personne peut cumuler les deux rôles (chef de projet qui accompagne aussi).
import { useState } from 'react';
import { MoreMenu, Modal } from './Popover';
import PageHeader from './PageHeader';
import { useI18n } from '../../lib/i18n';
import { sb, staffApi } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import { fullName } from '../../lib/names';

function group(members) {
  const by = {};
  members.forEach(m => {
    const x = by[m.user_id] || (by[m.user_id] = { id: m.user_id, profile: m.profile, roles: new Set(), offered: true });
    x.roles.add(m.role);
    if (m.role === 'coach') x.offered = m.offered_to_osc !== false;
  });
  return Object.values(by).sort((a, b) => (b.roles.has('owner') - a.roles.has('owner')) || fullName(a.profile).localeCompare(fullName(b.profile)));
}

// Rôles d'un projet, dans l'ordre d'affichage (jamais administrateur : réservé à l'administration)
const ROLES = ['owner', 'coach', 'viewer'];

export default function Team({ project, members, owner, isAdmin, reload, embedded = false, title }) {
  const { t, lang } = useI18n();
  const people = group(members);
  const ownersCount = people.filter(p => p.roles.has('owner')).length;
  const [inv, setInv] = useState({ email: '', firstName: '', lastName: '', owner: false, coach: true, viewer: false });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState('');
  const [inviting, setInviting] = useState(false);
  const fail = e => setMsg(String(e?.message || '').includes('last_owner') ? 'errors.last_owner_project' : 'errors.server_error');

  // Les cases se cochent tout de suite ; en cas de refus de la base, elles reviennent en arrière (voir Check)
  const setRole = async (p, role, on) => {
    setMsg('');
    const q = sb().from('memberships');
    const r = on ? await q.insert({ user_id: p.id, project_id: project.id, role, offered_to_osc: true }) : await q.delete().match({ user_id: p.id, project_id: project.id, role });
    if (r.error) return fail(r.error);
    reload();
  };
  const setOffered = async (p, v) => {
    const { error } = await sb().from('memberships').update({ offered_to_osc: v }).match({ user_id: p.id, project_id: project.id, role: 'coach' });
    if (error) return fail(error);
    reload();
  };
  const revoke = async p => {
    if (!window.confirm(t('team.revoke_confirm', { name: fullName(p.profile) }))) return;
    setMsg('');
    const { error } = await sb().from('memberships').delete().match({ user_id: p.id, project_id: project.id });
    if (error) return fail(error);
    reload();
  };
  const resend = async p => {
    setMsg(''); setResending(p.id);
    try { const r = await staffApi('resend_invite', { userId: p.id, projectId: project.id, lang }); setMsg(r.mailSent ? 'team.resent' : r.reason === 'invite' ? 'team.invite_failed' : 'team.mail_failed'); }
    catch (err) { setMsg(`errors.${err.message}`); }
    setResending('');
  };
  const invite = async e => {
    e.preventDefault(); setMsg('');
    const roles = ROLES.filter(k => inv[k]);
    if (!roles.length) return setMsg('team.need_role');
    setBusy(true);
    try { const r = await staffApi('invite', { email: inv.email, firstName: inv.firstName, lastName: inv.lastName, roles, projectId: project.id, lang }); setMsg(r.mailSent === false ? (r.reason === 'invite' ? 'team.invite_failed' : 'team.mail_failed') : 'team.invited'); setInv({ email: '', firstName: '', lastName: '', owner: false, coach: true, viewer: false }); setInviting(false); reload(); }
    catch (err) { setMsg(`errors.${err.message}`); }
    setBusy(false);
  };

  const Box = embedded ? 'div' : 'section';
  const roleText = p => ROLES.filter(k => p.roles.has(k)).map(k => t(`role.${k}`)).join(' · ');
  const invitePanel = (
    <form className="form" onSubmit={invite}>
      <label>{t('entry.email')}<input type="email" required value={inv.email} onChange={e => setInv({ ...inv, email: e.target.value })} /></label>
      <div className="form row">
        <label>{t('profile.label.first_name')}<input required value={inv.firstName} onChange={e => setInv({ ...inv, firstName: e.target.value })} /></label>
        <label>{t('profile.label.last_name')}<input required value={inv.lastName} onChange={e => setInv({ ...inv, lastName: e.target.value })} /></label>
      </div>
      <div className="sx-chips">
        <span className="sx-help">{t('admin.role')}</span>
      </div>
      <div className="sx-stack">
        {ROLES.map(k => (
          <label key={k} className="check"><input type="checkbox" checked={inv[k]} onChange={e => setInv({ ...inv, [k]: e.target.checked })} />
            <span><b>{t(`role.${k}`)}</b> <span className="sx-help">{t(`team.role_${k}_hint`)}</span></span></label>
        ))}
      </div>
      <p className="sx-help">{t('team.role_hint')}</p>
      {msg && (msg.startsWith('errors') || msg === 'team.need_role') ? <p className="error">{t(msg)}</p> : null}
      <div className="sx-modal-foot">
        {embedded ? null : <button type="button" className="btn" onClick={() => setInviting(false)}>{t('ux.cancel')}</button>}
        <button className="btn primary" aria-busy={busy} disabled={busy}>{t('team.invite')}</button>
      </div>
    </form>
  );
  return (
    <>
      {embedded ? null : <PageHeader title={title || t('staff.tab_team')} sub={t('ux.team_sub', { n: people.length })}
        actions={owner ? <button type="button" className="btn primary" onClick={() => { setMsg(''); setInviting(true); }}>+ {t('team.invite')}</button> : null} />}
      {!owner ? <p className="sx-help">{t('team.read_only')}</p> : null}
      <Box className={embedded ? '' : 'sx-table'}>
        {people.length === 0 ? <p className="empty-inline">{t('admin.no_members')}</p> : (
          <table className="table sx-plain">
            <thead><tr><th>{t('admin.person')}</th><th>{t('admin.role')}</th>{owner ? <th>{t('team.offered_col')}</th> : null}{owner ? <th /> : null}</tr></thead>
            <tbody>{people.map(p => {
              const onlyOwner = p.roles.has('owner') && ownersCount === 1 && !isAdmin;
              const isO = p.roles.has('owner'), isC = p.roles.has('coach'), isV = p.roles.has('viewer');
              return (
                <tr key={p.id} className="sx-hoverrow">
                  <td><b className="sx-strong">{fullName(p.profile)}</b><br /><small className="sx-help">{safeStr(p.profile?.email)}</small></td>
                  <td>{roleText(p)}</td>
                  {owner ? <td>{isC ? (p.offered ? t('ux.yes') : <span className="sx-faint">{t('ux.no')}</span>) : <span className="sx-faint">—</span>}</td> : null}
                  {owner ? (
                    <td className="right more">
                      <MoreMenu label={`${t('ux.more_actions')} · ${fullName(p.profile)}`} items={[
                        isO ? { label: t('ux.remove_owner'), disabled: p.roles.size === 1 || onlyOwner, onClick: () => setRole(p, 'owner', false) } : { label: t('ux.make_owner'), onClick: () => setRole(p, 'owner', true) },
                        isC ? { label: t('ux.remove_coach'), disabled: p.roles.size === 1, onClick: () => setRole(p, 'coach', false) } : { label: t('ux.make_coach'), onClick: () => setRole(p, 'coach', true) },
                        isV ? { label: t('ux.remove_viewer'), disabled: p.roles.size === 1, onClick: () => setRole(p, 'viewer', false) } : { label: t('ux.make_viewer'), onClick: () => setRole(p, 'viewer', true) },
                        isC ? { label: t(p.offered ? 'ux.unoffer' : 'ux.offer'), onClick: () => setOffered(p, !p.offered) } : null,
                        { sep: true },
                        { label: resending === p.id ? t('common.sending') : t('team.resend'), disabled: !!resending, onClick: () => resend(p) },
                        { label: t('team.revoke'), danger: true, onClick: () => revoke(p) },
                      ]} />
                    </td>
                  ) : null}
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </Box>
      {owner && embedded ? <><h3 className="subh">{t('team.invite_title')}</h3>{invitePanel}</> : null}
      {owner && inviting && !embedded ? <Modal title={t('team.invite_title')} onClose={() => setInviting(false)}>{invitePanel}</Modal> : null}
      {msg && !(inviting && (msg.startsWith('errors') || msg === 'team.need_role')) ? <p className={msg.startsWith('errors') || msg === 'team.need_role' || msg === 'team.mail_failed' || msg === 'team.invite_failed' ? 'error' : 'ok'}>{t(msg)}</p> : null}
    </>
  );
}
