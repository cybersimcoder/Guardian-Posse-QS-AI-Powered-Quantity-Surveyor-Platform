import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";

type Owner = { ownerId: string; activeNodes: number };
type Binding = { campaignId: string; ownerId: string; boundBy: string; createdAt: string };
type PanelError = { kind: "restricted" | "unknown" | "malformed"; message: string };

const CAMPAIGN_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;

function getPlatformToken(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem("gp_token");
  } catch {
    return null;
  }
}

function headers(token: string | null): Record<string, string> {
  return {
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function parseOwners(value: unknown): Owner[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_owners");
  const response = value as Record<string, unknown>;
  if (response.ok !== true || !Array.isArray(response.owners)) throw new Error("invalid_owners");
  return response.owners.map(entry => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("invalid_owner");
    const row = entry as Record<string, unknown>;
    if (typeof row.ownerId !== "string" || !row.ownerId.trim() || row.ownerId.length > 256 ||
        /[\u0000-\u001f]/.test(row.ownerId) ||
        typeof row.activeNodes !== "number" || !Number.isSafeInteger(row.activeNodes) || row.activeNodes < 0) {
      throw new Error("invalid_owner");
    }
    return { ownerId: row.ownerId, activeNodes: row.activeNodes };
  });
}

function parseBindings(value: unknown): Binding[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_bindings");
  const response = value as Record<string, unknown>;
  if (response.ok !== true || !Array.isArray(response.bindings)) throw new Error("invalid_bindings");
  return response.bindings.map(entry => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("invalid_binding");
    const row = entry as Record<string, unknown>;
    if (typeof row.campaignId !== "string" || !CAMPAIGN_ID.test(row.campaignId) ||
        typeof row.ownerId !== "string" || !row.ownerId.trim() || row.ownerId.length > 256 ||
        typeof row.boundBy !== "string" || !row.boundBy.trim() ||
        typeof row.createdAt !== "string" || !Number.isFinite(Date.parse(row.createdAt)) ||
        row.immutable !== true) {
      throw new Error("invalid_binding");
    }
    return {
      campaignId: row.campaignId,
      ownerId: row.ownerId,
      boundBy: row.boundBy,
      createdAt: row.createdAt,
    };
  });
}

