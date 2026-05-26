# @workspace/field-toolkit

Electron desktop shell that packages the offline-capable portions of
Guardian-QS, Kojie-Tools, and AutoSpec into a single installable
Windows application for DOE field workers.

## Why this exists

Field workers on DOE sites cannot reach our web app — the firewall
blocks it. This installer is the procurement-grade answer: a signed
`.exe` that IT can whitelist, install on the laptop image, and ship
to crews who never need internet to use the calculators.

See `resources/legal/SECURITY-BRIEF.md` for the IT-facing brief.

## Build

```bash
# stage the three web bundles into resources/web/ and compile main process
pnpm --filter @workspace/field-toolkit run bundle

# run the desktop app locally (Linux dev / smoke test)
pnpm --filter @workspace/field-toolkit run dev

# produce a Linux AppImage (validates the packaging pipeline anywhere)
pnpm --filter @workspace/field-toolkit run dist:linux

# produce the real Windows NSIS installer + portable .exe
# REQUIRES: Windows host, OR Linux with Wine, OR our GitHub Actions workflow.
pnpm --filter @workspace/field-toolkit run dist:win
```

## Distribution / code signing

The unsigned build will work but will trigger Windows SmartScreen
"unrecognized publisher" warnings — procurement-killer. For real
distribution:

1. Obtain an EV (Extended Validation) or OV Authenticode certificate
   from DigiCert, Sectigo, SSL.com, etc. EV gives immediate SmartScreen
   reputation; OV builds reputation over downloads.
2. Set repo secrets `WIN_CSC_LINK` (base64-encoded `.pfx`) and
   `WIN_CSC_KEY_PASSWORD`.
3. Push a tag `v0.1.0` — `.github/workflows/release-installer.yml`
   builds and signs the installer on a Windows runner.

## Architecture

```
┌─ Electron main process (src/main.ts) ─────────────────────────┐
│  • binds 127.0.0.1:<random> with express                      │
│  • blocks all non-localhost requests via webRequest filter    │
│  • opens BrowserWindow → http://127.0.0.1:<port>/field-mode   │
└───────────────────────────────────────────────────────────────┘
         │
         ├─ /                → resources/web/guardian/  (guardian-qs)
         ├─ /kojie-tools/    → resources/web/kojie/     (kojie-tools)
         └─ /autospec/       → resources/web/autospec/  (autospec)
```

The three web bundles are built with `VITE_DESKTOP_OFFLINE=true`,
which makes the auth / paywall / download gates short-circuit to
"granted" since the installer itself is the entitlement.
