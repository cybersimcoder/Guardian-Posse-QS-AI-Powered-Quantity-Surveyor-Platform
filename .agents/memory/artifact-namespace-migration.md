---
name: Artifact namespace migration
description: Preserve immutable registration identity and retire the old listener when moving an artifact directory.
---

## Registry identity is not the product namespace

Preserve the platform's immutable artifact ID when moving an existing product
directory. Change service commands, production paths and visible metadata through
the validated manifest replacement tool. Do not manufacture a second product
registration merely to hide an old opaque ID.

**Why:** The available artifact API prohibits changing ID, kind and other immutable
fields. A canonical directory and package can coexist with the original opaque
registration identity while retaining routing and the assigned port.

**How to apply:** Discover the actual registered artifact and exact managed workflow
names. Keep its public path stable and verify the directory returned by the
registry after the move. Use the registered ID, not the directory name, to present it.

## Retire the old listener before moving its directory

Stop the old artifact-owned service while its workflow still exists, before moving
the filesystem directory and reconciling metadata.

**Why:** Removing the old workflow during a directory rename left its Vite child
alive and holding the assigned port. The new service could not bind even though
its configuration was correct.

**How to apply:** If this occurs, identify the precise listening process and verify
its working directory and launch command before terminating only that retired
process. Do not change the assigned port, kill all Node processes, or restart
unrelated services as a workaround.
