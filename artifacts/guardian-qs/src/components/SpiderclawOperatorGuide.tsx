/** Instructions apply to the installed host, never the cloud API computer. */
export function SpiderclawOperatorGuide({ area }: { area: "skills" | "jobs" | "agent" }) {
  return <section className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-2 text-sm" aria-label="SpiderClaw operating instructions">
    <h2 className="font-semibold">Activate on the installed Hub · {area === "skills" ? "skill packs" : area === "jobs" ? "scheduled roles" : "agent operations"}</h2>
    <p>First verify signed release media, the intended host and workspace handoff. Preserve the existing Sovereign Pi 1 and pentesting Pi 2; a dedicated collector needs its own identity.</p>
    {area === "skills" ? <p>Review each pack, explicitly ingest it into the local corpus, then ask a test question and review its answer. Ingested knowledge is not model training, certification, or permission to act. Remove a pack only after reviewing dependent jobs.</p>
      : area === "jobs" ? <p>Create a narrowly scoped analysis prompt, choose the local model and a valid schedule, then review a manual run before enabling recurrence. Check completed/failed run history and hashes; a submitted run is not a completed result. Disable recurrence before changing the local service.</p>
      : <p>Use Status to inspect prerequisites, review alignment and approved tools, then run only the operation you authorize. Missing models or enrollment remain blockers; an HTTP health response does not prove defense enforcement.</p>}
    <p>Existing Mac Hub: SpiderClaw runs inside the Hub API under the existing Hub supervisor. Do not install a second standalone daemon or restart the working Hub just to select roles. The separate <code>scripts/spiderclaw-service/servicectl.sh</code> controller applies only to a separately qualified standalone target. Never overwrite an occupied listener or pipe a download into a shell. Native supervision and fresh signed device evidence must be checked separately.</p>
    <a href="/sovereign-wl-composer/setup#workspace-package" className="inline-block underline text-cyan-300">Workspace manifest, role settings and activation handoff</a>
  </section>;
}
