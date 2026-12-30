import type {AccessRule} from "../../api/types.ts";
import {useEffect, useState} from "react";
import {deleteAccessRule, getAccessRules} from "../../api/authelia/access-rules.ts";
import {Button, ConfirmModal, EmptyState, IconButton, Input, Tag} from "../../components";
import {IconEdit, IconPlus, IconTrash, IconZoom} from "@tabler/icons-react";
import {EditAccessRuleModal} from "./components/EditAccessRuleModal.tsx";
import {AddAccessRuleModal} from "./components/AddAccessRuleModal.tsx";
import {useI18n} from "../../i18n/useI18n.ts";
import {domainLabel, subjectLabel, toSubjects} from "../../utils/rules.ts";

const AccessRules = () => {
    const {t} = useI18n();
    const [accessRules, setAccessRules] = useState<AccessRule[]>([]);
    const [searchValue, setSearchValue] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [ruleToDelete, setRuleToDelete] = useState<{rule: AccessRule, index: number} | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [openEditModal, setOpenEditModal] = useState<boolean>(false);
    const [selectedRule, setSelectedRule] = useState<AccessRule | null>(null);
    const [selectedRuleIndex, setSelectedRuleIndex] = useState<number | null>(null);

    const [openAddModal, setOpenAddModal] = useState<boolean>(false);

    const fetchAccessRules = () => {
        getAccessRules().then((data) => {
            setAccessRules(data);
        });
    };

    const handleConfirmDelete = () => {
        if (!ruleToDelete) {
            return;
        }

        setIsDeleting(true);
        deleteAccessRule(ruleToDelete.index, ruleToDelete.rule).then(() => {
            setError(null);
        }).catch((reason: Error) => setError(reason.message)).finally(() => {
            // Même en cas de refus : la liste affichée est peut-être périmée.
            fetchAccessRules();
            setIsDeleting(false);
            setRuleToDelete(null);
        });
    }

    useEffect(() => {
        fetchAccessRules();
    }, []);

    return (
        <>
            <EditAccessRuleModal isOpen={openEditModal} onClose={() => setOpenEditModal(false)} rule={selectedRule} ruleIndex={selectedRuleIndex} updateAccessRuleList={fetchAccessRules} />
            <AddAccessRuleModal isOpen={openAddModal} onClose={() => setOpenAddModal(false)} updateAccessRuleList={fetchAccessRules} />
            <ConfirmModal
                isOpen={ruleToDelete !== null}
                title={t('rules.deleteTitle')}
                description={t('rules.deleteDescription', {domain: ruleToDelete ? domainLabel(ruleToDelete.rule.domain) : ''})}
                confirmLabel={t('common.delete')}
                isConfirming={isDeleting}
                onConfirm={handleConfirmDelete}
                onClose={() => setRuleToDelete(null)}
            />
            <div className={'flex flex-col gap-4'}>
                <div className={'flex flex-col gap-2 justify-center items-start'}>
                    <h1 className={'text-4xl font-semibold'}>{t('nav.accessRules')}</h1>
                    <p className={'text-gray-500'}>{t('rules.subtitle')}</p>
                </div>
                <div className={'flex flex-col md:flex-row gap-2 justify-between'}>
                    <Input
                        value={searchValue}
                        onChange={(e) => setSearchValue(e.target.value)}
                        placeholder={t('rules.search')}
                        startSlot={<IconZoom size={20}/>}
                    />
                    <div>
                        <Button
                            startSlot={<IconPlus size={24} />}
                            onClick={() => setOpenAddModal(true)}
                        >
                            {t('rules.add')}
                        </Button>
                    </div>
                </div>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <div className={'flex flex-col border border-gray-200 rounded-2xl shadow-md'}>
                    {
                        accessRules
                            .map((rule, index) => ({rule, index}))
                            .filter(({rule}) => domainLabel(rule.domain).toLowerCase().includes(searchValue.toLowerCase()) || rule.policy.toLowerCase().includes(searchValue.toLowerCase()))
                            .map(({rule, index}) => (
                                <div key={index} className={'flex flex-col gap-3 not-last:border-b not-last:border-gray-200 p-4'}>
                                    <div className={'flex items-center justify-between'}>
                                        <div className={'flex flex-col gap-3'}>
                                            <div className={'flex flex-col gap-px'}>
                                                <p className={'font-semibold'}>{domainLabel(rule.domain)}</p>
                                                <p className={'text-gray-500'}>{t('rules.policyValue', {policy: rule.policy})}</p>
                                            </div>
                                            <div className={'flex gap-1'}>
                                                {toSubjects(rule.subject).map((item, subIndex) => (
                                                    <Tag key={subIndex} text={subjectLabel(item)} variant={'secondary'} />
                                                ))}
                                            </div>
                                        </div>
                                        <div className={'flex items-center gap-2'}>
                                            <IconButton
                                                onClick={() => { setSelectedRule(rule); setSelectedRuleIndex(index); setOpenEditModal(true); }}
                                                icon={<IconEdit size={20} />}
                                            />
                                            <IconButton
                                                onClick={() => setRuleToDelete({rule, index})}
                                                icon={<IconTrash size={20} />} variant={'danger'}
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))
                    }
                    {accessRules.length === 0 && <EmptyState message={t('rules.empty')} />}
                </div>
            </div>
        </>
    );
}

export default AccessRules;