# Kojie Field Toolkit — IT Security Brief

**Audience:** Enterprise / government IT teams evaluating the Kojie
Field Toolkit installer for whitelist approval.

## 1. What it is
A standalone Windows desktop application that bundles a curated set of
engineering, radiological, and quantity-surveying calculators for
field workers. Built on Electron (same runtime as Microsoft Teams,
Slack, Visual Studio Code, GitHub Desktop, and Discord — already
approved in most enterprise environments).

## 2. Network behavior
**The application makes zero outbound network connections.** All
calculators run locally in an embedded Chromium renderer against
static assets shipped inside the installer.

Enforced at three layers:

1. **Build-time:** the bundled web apps are compiled with
   `VITE_DESKTOP_OFFLINE=true`, which strips all `fetch()` calls to
   the SaaS backend (auth, payments, community, analytics) at the
   source level.
2. **Runtime — local server:** an internal HTTP server binds to
   `127.0.0.1` on a random ephemeral port. It does not bind to any
   external interface and cannot be reached from the LAN.
3. **Runtime — request filter:** Electron's session-level
   `webRequest.onBeforeRequest` cancels any request whose URL does not
   start with the local origin. Even if a future build accidentally
   re-introduces a `fetch()` to a remote host, the request is blocked.

You can verify this with Wireshark / netstat / Process Monitor against
a running instance — no DNS lookups, no TCP connects, no UDP.

## 3. File system behavior
- Installer writes to the user's chosen install directory (default
  `%LOCALAPPDATA%\Programs\Kojie Field Toolkit\`).
- Runtime writes only to standard Electron user-data directories for
  window state and cache (`%APPDATA%\Kojie Field Toolkit\`).
- No writes outside the user profile.
- No registry writes outside HKCU's uninstall key.

## 4. Code signing
The release `.exe` is signed with an Authenticode certificate issued
to **Brown Federal Services**. Verify with:

```
signtool verify /pa /v "KojieFieldToolkit-Setup-x.y.z.exe"
```

## 5. Bundled content provenance
- **Guardian-QS Field Mode** — 48 calculators for radiation
  protection, MARSSIM surveys, carpentry, electrical, mechanical,
  safety, and site estimating.
- **Kojie-Tools** — 100+ engineering calculators (nuclear
  decommissioning focus).
- **AutoSpec** — 20+ industrial automation calculators (PSV sizing,
  VFD sizing, SIL/PFD analysis, etc.).

All formulas reference public standards (NRC 10 CFR, EPA 40 CFR, OSHA
29 CFR, MARSSIM NUREG-1575, ASME, IEEE, NEC, NFPA). Source code is
auditable on request under NDA.

## 6. Dependencies
- Electron 33.x (Chromium-based)
- Node.js bundled inside Electron
- Express 4 (local static server only)
- React 19, Vite-built static assets

No native binary modules beyond what Electron ships.

## 7. CMMC / NIST 800-171 alignment
- AC-3 (Access Enforcement): single-user desktop app, runs as the
  invoking user, no privilege escalation.
- SC-7 (Boundary Protection): outbound network blocked by design
  (see §2).
- SI-3 (Malicious Code Protection): code-signed, reproducible build
  from public OSS toolchain.
- AU-2 (Audit Events): Electron's `chrome_debug.log` records
  renderer-side events when DevTools is opened by the user.

## 8. Update mechanism
**There is no auto-update.** Each release is a fresh installer that
must be explicitly downloaded and installed by the user or pushed by
IT (SCCM / Intune / GPO). This is deliberate — auto-updaters that
phone home would defeat the "no network" guarantee.

## 9. Contact
- Security: kojie@kojie.works
- Procurement: jason.brown@brownfederalservices.com
