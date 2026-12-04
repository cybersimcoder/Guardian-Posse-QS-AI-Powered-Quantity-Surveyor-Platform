(() => {
  const messages = {
    connected: "SpiderClaw is connected for read-only observation. Open its dashboard for the latest approved Hub check. Paired access expires after one hour; use operator review below to renew it safely.",
    disconnected: "SpiderClaw is disconnected on this computer.",
    "already-paired": "This Hub already has a reader connection. Use operator review below to recover your retained reader; another reader must not be cleared or overwritten.",
    "pairing-review-required": "The saved SpiderClaw reader key is unbound, expired, or no longer matches this Hub. It has been preserved. Use original-Hub operator review below; no replacement is authorized yet.",
    "hub-not-connected": "Connect your Hub first, then connect SpiderClaw.",
    "hub-not-local": "SpiderClaw observation pairing requires a Hub on this computer.",
    "hub-not-ready": "The Hub needs the observation-reader update and explicit local activation. No command authority is granted by pairing.",
    "settings-changed": "The Hub settings changed during connection. Review the selected Hub before trying again.",
    unavailable: "Jacob could not connect SpiderClaw. Check that the local Hub is running.",
  };
  const $ = id => document.getElementById(id);
  function wire(id, method) {
    $(id).addEventListener("click", async () => {
      $("spiderclaw-connect").disabled = true; $("spiderclaw-disconnect").disabled = true;
      try {
        const result = await window.lsoaAgent?.[method]?.();
        $("spiderclaw-connect-status").textContent = messages[result?.kind] || messages.unavailable;
      } catch { $("spiderclaw-connect-status").textContent = messages.unavailable; }
      finally { $("spiderclaw-connect").disabled = false; $("spiderclaw-disconnect").disabled = false; }
    });
  }
  wire("spiderclaw-connect", "pairSpiderClawReader");
  wire("spiderclaw-disconnect", "unpairSpiderClawReader");
  function review(result) {
    if (result?.command) $("spiderclaw-recovery-command").textContent = result.command;
    if (result?.request) {
      $("spiderclaw-recovery").open = true;
      $("spiderclaw-recovery-review").textContent =
        `Review Hub ${result.request.hubId} at ${result.request.api}. Retained reader SHA-256: ${result.request.oldHash}. Replacement SHA-256: ${result.request.newHash}.`;
    } else {
      $("spiderclaw-recovery-review").textContent = result?.kind === "connected"
        ? `Read-only recovery acknowledged${result.expiresAt ? `; expires ${result.expiresAt}` : ""}.`
        : result?.kind === "renewal-required" ? "The interrupted replacement was recovered, but is now expired. Prepare a new operator review to renew access. No expired reader access was granted."
        : result?.kind === "no-recovery" ? "No recovery is staged."
        : result?.kind === "settings-changed" ? messages["settings-changed"]
        : "Approval is missing, denied, expired, or unavailable. The old key and pending replacement remain retained. Ask the original Hub operator to review.";
    }
  }
  async function recover(method, input) {
    const ids = ["spiderclaw-recovery-prepare", "spiderclaw-recovery-finish", "spiderclaw-connect", "spiderclaw-disconnect"];
    ids.forEach(id => $(id).disabled = true);
    try { review(await window.lsoaAgent?.[method]?.(input)); }
    catch { $("spiderclaw-recovery-review").textContent = "Recovery refused or interrupted. Evidence is preserved. Confirm the original Hub, account and retained reader before retrying."; }
    finally { ids.forEach(id => $(id).disabled = false); }
  }
  $("spiderclaw-recovery-prepare").addEventListener("click", () => recover("prepareSpiderClawRecovery", {
    api: $("spiderclaw-original-api").value.trim(), hubId: $("spiderclaw-original-id").value.trim(),
  }));
  $("spiderclaw-recovery-finish").addEventListener("click", () => recover("finishSpiderClawRecovery"));
  window.lsoaAgent?.getSpiderClawRecovery?.().then(review).catch(() => {
    $("spiderclaw-recovery-review").textContent = "Retained recovery needs review; no credential has been changed.";
  });
})();
