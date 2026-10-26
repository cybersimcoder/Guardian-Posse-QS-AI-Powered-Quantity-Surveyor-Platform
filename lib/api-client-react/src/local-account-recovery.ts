import { createElement as h, useId, useState } from "react";
import { authenticateLocalAccount, type LocalOperatorUser } from "./local-operator";

/** Credentials go only to the checked native loopback API; never persisted here. */
export function LocalAccountRecovery({ apiUrl, onVerified }: {
  apiUrl: string; onVerified: (user: LocalOperatorUser) => void;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(handoff: boolean) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const user = await authenticateLocalAccount(apiUrl, handoff ? { code: code.trim() } : { email: email.trim(), password });
      onVerified(user);
    } catch (e) { setError(e instanceof Error ? e.message : "Local verification failed."); }
    finally { setPassword(""); setCode(""); setBusy(false); }
  }
  const fieldStyle = { display: "block", width: "100%", padding: 8, color: "#172033", background: "#fff", border: "1px solid #8492a6", borderRadius: 4 };
  return h("section", { "aria-label": "Recover local administrator access",
    style: { maxWidth: 560, margin: "16px auto", padding: 20, textAlign: "left", fontFamily: "system-ui", border: "1px solid #8492a6", borderRadius: 8 } },
    h("h2", null, "Verify your existing local account"),
    h("p", null, "Use this Hub’s existing account. Your server-verified role is retained, including admin or superAdmin. This does not create an account or change any role or key."),
    error && h("p", { role: "alert" }, error),
    h("form", { onSubmit: (e) => { e.preventDefault(); void submit(false); }, style: { display: "grid", gap: 10 } },
      h("label", { htmlFor: `${id}-email` }, "Local account email"),
      h("input", { id: `${id}-email`, type: "email", autoComplete: "username", required: true, value: email,
        disabled: busy, style: fieldStyle, onChange: (e) => setEmail((e.currentTarget as HTMLInputElement).value) }),
      h("label", { htmlFor: `${id}-password` }, "Local account password"),
      h("input", { id: `${id}-password`, type: "password", autoComplete: "current-password", required: true, value: password,
        disabled: busy, style: fieldStyle, onChange: (e) => setPassword((e.currentTarget as HTMLInputElement).value) }),
      h("button", { type: "submit", disabled: busy }, busy ? "Verifying…" : "Verify local account")),
    h("details", { style: { marginTop: 16 } },
      h("summary", null, "Use an enrolled native owner handoff"),
      h("p", null, "Open the enrolled Mac owner launcher for automatic unlock. If it provides a one-use handoff, enter that code here. Never paste a private key, API key or cloud credential. A local password does not replace native Keychain proof."),
      h("form", { onSubmit: (e) => { e.preventDefault(); void submit(true); }, style: { display: "grid", gap: 10 } },
        h("label", { htmlFor: `${id}-handoff` }, "One-use owner handoff"),
        h("input", { id: `${id}-handoff`, type: "password", autoComplete: "one-time-code", required: true,
          minLength: 43, maxLength: 43, pattern: "[A-Za-z0-9_-]{43}", value: code, disabled: busy, style: fieldStyle,
          onChange: (e) => setCode((e.currentTarget as HTMLInputElement).value) }),
        h("button", { type: "submit", disabled: busy }, "Verify owner handoff"))));
}
