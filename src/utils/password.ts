// Les caractères ambigus (0/O, 1/l/I) sont exclus : le mot de passe peut devoir être recopié à la main.
const ALPHANUMERIC_SETS = [
    'abcdefghijkmnopqrstuvwxyz',
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    '23456789',
];

const ALPHANUMERICS = ALPHANUMERIC_SETS.join('');
const SPECIALS = '-*';

function randomIndex(max: number): number {
    // Rejette les valeurs hors du dernier multiple de `max` pour éviter le biais du modulo.
    const limit = 2 ** 32 - (2 ** 32 % max);
    const buffer = new Uint32Array(1);
    do {
        crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % max;
}

function randomChar(alphabet: string): string {
    return alphabet[randomIndex(alphabet.length)];
}

// Un seul caractère spécial, à une position aléatoire ; au moins une minuscule, une majuscule et un chiffre.
export function generatePassword(length = 10): string {
    let characters: string[];
    do {
        characters = Array.from({length: length - 1}, () => randomChar(ALPHANUMERICS));
    } while (!ALPHANUMERIC_SETS.every((set) => characters.some((char) => set.includes(char))));
    characters.splice(randomIndex(length), 0, randomChar(SPECIALS));
    return characters.join('');
}
