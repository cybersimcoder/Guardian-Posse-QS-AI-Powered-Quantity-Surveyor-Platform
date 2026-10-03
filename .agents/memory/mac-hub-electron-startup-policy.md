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

A standalone next-login policy utility may be transferred separately from a
complete Hub update, but its delivery must not be described as delivering LAN
fixes or the managed Electron lifecycle.

**Why:** The physical Mac can remain on an older verified baseline while the
workspace contains a much broader source change set. A narrow operator tool
can preserve the working checkout and provide local recovery without
authorizing a runtime cutover.

**How to apply:** Verify its exact private source pin and bytes, state the
startup-only scope, and leave the existing GUI running. Manual reopening and
reboot acceptance still require the complete reviewed runtime update.

Interpret native login-policy output explicitly, and verify recovery by
reading state back rather than relying on successful rollback commands.

**Why:** A physical Mac printed `enabled`/`disabled` instead of boolean values.
A boolean-only reader rejected the postcondition and rolled back an otherwise
valid policy change; its old generic error hid the failed verification step.
The operator subsequently confirmed that the word-format reader verified
the native policy transaction without restarting the Hub.

**How to apply:** Support recognized word and boolean formats, reject unknown
or incomplete output, and report the failed stage without configuration
contents. Confirm original flags and retained plist bytes before calling
recovery verified. A matching backup alone does not prove restored flags.