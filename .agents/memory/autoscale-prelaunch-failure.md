---
name: Autoscale pre-launch failure signature
description: How to distinguish a publishing-platform service-creation stall from an application startup failure.
---

If a publish pushes the image and reaches “Creating Autoscale service” but never logs the artifact process start, the artifact launcher has not run yet. Repeated router health-check failures in that interval describe the missing runnable port; they are not proof that application initialization failed.

**Why:** A failed publish stopped before the artifact process was launched, while the same production launcher passed in a stripped Autoscale-like environment and a later retry of the same pattern had previously succeeded from a standby build.

**How to apply:** Compare build logs, deployment runtime logs, and a local production-launcher health check. If compilation, image creation, and the launcher test pass but no artifact-start line exists, retry publishing (and restart workspace compute first if the stall repeats) instead of changing application code without evidence.

## Earlier image-packaging failures

Successful application builds and dependency staging do not prove successful image
creation. Logs can stop during uncached Nix-layer integrity checking before an image
manifest or service exists. A cache miss or the last recorded integrity-check message
is not itself the underlying error.

**Why:** One failed publish stopped at this earlier stage while the prior successful
publish used a cached Nix layer and continued serving a healthy startup endpoint.
The available logs did not expose a terminal failure reason.

**How to apply:** State the confirmed failure stage separately from the unknown
cause. Compare image/service milestones with the previous successful build, check
live availability, and do not attribute this to a compiler error, an application
health probe, image size, or corrupt packages without specific evidence.

A generic “Deployment container creation failed” can also arrive with the
available log tail ending immediately after successful dependency staging and
post-build cleanup, without any recorded image-push or application-start milestone.
Do not equate that message with a failed application startup probe.

**Why:** Repeated attempts exposed only this generic status message while the
previous release remained available; bounded build logs and runtime-log queries
did not expose the underlying container-creation error.

**How to apply:** After an unchanged retry repeats the same failure, stop offering
another blind retry. Obtain the full Publishing log or platform-side diagnosis,
keep the previous deployment intact, and change application code only when a
specific error supports it. Workspace disk headroom is not an image-size measurement.