import {createContext} from "react";
import type {Language, TranslationKey} from "./translations.ts";

export interface I18nContextValue {
    lang: Language;
    setLang: (lang: Language) => void;
    t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

export const I18nContext = createContext<I18nContextValue | null>(null);
