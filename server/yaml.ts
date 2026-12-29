import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import YAML, { isMap, isNode, isScalar, isSeq, type Document } from "yaml";

export async function readYaml<T>(file: string): Promise<T> {
    const content = await fs.readFile(file, "utf8");

    return YAML.parse(content) as T;
}

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reporte `value` sur le nœud existant pour conserver commentaires et style. */
function merge(doc: Document, node: unknown, value: unknown): unknown {
    if (isNode(node) && isDeepStrictEqual(node.toJS(doc), value)) {
        return node;
    }

    if (isMap(node) && isObject(value)) {
        const keys = Object.keys(value).filter((key) => value[key] !== undefined);
        const keyOf = (pair: (typeof node.items)[number]) =>
            String(isScalar(pair.key) ? pair.key.value : pair.key);

        node.items = node.items.filter((pair) => keys.includes(keyOf(pair)));

        for (const key of keys) {
            const pair = node.items.find((item) => keyOf(item) === key);

            if (pair) {
                pair.value = merge(doc, pair.value, value[key]);
            } else {
                node.flow = false;
                node.items.push(doc.createPair(key, value[key]));
            }
        }

        return node;
    }

    if (isSeq(node) && Array.isArray(value)) {
        const previous = [...node.items];
        const used = new Set<number>();
        // D'abord les éléments inchangés, pour qu'une insertion ou une
        // suppression ne déplace pas les commentaires d'un élément à l'autre.
        const matches = value.map((item) => {
            const index = previous.findIndex(
                (old, i) =>
                    !used.has(i) &&
                    isNode(old) &&
                    isDeepStrictEqual(old.toJS(doc), item)
            );

            if (index !== -1) {
                used.add(index);
            }

            return index;
        });
        const sameLength = value.length === previous.length;

        node.flow = previous.length === 0 ? false : node.flow;
        node.items = value.map((item, i) => {
            if (matches[i] !== -1) {
                return previous[matches[i]];
            }

            return sameLength && !used.has(i)
                ? merge(doc, previous[i], item)
                : doc.createNode(item);
        });

        return node;
    }

    if (isScalar(node) && (value === null || typeof value !== "object")) {
        node.value = value;
        return node;
    }

    const created = doc.createNode(value);

    if (isNode(node)) {
        created.comment = node.comment;
        created.commentBefore = node.commentBefore;
    }

    return created;
}

export function updateYaml(content: string, data: unknown): string {
    const doc = YAML.parseDocument(content);

    if (doc.errors.length > 0) {
        throw doc.errors[0];
    }

    doc.contents = merge(doc, doc.contents, data) as typeof doc.contents;

    return doc.toString({ indent: 2, lineWidth: 0 });
}

const BACKUPS = 10;

/** Copie le fichier en `<nom>.<date>.bak` et ne garde que les plus récentes. */
async function backup(file: string, mode: number): Promise<void> {
    const date = new Date().toISOString().replaceAll(":", "-");
    const copy = `${file}.${date}.bak`;

    await fs.copyFile(file, copy);
    await fs.chmod(copy, mode);

    const folder = path.dirname(file);
    const prefix = `${path.basename(file)}.`;
    // La date au format ISO se trie dans l'ordre chronologique.
    const copies = (await fs.readdir(folder))
        .filter(
            (name) =>
                name.startsWith(prefix) &&
                /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z\.bak$/.test(name.slice(prefix.length))
        )
        .sort();

    for (const name of copies.slice(0, -BACKUPS)) {
        await fs.rm(path.join(folder, name), { force: true });
    }
}

/** Sauvegarde l'ancien fichier, puis le remplace d'un seul coup. */
export async function writeYaml(file: string, data: unknown): Promise<void> {
    const target = await fs.realpath(file);
    const previous = await fs.readFile(target, "utf8");
    const content = updateYaml(previous, data);

    // Rien n'a changé : ni écriture, ni sauvegarde.
    if (isDeepStrictEqual(YAML.parse(previous), YAML.parse(content))) {
        return;
    }
    const { mode, uid, gid } = await fs.stat(target);
    const temporary = `${target}.${randomUUID()}.tmp`;

    await backup(target, mode);

    try {
        await fs.writeFile(temporary, content, { mode: 0o600 });
        await fs.chmod(temporary, mode);
        // Impossible sans être root ou propriétaire : le fichier reste lisible.
        await fs.chown(temporary, uid, gid).catch(() => {});

        try {
            await fs.rename(temporary, target);
        } catch (error) {
            // Fichier monté seul dans Docker : il ne peut pas être remplacé.
            if ((error as NodeJS.ErrnoException).code !== "EBUSY") {
                throw error;
            }

            await fs.writeFile(target, content, "utf8");
        }
    } finally {
        await fs.rm(temporary, { force: true });
    }
}
