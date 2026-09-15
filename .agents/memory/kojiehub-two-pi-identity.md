---
name: KojieHub two-Pi identity
description: Operator-confirmed identity and installer boundary for the two physical KojieHub Pi targets.
---

Sovereign Pi remains Pi 1. The second physical target is Pi 2 — Pen Testing Pi—and must use the dedicated Pen Testing Pi installer.

**Why:** The operator explicitly separated the existing Sovereign Pi from the new Pen Testing Pi to prevent installer, node identity, and operational-role confusion.

**How to apply:** Keep Pi 1 state and installation paths unchanged. Browser issuance for Pi 2 must use a verified super-admin session and a short-lived signed installer URL bound to the `pentest-pi` target.