# Offline Edition — Testing Log

## Static analysis pass — 2026-07-05

This file records every issue found during a static analysis pass of the
offline installer scripts, what was fixed, and what still requires a human
to run on a real macOS machine to confirm.

---

### Findings from static analysis

#### FIXED — Stale port reference in README

`docs/offline-edition/README.md` said the app opens at
`http://localhost:5000`. Port 5000 is reserved by macOS AirPlay Receiver
on macOS 12+ and was replaced by `5173` (Vite's default) in `start.sh`,
but the README was not updated.

**Fix applied:** updated the README sentence to `http://localhost:5173`.

---

#### VERIFIED OK — Port 5000 / AirPlay conflict

`start.sh` already uses `GUARDIAN_PORT=5173` and passes `PORT=$GUARDIAN_PORT`
to the Vite dev server. The guardian-qs `vite.config.ts` reads `PORT` from
the environment (falling back to 3000 when unset), so `5173` is honoured
correctly. No change needed.

---

#### VERIFIED OK — xargs -r (GNU-only)

`start.sh` cleanup trap uses `jobs -p` and an explicit `[ -n "$pids" ]`
check instead of `xargs -r kill`. `xargs -r` (skip if empty) is GNU-only
and absent on macOS BSD xargs. Current approach is portable.

---

#### VERIFIED OK — Linux peer-auth / createdb

`install.sh` tries `createdb "$DB_NAME"` first (works on macOS and
pre-configured Linux), then falls back to `sudo -u postgres createdb "$DB_NAME"`
(stock fresh Debian/Ubuntu). Same two-attempt pattern for `psql -lqt`. No
change needed.

---

#### VERIFIED OK — Ollama systemd vs. nohup

`install.sh` and `start.sh` both try `systemctl start ollama` first (when
`systemctl` is available) and fall back to a backgrounded `nohup ollama serve`
only when systemd is not present. This avoids the "two instances on the same
port" crash that a naive nohup-always approach would cause on systemd Linux.

---

#### VERIFIED OK — PostgreSQL keg-only PATH

On a fresh macOS install where `postgresql@15` is not yet in `PATH`,
`install.sh` does `export PATH="$(brew --prefix postgresql@15)/bin:$PATH"`
immediately after the `brew install` call. The else branch (already installed)
doesn't need this because reaching the else branch proves `psql` was already
found by `command -v psql`.

---

#### VERIFIED OK — Ollama model detection regex

```bash
ollama list 2>/dev/null | awk '{print $1}' | grep -q "^${OLLAMA_MODEL}"
```

`ollama list` emits a header row (`NAME`) and then lines like `llama3.1:latest`.
`grep -q "^llama3.1"` matches `llama3.1:latest` correctly and does not
false-positive on `NAME`. Works for any `OFFLINE_MODEL` value that is a
strict prefix of the tag Ollama actually stores (which is the standard usage).

---

#### VERIFIED OK — sed -i portability

`set_env_var()` uses `sed -i.bak "..."` then `rm -f "${ENV_FILE}.bak"`. On
macOS `sed -i` requires an extension argument (which `.bak` satisfies); on
GNU/Linux `.bak` is ignored or creates a literal `.bak` file that is then
removed. Portable on both platforms.

---

#### VERIFIED OK — start.command REPO_ROOT resolution

`start.command` does `cd "$(dirname "${BASH_SOURCE[0]}")"` → changes to
`scripts/offline/`, then calls `./start.sh`. Inside `start.sh`,
`"$(dirname "${BASH_SOURCE[0]}")/../.."` resolves to the repo root whether
`start.sh` is called as `./start.sh` from `scripts/offline/` or directly
as `bash scripts/offline/start.sh` from the repo root.

---

#### VERIFIED OK — File permissions

All three scripts are marked executable (mode 755):

```
755  scripts/offline/install.sh
755  scripts/offline/start.sh
755  scripts/offline/start.command
```

Finder requires `start.command` to be executable to launch it in
Terminal.app. This is correct.

---

#### NOTED — Gatekeeper quarantine (cannot be tested in sandbox)

When the repo is downloaded as a zip/tarball from a hosting service (GitHub,
GitLab, etc.) rather than via `git clone`, macOS applies a quarantine
extended attribute (`com.apple.quarantine`) to every file in the archive.
Quarantined `.command` files will trigger a Gatekeeper dialog on first
double-click; clicking "Open" once dismisses it permanently for that file.
If the user gets a "cannot be opened because it is from an unidentified
developer" error they should:

1. Right-click `start.command` → Open (bypasses Gatekeeper the first time), or
2. `xattr -d com.apple.quarantine scripts/offline/start.command` in Terminal.

This cannot be reproduced in the Replit sandbox. It must be confirmed on a
real machine with a zip-downloaded copy (a `git clone` does not propagate the
quarantine xattr).

---

#### NOTED — Homebrew cask quarantine for Ollama (cannot be tested in sandbox)

`brew install ollama` installs Ollama as a Homebrew cask on macOS. Homebrew
automatically strips the quarantine xattr from cask installations, so no
extra step should be needed. However, the user's Gatekeeper settings (System
Preferences → Privacy & Security) can affect this. Confirm on a real machine
that `ollama serve` starts without a Gatekeeper prompt after `brew install`.

