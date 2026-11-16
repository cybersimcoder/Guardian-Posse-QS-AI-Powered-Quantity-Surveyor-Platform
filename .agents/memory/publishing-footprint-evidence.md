---
name: Publishing footprint evidence
description: Distinguish workspace retention, published-image cleanup and signed cloud-release custody.
---

Treat source exclusion rules as configuration intent, not proof of a small final publishing image. Verify the actual post-build cleanup boundary and preserve standalone signed-release materials in the workspace.

**Why:** Replit publishing compiled successfully but failed at the image-size limit while the workspace held large isolated review and cloud-release trees. A directory listed for exclusion was not included in the actual post-build cleanup. The separate Google VM signing result did not diagnose or fix that publishing failure.

**How to apply:** Inspect publishing build evidence before changing application behavior. Test cleanup in disposable directories after successful independent runtime-dependency staging; ensure a failed staging operation deletes nothing. Keep signed payloads and activation evidence intact in the workspace even when removing their staging copies from the publishing image. Limit local dependency deletion to identified inactive review copies, never the running workspace or current release candidate. Bound size surveys and prune known dependency trees rather than repeatedly traversing every historical checkout.

Include separately built Nix system-package layers in size investigations; workspace cleanup cannot remove them.

**Why:** A later publishing attempt still exceeded the limit after staging cleanup. Installed browser and office developer tools contributed substantial dependencies independently of workspace files. PDF/OCR and audio tools remained genuine API requirements.

**How to apply:** Measure the union of package dependencies rather than adding overlapping per-tool sizes. Check runtime use before uninstalling tools, preserve Poppler/Tesseract language data and FFmpeg when their features are enabled, and distinguish expected package-layer savings from the final image size. Removing a duplicate local PostgreSQL tool package does not authorize changing the separate VM's PostgreSQL installation or data.
