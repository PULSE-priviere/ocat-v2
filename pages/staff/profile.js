// Mon profil : prénom et nom affichés en haut à droite
import Loader from '../../components/staff/Loader';
import { useEffect, useState } from 'react';
import Layout from '../../components/Layout';
import StaffShell from '../../components/staff/StaffShell';
import PageHeader from '../../components/staff/PageHeader';
import { useI18n } from '../../lib/i18n';
import { useStaff } from '../../lib/useStaff';
import { sb } from '../../lib/supabase';
import { safeStr } from '../../lib/safe';
import RightsCard from '../../components/staff/RightsCard';

export default function MyProfile() {
  const { t } = useI18n();
  const staff = useStaff();
  const [f, setF] = useState({ first_name: '', last_name: '' });
  const [state, setState] = useState('');
  useEffect(() => { if (staff.profile) setF({ first_name: safeStr(staff.profile.first_name), last_name: safeStr(staff.profile.last_name) }); }, [staff.profile]);
  if (staff.loading) return <Loader full />;
  const submit = async e => {
    e.preventDefault(); setState('');
    const first = f.first_name.trim(), last = f.last_name.trim();
    const { error } = await sb().from('profiles').update({ first_name: first, last_name: last, name: `${first} ${last}` }).eq('id', staff.profile.id);
    if (error) return setState('error');
    setState('saved'); staff.refresh();
  };
  return (
    <StaffShell staff={staff} active="profile" title={t('myprofile.title')} crumbs={[{ label: t('myprofile.title') }]}>
      <PageHeader title={t('myprofile.title')} sub={t('myprofile.intro')} />
      <div className="sx-narrow sx-stack">
        <RightsCard staff={staff} />
        <form className="card form" onSubmit={submit}>
          <label>{t('profile.label.email')}<input value={safeStr(staff.profile.email)} disabled /></label>
          <label>{t('profile.label.first_name')}<input required value={f.first_name} onChange={e => setF({ ...f, first_name: e.target.value })} /></label>
          <label>{t('profile.label.last_name')}<input required value={f.last_name} onChange={e => setF({ ...f, last_name: e.target.value })} /></label>
          {state === 'saved' ? <p className="ok">{t('myprofile.saved')}</p> : null}
          {state === 'error' ? <p className="error">{t('errors.server_error')}</p> : null}
          <div><button className="btn primary">{t('profile.save')}</button></div>
        </form>
      </div>
    </StaffShell>
  );
}
