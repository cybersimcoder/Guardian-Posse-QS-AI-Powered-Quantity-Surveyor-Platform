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

cd "$(dirname "${BASH_SOURCE[0]}")"
./start.sh
