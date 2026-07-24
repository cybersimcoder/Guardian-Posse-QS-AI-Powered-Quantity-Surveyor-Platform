#!/usr/bin/env bash
# Double-click launcher for macOS Finder.
#
# This is a plain shell script with a .command extension, which macOS
# Finder runs in Terminal.app when double-clicked — it is NOT a signed,
# notarized .app bundle (that needs an Apple Developer certificate and a
# native packaging pipeline this repo doesn't have), but it gets you the
# same one-click day-to-day experience: double-click, the app opens.
#
# First time only: run scripts/offline/install.sh from a terminal instead —
# it needs to ask for your password (sudo/Homebrew) at least once, which
# Finder double-click launches can't prompt for interactively.

# Terminal.app launched by Finder double-click runs a non-login, non-interactive
# shell — ~/.zshrc / ~/.bash_profile are NOT sourced.  Homebrew on ARM Macs
# installs to /opt/homebrew (not /usr/local), which is not in the default PATH
# that Finder-opened shells inherit.  Prepend both standard Homebrew prefixes so
# that brew, pnpm, and node are always found, regardless of the user's shell
# profile configuration.
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin:$PATH"

# Guard: fail fast if ollama is still missing after the PATH augmentation above.
# Finder double-click launches inherit a minimal PATH that typically omits the
# Homebrew bin directory; the export above compensates, but if Ollama was never
# installed at all we must say so clearly rather than letting the app time out.
if ! command -v ollama >/dev/null 2>&1; then
  _brew_hint="/opt/homebrew/bin"
  for _cand in /opt/homebrew/bin /usr/local/bin; do
    if [ -x "${_cand}/brew" ]; then _brew_hint="$_cand"; break; fi
  done
  echo >&2
  echo "ERROR: 'ollama' was not found on your PATH." >&2
  echo >&2
  echo "Ollama is required by the offline edition. Install it with Homebrew:" >&2
  echo >&2
  echo "  brew install ollama" >&2
  echo >&2
  echo "Then make Homebrew available in all shells by adding this line to ~/.zprofile" >&2
  echo "and opening a new terminal:" >&2
  echo >&2
  echo "  eval \"\$(${_brew_hint}/brew shellenv)\"" >&2
  echo >&2
  echo "After that, double-click start.command again." >&2
  echo >&2
  echo "Press Enter to close this window."
  read -r _dummy
  exit 1
fi

cd "$(dirname "${BASH_SOURCE[0]}")"
./start.sh
