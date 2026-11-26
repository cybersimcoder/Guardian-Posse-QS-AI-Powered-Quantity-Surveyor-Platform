# Jacob desktop integration candidate

This branch combines the existing Jacob desktop contributions without activating
services or publishing a native release:

- #130: private Windows x86-64 QA workflow.
- #132: a dedicated local SpiderClaw observation dashboard.
- #136: bounded, operator-reported Zapier/MCP qualification and its evidence limits.
- #141: readability, app icon, clearer Hub messages and the guided setup checklist.

The complete branch heads are retained in merge history. Conflicts were confined
to the generated source inventory; it was regenerated from the combined tracked
source rather than selecting one branch's stale hashes.

## Verification

- Desktop TypeScript compilation and renderer packaging passed on Linux.
- All 158 desktop Node tests passed, with no failures or skips.
- Source verification accepted 9,508 inventoried files before this note was added;
  the inventory is refreshed again with the final candidate.
- Whitespace/conflict-marker checks passed.
- Repository CI remains a separate merge gate.

Existing installed dependencies were reused for the local checks. The desktop
resolved Cyber Overwatch from this candidate's source, not from the different
Replit development checkout.

These results do not establish physical Mac or Windows execution, Apple signing,
notarization, Windows Authenticode signing, downstream connector completion,
deployment acceptance, or an accepted production release. The Windows workflow
remains private, manually dispatched QA; no workflow dispatch occurred here.

## Separate sandbox issue

The deployed static-site configuration intentionally rejects API routes with 503.
Integrating these desktop changes does not supply a hosted API, grant an admin
role, change identity providers, or establish a VPN desktop connection. Do not
remove that guard or activate a backend as part of this integration.
