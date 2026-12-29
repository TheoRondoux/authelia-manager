import React, {useEffect} from "react";
import {Button, IconButton, Input, Loader, Modal} from "../../../components";
import {IconCheck, IconCopy, IconEye, IconEyeOff, IconMinus, IconPlus, IconRefresh, IconX} from "@tabler/icons-react";
import {useI18n} from "../../../i18n/useI18n.ts";
import {createUser} from "../../../api/authelia/users.ts";
import type {CreatedUser} from "../../../api/types.ts";
import {generatePassword} from "../../../utils/password.ts";

interface AddUserModalProps {
    isOpen: boolean;
    onClose: () => void;
    updateUserList?: () => void;
}

export const AddUserModal: React.FC<AddUserModalProps> = ({isOpen, onClose, updateUserList}) => {
    const {t, lang} = useI18n();
    const [username, setUsername] = React.useState('');
    const [password, setPassword] = React.useState('');
    const [showPassword, setShowPassword] = React.useState(false);
    const [copyStatus, setCopyStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');
    const [email, setEmail] = React.useState('');
    const [displayname, setDisplayname] = React.useState('');
    const [groups, setGroups] = React.useState<string[]>([]);
    const [isSaving, setIsSaving] = React.useState(false);
    // Renseigné quand le compte est créé mais que le mail n'est pas parti : la fenêtre reste alors ouverte.
    const [mailProblem, setMailProblem] = React.useState<CreatedUser['mail'] | null>(null);
    const [newGroup, setNewGroup] = React.useState('');
    const [isAddingGroup, setIsAddingGroup] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const handleClose = () => {
        if (!isSaving) {
            onClose();
        }
    };

    const handlePasswordChange = (value: string) => {
        setPassword(value);
        setCopyStatus('idle');
    };

    const handleRegenerate = () => {
        handlePasswordChange(generatePassword());
    };

    const handleCopy = async () => {
        try {
            // `navigator.clipboard` n'existe pas hors HTTPS / localhost.
            await navigator.clipboard.writeText(password);
            setCopyStatus('copied');
        } catch {
            setCopyStatus('failed');
            setShowPassword(true);
        }
    };

    const handleSave = () => {
        if (password.length < 8) {
            return;
        }
        setIsSaving(true);
        setError(null);
        createUser({
            username,
            password,
            email,
            displayname,
            groups,
            language: lang
        }).then(({mail}) => {
            if (updateUserList) {
                updateUserList();
            }
            if (mail.status === 'sent') {
                onClose();
            } else {
                setMailProblem(mail);
            }
        }).catch((reason: Error) => {
            setError(reason.message);
        }).finally(() => {
            setIsSaving(false);
        });
    };

    useEffect(() => {
        if (isOpen) {
            setUsername('');
            setMailProblem(null);
            setError(null);
            setPassword(generatePassword());
            setShowPassword(false);
            setCopyStatus('idle');
            setEmail('');
            setDisplayname('');
            setGroups([]);
            setNewGroup('');
            setIsAddingGroup(false);
        }
    }, [isOpen]);

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <div className={'w-80'}>
                <div className={'flex flex-col gap-4'}>
                    <h2 className={'text-2xl font-semibold'}>{t('users.addTitle')}</h2>
                    <Input label={t('common.username')} value={username} onChange={(e) => setUsername(e.target.value)} />
                    <div className={'flex flex-col gap-1'}>
                        <Input
                            label={t('users.password')}
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            className={'min-w-0 font-mono'}
                            value={password}
                            onChange={(e) => handlePasswordChange(e.target.value)}
                            endSlot={
                                <div className={'flex -my-2'}>
                                    <IconButton
                                        onClick={handleRegenerate}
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
                                        icon={copyStatus === 'copied' ? <IconCheck size={18} /> : <IconCopy size={18} />}
                                        label={t('users.copyPassword')}
                                        disabled={!password}
                                    />
                                </div>
                            }
                        />
                        {copyStatus === 'failed' && (
                            <p role="alert" className={'text-xs text-red-600'}>{t('users.copyFailed')}</p>
                        )}
                    </div>
                    <Input label={t('common.email')} value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Input label={t('common.displayName')} value={displayname} onChange={(e) => setDisplayname(e.target.value)} />
                    <div>
                        <p className={'text-sm text-gray-600'}>{t('common.groups')}</p>
                        <div className={'flex gap-2 items-end flex-wrap'}>
                            {groups.map((group, index) => (
                                <div key={index} className={'flex items-center gap-2 mt-2'}>
                                    <span className={'flex items-center gap-2 py-1 px-2 border border-gray-200 rounded-lg text-xs'}>
                                        {group}
                                        <IconButton onClick={() => {
                                            setGroups(groups.filter((_, i) => i !== index));
                                        }} icon={<IconMinus size={12} />} variant="danger" />
                                    </span>
                                </div>
                            ))}
                            {!isAddingGroup && <IconButton onClick={() => setIsAddingGroup(true)} icon={<IconPlus size={20} />} variant="default" />}
                            {isAddingGroup && (
                                <div className={'flex gap-2 items-center'}>
                                    <Input
                                        value={newGroup}
                                        onChange={(e) => setNewGroup(e.target.value)}
                                        placeholder={t('common.groupName')}
                                        className={'mt-2'}
                                    />
                                    <div className={'flex gap-2 mt-2'}>
                                        <IconButton onClick={() => {
                                            if (newGroup.trim() !== '') {
                                                setGroups([...groups, newGroup.trim()]);
                                                setNewGroup('');
                                                setIsAddingGroup(false);
                                            }
                                        }} icon={<IconCheck size={20} />} variant="default" />
                                        <IconButton onClick={() => {
                                            setNewGroup('');
                                            setIsAddingGroup(false);
                                        }} icon={<IconX size={20} />} variant="danger" />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                {mailProblem && mailProblem.status !== 'sent' && (
                    <p role="alert" className={'mt-4 text-sm text-amber-700 break-words'}>
                        {t(`users.mail.${mailProblem.status}`)}
                        {mailProblem.error && ` (${mailProblem.error})`}
                    </p>
                )}
                {error && <p role="alert" className="pt-2 text-sm text-red-600">{error}</p>}
                <div className={'flex justify-end gap-2 pt-4'}>
                    <Button
                        onClick={handleClose}
                        variant={'secondary'}
                    >
                        {t(mailProblem ? 'common.close' : 'common.cancel')}
                    </Button>
                    {!mailProblem && (
                        <Button
                            onClick={handleSave}
                            disabled={isSaving || password.length < 8}
                        >
                            {isSaving ? <Loader size={20} /> : t('common.save')}
                        </Button>
                    )}
                </div>
            </div>
        </Modal>
    )
}