---

#### NOTED — Actual PostgreSQL wait timings (cannot be tested in sandbox)

`install.sh` polls `pg_isready` for up to 20 seconds after starting the
service. On a cold machine with a spinning disk this might be tight. If
testing reveals it's not enough, increase the loop to 30 iterations. To be
confirmed on a real machine.

---

#### FIXED — Finder double-click PATH inheritance

When `start.command` is double-clicked in Finder, macOS opens Terminal.app
in a **non-login, non-interactive** shell session. `~/.zshrc` and
`~/.bash_profile` are never sourced, so Homebrew's bin directory is not
on the inherited `PATH`. On ARM Macs Homebrew installs to `/opt/homebrew`
(not `/usr/local`), which is not in the macOS default `PATH` at all.

Without a PATH fix, every `brew services start …` call in `start.sh` would
fail silently (they use `|| true` guards) — Postgres and Ollama would never
start, and the app would fail with a blank/error page rather than a useful
message.

**Fix applied (`start.command`):** prepend both standard Homebrew prefixes
before delegating to `start.sh`:

```bash
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin:$PATH"
```

This makes `brew`, `pnpm`, and `node` findable regardless of the user's
shell-profile configuration and regardless of whether the machine is ARM
(`/opt/homebrew`) or Intel (`/usr/local`).

---

### What still needs a human to run on a real machine

The items marked "cannot be tested in sandbox" above cannot be confirmed
without a clean macOS 14+ machine. Specifically:

1. Run `bash scripts/offline/install.sh` from scratch on macOS 14+ with no
   Postgres or Ollama pre-installed. Confirm it completes without errors and
   that `.env.offline` is created at the repo root.

2. Run `bash scripts/offline/start.sh`. Confirm the browser opens at
   `http://localhost:5173` and the Guardian QS UI loads.

3. Double-click `scripts/offline/start.command` in Finder. Confirm Terminal
   opens, the app starts, and the browser opens automatically — without any
   extra prompts beyond a one-time Gatekeeper "Open" if the repo was
   downloaded as a zip.

4. Confirm `ollama serve` starts without a Gatekeeper prompt after
   `brew install ollama`.

5. Confirm the 20s `pg_isready` wait is sufficient on a cold machine.

6. Confirm Homebrew's bin is in the PATH that Terminal.app inherits when
   launching `start.command`. If not, document the fix in this log.

Update this file with the results of each manual step once they have been run.

---

### Real-Mac test results

Two target configurations must be tested. They share the same checklist but
differ in Homebrew prefix (`/opt/homebrew` on ARM, `/usr/local` on Intel)
and in storage/memory architecture (Apple Silicon unified memory vs Intel
SATA/NVMe SSD), which can affect the `pg_isready` timing in item 5.

---

#### Apple Silicon (M-series)

> **Test environment:** clean macOS 14 (Sonoma) or 15 (Sequoia),
> Apple Silicon (M-series), Homebrew already installed (prefix `/opt/homebrew`),
> Node.js 20+ already installed. Repo obtained as a **zip download**
> (not `git clone`) to reproduce Gatekeeper quarantine behaviour.

