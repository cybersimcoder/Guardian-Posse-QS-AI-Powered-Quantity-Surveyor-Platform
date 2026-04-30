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
  const browser = navigator.language.slice(0, 2).toLowerCase();
  return browser === 'es' ? 'es' : 'en';
}

export function setStoredLang(code: LangCode) {
  try { localStorage.setItem(STORAGE_KEY, code); } catch {}
}

const en = {
  nav: {
    nuclear: "NUCLEAR",
    dataCenter: "DATA CENTER",
    projectControls: "PROJECT CONTROLS",
    oilGas: "OIL & GAS",
    civilElectrical: "CIVIL & ELECTRICAL",
    blog: "Blog",
    marssimSoftware: "MARSSIM Software",
    regulations: "Regulations",
    proTools: "PRO TOOLS",
    search: "Search",
    tryKojie: "Try Kojie →",
  },
  hero: {
    badge: "NRC · MARSSIM · NFPA · NEC · ISO · NUREG",
    headline1: "Regulation Requires It.",
    headline2: "Math Proves It. Kojie Builds It.",
    subtext: "Nuclear decommissioning · Electrical & I&C · Civil & Structural · Data center · Project controls. Calculators built by licensed engineers that share data across disciplines — DCGL flows to Sample Size, Scan MDC confirms adequacy, dose rates pre-fill ALARA. Core tools free. Pro unlocks export, print, and Guardian QS integration.",
  },
  blog: {
    title: "Knowledge Base",
    tagline: "Every guide here is grounded in a specific regulation — 10 CFR, MARSSIM, NUREG, NFPA, NEC, ISO, or ACI. That standard drives the math. The math drives the calculator.",
    readMore: "Read more →",
    readTime: "{{count}} min read",
    searchPlaceholder: "Search articles…",
    noResults: "No articles found.",
  },
  tools: {
    calculate: "Calculate",
    reset: "Reset",
    download: "Download Report",
    saveToProject: "Save to Project",
    pass: "PASS",
    fail: "FAIL",
    engineeringNotes: "Engineering Notes",
    regulatoryBasis: "Regulatory Basis",
    eachToolOneStandard: "EACH TOOL — ONE GOVERNING STANDARD",
  },
  common: {
    free: "Free",
    pro: "Pro",
    noAccount: "No account required",
    learnMore: "Learn more →",
    language: "Language",
    loading: "Loading…",
    error: "Something went wrong.",
  },
};

const es: typeof en = {
  nav: {
    nuclear: "NUCLEAR",
    dataCenter: "CENTROS DE DATOS",
    projectControls: "CONTROL DE PROYECTOS",
    oilGas: "PETRÓLEO Y GAS",
    civilElectrical: "CIVIL Y ELÉCTRICO",
    blog: "Blog",
    marssimSoftware: "Software MARSSIM",
    regulations: "Regulaciones",
    proTools: "HERRAMIENTAS PRO",
    search: "Buscar",
    tryKojie: "Probar Kojie →",
  },
  hero: {
    badge: "NRC · MARSSIM · NFPA · NEC · ISO · NUREG",
    headline1: "La Regulación lo Exige.",
    headline2: "Las Matemáticas lo Prueban. Kojie lo Construye.",
    subtext: "Desmantelamiento nuclear · Eléctrico e I&C · Civil y Estructural · Centro de datos · Control de proyectos. Calculadoras construidas por ingenieros certificados que comparten datos entre disciplinas. Herramientas básicas gratuitas. Pro desbloquea exportación, impresión e integración con Guardian QS.",
  },
  blog: {
    title: "Base de conocimiento",
    tagline: "Cada guía aquí está fundamentada en una regulación específica — 10 CFR, MARSSIM, NUREG, NFPA, NEC, ISO o ACI. Esa norma impulsa las matemáticas. Las matemáticas impulsan la calculadora.",
    readMore: "Leer más →",
    readTime: "{{count}} min de lectura",
    searchPlaceholder: "Buscar artículos…",
    noResults: "No se encontraron artículos.",
  },
  tools: {
    calculate: "Calcular",
    reset: "Restablecer",
    download: "Descargar informe",
    saveToProject: "Guardar en proyecto",
    pass: "APROBADO",
    fail: "FALLIDO",
    engineeringNotes: "Notas de ingeniería",
    regulatoryBasis: "Base regulatoria",
    eachToolOneStandard: "CADA HERRAMIENTA — UNA NORMA RECTORA",
  },
  common: {
    free: "Gratis",
    pro: "Pro",
    noAccount: "Sin cuenta requerida",
    learnMore: "Saber más →",
    language: "Idioma",
    loading: "Cargando…",
    error: "Algo salió mal.",
  },
};

if (!i18n.isInitialized) {
  i18n
    .use(initReactI18next)
    .init({
      resources: {
        en: { translation: en },
        es: { translation: es },
      },
      lng: getStoredLang(),
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
    });
}

export default i18n;
