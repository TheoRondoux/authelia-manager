import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    getUsers,
    getUser,
    createUser,
    updateUser,
    deleteUser,
    getGroups,
    getAccessRules,
    createAccessRule,
    updateAccessRule,
    deleteAccessRule,
    getOidcClients,
    createOidcClient,
    updateOidcClient,
    deleteOidcClient,
    getWebAuthnConfig,
    updateWebAuthnConfig,
} from "./authelia.js";
import {
    readConfig,
    writeConfig,
} from "./config.js";
import { HttpError } from "./errors.js";
import { sendAccountCreatedMail } from "./mail.js";
import { reloadAuthelia } from "./reload.js";
import { isSecurityConfigured, rejectRequest } from "./security.js";
import * as validate from "./validate.js";

const PORT = Number(process.env.PORT ?? 3001);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// En production :
// /app/dist-server/index.js
// /app/dist
const DIST_DIR = path.resolve(__dirname, "../dist");

const MAX_BODY = 1024 * 1024;

// Les fichiers sont lus puis réécrits en entier : une écriture à la fois.
let queue: Promise<unknown> = Promise.resolve();

function oneAtATime(task: () => Promise<void>): Promise<void> {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
}

const server = http.createServer(async (req, res) => {
    try {
        const method = req.method ?? "GET";
        const requestUrl = new URL(
            req.url ?? "/",
            `http://${req.headers.host ?? "localhost"}`
        );

        const pathname = requestUrl.pathname;

        /*
         * ============================================================
         * API
         * ============================================================
         */

        if (pathname.startsWith("/api/")) {
            const refusal = rejectRequest(req);

            if (refusal) {
                console.warn(`Requête refusée (${method} ${pathname}) : ${refusal}`);
                sendError(res, 403, refusal);
                return;
            }

            if (method === "GET") {
                await handleApi(req, res, method, pathname);
                return;
            }

            // Le corps est lu avant d'attendre son tour : un client lent ne
            // bloque pas les autres.
            const body = await readJson(req);

            await oneAtATime(() => handleApi(req, res, method, pathname, body));
            return;
        }

        /*
         * ============================================================
         * FRONTEND REACT
         * ============================================================
         */

        if (method === "GET") {
            await serveFrontend(res, pathname);
            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });
    } catch (error) {
        console.error("Server error:", error);

        if (!res.headersSent) {
            // Les autres messages peuvent contenir des extraits des fichiers.
            if (error instanceof HttpError) {
                sendError(res, error.status, error.message);
            } else {
                sendError(res, 500, "Erreur interne, consultez les journaux du manager");
            }
        }
    }
});

function actor(req: http.IncomingMessage): string {
    const user = req.headers["remote-user"];

    return typeof user === "string" ? user : "";
}

/*
 * ================================================================
 * API HANDLER
 * ================================================================
 */

