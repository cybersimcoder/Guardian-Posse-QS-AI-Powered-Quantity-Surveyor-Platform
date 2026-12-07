import React, { useState, type FormEvent } from 'react';
import { CustomerApiError, type AppStoreBrandExport as ExportResult, type createCustomerApi } from '@/lib/customer-api';
import { isSuperuser } from '@/lib/launch-logic';

type Api = ReturnType<typeof createCustomerApi>;
export type AppStoreBrandExportProps = { api: Api; slug: string; role: string; approved: boolean };

const field = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/** Text for the brand file, byte-identical to what the server hashed. */
export const brandFileText = (result: ExportResult) => `${JSON.stringify(result.brand, null, 2)}\n`;

/**
 * A copy of the export audit entry for the Mac build tools. `mas-build.mjs` and
 * `release-flow.mjs` compare the brand file's SHA-256 with it to catch edits
 * made after export. It is an administrative record, never Apple acceptance.
 */
export const exportRecordText = (result: ExportResult) => `${JSON.stringify({
  kind: 'guardian-posse.app-store-brand-export-record',
  workspace: result.brand.id,
  fileName: result.fileName,
  brandSha256: result.brandSha256,
  approvalDigest: result.approvalDigest,
  auditEntryId: result.receipt.id,
  auditAction: result.receipt.action,
  exportedAt: result.receipt.createdAt,
  appleAcceptance: false,
}, null, 2)}\n`;
export const exportRecordFileName = (result: ExportResult) => `${result.brand.id}.export-record.json`;

/**
 * Superuser-only Mac App Store brand file export. The server only exports the
 * currently approved configuration; this panel never treats the export as
 * Apple TestFlight or App Review acceptance.
 */
export function AppStoreBrandExport({ api, slug, role, approved }: AppStoreBrandExportProps) {
  const [details, setDetails] = useState({ appId: '', hostedUrl: '', assistantName: 'Jacob' });
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [result, setResult] = useState<ExportResult | null>(null);
  const admin = isSuperuser(role);
  const blocked = !admin ? `Your role (${role}) cannot export an App Store brand file. Only a workspace superuser can.`
    : !approved ? 'Export is blocked: this workspace has no launch approval that matches its current saved configuration. Approve the current configuration in step 3 first.'
    : '';
  const set = (key: keyof typeof details) => (e: React.ChangeEvent<HTMLInputElement>) => { const value = e.target.value; setDetails(d => ({ ...d, [key]: value })); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (blocked) return;
    setBusy(true); setReasons([]); setResult(null);
    try { setResult(await api.exportAppStoreBrand(slug, details)); }
    catch (error) {
      setReasons(error instanceof CustomerApiError && error.reasons.length ? error.reasons
        : [error instanceof Error ? error.message : 'The brand file could not be exported.']);
    } finally { setBusy(false); }
  }
  function save(text: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = fileName; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  const download = () => { if (result) save(brandFileText(result), result.fileName); };
  const downloadRecord = () => { if (result) save(exportRecordText(result), exportRecordFileName(result)); };

  return <section className="rounded-xl border bg-card p-5" aria-labelledby="app-store-brand-heading" data-testid="section-app-store-brand">
    <h2 id="app-store-brand-heading" className="text-lg font-semibold">Mac App Store brand file</h2>
    <p className="mt-1 text-sm text-foreground/85">Export this workspace’s approved name and primary color as a brand file for the Mac App Store client (<code>brands/&lt;id&gt;.json</code>). The bundle ID, hosted address and assistant name are entered here and recorded in the export audit entry.</p>
    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
      <li>Launch approval is an administrative record. It is not Apple TestFlight or App Review acceptance.</li>
      <li>Submit the client from the customer’s own Apple developer account.</li>
    </ul>
    {blocked && <p className="mt-3 rounded-lg border border-amber-600/30 bg-amber-500/10 p-3 text-sm" role="note" data-testid="text-app-store-brand-blocked">{blocked}</p>}
    <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      <fieldset disabled={!!blocked || busy} className="contents">
        <label className="space-y-1 text-sm">Bundle ID<input data-testid="input-app-store-app-id" className={field + ' font-mono'} value={details.appId} maxLength={200} required onChange={set('appId')} placeholder="Example: com.customer.jacob-client" /></label>
        <label className="space-y-1 text-sm">Assistant name<input data-testid="input-app-store-assistant" className={field} value={details.assistantName} maxLength={30} onChange={set('assistantName')} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Hosted address<input data-testid="input-app-store-hosted-url" className={field + ' font-mono'} value={details.hostedUrl} maxLength={200} required onChange={set('hostedUrl')} placeholder="Example: https://customer.example/guardianposse-grid/" /></label>
        <div className="sm:col-span-2"><button type="submit" data-testid="button-export-app-store-brand" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? 'Exporting' : 'Export brand file'}</button></div>
      </fieldset>
    </form>
    {reasons.length > 0 && <div role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="error-app-store-brand">
      <p>The brand file was not exported:</p>
      <ul className="mt-1 list-disc pl-5">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>}
    {result && <div className="mt-4 space-y-2 rounded-lg border bg-secondary/30 p-4 text-sm" data-testid="status-app-store-brand">
      <p>Exported <strong>{result.fileName}</strong> from the approved configuration. Audit entry {String(result.receipt.id)} at {new Date(result.receipt.createdAt).toLocaleString()}.</p>
      <p className="break-all font-mono text-xs">File SHA-256: {result.brandSha256}</p>
      <pre className="overflow-auto rounded bg-muted p-3 text-xs" tabIndex={0} data-testid="text-app-store-brand-json">{brandFileText(result)}</pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} data-testid="button-download-app-store-brand" className="rounded-md border px-4 py-2 font-medium">Download {result.fileName}</button>
        <button type="button" onClick={downloadRecord} data-testid="button-download-app-store-export-record" className="rounded-md border px-4 py-2 font-medium">Download export record</button>
      </div>
      <p className="text-xs text-muted-foreground">Place the brand file in <code>scripts/offline/macos-app/brands/</code> and the export record in <code>scripts/offline/macos-app/brand-exports/{result.fileName}</code>, then build with <code>node mas-build.mjs --brand {result.brand.id}</code>. The build compares the file with this record and blocks a copy edited after export; without the record it is labelled “not matched”. Apple steps remain owner-only and are not done by this export.</p>
    </div>}
  </section>;
}
