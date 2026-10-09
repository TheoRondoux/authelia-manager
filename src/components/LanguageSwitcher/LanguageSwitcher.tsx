import {LANGUAGES} from "../../i18n/translations.ts";
import {useI18n} from "../../i18n/useI18n.ts";

const LanguageSwitcher = () => {
    const {lang, setLang, t} = useI18n();

    return (
        <div role="group" aria-label={t('lang.label')} className={'flex w-full rounded-md p-0.5 justify-center gap-1'}>
            {LANGUAGES.map((code) => (
                <button
                    key={code}
                    type="button"
                    aria-pressed={lang === code}
                    onClick={() => setLang(code)}
                    className={`rounded px-3 py-1 text-sm uppercase transition-colors duration-300 cursor-pointer border text-gray-600 ${lang === code ? 'bg-gray-100 font-semibold  border-gray-200' : ' border-transparent hover:bg-gray-100'}`}
                >
                    {code}
                </button>
            ))}
        </div>
    );
};

export default LanguageSwitcher;
