# Smoke Test — Mid-Install Interruption Recovery

**File:** `scripts/offline/macos-app/smoke-test-install-recovery.md`  
**Covers:** `firstRunNeeded()` in `main.js`, `install.sh` step ordering, and the
recovery path when the installer is cancelled or killed mid-way.

---

## Background — Why partial installs are dangerous

`firstRunNeeded()` in `main.js` uses a single sentinel check:

```js
function firstRunNeeded() {
  return !fs.existsSync(ENV_FILE);   // ENV_FILE = <repo-root>/.env.offline
}
```

`install.sh` writes `.env.offline` at **step 4** of 6 total steps:

| Step | What it does | Creates/modifies |
|------|-------------|-----------------|
| 1 | Check Node.js + pnpm | nothing in repo |
| 2 | Install / start PostgreSQL | nothing in repo |
| 3 | Install / start Ollama; pull model | nothing in repo |
| **4** | **Write / merge `.env.offline`** | **`.env.offline` ← sentinel** |
| 5 | `pnpm install` (workspace deps) | `node_modules/` across workspace |
| 6 | `pnpm --filter @workspace/db run push` (schema) | database tables/columns |

If the installer is interrupted **after step 4** but before steps 5–6 complete,
`.env.offline` exists, so `firstRunNeeded()` returns `false` and the installer
**will not run again on next launch**.  The app then tries to start servers whose
dependencies or database schema are missing, and fails silently or with cryptic
Node.js `MODULE_NOT_FOUND` / Postgres relation-not-found errors.

---

## What a partial install looks like

### Case A — Killed before step 4 (safe)

`.env.offline` does **not** exist.  `firstRunNeeded()` returns `true`.  
**Result:** next launch shows the First-Run Setup window and runs the installer
again.  No user action needed.

### Case B — Killed during step 4 (dangerous)

`.env.offline` exists but may be **empty or truncated** (the `cat > "$ENV_FILE"`
heredoc was interrupted mid-write).  `firstRunNeeded()` returns `false`.  
`start.sh` sources the file; environment variables are absent or wrong; servers
crash immediately.

### Case C — Killed after step 4, before `pnpm install` finishes (dangerous)

`.env.offline` is complete.  `node_modules/` is absent or partially written.
`firstRunNeeded()` returns `false`.  Servers fail at startup with
`Error: Cannot find module '...'`.

### Case D — Killed after `pnpm install`, before `pnpm db push` finishes (dangerous)

`.env.offline` is complete.  `node_modules/` is complete.  Database schema is
absent or partially applied.  `firstRunNeeded()` returns `false`.  Servers start
but crash at the first DB query with `relation "..." does not exist` or similar.

---

## Recovery

For all dangerous cases (B, C, D) the recovery path is the same:

```sh
# From the repo root
rm -f .env.offline
```

Then relaunch the app (double-click the `.app` bundle or run `electron .`).
`firstRunNeeded()` will return `true`; the First-Run Setup window will appear
and the installer will run again.

The installer is **idempotent**: it skips steps that are already done
(Homebrew packages already installed, database already exists, env vars already
customised).  Re-running after a partial install is safe and fast — usually only
the interrupted step and anything after it need to redo work.

---

## Scenario 6 — Cancel button mid-install

The setup window has a **Cancel** button that sends `installer-cancel` over IPC.

```js
// main.js
ipcMain.on("installer-cancel", () => {
  stopInstaller();   // SIGTERM → kills the bash process
  stopServers();
  app.quit();
});
```

`bash install.sh` runs with `set -euo pipefail`, so the SIGTERM causes an
immediate hard exit with no cleanup.  Whether `.env.offline` has been written
depends on which step was running when Cancel was pressed.

