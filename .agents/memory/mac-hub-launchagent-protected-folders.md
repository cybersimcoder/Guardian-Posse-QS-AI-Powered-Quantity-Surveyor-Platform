---
name: macOS Hub LaunchAgent protected folders
description: The macOS privacy boundary for a Hub service launched from a user-protected directory.
---

A Hub LaunchAgent that starts a repository under a macOS privacy-protected folder
such as Downloads can fail with `Operation not permitted` and repeated exit 126,
including failure to resolve its working directory. This is distinct from a
missing executable bit or a failed LAN connection.

**Why:** A physical Mac's saved static Ethernet profile was correct, but its
LaunchAgent could not read its script under Downloads and its service never
served HTTP. Terminal access to the same folder does not establish background
LaunchAgent access.

**How to apply:** Before changing permissions or network addresses, verify the
LaunchAgent's stderr and effective working directory. Place the entire
installation in an appropriate unprotected owner-controlled location through
a state-preserving local migration, regenerate its absolute-path service
configuration, and test after login/reboot. Do not recommend disabling macOS
privacy protections or treating `chmod +x` as the remedy.