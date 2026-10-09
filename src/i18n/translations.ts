import fr from './locales/fr.json';
import en from './locales/en.json';

export type Language = 'fr' | 'en';

export const LANGUAGES: Language[] = ['fr', 'en'];

export const translations = {
    fr,
    en,
} satisfies Record<Language, TranslationTree<typeof fr>>;

type TranslationTree<T> = {
    [K in keyof T]: T[K] extends string ? string : TranslationTree<T[K]>;
};

type TranslationPaths<T> = {
    [K in keyof T & string]: T[K] extends string
        ? K
        : `${K}.${TranslationPaths<T[K]>}`;
}[keyof T & string];

export type TranslationKey = TranslationPaths<typeof fr>;
