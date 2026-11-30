// Public ontology surface — import from "@/ontology" everywhere. Pages
// must never reach into the leaf modules (disciplines.ts, etc.)
// directly; go through the helpers exported here so we can change the
// underlying storage (file → DB, file → CMS) later without rewriting
// every consumer.

export type {
  Discipline,
  DisciplineId,
  RoleFamily,
  RoleClass,
  Skill,
  Stage,
  StageId,
  BoardSource,
  BoardSourceId,
} from "./types";

export { DISCIPLINES, findDiscipline } from "./disciplines";
export {
  ROLE_FAMILIES,
  findRoleFamily,
  roleFamiliesForDiscipline,
} from "./roleFamilies";
export { SKILLS, findSkill, skillsForDiscipline } from "./skills";
export { STAGES, findStage, activeStages } from "./stages";
export {
  BOARD_SOURCES,
  findBoardSource,
  publicReadyBoardSources,
  PUBLIC_BOARD_SOURCE_IDS,
} from "./sources";

// Revision marker — bump on any breaking id change (rename / removal).
// Additive changes (new discipline, new skill) do NOT require a bump.
export const ONTOLOGY_REVISION = "2026-05-23.1";
