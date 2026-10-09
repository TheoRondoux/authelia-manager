import {useEffect, useState} from "react";
import {getUsers} from "../../api/authelia/users.ts";
import type {AccessRule, AutheliaUser, OidcClient} from "../../api/types.ts";
import {DashboardCard} from "./components/DashboardCard.tsx";
import {IconBrandOauth, IconShieldCheck, IconUsers} from "@tabler/icons-react";
import {getAccessRules} from "../../api/authelia/access-rules.ts";
import {getOidcClients} from "../../api/authelia/oidc.ts";
import {useNavigate} from "react-router";
import {useI18n} from "../../i18n/useI18n.ts";

function Landing() {

  const navigate = useNavigate();
  const {t} = useI18n();

  const [users, setUsers] = useState<AutheliaUser[]>([]);
  const [accessRules, setAccessRules] = useState<AccessRule[]>([]);
  const [oidcClients, setOidcClients] = useState<OidcClient[]>([]);

  useEffect(() => {
    getUsers().then((data) => {
      setUsers(data)
    });

    getAccessRules().then((data) => {
      setAccessRules(data)
    });

    getOidcClients().then((data) => {
      setOidcClients(data)
    });
  }, [])

  return (
    <div className={'flex flex-col gap-4'}>
      <header className={'flex flex-col gap-2 justify-center items-start'}>
        <h1 className={'text-4xl font-semibold'}>{t('nav.dashboard')}</h1>
        <p className={'text-gray-500'}>{t('dashboard.subtitle')}</p>
      </header>
      <section className={'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2'}>
        <DashboardCard title={t('nav.users')} count={users.length} icon={<IconUsers size={32} />} onClick={() => navigate('/users')} />
        <DashboardCard title={t('nav.accessRules')} count={accessRules.length} icon={<IconShieldCheck size={32} />} onClick={() => navigate('/access-rules')} />
        <DashboardCard title={t('nav.oidcClients')} count={oidcClients.length} icon={<IconBrandOauth size={32} />} onClick={() => navigate('/oidc-clients')} />
      </section>
    </div>
  )
}

export default Landing
