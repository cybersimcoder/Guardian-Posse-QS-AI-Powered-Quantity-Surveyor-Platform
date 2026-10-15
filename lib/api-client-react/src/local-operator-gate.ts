import { createElement, useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ensureLocalOperatorSession,
  installMacOwnerAppTransfers,
  isLocalOperatorAccessEnabled,
  type LocalOperatorUser,
} from "./local-operator";

import { LOCAL_OPERATOR_REFRESH_MS } from "./local-operator";
const RETRY_MS = 15_000;

type State =
  | { status: "checking" }
  | { status: "ready"; user: LocalOperatorUser }
  | { status: "failed"; error: string };

/**
 * Renders nothing from `children` until the installation-operator session is
 * verified (so no child issues requests first). Outside explicit loopback local
 * mode it is a transparent pass-through and starts no network activity.
 */
export function LocalOperatorGate({ apiUrl, appName, children }: {
  apiUrl: string; appName: string; children: ReactNode;
}) {
  const enabled = isLocalOperatorAccessEnabled();
  const [state, setState] = useState<State>({ status: "checking" });
  const [transferError, setTransferError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let stop: () => void;
    try { stop = installMacOwnerAppTransfers(apiUrl); } catch { return; }
    const error = (e: Event) => setTransferError(String((e as CustomEvent).detail));
    window.addEventListener("gp-native-owner-access-error", error);
    return () => { stop(); window.removeEventListener("gp-native-owner-access-error", error); };
  }, [enabled, apiUrl]);
  const run = useCallback((initial: boolean, renew = false) => {
    if (initial) setState({ status: "checking" });
    return ensureLocalOperatorSession(apiUrl, { renew }).then(
      (user) => setState((s: State) => (s.status === "ready" && s.user.id === user.id &&
        s.user.role === user.role && s.user.identityKind === user.identityKind &&
        s.user.email === user.email && s.user.name === user.name ? s : { status: "ready", user })),
      (e) => setState({ status: "failed", error: e instanceof Error ? e.message : "Installation operator check failed." }),
    );
  }, [apiUrl]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const verify = () => { if (live) void run(false); };
    const renew = () => { if (live) void run(false, true); };
    void run(true);
    const timer = setInterval(renew, LOCAL_OPERATOR_REFRESH_MS);
    window.addEventListener("focus", verify);
    window.addEventListener("storage", verify);
    return () => {
      live = false; clearInterval(timer);
      window.removeEventListener("focus", verify); window.removeEventListener("storage", verify);
    };
  }, [enabled, run]);

  const failed = state.status === "failed";
  useEffect(() => {
    if (!enabled || !failed) return;
    const t = setInterval(() => { void run(false, true); }, RETRY_MS);
    return () => clearInterval(t);
  }, [enabled, failed, run]);

  if (!enabled) return createElement("div", { style: { display: "contents" } }, children);
  if (state.status === "checking") {
    return createElement("main", { role: "status", "data-testid": "local-operator-checking",
      style: { minHeight: "100dvh", display: "grid", placeItems: "center", fontFamily: "system-ui", padding: 24 } },
      `Verifying installation-operator access for ${appName}…`);
  }
  if (state.status === "failed") {
    return createElement("main", { role: "alert", "data-testid": "local-operator-failed",
      style: { minHeight: "100dvh", display: "grid", placeItems: "center", textAlign: "center", fontFamily: "system-ui", padding: 24 } },
      createElement("div", { style: { maxWidth: 480 } },
        createElement("h1", null, "Hub computer access could not be verified"),
        createElement("p", null, state.error),
        createElement("p", null, "No access has been granted. Login-free access works only in a browser on the Hub computer itself."),
        createElement("button", { type: "button", onClick: () => { void run(true); } }, "Retry")));
  }
  return createElement("div", { style: { display: "contents" } },
    createElement("div", { role: "note", "data-testid": "local-operator-notice",
      style: { fontSize: 12, padding: "4px 12px", background: "#fff4d6", color: "#4a3500", textAlign: "center" } },
      state.status === "ready" && state.user.identityKind === "authenticated-local-owner"
        ? `Local administrator: ${state.user.name}. Rights apply to this installation only; cloud identity and separately governed actions remain distinct.`
        : `Installation operator on the Hub computer (no personal account). ${appName} high-risk and administrator actions remain restricted.`),
    transferError && createElement("div", { role: "alert" }, transferError),
    children);
}
