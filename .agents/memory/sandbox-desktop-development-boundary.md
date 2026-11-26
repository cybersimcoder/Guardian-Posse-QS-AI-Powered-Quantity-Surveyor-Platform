---
name: Sandbox and desktop development collaboration
description: Operator-requested shared development baseline and CMMC Level 2 scope without assuming VPN or login establishes trust.
---

The operator wants collaboration between the prototype sandbox and the
VPN-connected desktop to establish a baseline and software development process
in scope and in line with CMMC Level 2.

The operator explicitly selected **non-CUI development only** for both sides.
Do not treat the broader CMMC alignment goal as authorization to admit CUI or
copy production credentials into this development relationship.

The operator selected the already registered MacBook Pro as the development
desktop. Do not silently substitute a Mac mini, a cloud VM or a newly enrolled
device for that target.

The operator identified the **deployment at `guardianposse.ai`** as the
VPN-connected prototype sandbox, not this Replit development runtime. Use that
deployment's existing approved connection before proposing another VPN node.
The reported VPN connection still needs live, authorized verification.

**Why:** The goal is a controlled development relationship and reciprocal
release evidence, not merely sending a deployment to another team. Previous
production-versus-sandbox login problems make preserving identity and existing
data important.

**How to apply:** Reuse maintained baseline and native release procedures.
Establish actual information flows, asset roles, identity authority, approved
source and change review before enabling synchronization or execution. VPN
reachability is not authorization or a scope determination. Do not infer CUI
admission, completed QA, Apple signing, or customer release acceptance. Exchange
signed artifacts and public verification evidence rather than private signing
keys. Keep this work directly in chat without another project-task queue.
