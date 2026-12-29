import type {AccessRule, Subject} from "../api/types.ts";

export const domainLabel = (domain: AccessRule["domain"] | undefined) =>
    [domain ?? []].flat().join(", ");

export const parseDomains = (value: string): AccessRule["domain"] => {
    const domains = value.split(",").map((item) => item.trim()).filter(Boolean);

    return domains.length === 1 ? domains[0] : domains;
};

export const toSubjects = (subject: AccessRule["subject"]): Subject[] =>
    subject === undefined ? [] : Array.isArray(subject) ? subject : [subject];

// Une liste imbriquée signifie que toutes les conditions sont requises.
export const subjectLabel = (subject: Subject) => [subject].flat().join(" + ");
