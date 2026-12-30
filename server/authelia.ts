import { isDeepStrictEqual } from "node:util";

import {
    readYaml,
    writeYaml,
} from "./yaml.js";

import {
    getConfigurationFile,
    getUsersFile,
} from "./config.js";

import { HttpError } from "./errors.js";
import { protectClientSecret } from "./oidc-secret.js";
import { hashPassword } from "./password.js";
import { insertRule } from "./rules.js";
import { ADMIN_GROUP } from "./security.js";
import { newClientId } from "./validate.js";
import type { SmtpConfig } from "./mail.js";

type RawUser = {
    password: string;
    displayname: string;
    email: string;
    groups: string[];
    disabled?: boolean;
};

type UsersDatabase = {
    users: Record<string, RawUser>;
};

type SessionCookie = {
    authelia_url?: string;
};

type Configuration = {
    access_control?: {
        default_policy?: string;
        rules?: AccessRule[];
    };

    identity_providers?: {
        oidc?: {
            clients?: OidcClient[];
        };
    };

    webauthn?: WebAuthnConfig;

    notifier?: {
        smtp?: SmtpConfig;
    };

    session?: {
        // Authelia attend une liste, mais un objet seul est aussi lu.
        cookies?: SessionCookie | SessionCookie[];
    };
};

export type AccessRule = {
    domain: string | string[];
    policy: string;
    subject?: string | (string | string[])[];
};

export type OidcClient = {
    client_id: string;
    client_name: string;
    client_secret?: string;
    public: boolean;
    authorization_policy: string;
    require_pkce: boolean;
    pkce_challenge_method?: string;
    redirect_uris: string[];
    scopes: string[];
    response_types: string[];
    grant_types: string[];
    access_token_signed_response_alg?: string;
    userinfo_signed_response_alg?: string;
    token_endpoint_auth_method?: string;
};

export type WebAuthnConfig = {
    disable?: boolean;
    enable_passkey_login?: boolean;
    display_name?: string;
    attestation_conveyance_preference?: string;
    timeout?: string;

    selection_criteria?: {
        attachment?: string;
        discoverability?: string;
        user_verification?: string;
    };

    filtering?: {
        permitted_aaguids?: string[];
        prohibited_aaguids?: string[];
        prohibit_backup_eligibility?: boolean;
    };

    metadata?: {
        enabled?: boolean;
        cache_policy?: string;
        validate_trust_anchor?: boolean;
        validate_entry?: boolean;
        validate_entry_permit_zero_aaguid?: boolean;
        validate_status?: boolean;
    };
};

/* CONFIGURATION */

export async function readUsers() {
    const file = await getUsersFile();

    return readYaml<UsersDatabase>(file);
}

export async function readConfiguration() {
    const file = await getConfigurationFile();

    return readYaml<Configuration>(file);
}

/* USERS */

function isAdmin(user: { groups?: string[]; disabled?: boolean }): boolean {
    return !user.disabled && (user.groups ?? []).includes(ADMIN_GROUP);
}

// Refuse ce qui ferait perdre l'accès au manager : à soi-même, ou à tout le monde.
// `groups` vaut `null` quand le compte est supprimé. `actor` est la personne
// connectée, si le reverse proxy transmet `Remote-User`.
function keepAnAdmin(
    database: UsersDatabase,
    username: string,
    groups: string[] | null,
    actor: string
): void {
    const user = database.users[username];
    const self = actor.toLowerCase() === username.toLowerCase();

    if (self && groups === null) {
        throw new HttpError(409, "Vous ne pouvez pas supprimer votre propre compte");
    }

    if (!isAdmin(user) || groups?.includes(ADMIN_GROUP)) {
        return;
    }

    if (self) {
        throw new HttpError(409, `Vous ne pouvez pas vous retirer du groupe ${ADMIN_GROUP}`);
    }

    const others = Object.entries(database.users).some(
        ([name, other]) => name !== username && isAdmin(other)
    );

    if (!others) {
        throw new HttpError(409, `Il doit rester au moins un compte dans le groupe ${ADMIN_GROUP}`);
    }
}

export async function getUsers() {
    const database = await readUsers();

    return Object.entries(database.users ?? {}).map(
        ([username, user]) => ({
            username,
            displayname: user.displayname,
            email: user.email,
            groups: user.groups ?? [],
        })
    );
}

