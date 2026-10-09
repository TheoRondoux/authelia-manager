import {Outlet, useLocation} from "react-router";
import {
    IconBrandOauth,
    IconCheck,
    IconFingerprint, IconKey,
    IconLayoutDashboard, IconMenu2, IconRefresh, IconSettings,
    IconShieldCheck,
    IconUsers, IconX,
} from "@tabler/icons-react";
import {SidebarLink} from "./components/SidebarLink.tsx";
import {Button, IconButton, LanguageSwitcher} from "../../components";
import {useI18n} from "../../i18n/useI18n.ts";
import {useState} from "react";
import {reloadAuthelia} from "../../api/authelia/authelia.ts";

export const WithSidebar = () => {
    const {t} = useI18n();


    const [isRefreshing, setIsRefreshing] = useState(false);
    const [refreshState, setRefreshState] = useState<'success' | 'error' | null>(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const handleRefresh = () => {
        setIsRefreshing(true);
        reloadAuthelia()
            .then(() => {
                setRefreshState('success');
            })
            .catch(() => {
                setRefreshState('error');
            })
            .finally(() => {
            setIsRefreshing(false);
            setTimeout(() => {
                setRefreshState(null);
            }, 3000);
        });
    };

    const location = useLocation();

    return (
        <div className={'flex flex-col lg:flex-row h-screen'}>
            <section className={'hidden lg:flex flex-col w-1/6 bg-gray-50 gap-6 border-r border-gray-200'}>
                <div className={'flex items-center gap-2 w-full pt-6 px-6'}>
                    <div className={'p-2 rounded-xl bg-purple-800 text-white w-fit h-fit'}>
                        <IconFingerprint size={24} />
                    </div>
                    <div>
                        <p className={'font-semibold text-xl'}>Authelia Manager</p>
                        <p className={'text-gray-500 text-sm'}>{t('app.subtitle')}</p>
                    </div>
                </div>
                <div className={'flex flex-col gap-2 w-full flex-1 px-6'}>
                    <SidebarLink
                        href={'/'}
                        label={t('nav.dashboard')}
                        icon={<IconLayoutDashboard size={24} />}
                        isActive={location.pathname === '/'}
                    />
                    <SidebarLink
                        href={'/users'}
                        label={t('nav.users')}
                        icon={<IconUsers size={24} />}
                        isActive={location.pathname === '/users'}
                    />
                    <SidebarLink
                        href={'/access-rules'}
                        label={t('nav.accessRules')}
                        icon={<IconShieldCheck size={24} />}
                        isActive={location.pathname === '/access-rules'}
                    />
                    <SidebarLink
                        href={'/oidc-clients'}
                        label={t('nav.oidcClients')}
                        icon={<IconBrandOauth size={24} />}
                        isActive={location.pathname === '/oidc-clients'}
                    />
                    <SidebarLink
                        href={'/passkeys'}
                        label={t('nav.passkeys')}
                        icon={<IconKey size={24} />}
                        isActive={location.pathname === '/passkeys'}
                    />
                    <SidebarLink
                        href={'/settings'}
                        label={t('nav.settings')}
                        icon={<IconSettings size={24} />}
                        isActive={location.pathname === '/settings'}
                    />
                </div>
                <div className={'flex flex-col items-stretch gap-3 w-full border-t border-gray-200 px-6 pt-6 pb-3'}>
                    <Button
                        variant={refreshState === 'success' ? 'success-outline' : refreshState === 'error' ? 'danger-outline' : 'secondary'}
                        startSlot={refreshState === null && <IconRefresh className={`-scale-x-100 ${isRefreshing && 'animate-spin-reverse'}`} size={20} />}
                        endSlot={refreshState === 'success' ? <IconCheck size={20} /> : refreshState === 'error' ? <IconX size={20} /> : null}
                        onClick={handleRefresh}
                        disabled={isRefreshing || refreshState !== null}
                    >
                        {t('sync.label')}
                    </Button>
                    <LanguageSwitcher />
                </div>
            </section>
            <section className={'lg:hidden flex flex-col w-full bg-gray-50 gap-6 border-b border-gray-200'}>
                <div className={'flex items-center justify-between'}>
                    <div className={'flex items-center gap-2 w-full pt-6 px-6'}>
                        <div className={'p-2 rounded-xl bg-purple-800 text-white w-fit h-fit'}>
                            <IconFingerprint size={24} />
                        </div>
                        <div>
                            <p className={'font-semibold text-xl'}>Authelia Manager</p>
                            <p className={'text-gray-500 text-sm'}>{t('app.subtitle')}</p>
                        </div>
                    </div>
                    <IconButton
                        onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                        icon={
                            <span className="relative block size-6">
                                <IconMenu2
                                    className={`absolute inset-0 transition-all duration-300 ease-in-out ${isMobileMenuOpen ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100'}`}
                                    size={24}
                                />
                                <IconX
                                    className={`absolute inset-0 transition-all duration-300 ease-in-out ${isMobileMenuOpen ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0'}`}
                                    size={24}
                                />
                            </span>
                        }
                    />
                </div>
                <div
                    className={`grid transition-all duration-300 ease-in-out overflow-hidden ${isMobileMenuOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                >
                    <div className={'min-h-0 flex flex-col gap-6'}>
                        <div className={'flex flex-col gap-2 w-full flex-1 px-6'}>
                            <SidebarLink
                                href={'/'}
                                label={t('nav.dashboard')}
                                icon={<IconLayoutDashboard size={24} />}
                                isActive={location.pathname === '/'}
                            />
                            <SidebarLink
                                href={'/users'}
                                label={t('nav.users')}
                                icon={<IconUsers size={24} />}
                                isActive={location.pathname === '/users'}
                            />
                            <SidebarLink
                                href={'/access-rules'}
                                label={t('nav.accessRules')}
                                icon={<IconShieldCheck size={24} />}
                                isActive={location.pathname === '/access-rules'}
                            />
                            <SidebarLink
                                href={'/oidc-clients'}
                                label={t('nav.oidcClients')}
                                icon={<IconBrandOauth size={24} />}
                                isActive={location.pathname === '/oidc-clients'}
                            />
                            <SidebarLink
                                href={'/passkeys'}
                                label={t('nav.passkeys')}
                                icon={<IconKey size={24} />}
                                isActive={location.pathname === '/passkeys'}
                            />
                            <SidebarLink
                                href={'/settings'}
                                label={t('nav.settings')}
                                icon={<IconSettings size={24} />}
                                isActive={location.pathname === '/settings'}
                            />
                        </div>
                        <div className={'flex flex-col items-stretch gap-3 w-full border-t border-gray-200 p-6'}>
                            <Button
                                variant={refreshState === 'success' ? 'success-outline' : refreshState === 'error' ? 'danger-outline' : 'secondary'}
                                startSlot={refreshState === null && <IconRefresh className={`-scale-x-100 ${isRefreshing && 'animate-spin-reverse'}`} size={20} />}
                                endSlot={refreshState === 'success' ? <IconCheck size={20} /> : refreshState === 'error' ? <IconX size={20} /> : null}
                                onClick={handleRefresh}
                                disabled={isRefreshing || refreshState !== null}
                            >
                                {t('sync.label')}
                            </Button>
                            <LanguageSwitcher />
                        </div>
                    </div>
                </div>
            </section>
            <section className={'flex-1 px-8 xl:px-60 py-10 overflow-y-auto'}>
                <Outlet />
            </section>
        </div>
    )
}