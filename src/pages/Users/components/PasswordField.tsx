import React from "react";
import {IconCheck, IconCopy, IconEye, IconEyeOff, IconRefresh} from "@tabler/icons-react";
import {IconButton, Input} from "../../../components";
import {useI18n} from "../../../i18n/useI18n.ts";
import {generatePassword} from "../../../utils/password.ts";

interface PasswordFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
}

// Champ mot de passe avec génération, affichage et copie.
export const PasswordField: React.FC<PasswordFieldProps> = ({label, value, onChange}) => {
    const {t} = useI18n();
    const [showPassword, setShowPassword] = React.useState(false);
    // La valeur copiée, pour que la coche disparaisse dès que le mot de passe change.
    const [copied, setCopied] = React.useState('');
    const [copyFailed, setCopyFailed] = React.useState(false);

    const handleCopy = async () => {
        try {
            // `navigator.clipboard` n'existe pas hors HTTPS / localhost.
            await navigator.clipboard.writeText(value);
            setCopied(value);
            setCopyFailed(false);
        } catch {
            setCopyFailed(true);
            setShowPassword(true);
        }
    };

    return (
        <div className={'flex flex-col gap-1'}>
            <Input
                label={label}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={'min-w-0 font-mono'}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                endSlot={
                    <div className={'flex -my-2'}>
                        <IconButton
                            onClick={() => onChange(generatePassword())}
                            icon={<IconRefresh size={18} />}
                            label={t('users.regeneratePassword')}
                        />
                        <IconButton
                            onClick={() => setShowPassword(!showPassword)}
                            icon={showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                            label={t(showPassword ? 'users.hidePassword' : 'users.showPassword')}
                        />
                        <IconButton
                            onClick={handleCopy}
                            icon={value && copied === value ? <IconCheck size={18} /> : <IconCopy size={18} />}
                            label={t('users.copyPassword')}
                            disabled={!value}
                        />
                    </div>
                }
            />
            {copyFailed && (
                <p role="alert" className={'text-xs text-red-600'}>{t('users.copyFailed')}</p>
            )}
        </div>
    );
};
