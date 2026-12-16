import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileKey2,
  Lock,
  RefreshCw,
  Send,
  ServerOff,
  ShieldCheck,
} from "lucide-react";
import {
  CuiEnclaveError,
  cuiEnclave,
  getCuiEnclaveBase,
  type CuiDocument,
  type CuiEnclaveStatus,
  type CuiRecipient,
  type CuiTransfer,
} from "@/lib/cui-enclave";

type Snapshot = {
  status: CuiEnclaveStatus | null;
  documents: CuiDocument[];
  recipients: CuiRecipient[];
  transfers: CuiTransfer[];
};

const EMPTY: Snapshot = {
  status: null,
  documents: [],
  recipients: [],
  transfers: [],
};

function errorMessage(error: unknown): string {
  if (error instanceof CuiEnclaveError) return error.message;
  return error instanceof Error ? error.message : "Secure Messaging Enclave request failed.";
}

function useEnclaveSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = Boolean(getCuiEnclaveBase());

  const refresh = useCallback(async () => {
    if (!configured) {
      setError("Set VITE_CUI_ENCLAVE_BASE_URL to the mTLS-protected enclave API.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [status, documents, recipients, transfers] = await Promise.all([
        cuiEnclave.status(),
        cuiEnclave.documents(),
        cuiEnclave.recipients(),
        cuiEnclave.transfers(),
      ]);
      setSnapshot({
        status,
        documents: documents.documents,
        recipients: recipients.recipients.filter(recipient => recipient.active),
        transfers: transfers.transfers,
      });
    } catch (caught) {
      setError(errorMessage(caught));
      setSnapshot(EMPTY);
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void refresh();
    const refreshAfterAuth = () => void refresh();
    window.addEventListener("gp-auth-ready", refreshAfterAuth);
    return () => window.removeEventListener("gp-auth-ready", refreshAfterAuth);
  }, [refresh]);

  return { configured, snapshot, loading, error, refresh };
}