export async function getUser(username: string) {
    const database = await readUsers();

    const user = database.users?.[username];

    if (!user || !Object.hasOwn(database.users, username)) {
        throw new HttpError(404, "Utilisateur introuvable");
    }

    return {
        username,
        displayname: user.displayname,
        email: user.email,
        groups: user.groups ?? [],
    };
}

export async function createUser(
    username: string,
    user: {
        password: string;
        displayname: string;
        email: string;
        groups: string[];
    }
) {
    const database = await readUsers();

    if (Object.hasOwn(database.users ?? {}, username)) {
        throw new HttpError(409, "Cet utilisateur existe déjà");
    }

    const passwordHash = await hashPassword(user.password);

    database.users ??= {};

    database.users[username] = {
        password: passwordHash,
        displayname: user.displayname,
        email: user.email,
        groups: user.groups ?? [],
    };

    const file = await getUsersFile();

    await writeYaml(file, database);

    console.log(`Utilisateur ${username} créé avec succès`);

    return getUser(username);
}

export async function updateUser(
    username: string,
    data: {
        password?: string;
        displayname?: string;
        email?: string;
        groups?: string[];
    },
    actor = ""
) {
    const database = await readUsers();

    if (!Object.hasOwn(database.users ?? {}, username)) {
        throw new HttpError(404, "Utilisateur introuvable");
    }

    const currentUser = database.users[username];

    if (data.password !== undefined) {
        currentUser.password = await hashPassword(data.password);
    }

    if (data.displayname !== undefined) {
        currentUser.displayname = data.displayname;
    }

    if (data.email !== undefined) {
        currentUser.email = data.email;
    }

    if (data.groups !== undefined) {
        keepAnAdmin(database, username, data.groups, actor);
        currentUser.groups = data.groups;
    }

    const file = await getUsersFile();

    await writeYaml(file, database);

    return getUser(username);
}

export async function deleteUser(username: string, actor = "") {
    const database = await readUsers();

    if (!Object.hasOwn(database.users ?? {}, username)) {
        throw new HttpError(404, "Utilisateur introuvable");
    }

    keepAnAdmin(database, username, null, actor);

    delete database.users[username];

    const file = await getUsersFile();

    await writeYaml(file, database);
}

/* GROUPS */

export async function getGroups(): Promise<string[]> {
    const database = await readUsers();

    const groups = new Set<string>();

    for (const user of Object.values(database.users ?? {})) {
        for (const group of user.groups ?? []) {
            groups.add(group);
        }
    }

    return [...groups].sort();
}

/* RULES */

export async function getAccessRules() {
    const config = await readConfiguration();

    return config.access_control?.rules ?? [];
}

export async function createAccessRule(rule: AccessRule) {
    const config = await readConfiguration();

    config.access_control ??= {};
    config.access_control.rules ??= [];

    insertRule(config.access_control.rules, rule);

    const file = await getConfigurationFile();

    await writeYaml(file, config);

    return rule;
}

// Les règles sont désignées par leur position : on vérifie que c'est bien celle
// que l'utilisateur avait sous les yeux.
function checkRule(rules: AccessRule[], index: number, previous: unknown): void {
    if (previous === undefined) {
        throw new HttpError(400, "Champ obligatoire : previous");
    }

    if (
        !rules[index] ||
        !isDeepStrictEqual(JSON.parse(JSON.stringify(rules[index])), previous)
    ) {
        throw new HttpError(409, "Les règles ont changé entre-temps : vérifiez la liste et recommencez");
    }
}

export async function updateAccessRule(
    index: number,
    rule: AccessRule,
    previous: unknown
) {
    const config = await readConfiguration();

    const rules = config.access_control?.rules ?? [];

    checkRule(rules, index, previous);

    // Le formulaire ne gère que ces champs : les autres (resources, networks,
    // methods, query…) sont conservés.
    const preserved: Partial<AccessRule> = { ...rules[index] };

    delete preserved.domain;
    delete preserved.policy;
    delete preserved.subject;

    rules[index] = { ...preserved, ...rule };

    const file = await getConfigurationFile();

    await writeYaml(file, config);

    return rule;
}

