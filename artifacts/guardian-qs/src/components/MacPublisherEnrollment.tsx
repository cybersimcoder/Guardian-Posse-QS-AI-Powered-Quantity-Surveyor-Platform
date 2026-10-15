import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";

/** Public-only enrollment; activation and native identity qualification stay separate. */
export function MacPublisherEnrollment({ onEnrolled }: { onEnrolled: () => void }) {
  const auth = useAuth();
  const localEnrollment = import.meta.env.VITE_GP_AUTH_MODE === "local";
  const [text, setText] = useState("");
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  const currentIdentity = useRef(auth.userId);
  currentIdentity.current = auth.userId;
  useEffect(() => {
    setText(""); setApproved(false); setMessage(""); setBusy(false);
    return () => controller.current?.abort();
  }, [auth.userId]);

  async function enroll() {
    if (!approved || busy || !auth.isSignedIn) return;
    const abort = new AbortController();
    const owner = auth.userId;
    controller.current = abort; setBusy(true); setMessage("");
    const timeout = setTimeout(() => abort.abort(), 12000);
    let stopped!: () => void;
    const cancelled = new Promise<never>((_, reject) => {
      stopped = () => reject(Error("Enrollment cancelled or timed out."));
      abort.signal.addEventListener("abort", stopped, { once: true });
    });
    try {
      if (text.length > 8192 || /PRIVATE KEY/i.test(text)) throw Error("Use only the public enrollment-request.json, never private keys.");
      const request = JSON.parse(text);
      const fields = ["version", "nodeId", "nodeLabel", "mode", "credentialId", "publicKeyPem", "fingerprint"];
      if (!request || Array.isArray(request) || Object.keys(request).some(key => !fields.includes(key))
        || request.version !== 1 || !["encoder", "decoder"].includes(request.mode)
        || typeof request.publicKeyPem !== "string" || !request.publicKeyPem.startsWith("-----BEGIN PUBLIC KEY-----")
        || !/^[a-f0-9]{64}$/.test(request.fingerprint))
        throw Error("Paste the original public SDK enrollment request.");
      const token = await Promise.race([Promise.resolve(auth.getApiToken?.()), cancelled]);
      if (abort.signal.aborted || currentIdentity.current !== owner) throw Error("Enrollment cancelled or timed out.");
      const response = await fetch(`${getApiBase()}/api/nucleus/field/${localEnrollment ? "enroll-local" : "enroll-mine"}`, {
        method: "POST", signal: abort.signal,
        credentials: localEnrollment || operatorAuthSource(auth) === "platform" ? "omit" : "include",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(request),
      });
      if (!response.ok) throw Error(response.status === 409
        ? "Identity already exists; do not rotate it. Review its existing owner binding."
        : response.status === 401 || response.status === 403
          ? "Verified administrator and stable account identity required."
          : `Enrollment rejected (HTTP ${response.status}); no activation performed.`);
      if (!(response.headers.get("content-type") ?? "").includes("application/json")) throw Error("Invalid enrollment acknowledgement.");
      const result = await response.json();
      if (abort.signal.aborted || currentIdentity.current !== owner) return;
      if (result?.ok !== true || result.nodeId !== request.nodeId
        || result.credentialId !== request.credentialId || result.publicKeyFingerprint !== request.fingerprint)
        throw Error("Enrollment acknowledgement does not match the selected identity.");
      setMessage("Public key enrolled to this account. NOT live yet: activate hosted delivery on the Mac and verify fresh signed receipts.");
      setText(""); setApproved(false); onEnrolled();
    } catch (error) {
      if (currentIdentity.current === owner) setMessage(error instanceof SyntaxError ? "Invalid public enrollment JSON."
        : error instanceof Error ? error.message : "Enrollment failed.");
    } finally {
      clearTimeout(timeout); abort.signal.removeEventListener("abort", stopped);
      if (controller.current === abort) { controller.current = null; setBusy(false); }
    }
  }
  return <details className="rounded border border-slate-700 p-3 text-sm" data-testid="mac-publisher-enrollment">
    <summary className="cursor-pointer text-cyan-300">Enroll existing Mac publisher · administrator approval</summary>
    <p className="my-2 text-xs text-slate-400">Paste one existing public enrollment-request.json at a time, encoder then decoder.
      This binds the key to your signed-in account. It does not generate keys, start services, prove Mac identity, or authorize GP commands.</p>
    {localEnrollment && <p className="my-2 text-xs text-amber-200">Offline enrollment requires a signed-in local administrator on the Hub computer.
      Login-free installation access does not grant enrollment approval. Existing keys are never replaced automatically.</p>}
    <label className="block text-xs">Public enrollment request
      <textarea aria-label="Public enrollment request" value={text} maxLength={8192} disabled={busy}
        onChange={e => { setText(e.target.value); setApproved(false); setMessage(""); }}
        className="mt-1 h-32 w-full rounded border border-slate-700 bg-slate-950 p-2 font-mono" />
    </label>
    <label className="my-2 flex gap-2 text-xs"><input type="checkbox" checked={approved} disabled={busy}
      onChange={e => setApproved(e.target.checked)} />I approve enrollment of this existing Mac public key to my account.</label>
    <button type="button" disabled={!approved || !text.trim() || busy} onClick={() => void enroll()}
      className="rounded border border-cyan-700 px-3 py-1 text-cyan-300 disabled:opacity-40">
      {busy ? "Enrolling…" : "Enroll public key"}</button>
    {message && <p role="status" className="mt-2 text-xs text-amber-200">{message}</p>}
  </details>;
}
