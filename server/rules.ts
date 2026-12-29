import type { AccessRule } from "./authelia.js";

function toArray<T>(value: T | T[]): T[] {
    return Array.isArray(value) ? value : [value];
}

function covers(pattern: string, domain: string): boolean {
    return (
        pattern === domain ||
        (pattern.startsWith("*.") && domain.endsWith(pattern.slice(1)))
    );
}

// Vrai si `existing`, placée avant, empêcherait `added` de s'appliquer.
function shadows(existing: AccessRule, added: AccessRule): boolean {
    // Une règle limitée à un chemin, un réseau, etc. ne masque pas tout le domaine,
    // et `domain_regex` ne peut pas être comparé.
    if (
        !existing.domain ||
        ["resources", "networks", "methods", "query"].some((key) => key in existing)
    ) {
        return false;
    }

    const patterns = toArray(existing.domain);
    let broader = !existing.subject && !!added.subject;

    const all = toArray(added.domain).every((domain) => {
        const pattern = patterns.find((item) => covers(item, domain));

        broader ||= pattern !== undefined && pattern !== domain;

        return pattern !== undefined;
    });

    return all && broader;
}

/** Authelia applique la première règle qui correspond : l'ordre compte. */
export function insertRule(rules: AccessRule[], added: AccessRule): void {
    const index = rules.findIndex((rule) => shadows(rule, added));

    rules.splice(index === -1 ? rules.length : index, 0, added);
}
