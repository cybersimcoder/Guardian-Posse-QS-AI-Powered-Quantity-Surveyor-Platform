# Smoke Test — Offline App Window Survives Server Restarts

**File:** `scripts/offline/macos-app/smoke-test-reconnect.md`  
**Covers:** `did-fail-load` reconnect logic in `main.js` → `openAppWindow()`

---

## Prerequisites

- macOS machine with the offline app built/launched via `electron .` from this directory
- Guardian Posse servers running (guardian-qs on port 5000, api-server on port 8080)
- Terminal access to send signals to the server process

---

## Scenario 1 — Server crash → automatic reconnect

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Launch the app (`electron .`). Wait for the Guardian Posse window to open and display the app. | Window shows the app at `http://localhost:5173`. |
| 2 | In a separate terminal, kill the guardian-qs process: `kill $(lsof -ti:5000)` | — |
| 3 | Immediately observe the Electron window. | Within ~1 second the window transitions to the **"Reconnecting…"** overlay (dark background, spinner, "Attempt 1 of 30" counter). The bare Chromium `ERR_CONNECTION_REFUSED` page does NOT appear. |
| 4 | Restart the server: `cd <repo-root> && bash scripts/offline/start.sh --no-open` | — |
| 5 | Wait up to 10 seconds. | The window automatically reloads and shows the Guardian Posse app again. The attempt counter resets to 0 (no overlay on next successful load). |

---

## Scenario 2 — Max retry exhaustion

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Kill the server as in Scenario 1, Step 2. | Window shows the reconnecting overlay. |
| 2 | Leave the server stopped. Wait ~62 seconds (30 attempts × 2 s). | Overlay transitions to the **failure state**: spinner turns red, message "Could not reach the local server after multiple attempts", and a **Retry now** button appears. |
| 3 | Click **Retry now**. | `window.location.reload()` runs in the overlay page; a new `did-fail-load` cycle begins, attempt counter restarts at 1. |

---

## Scenario 3 — Brief restart (server restarts within the retry window)

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Kill the server. Observe the reconnecting overlay. | — |
| 2 | Within 10 seconds (before attempt 5), restart the server. | The next scheduled `loadURL(APP_URL)` call succeeds; the window loads the app normally. The overlay disappears. |

---

## Scenario 4 — Window closed during reconnect, then reopened

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Kill the server. Observe the reconnecting overlay. | — |
| 2 | Close the Electron window (⌘W). | Window closes. Pending retry timer is cancelled (no zombie timers). |
| 3 | Click **Open Guardian Posse** in the tray menu. | A new window opens; reconnect attempt counter is reset to 0. Reconnect cycle starts fresh. |

---

## Scenario 5 — Tray > Open while reconnecting — focuses existing window, no second window opens

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Kill the server. Observe the reconnecting overlay in the main window. | Window shows the reconnecting overlay (dark background, spinner, attempt counter). The reconnect retry timer is ticking in the background. |
| 2 | While the overlay is visible, click the tray icon and choose **Open Guardian Posse**. | `focusOrOpenAppWindow()` fires. Because `mainWindow` exists and is not destroyed, the function takes the focus-existing-window branch — it does **not** call `openAppWindow()`. |
| 3 | Observe the window count. | Only **one** Guardian Posse window exists. The reconnecting overlay is still showing; no second window opened. |
| 4 | Restart the server. | The reconnect loop (already running in the original window) succeeds; the window loads the app normally. |

**Why this works:** `focusOrOpenAppWindow()` guards on `mainWindow && !mainWindow.isDestroyed()`. During the reconnect cycle `mainWindow` is still a live, non-destroyed `BrowserWindow` — it is merely displaying a local `file://` page. The guard is therefore satisfied regardless of which URL the window is currently loading, so no second window is ever created.

---

## Scenario 6 — First-run install → clean reconnect state on first window open

This scenario covers the **installer → startServers → openAppWindow** path that runs
only on a fresh machine where `.env.offline` does not yet exist.

### Key properties to verify

