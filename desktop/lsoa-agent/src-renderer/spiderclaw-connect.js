(() => {
  const messages = {
    connected: "SpiderClaw is connected for read-only observation. Open its dashboard for the latest approved Hub check. Paired access expires after one hour; use operator review below to renew it safely.",
    disconnected: "SpiderClaw is disconnected on this computer.",
    "already-paired": "This Hub already has a reader connection. Use operator review below for a retained reader or a lost first response. Another reader must not be cleared or overwritten.",
    "pairing-review-required": "The saved SpiderClaw reader key is unbound, expired, or no longer matches this Hub. It has been preserved. Use original-Hub operator review below; no replacement is authorized yet.",
    "hub-not-connected": "Connect your Hub first, then connect SpiderClaw.",
    "hub-not-local": "Automatic pairing requires a Hub on this computer. For an approved HTTPS VPN Hub, use Approve remote reader instead.",
    "sign-in-needed": "Sign in to the selected Hub through Your Pis → Sign in to Hub, using the owner account approved by its operator. Then retry. VPN reachability alone is not authorization.",
    "remote-revoked": "All your remote readers and pending challenges at this Hub were revoked. Original observations and local pairing were not changed.",
    "hub-not-ready": "The Hub needs the observation-reader update and explicit local activation. No command authority is granted by pairing.",
    "settings-changed": "The Hub settings changed during connection. Review the selected Hub before trying again.",
    unavailable: "Jacob could not complete this action. Check Hub availability, certificate validity and explicit remote-reader configuration. No certificate checks are bypassed.",
  };
  const $ = id => document.getElementById(id);
  function wire(id, method) {
    $(id).addEventListener("click", async () => {
      const buttons = ["spiderclaw-connect", "spiderclaw-disconnect", "spiderclaw-connect-remote", "spiderclaw-revoke-remote", "spiderclaw-recovery-prepare", "spiderclaw-recovery-finish"];
      buttons.forEach(id => { $(id).disabled = true; });
      try {
        const result = await window.lsoaAgent?.[method]?.();
        $("spiderclaw-connect-status").textContent = messages[result?.kind] || messages.unavailable;
      } catch { $("spiderclaw-connect-status").textContent = messages.unavailable; }
      finally { buttons.forEach(id => { $(id).disabled = false; }); }
    });
  }
  wire("spiderclaw-connect", "pairSpiderClawReader");
  wire("spiderclaw-disconnect", "unpairSpiderClawReader");
  function review(result) {
    if (["connected", "renewal-required"].includes(result?.kind)) $("spiderclaw-initial-issuance").value = "";
    if (result?.command) $("spiderclaw-recovery-command").textContent = result.command;
    if (result?.request) {
      $("spiderclaw-recovery").open = true;
      $("spiderclaw-recovery-review").textContent =
        `Review Hub ${result.request.hubId} at ${result.request.api}. ${result.request.issuanceId
          ? `Operator-supplied initial issuance ${result.request.issuanceId}; no old desktop reader retained. Issued reader`
          : "Retained reader"} SHA-256: ${result.request.oldHash}. Replacement SHA-256: ${result.request.newHash}.`;
    } else {
      $("spiderclaw-recovery-review").textContent = result?.kind === "connected"
        ? `Read-only recovery acknowledged${result.expiresAt ? `; expires ${result.expiresAt}` : ""}.`
        : result?.kind === "renewal-required" ? "The interrupted replacement was recovered, but is now expired. Prepare a new operator review to renew access. No expired reader access was granted."
        : result?.kind === "no-recovery" ? "No recovery is staged."
        : result?.kind === "settings-changed" ? messages["settings-changed"]
        : "Approval is missing, denied, expired, or unavailable. Existing evidence and the pending replacement remain retained. Ask the original Hub operator to review.";
    }
  }
  async function recover(method, input) {
    const ids = ["spiderclaw-recovery-prepare", "spiderclaw-recovery-finish", "spiderclaw-connect", "spiderclaw-disconnect", "spiderclaw-connect-remote", "spiderclaw-revoke-remote"];
    ids.forEach(id => $(id).disabled = true);
    try { review(await window.lsoaAgent?.[method]?.(input)); }
    catch { $("spiderclaw-recovery-review").textContent = "Recovery refused or interrupted. Evidence is preserved. Confirm the original Hub, account and retained reader before retrying."; }
    finally { ids.forEach(id => $(id).disabled = false); }
  }
  $("spiderclaw-recovery-prepare").addEventListener("click", () => recover("prepareSpiderClawRecovery", {
    api: $("spiderclaw-original-api").value.trim(), hubId: $("spiderclaw-original-id").value.trim(),
    ...($("spiderclaw-initial-issuance").value.trim() ? { initialIssuance: $("spiderclaw-initial-issuance").value.trim() } : {}),
  }));
  $("spiderclaw-recovery-finish").addEventListener("click", () => recover("finishSpiderClawRecovery"));
  window.lsoaAgent?.getSpiderClawRecovery?.().then(review).catch(() => {
    $("spiderclaw-recovery-review").textContent = "Retained recovery needs review; no credential has been changed.";
  });
  wire("spiderclaw-connect-remote", "pairRemoteSpiderClawReader");
  wire("spiderclaw-revoke-remote", "revokeRemoteSpiderClawReaders");
})();
