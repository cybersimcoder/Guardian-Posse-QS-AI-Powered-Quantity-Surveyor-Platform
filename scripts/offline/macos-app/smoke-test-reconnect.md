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
| 1 | Launch the app (`electron .`). Wait for the Guardian Posse window to open and display the app. | Window shows the app at `http://localhost:5000`. |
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
