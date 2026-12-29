import type {WebAuthnConfig} from "../../api/types.ts";
import {useEffect, useState} from "react";
import {getWebAuthnConfig, updateWebAuthnConfig} from "../../api/authelia/webauthn.ts";
import {Button, Input} from "../../components";
import {
    IconCertificate,
    IconClock,
    IconDeviceFloppy,
    IconDevices,
    IconKey,
    IconLabel,
    IconUser
} from "@tabler/icons-react";
import Toggle from "../../components/Toggle/Toggle.tsx";
import {ParamElem} from "./components/ParamElem.tsx";
import {useI18n} from "../../i18n/useI18n.ts";

const ATTESTATION_OPTIONS = ["none", "indirect", "direct"];
const ATTACHMENT_OPTIONS = ["", "platform", "cross-platform"];
const DISCOVERABILITY_OPTIONS = ["required", "preferred", "discouraged"];
const USER_VERIFICATION_OPTIONS = ["required", "preferred", "discouraged"];

const Passkeys = () => {
    const {t} = useI18n();

    const [webauthnConfig, setWebauthnConfig] = useState<WebAuthnConfig | null>(null);
    const [updating, setUpdating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchWebAuthnConfig = () => {
        getWebAuthnConfig().then((config) => {
            setWebauthnConfig(config);
        });
    }

    const handleToggleWebAuthn = () => {
        if (webauthnConfig === null || webauthnConfig === undefined || webauthnConfig.disable === undefined) {
            const defaultConfig: WebAuthnConfig = {
                disable: false
            }
            setWebauthnConfig(defaultConfig);
            setError(null);
            updateWebAuthnConfig(defaultConfig)
                .catch((error) => {
                    setError(error.message);
                });
            return;
        }

        const newConfig = { ...webauthnConfig, disable: !webauthnConfig?.disable };
        setWebauthnConfig(newConfig);
        setUpdating(true);
        setError(null);
        updateWebAuthnConfig(newConfig)
            .catch((error) => {
                setError(error.message);
            })
            .finally(() => {
                setUpdating(false);
            });
    }

    const handleSaveWebAuthnConfig = () => {
        if (webauthnConfig) {
            setUpdating(true);
            setError(null);
            updateWebAuthnConfig(webauthnConfig)
                .catch((error) => {
                    setError(error.message);
                })
                .finally(() => {
                    setUpdating(false);
                });
        }
    }

    useEffect(() => {
        fetchWebAuthnConfig();
    }, []);

    return (
        <div className={'flex flex-col gap-4'}>
            <div className={'flex flex-col gap-2 justify-center items-start'}>
                <h1 className={'text-4xl font-semibold'}>Passkeys</h1>
                <p className={'text-gray-500'}>{t('passkeys.subtitle')}</p>
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className={'flex flex-col gap-2'}>
                {webauthnConfig &&
                    <div className={'flex flex-col gap-2 p-4 border border-gray-200 rounded-xl shadow-md'}>
                        <div className={'flex items-start justify-between gap-2'}>
                            <div>
                                <h2 className={'text-lg font-semibold'}>{t('passkeys.webauthnTitle')}</h2>
                                <p className={'text-gray-500'}>{t('passkeys.webauthnSubtitle')}</p>
                            </div>
                            <Toggle isOn={(webauthnConfig.disable !== undefined && !webauthnConfig.disable)} onToggle={() => handleToggleWebAuthn()} />
                        </div>

                        {(webauthnConfig.disable !== undefined && !webauthnConfig.disable) && (
                            <>
                                <section className={'flex flex-col gap-2 py-4'}>
                                    <div className={('w-fit')}>
                                        <h3 className={'text-md font-semibold text-lg'}>{t('passkeys.general')}</h3>
                                        <div className={'block h-px bg-gray-200 w-1/2'} />
                                    </div>
                                    <ParamElem
                                        icon={<IconKey size={20}/>}
                                        title={t('passkeys.login')}
                                        input={
                                            <Toggle
                                                isOn={webauthnConfig.enable_passkey_login}
                                                onToggle={() => setWebauthnConfig({...webauthnConfig, enable_passkey_login: !webauthnConfig.enable_passkey_login})}
                                            />
                                        }
                                        description={t('passkeys.loginDesc')}
                                    />
                                    <ParamElem
                                        icon={<IconLabel size={20}/>}
                                        title={t('passkeys.name')}
                                        input={<Input
                                            value={webauthnConfig.display_name}
                                            placeholder={t('passkeys.namePlaceholder')}
                                            onChange={(e) => setWebauthnConfig({...webauthnConfig, display_name: e.target.value})}
                                        />}
                                        description={t('passkeys.nameDesc')}
                                    />
                                    <ParamElem
                                        icon={<IconClock size={20}/>}
                                        title={t('passkeys.timeout')}
                                        input={<Input
                                            value={webauthnConfig.timeout}
                                            onChange={(e) => setWebauthnConfig({...webauthnConfig, timeout: e.target.value})}
                                            placeholder={t('passkeys.timeoutPlaceholder')}
                                        />}
                                        description={t('passkeys.timeoutDesc')}
                                    />
                                    <ParamElem
                                        icon={<IconCertificate size={20}/>}
                                        title={t('passkeys.attestation')}
                                        input={
                                            <select
                                                value={webauthnConfig.attestation_conveyance_preference}
                                                defaultValue={""}
                                                onChange={(e) => setWebauthnConfig({...webauthnConfig, attestation_conveyance_preference: e.target.value})}
                                                className={'border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring focus:ring-purple-800'}
                                            >
                                                <option disabled value={""}>default: indirect</option>
                                                {ATTESTATION_OPTIONS.map((option) => (
                                                    <option key={option} value={option}>{option}</option>
                                                ))}
                                            </select>
                                        }
                                        description={t('passkeys.attestationDesc')}
                                    />
                                </section>
                                <section className={'flex flex-col gap-2 py-4'}>
                                    <div className={'w-fit'}>
                                        <h3 className={'text-md font-semibold text-lg'}>{t('passkeys.criteria')}</h3>
                                        <div className={'block h-px bg-gray-200 w-1/2'} />
                                    </div>
                                    <ParamElem
                                        icon={<IconDevices size={20}/>}
                                        title={t('passkeys.attachment')}
                                        input={
                                            <select
                                                value={webauthnConfig.selection_criteria?.attachment}
                                                onChange={(e) => setWebauthnConfig({...webauthnConfig, selection_criteria: {...webauthnConfig.selection_criteria, attachment: e.target.value}})}
                                                className={'border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring focus:ring-purple-800'}
                                            >
                                                {ATTACHMENT_OPTIONS.map((option) => (
                                                    <option key={option} value={option}>{option || t('common.none')}</option>
                                                ))}
                                            </select>
                                        }
                                        description={t('passkeys.attachmentDesc')}
                                    />
                                    <ParamElem
                                        icon={<IconUser size={20}/>}
                                        title={t('passkeys.discoverability')}
                                        input={
                                            <select
                                                value={webauthnConfig.selection_criteria?.discoverability}
                                                defaultValue={""}
                                                onChange={(e) => setWebauthnConfig({...webauthnConfig, selection_criteria: {...webauthnConfig.selection_criteria, discoverability: e.target.value}})}
                                                className={'border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring focus:ring-purple-800'}
                                            >
                                                <option value={""} disabled>default: preferred</option>
                                                {DISCOVERABILITY_OPTIONS.map((option) => (
                                                    <option key={option} value={option}>{option || t('common.none')}</option>
                                                ))}
                                            </select>
                                        }
                                        description={t('passkeys.discoverabilityDesc')}
                                    />
                                    <ParamElem
                                        icon={<IconUser size={20}/>}
                                        title={t('passkeys.userVerification')}
                                        input={
                                            <select
                                                value={webauthnConfig.selection_criteria?.user_verification}
                                                defaultValue={""}
                                                onChange={(e) => setWebauthnConfig({...webauthnConfig, selection_criteria: {...webauthnConfig.selection_criteria, user_verification: e.target.value}})}
                                                className={'border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring focus:ring-purple-800'}
                                            >
                                                <option value={""} disabled>default: preferred</option>
                                                {USER_VERIFICATION_OPTIONS.map((option) => (
                                                    <option key={option} value={option}>{option || t('common.none')}</option>
                                                ))}
                                            </select>
                                        }
                                        description={t('passkeys.userVerificationDesc')}
                                    />
                                </section>
                                <div className={'w-fit'}>
                                    <Button startSlot={<IconDeviceFloppy size={20}/>} onClick={handleSaveWebAuthnConfig} disabled={updating}>
                                        {updating ? t('common.saving') : t('common.save')}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                }
            </div>
        </div>
    );
}
export default Passkeys;