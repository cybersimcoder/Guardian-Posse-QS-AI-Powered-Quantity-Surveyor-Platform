import { useCallback, useEffect, useRef, useState } from "react";
import {
  getPlatformSecureCommsEnrollments, preparePlatformSecureCommsAdmins,
  getWorkspaceSecureCommsEnrollments, prepareWorkspaceSecureCommsAdmins,
  type SecureCommsEnrollmentList,
} from "@workspace/api-client-react";
import { getSecureCommsCloudToken } from "@/lib/secure-comms-auth";

const validSlug = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value);
export function SecureCommsEnrollment() {
  const initialWorkspace = new URLSearchParams(window.location.search).get("workspace");
  const [scope, setScope] = useState<"platform" | "workspace">(initialWorkspace !== null ? "workspace" : "platform");
  const [workspace, setWorkspace] = useState(initialWorkspace ?? "");
  const [data, setData] = useState<SecureCommsEnrollmentList | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const valid = scope === "platform" || validSlug(workspace);
  const load = useCallback(async (prepare = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (scope === "workspace" && !validSlug(workspace)) { setData(null); setError("Enter a valid workspace slug."); setBusy(false); return; }
    setBusy(true); setError(""); setNote(""); setData(null);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const aborted = new Promise<never>((_resolve, reject) => {
        controller.signal.addEventListener("abort", () => reject(Error("Enrollment identity request cancelled.")), { once: true });
      });
      const token = await Promise.race([getSecureCommsCloudToken(), aborted]);
      if (controller.signal.aborted || request.current !== controller) return;
      if (!token) throw Error("Verified CRM sign-in is required. No enrollment is inferred.");
      const options = { signal: controller.signal, credentials: "include" as const,
        headers: { Authorization: `Bearer ${token}` } };
      const result = scope === "platform"
        ? await (prepare ? preparePlatformSecureCommsAdmins(options) : getPlatformSecureCommsEnrollments(options))
        : await (prepare ? prepareWorkspaceSecureCommsAdmins(workspace, options) : getWorkspaceSecureCommsEnrollments(workspace, options));
      if (controller.signal.aborted || request.current !== controller) return;
      if (result.scope !== scope || result.workspaceSlug !== (scope === "workspace" ? workspace : null) ||
          result.activation !== "requires_verified_enclave_enrollment" || !Array.isArray(result.enrollments) ||
          result.enrollments.some(row => row.status !== "pending_identity_and_credentials" || typeof row.sourceEligible !== "boolean" ||
            typeof row.id !== "string" || typeof row.email !== "string")) {
        throw Error("Enrollment response did not match this workspace and pending-only contract.");
      }
      setData(result);
      if (prepare) setNote(`${result.preparedCount} new pending enrollment(s) prepared. No account, certificate, key or CUI access was created.`);
    } catch (cause) {
      if (request.current !== controller) return;
      setData(null);
      setError(controller.signal.aborted
        ? prepare ? "Preparation outcome unknown after timeout. Refresh before retrying; requests are idempotent."
          : "Enrollment source timed out. No retained status is shown."
        : cause instanceof Error ? cause.message : "Enrollment source unavailable.");
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) setBusy(false);
    }
  }, [scope, workspace]);
  useEffect(() => {
    void load();
    return () => { request.current?.abort(); request.current = null; };
  }, [load]);

  return <section aria-labelledby="secure-comms-enrollment-title" className="space-y-4 border border-primary/30 bg-primary/5 p-6">
    <h2 id="secure-comms-enrollment-title" className="text-xl font-bold">Admin secure-comms enrollment</h2>
    <p className="text-sm text-muted-foreground">Prepare existing admins as pending participants. Platform and customer-workspace registrations remain separate.
      This directory is metadata only; CUI messages still go directly to the dedicated mTLS enclave.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Registration scope
        <select aria-label="Registration scope" value={scope} disabled={busy} onChange={event => { setData(null); setNote(""); setError(""); setScope(event.target.value as "platform" | "workspace"); }}
          className="mt-1 block border border-border bg-background p-2">
          <option value="platform">Platform admins</option><option value="workspace">White Label workspace admins</option>
        </select>
      </label>
      {scope === "workspace" && <label className="text-sm">Workspace slug
        <input aria-label="Workspace slug" value={workspace} disabled={busy} maxLength={63}
          onChange={event => { setData(null); setNote(""); setError(""); setWorkspace(event.target.value); }} className="mt-1 block border border-border bg-background p-2" />
      </label>}
      <button type="button" disabled={busy || !valid} onClick={() => void load(true)}
        className="border border-primary/40 px-3 py-2 text-sm text-primary disabled:opacity-50">Prepare current admins</button>
      <button type="button" disabled={busy || !valid} onClick={() => void load()}
        className="border border-border px-3 py-2 text-sm disabled:opacity-50">Refresh enrollment</button>
    </div>
    {busy && <p role="status" className="text-sm">Reading authorized enrollment records…</p>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    {note && <p role="status" className="text-sm text-primary">{note}</p>}
    {data && <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Scope: {data.scope === "platform" ? "Platform only" : data.workspaceSlug}. Pending invitations, disabled users and non-admin workspace members are not enrolled.</p>
      {data.enrollments.length ? data.enrollments.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 border border-border p-3 text-sm">
        <span className="break-all">{row.email}</span>
        <span>{row.sourceEligible ? "Pending identity, certificate and key enrollment" : "Source role no longer eligible — no access"}</span>
      </div>) : <p className="text-sm text-muted-foreground">No pending registrations in this scope. Prepare current admins to create them.</p>}
    </div>}
    <p className="text-xs text-muted-foreground">CUI admission still requires independently verified identity, an approved organizational-CA client certificate,
      the recipient encryption key, allowed purposes and enclave approval. This list is not the active recipient registry and cannot send messages or grant permissions.</p>
  </section>;
}
