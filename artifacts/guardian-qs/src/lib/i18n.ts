import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const STORAGE_KEY = 'kojie_lang';
export type LangCode = 'en' | 'es';

export const SUPPORTED_LANGUAGES = [
  { code: 'en' as LangCode, label: 'English', nativeLabel: 'English' },
  { code: 'es' as LangCode, label: 'Spanish', nativeLabel: 'Español' },
];

export function getStoredLang(): LangCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as LangCode | null;
    if (stored === 'en' || stored === 'es') return stored;
  } catch {}
  return navigator.language.startsWith('es') ? 'es' : 'en';
}

export function setStoredLang(code: LangCode) {
  try { localStorage.setItem(STORAGE_KEY, code); } catch {}
}

const en = {
  guardianQs: {
    poweredBy: "A Verified AI Systems Product",
    platform: "Nuclear Decommissioning Platform",
    heroHeadline1: "The D&D Report",
    heroHeadline2: "NRC Reviewers",
    heroHeadline3: "Accept First Time.",
    heroSub: "MARSSIM-native. 4-agent AI consensus. Crypto-signed at every step. Your survey data, photos, and compliance records formatted for NRC submission — not for more rework.",
    stats: {
      freeCalcs: "Free calculators",
      freeCalcsSub: "spanning 22 engineering disciplines",
      aiAgents: "AI agents",
      aiAgentsSub: "consensus per every survey decision",
      regulations: "Regulations live",
      regulationsSub: "NRC · MARSSIM · OSHA · DOT · NESHAPs",
      wordDocs: "Word docs needed",
      wordDocsSub: "NRC-ready reports generated in minutes",
    },
    sidebar: {
      platform: "Platform",
      aiIntelligence: "AI Intelligence",
      nrcDocBuilders: "NRC Document Builders",
      proTools: "PRO TOOLS",
      calcCategories: "CALC CATEGORIES",
    },
    paywall: {
      freeCalcsLink: "All 200+ Free Calculators — No Account",
      browseFree: "Browse 200+ free calculators — no account needed",
      searchPlaceholder: "Search 200+ calculators, tools & features…",
    },
  },
  common: { language: "Language", loading: "Loading…" },
};

const es: typeof en = {
  guardianQs: {
    poweredBy: "Un Producto de Verified AI Systems",
    platform: "Plataforma de desmantelamiento nuclear",
    heroHeadline1: "El informe D&D",
    heroHeadline2: "que los revisores de la NRC",
    heroHeadline3: "aprueban a la primera.",
    heroSub: "Nativo de MARSSIM. Consenso de 4 agentes de IA. Firmado criptográficamente en cada paso. Sus datos de encuesta, fotos y registros de cumplimiento formateados para presentación ante la NRC.",
    stats: {
      freeCalcs: "Calculadoras gratuitas",
      freeCalcsSub: "que abarcan 22 disciplinas de ingeniería",
      aiAgents: "Agentes de IA",
      aiAgentsSub: "consenso por cada decisión de encuesta",
      regulations: "Regulaciones activas",
      regulationsSub: "NRC · MARSSIM · OSHA · DOT · NESHAPs",
      wordDocs: "Documentos Word necesarios",
      wordDocsSub: "Informes listos para NRC en minutos",
    },
    sidebar: {
      platform: "Plataforma",
      aiIntelligence: "Inteligencia artificial",
      nrcDocBuilders: "Generadores de documentos NRC",
      proTools: "HERRAMIENTAS PRO",
      calcCategories: "CATEGORÍAS DE CÁLCULO",
    },
    paywall: {
      freeCalcsLink: "Más de 200 calculadoras gratuitas — sin cuenta",
      browseFree: "Explorar más de 200 calculadoras gratuitas — sin cuenta",
      searchPlaceholder: "Buscar calculadoras, herramientas y funciones…",
    },
  },
  common: { language: "Idioma", loading: "Cargando…" },
};

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, es: { translation: es } },
    lng: getStoredLang(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
}

export default i18n;
