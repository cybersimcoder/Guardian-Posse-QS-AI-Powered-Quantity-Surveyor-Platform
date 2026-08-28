---
name: Autoscale pre-launch failure signature
description: How to distinguish a publishing-platform service-creation stall from an application startup failure.
---

If a publish pushes the image and reaches “Creating Autoscale service” but never logs the artifact process start, the artifact launcher has not run yet. Repeated router health-check failures in that interval describe the missing runnable port; they are not proof that application initialization failed.

**Why:** A failed publish stopped before the artifact process was launched, while the same production launcher passed in a stripped Autoscale-like environment and a later retry of the same pattern had previously succeeded from a standby build.

**How to apply:** Compare build logs, deployment runtime logs, and a local production-launcher health check. If compilation, image creation, and the launcher test pass but no artifact-start line exists, retry publishing (and restart workspace compute first if the stall repeats) instead of changing application code without evidence.