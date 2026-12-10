import { createElement as h, useEffect, useId, useRef, useState } from "react";
import { authenticateLocalAccount, establishLocalAccount, localAccountSetupStatus,
  changeLocalAccountPassword, type LocalOperatorUser } from "./local-operator";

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
  const [setupComplete, setSetupComplete] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"login" | "setup" | "accept-invite" | "password">("login");
  const userPickedMode = useRef(false);
  const [name, setName] = useState("");
  const [invite, setInvite] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void localAccountSetupStatus(apiUrl).then(value => {
      if (!active) return;
      setSetupComplete(value);
      if (value === false && !userPickedMode.current) setMode("setup");
    }).catch(() => { if (active) setSetupComplete(null); });
    return () => { active = false; };
  }, [apiUrl]);
  async function submit(handoff: boolean) {
    if (busy) return;
    setBusy(true); setError(null); setMessage(null);
    try {
      if (!handoff && mode !== "login" && newPassword !== confirmation)
        throw new Error("New passwords do not match.");
      if (!handoff && mode === "password") {
        await changeLocalAccountPassword(apiUrl, { currentPassword: password, newPassword });
        setMessage("Your local account password was changed.");
        return;
      }
      const user = !handoff && (mode === "setup" || mode === "accept-invite")
        ? await establishLocalAccount(apiUrl, mode, mode === "setup"
          ? { email: email.trim(), name: name.trim(), password: newPassword }
          : { token: invite.trim(), name: name.trim(), password: newPassword })
        : await authenticateLocalAccount(apiUrl, handoff ? { code: code.trim() } : { email: email.trim(), password });
      setMessage(`Verified local account: ${user.email} · ${user.role}.`);
      setSetupComplete(true);
      onVerified(user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Local verification failed.");
      // A second browser may have completed setup since this form was opened.
      if (mode === "setup") {
        try {
          const completed = await localAccountSetupStatus(apiUrl);
          setSetupComplete(completed);
          if (completed) setMode("login");
        } catch { setSetupComplete(null); setMode("login"); }
      }
    }
    finally { setPassword(""); setNewPassword(""); setConfirmation(""); setCode(""); setInvite(""); setBusy(false); }
  }
  const fieldStyle = { display: "block", width: "100%", padding: 8, color: "#172033", background: "#fff", border: "1px solid #8492a6", borderRadius: 4 };
  return h("section", { "aria-label": "Recover local administrator access",
    style: { maxWidth: 560, margin: "16px auto", padding: 20, textAlign: "left", fontFamily: "system-ui", border: "1px solid #8492a6", borderRadius: 8 } },
    h("h2", null, mode === "setup" ? "Set up the first local Hub administrator" : "Verify your existing local account"),
    h("p", null, "Local accounts and hosted sign-in are separate. Existing-account sign-in retains your server-verified role, including admin or superAdmin. Installation access does not grant a human administrator role."),
    h("nav", { "aria-label": "Local account actions", style: { display: "flex", flexWrap: "wrap", gap: 12 } },
      ...([["login", "Sign in"], ...(setupComplete === false ? [["setup", "Create first administrator"]] : []),
        ["accept-invite", "Create invited account"], ["password", "Change password"]] as const).map(([action, title]) =>
        h("button", { key: action, type: "button", disabled: busy, "aria-pressed": mode === action,
          onClick: () => { userPickedMode.current = true; setMode(action as typeof mode); setPassword(""); setNewPassword(""); setConfirmation(""); setError(null); setMessage(null); } }, title))),
    setupComplete === null && h("p", null, "Account setup status is unavailable. Administrator creation stays disabled; existing-account sign-in is still available."),
    h("button", { type: "button", disabled: busy, onClick: async () => {
      setBusy(true);
      try { setSetupComplete(await localAccountSetupStatus(apiUrl)); }
      catch { setSetupComplete(null); }
      finally { setBusy(false); }
    } }, "Recheck account setup"),
    mode === "setup" && h("p", null, "This explicitly creates the first human super-administrator in this Hub’s configured database. Existing accounts block setup. It does not replace keys, migrate cloud accounts or enroll Pis."),
    error && h("p", { role: "alert" }, error),
    message && h("p", { role: "status" }, message),
    h("form", { onSubmit: (e) => { e.preventDefault(); void submit(false); }, style: { display: "grid", gap: 10 } },
      (mode === "setup" || mode === "accept-invite") && h("label", null, "Account name",
        h("input", { style: fieldStyle, required: true, value: name, autoComplete: "name", disabled: busy,
          onChange: (e) => setName((e.currentTarget as HTMLInputElement).value) })),
      mode === "accept-invite" && h("label", null, "Invitation token",
        h("input", { style: fieldStyle, required: true, type: "password", value: invite, autoComplete: "off", disabled: busy,
          onChange: (e) => setInvite((e.currentTarget as HTMLInputElement).value) })),
      (mode === "login" || mode === "setup") && h("label", { htmlFor: `${id}-email` }, "Local account email"),
      (mode === "login" || mode === "setup") &&
      h("input", { id: `${id}-email`, type: "email", autoComplete: "username", required: true, value: email,
        disabled: busy, style: fieldStyle, onChange: (e) => setEmail((e.currentTarget as HTMLInputElement).value) }),
      (mode === "login" || mode === "password") && h("label", { htmlFor: `${id}-password` }, mode === "password" ? "Current password" : "Local account password"),
      (mode === "login" || mode === "password") && h("input", { id: `${id}-password`, type: "password", autoComplete: "current-password", required: true, value: password,
        disabled: busy, style: fieldStyle, onChange: (e) => setPassword((e.currentTarget as HTMLInputElement).value) }),
      mode !== "login" && h("label", null, "New password",
        h("input", { style: fieldStyle, type: "password", required: true, minLength: 12, autoComplete: "new-password", disabled: busy,
          value: newPassword, onChange: (e) => setNewPassword((e.currentTarget as HTMLInputElement).value) })),
      mode !== "login" && h("label", null, "Confirm new password",
        h("input", { style: fieldStyle, type: "password", required: true, autoComplete: "new-password", disabled: busy,
          value: confirmation, onChange: (e) => setConfirmation((e.currentTarget as HTMLInputElement).value) })),
      h("button", { type: "submit", disabled: busy }, busy ? "Verifying…" :
        mode === "login" ? "Verify local account" : mode === "password" ? "Save new password" :
          mode === "setup" ? "Create first human administrator" : "Accept invitation")),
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