| Step running when Cancel pressed | `.env.offline` exists? | `firstRunNeeded()` on next launch |
|----------------------------------|----------------------|----------------------------------|
| 1 – Node/pnpm check              | No                   | `true` — setup window re-appears ✓ |
| 2 – PostgreSQL install/start     | No                   | `true` — setup window re-appears ✓ |
| 3 – Ollama install/pull          | No                   | `true` — setup window re-appears ✓ |
| 4 – Writing `.env.offline`       | Maybe (partial/empty)| `false` — **stuck: manual recovery needed** |
| 5 – `pnpm install`               | Yes (complete)       | `false` — **stuck: manual recovery needed** |
| 6 – `pnpm db push`               | Yes (complete)       | `false` — **stuck: manual recovery needed** |

### Manual walkthrough (macOS, requires a build environment)

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Ensure `.env.offline` does **not** exist: `rm -f .env.offline` | — |
| 2 | Launch the app: `electron .` from `scripts/offline/macos-app/` | First-Run Setup window opens. |
| 3 | Watch the setup window progress log. When step 3 (Ollama pull) begins — which can take several minutes — click **Cancel**. | App quits. `.env.offline` does **not** exist (step 4 not yet reached). |
| 4 | Relaunch: `electron .` | First-Run Setup window re-appears. ✓ |
| 5 | Let the installer reach the "Env file" phase (step 4). You will see `-> Created <path>/.env.offline` in the progress log. | `.env.offline` is now written. |
| 6 | Click **Cancel** immediately after seeing that message. | App quits. `.env.offline` **exists**. |
| 7 | Relaunch: `electron .` | **No First-Run Setup window** — app tries to start servers directly. |
| 8 | Observe the result. | Server start fails (missing `node_modules/`); after 90 s `waitForServer` times out and an error dialog appears: *"Guardian Posse did not respond on http://localhost:5173 within 90 seconds."* |
| 9 | From a terminal: `rm -f .env.offline` | — |
| 10 | Relaunch: `electron .` | First-Run Setup window re-appears. Installer runs to completion. App opens normally. ✓ |

---

## Scenario 7 — System shutdown / power cut mid-install

A hard power cut is indistinguishable from a SIGKILL to `bash install.sh`.
No `trap` or cleanup handler runs.

| Interrupted during | File state on reboot | Recovery |
|--------------------|---------------------|---------|
| Steps 1–3 (pre-env) | `.env.offline` absent | Relaunch → setup re-runs automatically ✓ |
| Step 4 write | `.env.offline` empty or partial | `rm -f .env.offline`, then relaunch |
| Step 5 pnpm install | `.env.offline` complete; `node_modules/` partial | `rm -f .env.offline`, then relaunch |
| Step 6 db push | `.env.offline` + `node_modules/` complete; schema partial | `rm -f .env.offline`, then relaunch |

> **Note:** `node_modules/` left in a partial state does not need to be deleted
> manually.  `pnpm install` (re-run by the installer) will detect and repair the
> inconsistency.  Likewise, `pnpm db push` is schema-migration safe and can run
> over a partially-applied schema without data loss.

---

## CI simulation script

A headless Node.js script exercises the sentinel logic and the recovery path
without requiring Electron, a GUI, or `install.sh` to actually run:

```sh
# From the repo root
node scripts/offline/simulate-partial-install.mjs
```

See `scripts/offline/simulate-partial-install.mjs` for details and expected
output.

---

## What the code does (for reviewers)

- **`firstRunNeeded()`** (`main.js:173–175`): single `fs.existsSync` check.
  No content validation.  An empty or corrupt `.env.offline` is treated as
  "install complete".

- **`runInstaller()`** (`main.js:557–594`): spawns `install.sh`; on `close`
  with `code === 0` it calls `startServers()`.  On a non-zero or null exit code
  it shows an error dialog.  The `null` branch (SIGTERM / Cancel) exits silently
  — the setup window closes when the app quits.

- **`ipcMain "installer-cancel"`** (`main.js:711–715`): calls `stopInstaller()`
  (SIGTERM), `stopServers()`, `app.quit()`.  No rollback or cleanup of
  partially-written files.

- **Recovery contract**: removing `.env.offline` is the single authoritative
  reset.  The installer's idempotency makes re-running safe in all cases.
