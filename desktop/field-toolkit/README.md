# @workspace/field-toolkit

Electron shell that bundles **Guardian-QS Field Mode**, **Kojie-Tools**, and
**AutoSpec** into fully-offline Windows, Linux, and macOS packages for DOE
field use.

## Usage

```bash
# Build the three web bundles into resources/web/{guardian,kojie,autospec}
pnpm --filter @workspace/field-toolkit run bundle:web

# Compile the Electron main process
pnpm --filter @workspace/field-toolkit run build:main

# Launch a dev window (Linux/macOS/Windows)
pnpm --filter @workspace/field-toolkit run dev

# Produce a Linux AppImage (CI smoke test of the build pipeline)
pnpm --filter @workspace/field-toolkit run dist:linux

# Produce macOS DMGs for Apple Silicon and Intel (run on macOS)
pnpm --filter @workspace/field-toolkit run dist:mac

# Produce the Windows installer + portable .exe
pnpm --filter @workspace/field-toolkit run dist:win
```

## Architecture

* **Main process** (`src-main/main.ts`) starts an Express server bound to
  `127.0.0.1` on an OS-assigned ephemeral port, mounts each web bundle at
  `/guardian`, `/kojie`, `/autospec`, and points a hardened BrowserWindow
  at the launcher page.
* **Renderer** has node integration disabled, sandboxed, with a CSP that
  forbids remote resources. Navigation outside `127.0.0.1:<port>` is
  rejected at three layers (CSP, `will-navigate`, `webRequest`).
* **Web bundles** are produced with `VITE_DESKTOP_OFFLINE=true`, which
  short-circuits `PaywallGate` (guardian-qs), `DownloadGate`
  (kojie-tools), and the SparkAI cloud calls. The installer **is** the
  entitlement; no auth required offline.

## Procurement / IT review

See `LICENSE.txt` and `SECURITY.md` — both ship inside every package.
The Downloads page at `https://kojie.works/guardian-qs/downloads`
publishes SHA-256 hashes and the IT brief.

## Adding a new bundled artifact

1. Add it to `ARTIFACTS` in `scripts/bundle-web.mjs` with a unique slug
   and a `BASE_PATH=/<slug>/`.
2. Add it to `APPS` in `src-main/main.ts` so the launcher renders a card.
3. Ensure the source artifact respects `VITE_DESKTOP_OFFLINE`.