export default function Pi2CampaignOwnerBindingsPanel({ apiBase }: { apiBase: string }) {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<PanelError | null>(null);
  const [campaignId, setCampaignId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [pendingBinding, setPendingBinding] = useState<{ campaignId: string; ownerId: string } | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  const postRequest = useRef<AbortController | null>(null);
  const adminToken = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setOwners([]);
    setBindings([]);
    setReady(false);
    setLoading(true);
    setError(null);
    setResultMessage(null);
    try {
      const token = getPlatformToken();
      const options: RequestInit = {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: headers(token),
        signal: controller.signal,
      };
      const [ownersResponse, bindingsResponse] = await Promise.all([
        fetch(`${apiBase}/api/telemetry/pi2/campaign-bindings/owners`, options),
        fetch(`${apiBase}/api/telemetry/pi2/campaign-bindings`, options),
      ]);
      const denied = ownersResponse.status === 401 || ownersResponse.status === 403 ||
        bindingsResponse.status === 401 || bindingsResponse.status === 403;
      if (denied) {
        setError({
          kind: "restricted",
          message: "GP platform superadmin access is required for campaign-owner admission.",
        });
        return;
      }
      if (!ownersResponse.ok || !bindingsResponse.ok) {
        const status = !ownersResponse.ok ? ownersResponse.status : bindingsResponse.status;
        setError({
          kind: "unknown",
          message: `Campaign-owner admission data is unavailable (HTTP ${status}); binding state is unknown.`,
        });
        return;
      }
      try {
        const [ownerRows, bindingRows] = await Promise.all([
          ownersResponse.json() as Promise<unknown>,
          bindingsResponse.json() as Promise<unknown>,
        ]);
        setOwners(parseOwners(ownerRows));
        setBindings(parseBindings(bindingRows));
        setReady(true);
      } catch {
        setError({
          kind: "malformed",
          message: "Campaign-owner admission response is malformed; binding state is unknown.",
        });
      }
    } catch {
      if (controller.signal.aborted) return;
      setError({
        kind: "unknown",
        message: "Campaign-owner admission data could not be reached; binding state is unknown.",
      });
    } finally {
      if (listRequest.current === controller) listRequest.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    adminToken.current = getPlatformToken();
    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    const watchAdminToken = window.setInterval(() => {
      const currentToken = getPlatformToken();
      if (currentToken === adminToken.current) return;
      adminToken.current = currentToken;
      listRequest.current?.abort();
      postRequest.current?.abort();
      setOwners([]);
      setBindings([]);
      setReady(false);
      setPendingBinding(null);
      setPosting(false);
      setError(null);
      void refresh();
    }, 5_000);
    const clearOnAuthChange = () => {
      adminToken.current = getPlatformToken();
      listRequest.current?.abort();
      postRequest.current?.abort();
      setOwners([]);
      setBindings([]);
      setReady(false);
      setPendingBinding(null);
      setPosting(false);
      setError(null);
      void refresh();
    };
    window.addEventListener("storage", clearOnAuthChange);
    return () => {
      listRequest.current?.abort();
      postRequest.current?.abort();
      window.clearInterval(interval);
      window.clearInterval(watchAdminToken);
      window.removeEventListener("storage", clearOnAuthChange);
    };
  }, [refresh]);

  const submitBinding = async () => {
    if (!pendingBinding) return;
    const requested = pendingBinding;
    setPendingBinding(null);
    setPosting(true);
    setResultMessage(null);
    const controller = new AbortController();
    postRequest.current = controller;
    try {
      const response = await fetch(`${apiBase}/api/telemetry/pi2/campaign-bindings`, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { ...headers(getPlatformToken()), "Content-Type": "application/json" },
        body: JSON.stringify(requested),
        signal: controller.signal,
      });
      if (response.status === 401 || response.status === 403) {
        setOwners([]);
        setBindings([]);
        setReady(false);
        setError({
          kind: "restricted",
          message: "GP platform superadmin access is required for campaign-owner admission.",
        });
        return;
      }
      if (response.status === 409) {
        setResultMessage("Conflict: this campaign is already bound or has a conflicting immutable binding. No binding was changed.");
        return;
      }
      if (!response.ok) {
        setOwners([]);
        setBindings([]);
        setReady(false);
        setError({
          kind: "unknown",
          message: `Campaign-owner binding could not be confirmed (HTTP ${response.status}); binding state is unknown. Refresh before retrying.`,
        });
        return;
      }
      const body = await response.json() as unknown;
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          (body as Record<string, unknown>).ok !== true ||
          (body as Record<string, unknown>).campaignId !== requested.campaignId ||
          (body as Record<string, unknown>).ownerId !== requested.ownerId ||
          (body as Record<string, unknown>).immutable !== true) {
        setOwners([]);
        setBindings([]);
        setReady(false);
        setError({ kind: "malformed", message: "Binding response could not be verified; binding state is unknown." });
        return;
      }
      await refresh();
      setResultMessage("Campaign bound to the selected fleet owner. The binding is immutable and cannot be unbound.");
    } catch {
      if (controller.signal.aborted) return;
      setOwners([]);
      setBindings([]);
      setReady(false);
      setError({
        kind: "unknown",
        message: "Campaign-owner binding outcome is unknown. Refresh before retrying.",
      });
    } finally {
      if (postRequest.current === controller) postRequest.current = null;
      if (!controller.signal.aborted) setPosting(false);
    }
  };

  const normalizedCampaignId = campaignId.trim();
  const canRequestBinding = ready && !posting && CAMPAIGN_ID.test(normalizedCampaignId) &&
    Boolean(ownerId) && owners.some(owner => owner.ownerId === ownerId) &&
    !bindings.some(binding => binding.campaignId === normalizedCampaignId);

  return (
    <section
      className="rounded-xl border border-border bg-card/40 p-4"
      data-testid="pi2-campaign-owner-bindings"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold tracking-wide">Pi2 campaign-to-owner admission</h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            GP-superadmin-only controls. A binding admits signed evidence for an approved passive campaign under its fleet owner; it does not approve or authorize a campaign.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading || posting}
          aria-label="Refresh campaign-owner admission"
          className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {loading && <p className="mt-3 text-xs text-muted-foreground">Checking superadmin admission access…</p>}
      {!loading && error && (
        <div
          className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300"
          role="status"
          data-testid={`pi2-binding-${error.kind}`}
        >
          {error.kind === "restricted" ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{error.message}</span>
        </div>
      )}
      {resultMessage && (
        <p
          className="mt-3 rounded-lg border border-border/50 bg-background/40 p-3 text-xs text-muted-foreground"
          role="status"
          data-testid="pi2-binding-result"
        >
          {resultMessage}
        </p>
      )}

      {!loading && ready && !error && (
        <>
          <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
            Only use a campaign already approved, authorization-confirmed, and in passive mode. This panel does not read the tenant Pentest campaign list, approve, or self-authorize campaigns. Bindings are immutable and cannot be unbound.
          </div>

          <form
            className="mt-3 grid gap-3 rounded-lg border border-border/50 bg-background/30 p-3 sm:grid-cols-[1fr_1fr_auto]"
            data-testid="pi2-binding-form"
            onSubmit={event => {
              event.preventDefault();
              if (canRequestBinding) {
                setPendingBinding({ campaignId: normalizedCampaignId, ownerId });
              }
            }}
          >
            <label className="space-y-1 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              Approved passive campaign ID
              <input
                value={campaignId}
                onChange={event => setCampaignId(event.target.value)}
                placeholder="Enter the approved campaign ID"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-xs font-sans normal-case tracking-normal text-foreground focus:border-primary focus:outline-none"
                data-testid="pi2-binding-campaign-id"
              />
            </label>
            <label className="space-y-1 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
              Registered fleet owner
              <select
                value={ownerId}
                onChange={event => setOwnerId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-xs font-sans normal-case tracking-normal text-foreground focus:border-primary focus:outline-none"
                data-testid="pi2-binding-owner"
              >
                <option value="">Select owner…</option>
                {owners.map(owner => (
                  <option key={owner.ownerId} value={owner.ownerId}>
                    {owner.ownerId} ({owner.activeNodes} active node{owner.activeNodes === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={!canRequestBinding}
              className="self-end rounded-lg bg-primary px-3 py-2 text-xs font-mono text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="pi2-binding-review"
            >
              Review binding
            </button>
          </form>

          {bindings.length === 0 ? (
            <p className="mt-3 rounded-lg border border-border/50 bg-background/40 p-3 text-xs text-muted-foreground" data-testid="pi2-bindings-empty">
              No campaign-owner bindings are registered.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs" data-testid="pi2-binding-list">
                <thead>
                  <tr className="border-b border-border/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-2 py-2">Campaign</th>
                    <th className="px-2 py-2">Fleet owner</th>
                    <th className="px-2 py-2">Bound by</th>
                    <th className="px-2 py-2">Created</th>
                    <th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bindings.map(binding => (
                    <tr key={binding.campaignId} className="border-b border-border/30">
                      <td className="break-all px-2 py-2 font-mono">{binding.campaignId}</td>
                      <td className="break-all px-2 py-2 font-mono">{binding.ownerId}</td>
                      <td className="break-all px-2 py-2">{binding.boundBy}</td>
                      <td className="whitespace-nowrap px-2 py-2">{new Date(binding.createdAt).toLocaleString()}</td>
                      <td className="px-2 py-2 text-amber-300">Immutable</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {pendingBinding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="pi2-binding-confirmation-backdrop">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pi2-binding-confirm-title"
            className="w-full max-w-lg rounded-xl border border-amber-500/30 bg-background p-5 shadow-2xl"
            data-testid="pi2-binding-confirmation"
          >
            <h3 id="pi2-binding-confirm-title" className="text-sm font-bold">Confirm immutable campaign binding</h3>
            <p className="mt-3 break-all text-xs text-muted-foreground">
              Bind campaign <code className="text-foreground">{pendingBinding.campaignId}</code> to fleet owner{" "}
              <code className="text-foreground">{pendingBinding.ownerId}</code>?
            </p>
            <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-300">
              This binding is permanent and cannot be unbound or transferred. Proceed only if this campaign is already approved, authorization-confirmed, and passive. This action cannot approve it.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingBinding(null)}
                className="rounded-lg border border-border/60 px-3 py-2 text-xs font-mono hover:bg-muted/40"
                data-testid="pi2-binding-cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitBinding()}
                disabled={posting}
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-mono text-white hover:bg-red-500 disabled:opacity-50"
                data-testid="pi2-binding-confirm"
              >
                Confirm immutable binding
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}