async function handleApi(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    method: string,
    pathname: string,
    body?: unknown
): Promise<void> {
    /*
     * GET /api/health
     */

    if (pathname === "/api/health" && method === "GET") {
        sendJson(res, 200, {
            status: "ok",
        });

        return;
    }

    /*
     * ============================================================
     * USERS
     * ============================================================
     */

    if (pathname === "/api/authelia/users") {
        if (method === "GET") {
            const users = await getUsers();

            sendJson(res, 200, users);
            return;
        }

        if (method === "POST") {
            const account = validate.newUser(body);

            const user = await createUser(account.username, {
                password: account.password,
                displayname: account.displayname,
                email: account.email,
                groups: account.groups,
            });
            const mail = await sendAccountCreatedMail(account);

            sendJson(res, 201, { ...user, mail });
            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

    /*
     * /api/authelia/users/:username
     */

    const userMatch = pathname.match(
        /^\/api\/authelia\/users\/([^/]+)$/
    );

    if (userMatch) {
        const username = decodeURIComponent(userMatch[1]);

        if (method === "GET") {
            sendJson(res, 200, await getUser(username));
            return;
        }

        if (method === "PUT") {
            sendJson(res, 200, await updateUser(username, validate.userUpdate(body), actor(req)));
            return;
        }

        if (method === "DELETE") {
            await deleteUser(username, actor(req));

            sendJson(res, 200, {
                success: true,
            });

            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

    /*
     * ============================================================
     * GROUPS
     * ============================================================
     */

    if (pathname === "/api/authelia/groups") {
        if (method === "GET") {
            const groups = await getGroups();

            sendJson(res, 200, groups);
            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

    /*
 * ============================================================
 * ACCESS RULES
 * ============================================================
 */

    if (pathname === "/api/authelia/access-rules") {
        if (method === "GET") {
            const rules = await getAccessRules();

            sendJson(res, 200, rules);
            return;
        }

        if (method === "POST") {
            const rule = await createAccessRule(validate.accessRule(body));

            sendJson(res, 201, rule);
            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

    /*
     * /api/authelia/access-rules/:index
     */

    const ruleMatch = pathname.match(
        /^\/api\/authelia\/access-rules\/(\d+)$/
    );

    if (ruleMatch) {
        const index = Number(ruleMatch[1]);

        if (method === "PUT") {
            const rule = await updateAccessRule(
                index,
                validate.accessRule(body),
                validate.object(body).previous
            );

            sendJson(res, 200, rule);
            return;
        }

        if (method === "DELETE") {
            await deleteAccessRule(index, validate.object(body).previous);

            sendJson(res, 200, {
                success: true,
            });

            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

    /*
     * ============================================================
     * RELOAD AUTHELIA
     * ============================================================
     */

    if (pathname === "/api/authelia/reload") {
        if (method === "POST") {
            const result = await reloadAuthelia();

            sendJson(res, 200, result);
            return;
        }

        sendJson(res, 405, {
            error: "Method not allowed",
        });

        return;
    }

        /*
     * ============================================================
     * CONFIGURATION AUTHELIA MANAGER
     * ============================================================
     */

    if (method === "GET" && pathname === "/api/authelia/config") {
        const config = await readConfig();

        sendJson(res, 200, config);
        return;
    }

    if (method === "PUT" && pathname === "/api/authelia/config") {
        const config = await readConfig();

        config.autheliaManager = validate.managerConfig(body);

        const { configFolder, configFile, usersFile } = config.autheliaManager;

        for (const file of [configFile, usersFile]) {
            await fs.access(path.resolve(configFolder, file)).catch(() => {
                throw new HttpError(400, `Fichier introuvable : ${path.join(configFolder, file)}`);
            });
        }

        await writeConfig(config);

        sendJson(res, 200, config.autheliaManager);
        return;
    }

    /*
     * ============================================================
     * OIDC CLIENTS
     * ============================================================
     */

    if (pathname === "/api/authelia/oidc/clients") {
        if (method === "GET") {
            sendJson(res, 200, await getOidcClients());
            return;
        }

        if (method === "POST") {
            sendJson(res, 201, await createOidcClient(validate.oidcClient(body)));
            return;
        }
    }

    const clientMatch = pathname.match(
        /^\/api\/authelia\/oidc\/clients\/([^/]+)$/
    );

    if (clientMatch) {
        const clientId = decodeURIComponent(clientMatch[1]);

        if (method === "PUT") {
            sendJson(res, 200, await updateOidcClient(clientId, validate.oidcClient(body)));
            return;
        }

        if (method === "DELETE") {
            await deleteOidcClient(clientId);
            sendJson(res, 200, { success: true });
            return;
        }
    }

    /*
     * ============================================================
     * WEBAUTHN CONFIGURATION
     * ============================================================
     */

    if (
        method === "GET" &&
        pathname === "/api/authelia/webauthn"
    ) {
        const webauthn = await getWebAuthnConfig();

        sendJson(res, 200, webauthn);
        return;
    }

    if (
        method === "PUT" &&
        pathname === "/api/authelia/webauthn"
    ) {
        const webauthn = await updateWebAuthnConfig(validate.webAuthn(body));

        sendJson(res, 200, {
            success: true,
            webauthn,
            message:
                "Configuration WebAuthn enregistrée. Synchronisez la configuration pour appliquer les changements.",
        });

        return;
    }

    /*
     * ============================================================
     * ROUTE INCONNUE
     * ============================================================
     */

    sendJson(res, 404, {
        error: "API route not found",
    });
}

/*
 * ================================================================
 * FRONTEND
 * ================================================================
 */

async function serveFrontend(
    res: http.ServerResponse,
    pathname: string
): Promise<void> {
    let filePath: string;

    /*
     * La racine / doit retourner index.html
     */

    if (pathname === "/") {
        filePath = path.join(DIST_DIR, "index.html");
    } else {
        /*
         * On retire le "/" initial.
         *
         * Exemple :
         * /assets/index.js
         * ->
         * /app/dist/assets/index.js
         */

        const relativePath = pathname.replace(/^\/+/, "");

        filePath = path.join(DIST_DIR, relativePath);
    }

    /*
     * Sécurité :
     * empêcher de sortir du dossier dist avec ../
     */

    const normalizedDist = path.resolve(DIST_DIR);
    const normalizedFile = path.resolve(filePath);

    if (
        normalizedFile !== normalizedDist &&
        !normalizedFile.startsWith(`${normalizedDist}${path.sep}`)
    ) {
        sendText(res, 403, "Forbidden");
        return;
    }

    try {
        const stat = await fs.stat(normalizedFile);

        if (stat.isFile()) {
            await sendFile(res, normalizedFile);
            return;
        }
    } catch {
        // Le fichier n'existe pas.
    }

    /*
     * SPA fallback
     *
     * Exemple :
     * /users
     * /groups
     * /access-rules
     *
     * React Router doit recevoir index.html.
     */

    const indexPath = path.join(DIST_DIR, "index.html");

    try {
        await sendFile(res, indexPath);
    } catch {
        sendText(res, 404, "Frontend not found");
    }
}

/*
 * ================================================================
 * FILE SERVER
 * ================================================================
 */

async function sendFile(
    res: http.ServerResponse,
    filePath: string
): Promise<void> {
    const content = await fs.readFile(filePath);

    const contentType = getContentType(filePath);

    res.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": content.length,
    });

    res.end(content);
}

function getContentType(filePath: string): string {
    const extension = path.extname(filePath).toLowerCase();

    switch (extension) {
        case ".html":
            return "text/html; charset=utf-8";

        case ".js":
            return "application/javascript; charset=utf-8";

        case ".mjs":
            return "application/javascript; charset=utf-8";

        case ".css":
            return "text/css; charset=utf-8";

        case ".json":
            return "application/json; charset=utf-8";

        case ".svg":
            return "image/svg+xml";

        case ".png":
            return "image/png";

        case ".jpg":
        case ".jpeg":
            return "image/jpeg";

        case ".gif":
            return "image/gif";

        case ".webp":
            return "image/webp";

        case ".ico":
            return "image/x-icon";

        case ".woff":
            return "font/woff";

        case ".woff2":
            return "font/woff2";

        case ".ttf":
            return "font/ttf";

        default:
            return "application/octet-stream";
    }
}

/*
 * ================================================================
 * REQUEST BODY
 * ================================================================
 */

async function readJson(
    req: http.IncomingMessage
): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;

    for await (const chunk of req) {
        size += chunk.length;

        // Le reste est lu puis ignoré, pour pouvoir répondre proprement.
        if (size > MAX_BODY) {
            continue;
        }

        chunks.push(
            Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(chunk)
        );
    }

    if (size > MAX_BODY) {
        throw new HttpError(413, "Requête trop volumineuse");
    }

    const body = Buffer.concat(chunks).toString("utf8");

    if (!body) {
        return {};
    }

    try {
        return JSON.parse(body);
    } catch {
        throw new HttpError(400, "JSON invalide");
    }
}

/*
 * ================================================================
 * RESPONSES
 * ================================================================
 */

function sendJson(
    res: http.ServerResponse,
    statusCode: number,
    data: unknown
): void {
    const body = JSON.stringify(data);

    res.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
    });

    res.end(body);
}

function sendError(res: http.ServerResponse, status: number, message: string): void {
    sendJson(res, status, { error: message, message });
}

function sendText(
    res: http.ServerResponse,
    statusCode: number,
    message: string
): void {
    res.writeHead(statusCode, {
        "Content-Type": "text/plain; charset=utf-8",
    });

    res.end(message);
}

/*
 * ================================================================
 * SERVER START
 * ================================================================
 */

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Authelia Manager listening on port ${PORT}`);
    console.log(`Frontend directory: ${DIST_DIR}`);

    if (!isSecurityConfigured()) {
        console.warn("PROXY_SECRET absent : toutes les requêtes à l'API seront refusées.");
    }
});