export async function deleteAccessRule(index: number, previous: unknown) {
    const config = await readConfiguration();

    const rules = config.access_control?.rules ?? [];

    checkRule(rules, index, previous);

    rules.splice(index, 1);

    const file = await getConfigurationFile();

    await writeYaml(file, config);
}

/* OIDC CLIENTS */

const OIDC_FORM_FIELDS = new Set([
    "client_id",
    "client_name",
    "client_secret",
    "public",
    "authorization_policy",
    "require_pkce",
    "pkce_challenge_method",
    "redirect_uris",
    "scopes",
    "response_types",
    "grant_types",
    "access_token_signed_response_alg",
    "userinfo_signed_response_alg",
    "token_endpoint_auth_method",
]);

// Le secret (ou son empreinte) ne quitte jamais le serveur.
function publicClient({ client_secret, ...client }: OidcClient) {
    return { ...client, has_client_secret: !!client_secret };
}

async function withProtectedSecret(client: OidcClient): Promise<OidcClient> {
    const { client_secret, ...rest } = client;

    if (client.public) {
        return rest;
    }

    if (!client_secret) {
        throw new HttpError(400, "Un secret est obligatoire pour un client confidentiel");
    }

    return {
        ...rest,
        client_secret: await protectClientSecret(
            client_secret,
            client.token_endpoint_auth_method
        ),
    };
}

export async function getOidcClients() {
    const config = await readConfiguration();

    return (config.identity_providers?.oidc?.clients ?? []).map(publicClient);
}

export async function createOidcClient(client: OidcClient) {
    newClientId(client.client_id);

    const config = await readConfiguration();

    config.identity_providers ??= {};
    config.identity_providers.oidc ??= {};
    config.identity_providers.oidc.clients ??= [];

    const clients = config.identity_providers.oidc.clients;

    if (clients.some((c) => c.client_id === client.client_id)) {
        throw new HttpError(409, "Ce client OIDC existe déjà");
    }

    const created = await withProtectedSecret(client);

    clients.push(created);

    await writeYaml(await getConfigurationFile(), config);

    return publicClient(created);
}

export async function updateOidcClient(clientId: string, client: OidcClient) {
    const config = await readConfiguration();

    const clients =
        config.identity_providers?.oidc?.clients ?? [];

    const index = clients.findIndex(
        (c) => c.client_id === clientId
    );

    if (index === -1) {
        throw new HttpError(404, "Client OIDC introuvable");
    }

    if (client.client_id !== clientId) {
        throw new HttpError(400, "Le client_id ne peut pas être modifié");
    }

    // Les champs gérés par le formulaire sont remplacés (ou retirés s'ils sont
    // vides) ; les autres (consent_mode, claims_policy…) sont conservés.
    const preserved = Object.fromEntries(
        Object.entries(clients[index]).filter(
            ([key]) => !OIDC_FORM_FIELDS.has(key)
        )
    );

    // Sans nouveau secret, on garde l'actuel.
    const updated = await withProtectedSecret({
        client_secret: clients[index].client_secret,
        ...client,
    });

    clients[index] = { ...preserved, ...updated };

    await writeYaml(await getConfigurationFile(), config);

    return publicClient(clients[index]);
}

export async function deleteOidcClient(
    clientId: string
): Promise<void> {
    const config = await readConfiguration();

    const clients =
        config.identity_providers?.oidc?.clients ?? [];

    const index = clients.findIndex(
        (c) => c.client_id === clientId
    );

    if (index === -1) {
        throw new HttpError(404, "Client OIDC introuvable");
    }

    clients.splice(index, 1);

    await writeYaml(await getConfigurationFile(), config);
}

/* WEBAUTHN CONFIGURATION */
export async function getWebAuthnConfig(): Promise<WebAuthnConfig> {
    const config = await readConfiguration();

    return config.webauthn ?? {};
}

export async function updateWebAuthnConfig(
    webauthn: WebAuthnConfig
): Promise<WebAuthnConfig> {
    const config = await readConfiguration();

    // Les réglages absents de la requête sont conservés.
    config.webauthn = { ...config.webauthn, ...webauthn };

    const file = await getConfigurationFile();

    await writeYaml(file, config);

    return config.webauthn;
}