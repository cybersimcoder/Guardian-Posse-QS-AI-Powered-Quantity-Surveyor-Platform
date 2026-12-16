import React, { useState, type FormEvent } from 'react';
import { CustomerApiError, type AppStoreBrandDetails, type AppStoreBrandExport as ExportResult, type createCustomerApi } from '@/lib/customer-api';
import { isSuperuser } from '@/lib/launch-logic';

type Api = ReturnType<typeof createCustomerApi>;
export type AppStoreBrandExportProps = {
  api: Api; slug: string; role: string; approved: boolean;
  /** App Store details saved on the workspace (part of the approved configuration), or null when none are saved. */
  saved: AppStoreBrandDetails | null;
  /**
   * Saves details for this workspace (the page binds it to the open workspace).
   * Resolves to the saved details, or null when the response is stale because
   * another workspace was opened meanwhile. Rejects with the server's reasons.
   */
  onSave: (details: AppStoreBrandDetails) => Promise<AppStoreBrandDetails | null>;
  /** Another workspace operation is running; no edits or exports meanwhile. */
  locked?: boolean;
};

const field = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const emptyDetails: AppStoreBrandDetails = { appId: '', hostedUrl: '', assistantName: 'Jacob' };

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

const reasonsFrom = (error: unknown, fallback: string) =>
  error instanceof CustomerApiError && error.reasons.length ? error.reasons
    : [error instanceof Error ? error.message : fallback];

/**
 * Superuser-only Mac App Store brand file. The bundle ID, hosted address and
 * assistant name are saved on the workspace and covered by the launch approval
 * digest; saving them returns the workspace to onboarding. Export sends no values
 * and uses only the saved, approved configuration. Never treated as Apple
 * TestFlight or App Review acceptance.
 */
export function AppStoreBrandExport({ api, slug, role, approved, saved, onSave, locked = false }: AppStoreBrandExportProps) {
  const [details, setDetails] = useState<AppStoreBrandDetails>(saved ?? emptyDetails);
  const [busy, setBusy] = useState<'' | 'save' | 'export'>('');
  const [reasons, setReasons] = useState<{ action: 'save' | 'export'; list: string[] } | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const admin = isSuperuser(role);
  const dirty = !saved || details.appId !== saved.appId || details.hostedUrl !== saved.hostedUrl || details.assistantName !== saved.assistantName;
  const editBlocked = !admin ? `Your role (${role}) cannot save App Store details or export a brand file. Only a workspace superuser can.` : '';
  const exportBlocked = editBlocked
    || (!saved ? 'Export is blocked: no App Store details are saved on this workspace. Save them, then approve the configuration in step 3.'
      : dirty ? 'Export is blocked: you have unsaved changes. Save them (this needs a new launch approval) or discard them.'
        : !approved ? 'Export is blocked: this workspace has no launch approval that matches its current saved configuration. Approve the current configuration in step 3 first.'
          : '');
  const set = (key: keyof AppStoreBrandDetails) => (e: React.ChangeEvent<HTMLInputElement>) => { const value = e.target.value; setDetails(d => ({ ...d, [key]: value })); };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (editBlocked || !dirty || locked || busy) return;
    setBusy('save'); setReasons(null); setResult(null);
    try {
      const stored = await onSave(details);
      if (stored) setDetails(stored);
    } catch (error) { setReasons({ action: 'save', list: reasonsFrom(error, 'The App Store details could not be saved.') }); }
    finally { setBusy(''); }
  }
  async function exportBrand() {
    if (exportBlocked || locked || busy) return;
    setBusy('export'); setReasons(null); setResult(null);
    try { setResult(await api.exportAppStoreBrand(slug)); }
    catch (error) { setReasons({ action: 'export', list: reasonsFrom(error, 'The brand file could not be exported.') }); }
    finally { setBusy(''); }
  }
  function saveFile(text: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = fileName; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  const download = () => { if (result) saveFile(brandFileText(result), result.fileName); };
  const downloadRecord = () => { if (result) saveFile(exportRecordText(result), exportRecordFileName(result)); };

  return <section className="rounded-xl border bg-card p-5" aria-labelledby="app-store-brand-heading" data-testid="section-app-store-brand">
    <h2 id="app-store-brand-heading" className="text-lg font-semibold">Mac App Store brand file</h2>
    <p className="mt-1 text-sm text-foreground/85">Save the bundle ID, hosted address and assistant name on this workspace. They are part of the approved configuration: saving a change returns the workspace to onboarding and needs a new launch approval. The exported brand file (<code>brands/&lt;id&gt;.json</code>) uses only saved, approved values.</p>
    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
      <li>Launch approval is an administrative record. It is not Apple TestFlight or App Review acceptance.</li>
      <li>Submit the client from the customer’s own Apple developer account.</li>
    </ul>
    <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
      <fieldset disabled={!!editBlocked || !!busy || locked} className="contents" data-testid="fieldset-app-store-details">
        <label className="space-y-1 text-sm">Bundle ID<input data-testid="input-app-store-app-id" className={field + ' font-mono'} value={details.appId} maxLength={200} required onChange={set('appId')} placeholder="Example: com.customer.jacob-client" /></label>
        <label className="space-y-1 text-sm">Assistant name<input data-testid="input-app-store-assistant" className={field} value={details.assistantName} maxLength={30} onChange={set('assistantName')} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Hosted address<input data-testid="input-app-store-hosted-url" className={field + ' font-mono'} value={details.hostedUrl} maxLength={200} required onChange={set('hostedUrl')} placeholder="Example: https://customer.example/guardianposse-grid/" /></label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" data-testid="button-save-app-store-details" disabled={!dirty} className="rounded-lg border px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{busy === 'save' ? 'Saving' : 'Save App Store details'}</button>
          {saved && dirty && <button type="button" className="text-sm underline" data-testid="button-discard-app-store-details" onClick={() => setDetails(saved)}>Discard unsaved changes</button>}
        </div>
      </fieldset>
    </form>
    {exportBlocked && <p className="mt-3 rounded-lg border border-amber-600/30 bg-amber-500/10 p-3 text-sm" role="note" data-testid="text-app-store-brand-blocked">{exportBlocked}</p>}
    <button type="button" onClick={() => void exportBrand()} disabled={!!exportBlocked || !!busy || locked} data-testid="button-export-app-store-brand" className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'export' ? 'Exporting' : 'Export brand file'}</button>
    {reasons && <div role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="error-app-store-brand">
      <p>{reasons.action === 'save' ? 'The App Store details were not saved:' : 'The brand file was not exported:'}</p>
      <ul className="mt-1 list-disc pl-5">{reasons.list.map(reason => <li key={reason}>{reason}</li>)}</ul>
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
