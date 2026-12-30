import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { pbkdf2Sync } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import YAML from "yaml";

import { insertRule } from "../server/rules.js";
import { updateYaml, writeYaml } from "../server/yaml.js";

const PORT = 38917;
const HEADERS = {
    "Content-Type": "application/json",
    "X-Proxy-Secret": "s3cret",
    "Remote-Groups": "users,admins",
};

let folder: string;
let server: ChildProcess;

async function call(method: string, url: string, body?: unknown, headers: Record<string, string> = HEADERS) {
    const response = await fetch(`http://127.0.0.1:${PORT}/api${url}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    return { status: response.status, body: await response.json() };
}

const readYamlFile = async (name: string) =>
    YAML.parse(await fs.readFile(path.join(folder, name), "utf8"));

before(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), "manager-"));
    await fs.writeFile(path.join(folder, "users.yml"), "users: {}\n");
    await fs.writeFile(
        path.join(folder, "configuration.yml"),
        `# commentaire à conserver
access_control:
  default_policy: deny
  rules:
    # zone admin
    - domain: "*.example.com"
      policy: deny
      resources: ["^/admin"]
      subject: group:x
identity_providers:
  oidc:
    clients:
      - client_id: app
        client_name: App
        client_secret: ancien-secret
        consent_mode: implicit
`
    );
    await fs.writeFile(
        path.join(folder, "manager.json"),
        JSON.stringify({
            autheliaManager: { configFolder: folder, configFile: "configuration.yml", usersFile: "users.yml" },
        })
    );

    server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
        env: {
            ...process.env,
            PORT: String(PORT),
            NODE_ENV: "production",
            PROXY_SECRET: "s3cret",
            MANAGER_CONFIG_FILE: path.join(folder, "manager.json"),
        },
        stdio: ["ignore", "pipe", "ignore"],
    });

    await new Promise((resolve) => server.stdout!.once("data", resolve));
});

after(async () => {
    server.kill();
    await fs.rm(folder, { recursive: true, force: true });
});

test("refuse les requêtes hors proxy, hors groupe ou d'un autre site", async () => {
    const statuses = await Promise.all([
        call("GET", "/authelia/users", undefined, {}),
        call("GET", "/authelia/users", undefined, { ...HEADERS, "X-Proxy-Secret": "non" }),
        call("GET", "/authelia/users", undefined, { ...HEADERS, "Remote-Groups": "users" }),
        call("POST", "/authelia/users", {}, { ...HEADERS, "Content-Type": "text/plain" }),
        call("POST", "/authelia/users", {}, { ...HEADERS, "Sec-Fetch-Site": "same-site" }),
    ]);

    assert.deepEqual(statuses.map((r) => r.status), [403, 403, 403, 403, 403]);
    assert.equal((await call("GET", "/health", undefined, {})).status, 200);
});

test("valide les entrées et renvoie le bon code", async () => {
    const user = { username: "bob", password: "motdepasse", displayname: "Bob", email: "bob@example.com" };

    assert.equal((await call("POST", "/authelia/users", { ...user, username: "a b" })).status, 400);
    assert.equal((await call("POST", "/authelia/users", { ...user, password: "court" })).status, 400);
    assert.equal((await call("GET", "/authelia/users/constructor")).status, 404);
    assert.equal((await call("PUT", "/authelia/users/absent", {})).status, 404);
    assert.equal((await call("POST", "/authelia/users", "x".repeat(2_000_000))).status, 413);
    assert.equal(
        (await call("PUT", "/authelia/config", { configFolder: folder, configFile: "../x.yml", usersFile: "users.yml" })).status,
        400
    );
});

test("des créations simultanées ne s'écrasent pas", async () => {
    await Promise.all(
        ["a", "b", "c"].map((username) =>
            call("POST", "/authelia/users", { username, password: "motdepasse", displayname: username, email: "" })
        )
    );

    assert.deepEqual(Object.keys((await readYamlFile("users.yml")).users).sort(), ["a", "b", "c"]);
});

test("l'édition d'une règle conserve ses autres réglages et les commentaires", async () => {
    const [previous] = (await call("GET", "/authelia/access-rules")).body;

    await call("PUT", "/authelia/access-rules/0", { domain: "*.example.com", policy: "two_factor", previous });

    const content = await fs.readFile(path.join(folder, "configuration.yml"), "utf8");

    assert.match(content, /# commentaire à conserver/);
    assert.match(content, /# zone admin/);
    assert.deepEqual(YAML.parse(content).access_control.rules, [
        { domain: "*.example.com", policy: "two_factor", resources: ["^/admin"] },
    ]);
});

test("refuse de modifier ou supprimer une règle qui a changé entre-temps", async () => {
    const previous = { domain: "autre.test", policy: "deny" };
    const rule = { domain: "x.test", policy: "deny", previous };

    assert.equal((await call("PUT", "/authelia/access-rules/0", rule)).status, 409);
    assert.equal((await call("DELETE", "/authelia/access-rules/0", { previous })).status, 409);
    assert.equal((await call("DELETE", "/authelia/access-rules/0", {})).status, 400);
    assert.equal((await call("GET", "/authelia/access-rules")).body.length, 1);
});

test("garde toujours un administrateur", async () => {
    const account = (username: string) => ({
        username, password: "motdepasse", displayname: username, email: "", groups: ["admins"],
    });
    const as = (user: string) => ({ ...HEADERS, "Remote-User": user });

    await call("POST", "/authelia/users", account("chef"));

    // Dernier admin : ni suppression, ni retrait du groupe.
    assert.equal((await call("DELETE", "/authelia/users/chef", {})).status, 409);
    assert.equal((await call("PUT", "/authelia/users/chef", { groups: [] })).status, 409);

    await call("POST", "/authelia/users", account("adjoint"));

    // Jamais sur son propre compte.
    assert.equal((await call("DELETE", "/authelia/users/chef", {}, as("chef"))).status, 409);
    assert.equal((await call("PUT", "/authelia/users/chef", { groups: [] }, as("Chef"))).status, 409);
    assert.equal((await call("PUT", "/authelia/users/chef", { displayname: "Chef" }, as("chef"))).status, 200);
    assert.equal((await call("DELETE", "/authelia/users/chef", {}, as("adjoint"))).status, 200);
});

test("le secret OIDC est haché, jamais renvoyé, et les champs inconnus conservés", async () => {
    const client = {
        client_id: "app",
        client_name: "Nouveau nom",
        public: false,
        authorization_policy: "two_factor",
        require_pkce: true,
        redirect_uris: ["https://app.example.com/cb"],
        scopes: ["openid"],
        response_types: ["code"],
        grant_types: ["authorization_code"],
    };
    const updated = await call("PUT", "/authelia/oidc/clients/app", client);

    assert.equal(updated.body.client_secret, undefined);
    assert.equal(updated.body.has_client_secret, true);

    const [stored] = (await readYamlFile("configuration.yml")).identity_providers.oidc.clients;
    const [, , iterations, salt, key] = stored.client_secret.split("$");
    const decode = (value: string) => Buffer.from(value.replaceAll(".", "+"), "base64");

    assert.equal(stored.consent_mode, "implicit");
    assert.deepEqual(
        pbkdf2Sync("ancien-secret", decode(salt), Number(iterations), 64, "sha512"),
        decode(key)
    );
});

test("une règle plus précise est placée avant la règle générale", () => {
    const rules = [{ domain: "*.example.com", policy: "deny" }];

    insertRule(rules, { domain: "app.example.com", policy: "one_factor" });
    insertRule(rules, { domain: "autre.test", policy: "one_factor" });

    assert.deepEqual(rules.map((rule) => rule.domain), ["app.example.com", "*.example.com", "autre.test"]);
});

test("les commentaires restent attachés quand un élément est inséré", () => {
    const result = updateYaml("list:\n  # premier\n  - a\n  # second\n  - b\n", { list: ["a", "x", "b"] });

    assert.equal(result, "list:\n  # premier\n  - a\n  - x\n  # second\n  - b\n");
});

test("garde les 10 dernières sauvegardes, sans en créer si rien ne change", async () => {
    const directory = await fs.mkdtemp(path.join(folder, "history-"));
    const file = path.join(directory, "c.yml");
    const backups = async () =>
        (await fs.readdir(directory)).filter((name) => name.endsWith(".bak")).sort();

    await fs.writeFile(file, "value: 0\n");
    await writeYaml(file, { value: 0 });
    assert.equal((await backups()).length, 0);

    for (let value = 1; value <= 12; value++) {
        await writeYaml(file, { value });
        await new Promise((resolve) => setTimeout(resolve, 2));
    }

    const copies = await backups();
    const read = async (name: string) => YAML.parse(await fs.readFile(path.join(directory, name), "utf8")).value;

    assert.equal(copies.length, 10);
    assert.equal(await read(copies[0]), 2);
    assert.equal(await read(copies[9]), 11);
});
