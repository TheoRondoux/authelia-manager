import {useEffect, useState} from "react";
import {type AppConfig, getConfig, updateAutheliaManagerConfig} from "../../api/authelia/config.ts";
import {Button, Input} from "../../components";
import {useI18n} from "../../i18n/useI18n.ts";
import {IconDeviceFloppy, IconFileDatabase, IconFileSettings, IconFolder} from "@tabler/icons-react";

const Settings = () => {
    const {t} = useI18n();

    const [managerConfig, setManagerConfig] = useState<AppConfig | null>(null);
    const [error, setError] = useState<string | null>(null);

    const fetchManagerConfig = () => {
        getConfig()
            .then((data: AppConfig) => {
                setManagerConfig(data);
            })
            .catch((error) => {
                console.error("Erreur lors de la récupération de la configuration :", error);
            });
    };

    const handleSaveConfig = () => {
        if (managerConfig) {
            updateAutheliaManagerConfig(managerConfig.autheliaManager)
                .then((updatedConfig) => {
                    setError(null);
                    setManagerConfig(prev => prev ? { ...prev, autheliaManager: updatedConfig } : null);
                })
                .catch((error) => {
                    setError(error.message);
                });
        }
    }

    useEffect(() => {
        fetchManagerConfig();
    }, []);

    return (
        <div className={'flex flex-col gap-4'}>
            <div className={'flex flex-col gap-2 justify-center items-start'}>
                <h1 className={'text-4xl font-semibold'}>{t('nav.settings')}</h1>
                <p className={'text-gray-500'}>{t('settings.subtitle')}</p>
            </div>
            <div className={'flex flex-col gap-4 border border-gray-200 rounded-xl p-4 shadow-md'}>
                <div className={'flex flex-col gap-2'}>
                    <p className={'text-lg font-semibold'}>{t('settings.pathsTitle')}</p>
                    <p className={'text-gray-500'}>{t('settings.pathsDesc')}</p>
                </div>
                <div className={'flex flex-col gap-4'}>
                    <div className={'flex flex-col gap-2'}>
                        <div className={'flex items-center gap-2'}>
                            <IconFolder size={20} />
                            <p className={'font-semibold'}>{t('settings.configFolder')}</p>
                        </div>
                        <Input
                            value={managerConfig?.autheliaManager?.configFolder}
                            onChange={
                                (e) =>
                                    setManagerConfig(
                                        prev =>
                                            prev ? {
                                                ...prev,
                                                autheliaManager: {
                                                    ...prev.autheliaManager,
                                                    configFolder: e.target.value
                                                }
                                            } : null
                                    )
                            }
                            placeholder={'./config'}
                        />
                        <p className={'text-sm text-gray-500'}>{t('settings.configFolderDesc')}</p>
                    </div>
                </div>
                <div className={'flex flex-col gap-4'}>
                    <div className={'flex flex-col gap-2'}>
                        <div className={'flex items-center gap-2'}>
                            <IconFileSettings size={20} />
                            <p className={'font-semibold'}>{t('settings.configFile')}</p>
                        </div>
                        <Input
                            value={managerConfig?.autheliaManager?.configFile}
                            onChange={
                                (e) =>
                                    setManagerConfig(
                                        prev =>
                                            prev ? {
                                                ...prev,
                                                autheliaManager: {
                                                    ...prev.autheliaManager,
                                                    configFile: e.target.value
                                                }
                                            } : null
                                    )
                            }
                            placeholder={'configuration.yml'}
                        />
                        <p className={'text-sm text-gray-500'}>{t('settings.configFileDesc')}</p>
                    </div>
                </div>
                <div className={'flex flex-col gap-4'}>
                    <div className={'flex flex-col gap-2'}>
                        <div className={'flex items-center gap-2'}>
                            <IconFileDatabase size={20} />
                            <p className={'font-semibold'}>{t('settings.usersFile')}</p>
                        </div>
                        <Input
                            value={managerConfig?.autheliaManager?.usersFile}
                            onChange={
                                (e) =>
                                    setManagerConfig(
                                        prev =>
                                            prev ? {
                                                ...prev,
                                                autheliaManager: {
                                                    ...prev.autheliaManager,
                                                    usersFile: e.target.value
                                                }
                                            } : null
                                    )
                            }
                            placeholder={'users_database.yml'}
                        />
                        <p className={'text-sm text-gray-500'}>{t('settings.usersFileDesc')}</p>
                    </div>
                </div>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <div className={'w-fit'}>
                    <Button
                        startSlot={<IconDeviceFloppy size={20} />}
                        onClick={handleSaveConfig}
                    >
                        {t('common.save')}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default Settings;