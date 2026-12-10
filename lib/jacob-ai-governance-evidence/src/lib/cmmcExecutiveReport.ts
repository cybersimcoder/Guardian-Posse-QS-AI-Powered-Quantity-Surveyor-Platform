import { z } from 'zod';
import { parsePostureResponse } from './postureResponse';

const inventorySchema = z.object({
  artifacts: z.array(z.object({
    id: z.union([z.string().min(1), z.number().int().nonnegative()]),
    projectId: z.union([z.number().int().positive(), z.string().regex(/^[1-9]\d*$/)]),
    sourceType: z.string().min(1).max(120),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    collectedAt: z.string().datetime({ offset: true }),
  })).max(10000),
});
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g,
  character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

/** Read-only management draft. Project collection and pilot assessment stay separate. */
export function buildCmmcExecutiveReport(input: {
  projectId: number; pilotId: number; posture: unknown; inventory: unknown; generatedAt: string;
}) {
  const posture = parsePostureResponse(input.posture);
  const inventory = inventorySchema.safeParse(input.inventory);
  const project = posture.available.projects.find(item => item.id === input.projectId);
  const pilot = posture.available.pilots.find(item => item.id === input.pilotId && item.projectId === input.projectId);
  if (!Number.isSafeInteger(input.projectId) || input.projectId <= 0 ||
      !Number.isSafeInteger(input.pilotId) || input.pilotId <= 0 ||
      !project || !pilot || posture.selection.projectId !== input.projectId ||
      posture.selection.pilotId !== input.pilotId || posture.selection.selectionRequired) {
    throw new Error('The returned report scope does not match the selected project and pilot. No report was generated.');
  }
  if (!inventory.success ||
      inventory.data.artifacts.some(artifact => Number(artifact.projectId) !== input.projectId) ||
      new Set(inventory.data.artifacts.map(artifact => String(artifact.id))).size !== inventory.data.artifacts.length ||
      !z.string().datetime({ offset: true }).safeParse(input.generatedAt).success) {
    throw new Error('The evidence inventory or report timestamp could not be validated. No report was generated.');
  }
  const artifacts = inventory.data.artifacts;
  const authority = posture.catalog.sourceAuthority;
  const assessmentAvailable = authority.authoritative && authority.current &&
    posture.score !== null && posture.stateCounts !== null;
  const counted = [
    posture.poams.active, posture.poams.closedCount, posture.poams.overdue,
    ...posture.families.flatMap(family => [family.practices, family.met, family.poams]),
    ...Object.values(posture.stateCounts ?? {}),
    ...(posture.score ? [posture.score.met, posture.score.accepted, posture.score.applicable,
      posture.score.total, posture.score.unassessed] : []),
  ];
  if (counted.some(value => !Number.isSafeInteger(value)) ||
      posture.score && Object.values(posture.stateCounts ?? {}).some(value => value > posture.score!.total)) {
    throw new Error('The returned evidence counts are inconsistent. No report was generated.');
  }
  const counts = assessmentAvailable ? posture.stateCounts : null;
  const number = (value: number | null | undefined) => value == null ? 'Not available' : escape(value);
  const sourceCounts = new Map<string, number>();
  artifacts.forEach(artifact => sourceCounts.set(artifact.sourceType, (sourceCounts.get(artifact.sourceType) ?? 0) + 1));
  const oldest = artifacts.map(artifact => artifact.collectedAt).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const newest = artifacts.map(artifact => artifact.collectedAt).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const attention: string[] = [];
  if (!assessmentAvailable) attention.push('Establish current, authoritative pilot posture before interpreting assessment dispositions.');
  if (!pilot.active) attention.push('This pilot is inactive; confirm the intended system boundary before relying on this snapshot.');
  if (artifacts.length === 0) attention.push('No retained evidence records were returned for this project. Begin authorized collection and assign evidence owners.');
  if (counts?.missing) attention.push(`Assign owners to ${counts.missing} missing-evidence requirements. Missing evidence is not automatically a failed-control finding.`);
  if (counts?.stale) attention.push(`Refresh and re-review evidence for ${counts.stale} source-marked stale requirements.`);
  if (counts?.unsupported) attention.push(`Resolve ${counts.unsupported} unsupported requirements with approved sources and review.`);
  if (posture.poams.overdue) attention.push(`Review ${posture.poams.overdue} source-recorded overdue action items with their accountable owners.`);
  attention.push('Confirm the approved system boundary, evidence freshness and reviewer decisions before sharing this draft or making an assessment claim.');
  const priorities = { High: 0, Medium: 1, Low: 2 };
  const openActions = [...posture.poams.open].sort((a, b) => priorities[a.priority] - priorities[b.priority]);
  const table = (headers: string[], rows: unknown[][]) => `<table><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const list = (items: string[]) => `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>CMMC executive evidence report — ${escape(project.name)}</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#eef1ef;color:#172b25;font:14px/1.6 Arial,sans-serif}
main{max-width:960px;margin:32px auto;background:white;padding:44px;border-top:8px solid #bd963b}
header{border-bottom:1px solid #d8e1dc;padding-bottom:24px}h1{font:700 32px/1.2 Georgia,serif;margin:12px 0}
h2{font-size:19px;color:#173f30;margin:28px 0 10px}h3{font-size:15px}p{margin:10px 0}
.brand{font-weight:bold;letter-spacing:.12em;color:#315a48}.draft{display:inline-block;background:#fff4d4;color:#634a0d;padding:6px 12px;font-weight:bold}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:20px 0}.metric{padding:14px;border:1px solid #d8e1dc;border-radius:6px;background:#f8faf9;color:#172b25}.metric strong{display:block;font-size:24px}
table{width:100%;border-collapse:collapse;font-size:13px;margin:14px 0}th,td{text-align:left;padding:10px;border:1px solid #d8e1dc;overflow-wrap:anywhere;color:#172b25}th{background:#eef4f0}tbody tr:nth-child(even){background:#f8faf9}
li{margin-bottom:7px}.note{padding:14px;border-left:3px solid #bd963b;background:#faf7ee}.muted,footer{font-size:12px;color:#4c6158}footer{border-top:1px solid #d8e1dc;margin-top:32px;padding-top:18px}
@media(max-width:640px){main{padding:20px;margin:0}.metrics{grid-template-columns:1fr}h1{font-size:26px}}
@media print{body{background:white}main{margin:0;padding:12mm;max-width:none}thead{display:table-header-group}tr,.metric{break-inside:avoid}h2{break-after:avoid}}
</style></head><body><main>
<header><div class="brand">GUARDIAN POSSE · JACOB</div><h1>CMMC executive evidence report</h1>
<p class="draft">MANAGEMENT DRAFT · HUMAN REVIEW REQUIRED</p>
<p><strong>Project:</strong> ${escape(project.name)} (#${input.projectId})<br><strong>System / pilot:</strong> ${escape(pilot.systemName)} (#${input.pilotId}) · ${pilot.active ? 'Active pilot' : 'Inactive pilot'}</p>
<p class="muted">Prepared from authorized service responses retrieved for this export at ${escape(input.generatedAt)}. This is not the observation time of every artifact.</p></header>
<h2>Executive summary</h2>
<p>The selected project has <strong>${artifacts.length} retained evidence record${artifacts.length === 1 ? '' : 's'}</strong> visible to the requesting account. ${assessmentAvailable
    ? `The pilot posture service reports ${number(counts?.accepted)} requirements marked accepted, ${number(counts?.missing)} missing evidence and ${number(counts?.stale)} stale.`
    : 'A current, authoritative pilot assessment disposition is not available; no compliance score or pass result is inferred.'}</p>
<p class="note">Collection is not compliance. Project-level inventory is not automatically linked to this pilot’s accepted assessment evidence. This export does not independently verify file bytes, signatures, control effectiveness or reviewer authority.</p>
<div class="metrics"><div class="metric">Retained project records<strong>${artifacts.length}</strong></div><div class="metric">Pilot requirements marked accepted<strong>${number(counts?.accepted)}</strong></div><div class="metric">Source-recorded open action items<strong>${number(posture.poams.active)}</strong></div></div>
<h2>Management attention and next steps</h2>${list(attention)}
<h2>Evidence collection</h2>
${sourceCounts.size ? table(['Registry source type — not proof of host origin', 'Retained records'],
    [...sourceCounts.entries()].sort(([a], [b]) => a.localeCompare(b))) : '<p>No retained project evidence records were returned.</p>'}
<p>Earliest collection record: ${escape(oldest ?? 'Not available')}<br>Latest collection record: ${escape(newest ?? 'Not available')}</p>
<p class="muted">Dates reflect registry metadata. No organization-selected freshness period is invented and no raw evidence content is included.</p>
<h2>Pilot assessment dispositions</h2>
${counts ? table(['Source-recorded disposition', 'Requirements'], [
    ['Accepted', counts.accepted], ['Missing evidence', counts.missing], ['Stale evidence', counts.stale],
    ['Unsupported', counts.unsupported], ['Active POA&M', counts['active-poam']], ['Not applicable', counts['not-applicable']],
  ]) : `<p>Not available. ${escape(authority.reason ?? 'The catalog or selected pilot posture is not currently authoritative and available.')}</p>`}
<p class="muted">Dispositions are attributed to the source posture service. They are not independent C3PAO findings, certification or an SPRS score calculated by this report.</p>
<h2>Tracked requirement families</h2>
${assessmentAvailable && posture.families.length ? table(['Family', 'Catalog requirements', 'Source accepted count', 'Recorded open POA&Ms'],
    posture.families.map(f => [`${f.abbrev} — ${f.name}`, f.practices, f.met, f.poams])) : '<p>Family-level assessment information is not available.</p>'}
<h2>Recorded action register</h2>
${openActions.length ? table(['Priority', 'Requirement', 'Recorded action', 'Owner', 'Target date'],
    openActions.map(action => [action.priority, action.control, action.title, action.owner || 'Not assigned', action.dueDate || 'Not recorded']))
    : '<p>No open action records were returned. This does not establish that there are no risks or evidence gaps.</p>'}
${posture.nextActions.length ? `<h3>Additional source recommendations</h3>${list(posture.nextActions)}` : ''}
<h2>Evidence references and limitations</h2>
${artifacts.length ? table(['Artifact reference', 'Stored SHA-256 — not reverified here', 'Collection time'],
    artifacts.slice(0, 20).map(artifact => [artifact.id, artifact.sha256, artifact.collectedAt])) : '<p>No artifact references available.</p>'}
${artifacts.length > 20 ? `<p>Showing the first 20 of ${artifacts.length} references; use the project evidence inventory for the complete index.</p>` : ''}
<footer><strong>Assessment judgment and executive approval: not recorded by this export.</strong>
<p>This downloadable draft is not a governed, approved or server-retained report revision. It does not update source records, close POA&Ms or assert CMMC certification. Retain and review it through your approved document workflow.</p>
<p>Scope: authorized project inventory and the explicitly selected pilot posture, retrieved separately rather than as an atomic snapshot. It does not establish installed Mac/Pi collection coverage, network enforcement or CUI admission. Contains project metadata and recorded action titles; review before sharing. No hosted AI was used to write this report.</p>
</footer></main></body></html>`;
}
