export type AccessControl = {
    default_policy?: string;
    rules?: {
        domain?: string | string[];
        policy: string;
        subject?: string | (string | string[])[];
        resources?: unknown;
        networks?: unknown;
        methods?: unknown;
        query?: unknown;
    }[];
};

type Account = {
    username: string;
    groups: string[];
};

function toArray<T>(value: T | T[] | undefined): T[] {
    if (value === undefined) {
        return [];
    }
    return Array.isArray(value) ? value : [value];
}

// Une liste de sujets est un « ou » ; une liste imbriquée est un « et ».
function matchesSubject(
    subject: string | (string | string[])[] | undefined,
    account: Account
): boolean {
    const alternatives = toArray<string | string[]>(subject);

    return (
        alternatives.length === 0 ||
        alternatives.some((alternative) =>
            toArray(alternative).every(
                (item) =>
                    item === `user:${account.username}` ||
                    account.groups.some((group) => item === `group:${group}`)
            )
        )
    );
}

function expandDomain(domain: string, account: Account): string[] {
    const withUser = domain.toLowerCase().replaceAll("{user}", account.username.toLowerCase());

    return withUser.includes("{group}")
        ? account.groups.map((group) => withUser.replaceAll("{group}", group.toLowerCase()))
        : [withUser];
}

function coversDomain(pattern: string, domain: string): boolean {
    return (
        pattern === domain ||
        (pattern.startsWith("*.") && domain.endsWith(pattern.slice(1)))
    );
}

/**
 * Domaines de `access_control` auxquels le compte a accès. Comme Authelia,
 * la première règle qui correspond l'emporte, sinon `default_policy`.
 * Les règles limitées à un chemin, un réseau, une méthode ou une requête sont
 * ignorées, de même que `domain_regex` : on ne peut pas en déduire un site.
 */
export function listAccessibleSites(
    accessControl: AccessControl | undefined,
    account: Account
): string[] {
    const rules = accessControl?.rules ?? [];
    const domains = new Set(
        rules.flatMap((rule) =>
            toArray(rule.domain).flatMap((domain) => expandDomain(domain, account))
        )
    );

    return [...domains]
        .filter((domain) => {
            const match = rules.find(
                (rule) =>
                    !rule.resources &&
                    !rule.networks &&
                    !rule.methods &&
                    !rule.query &&
                    toArray(rule.domain)
                        .flatMap((pattern) => expandDomain(pattern, account))
                        .some((pattern) => coversDomain(pattern, domain)) &&
                    matchesSubject(rule.subject, account)
            );
            const policy = match?.policy ?? accessControl?.default_policy ?? "deny";

            return policy !== "deny";
        })
        .sort();
}
