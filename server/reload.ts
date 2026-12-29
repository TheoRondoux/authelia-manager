import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import { HttpError } from "./errors.js";

const execFileAsync = promisify(execFile);

const RELOAD_SCRIPT = "/usr/local/bin/reload-authelia.sh";
const TIMEOUT = 90_000;

function failure(output: string): HttpError {
    const detail = output.trim().split("\n").slice(-5).join("\n");

    return new HttpError(502, `Rechargement d'Authelia impossible${detail ? ` : ${detail}` : ""}`);
}

// Sans socket Docker : on dépose une demande, un service de l'hôte l'exécute.
async function requestHostReload(requestDir: string, resultDir: string) {
    const id = randomUUID();
    const temporary = path.join(requestDir, `${id}.tmp`);

    await fs.writeFile(temporary, `${id}\n`);
    await fs.rename(temporary, path.join(requestDir, "request"));

    for (const end = Date.now() + TIMEOUT; Date.now() < end; await sleep(500)) {
        const result = await fs
            .readFile(path.join(resultDir, "result"), "utf8")
            .catch(() => "");
        const [first, ...output] = result.split("\n");

        if (first === `${id} ok`) {
            return;
        }

        if (first === `${id} error`) {
            throw failure(output.join("\n"));
        }
    }

    throw new HttpError(504, "Le service de rechargement de l'hôte ne répond pas");
}

export async function reloadAuthelia() {
    const { RELOAD_REQUEST_DIR, RELOAD_RESULT_DIR } = process.env;

    if (RELOAD_REQUEST_DIR && RELOAD_RESULT_DIR) {
        await requestHostReload(RELOAD_REQUEST_DIR, RELOAD_RESULT_DIR);
    } else {
        await execFileAsync(RELOAD_SCRIPT).catch((error) => {
            throw failure(String(error.stderr || error.message));
        });
    }

    return {
        success: true,
        message: "Authelia redémarré",
    };
}
