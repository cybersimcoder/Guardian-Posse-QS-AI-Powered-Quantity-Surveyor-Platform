import { useCallback, useEffect, useRef, useState } from "react";
import { checkObserverBindingPreflight, type ObserverBindingPreflight } from "@workspace/api-client-react";
import { LOCAL_HUB_MODE } from "../lib/api";

interface Props {
  getToken: () => Promise<string | null>;
  enabled: boolean;
  ownerSubject: string | null;
}

const NODE_RE = /^[A-Za-z0-9._:-]{2,128}$/;
const SPKI_RE = /^[a-f0-9]{64}$/;

type Phase = "idle" | "loading" | "success" | "denied" | "error";

const SOURCE_COPY: Record<string, string> = {
  OWNER_SCOPED_METADATA_MATCH: "Metadata match for this owner. This is not ownership, possession or activation.",
  NOT_OWNED_OR_UNAVAILABLE: "No owner-scoped key metadata found for this node, or it is unavailable.",
  AMBIGUOUS_ACTIVE_KEYS: "More than one active key is recorded. The match is ambiguous.",
  PIN_MISMATCH: "The recorded key does not match the fingerprint you entered.",
  INVALID_KEY_METADATA: "The recorded key metadata is invalid.",
};

export function ObserverBindingPreflightPanel({ getToken, enabled, ownerSubject }: Props) {
  const [nodeId, setNodeId] = useState("");
  const [spki, setSpki] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<ObserverBindingPreflight | null>(null);
  const [resultOwner, setResultOwner] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const gen = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef({ ownerSubject, enabled });
  contextRef.current = { ownerSubject, enabled };

  const cancel = useCallback(() => {
    gen.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setResult(null);
    setResultOwner(null);
  }, []);

  useEffect(() => {
    cancel();
    setNodeId("");
    setSpki("");
    setTouched(false);
  }, [ownerSubject, enabled, cancel]);
  useEffect(() => () => { gen.current += 1; abortRef.current?.abort(); }, []);

  const nodeValid = NODE_RE.test(nodeId);
  const spkiValid = SPKI_RE.test(spki);
  const canRun = enabled && !!ownerSubject && !LOCAL_HUB_MODE && phase !== "loading";

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (LOCAL_HUB_MODE || !canRun || !nodeValid || !spkiValid) return;
    const my = ++gen.current;
    const requestOwner = ownerSubject;
    const current = () => my === gen.current && contextRef.current.enabled &&
      contextRef.current.ownerSubject === requestOwner;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setResult(null);
    setPhase("loading");
    try {
      const token = await getToken();
      if (!current()) return;
      if (!token) { setPhase("denied"); return; }
      const out = await checkObserverBindingPreflight(
        { sourceNodeId: nodeId, expectedSpkiSha256: spki },
        { headers: { Authorization: `Bearer ${token}` }, credentials: "include", signal: ac.signal },
      );
      if (!current()) return;
      setResult(out);
      setResultOwner(requestOwner);
      setPhase("success");
    } catch (err) {
      if (!current()) return;
      const status = (err as { status?: number } | null)?.status;
      setPhase(status === 401 || status === 403 ? "denied" : "error");
    }
  }

  return (
    <section data-testid="observer-binding-preflight" aria-labelledby="obp-title" className="rounded-2xl border border-border/30 bg-muted/10 p-5">
      <h2 id="obp-title" className="text-base font-bold">Observer binding preflight</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Live, authenticated, read-only lookup of public key metadata. Unsigned, point-in-time. It is not a fixture demo, not receipt verification, not legal ownership and not an activated collector. No enrollment, capture changes, receipt acquisition or persistent result storage.
      </p>

      {LOCAL_HUB_MODE ? (
        <p role="alert" data-testid="obp-local-hub" className="mt-3 rounded-lg border border-amber-400/30 p-3 text-xs">
          Local Hub mode: cloud preflight is refused. Local sessions are never used for this check.
        </p>
      ) : (
        <form onSubmit={run} className="mt-4 flex flex-col gap-3" noValidate>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Source node ID
            <input aria-label="Source node ID" aria-invalid={touched && !nodeValid} value={nodeId} autoComplete="off" spellCheck={false}
              onChange={(e) => { setNodeId(e.target.value.trim()); cancel(); }}
              className="rounded-lg border border-border/40 bg-background px-3 py-2 font-mono text-xs" />
            {touched && !nodeValid && <span role="alert" className="font-normal text-red-400">2 to 128 characters: letters, digits, . _ : -</span>}
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Expected SPKI SHA-256 (lowercase hex, 64 characters)
            <input aria-label="Expected SPKI SHA-256" aria-invalid={touched && !spkiValid} value={spki} autoComplete="off" spellCheck={false}
              onChange={(e) => { setSpki(e.target.value.trim()); cancel(); }}
              className="rounded-lg border border-border/40 bg-background px-3 py-2 font-mono text-xs" />
            {touched && !spkiValid && <span role="alert" className="font-normal text-red-400">Must be 64 lowercase hex characters of the DER SPKI SHA-256. Public metadata only.</span>}
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={!canRun} className="rounded-lg border border-border/40 px-3 py-2 text-xs font-bold disabled:opacity-50">
              {phase === "loading" ? "Checking metadata" : "Run metadata preflight"}
            </button>
            {!enabled || !ownerSubject ? <span className="text-xs text-muted-foreground">Sign in to run a check.</span> : null}
          </div>
        </form>
      )}

      <div aria-live="polite" className="mt-4">
        {phase === "loading" && <div className="h-16 animate-pulse rounded-lg bg-muted/20" data-testid="obp-loading" />}
        {phase === "denied" && <p role="alert" data-testid="obp-denied" className="text-xs">Not authorised. Sign in again as the owning operator. No result was produced.</p>}
        {phase === "error" && <p role="alert" data-testid="obp-error" className="text-xs">The preflight could not be completed. No result was produced. Try again.</p>}
        {phase === "success" && enabled && ownerSubject === resultOwner && result && (
          <div data-testid="obp-result" className="flex flex-col gap-3 text-xs">
            <p className="font-semibold">{SOURCE_COPY[result.sourceState] ?? "Unrecognised source state."}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono [&_dd]:min-w-0 [&_dd]:break-all">
              <dt>Node</dt><dd>{result.sourceNodeId}</dd>
              <dt>Source state</dt><dd>{result.sourceState}</dd>
              <dt>Operational status</dt><dd>{result.operationalStatus}</dd>
              <dt>Admission</dt><dd>{result.admission}</dd>
              <dt>Mutations performed</dt><dd>{String(result.mutationsPerformed)}</dd>
              <dt>Receipt verification</dt><dd>{result.underlyingReceiptVerification}</dd>
              <dt>Checked at</dt><dd>{result.checkedAt}</dd>
            </dl>
            <ul className="flex flex-col gap-1">
              {result.checks.map((c) => (
                <li key={c.id} className="rounded-lg border border-border/30 p-2">
                  <span className="font-mono font-bold">{c.id}</span>: <span className="font-mono">{c.status}</span>
                  <span className="block text-muted-foreground">{c.detail}</span>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground">Admission stays blocked and the node is not qualified, whatever the metadata says.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export default ObserverBindingPreflightPanel;
