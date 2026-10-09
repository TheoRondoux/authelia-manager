import {useCallback, useEffect, useMemo, useState, type ReactNode} from "react";
import {I18nContext} from "./context.ts";
import {LANGUAGES, translations, type Language, type TranslationKey} from "./translations.ts";

const STORAGE_KEY = 'authelia-manager-lang';

const getInitialLanguage = (): Language => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && (LANGUAGES as string[]).includes(stored)) {
        return stored as Language;
    }
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'fr';
};

export const I18nProvider = ({children}: {children: ReactNode}) => {
    const [lang, setLangState] = useState<Language>(getInitialLanguage);

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    const setLang = useCallback((next: Language) => {
        localStorage.setItem(STORAGE_KEY, next);
        setLangState(next);
    }, []);

    const t = useCallback((key: TranslationKey, params?: Record<string, string | number>) => {
        const value = key.split('.').reduce<unknown>((current, part) => {
            if (typeof current !== 'object' || current === null || !(part in current)) {
                throw new Error(`Missing translation: ${key}`);
            }
            return (current as Record<string, unknown>)[part];
        }, translations[lang]);
        if (typeof value !== 'string') {
            throw new Error(`Invalid translation: ${key}`);
        }
        const text = value;
        return params
            ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
            : text;
    }, [lang]);

    const value = useMemo(() => ({lang, setLang, t}), [lang, setLang, t]);

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};