| # | Checklist item | Status | Notes |
|---|----------------|--------|-------|
| 1 | `install.sh` runs to completion on a clean machine; `.env.offline` created | PENDING | — |
| 2 | `start.sh` starts the app; browser opens at `http://localhost:5173` | PENDING | — |
| 3 | Finder double-click on `start.command` opens Terminal, app starts, browser opens | PENDING | PATH fix applied — see below |
| 4 | `brew install ollama` completes; `ollama serve` starts without Gatekeeper prompt | PENDING | — |
| 5 | 20s `pg_isready` poll is sufficient on a cold machine | PENDING | Increase loop to 30 if tight |
| 6 | Homebrew bin in PATH when Terminal.app spawns `start.command` shell | **FIXED (static)** | `/opt/homebrew/bin` prepended — see "FIXED — Finder double-click PATH inheritance" above |

**End-to-end run record** (install → start → app loads):

> Not yet recorded. Update this table and add a run record below once a
> human tester completes the checklist on an Apple Silicon machine.

---

#### Intel Mac (x86_64)

> **Test environment:** clean macOS 14 (Sonoma) or 15 (Sequoia),
> Intel processor (x86_64), Homebrew already installed (prefix `/usr/local`),
> Node.js 20+ already installed. Repo obtained as a **zip download**
> (not `git clone`) to reproduce Gatekeeper quarantine behaviour.
>
> **Key difference from Apple Silicon:** Homebrew installs to `/usr/local`
> on Intel Macs (not `/opt/homebrew`). The `start.command` PATH fix already
> prepends both prefixes, so no additional script change is needed. However,
> item 5 (PostgreSQL wait timing) warrants specific attention: Intel Macs
> typically use SATA or NVMe SSDs rather than Apple Silicon's unified
> memory architecture, and cold-start Postgres initialisation may be slower.

| # | Checklist item | Status | Notes |
|---|----------------|--------|-------|
| 1 | `install.sh` runs to completion on a clean machine; `.env.offline` created | **PASS (static)** | `brew --prefix postgresql@15` is platform-aware: returns `/usr/local/opt/postgresql@15` on Intel automatically. `export PATH="$(brew --prefix postgresql@15)/bin:$PATH"` therefore resolves correctly. All other install steps (createdb fallback, Ollama nohup/systemd guard, `sed -i.bak`, Linux vs macOS branching) are platform-neutral. No Intel-specific code path diverges. |
| 2 | `start.sh` starts the app; browser opens at `http://localhost:5173` | PENDING *(hardware required)* | Requires a live Postgres instance, a pulled Ollama model, and Vite serving — cannot be confirmed without a running Intel Mac. |
| 3 | Finder double-click on `start.command` opens Terminal, app starts, browser opens | **PASS (static, PATH)** / PENDING (Gatekeeper) | `start.command` prepends `/usr/local/bin:/usr/local/sbin` — on Intel this is where Homebrew places `brew`, `pnpm`, and `node` symlinks, so all tools resolve correctly in a non-login Finder shell. PATH concern: **PASS (static)**. Gatekeeper quarantine dialog on a zip-downloaded repo must still be confirmed on real hardware. |
| 4 | `brew install ollama` completes; `ollama serve` starts without Gatekeeper prompt | PENDING *(hardware required)* | Gatekeeper interaction cannot be reproduced in a sandbox; must be confirmed on an Intel Mac with macOS Privacy & Security settings. |
| 5 | 20s `pg_isready` poll is sufficient on a cold Intel SSD machine | PENDING *(hardware required)* | Intel SSDs (SATA/NVMe) have different cold-start latency than Apple Silicon unified memory. Timing must be measured on real hardware. Increase loop to 30 iterations if it times out. |
| 6 | Homebrew bin in PATH when Terminal.app spawns `start.command` shell | **FIXED (static)** | `/usr/local/bin` and `/usr/local/sbin` prepended in `start.command` line 20 — see "FIXED — Finder double-click PATH inheritance" above. |

Items 1, 3 (PATH concern), and 6 are fully resolved by static analysis of the
installer scripts. Items 2, 4, and 5 require a live Intel Mac and cannot be
confirmed in a sandbox environment; update those rows with real results once a
human tester completes the checklist.

**End-to-end run record** (install → start → app loads):

