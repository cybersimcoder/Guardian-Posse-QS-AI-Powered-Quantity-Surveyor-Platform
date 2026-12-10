import pack from '../../../../desktop/lsoa-agent/regulations/regulation-pack.json';
export { buildSubjectMessages, retrieveSubjectSources } from '../../../../desktop/lsoa-agent/src-main/subject-grounding';
export type { SubjectSource } from '../../../../desktop/lsoa-agent/src-main/subject-grounding';
export { assessmentCurriculumStatus, buildLevel1GapWorksheet, REQUIRED_ASSESSMENT_MODULES } from '../../../../desktop/lsoa-agent/src-main/assessment-curriculum';
export const subjectPack = pack;

async function hash(value: unknown) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Checks bundled bytes, not publisher identity or regulatory authority. */
export async function verifySubjectPack() {
  for (const source of pack.sources) {
    const { sourceHash, ...unsigned } = source;
    if (await hash(unsigned) !== sourceHash) throw new Error('Local reference source integrity check failed');
  }
  const { packHash, ...unsigned } = pack;
  if (await hash(unsigned) !== packHash) throw new Error('Local reference pack integrity check failed');
}
