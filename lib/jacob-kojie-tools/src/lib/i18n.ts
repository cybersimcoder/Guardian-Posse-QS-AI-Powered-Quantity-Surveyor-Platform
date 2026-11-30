import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
const i18n = createInstance();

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
    badge: "VERIFIED AI SYSTEMS",
    headline1: "Engineering Calculators,",
    headline2: "Verified by Multi-Agent AI.",
    subtext: "Every calculation, every regulatory decision, every report — checked by four independent AI agents that must agree before a number lands in your output. Hallucinations get caught, not hidden. No solo-LLM guesses. Just verified math, verified citations, and verified compliance across 267 engineering calculators.",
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
  bridges: {
    dismiss: "Dismiss",
    toolDac: "DAC Calculator",
    toolDecay: "Decay-in-Storage",
    air: {
      title: "Airborne CEDE contribution from Air Sample",
      body: "Internal-dose estimate from your most recent air sample —",
      cedeFmt: "{{mrem}} mrem CEDE",
      fromDac: "from {{dacHrs}} DAC-hrs",
      sampleAndPf: "({{hours}} hr sample, PF {{pf}}).",
      locationLabel: "Location:",
      footnote: "External dose totals below do not include this internal contribution. TEDE = external + CEDE. Conversion: 2,000 DAC-hrs ≈ 5,000 mrem CEDE per 10 CFR 835 App A.",
    },
    hotspot: {
      title: "Hot Spot Evaluator context — {{name}}",
      statusLabel: "Status:",
      hotSpotsFmt: "{{count}}/{{total}} hot spots",
      weightedAvgLabel: "weighted avg",
      ofDcglW: "of DCGL_W",
      emcExceedanceOne: "{{count}} EMC exceedance",
      emcExceedanceOther: "{{count}} EMC exceedances",
      footnote: "Surface activity (dpm/100cm²) is not directly convertible to dose rate without an isotope-specific factor — use this context to adjust work-control duration or stay-time for entries below.",
    },
    decay: {
      afterStorage: "(after {{years}} yr storage → Class A)",
      noDecay: "({{cls}} — no decay needed)",
    },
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
    badge: "SISTEMAS DE IA VERIFICADA",
    headline1: "Calculadoras de Ingeniería,",
    headline2: "Verificadas por IA Multi-Agente.",
    subtext: "Cada cálculo, cada decisión regulatoria, cada informe — verificado por cuatro agentes de IA independientes que deben coincidir antes de que un número llegue a su resultado. Las alucinaciones se detectan, no se ocultan. Sin conjeturas de un solo LLM. Solo matemáticas verificadas, citas verificadas y cumplimiento verificado en 267 calculadoras de ingeniería.",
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
  bridges: {
    dismiss: "Descartar",
    toolDac: "Calculadora DAC",
    toolDecay: "Decaimiento en almacenamiento",
    air: {
      title: "Contribución CEDE aérea de la muestra de aire",
      body: "Estimación de dosis interna de su muestra de aire más reciente —",
      cedeFmt: "{{mrem}} mrem CEDE",
      fromDac: "de {{dacHrs}} DAC-hrs",
      sampleAndPf: "(muestra de {{hours}} h, PF {{pf}}).",
      locationLabel: "Ubicación:",
      footnote: "Los totales de dosis externa abajo no incluyen esta contribución interna. TEDE = externa + CEDE. Conversión: 2.000 DAC-hrs ≈ 5.000 mrem CEDE según 10 CFR 835 Ap. A.",
    },
    hotspot: {
      title: "Contexto del Evaluador de Puntos Calientes — {{name}}",
      statusLabel: "Estado:",
      hotSpotsFmt: "{{count}}/{{total}} puntos calientes",
      weightedAvgLabel: "promedio ponderado",
      ofDcglW: "del DCGL_W",
      emcExceedanceOne: "{{count}} exceso EMC",
      emcExceedanceOther: "{{count}} excesos EMC",
      footnote: "La actividad superficial (dpm/100cm²) no es directamente convertible a tasa de dosis sin un factor específico del isótopo — use este contexto para ajustar la duración del control de trabajo o el tiempo de permanencia para las entradas siguientes.",
    },
    decay: {
      afterStorage: "(tras {{years}} años de almacenamiento → Clase A)",
      noDecay: "({{cls}} — sin decaimiento necesario)",
    },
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
