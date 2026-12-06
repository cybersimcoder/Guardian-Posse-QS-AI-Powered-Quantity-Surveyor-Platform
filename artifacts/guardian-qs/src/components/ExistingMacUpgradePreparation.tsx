import { gpjacobExistingMacUpgrade as profile } from "@/lib/hubInstallationCopy";

const manualUrl = "/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html";

export function existingMacUpgradeChecklist() {
  return [
    profile.title,
    `${profile.product} | ${profile.target}`,
    `Status: ${profile.status}`,
    "",
    profile.summary,
    "",
    "PRESERVE",
    ...profile.preserve.map(item => `[ ] ${item}`),
    "",
    "UPGRADE PREPARATION",
    ...profile.steps.flatMap((step, index) => [
      `[ ] ${index + 1}. ${step.title} — GP-OPS-001 ${step.manual}`,
      step.detail,
      "",
    ]),
    profile.authority,
    "",
    "Use the complete GP-OPS-001 operator manual and its existing-Mac appendix.",
    "This checklist contains no installer, executable commands or private credentials.",
    "",
  ].join("\n");
}

export function ExistingMacUpgradePreparation() {
  return <section aria-labelledby="existing-mac-upgrade-heading"
    data-testid="existing-mac-upgrade-preparation"
    className="space-y-4 rounded-xl border border-emerald-600/60 bg-emerald-950/20 p-4 sm:p-5">
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">Your existing Mac · preparation</p>
      <h3 id="existing-mac-upgrade-heading" className="text-xl font-semibold text-slate-100">{profile.title}</h3>
      <p className="text-sm text-slate-300">{profile.summary}</p>
      <p className="text-xs text-slate-400">One {profile.product} installation. Jacob and Jill share the unified workspace;
        the native desktop agent retains its separate process and explicit Hub connection.</p>
    </header>
    <div className="flex flex-wrap gap-3">
      <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(existingMacUpgradeChecklist())}`}
        download="GPJacob-Existing-Mac-Upgrade-Checklist.txt"
        className="inline-flex min-h-11 items-center rounded-md bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950">
        Download upgrade checklist
      </a>
      <a href={`${manualUrl}#${profile.manualAnchor}`} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center rounded-md border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-200">
        Open existing-Mac procedure
      </a>
    </div>
    <ol className="space-y-3">
      {profile.steps.map((step, index) => <li key={step.title} className="flex gap-3 rounded-lg border border-slate-700 p-3">
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-sm font-semibold text-emerald-100">{index + 1}</span>
        <div className="min-w-0 space-y-1">
          <h4 className="text-sm font-semibold text-slate-100">{step.title}</h4>
          <p className="text-xs leading-relaxed text-slate-300">{step.detail}</p>
          <p className="text-xs text-emerald-200">GP-OPS-001 · {step.manual}</p>
        </div>
      </li>)}
    </ol>
    <details className="rounded-lg border border-slate-700 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-200">What your upgrade preserves</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-xs text-slate-300">
        {profile.preserve.map(item => <li key={item}>{item}</li>)}
      </ul>
    </details>
    <p className="text-xs leading-relaxed text-slate-400">{profile.authority}</p>
  </section>;
}