function EnclaveState({
  configured,
  status,
  loading,
  error,
  onRefresh,
}: {
  configured: boolean;
  status: CuiEnclaveStatus | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const connected = Boolean(status?.ok);
  return (
    <div className="flex flex-wrap items-center gap-3 border border-border/50 bg-background/50 px-4 py-3">
      <div className={`flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider ${
        connected ? "text-emerald-400" : "text-amber-400"
      }`}>
        {connected ? <CheckCircle2 className="w-4 h-4" /> : <ServerOff className="w-4 h-4" />}
        {connected
          ? "Enclave connected"
          : configured
            ? "Enclave unavailable"
            : "Enclave endpoint not configured"}
      </div>
      {status && (
        <>
          <span className="text-[10px] font-mono text-muted-foreground">
            {status.crypto.atRest} at rest
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">
            {status.counts.active} active objects
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">
            {status.counts.receipts} receipts
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">
            mTLS {status.transport.clientCertificateVerified ? "verified" : "not verified"}
          </span>
        </>
      )}
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        className="ml-auto inline-flex items-center gap-1.5 border border-border/60 px-2.5 py-1 text-[10px] font-mono text-muted-foreground hover:text-primary hover:border-primary/40 disabled:opacity-50"
      >
        <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
        Refresh
      </button>
      {error && (
        <div className="basis-full flex items-start gap-2 text-xs text-amber-300/80">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

function ReceiptSummary({
  document,
  receiptId,
}: {
  document: CuiDocument;
  receiptId: string;
}) {
  return (
    <div className="border border-emerald-400/30 bg-emerald-400/5 p-4 space-y-2">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-400">
        <ShieldCheck className="w-4 h-4" />
        Enclave custody receipt created
      </div>
      <div className="grid sm:grid-cols-2 gap-2 text-[11px] font-mono">
        <div><span className="text-muted-foreground">Document: </span>{document.id}</div>
        <div><span className="text-muted-foreground">Receipt: </span>{receiptId}</div>
        <div><span className="text-muted-foreground">Lifecycle: </span>{document.lifecycle}</div>
        <div><span className="text-muted-foreground">Policy: </span>{document.policyVersion}</div>
        <div className="sm:col-span-2 break-all">
          <span className="text-muted-foreground">Ciphertext SHA-256: </span>
          <span className="text-primary">{document.ciphertextSha256}</span>
        </div>
      </div>
      <p className="text-[10px] text-muted-foreground">
        The CRM received metadata only. Plaintext retrieval is not exposed by this control plane.
      </p>
    </div>
  );
}

export function SalesEnclaveIntake() {
  const { configured, snapshot, loading, error, refresh } = useEnclaveSnapshot();
  const [note, setNote] = useState("");
  const [purpose, setPurpose] = useState("CRM sales intelligence intake");
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{ document: CuiDocument; receiptId: string } | null>(null);
  const transportVerified = snapshot.status?.ok === true
    && snapshot.status.transport.clientCertificateVerified === true;

  const recent = useMemo(
    () => snapshot.documents
      .filter(document => document.filename.startsWith("crm-sales-note-"))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 5),
    [snapshot.documents],
  );

  async function store() {
    if (!note.trim() || !purpose.trim() || saving) return;
    setSaving(true);
    setSubmitError(null);
    setResult(null);
    try {
      const created = await cuiEnclave.storeText({
        filename: `crm-sales-note-${new Date().toISOString().replace(/[:.]/g, "-")}.txt`,
        text: note.trim(),
        purpose: purpose.trim(),
      });
      setResult({ document: created.document, receiptId: created.receipt.id });
      setNote("");
      await refresh();
    } catch (caught) {
      setSubmitError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-primary/30 bg-primary/5 p-6 md:p-8 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-primary">
            <Lock className="w-4 h-4" />
            Live Secure Messaging Enclave Intake
          </div>
          <h3 className="text-xl font-bold mt-2">Store a sales note inside the CUI boundary</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            The browser submits directly to the configured mTLS enclave. The CRM keeps only document,
            lifecycle, digest, and receipt metadata.
          </p>
        </div>
        <FileKey2 className="w-7 h-7 text-primary shrink-0" />
      </div>

      <EnclaveState
        configured={configured}
        status={snapshot.status}
        loading={loading}
        error={error}
        onRefresh={() => void refresh()}
      />

      <div className="grid md:grid-cols-[1fr_240px] gap-4">
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
            Sales note / CUI payload
          </label>
          <textarea
            value={note}
            onChange={event => setNote(event.target.value)}
            rows={5}
            maxLength={50_000}
            placeholder="Enter the controlled sales note to place into enclave custody."
            className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:border-primary/60 resize-none"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
            Authorized purpose
          </label>
          <textarea
            value={purpose}
            onChange={event => setPurpose(event.target.value)}
            rows={5}
            maxLength={240}
            className="w-full rounded-lg border border-border bg-background px-3 py-3 text-sm focus:outline-none focus:border-primary/60 resize-none"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => void store()}
        disabled={!configured || !transportVerified || !note.trim() || purpose.trim().length < 3 || saving}
        className="inline-flex items-center gap-2 rounded-lg bg-primary text-black text-sm font-bold px-5 py-2.5 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
        {saving ? "Encrypting in enclave…" : "Store in Secure Enclave"}
      </button>
      {configured && snapshot.status && !transportVerified && (
        <p className="text-xs text-amber-300/80">
          Storage remains disabled until the enclave reports a healthy connection and verified mTLS client certificate.
        </p>
      )}

      {submitError && (
        <div className="flex items-start gap-2 border border-red-400/30 bg-red-400/5 p-3 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {submitError}
        </div>
      )}
      {result && <ReceiptSummary document={result.document} receiptId={result.receiptId} />}

      {recent.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            Recent enclave-held sales notes
          </div>
          {recent.map(document => (
            <div key={document.id} className="grid grid-cols-[1fr_auto] gap-3 border border-border/40 bg-background/30 px-3 py-2 text-[11px] font-mono">
              <div className="min-w-0">
                <div className="truncate text-foreground">{document.filename}</div>
                <div className="truncate text-muted-foreground">{document.id}</div>
              </div>
              <span className="text-primary uppercase">{document.lifecycle}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function SecureMessageEnclave() {
  const { configured, snapshot, loading, error, refresh } = useEnclaveSnapshot();
  const [message, setMessage] = useState("");
  const [subject, setSubject] = useState("");
  const [channel, setChannel] = useState("Sales");
  const [purpose, setPurpose] = useState("Authorized CUI business communication");
  const [storing, setStoring] = useState(false);
  const [transfering, setTransfering] = useState(false);
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [selectedRecipientId, setSelectedRecipientId] = useState("");
  const [transferPurpose, setTransferPurpose] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [result, setResult] = useState<{ document: CuiDocument; receiptId: string } | null>(null);
  const [lifecycleBusyId, setLifecycleBusyId] = useState<string | null>(null);
  const [reviewRationale, setReviewRationale] = useState(
    "Reviewed for authorized CUI transfer; content and recipient purpose are appropriate.",
  );
  const transportVerified = snapshot.status?.ok === true
    && snapshot.status.transport.clientCertificateVerified === true;

  const sealedDocuments = useMemo(
    () => snapshot.documents.filter(document => document.lifecycle === "sealed"),
    [snapshot.documents],
  );

  useEffect(() => {
    if (!selectedDocumentId && sealedDocuments[0]) setSelectedDocumentId(sealedDocuments[0].id);
    if (!selectedRecipientId && snapshot.recipients[0]) setSelectedRecipientId(snapshot.recipients[0].id);
  }, [sealedDocuments, selectedDocumentId, selectedRecipientId, snapshot.recipients]);

  useEffect(() => {
    const recipient = snapshot.recipients.find(item => item.id === selectedRecipientId);
    if (!recipient) {
      setTransferPurpose("");
      return;
    }
    if (!recipient.allowedPurposes.includes(transferPurpose)) {
      setTransferPurpose(recipient.allowedPurposes[0] ?? "");
    }
  }, [selectedRecipientId, snapshot.recipients, transferPurpose]);

  async function storeMessage() {
    if (!message.trim() || !subject.trim() || !purpose.trim() || storing) return;
    setStoring(true);
    setActionError(null);
    setResult(null);
    try {
      const body = [
        `CUI//SP-PROPIN`,
        `Subject: ${subject.trim()}`,
        `Channel: ${channel}`,
        "",
        message.trim(),
      ].join("\n");
      const created = await cuiEnclave.storeText({
        filename: `secure-message-${new Date().toISOString().replace(/[:.]/g, "-")}.txt`,
        text: body,
        purpose: purpose.trim(),
      });
      setResult({ document: created.document, receiptId: created.receipt.id });
      setMessage("");
      setSubject("");
      await refresh();
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setStoring(false);
    }
  }

  async function queueTransfer() {
    if (!selectedDocumentId || !selectedRecipientId || transfering) return;
    setTransfering(true);
    setActionError(null);
    try {
      await cuiEnclave.queueTransfer({
        documentId: selectedDocumentId,
        recipientId: selectedRecipientId,
        purpose: transferPurpose,
      });
      setSelectedDocumentId("");
      await refresh();
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setTransfering(false);
    }
  }

  function nextAction(document: CuiDocument): string | null {
    if (document.lifecycle === "classified") return "Approve local analysis";
    if (document.lifecycle === "approved_for_analysis") return "Run local mapping";
    if (document.lifecycle === "mapped" && document.mapping?.reviewState === "pending") {
      return "Accept independent review";
    }
    if (document.lifecycle === "mapped" && document.mapping?.reviewState === "accepted") {
      return "Seal for transfer";
    }
    return null;
  }

  async function advanceLifecycle(document: CuiDocument) {
    const action = nextAction(document);
    if (!action || lifecycleBusyId) return;
    setLifecycleBusyId(document.id);
    setActionError(null);
    try {
      if (document.lifecycle === "classified") {
        await cuiEnclave.approveAnalysis(document.id);
      } else if (document.lifecycle === "approved_for_analysis") {
        await cuiEnclave.mapDocument(document.id);
      } else if (document.lifecycle === "mapped" && document.mapping?.reviewState === "pending") {
        if (reviewRationale.trim().length < 5) {
          throw new Error("Independent review rationale must be at least five characters.");
        }
        await cuiEnclave.reviewDocument({
          documentId: document.id,
          decision: "accepted",
          rationale: reviewRationale.trim(),
        });
      } else if (document.lifecycle === "mapped" && document.mapping?.reviewState === "accepted") {
        await cuiEnclave.sealDocument(document.id);
      }
      await refresh();
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setLifecycleBusyId(null);
    }
  }

  return (
    <section className="border border-primary/30 bg-primary/5 p-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-primary">
            <Lock className="w-4 h-4" />
            Live CUI Send and Storage
          </div>
          <h2 className="text-xl font-bold mt-2">Secure Messaging Enclave</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Store new controlled messages, then queue independently reviewed and sealed objects for
            registered recipients. Delivery remains pending until the recipient retrieves and acknowledges
            the encrypted envelope with its mTLS identity.
          </p>
        </div>
        <ShieldCheck className="w-7 h-7 text-primary shrink-0" />
      </div>

      <EnclaveState
        configured={configured}
        status={snapshot.status}
        loading={loading}
        error={error}
        onRefresh={() => void refresh()}
      />

      <div className="grid xl:grid-cols-2 gap-5">
        <div className="border border-border/50 bg-background/40 p-4 space-y-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            1 · Place message into enclave custody
          </div>
          <div className="grid sm:grid-cols-[1fr_150px] gap-3">
            <input
              value={subject}
              onChange={event => setSubject(event.target.value)}
              maxLength={160}
              placeholder="Subject"
              className="bg-background border border-border px-3 py-2 text-sm focus:outline-none focus:border-primary/60"
            />
            <select
              value={channel}
              onChange={event => setChannel(event.target.value)}
              className="bg-background border border-border px-3 py-2 text-sm focus:outline-none focus:border-primary/60"
            >
              {["Sales", "Meetings", "CRM Sync", "Recruiting", "Compliance"].map(value => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <textarea
            value={message}
            onChange={event => setMessage(event.target.value)}
            rows={5}
            maxLength={50_000}
            placeholder="Enter the controlled message. Plaintext is not written to CRM storage."
            className="w-full bg-background border border-border px-3 py-2 text-sm focus:outline-none focus:border-primary/60 resize-none"
          />
          <textarea
            value={purpose}
            onChange={event => setPurpose(event.target.value)}
            rows={2}
            maxLength={240}
            aria-label="Authorized purpose"
            className="w-full bg-background border border-border px-3 py-2 text-xs focus:outline-none focus:border-primary/60 resize-none"
          />
          <button
            type="button"
            onClick={() => void storeMessage()}
            disabled={!configured || !transportVerified || !subject.trim() || !message.trim() || purpose.trim().length < 3 || storing}
            className="inline-flex items-center gap-2 bg-primary text-black px-4 py-2 text-xs font-bold font-mono uppercase tracking-wider disabled:opacity-40"
          >
            {storing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            {storing ? "Encrypting…" : "Store controlled message"}
          </button>
        </div>

        <div className="border border-border/50 bg-background/40 p-4 space-y-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            2 · Queue a sealed object for encrypted transfer
          </div>
          <select
            value={selectedDocumentId}
            onChange={event => setSelectedDocumentId(event.target.value)}
            className="w-full bg-background border border-border px-3 py-2 text-xs font-mono focus:outline-none focus:border-primary/60"
          >
            <option value="">Select a reviewed and sealed document</option>
            {sealedDocuments.map(document => (
              <option key={document.id} value={document.id}>
                {document.filename} · {document.id.slice(0, 8)}
              </option>
            ))}
          </select>
          <select
            value={selectedRecipientId}
            onChange={event => setSelectedRecipientId(event.target.value)}
            className="w-full bg-background border border-border px-3 py-2 text-xs font-mono focus:outline-none focus:border-primary/60"
          >
            <option value="">Select a registered recipient</option>
            {snapshot.recipients.map(recipient => (
              <option key={recipient.id} value={recipient.id}>
                {recipient.displayName} · {recipient.principalEmail}
              </option>
            ))}
          </select>
          <select
            value={transferPurpose}
            onChange={event => setTransferPurpose(event.target.value)}
            disabled={!selectedRecipientId}
            aria-label="Authorized transfer purpose"
            className="w-full bg-background border border-border px-3 py-2 text-xs font-mono focus:outline-none focus:border-primary/60 disabled:opacity-50"
          >
            <option value="">Select an authorized purpose</option>
            {(snapshot.recipients.find(recipient => recipient.id === selectedRecipientId)?.allowedPurposes ?? [])
              .map(allowedPurpose => <option key={allowedPurpose} value={allowedPurpose}>{allowedPurpose}</option>)}
          </select>
          <button
            type="button"
            onClick={() => void queueTransfer()}
            disabled={!transportVerified || !selectedDocumentId || !selectedRecipientId || !transferPurpose || transfering}
            className="inline-flex items-center gap-2 border border-primary/50 text-primary px-4 py-2 text-xs font-bold font-mono uppercase tracking-wider disabled:opacity-40"
          >
            {transfering ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {transfering ? "Creating envelope…" : "Queue encrypted transfer"}
          </button>
          {sealedDocuments.length === 0 && (
            <p className="text-[11px] text-amber-300/80">
              No sealed documents are available. New intake remains classified until the enclave's
              analysis approval, independent review, and sealing workflow is complete.
            </p>
          )}
          {snapshot.recipients.length === 0 && (
            <p className="text-[11px] text-amber-300/80">
              No active recipient is registered for this tenant. Recipient certificate and encryption-key
              registration is an enclave-admin action.
            </p>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 border border-red-400/30 bg-red-400/5 p-3 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {actionError}
        </div>
      )}
      {result && <ReceiptSummary document={result.document} receiptId={result.receiptId} />}

      {snapshot.documents.length > 0 && (
        <div className="border border-border/50 bg-background/40 p-4 space-y-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Governed lifecycle queue
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Analysis is local-only and non-certifying. The user who approved analysis cannot perform
              the independent review; the enclave enforces that separation server-side.
            </p>
          </div>
          <textarea
            value={reviewRationale}
            onChange={event => setReviewRationale(event.target.value)}
            rows={2}
            maxLength={500}
            aria-label="Independent review rationale"
            className="w-full bg-background border border-border px-3 py-2 text-xs focus:outline-none focus:border-primary/60 resize-none"
          />
          <div className="space-y-2">
            {snapshot.documents
              .slice()
              .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
              .slice(0, 12)
              .map(document => {
                const action = nextAction(document);
                return (
                  <div
                    key={document.id}
                    className="grid md:grid-cols-[1fr_auto_auto] gap-3 items-center border border-border/40 bg-background/30 px-3 py-2 text-[11px] font-mono"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-foreground">{document.filename}</div>
                      <div className="truncate text-muted-foreground">{document.id}</div>
                    </div>
                    <span className="text-primary uppercase">{document.lifecycle}</span>
                    {action ? (
                      <button
                        type="button"
                        onClick={() => void advanceLifecycle(document)}
                        disabled={!transportVerified || Boolean(lifecycleBusyId)}
                        className="inline-flex items-center justify-center gap-1.5 border border-primary/40 px-3 py-1.5 text-primary hover:bg-primary/10 disabled:opacity-40"
                      >
                        {lifecycleBusyId === document.id && <RefreshCw className="w-3 h-3 animate-spin" />}
                        {action}
                      </button>
                    ) : (
                      <span className="text-muted-foreground text-right">
                        {document.lifecycle === "sealed" ? "Ready to transfer" : "No operator action"}
                      </span>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {snapshot.transfers.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            Enclave transfer ledger
          </div>
          {snapshot.transfers
            .slice()
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, 8)
            .map(transfer => (
              <div key={transfer.id} className="grid md:grid-cols-[1fr_auto_auto] gap-3 border border-border/40 bg-background/30 px-3 py-2 text-[11px] font-mono">
                <div className="min-w-0">
                  <div className="truncate text-foreground">
                    {transfer.recipient?.displayName ?? transfer.recipientId}
                  </div>
                  <div className="truncate text-muted-foreground">{transfer.id}</div>
                </div>
                <span className="text-primary uppercase">{transfer.lifecycle}</span>
                <span className="text-muted-foreground">{new Date(transfer.createdAt).toLocaleString()}</span>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}