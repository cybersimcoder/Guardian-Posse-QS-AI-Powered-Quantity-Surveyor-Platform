---
name: tar 8 override and node-gyp compatibility
description: Why the global tar 8 override needs a node-gyp patch, and how to check tar consumers before major bumps.
---
Every tar 7.x release has open high advisories (Dec 2026), so the workspace overrides tar to 8.x. tar 8 changed `extract()`: it returns a promise and needs `input` or `file`; it no longer returns a writable stream.

node-gyp 12.4 (pulled in only by @electron/rebuild) piped the header download into `tar.extract()` and would throw "extract needs input or file". It is patched via pnpm patchedDependencies to hash the download and pass it as `input`. app-builder-lib only uses `file`-based extract/create, which tar 8 still supports.

**Why:** code review caught that the override was not drop-in; desktop builds currently disable npm rebuild, so nothing failed visibly.
**How to apply:** before any tar major override, grep every lockfile consumer for stream-style `tar.x/extract/c` calls. If node-gyp's version changes, regenerate or drop the patch.
