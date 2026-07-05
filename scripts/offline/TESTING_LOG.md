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

#### NOTED — Finder double-click opens correct Terminal window (cannot be tested in sandbox)

When `start.command` is double-clicked in Finder, macOS opens
Terminal.app (or whatever the user's default `.command` handler is) and
runs the script. The script inherits a fresh environment with no active
`pnpm` or `node` shims beyond what the user's `~/.zshrc`/`~/.bash_profile`
exports. Confirm that `node`, `pnpm`, and `brew` are all found in that
environment. If `brew` is not on the default PATH for Terminal.app
(common for ARM Homebrew at `/opt/homebrew/bin`), `start.sh` will silently
fail the `brew services start` calls (they use `|| true` so will not abort,
but services won't start). Installation notes should remind users to have
Homebrew's bin in their shell profile PATH.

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

### Summary

All static checks pass. One documentation bug was fixed (stale port 5000
reference in README). The scripts themselves had already been updated in a
prior pass to fix the port/AirPlay conflict, BSD `xargs -r`, Linux
`createdb` auth, and Ollama systemd double-start. No further code changes
were required.

The remaining open items are all in the "must test on a real machine"
category — Gatekeeper quarantine behaviour on zip-downloaded repos,
Homebrew cask install prompts, real Postgres wait timings, and
Finder-double-click PATH inheritance. These cannot be confirmed from within
the Replit sandbox and need a human tester.
