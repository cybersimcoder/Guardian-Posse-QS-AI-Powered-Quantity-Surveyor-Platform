import type { BoardSource, BoardSourceId } from "./types";

// MUST stay in lockstep with `type Source` in pages/Jobs.tsx — same id
// strings. `publicReadImplemented=true` means the api-server has a
// read-through proxy for that provider; the Jobs page hides false ones
// from the dropdown (but the ontology keeps them so we can advertise
// "Workday & BambooHR coming soon" in llms.txt without hardcoding the
// list there too).
export const BOARD_SOURCES: readonly BoardSource[] = [
  { id: "greenhouse",       label: "Greenhouse",        host: "boards.greenhouse.io",      publicReadImplemented: true  },
  { id: "lever",            label: "Lever",             host: "jobs.lever.co",             publicReadImplemented: true  },
  { id: "workable",         label: "Workable",          host: "apply.workable.com",        publicReadImplemented: true  },
  { id: "smartrecruiters",  label: "SmartRecruiters",   host: "careers.smartrecruiters.com", publicReadImplemented: true  },
  { id: "ashby",            label: "Ashby",             host: "jobs.ashbyhq.com",          publicReadImplemented: true  },
  { id: "workday",          label: "Workday",           host: "myworkdayjobs.com",         publicReadImplemented: false },
  { id: "bamboohr",         label: "BambooHR",          host: "bamboohr.com",              publicReadImplemented: false },
  { id: "usajobs",          label: "USAJOBS",           host: "usajobs.gov",               publicReadImplemented: true, governmental: true },
  { id: "google_jobs",      label: "Google Jobs",       host: "google.com/search/jobs",    publicReadImplemented: true  },
  { id: "jooble",           label: "Jooble",            host: "jooble.org",                publicReadImplemented: true  },
  { id: "adzuna",           label: "Adzuna",            host: "adzuna.com",                publicReadImplemented: true  },
];

export function findBoardSource(id: string): BoardSource | undefined {
  return BOARD_SOURCES.find((s) => s.id === id);
}

export function publicReadyBoardSources(): readonly BoardSource[] {
  return BOARD_SOURCES.filter((s) => s.publicReadImplemented);
}

/** Ids that any auth-free page can safely show in a dropdown. */
export const PUBLIC_BOARD_SOURCE_IDS: readonly BoardSourceId[] =
  BOARD_SOURCES.filter((s) => s.publicReadImplemented).map((s) => s.id);
