import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";

// Les contrôles d'identité ne s'appliquent qu'en production : en développement,
// il n'y a pas de reverse proxy devant l'API.
const ENFORCE = process.env.NODE_ENV === "production";

export const ADMIN_GROUP = process.env.ADMIN_GROUP || "admins";

const PROXY_SECRET = process.env.PROXY_SECRET_FILE
    ? readFileSync(process.env.PROXY_SECRET_FILE, "utf8").trim()
    : (process.env.PROXY_SECRET ?? "");

function header(req: IncomingMessage, name: string): string {
    const value = req.headers[name];

    return typeof value === "string" ? value : "";
}

function sameSecret(received: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(PROXY_SECRET);

    return a.length === b.length && timingSafeEqual(a, b);
}

/** Renvoie la raison du refus, ou `null` si la requête est acceptée. */
export function rejectRequest(req: IncomingMessage): string | null {
    // Sonde de santé : ne lit ni ne modifie rien.
    if (req.method === "GET" && req.url === "/api/health") {
        return null;
    }

    if (ENFORCE) {
        if (!PROXY_SECRET) {
            return "PROXY_SECRET n'est pas configuré";
        }

        // Prouve que la requête passe par le reverse proxy : sans ce secret,
        // n'importe quel conteneur du réseau pourrait forger les en-têtes Remote-*.
        if (!sameSecret(header(req, "x-proxy-secret"))) {
            return "Requête hors du reverse proxy";
        }

        const groups = header(req, "remote-groups")
            .split(",")
            .map((group) => group.trim());

        if (!groups.includes(ADMIN_GROUP)) {
            return `Accès réservé au groupe ${ADMIN_GROUP}`;
        }
    }

    // CSRF : un autre site ne peut pas envoyer de JSON sans pré-requête CORS,
    // à laquelle ce serveur ne répond pas favorablement.
    if (req.method !== "GET" && req.method !== "HEAD") {
        const contentType = header(req, "content-type").split(";")[0].trim();
        const site = header(req, "sec-fetch-site");

        if (contentType !== "application/json") {
            return "Content-Type application/json obligatoire";
        }

        if (site && site !== "same-origin" && site !== "none") {
            return "Requête provenant d'un autre site";
        }
    }

    return null;
}

export function isSecurityConfigured(): boolean {
    return !ENFORCE || PROXY_SECRET !== "";
}
