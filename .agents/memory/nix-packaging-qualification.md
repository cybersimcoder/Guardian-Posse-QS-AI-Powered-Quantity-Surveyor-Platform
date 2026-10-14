---
name: Nix packaging qualification
description: Measure real dependency closures and distinguish valid Nix overrides from managed-package installation support.
---

Measure Nix dependency footprint using NAR sizes or logical file sizes, not allocated disk blocks alone.

**Why:** The workspace's virtual Nix store reported a much larger allocated footprint than its actual closure content. Allocated `du` totals can misidentify the cause of publishing image limits.

**How to apply:** Sum the unique dependency closure's NAR sizes, preserve shared-dependency accounting, and treat these measurements as estimates rather than proof of the final deployment image size.

Prefer removing unused model data over removing required executables when reducing an image. Qualify the smaller engine against real scanned-document extraction before recommending it.

**Why:** Default OCR packaging can retain many unused languages even when the application requests only English. A smaller package must preserve actual OCR behavior, not merely pass a package-name check.

**How to apply:** Keep English and orientation detection for the current resume OCR path; qualify additional languages separately if the product later needs them.

Managed system-dependency installation accepts indexed package attribute paths, not arbitrary Nix expressions. A valid Nix expression or passthrough attribute is not necessarily supported by that index.

**Why:** Custom override expressions were rejected as invalid attribute paths, and valid nested Tesseract attributes were rejected as absent from the package index.

**How to apply:** Do not keep retrying custom expressions through the managed installer or bypass protected configuration writes. If no supported configuration interface is available, disclose the limitation and provide the tested configuration for the owner to apply.
