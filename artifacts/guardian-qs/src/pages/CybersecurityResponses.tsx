import { CybersecurityResponseWorkflow } from "@/components/branding/CybersecurityResponseWorkflow";

/** Mounted inside the existing authenticated workspace, never the public shell. */
export default function CybersecurityResponses() {
  const observationId = new URLSearchParams(window.location.search).get("observationId") ?? undefined;
  const validId = observationId && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(observationId);
  return <main className="mx-auto max-w-3xl space-y-4 p-6">
    <h1 className="text-2xl font-semibold">Cybersecurity response evidence</h1>
    <p className="text-sm text-muted-foreground">Propose an action, record when it was actually performed, and request an independent review of the evidence. Approval does not execute an action or close an incident.</p>
    {observationId && !validId ? <p role="alert">Invalid observation reference. Open a current observation from the public telemetry feed.</p> : <>
      {observationId && <p className="break-all text-xs">Selected public observation: {observationId}</p>}
      <CybersecurityResponseWorkflow key={observationId ?? "all"} observationId={observationId} />
    </>}
    {observationId && <a className="block text-sm text-cyan-400 underline" href={`${import.meta.env.BASE_URL}cybersecurity-responses`}>Review all my response records</a>}
    <a className="block text-sm text-cyan-400 underline" href={import.meta.env.BASE_URL}>Return to public telemetry</a>
  </main>;
}
