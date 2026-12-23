import { useCallback, useEffect, useState, type FormEvent } from "react";
import { OtpAuthQrCode } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

interface MfaStatusResponse {
  enabled: boolean;
  pendingEnrollment: boolean;
  method: string | null;
  enrolledAt: string | null;
  lastVerifiedAt: string | null;
  lastCrtaTag: string | null;
  cmmcEnforcementEnabled: boolean;
  sessionVerified: boolean;
  sessionMethod: string | null;
  accessScope: "local" | "network";
  requiredForCurrentScope: boolean;
}

interface WebAuthnCredentialItem {
  credentialId: string;
  label: string;
  authenticatorKind: "Hardware-Key" | "Biometric";
  coseAlg: number;
  signCount: number;
  createdAt: string;
  lastUsedAt: string | null;
  lastCrtaTag: string | null;
}

interface TotpEnrollData {
  secret: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
}

function base64UrlToUint8Array(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function updateStoredPlatformToken(token: string) {
  localStorage.setItem("platform_token", token);
  window.dispatchEvent(new Event("gp:local-session-change"));
}

export function LocalHubMfaPanel() {
  const { localHub, getApiToken } = useAuth();
  const [status, setStatus] = useState<MfaStatusResponse | null>(null);
  const [credentials, setCredentials] = useState<WebAuthnCredentialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastReceiptTag, setLastReceiptTag] = useState<string | null>(null);

  // TOTP enrollment / step-up / disable state
  const [enrollData, setEnrollData] = useState<TotpEnrollData | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [stepUpCode, setStepUpCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  // WebAuthn registration state
  const [keyLabel, setKeyLabel] = useState("YubiKey 5C NFC FIPS");
  const [keyKind, setKeyKind] = useState<"Hardware-Key" | "Biometric">("Hardware-Key");
  const [busy, setBusy] = useState(false);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = (await getApiToken?.()) ?? localStorage.getItem("platform_token");
    if (!token) throw new Error("Local Hub session token is unavailable. Sign in locally first.");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }, [getApiToken]);

  const loadMfaState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const base = getApiBase();
      const [statusRes, credsRes] = await Promise.all([
        fetch(`${base}/api/platform/mfa/status`, { headers, credentials: "omit", cache: "no-store" }),
        fetch(`${base}/api/platform/webauthn/credentials`, { headers, credentials: "omit", cache: "no-store" }),
      ]);
      if (statusRes.status === 403) {
        setStatus(null);
        setCredentials([]);
        return;
      }
      if (!statusRes.ok) {
        throw new Error(`Could not load Hub MFA status (HTTP ${statusRes.status}).`);
      }
      const statusJson = (await statusRes.json()) as MfaStatusResponse;
      setStatus(statusJson);
      if (credsRes.ok) {
        const credsJson = (await credsRes.json()) as { credentials?: WebAuthnCredentialItem[] };
        setCredentials(Array.isArray(credsJson.credentials) ? credsJson.credentials : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load MFA status.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    if (localHub?.user) {
      void loadMfaState();
    }
  }, [localHub?.user, loadMfaState]);

  if (!localHub?.user) return null;

  async function handleStartTotpEnroll() {
    setBusy(true);
    setError(null);
    setNotice(null);
    setCopiedSecret(false);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${getApiBase()}/api/platform/mfa/enroll`, {
        method: "POST",
        headers,
        credentials: "omit",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? data.error ?? `HTTP ${res.status}`);
      setEnrollData({
        secret: data.secret,
        otpauthUri: data.otpauthUri,
        issuer: data.issuer,
        accountName: data.accountName,
      });
      setNotice("Enter the secret in any offline authenticator app (Apple Passwords, 1Password, Aegis), then confirm with a 6-digit code.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start TOTP enrollment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyTotpEnroll(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${getApiBase()}/api/platform/mfa/verify-enroll`, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({ totpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? data.error ?? `HTTP ${res.status}`);
      if (typeof data.token === "string" && data.token) {
        updateStoredPlatformToken(data.token);
      }
      setEnrollData(null);
      setTotpCode("");
      setLastReceiptTag(data.crta?.crtaTag ?? null);
      setNotice("Offline TOTP enabled and session upgraded with verified MFA.");
      await localHub?.refresh();
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify TOTP code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpStepUp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${getApiBase()}/api/platform/mfa/step-up`, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({ totpCode: stepUpCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? data.error ?? `HTTP ${res.status}`);
      if (typeof data.token === "string" && data.token) {
        updateStoredPlatformToken(data.token);
      }
      setStepUpCode("");
      setLastReceiptTag(data.mfa?.crta?.crtaTag ?? null);
      setNotice("Fresh MFA step-up verified. Privileged PCM and Pi commands are unlocked for the policy window.");
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA step-up failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableTotp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${getApiBase()}/api/platform/mfa/disable`, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({ currentPassword: disablePassword, totpCode: disableCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? data.error ?? `HTTP ${res.status}`);
      if (typeof data.token === "string" && data.token) {
        updateStoredPlatformToken(data.token);
      }
      setDisablePassword("");
      setDisableCode("");
      setLastReceiptTag(data.crta?.crtaTag ?? null);
      setNotice("Offline TOTP disabled and prior sessions revoked.");
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disable TOTP.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterWebAuthn(e: FormEvent) {
    e.preventDefault();
    if (!window.PublicKeyCredential || !navigator.credentials?.create) {
      setError("WebAuthn is not available in this browser context. Use localhost or HTTPS.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const optRes = await fetch(`${getApiBase()}/api/platform/webauthn/register/options`, {
        method: "POST",
        headers,
        credentials: "omit",
      });
      const opts = await optRes.json();
      if (!optRes.ok) throw new Error(opts.message ?? opts.error ?? `HTTP ${optRes.status}`);

      const publicKey: PublicKeyCredentialCreationOptions = {
        challenge: base64UrlToUint8Array(opts.challenge) as unknown as BufferSource,
        rp: opts.rp,
        user: {
          id: base64UrlToUint8Array(opts.user.id) as unknown as BufferSource,
          name: opts.user.name,
          displayName: opts.user.displayName,
        },
        pubKeyCredParams: opts.pubKeyCredParams,
        excludeCredentials: (opts.excludeCredentials ?? []).map((c: { id: string; type: "public-key" }) => ({
          type: "public-key" as const,
          id: base64UrlToUint8Array(c.id) as unknown as BufferSource,
        })),
        authenticatorSelection: {
          authenticatorAttachment: keyKind === "Biometric" ? "platform" : "cross-platform",
          userVerification: keyKind === "Biometric" ? "required" : "preferred",
          residentKey: "preferred",
        },
        timeout: opts.timeout ?? 60000,
        attestation: "none",
      };

      const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
      if (!cred) throw new Error("Key registration was cancelled.");
      const response = cred.response as AuthenticatorAttestationResponse;
      const spki = response.getPublicKey?.();
      const authData = response.getAuthenticatorData?.();
      if (!spki || !authData) {
        throw new Error("Your browser did not expose WebAuthn SPKI public key helpers. Use Chrome, Safari 16+, or Edge.");
      }

      const verifyRes = await fetch(`${getApiBase()}/api/platform/webauthn/register/verify`, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({
          credentialId: cred.id,
          label: keyLabel.trim() || (keyKind === "Biometric" ? "Mac Touch ID" : "YubiKey 5C NFC FIPS"),
          authenticatorKind: keyKind,
          clientDataJSON: bufferToBase64Url(response.clientDataJSON),
          authenticatorData: bufferToBase64Url(authData),
          publicKeySpki: bufferToBase64Url(spki),
          publicKeyAlgorithm: response.getPublicKeyAlgorithm?.() ?? -7,
        }),
      });
      const verified = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verified.message ?? verified.error ?? `HTTP ${verifyRes.status}`);
      if (typeof verified.token === "string" && verified.token) {
        updateStoredPlatformToken(verified.token);
      }
      setLastReceiptTag(verified.crta?.crtaTag ?? null);
      setNotice(`Registered ${verified.credential?.label ?? keyLabel} and upgraded session with verified MFA.`);
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register security key.");
    } finally {
      setBusy(false);
    }
  }

  async function handleWebAuthnStepUp() {
    if (!window.PublicKeyCredential || !navigator.credentials?.get) {
      setError("WebAuthn is not available in this browser context. Use localhost or HTTPS.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const optRes = await fetch(`${getApiBase()}/api/platform/webauthn/login/options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        body: JSON.stringify({ email: localHub?.user?.email }),
      });
      const opts = await optRes.json();
      if (!optRes.ok) throw new Error(opts.message ?? opts.error ?? `HTTP ${optRes.status}`);

      const publicKey: PublicKeyCredentialRequestOptions = {
        challenge: base64UrlToUint8Array(opts.challenge) as unknown as BufferSource,
        rpId: opts.rpId,
        allowCredentials: (opts.allowCredentials ?? []).map((c: { id: string }) => ({
          type: "public-key" as const,
          id: base64UrlToUint8Array(c.id) as unknown as BufferSource,
        })),
        userVerification: "preferred",
        timeout: opts.timeout ?? 60000,
      };

      const assertionCred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
      if (!assertionCred) throw new Error("Security key verification was cancelled.");
      const resp = assertionCred.response as AuthenticatorAssertionResponse;

      const stepRes = await fetch(`${getApiBase()}/api/platform/mfa/step-up`, {
        method: "POST",
        headers,
        credentials: "omit",
        body: JSON.stringify({
          assertion: {
            credentialId: assertionCred.id,
            clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
            authenticatorData: bufferToBase64Url(resp.authenticatorData),
            signature: bufferToBase64Url(resp.signature),
          },
        }),
      });
      const data = await stepRes.json();
      if (!stepRes.ok) throw new Error(data.message ?? data.error ?? `HTTP ${stepRes.status}`);
      if (typeof data.token === "string" && data.token) {
        updateStoredPlatformToken(data.token);
      }
      setLastReceiptTag(data.mfa?.crta?.crtaTag ?? null);
      setNotice("Fresh hardware/biometric MFA step-up verified for PCM and Pi privileged operations.");
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hardware/biometric step-up failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveCredential(credentialId: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${getApiBase()}/api/platform/webauthn/credentials/${encodeURIComponent(credentialId)}`, {
        method: "DELETE",
        headers,
        credentials: "omit",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? data.error ?? `HTTP ${res.status}`);
      setLastReceiptTag(data.crta?.crtaTag ?? null);
      setNotice("Security key removed from this Hub account.");
      await loadMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove security key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Offline Multifactor Authentication"
      className="rounded-lg border border-amber-400/35 bg-slate-900/90 p-5 space-y-5 text-slate-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-amber-200">Offline MFA &amp; Privileged Step-Up</h2>
          <p className="text-sm text-slate-300">
            CMMC IA.L2-3.5.3 &amp; IA.L2-3.5.4 · Works 100% air-gapped with VeriGate CRTA receipts.
          </p>
        </div>
        {status && (
          <div className="flex flex-wrap gap-2 text-xs font-mono">
            <span
              className={`rounded px-2.5 py-1 border ${
                status.sessionVerified
                  ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
                  : "border-amber-400/50 bg-amber-950/50 text-amber-200"
              }`}
              data-testid="badge-mfa-session"
            >
              {status.sessionVerified ? `MFA Verified (${status.sessionMethod ?? "TOTP"})` : "Session Not MFA-Verified"}
            </span>
            <span className="rounded px-2.5 py-1 border border-slate-600 bg-slate-800 text-slate-200">
              Scope: {status.accessScope}
            </span>
            <span className="rounded px-2.5 py-1 border border-slate-600 bg-slate-800 text-slate-200">
              Strict Policy: {status.cmmcEnforcementEnabled ? "ON" : "Advisory"}
            </span>
          </div>
        )}
      </div>

      {loading && <p role="status" className="text-sm text-slate-300">Checking offline MFA status…</p>}
      {error && <p role="alert" className="rounded border border-rose-400/50 bg-rose-950/50 p-3 text-sm text-rose-100">{error}</p>}
      {notice && (
        <div role="status" className="rounded border border-emerald-400/40 bg-emerald-950/40 p-3 text-sm text-emerald-100 space-y-1">
          <p>{notice}</p>
          {lastReceiptTag && (
            <p className="font-mono text-xs text-emerald-300" data-testid="text-mfa-crta-tag">
              VeriGate CRTA Receipt: {lastReceiptTag}
            </p>
          )}
        </div>
      )}

      {/* Section A: Offline TOTP Authenticator */}
      <div className="rounded border border-slate-700 bg-slate-950/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-base">1. Offline Authenticator App (TOTP · RFC 6238)</h3>
            <p className="text-xs text-slate-400">
              Zero internet required. Secrets are encrypted at rest (AES-256-GCM) with atomic replay protection.
            </p>
          </div>
          <span
            className={`text-xs font-mono px-2 py-0.5 rounded ${
              status?.enabled ? "bg-emerald-900/70 text-emerald-200" : "bg-slate-800 text-slate-300"
            }`}
            data-testid="badge-totp-status"
          >
            {status?.enabled ? "TOTP Enrolled" : "Not Enrolled"}
          </span>
        </div>

        {!status?.enabled && !enrollData && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStartTotpEnroll()}
            className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
          >
            {busy ? "Generating…" : "Set up offline TOTP"}
          </button>
        )}

        {enrollData && (
          <div className="space-y-3 rounded border border-amber-400/30 bg-slate-900 p-3 text-sm">
            <p className="text-amber-200 font-medium">Scan this QR code with your authenticator app (or enter the key manually):</p>
            <div className="flex justify-center py-1">
              <OtpAuthQrCode uri={enrollData.otpauthUri} size={200} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-amber-300 break-all" data-testid="text-totp-secret">
                {enrollData.secret}
              </code>
              <button
                type="button"
                className="rounded border border-slate-600 px-2.5 py-1 text-xs hover:bg-slate-800"
                onClick={() => {
                  void navigator.clipboard?.writeText(enrollData.secret);
                  setCopiedSecret(true);
                }}
              >
                {copiedSecret ? "Copied" : "Copy secret"}
              </button>
            </div>
            <p className="text-xs text-slate-400 break-all font-mono">{enrollData.otpauthUri}</p>
            <form onSubmit={handleVerifyTotpEnroll} className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-slate-300">
                6-digit code
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="mt-1 block w-32 rounded bg-slate-800 p-2 font-mono text-sm tracking-widest"
                />
              </label>
              <button
                type="submit"
                disabled={busy || totpCode.length !== 6}
                className="rounded bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                Verify &amp; Enable TOTP
              </button>
            </form>
          </div>
        )}

        {status?.enabled && (
          <div className="space-y-3">
            <form onSubmit={handleTotpStepUp} className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-slate-300">
                Refresh 15-min PCM / Pi privileged step-up (6-digit TOTP)
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={stepUpCode}
                  onChange={(e) => setStepUpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="mt-1 block w-36 rounded bg-slate-800 p-2 font-mono text-sm tracking-widest"
                />
              </label>
              <button
                type="submit"
                disabled={busy || stepUpCode.length !== 6}
                className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                Step-up MFA
              </button>
            </form>

            <details className="text-xs text-slate-400">
              <summary className="cursor-pointer underline hover:text-slate-200">Disable TOTP</summary>
              <form onSubmit={handleDisableTotp} className="mt-2 flex flex-wrap items-end gap-2">
                <label>
                  Current password
                  <input
                    type="password"
                    required
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    className="mt-1 block rounded bg-slate-800 p-2 text-slate-100"
                  />
                </label>
                <label>
                  6-digit TOTP
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="mt-1 block w-28 rounded bg-slate-800 p-2 font-mono text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded border border-rose-400/60 px-3 py-2 text-rose-200 hover:bg-rose-950/50"
                >
                  Disable TOTP
                </button>
              </form>
            </details>
          </div>
        )}
      </div>

      {/* Section B: Hardware Security Keys (YubiKey FIPS) & macOS Touch ID */}
      <div className="rounded border border-slate-700 bg-slate-950/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-base">2. YubiKey FIPS &amp; macOS Touch ID (WebAuthn / FIDO2)</h3>
            <p className="text-xs text-slate-400">
              Phishing-resistant hardware key or Touch ID with single-use challenges and clone counter detection.
            </p>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-200" data-testid="badge-webauthn-count">
            {credentials.length} key{credentials.length === 1 ? "" : "s"} registered
          </span>
        </div>

        <form onSubmit={handleRegisterWebAuthn} className="flex flex-wrap items-end gap-2 text-xs">
          <label className="text-slate-300">
            Key label
            <input
              type="text"
              value={keyLabel}
              onChange={(e) => setKeyLabel(e.target.value)}
              maxLength={80}
              required
              className="mt-1 block w-52 rounded bg-slate-800 p-2 text-sm text-slate-100"
            />
          </label>
          <label className="text-slate-300">
            Authenticator type
            <select
              value={keyKind}
              onChange={(e) => {
                const next = e.target.value as "Hardware-Key" | "Biometric";
                setKeyKind(next);
                if (next === "Biometric" && keyLabel.startsWith("YubiKey")) setKeyLabel("MacBook Pro Touch ID");
                if (next === "Hardware-Key" && keyLabel.includes("Touch ID")) setKeyLabel("YubiKey 5C NFC FIPS");
              }}
              className="mt-1 block rounded bg-slate-800 p-2 text-sm text-slate-100"
            >
              <option value="Hardware-Key">Hardware Key (YubiKey FIPS)</option>
              <option value="Biometric">Platform Biometric (Touch ID)</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
          >
            Register Key / Touch ID
          </button>
          {credentials.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleWebAuthnStepUp()}
              className="rounded border border-emerald-400/60 px-3 py-2 text-sm text-emerald-200 hover:bg-emerald-950/50 disabled:opacity-50"
            >
              Step-up with Key / Touch ID
            </button>
          )}
        </form>

        {credentials.length > 0 && (
          <ul className="divide-y divide-slate-800 rounded border border-slate-800 text-xs">
            {credentials.map((cred) => (
              <li key={cred.credentialId} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                <div>
                  <p className="font-medium text-slate-100">{cred.label}</p>
                  <p className="font-mono text-slate-400">
                    {cred.authenticatorKind} · signCount: {cred.signCount}
                    {cred.lastUsedAt ? ` · last used ${new Date(cred.lastUsedAt).toLocaleString()}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRemoveCredential(cred.credentialId)}
                  className="text-rose-300 underline hover:text-rose-200"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
