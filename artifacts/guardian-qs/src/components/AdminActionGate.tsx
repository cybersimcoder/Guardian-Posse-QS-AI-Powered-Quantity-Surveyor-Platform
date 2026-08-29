/**
 * AdminActionGate — per-action OTP modal for admin destructive operations.
 *
 * Usage:
 *   const { gate, AdminGateModal } = useAdminActionGate();
 *
 *   // In JSX:
 *   <AdminGateModal />
 *   <Button onClick={() => gate("update_ai_timeout", (token) => doSave(token))}>Save</Button>
 *
 * The gate:
 *  1. Calls POST /api/admin/otp/action-request (sends OTP to admin email)
 *  2. Shows modal asking for the 6-digit code
 *  3. Calls POST /api/admin/otp/action-verify
 *  4. On success, calls the callback with the action token
 *  5. The caller includes the token as X-Admin-Action-Token header
 */

import { useState, useRef, useCallback } from "react";
import { ShieldCheck, Mail, Loader2, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

const ACTION_LABELS: Record<string, string> = {
  update_ai_timeout: "Update AI Timeout Setting",
  review_cmmc_policy: "Approve or Reject a CMMC Policy",
};

type GateState = "idle" | "requesting" | "awaiting_code" | "verifying" | "done" | "error";

interface GateContext {
  action: string;
  callback: (token: string) => void;
}

export function useAdminActionGate() {
  const [state, setState] = useState<GateState>("idle");
  const [codeInput, setCodeInput]   = useState("");
  const [errorMsg,  setErrorMsg]    = useState("");
  const [countdown, setCountdown]   = useState(0);
  const ctx = useRef<GateContext | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCountdown = (seconds: number) => {
    setCountdown(seconds);
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { clearInterval(countdownRef.current!); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const gate = useCallback(async (action: string, callback: (token: string) => void) => {
    ctx.current = { action, callback };
    setCodeInput("");
    setErrorMsg("");
    setState("requesting");

    try {
      const res = await fetch(`${API_BASE}/api/admin/otp/action-request`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 429) {
        setErrorMsg(`Please wait ${data.cooldownSeconds ?? 60}s before requesting another code.`);
        setState("error");
        return;
      }
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to send verification code.");
        setState("error");
        return;
      }

      startCountdown(data.expiresInSeconds ?? 300);
      setState("awaiting_code");
    } catch {
      setErrorMsg("Network error — check your connection and try again.");
      setState("error");
    }
  }, []);

  const verify = useCallback(async () => {
    if (!ctx.current) return;
    const { action, callback } = ctx.current;
    const code = codeInput.replace(/\s/g, "");
    if (code.length !== 6) {
      setErrorMsg("Enter the 6-digit code from your email.");
      return;
    }

    setState("verifying");
    setErrorMsg("");

    try {
      const res = await fetch(`${API_BASE}/api/admin/otp/action-verify`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ code, action }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg =
          data.error === "invalid"  ? `Incorrect code.${data.attemptsLeft != null ? ` ${data.attemptsLeft} attempt${data.attemptsLeft === 1 ? "" : "s"} remaining.` : ""}` :
          data.error === "expired"  ? "Code expired. Request a new one." :
          data.error === "locked"   ? "Too many attempts. Request a new code." :
          data.error === "no_otp"   ? "No pending code. Request a new one." :
          (data.error ?? "Verification failed.");
        setErrorMsg(msg);
        setState("awaiting_code");
        return;
      }

      setState("done");
      if (countdownRef.current) clearInterval(countdownRef.current);
      setTimeout(() => {
        setState("idle");
        setCodeInput("");
        callback(data.token);
      }, 600);
    } catch {
      setErrorMsg("Network error — check your connection and try again.");
      setState("awaiting_code");
    }
  }, [codeInput]);

  const dismiss = useCallback(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    setState("idle");
    setCodeInput("");
    setErrorMsg("");
    ctx.current = null;
  }, []);

  const resend = useCallback(() => {
    if (!ctx.current) return;
    gate(ctx.current.action, ctx.current.callback);
  }, [gate]);

  const isOpen = state !== "idle";
  const action = ctx.current?.action ?? "";
  const actionLabel = ACTION_LABELS[action] ?? action;

  function AdminGateModal() {
    if (!isOpen) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={state === "requesting" || state === "verifying" ? undefined : dismiss}
        />
        <div className="relative z-10 w-full max-w-sm mx-4 bg-background border border-border rounded-2xl shadow-2xl overflow-hidden">

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-bold">Admin Verification</span>
            </div>
            {state !== "requesting" && state !== "verifying" && (
              <button onClick={dismiss} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Body */}
          <div className="px-5 py-5 space-y-4">

            {/* Action label */}
            <div className="bg-muted/10 border border-border rounded-lg px-3 py-2.5 space-y-0.5">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50">Authorizing action</p>
              <p className="text-sm font-semibold">{actionLabel}</p>
            </div>

            {/* States */}
            {state === "requesting" && (
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Sending verification code to your admin email…</span>
              </div>
            )}

            {(state === "awaiting_code" || state === "verifying") && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Mail className="w-3.5 h-3.5 shrink-0 text-primary" />
                  <span>A 6-digit code was sent to your admin email.</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
                    Verification code
                    {countdown > 0 && (
                      <span className="ml-2 text-amber-400">
                        expires in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={codeInput}
                    onChange={e => setCodeInput(e.target.value.replace(/\D/g, ""))}
                    onKeyDown={e => e.key === "Enter" && verify()}
                    disabled={state === "verifying"}
                    placeholder="_ _ _ _ _ _"
                    autoFocus
                    className="w-full bg-muted/10 border border-border rounded-lg px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 text-xs text-red-400 bg-red-500/8 border border-red-500/20 rounded-lg px-3 py-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  onClick={verify}
                  disabled={state === "verifying" || codeInput.length < 6}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground py-2.5 text-sm font-bold hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {state === "verifying" ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying…</>
                  ) : (
                    <><ShieldCheck className="w-3.5 h-3.5" /> Confirm action</>
                  )}
                </button>

                <button
                  onClick={resend}
                  disabled={state === "verifying"}
                  className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
                >
                  Didn't receive it? Resend code
                </button>
              </div>
            )}

            {state === "done" && (
              <div className="flex items-center gap-2.5 text-sm text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Verified — proceeding…</span>
              </div>
            )}

            {state === "error" && (
              <div className="space-y-3">
                <div className="flex items-start gap-2 text-xs text-red-400 bg-red-500/8 border border-red-500/20 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                <button
                  onClick={resend}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-border py-2.5 text-sm hover:bg-muted/20 transition-colors"
                >
                  Try again
                </button>
              </div>
            )}
          </div>

          {/* Footer note */}
          <div className="px-5 pb-4">
            <p className="text-[9px] font-mono text-muted-foreground/30 text-center leading-relaxed">
              This extra step protects against stolen session tokens. Guardian Posse admin action verification.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return { gate, AdminGateModal };
}
