import { useEffect } from "react";
import { useEvidenceProjectScope } from "@/lib/evidenceProjectScope";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, useCollectionProjects } from "@/pages/NuclearCompliance/api";
import type { EngineeringReceiverQualificationEnvelope as StoredQualification } from "@workspace/api-client-react";

export default function ReceiverQualificationPanel() {
  const projectsQuery = useCollectionProjects();
  const projects: { id: number; name: string }[] = Array.isArray(projectsQuery.data)
    ? projectsQuery.data : projectsQuery.data?.projects ?? [];
  const { projectId, select: setProjectId, scope } = useEvidenceProjectScope(projectsQuery.isError ? undefined : projects);
  const queryClient = useQueryClient();
  const history = useQuery<StoredQualification>({
    queryKey: ["engineering-receiver-qualification", projectId, scope],
    queryFn: () => apiFetch(`/nuclear-evidence-broker/projects/${projectId}/receiver/qualification`),
    enabled: projectId !== null, retry: false, gcTime: 0, refetchOnMount: "always",
  });
  const qualify = useMutation({
    mutationFn: (id: number) => apiFetch(`/nuclear-evidence-broker/projects/${id}/receiver/qualification`, {
      method: "POST", body: "{}",
    }) as Promise<StoredQualification>,
    onSuccess: (data, id) => {
      queryClient.setQueryData(["engineering-receiver-qualification", id, scope], data);
    },
  });
  useEffect(() => { qualify.reset(); }, [projectId, scope]);
  const report = !history.isError && !history.isFetching ? history.data?.qualification : null;
  const download = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(history.data, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `gp-receiver-qualification-project-${report.projectId}.json`; anchor.click();
    URL.revokeObjectURL(url);
  };
  return <section className="space-y-5">
    <div>
      <h2 className="text-xl font-semibold">GP engineering-evidence receiver</h2>
      <p className="mt-2 text-sm text-slate-400 max-w-3xl">
        Check the existing protected GP connection against the engineering-evidence contract.
        This is a signed, read-only capability check. It does not send evidence, create a replacement relay,
        activate a channel or grant decision authority.
      </p>
    </div>
    <div className="rounded-xl border border-white/10 bg-white/[0.025] p-5 space-y-3">
      <label htmlFor="receiver-project" className="text-sm font-medium block">Authorized project</label>
      <select id="receiver-project" value={projectId ?? ""} disabled={qualify.isPending || projectsQuery.isLoading}
        onChange={event => { setProjectId(event.target.value ? Number(event.target.value) : null); qualify.reset(); }}
        className="w-full max-w-lg rounded-md border border-white/15 bg-slate-950 p-2.5 text-sm">
        <option value="">Select a project</option>
        {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
      {projectsQuery.isError && <p role="alert" className="text-sm text-amber-300">
        Projects unavailable: {projectsQuery.error instanceof Error ? projectsQuery.error.message : "Request failed."}
        <button onClick={() => projectsQuery.refetch()} className="ml-3 underline">Retry projects</button>
      </p>}
      {!projectsQuery.isLoading && !projectsQuery.isError && projects.length === 0 &&
        <p className="text-sm text-slate-400">No authorized projects are available. No scope has been assumed.</p>}
      <button onClick={() => projectId && qualify.mutate(projectId)} disabled={!projectId || qualify.isPending || projectsQuery.isError}
        className="block rounded-md bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40">
        {qualify.isPending ? "Checking protected contract…" : "Run receiver qualification"}
      </button>
      {qualify.isError && <p role="alert" className="text-sm text-amber-300">
        {qualify.error instanceof Error ? qualify.error.message : "Qualification unavailable."} No successful qualification has been established.
      </p>}
    </div>
    {projectId && history.isFetching && <p role="status" className="text-sm text-slate-400">Loading retained qualification…</p>}
    {history.isError && <p role="alert" className="text-sm text-amber-300">
      Saved qualification could not be read. This is not an empty or successful result.
      <button onClick={() => history.refetch()} className="ml-3 underline">Retry saved qualification</button>
    </p>}
    {projectId && !history.isFetching && !history.isError && !report &&
      <p className="text-sm text-slate-400">No retained qualification for this project. The connection is not qualified.</p>}
    {report && <div className="space-y-4">
      <div className="border-l-2 border-amber-300 pl-4">
        <h3 className="font-semibold">{report.state === "BLOCKED" ? "Blocked — receiver not qualified" : "Contract observed — custody proof still required"}</h3>
        <p className="text-xs text-slate-400 mt-1">Retained check: {new Date(report.checkedAt).toLocaleString()} · Receipt {history.data?.receiptId ?? "unavailable"}</p>
        <p className="text-xs text-slate-400 mt-1">Historical observation, not a current authorization. Evidence shared: no. Decision authority: not authorized.</p>
      </div>
      <ul className="divide-y divide-white/10">
        {report.checks.map(check => <li key={check.id} className="py-4 flex gap-4">
          <span className={`shrink-0 text-xs font-mono w-20 ${check.status === "PASS" ? "text-cyan-300" : check.status === "FAIL" ? "text-amber-300" : "text-slate-500"}`}>
            {check.status.replace("_", " ")}
          </span>
          <div><p className="text-sm font-medium">{check.label}</p><p className="text-xs text-slate-400 mt-1">{check.detail}</p></div>
        </li>)}
      </ul>
      <p className="text-sm text-slate-300">{report.nextStep}</p>
      <button onClick={download} className="text-sm text-cyan-300 underline underline-offset-4">Download retained qualification JSON</button>
    </div>}
  </section>;
}
