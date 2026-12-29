import fs from "node:fs/promises";
import nodemailer from "nodemailer";

import { listAccessibleSites } from "./access.js";
import { readConfiguration } from "./authelia.js";

export type MailStatus = {
    status: "sent" | "not_configured" | "no_email" | "failed";
    error?: string;
};

// Même précédence qu'Authelia : les variables d'environnement priment sur le fichier.
async function readSecret(
    name: string,
    fallback?: string
): Promise<string | undefined> {
    const file = process.env[`${name}_FILE`];

    if (file) {
        return (await fs.readFile(file, "utf8")).trim();
    }

    const value = process.env[name] ?? fallback;

    if (value?.includes("{{")) {
        throw new Error(
            `Les templates ne sont pas pris en charge dans la configuration SMTP, définissez ${name} ou ${name}_FILE`
        );
    }

    return value;
}

function parseServer(smtp: SmtpConfig) {
    // `host` et `port` : ancien format de configuration d'Authelia.
    const address =
        smtp.address ??
        (smtp.host ? `${smtp.host}:${smtp.port ?? 25}` : undefined);

    if (!address) {
        throw new Error("Adresse du serveur SMTP manquante");
    }

    const url = new URL(
        address.includes("://") ? address : `smtp://${address}`
    );
    const scheme = url.protocol.slice(0, -1);

    if (!["smtp", "submission", "submissions", "tcp"].includes(scheme)) {
        throw new Error(`Protocole SMTP non pris en charge : ${scheme}`);
    }

    const defaultPort =
        scheme === "submissions" ? 465 : scheme === "submission" ? 587 : 25;
    const port = url.port ? Number(url.port) : defaultPort;

    return {
        host: url.hostname.replace(/^\[|\]$/g, ""),
        port,
        secure: scheme === "submissions" || port === 465,
    };
}

export type SmtpConfig = {
    address?: string;
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    sender?: string;
    identifier?: string;
    subject?: string;
    disable_require_tls?: boolean;
    disable_starttls?: boolean;
    tls?: {
        server_name?: string;
        skip_verify?: boolean;
        minimum_version?: string;
    };
};

const MESSAGES = {
    fr: {
        title: "Votre compte a été créé",
        greeting: (name: string) => `Bonjour ${name},`,
        intro: "Un compte vient d'être créé pour vous.",
        username: "Nom d'utilisateur",
        password: "Mot de passe temporaire",
        changePassword: "Vous pouvez changer votre mot de passe et configurer une clé d'accès à cette adresse :",
        sites: "Applications auxquelles vous avez accès :",
    },
    en: {
        title: "Your account has been created",
        greeting: (name: string) => `Hello ${name},`,
        intro: "An account has just been created for you.",
        username: "Username",
        password: "Temporary password",
        changePassword: "You can change your password and set up a passkey at this address:",
        sites: "Applications you have access to:",
    },
};

export async function sendAccountCreatedMail(account: {
    username: string;
    password: string;
    displayname?: string;
    email?: string;
    groups?: string[];
    language?: string;
}): Promise<MailStatus> {
    // Le compte est déjà créé : une erreur d'envoi ne doit pas faire échouer la requête.
    try {
        const configuration = await readConfiguration();
        const smtp = configuration.notifier?.smtp;

        if (!smtp) {
            return { status: "not_configured" };
        }

        if (!account.email) {
            return { status: "no_email" };
        }

        if (!smtp.sender) {
            throw new Error("Expéditeur SMTP manquant (notifier.smtp.sender)");
        }

        const username = await readSecret(
            "AUTHELIA_NOTIFIER_SMTP_USERNAME",
            smtp.username
        );
        const password = await readSecret(
            "AUTHELIA_NOTIFIER_SMTP_PASSWORD",
            smtp.password
        );
        const server = parseServer(smtp);

        const transport = nodemailer.createTransport({
            ...server,
            name: smtp.identifier,
            auth: username ? { user: username, pass: password } : undefined,
            requireTLS:
                !server.secure &&
                !smtp.disable_require_tls &&
                !smtp.disable_starttls,
            ignoreTLS: !server.secure && smtp.disable_starttls === true,
            tls: {
                servername: smtp.tls?.server_name,
                rejectUnauthorized: smtp.tls?.skip_verify !== true,
                minVersion:
                    smtp.tls?.minimum_version === "TLS1.3"
                        ? "TLSv1.3"
                        : "TLSv1.2",
            },
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 10_000,
        });

        const messages = account.language === "en" ? MESSAGES.en : MESSAGES.fr;
        const portalUrl = [configuration.session?.cookies]
            .flat()
            .find((cookie) => cookie?.authelia_url)?.authelia_url;

        const sites = listAccessibleSites(configuration.access_control, {
            username: account.username,
            groups: account.groups ?? [],
        });

        const text = [
            messages.greeting(account.displayname || account.username),
            "",
            messages.intro,
            "",
            `${messages.username} : ${account.username}`,
            `${messages.password} : ${account.password}`,
            ...(portalUrl ? ["", messages.changePassword, portalUrl] : []),
            ...(sites.length
                ? [
                      "",
                      messages.sites,
                      // Un joker n'est pas une adresse : on ne le transforme pas en lien.
                      ...sites.map((site) =>
                          site.startsWith("*.") ? `- ${site}` : `- https://${site}`
                      ),
                  ]
                : []),
        ].join("\n");

        await transport.sendMail({
            from: smtp.sender,
            to: { name: account.displayname ?? "", address: account.email },
            subject: (smtp.subject ?? "[Authelia] {title}").replace(
                "{title}",
                messages.title
            ),
            text,
        });

        return { status: "sent" };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(
            `Envoi du mail à ${account.username} impossible :`,
            message
        );

        return { status: "failed", error: message };
    }
}
