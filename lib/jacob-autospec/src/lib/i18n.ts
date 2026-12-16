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
  return navigator.language.startsWith('es') ? 'es' : 'en';
}

export function setStoredLang(code: LangCode) {
  try { localStorage.setItem(STORAGE_KEY, code); } catch {}
}

const en = {
  autospec: {
    title: "Tool Directory",
    tagline: "Industrial automation calculators for drives, motion, process control, and functional safety. Brand-agnostic physics — no black boxes. Every result grounded in ISA, IEC, NEMA, API, or OSHA — the standard requires the math.",
    openTool: "OPEN →",
    stats: {
      tools: "Physics-First Tools",
      toolsSub: "No black boxes",
      disciplines: "Discipline Areas",
      disciplinesSub: "Motion · Robotics · Safety",
      standards: "Standards Covered",
      standardsSub: "ISA · IEC · NEMA · API · OSHA",
      vendorBias: "Vendor Bias",
      vendorBiasSub: "All calculations brand-agnostic",
    },
    footer: { noBlackBoxes: "No Black Boxes", version: "AUTOSPEC v2.0.0" },
  },
  common: { language: "Language", loading: "Loading…" },
};

const es: typeof en = {
  autospec: {
    title: "Directorio de herramientas",
    tagline: "Calculadoras de automatización industrial para accionamientos, movimiento, control de procesos y seguridad funcional. Física sin marca — sin cajas negras. Cada resultado fundamentado en ISA, IEC, NEMA, API u OSHA — la norma exige las matemáticas.",
    openTool: "ABRIR →",
    stats: {
      tools: "Herramientas de física",
      toolsSub: "Sin cajas negras",
      disciplines: "Áreas de disciplina",
      disciplinesSub: "Movimiento · Robótica · Seguridad",
      standards: "Normas cubiertas",
      standardsSub: "ISA · IEC · NEMA · API · OSHA",
      vendorBias: "Sesgo de proveedor",
      vendorBiasSub: "Todos los cálculos sin marca",
    },
    footer: { noBlackBoxes: "Sin cajas negras", version: "AUTOSPEC v2.0.0" },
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
