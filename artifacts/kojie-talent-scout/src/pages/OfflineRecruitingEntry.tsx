export default function OfflineRecruitingEntry() {
  const hostname = window.location.hostname;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const crm = local
    ? `http://${hostname}:5177/guardian-crm/offline-recruiting`
    : "/guardian-crm/offline-recruiting";
  return <main className="mx-auto max-w-2xl space-y-5 p-8" data-testid="offline-recruiting-entry">
    <h1 className="text-3xl font-semibold">Local Talent Scout work</h1>
    <p>Queue résumé extraction, role matching, and unsent outreach drafts in the Mac Hub CRM.
      Authorize the selected task in the native LSOA app; local Ollama runs it and saves the result to CRM for review.</p>
    <p>Use résumé text and local role information. No external sourcing, cloud account migration,
      automatic hiring decisions, or message sending.</p>
    <a href={crm} className="inline-block rounded border px-5 py-3 font-semibold">Open offline recruiting in CRM</a>
    <a href={import.meta.env.BASE_URL} className="block underline">Back to Talent Scout</a>
  </main>;
}