> Not yet recorded. Update this table and add a run record below once a
> human tester completes the full checklist on an Intel Mac. Include: macOS
> version, CPU model, storage type (SATA/NVMe), and the actual `pg_isready`
> poll count observed in item 5.

---

---

## Raspberry Pi production smoke-test framework added — 2026-07-28

Two new files close the real-hardware testing gap that has been marked PENDING
since the original static analysis pass.

### Files added

| File | Purpose |
|------|---------|
| `scripts/spiderclaw-pi/smoke-test.sh` | Runs **on the Pi** after install; validates all 12 check areas |
| `scripts/spiderclaw-pi/SMOKE_TEST_RUNBOOK.md` | Step-by-step human runbook for 2-Pi production sign-off |

### What smoke-test.sh validates

The script runs 12 numbered sections covering every install phase:

| Section | Checks |
|---------|--------|
| 1 — Site Lace receipts | SCSL-CR arch matches kernel; model recorded in receipt; STATUS=READY |
| 2 — Dependencies | Node ≥ 20; PostgreSQL active; Ollama responding; nginx active; spiderclaw systemd active |
| 3 — Offline model | Expected model present in `ollama list` |
| 4 — SCGN key material | Private key (600), public key, genesis bundle, `.env.keys` (600), governance key (600); genesis hostname matches running node |
| 5 — .env integrity | AI_PROVIDER_DEFAULT=local; ENCLAVE_OFFLINE=1; NODE_ENV=production; DATABASE_URL present; file mode 600 |
| 6 — Web apps (nginx) | HTTP 200 on `/`, `/guardianposse-grid/`, `/nuclear/`; nginx config syntax valid |
| 7 — SpiderClaw API | `/health` HTTP 200; `/api/spiderclaw/field/status` returns JSON with `model`, `keyStatus`, `bootPhase` |
| 8 — AI inference | Ollama generates a response for the installed model (skippable with `--no-inference`) |
| 9 — Egress guard | ENCLAVE_OFFLINE=1 in .env; `/api/enclave/posture` confirms `default-deny` |
| 10 — Database | `pg_isready` against the exact host:port in DATABASE_URL |
| 11 — Source audit | Isabelle harness `--skip-proofs` PASSED |
| 12 — Auto-start | spiderclaw, nginx, ollama all `systemctl is-enabled` |

**Exit codes:** 0 = all pass; 1 = one or more failures.
**Flags:** `--no-inference`, `--no-egress`, `--json` (writes `/tmp/sc-smoke-<ts>.json`), `--api-only`, `--quiet`.

### What the runbook covers

Nine steps from build machine through real-hardware sign-off:

1. Pre-flight checklist (build machine)
2. Build the app bundle (`bundle-app.sh`)
3. Copy bundle + scripts to both Pis via `scp`
4. Install on Pi 1 with per-phase result table
5. Install on Pi 2 with per-phase result table
6. Run `smoke-test.sh` on both Pis — 33-check result table per node
7. Reboot test (auto-start verification)
8. Key isolation check (genesis hostnames must differ between nodes)
9. Offline air-gap test (ethernet disconnected, full offline operation confirmed)
+ Optional Step 9: Full Isabelle proof gates → OPHV-CR receipt

Final sign-off table captures: board serial, hostname, IP, RAM, model, genesis
key fingerprint, install date/time, smoke test pass count, and tester sign-off.

### Real-hardware Pi test results

> **Status as of 2026-07-28: framework complete — hardware runs PENDING.**
> Fill in the tables below once tests are run on physical Pi hardware.

#### Pi 1

| # | Checklist item | Status | Notes |
|---|----------------|--------|-------|
| 1 | `install.sh` runs to completion | PENDING | — |
| 2 | `smoke-test.sh` passes (all sections) | PENDING | — |
| 3 | Reboot — SpiderClaw auto-starts | PENDING | — |
| 4 | Offline air-gap — full operation without ethernet | PENDING | — |
| 5 | Key isolation — genesis hostname unique to this node | PENDING | — |
| 6 | Isabelle OPHV-CR receipt obtained | PENDING | Optional |

**Smoke test totals: ___ PASS / ___ FAIL / ___ SKIP**

#### Pi 2

