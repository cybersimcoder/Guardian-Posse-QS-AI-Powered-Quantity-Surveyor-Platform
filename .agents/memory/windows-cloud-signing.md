---
name: Windows cloud signing choice
description: Operator-selected managed publisher signing for Windows Jacob releases.
---

Use Microsoft Artifact Signing Public Trust as the selected setup route for
Windows Jacob publisher signing, subject to provider eligibility and identity
validation.

**Why:** The operator selected “No, set up cloud signing” after the managed
Microsoft service was recommended instead of a locally held certificate.

**How to apply:** Establish the authorized Azure subscription and confirm
recurring charges before creating billable signing resources. Provider identity
validation requires the operator. This choice does not authorize publication,
replacement of installed applications, or treating a signature as native
workflow acceptance. Keep cloud application hosting independent of the signing
provider; selecting Azure signing does not migrate the White Label Google host.

Azure resource Owner does not by itself supply the signing-specific identity
validation permission. Verify effective assignments rather than repeatedly
changing the Owner role.

**Why:** A read-only portal check found an inherited Owner assignment but no
Artifact Signing Identity Verifier assignment; identity creation was disabled.
The portal also required review and acceptance of updated signing terms.

**How to apply:** In the observed portal layout, use the account Overview's
Identity validation button when no direct sidebar item is visible. Request
explicit approval before adding the Identity Verifier role, scope it to the
signing account, and leave acceptance of legal terms and identity attestation
to the authorized operator.
