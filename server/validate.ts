import path from "node:path";

import { HttpError } from "./errors.js";
import type { AccessRule, OidcClient, WebAuthnConfig } from "./authelia.js";

const POLICIES = ["bypass", "one_factor", "two_factor", "deny"];

function fail(message: string): never {
    throw new HttpError(400, message);
}

export function object(value: unknown, name = "corps de la requête"): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        fail(`Objet attendu : ${name}`);
    }

    return value as Record<string, unknown>;
}

// Une valeur sur une seule ligne : pas de caractères de contrôle.
function text(value: unknown, name: string, { empty = false, max = 255 } = {}): string {
    if (
        typeof value !== "string" ||
        value.length > max ||
        /\p{Cc}/u.test(value) ||
        (!empty && value.trim() === "")
    ) {
        fail(`Champ invalide : ${name}`);
    }

    return value;
}

function list(value: unknown, name: string): string[] {
    if (!Array.isArray(value)) {
        fail(`Liste attendue : ${name}`);
    }

    return value.map((item) => text(item, name, { max: 2000 }));
}

function filledList(value: unknown, name: string): string[] {
    const items = list(value, name);

    return items.length > 0 ? items : fail(`Liste vide : ${name}`);
}

function boolean(value: unknown, name: string): boolean {
    return typeof value === "boolean" ? value : fail(`Booléen attendu : ${name}`);
}

function oneOf(value: unknown, allowed: string[], name: string): string {
    return typeof value === "string" && allowed.includes(value)
        ? value
        : fail(`Valeur non autorisée : ${name}`);
}

function email(value: unknown): string {
    const address = text(value, "email", { empty: true });

    return address === "" || /^[^\s@<>,;]+@[^\s@<>,;]+$/.test(address)
        ? address
        : fail("Adresse e-mail invalide");
}

function password(value: unknown): string {
    return typeof value === "string" && value.length >= 8 && value.length <= 1024
        ? value
        : fail("Le mot de passe doit contenir au moins 8 caractères");
}

export function newUser(body: unknown) {
    const data = object(body);
    const username = text(data.username, "username", { max: 64 });

    if (!/^[A-Za-z0-9._@-]+$/.test(username) || username === "__proto__") {
        fail("Nom d'utilisateur : lettres, chiffres, « . », « _ », « @ » et « - » uniquement");
    }

    return {
        username,
        password: password(data.password),
        displayname: text(data.displayname, "displayname"),
        email: email(data.email ?? ""),
        groups: list(data.groups ?? [], "groups"),
        language: data.language === "en" ? "en" : "fr",
    };
}

export function userUpdate(body: unknown) {
    const data = object(body);

    return {
        ...(data.password !== undefined ? { password: password(data.password) } : {}),
        ...(data.displayname !== undefined
            ? { displayname: text(data.displayname, "displayname") }
            : {}),
        ...(data.email !== undefined ? { email: email(data.email) } : {}),
        ...(data.groups !== undefined ? { groups: list(data.groups, "groups") } : {}),
    };
}

function domain(value: unknown): string {
    const name = text(value, "domain");

    return /^[^\s/:,]+$/.test(name) ? name : fail(`Domaine invalide : ${name}`);
}

function subject(value: unknown): string {
    const item = text(value, "subject");

    return /^(user|group|oauth2:client):.+$/.test(item)
        ? item
        : fail(`Sujet invalide : ${item}`);
}

export function accessRule(body: unknown): AccessRule {
    const data = object(body);
    const domains = Array.isArray(data.domain)
        ? filledList(data.domain, "domain").map(domain)
        : domain(data.domain);
    const policy = oneOf(data.policy, POLICIES, "policy");

    if (data.subject === undefined) {
        return { domain: domains, policy };
    }

    if (policy === "bypass") {
        fail("Authelia n'accepte pas de sujet avec la politique bypass");
    }

    const subjects = Array.isArray(data.subject)
        ? data.subject.map((item) =>
              Array.isArray(item) ? item.map(subject) : subject(item)
          )
        : subject(data.subject);

    return { domain: domains, policy, subject: subjects };
}

function redirectUri(value: string): string {
    if (!URL.canParse(value) || value.includes("#") || value.includes("*")) {
        fail(`URI de redirection invalide : ${value}`);
    }

    return value;
}

// Seuls les champs connus sont retenus.
export function oidcClient(body: unknown): OidcClient {
    const data = object(body);
    const clientId = text(data.client_id, "client_id", { max: 100 });

    const client: OidcClient = {
        client_id: clientId,
        client_name: text(data.client_name, "client_name"),
        public: boolean(data.public, "public"),
        authorization_policy: text(data.authorization_policy, "authorization_policy"),
        require_pkce: boolean(data.require_pkce, "require_pkce"),
        redirect_uris: filledList(data.redirect_uris, "redirect_uris").map(redirectUri),
        scopes: filledList(data.scopes, "scopes"),
        response_types: filledList(data.response_types, "response_types"),
        grant_types: filledList(data.grant_types, "grant_types"),
    };

    for (const key of [
        "pkce_challenge_method",
        "access_token_signed_response_alg",
        "userinfo_signed_response_alg",
        "token_endpoint_auth_method",
    ] as const) {
        if (data[key] !== undefined && data[key] !== "") {
            client[key] = text(data[key], key);
        }
    }

    if (data.client_secret !== undefined && data.client_secret !== "") {
        client.client_secret = text(data.client_secret, "client_secret", { max: 512 });
    }

    return client;
}

export function newClientId(clientId: string): void {
    if (!/^[A-Za-z0-9._~-]+$/.test(clientId)) {
        fail("client_id : lettres, chiffres, « . », « _ », « ~ » et « - » uniquement");
    }
}

export function webAuthn(body: unknown): WebAuthnConfig {
    const data = object(body);
    const levels = ["", "discouraged", "preferred", "required"];

    for (const key of ["disable", "enable_passkey_login"]) {
        if (data[key] !== undefined) {
            boolean(data[key], key);
        }
    }

    if (data.display_name !== undefined) {
        text(data.display_name, "display_name", { empty: true });
    }

    if (data.timeout !== undefined && typeof data.timeout !== "number") {
        text(data.timeout, "timeout", { empty: true });
    }

    if (data.attestation_conveyance_preference !== undefined) {
        oneOf(
            data.attestation_conveyance_preference,
            ["", "none", "indirect", "direct"],
            "attestation_conveyance_preference"
        );
    }

    if (data.selection_criteria !== undefined) {
        const criteria = object(data.selection_criteria, "selection_criteria");

        if (criteria.attachment !== undefined) {
            oneOf(criteria.attachment, ["", "platform", "cross-platform"], "attachment");
        }

        for (const key of ["discoverability", "user_verification"]) {
            if (criteria[key] !== undefined) {
                oneOf(criteria[key], levels, key);
            }
        }
    }

    for (const key of ["filtering", "metadata"]) {
        if (data[key] !== undefined) {
            object(data[key], key);
        }
    }

    return data as WebAuthnConfig;
}

export function managerConfig(body: unknown) {
    const data = object(body);
    const fileName = (value: unknown, name: string) => {
        const file = text(value, name);

        return path.basename(file) === file && /\.ya?ml$/.test(file)
            ? file
            : fail(`${name} doit être un nom de fichier .yml, sans dossier`);
    };
    const config = {
        configFolder: text(data.configFolder, "configFolder", { max: 1000 }),
        configFile: fileName(data.configFile, "configFile"),
        usersFile: fileName(data.usersFile, "usersFile"),
    };

    return config.configFile !== config.usersFile
        ? config
        : fail("Les deux fichiers doivent être différents");
}
