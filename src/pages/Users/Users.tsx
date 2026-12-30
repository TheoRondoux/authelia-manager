import {useEffect, useState} from "react";
import type {AutheliaUser} from "../../api/types.ts";
import {deleteUser, getUsers} from "../../api/authelia/users.ts";
import {Button, ConfirmModal, EmptyState, IconButton, Input, Tag} from "../../components";
import {IconEdit, IconPlus, IconTrash, IconZoom} from "@tabler/icons-react";
import {EditUserModal} from "./components/EditUserModal.tsx";
import {AddUserModal} from "./components/AddUserModal.tsx";
import {useI18n} from "../../i18n/useI18n.ts";

const Users = () => {
    const {t} = useI18n();

    const [users, setUsers] = useState<AutheliaUser[]>([]);
    const [searchValue, setSearchValue] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [userToDelete, setUserToDelete] = useState<AutheliaUser | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [openEditModal, setOpenEditModal] = useState<boolean>(false);
    const [selectedUser, setSelectedUser] = useState<AutheliaUser | null>(null);

    const [openAddModal, setOpenAddModal] = useState<boolean>(false);

    const fetchUsers = () => {
        getUsers().then((data) => {
            setUsers(data);
        });
    };

    const handleConfirmDelete = () => {
        if (!userToDelete) {
            return;
        }

        setIsDeleting(true);
        deleteUser(userToDelete.username).then(() => {
            setError(null);
            fetchUsers();
        }).catch((reason: Error) => setError(reason.message)).finally(() => {
            setIsDeleting(false);
            setUserToDelete(null);
        });
    }

    useEffect(() => {
        fetchUsers();
    }, []);

    return (
        <>
            <EditUserModal isOpen={openEditModal} onClose={() => setOpenEditModal(false)} user={selectedUser} updateUserList={fetchUsers} />
            <AddUserModal isOpen={openAddModal} onClose={() => setOpenAddModal(false)} updateUserList={fetchUsers} />
            <ConfirmModal
                isOpen={userToDelete !== null}
                title={t('users.deleteTitle')}
                description={t('users.deleteDescription', {name: userToDelete?.username ?? ''})}
                confirmLabel={t('common.delete')}
                isConfirming={isDeleting}
                onConfirm={handleConfirmDelete}
                onClose={() => setUserToDelete(null)}
            />
            <div className={'flex flex-col gap-4'}>
                <div className={'flex flex-col gap-2 justify-center items-start'}>
                    <h1 className={'text-4xl font-semibold'}>{t('nav.users')}</h1>
                    <p className={'text-gray-500'}>{t('users.subtitle')}</p>
                </div>
                <div className={'flex flex-col md:flex-row gap-2 justify-between'}>
                    <Input
                        value={searchValue}
                        onChange={(e) => setSearchValue(e.target.value)}
                        placeholder={t('users.search')}
                        startSlot={<IconZoom size={20}/>}
                    />
                    <div>
                        <Button
                            startSlot={<IconPlus size={24} />}
                            onClick={() => setOpenAddModal(true)}
                        >
                            {t('users.add')}
                        </Button>
                    </div>
                </div>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <div className={'flex flex-col border border-gray-200 rounded-2xl shadow-md'}>
                    {
                        users.filter((user) => user.displayname.toLowerCase().includes(searchValue.toLowerCase()) || user.username.toLowerCase().includes(searchValue.toLowerCase()) || user.email.toLowerCase().includes(searchValue.toLowerCase())).map((user) => (
                            <div key={user.username} className={'flex flex-col gap-3 not-last:border-b not-last:border-gray-200 p-4'}>
                                <div className={'flex items-center justify-between'}>
                                    <div className={'flex flex-col gap-3'}>
                                        <div className={'flex flex-col gap-px'}>
                                            <p className={'font-semibold'}>{user.displayname} <span className={'text-gray-500'}>({user.username})</span></p>
                                            <p className={'text-gray-500'}>{user.email}</p>
                                        </div>
                                        <div className={'flex gap-1'}>
                                            {user.groups.map((group, index) => (
                                                <Tag text={group} variant={'secondary'} key={index} />
                                            ))}
                                        </div>
                                    </div>
                                    <div className={'flex items-center gap-2'}>
                                        <IconButton
                                            onClick={() => { setSelectedUser(user); setOpenEditModal(true); }}
                                            icon={<IconEdit size={20} />}
                                        />
                                        <IconButton
                                            onClick={() => setUserToDelete(user)}
                                            icon={<IconTrash size={20} />} variant={'danger'}
                                        />
                                    </div>
                                </div>
                            </div>
                        ))
                    }
                    {users.length === 0 && <EmptyState message={t('users.empty')} />}
                </div>
            </div>
        </>
    );
}

export default Users;