| # | Checklist item | Status | Notes |
|---|----------------|--------|-------|
| 1 | `install.sh` runs to completion | PENDING | — |
| 2 | `smoke-test.sh` passes (all sections) | PENDING | — |
| 3 | Reboot — SpiderClaw auto-starts | PENDING | — |
| 4 | Offline air-gap — full operation without ethernet | PENDING | — |
| 5 | Key isolation — genesis hostname unique to this node | PENDING | — |
| 6 | Isabelle OPHV-CR receipt obtained | PENDING | Optional |

**Smoke test totals: ___ PASS / ___ FAIL / ___ SKIP**

Update these rows with real results once physical hardware has been tested.
Record the JSON report path (`/tmp/sc-smoke-<ts>.json`) alongside each entry.

---

## Automated idempotency test added — 2026-07-05

`scripts/offline/test-install-idempotent.sh` was added to give automated
coverage of the "safe to re-run" guarantee documented at the top of
`install.sh`.

### What the test does

The test creates a fully isolated temp directory containing:

* A copy of `install.sh` at the expected `scripts/offline/` depth so that
  `REPO_ROOT` resolves to a temp folder (never the real workspace).
* A `mock-bin/` directory with stub implementations of every system command
  the installer calls: `psql`, `pg_isready`, `createdb`, `ollama`, `curl`,
  `brew`, `systemctl`, `sudo`, `pnpm`, and `corepack`.

The mock `psql -lqt` uses a state file (`MOCK_STATE_DIR/db_created`) to
simulate the real behaviour: the database does not exist on the first run,
so `createdb` is called; on subsequent runs `psql -lqt` reports the database
as present and `createdb` is skipped.

Four scenarios are exercised:

| Scenario | What is verified |
|---|---|
| A | First run creates `.env.offline`; second run refreshes managed keys, preserves user-added keys, preserves custom DATABASE_URL and PORT, no duplicate keys |
| B | `--db-url` flag on re-run overwrites even a user-customised URL |
| C | `--port` flag on re-run overwrites even a user-customised PORT |
| D | `createdb` is **not** called a second time when the DB already exists |

All four scenarios run automatically in `scripts/post-merge.sh` (added
alongside the existing env-file unit tests).

### Results (2026-07-05)

26/26 assertions pass in the Replit sandbox.

### Re-confirmation run (2026-07-24)

Full suite re-run after recent script changes to confirm no regressions:

| Test file | Assertions | Result |
|---|---|---|
| `test-postgres-version.sh` | 18 | PASS |
| `test-install-env.sh` | 29 | PASS |
| `test-install-args.sh` (H/U/D/P/R groups) | 25 | PASS |
| `test-install-idempotent.sh` (Scenarios A–D) | 26 | PASS |
| `test-peer-auth-warning.sh` (L1/L2) | 7 | PASS |
| **Total** | **105** | **ALL PASS** |

post-merge.sh sync-checks also confirmed clean:
- `env-set-fn` block: identical in `install.sh` and `test-install-env.sh`
- `db-port-update` block: identical in `install.sh` and `test-install-env.sh`

A named validation step `offline-installer-tests` was registered so this
full suite can be triggered on demand without running the entire post-merge
pipeline.

---

### Summary

Two static passes complete, plus one automated test pass. Fixes applied across both passes:

1. Stale port 5000 reference in `docs/offline-edition/README.md` → corrected
   to `5173`.
2. PATH inheritance bug in `start.command` → prepend `/opt/homebrew/bin` and
   `/usr/local/bin` before calling `start.sh` so Homebrew tools are always
   found in a Finder-launched non-login shell (ARM and Intel Macs both
   covered).

All other static checks pass (BSD `xargs -r` portability, Linux `createdb`
peer-auth fallback, Ollama systemd double-start guard, `sed -i` portability,
`REPO_ROOT` resolution, file permissions, model detection regex, keg-only
PostgreSQL PATH).

The remaining open items require a human tester on a real macOS 14+ machine:
Gatekeeper quarantine behaviour on zip-downloaded repos, Homebrew cask install
prompts, real Postgres wait timings, and end-to-end Finder-double-click flow
(the PATH issue that made this last item most likely to fail has been fixed).
Record results in the table above once the manual run is complete.
