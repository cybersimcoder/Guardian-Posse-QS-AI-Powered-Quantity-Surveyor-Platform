// Run in DevTools Console on the existing Cloud Shell VM preview login page.
// No passwords, tokens, response bodies, cookies or storage values are logged.
(async () => {
  "use strict";
  const expectedManifest = "a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4";
  const origin = new URL(window.location.origin);
  if (origin.protocol !== "https:" ||
      !/^8080-cs-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.cloudshell\.dev$/.test(origin.hostname) ||
      origin.port) {
    throw new Error("Run only on the existing port 8080 Cloud Shell preview.");
  }
  const rows = [];
  async function probe(path, credentials, method = "GET") {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(new URL(path, origin).href, {
        method, credentials, redirect: "error", cache: "no-store",
        signal: abort.signal,
        ...(method === "POST"
          ? { headers: { "Content-Type": "application/json" }, body: "{}" }
          : {}),
      });
      rows.push({ path, method, credentials, result: response.status });
      return response;
    } catch (error) {
      rows.push({ path, method, credentials,
        result: error?.name === "AbortError" ? "TIMEOUT" : "NETWORK_OR_REDIRECT_ERROR" });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  const health = await probe("/__gp_health", "same-origin");
  let verified = false;
  if (health?.status === 200) {
    try {
      const body = await health.json();
      verified = body.status === "private-web-ready" &&
        body.manifestSha256 === expectedManifest;
    } catch {
      // HTML/proxy responses are not VM identity evidence.
    }
  }
  if (!verified) {
    console.table(rows);
    console.info("STOP: expected VM release was not verified; no API probes sent.");
    return;
  }
  await probe("/__gp_health", "omit");
  for (const credentials of ["omit", "same-origin"]) {
    await probe("/api/platform/me", credentials);
    // Missing fields return before account lookup/password verification.
    // This is not a real sign-in attempt and cannot verify account credentials.
    await probe("/api/platform/login", credentials, "POST");
  }
  console.table(rows);
  console.info("Transport diagnostic only. No real sign-in or data transfer was performed.");
})();
