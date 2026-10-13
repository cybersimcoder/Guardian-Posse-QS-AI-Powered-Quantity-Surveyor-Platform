export function HubDemoProfileNote() {
  return (
    <div className="mb-4 rounded-xl border border-amber-800/50 bg-amber-950/10 p-5" data-testid="panel-hub-demo-profile">
      <span className="text-amber-300 font-bold text-sm">Demo configuration · Edge Mac mini → full Hub (proposed)</span>
      <p className="mt-2 text-xs text-slate-400">
        Target: the existing Edge Mac mini becomes a full Hub with Pi1-Sovereign and integrated Nucleus / SpiderClaw / PCM / VeriGate.
        Proposed default model: <span className="font-mono text-slate-200">llama3.1:8b</span> at the reported 24GB; the current family is 3.1 with size unspecified.
      </p>
      <ul className="mt-2 list-disc pl-5 text-[11px] text-slate-500">
        <li>Current Edge state is preserved. An explicit, reviewed cutover is required.</li>
        <li>No automatic install, model pull, key cloning, or service overwrite.</li>
        <li>Read-only preflight: <code className="font-mono text-amber-300" data-testid="text-hub-demo-preflight">node scripts/offline/inspect-mac-mini-demo-hub.mjs</code></li>
      </ul>
    </div>
  );
}
