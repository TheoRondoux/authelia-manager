import React, {useEffect} from "react";
import type {AutheliaUser} from "../../../api/types.ts";
import {Button, IconButton, Input, Loader, Modal} from "../../../components";
import {IconCheck, IconMinus, IconPlus, IconX} from "@tabler/icons-react";
import {useI18n} from "../../../i18n/useI18n.ts";
import {updateUser} from "../../../api/authelia/users.ts";
import {PasswordField} from "./PasswordField.tsx";

interface EditUserModalProps {
    isOpen: boolean;
    onClose: () => void;
    user: AutheliaUser | null;
    updateUserList?: () => void;
}

export const EditUserModal: React.FC<EditUserModalProps> = ({isOpen, onClose, user, updateUserList}) => {
    const {t} = useI18n();
    const [username, setUsername] = React.useState('');
    const [email, setEmail] = React.useState('');
    const [displayname, setDisplayname] = React.useState('');
    const [groups, setGroups] = React.useState<string[]>([]);
    const [password, setPassword] = React.useState('');
    const [isSaving, setIsSaving] = React.useState(false);
    const [newGroup, setNewGroup] = React.useState('');
    const [isAddingGroup, setIsAddingGroup] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const handleClose = () => {
        if (!isSaving) {
            onClose();
        }
    }

    const handleSave = () => {
        setIsSaving(true);
        updateUser(username, {
            email,
            displayname,
            groups,
            ...(password ? {password} : {})
        }).then(
            () => {
                if (updateUserList) {
                    updateUserList();
                }
                setError(null);
                handleClose();
            }
        ).catch((reason: Error) => {
            setError(reason.message);
        }).finally(() => {
            setIsSaving(false);
        });
    }

    useEffect(() => {
        // `isOpen` : un mot de passe saisi puis annulé ne doit pas rester dans le champ.
        if (isOpen && user) {
            setPassword('');
            setUsername(user.username);
            setEmail(user.email);
            setDisplayname(user.displayname);
            setGroups(user.groups);
            setError(null);
        }
    }, [isOpen, user]);

    if (!user) {
        onClose();
        return null;
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <div className={'w-80'}>
                <div className={'flex flex-col gap-4'}>
                    <h2 className={'text-2xl font-semibold'}>{t('users.editTitle')}</h2>
                    <Input label={t('common.username')} value={username} disabled />
                    <Input label={t('common.email')} value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Input label={t('common.displayName')} value={displayname} onChange={(e) => setDisplayname(e.target.value)} />
                    {isOpen && (
                        <div className={'flex flex-col gap-1'}>
                            <PasswordField label={t('users.newPassword')} value={password} onChange={setPassword} />
                            <p className={'text-xs text-gray-500'}>{t('users.newPasswordHint')}</p>
                        </div>
                    )}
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
                            { !isAddingGroup && <IconButton onClick={() => setIsAddingGroup(true)} icon={<IconPlus size={20} />} variant="default" />}
                            { isAddingGroup && (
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
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <div className={'flex gap-2 pt-4'}>
                    <Button
                        onClick={onClose}
                        variant={'secondary'}
                    >
                        {t('common.cancel')}
                    </Button>
                    <Button
                        onClick={() =>  handleSave()}
                        disabled={isSaving || (password !== '' && password.length < 8)}
                    >
                        {isSaving ? <Loader size={20} /> : t('common.save')}
                    </Button>
                </div>
            </div>
        </Modal>
    )
}