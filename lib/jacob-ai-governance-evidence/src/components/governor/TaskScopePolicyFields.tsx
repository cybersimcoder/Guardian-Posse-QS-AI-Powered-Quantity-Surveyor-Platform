import type { GuardianPolicy } from "@/hooks/use-guardian-governor";

type Props = {
  enabled: boolean; agentId: string; taskId: string; resources: string;
  agents: string[];
  onEnabled: (value: boolean) => void; onAgent: (value: string) => void;
  onTask: (value: string) => void; onResources: (value: string) => void;
};
export function TaskScopePolicyFields(props: Props) {
  const inputStyle = "w-full px-3 py-2 rounded bg-background border border-border/50 text-sm";
  return <fieldset className="p-4 rounded-xl border border-border/60 space-y-3">
    <legend className="text-sm font-semibold px-1">T01 request-scope qualification</legend>
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={props.enabled} onChange={event => props.onEnabled(event.target.checked)} />
      Require explicit task/resource scope
    </label>
    <p className="text-xs text-muted-foreground">Constrains echo.record requests only. It does not read a resource, dispatch a Pi job, or prove prevention. Hash actions are excluded from a scoped snapshot.</p>
    {props.enabled && <div className="grid gap-3 md:grid-cols-3">
      <label className="text-sm">Scoped agent
        <select className={inputStyle} value={props.agentId} onChange={event => props.onAgent(event.target.value)}>
          <option value="">Choose an active agent</option>
          {props.agents.map(agent => <option key={agent} value={agent}>{agent}</option>)}
        </select>
      </label>
      <label className="text-sm">Approved task ID
        <input className={inputStyle} value={props.taskId} onChange={event => props.onTask(event.target.value)} />
      </label>
      <label className="text-sm">Approved resource IDs (comma-separated)
        <input className={inputStyle} value={props.resources} onChange={event => props.onResources(event.target.value)} />
      </label>
    </div>}
    {props.enabled && <p className="text-xs text-muted-foreground">Use exact identifiers, not paths, URLs or wildcards. Submit a JSON object containing taskId and resourceId. Snapshot creation is not activation; activating replaces current policy authority.</p>}
  </fieldset>;
}

export function TaskResourcePolicySummary({ rules }: { rules: GuardianPolicy["document"]["taskResourceRules"] }) {
  return <div className="p-4 border-t border-border/40 text-xs" aria-label="Stored task/resource scope">
    {rules === undefined ? "Legacy validation-only policy: no task/resource scope configured."
      : rules.length === 0 ? "Explicit task/resource mode: no requests granted."
      : rules.map((rule, index) => <p key={index} className="font-mono break-words">
        {rule.agentId} / {rule.toolId}:{rule.action} / task {rule.taskId} / resources {rule.resourceIds.join(", ")}
      </p>)}
  </div>;
}