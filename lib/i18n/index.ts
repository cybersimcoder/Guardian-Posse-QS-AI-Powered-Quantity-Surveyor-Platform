import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
] as const;

export type LangCode = typeof SUPPORTED_LANGUAGES[number]['code'];

const STORAGE_KEY = 'kojie_lang';

export function getStoredLang(): LangCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as LangCode | null;
    if (stored && SUPPORTED_LANGUAGES.some(l => l.code === stored)) return stored;
  } catch {}
  const browser = navigator.language.slice(0, 2).toLowerCase();
  if (browser === 'es') return 'es';
  return 'en';
}

export function setStoredLang(code: LangCode) {
  try { localStorage.setItem(STORAGE_KEY, code); } catch {}
}

if (!i18n.isInitialized) {
  i18n
    .use(initReactI18next)
    .init({
      resources: { en: { translation: en }, es: { translation: es } },
      lng: getStoredLang(),
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
    });
}

export default i18n;
