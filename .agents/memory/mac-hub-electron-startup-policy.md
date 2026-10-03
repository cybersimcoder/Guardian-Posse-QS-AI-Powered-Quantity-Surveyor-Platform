---
name: Mac Hub Electron startup policy
description: User-approved separation of automatic Hub supervision from manual Electron startup.
---

For the Mac Hub profile, keep the background Hub automatic after sign-in and
make Electron manual. Opening or quitting Electron must not take ownership of
an installed Hub supervisor.

**Why:** The user explicitly selected this policy after Electron appeared
unexpectedly following reboot. The background Hub and fleet must remain
available independently of the desktop UI.

**How to apply:** Preserve native Hub supervision and independent fleet roles.
Do not disable all autostart as a tray fix. An old Electron instance may still
own server children, so a next-login policy change is not permission to quit
it, restart services, or claim successful native acceptance. Keep standalone
desktop-profile ownership separate from the installed Mac Hub profile.