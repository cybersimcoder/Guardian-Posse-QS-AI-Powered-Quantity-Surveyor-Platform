(() => {
  const messages = {
    connected: "SpiderClaw is connected for read-only observation. Open its dashboard for the latest approved Hub check. Paired access expires after one hour; disconnect and reconnect to renew it.",
    disconnected: "SpiderClaw is disconnected on this computer.",
    "already-paired": "This Hub already has a reader connection. Ask the Hub operator to review and clear that pairing before reconnecting.",
    "pairing-review-required": "The saved SpiderClaw reader key is not bound to this Hub address. It has been preserved, not sent or replaced. Ask the original Hub operator to review its pairing before reconnecting.",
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
})();
