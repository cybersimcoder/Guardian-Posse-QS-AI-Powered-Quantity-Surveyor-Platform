#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const get = (name) => args[args.indexOf(name) + 1];
const commit = get("--commit");
const branch = get("--branch");
if (!/^[a-f0-9]{40}$/.test(commit ?? "") || !/^review\/sovereign-spiderclaw-[a-z0-9-]+$/.test(branch ?? "")) {
  console.error("Supply the verified immutable GitHub commit and approved private review branch.");
  process.exit(1);
}
const repo = "https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git";
const site = "https://guardianposse.com";
const clone = `set -eu
SOURCE_DIR="$HOME/GuardianPosse/dry-run-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$HOME/GuardianPosse"
git clone --depth 1 --branch ${branch} --single-branch ${repo} "$SOURCE_DIR"
cd "$SOURCE_DIR"
test "$(git rev-parse HEAD)" = "${commit}"
git checkout --detach "${commit}"
git status --short`;
const preflight = (role) => `cd "$SOURCE_DIR"\nnode scripts/offline/dry-run-installation.mjs --role ${role} --expected-commit ${commit}`;
const text = `GUARDIAN POSSE — FIVE-HOST INSTALLATION DRY-RUN CHECKLIST
Source: ${repo}
Private review branch: ${branch}
Verified source pin: ${commit}
Production account/installer console: ${site}/kojie

STATUS: Ready to copy for READ-ONLY PREREQUISITE DIAGNOSTICS, not an accepted signed production release.
The clone creates a new source directory; preflight does not install, start/stop services, enroll agents, scan networks, rotate keys, or certify compliance. Exit 2 / NOT_RELEASE_READY is intentional: this diagnostic cannot substitute for signed media and physical acceptance.
Do not run this five-host checklist as one script on one computer. Run the common clone block separately on each intended host, then that host's block.

1. CLONE THE EXACT TESTED SOURCE — RUN ON EACH HOST
Private-repository authentication must already work. Never place a PAT, password, installer token, or pairing ticket in these notes. If needed, authenticate through GitHub CLI's browser flow before cloning:
  gh auth login --hostname github.com --git-protocol https --web
  gh auth setup-git
Git and Node 20+ must be available to clone/run diagnostics. A clean, separate directory preserves the operational checkout and all existing field configuration.

${clone}

2. MAC HUB — NUCLEUS + INTEGRATED SPIDERCLAW GOVERNANCE
Host: Apple Silicon Mac. Use the selected working Node/pnpm toolchain, local PostgreSQL, and local Ollama/model. Keep source outside protected Downloads/Desktop/Documents and iCloud-controlled paths. Keep the existing Nucleus encoder/decoder identities; do not run a separate SDK installer to rotate them.

${preflight("machub")}

Additional read-only field checks:
  pg_isready -h 127.0.0.1
  psql -h localhost -d guardian_posse_local -c 'SELECT 1'
  ollama list
  node scripts/offline/check-mac-nucleus-identities.mjs
  launchctl list | awk '$3 == "com.guardianposse.hub" {print}'
  curl --fail --silent --show-error http://127.0.0.1:8080/health
  bash -c 'source scripts/offline/lib/network-address.sh && gp_network_select_ipv4'

The final command derives this Mac's current management-LAN address; it is not proof of trusted TLS or of any remote device. Do not copy fixture IPs or old macbook.local defaults. Use the installer-generated hub-info.env for actual advertisements; do not print/source credentials from .env.offline into notes.

The source installer is scripts/offline/install-mac-hub.sh. --strict-offline is a MUTATING installation, not dry-run: it needs the existing local dependencies, frozen pnpm inputs, and exact selected model. --skip-start does not mean non-mutating either. Review backup/recovery, release acceptance, and the plan before invoking installation. Do not start a manual second copy while com.guardianposse.hub runs.

3. PI 1 — KEEP THE SOVEREIGN PI IDENTITY AND ROLE
Host: existing ARM64 Sovereign Pi. Its local governed agent and action journal are required; the separate SpiderClaw Pi does not replace them.

${preflight("pi1")}

Do not use the legacy standalone --role pi1 reinstall to "enhance" this operational host: that path can remove installed /opt/spiderclaw contents. Preserve its credentials and journal. Any upgrade needs exact ARM64 media, a protected backup, identity continuity, verified recovery, and role-specific acceptance. A responsive API or recent heartbeat does not prove an action completed.

4. PI 2 — KEEP THE DEDICATED PENTEST IDENTITY AND AUTHORITY
Host: existing ARM64 pentesting Pi. Passive monitoring may continue. Active actions require the existing scoped, timed, technique-specific campaign authorization; neither installation nor a governance checkbox grants it.

${preflight("pi2")}

Use ${site}/kojie while signed in to generate the command for the ACTUAL Pentest Pi target. Commands/links are authorization-bound and short-lived; they are not permanent public media links. Keep embedded credentials/tokens in the protected operator workflow, not permanent notes, screenshots, or Git. The source installer is scripts/spiderclaw-pi/install-pentest-pi.sh; it has no harmless dry-run and must not be invoked as a diagnostic.

5. ADDITIONAL SPIDERCLAW PI — DEDICATED ARM64 COLLECTOR
Host: a NEW, separate ARM64 Pi. Do not reuse Pi 1/Pi 2 directories, service identities, credentials, or enrollment. Plan at least approximately 4 GiB and measure the actual model/workload; that is not a capacity guarantee.

${preflight("spiderclaw-pi")}

Source: scripts/spiderclaw-pi/install.sh and native systemd/service controllers. Require exact Linux ARM64 runtime media, trusted signature verification, independent enrollment, configured model/health probes, and local governed journal before acceptance. Do not infer that the Linux archive built on an x64 development host is valid ARM64 production media.
--preflight-target and --verify-standalone-only are source-supported stage checks requiring actual staged inputs; they are not signed-release acceptance. --skip-start is not a dry-run.

After a separately authorized/verified installation, inspect:
  systemctl is-enabled spiderclaw.service
  systemctl is-active spiderclaw.service
  ollama list
Automatic supervision/startup is required. Restart/reboot tests must show recovery on THIS Pi. A running collector is not proof of egress/firewall enforcement or permission for autonomous scanning.

6. MAC MINI — C2 EDGE, MODERN OWNER-BOUND PAIRING
Host: Apple Silicon Mac mini with macOS 13+. It is a separate Edge role, not another Hub/Nucleus identity.

${preflight("c2edge")}

Use ${site}/kojie while signed in, select Mac mini Edge, and supply the ACTUAL trusted HTTPS Hub origin reachable from this Mac. The correct origin must be observed on your network; no current one was proven here. HTTP to a LAN IP is NOT a substitute for remote TLS.
Use the modern five-minute owner-bound pairing ticket through the hidden prompt. Never put it in a URL, environment export, these notes, or Git. Preserve the Edge's generated Ed25519 identity. Do NOT substitute legacy scripts/c2edge/install-c2edge.sh shared-bearer/macbook.local defaults.

After authorized installation, inspect:
  curl --fail --silent --show-error http://127.0.0.1:8090/health
  launchctl list | awk '$3 == "com.guardianposse.edge-heartbeat" {print}'
Then check the authenticated Hub roster for this owner's enrolled Edge and fresh signed sequence/nonce beacons. nginx static health alone does not prove upstream relay, codec, TLS, or pairing.

7. REQUIRED GOVERNANCE / COMPLIANCE INTELLIGENCE — EVERY ROLE
Open the white-label Setup view for authenticated lifecycle evidence. Its view is SIGNED-IN OWNER scope, not automatically the selected customer's scope. Do not paste owner-wide evidence into another customer's record.
The read-only API is /api/compliance-intelligence/pi-lifecycle/mine on the deployed site; preview uses its existing /api-server/api prefix. It requires an authenticated owner. Do not add bearer secrets to permanent curl examples.
Review:
  [ ] Before action: agent identity, applicable policy, bounded authority, human approval.
  [ ] During action: actual retained steps/results, not a proposed plan or heartbeat.
  [ ] Terminal state: completed/denied/failed/expired/interrupted; missing is a gap.
  [ ] Receipt source/integrity, sequence/chain continuity, freshness, and owner binding.
  [ ] Canonical compliance references and mapping review state.
  [ ] Missing/unsupported adapters and relay acknowledgement are NOT_READY, not silent success.
Draft CMMC/NIST mappings are provisional, require human review, and do not satisfy controls or certify anything. Pi 1 credential-authenticated acknowledgement is not a node-signed result. Passive evidence does not prove execution. Unsupported SpiderClaw owner binding remains a visible gap.

8. PRODUCTION ACCEPTANCE / RECOVERY — DO NOT SKIP
  [ ] Preserve the operational checkout and host-local configuration; never git reset --hard over field edits.
  [ ] Back up PostgreSQL, local journals/audit receipts, public enrollment metadata, and protected credential stores using the host's approved encrypted backup procedure. Never export keys/secrets to this repository.
  [ ] Validate backup restoration before an upgrade; retain rollback/recovery material.
  [ ] Verify exact-byte release inventory plus independent release signatures and pinned trust roots.
  [ ] Require real Mac signing/notarization/Gatekeeper acceptance and ARM64 Pi hardware acceptance.
  [ ] Check each host separately, then Hub-to-Pi/Edge communication and authenticated roster continuity.
  [ ] Reboot each host and verify supervisor recovery, configured local model, enrollment, journal, and receipt delivery.
  [ ] Review denied/failed/interrupted cases, not only successful paths.
  [ ] No READY/customer-secure/compliant claim until the required runtime, governance, signature, and target evidence exists.

CURRENT BOUNDARIES
No installer, node enrollment, active scan, customer installation, or production publication was executed for this preparation. Source/integrity tests are not target-host proof. Accepted signed native media, trusted network origins, complete SpiderClaw owner-bound action/receipt bridging, and application-by-application enforcement still require real evidence.
The requirement is now the default baseline; implementation coverage and proof remain separately visible. Capabilities may or may not require updates / revision as operational data arrives.
`;
const out = path.join(root, ".agents/outputs/sovereign-installation");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "production-dry-run-checklist.txt"), text);
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
fs.writeFileSync(path.join(out, "production-dry-run-checklist.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Guardian Posse Installation Dry Run</title><style>body{max-width:1000px;margin:36px auto;padding:0 20px;background:#f7faf9;color:#172b2b;font:16px/1.5 system-ui}header{position:sticky;top:0;background:#f7faf9;padding:12px 0;border-bottom:1px solid #bbb;display:flex;justify-content:space-between;gap:16px}button{padding:10px 18px;border:0;border-radius:5px;background:#145d54;color:white;font:inherit;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:white;border:1px solid #c7d6d1;border-radius:8px;padding:24px;font:14px/1.6 ui-monospace,monospace}.status{color:#8c4a0d;font-weight:600}</style><header><strong>Guardian Posse — installation notes</strong><button id="copy">Copy all notes</button></header><p class="status">Read-only diagnostics ready. Native production release remains unqualified.</p><pre id="notes">${escape(text)}</pre><script>document.getElementById("copy").onclick=async()=>{try{await navigator.clipboard.writeText(document.getElementById("notes").textContent);document.getElementById("copy").textContent="Copied";}catch{const r=document.createRange();r.selectNodeContents(document.getElementById("notes"));const s=getSelection();s.removeAllRanges();s.addRange(r);document.getElementById("copy").textContent="Select and copy notes";}};</script></html>`);
console.log("Exported .agents/outputs/sovereign-installation/production-dry-run-checklist.txt and .html");