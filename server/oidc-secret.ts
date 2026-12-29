import { pbkdf2, randomBytes } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(pbkdf2);

const DIGEST = /^\$(pbkdf2(-sha(1|224|256|384|512))?|argon2(id|i|d)|2[aby]|5|6|scrypt)\$/;

// Variante base64 attendue par Authelia : sans remplissage, « . » au lieu de « + ».
function encode(buffer: Buffer): string {
    return buffer.toString("base64").replace(/=+$/, "").replaceAll("+", ".");
}

export async function protectClientSecret(
    secret: string,
    authMethod: string | undefined
): Promise<string> {
    if (DIGEST.test(secret) || secret.includes("{{")) {
        return secret;
    }

    const plain = secret.replace(/^\$plaintext\$/, "");

    // client_secret_jwt signe avec le secret : Authelia doit l'avoir en clair.
    if (authMethod === "client_secret_jwt") {
        return `$plaintext$${plain}`;
    }

    const salt = randomBytes(16);
    const key = await derive(plain, salt, 310000, 64, "sha512");

    return `$pbkdf2-sha512$310000$${encode(salt)}$${encode(key)}`;
}