| Property | Where it is enforced |
|----------|----------------------|
| `reconnectAttempts` is 0 when the window first opens | `openAppWindow()` resets the counter unconditionally on every new window |
| `reconnectTimer` is `null` when the window first opens | `openAppWindow()` calls `clearTimeout(reconnectTimer)` before creating the `BrowserWindow` |
| If guardian-qs is slow to become ready, `waitForServer()` waits (up to 90 s) before opening the window | `startServers()` polls the URL before calling `openAppWindow()` |
| If guardian-qs responds to `waitForServer` but then briefly drops the first `loadURL`, the reconnecting overlay appears (not a blank Chromium error page) | `did-fail-load` listener in `openAppWindow()` fires on `ERR_CONNECTION_REFUSED` and calls `scheduleReconnect()` |

### Manual walkthrough (requires a macOS build environment)

| Step | Action | Expected result |
|------|--------|----------------|
| 1 | Ensure `.env.offline` does **not** exist in the repo root: `rm -f .env.offline` | — |
| 2 | Launch the app: `electron .` from `scripts/offline/macos-app/` | The **First-Run Setup** window opens. The main app window does **not** appear yet. |
| 3 | Allow the installer to run to completion. | "Setup complete." message appears in the setup window. |
| 4 | Observe Electron's DevTools console (View → Toggle Developer Tools) on the setup window as the installer finishes. | No `reconnectAttempts` increment messages. `reconnectTimer` is `null`. |
| 5 | After the installer exits with code 0, `startServers()` begins polling. Temporarily block guardian-qs from starting by commenting out its launch in `start.sh`, wait 5–10 seconds, then re-enable it. | No app window appears yet. No error dialog until the 90-second `waitForServer` deadline. |
| 6 | Once guardian-qs is reachable, `waitForServer()` resolves and `openAppWindow()` is called. | The setup window closes automatically (after a 1.5 s grace period). The main app window opens showing the Guardian Posse UI. |
| 7 | In DevTools for the newly opened main window, run: `require('electron').ipcRenderer` — or observe the console — to confirm no reconnect cycles fired. | `attempt-line` text node in `reconnecting.html` was never rendered; the app loaded directly. |

### Simulated slow-start variant (no Electron required)

Run the CI-friendly Node.js simulation script that replays the `waitForServer` +
`openAppWindow` reconnect-state lifecycle without a GUI:

```sh
# From the repo root
node scripts/offline/macos-app/simulate-first-run-slow-start.mjs
```

The script:
1. Confirms `reconnectAttempts` and `reconnectTimer` start at their zero values.
2. Starts a minimal HTTP server that responds only **after a configurable delay**
   (default 5 s) — simulating guardian-qs being slow to start after the installer.
3. Runs the same `waitForServer` polling loop used in `main.js`.
4. Asserts that polling eventually resolves `true` and that no reconnect counter was
   incremented before the server came up (because `openAppWindow` is not called until
   `waitForServer` resolves).
5. Exits 0 on success, 1 on failure.

Expected output (success path):

```
[simulate-first-run] reconnect state before openAppWindow: attempts=0 timer=null ✓
[simulate-first-run] Server will become ready in 5000 ms…
[simulate-first-run] waitForServer resolved: ok=true after ~5 s ✓
[simulate-first-run] reconnect state still clean at openAppWindow call: attempts=0 timer=null ✓
[simulate-first-run] All assertions passed.
```

---

## What the code does (for reviewers)

`openAppWindow()` in `main.js` now:

1. Resets `reconnectAttempts` and clears any pending `reconnectTimer` each time a fresh window is created.
2. Registers a `did-fail-load` listener that:
   - Ignores sub-frame failures and failures for URLs other than `APP_URL`.
   - Ignores non-connection error codes (so a genuine 404 or JS error does not trigger retries).
   - Calls `scheduleReconnect()` for the matching `CONNECTION_ERROR_CODES` set (`-102`, `-7`, `-100`, `-101`, `-104`, `-106`, `-21`).
3. `scheduleReconnect()`:
   - Increments the counter and immediately loads `reconnecting.html?attempt=N&max=30` (served from the local filesystem — no server needed).
   - After `RECONNECT_DELAY_MS` (2 000 ms) calls `mainWindow.loadURL(APP_URL)` again.
   - Stops scheduling after `RECONNECT_MAX_ATTEMPTS` (30); the overlay page switches to its failure state automatically.
4. Registers a `did-navigate` listener that resets the counter and cancels the timer whenever a successful navigation to `APP_URL` occurs.
5. Clears the timer in the `closed` handler so no timers outlive their window.
