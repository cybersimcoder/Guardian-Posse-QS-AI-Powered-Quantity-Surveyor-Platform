# Mac Hub: one install, one launcher

Use a current copy of this repository. An older downloaded ZIP will not pick up
launcher or credential fixes made to the workspace automatically.

## Install and start

- Standard offline install: from the repository root, run
  `bash scripts/offline/install.sh`. It creates or updates the owner-only
  `.env.offline`, installs the pnpm workspace, then starts the API, Nucleus
  encoder/decoder, Guardian QS, and all local GP web apps. Re-running the
  installer preserves customized environment values and existing identities.
- Mac fleet Hub install: run `bash scripts/offline/install-mac-hub.sh` from your
  logged-in Mac account. This configures a user `launchd` service that runs
  `start.sh` on login. Don't run another copy of `start.sh` at the same time.
- For a no-network installation, run
  `bash scripts/offline/install-mac-hub.sh --strict-offline`. This mode requires
  PostgreSQL and Ollama to already be running locally, the selected Ollama model
  to already exist, and pnpm to already be installed. Before creating Hub files
  or the local database, it tests a frozen install in a temporary workspace
  containing the repository package manifests, using the local pnpm store. It
  also requires Electron tray dependencies to already be present. Actual
  workspace dependencies are then installed with
  `pnpm install --offline --frozen-lockfile --ignore-scripts`; it will not use
  Homebrew to install packages, pull Ollama models, or provision pnpm.
  It also skips the optional Isabelle installer (which can download JDK and
  Isabelle) and refuses to run npm provisioning. Preload the complete pnpm
  store, prebuilt native binaries, tray dependencies, and model from approved
  media first. The equivalent environment switch is `GP_STRICT_OFFLINE=1`.
  This disables dependency lifecycle hooks, but is not an OS-level network
  sandbox for every program started after installation. Use host egress
  controls when hard isolation is required.
- Day-to-day manual launch (when the service is not already running):
  `bash scripts/offline/start.sh`. Keep that terminal open; Ctrl-C stops the
  services. `bash scripts/offline/start.sh --no-open` leaves the browser closed.
  `CORE_ONLY=1 bash scripts/offline/start.sh` skips sibling web apps.
- Avoid running the separate legacy `start-hub-full.sh` on the same ports:
  it runs its own development server and can conflict with the offline launcher.

The local Hub dashboard is `http://localhost:5173`. LSOA's **Guardian Hub**
field uses the API instead: `http://127.0.0.1:8080/api` (or the API port shown
by `start.sh`). The local web apps are served by the same launcher on ports
5174, 5176–5184. AutoSpec and the LSOA product page are web apps; the native
LSOA GUI itself remains a separate desktop process. The reference slide deck
is not part of Hub startup.

## Credentials and notes

The Mac installer and launcher run
`node scripts/offline/provision-nucleus-credentials.mjs`. This creates distinct
Ed25519 encoder and decoder identities **only if absent**, then verifies the
files on each subsequent run. The public PEM and enrollment request for each
role, plus detailed notes, live under `.nucleus/credentials/` (ignored by Git).
The private PKCS#8 PEM is kept in the logged-in user's macOS Keychain, not in
`.env.offline`. Never copy the private key, queue key, or credential state to a
different host, and never delete a partial bundle to force a new key: resolve
the failure without rotating the identity.

**Key creation does not enroll a node.** An authorized operator must review
each public enrollment request and accept it in the Hub before signed field
events can be treated as verified. A `/health` response alone does not prove
credential enrollment or accepted telemetry.

## If the browser is blank or Hub stops

The launcher rebuilds a cached web bundle if it was built for the wrong URL
base; first startup after updating may take longer. It opens the dashboard
only after live readiness checks succeed. If it prints `NOT_READY`, it lists
the failing checks and writes `.guardian-posse/installation-readiness.json`;
the services shut down rather than claim READY. Fix the named failure instead
of editing the receipt or starting extra duplicate terminals.