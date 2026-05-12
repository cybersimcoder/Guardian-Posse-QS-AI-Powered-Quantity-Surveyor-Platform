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
  common: { language: "Language", loading: "Loading…", dismiss: "Dismiss", refresh: "Refresh", openInNewTab: "Open in new tab" },
  bridges: {
    lopa: {
      titlePrefix: "AutoSpec LOPA scenario available — ",
      consequence: "Consequence",
      requiredSif: "required SIF integrity",
      pfdLabel: "PFD ≤",
      rrfLabel: "RRF",
      iplsCreditedOne: "{{count}} IPL credited",
      iplsCreditedOther: "{{count}} IPLs credited",
      unvalidated: "{{count}} unvalidated",
      iplsMeetTmef: "existing IPLs meet TMEF",
      addAsRisk: "Add as Risk",
      bridgedFrom: "Bridged from AutoSpec · {{minutes}}min ago",
    },
    hanger: {
      title: "Hanger Schedule — bridged from Lead-on-Pipe",
      stale: "stale ({{min}}min)",
      body: "Pipe-support schedule from your last Lead-on-Pipe run. Hangers are not motor assets and don't write to this register's database — use the CSV export below for field handover, then add individual hanger anchors as separate inspection items in your QS punch list if required.",
      pipe: "Pipe",
      runLength: "Run Length",
      numHangers: "# Hangers",
      spacing: "Spacing",
      loadPerHanger: "Load / Hanger",
      rod: "Rod",
      rodUtilisation: "Rod Utilisation",
      anchor: "Anchor",
      seismicReq: "Seismic bracing req. (MSS SP-127)",
      seismicNo: "No seismic bracing",
      updated: "updated",
      justNow: "just now",
      minutesAgo: "{{min}}min ago",
      exportCsv: "Export Schedule CSV",
      openLeadOnPipe: "Open Lead-on-Pipe",
      refresh: "Refresh from Kojie Tools",
    },
    cyber: {
      title: "Cybersecurity findings need risk tracking",
      body: "{{critical}} critical and {{high}} high-severity finding(s) are open. Convert each to a project Risk to ensure mitigation is tracked alongside other project risks.",
      addAsRisk: "Add highest-severity as Risk",
      bridgedFrom: "Bridged from Cybersecurity · {{minutes}}min ago",
      openCyber: "Open Cybersecurity",
      noOpenSeverityNotice: "Top open finding",
    },
    manifest: {
      title: "Waste Manifest — bridged from Waste Class Calculator",
      stale: "stale ({{min}}min)",
      body: "Most recent waste classification from Kojie Tools. Use the CSV export below to populate NRC Form 540/541 (LLRW manifest) or DOT shipping papers. Schedule reviews with your RSO before shipment.",
      container: "Container",
      classification: "Classification",
      sumFracA: "Sum-of-Fractions (A)",
      sumFracC: "Sum-of-Fractions (C)",
      isotopes: "Isotopes",
      exportCsv: "Export Manifest CSV",
      openWasteClass: "Open Waste Class",
    },
    doseRate: {
      title: "Dose Rate result — bridged from Kojie Dose Rate calculator",
      body: "Last Dose Rate / Stay Time calculation from Kojie Tools. Log it directly as a dose event to capture the survey reading in this project's ALARA record.",
      location: "Location",
      doseRate: "Dose rate",
      stayTime: "Stay time (budget)",
      plannedDose: "Planned dose",
      logAsEvent: "Log as Dose Event",
      openDoseRate: "Open Dose Rate",
      bridgedFrom: "Bridged from Kojie Dose Rate · {{minutes}}min ago",
      prefillNote: "Bridged from Kojie Dose Rate / Stay Time — Location: {{name}}",
    },
    compliance: {
      title: "Compliance failures need risk tracking",
      body: "{{count}} failed compliance check(s) from the Kojie Compliance Checker. Convert the highest-impact failure to a project Risk so remediation is tracked alongside other regulatory exposure.",
      addAsRisk: "Add highest failure as Risk",
      openCompliance: "Open Compliance Checker",
      bridgedFrom: "Bridged from Compliance Checker · {{minutes}}min ago",
      standardLabel: "Standard",
      citationLabel: "Citation",
    },
    hotspot: {
      title: "MARSSIM Hotspot exceedances — review work controls",
      body: "Latest Hotspot Evaluator run from Kojie Tools. Hotspot or EMC exceedances mean elevated localized activity — confirm respirator and PPE selection, restrict access, and adjust stay-time before re-entering the survey unit (NUREG-1575 §5.5.2).",
      surveyUnit: "Survey unit",
      status: "Status",
      hotspotsLabel: "Hotspots / EMC",
      fracDcgl: "Weighted avg / DCGL_W",
      openHotspot: "Open Hotspot Evaluator",
      bridgedFrom: "Bridged from Hotspot Evaluator · {{minutes}}min ago",
    },
    airSample: {
      title: "Airborne CEDE — internal dose component",
      body: "Latest air sample result from Kojie Air Sample Calculator. The CEDE shown below is the committed internal dose from inhalation (10 CFR 835 App A, 2,000 DAC-hr ≈ 5,000 mrem) and is additive to external dose recorded in this dashboard.",
      sample: "Sample / location",
      activity: "Work activity",
      dacHrs: "DAC-hrs (with PF)",
      cede: "CEDE estimate",
      pf: "Protection factor",
      openAirSample: "Open Air Sample",
      bridgedFrom: "Bridged from Air Sample · {{minutes}}min ago",
    },
  },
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
  common: { language: "Idioma", loading: "Cargando…", dismiss: "Descartar", refresh: "Actualizar", openInNewTab: "Abrir en nueva pestaña" },
  bridges: {
    lopa: {
      titlePrefix: "Escenario LOPA de AutoSpec disponible — ",
      consequence: "Consecuencia",
      requiredSif: "integridad SIF requerida",
      pfdLabel: "PFD ≤",
      rrfLabel: "RRF",
      iplsCreditedOne: "{{count}} IPL acreditada",
      iplsCreditedOther: "{{count}} IPLs acreditadas",
      unvalidated: "{{count}} sin validar",
      iplsMeetTmef: "las IPLs existentes cumplen TMEF",
      addAsRisk: "Añadir como riesgo",
      bridgedFrom: "Importado de AutoSpec · hace {{minutes}}min",
    },
    hanger: {
      title: "Plan de soportes — importado de Lead-on-Pipe",
      stale: "obsoleto ({{min}}min)",
      body: "Plan de soportes de tubería de su última corrida de Lead-on-Pipe. Los soportes no son activos de motor y no se guardan en la base de datos de este registro — use la exportación CSV de abajo para la entrega en campo, luego añada los anclajes individuales como elementos de inspección en su lista de pendientes QS si es necesario.",
      pipe: "Tubería",
      runLength: "Longitud",
      numHangers: "# Soportes",
      spacing: "Espaciado",
      loadPerHanger: "Carga / Soporte",
      rod: "Varilla",
      rodUtilisation: "Utilización de varilla",
      anchor: "Anclaje",
      seismicReq: "Refuerzo sísmico req. (MSS SP-127)",
      seismicNo: "Sin refuerzo sísmico",
      updated: "actualizado",
      justNow: "ahora mismo",
      minutesAgo: "hace {{min}}min",
      exportCsv: "Exportar plan CSV",
      openLeadOnPipe: "Abrir Lead-on-Pipe",
      refresh: "Actualizar desde Kojie Tools",
    },
    cyber: {
      title: "Los hallazgos de ciberseguridad requieren seguimiento de riesgos",
      body: "{{critical}} crítico(s) y {{high}} hallazgo(s) de alta severidad están abiertos. Conviértalos a Riesgo de proyecto para asegurar que la mitigación se siga junto con los demás riesgos.",
      addAsRisk: "Añadir el de mayor severidad como Riesgo",
      bridgedFrom: "Importado de Ciberseguridad · hace {{minutes}}min",
      openCyber: "Abrir Ciberseguridad",
      noOpenSeverityNotice: "Hallazgo abierto principal",
    },
    manifest: {
      title: "Manifiesto de Residuos — importado de Calculadora de Clase de Residuos",
      stale: "obsoleto ({{min}}min)",
      body: "Clasificación de residuos más reciente de Kojie Tools. Use la exportación CSV de abajo para llenar el Formulario NRC 540/541 (manifiesto LLRW) o documentos de embarque DOT. Programe revisiones con su RSO antes del embarque.",
      container: "Contenedor",
      classification: "Clasificación",
      sumFracA: "Suma de Fracciones (A)",
      sumFracC: "Suma de Fracciones (C)",
      isotopes: "Isótopos",
      exportCsv: "Exportar manifiesto CSV",
      openWasteClass: "Abrir Clase de Residuos",
    },
    doseRate: {
      title: "Resultado de Tasa de Dosis — importado de la calculadora Kojie",
      body: "Último cálculo de Tasa de Dosis / Tiempo de Permanencia de Kojie Tools. Regístrelo como evento de dosis para capturar la lectura del estudio en el registro ALARA del proyecto.",
      location: "Ubicación",
      doseRate: "Tasa de dosis",
      stayTime: "Tiempo de permanencia (presupuesto)",
      plannedDose: "Dosis planificada",
      logAsEvent: "Registrar como evento de dosis",
      openDoseRate: "Abrir Tasa de Dosis",
      bridgedFrom: "Importado de Kojie Tasa de Dosis · hace {{minutes}}min",
      prefillNote: "Importado de Kojie Tasa de Dosis / Tiempo de Permanencia — Ubicación: {{name}}",
    },
    compliance: {
      title: "Fallas de cumplimiento requieren seguimiento de riesgos",
      body: "{{count}} verificación(es) de cumplimiento fallida(s) del Verificador de Cumplimiento de Kojie. Convierta la falla de mayor impacto en un Riesgo de proyecto para seguir su remediación junto con otros riesgos regulatorios.",
      addAsRisk: "Añadir falla principal como Riesgo",
      openCompliance: "Abrir Verificador de Cumplimiento",
      bridgedFrom: "Importado de Verificador de Cumplimiento · hace {{minutes}}min",
      standardLabel: "Norma",
      citationLabel: "Referencia",
    },
    hotspot: {
      title: "Excedencias MARSSIM Hotspot — revisar controles de trabajo",
      body: "Última evaluación del Evaluador de Puntos Calientes de Kojie Tools. Las excedencias hotspot o EMC indican actividad localizada elevada — confirme selección de respirador y EPP, restrinja acceso y ajuste tiempo de permanencia antes de reingresar a la unidad de inspección (NUREG-1575 §5.5.2).",
      surveyUnit: "Unidad de inspección",
      status: "Estado",
      hotspotsLabel: "Hotspots / EMC",
      fracDcgl: "Promedio ponderado / DCGL_W",
      openHotspot: "Abrir Evaluador de Puntos Calientes",
      bridgedFrom: "Importado del Evaluador de Puntos Calientes · hace {{minutes}}min",
    },
    airSample: {
      title: "CEDE Aéreo — componente de dosis interna",
      body: "Último resultado de muestra de aire de la Calculadora de Muestra de Aire de Kojie. El CEDE mostrado abajo es la dosis interna comprometida por inhalación (10 CFR 835 App A, 2.000 DAC-hr ≈ 5.000 mrem) y es aditivo a la dosis externa registrada en este panel.",
      sample: "Muestra / ubicación",
      activity: "Actividad laboral",
      dacHrs: "DAC-hrs (con FP)",
      cede: "Estimación CEDE",
      pf: "Factor de protección",
      openAirSample: "Abrir Muestra de Aire",
      bridgedFrom: "Importado de Muestra de Aire · hace {{minutes}}min",
    },
  },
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
